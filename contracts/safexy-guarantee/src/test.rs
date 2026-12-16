#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::Address as _,
    token::{Client as TokenClient, StellarAssetClient},
    Address, Env,
};

const ID: u64 = 2026000001;
const USDC: i128 = 10_000_000; // 1 USDC with 7 decimals
const AMOUNT: i128 = 1000 * USDC;
const FEE_BPS: u32 = 50; // 0.5%
const END_DATE: u64 = 1893456000;

struct Setup {
    env: Env,
    client: SafexyGuaranteeContractClient<'static>,
    token: TokenClient<'static>,
    minter: StellarAssetClient<'static>,
    guarantor: Address,
    landlord: Address,
    treasury: Address,
    admin: Address,
    token_address: Address,
}

fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();

    let issuer = Address::generate(&env);
    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let guarantor = Address::generate(&env);
    let landlord = Address::generate(&env);

    let asset = env.register_stellar_asset_contract_v2(issuer);
    let token_address = asset.address();
    let minter = StellarAssetClient::new(&env, &token_address);
    minter.mint(&guarantor, &AMOUNT);

    let contract_id = env.register(
        SafexyGuaranteeContract,
        (admin.clone(), treasury.clone(), FEE_BPS),
    );

    Setup {
        env: env.clone(),
        client: SafexyGuaranteeContractClient::new(&env, &contract_id),
        token: TokenClient::new(&env, &token_address),
        minter,
        guarantor,
        landlord,
        treasury,
        admin,
        token_address,
    }
}

impl Setup {
    fn create(&self) {
        self.client.create_guarantee(
            &ID,
            &self.guarantor,
            &self.landlord,
            &self.token_address,
            &AMOUNT,
            &END_DATE,
        );
    }

    fn fund(&self) {
        self.create();
        self.client.fund_guarantee(&ID);
    }

    /// Guarantor asks for `to_guarantor`, landlord accepts, platform executes.
    fn settle(&self, to_guarantor: i128, to_landlord: i128) {
        self.client
            .propose_settlement(&ID, &self.guarantor, &to_guarantor, &to_landlord);
        self.client.accept_settlement(&ID, &self.landlord);
        self.client.execute_settlement(&ID);
    }

    fn locked(&self) -> i128 {
        self.client.get_guarantee(&ID).locked
    }
}

#[test]
fn creates_a_guarantee_pending_funding() {
    let s = setup();
    s.create();

    let guarantee = s.client.get_guarantee(&ID);
    assert_eq!(guarantee.state, State::Pending);
    assert_eq!(guarantee.locked, AMOUNT);
    assert_eq!(guarantee.funded, 0);
    assert_eq!(guarantee.guarantor, s.guarantor);
    assert_eq!(guarantee.landlord, s.landlord);
}

#[test]
fn rejects_duplicate_invalid_and_self_dealing_guarantees() {
    let s = setup();
    s.create();

    assert_eq!(
        s.client.try_create_guarantee(
            &ID,
            &s.guarantor,
            &s.landlord,
            &s.token_address,
            &AMOUNT,
            &END_DATE
        ),
        Err(Ok(Error::AlreadyExists))
    );
    assert_eq!(
        s.client.try_create_guarantee(
            &(ID + 1),
            &s.guarantor,
            &s.landlord,
            &s.token_address,
            &0,
            &END_DATE
        ),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.client.try_create_guarantee(
            &(ID + 2),
            &s.guarantor,
            &s.guarantor,
            &s.token_address,
            &AMOUNT,
            &END_DATE
        ),
        Err(Ok(Error::NotAParty))
    );
}

#[test]
fn funding_locks_the_amount_in_the_contract() {
    let s = setup();
    s.fund();

    assert_eq!(s.token.balance(&s.guarantor), 0);
    assert_eq!(s.token.balance(&s.client.address), AMOUNT);
    let guarantee = s.client.get_guarantee(&ID);
    assert_eq!(guarantee.state, State::Active);
    assert_eq!(guarantee.funded, AMOUNT);
}

#[test]
fn cannot_fund_twice() {
    let s = setup();
    s.fund();

    assert_eq!(
        s.client.try_fund_guarantee(&ID),
        Err(Ok(Error::InvalidState))
    );
}

#[test]
fn funding_requires_the_guarantor_signature() {
    let s = setup();
    s.create();

    s.env.set_auths(&[]);
    assert!(s.client.try_fund_guarantee(&ID).is_err());
    assert_eq!(s.client.get_guarantee(&ID).state, State::Pending);
}

#[test]
fn outsiders_cannot_act_on_a_guarantee() {
    let s = setup();
    s.fund();
    let outsider = Address::generate(&s.env);

    assert_eq!(
        s.client.try_propose_settlement(&ID, &outsider, &AMOUNT, &0),
        Err(Ok(Error::NotAParty))
    );
    s.client.propose_settlement(&ID, &s.guarantor, &AMOUNT, &0);
    assert_eq!(
        s.client.try_accept_settlement(&ID, &outsider),
        Err(Ok(Error::NotAParty))
    );
}

#[test]
fn funds_stay_locked_without_an_agreement() {
    let s = setup();
    s.fund();

    assert_eq!(
        s.client.try_execute_settlement(&ID),
        Err(Ok(Error::NoAgreement))
    );
    assert_eq!(
        s.client.try_accept_settlement(&ID, &s.landlord),
        Err(Ok(Error::NoSettlement))
    );
    assert_eq!(s.token.balance(&s.client.address), AMOUNT);
}

#[test]
fn a_settlement_cannot_exceed_the_locked_balance() {
    let s = setup();
    s.fund();

    assert_eq!(
        s.client
            .try_propose_settlement(&ID, &s.guarantor, &(AMOUNT / 2), &(AMOUNT / 2 + 1)),
        Err(Ok(Error::ExceedsLocked))
    );
    assert_eq!(
        s.client
            .try_propose_settlement(&ID, &s.guarantor, &(-1), &(AMOUNT + 1)),
        Err(Ok(Error::InvalidSettlement))
    );
}

#[test]
fn a_party_cannot_accept_its_own_proposal() {
    let s = setup();
    s.fund();

    s.client
        .propose_settlement(&ID, &s.landlord, &(300 * USDC), &(700 * USDC));

    assert_eq!(
        s.client.try_accept_settlement(&ID, &s.landlord),
        Err(Ok(Error::CannotAcceptOwnProposal))
    );
    assert_eq!(
        s.client.try_reject_settlement(&ID, &s.landlord),
        Err(Ok(Error::CannotAcceptOwnProposal))
    );
}

#[test]
fn counter_offer_replaces_the_open_proposal_and_rejection_clears_it() {
    let s = setup();
    s.fund();

    s.client
        .propose_settlement(&ID, &s.landlord, &(300 * USDC), &(700 * USDC));
    s.client
        .propose_settlement(&ID, &s.guarantor, &(850 * USDC), &(150 * USDC));

    let proposal = s.client.get_settlement(&ID);
    assert_eq!(proposal.proposer, s.guarantor);
    assert_eq!(proposal.to_guarantor, 850 * USDC);

    s.client.reject_settlement(&ID, &s.landlord);
    assert_eq!(
        s.client.try_get_settlement(&ID),
        Err(Ok(Error::NoSettlement))
    );
}

#[test]
fn full_return_pays_the_guarantor_net_of_the_fee() {
    let s = setup();
    s.fund();

    s.settle(AMOUNT, 0);

    let fee = AMOUNT * i128::from(FEE_BPS) / 10_000; // 5 USDC over 1000
    assert_eq!(fee, 5 * USDC);
    assert_eq!(s.token.balance(&s.guarantor), AMOUNT - fee);
    assert_eq!(s.token.balance(&s.treasury), fee);
    assert_eq!(s.token.balance(&s.client.address), 0);
    assert_eq!(s.client.get_guarantee(&ID).state, State::Closed);
}

#[test]
fn a_split_settlement_charges_the_fee_only_on_the_returned_part() {
    let s = setup();
    s.fund();

    s.settle(600 * USDC, 400 * USDC);

    let fee = 600 * USDC * i128::from(FEE_BPS) / 10_000; // 3 USDC
    assert_eq!(s.token.balance(&s.guarantor), 600 * USDC - fee);
    assert_eq!(s.token.balance(&s.landlord), 400 * USDC);
    assert_eq!(s.token.balance(&s.treasury), fee);
    assert_eq!(s.client.get_guarantee(&ID).state, State::Closed);
}

#[test]
fn successive_partial_returns_keep_the_rest_locked() {
    let s = setup();
    s.fund();

    // 1000 -> return 300, then 200, then release the remaining 500.
    s.settle(300 * USDC, 0);
    assert_eq!(s.locked(), 700 * USDC);
    assert_eq!(s.client.get_guarantee(&ID).state, State::Active);

    s.settle(200 * USDC, 0);
    assert_eq!(s.locked(), 500 * USDC);
    assert_eq!(s.client.get_guarantee(&ID).state, State::Active);

    s.settle(500 * USDC, 0);
    assert_eq!(s.locked(), 0);
    assert_eq!(s.client.get_guarantee(&ID).state, State::Closed);

    let fee = AMOUNT * i128::from(FEE_BPS) / 10_000;
    assert_eq!(s.token.balance(&s.guarantor), AMOUNT - fee);
    assert_eq!(s.token.balance(&s.treasury), fee);
    assert_eq!(s.token.balance(&s.client.address), 0);
}

#[test]
fn releases_can_never_exceed_the_funded_amount() {
    let s = setup();
    s.fund();

    s.settle(800 * USDC, 0);

    assert_eq!(
        s.client
            .try_propose_settlement(&ID, &s.guarantor, &(300 * USDC), &0),
        Err(Ok(Error::ExceedsLocked))
    );
    s.settle(200 * USDC, 0);
    assert_eq!(s.token.balance(&s.client.address), 0);

    // Closed guarantees take no further settlements.
    assert_eq!(
        s.client
            .try_propose_settlement(&ID, &s.guarantor, &USDC, &0),
        Err(Ok(Error::InvalidState))
    );
}

#[test]
fn an_agreement_cannot_be_executed_twice() {
    let s = setup();
    s.fund();

    s.settle(400 * USDC, 0);

    assert_eq!(
        s.client.try_execute_settlement(&ID),
        Err(Ok(Error::NoAgreement))
    );
    assert_eq!(s.locked(), 600 * USDC);
    assert_eq!(s.token.balance(&s.client.address), 600 * USDC);
}

#[test]
fn the_landlord_can_return_funds_unilaterally() {
    let s = setup();
    s.fund();

    s.client.return_to_guarantor(&ID, &(250 * USDC));

    let fee = 250 * USDC * i128::from(FEE_BPS) / 10_000;
    assert_eq!(s.token.balance(&s.guarantor), 250 * USDC - fee);
    assert_eq!(s.token.balance(&s.treasury), fee);
    assert_eq!(s.locked(), 750 * USDC);

    assert_eq!(
        s.client.try_return_to_guarantor(&ID, &(800 * USDC)),
        Err(Ok(Error::ExceedsLocked))
    );
}

#[test]
fn a_unilateral_return_requires_the_landlord_signature() {
    let s = setup();
    s.fund();

    s.env.set_auths(&[]);
    assert!(s
        .client
        .try_return_to_guarantor(&ID, &(100 * USDC))
        .is_err());
    assert_eq!(s.token.balance(&s.client.address), AMOUNT);
}

#[test]
fn extending_with_a_larger_amount_takes_the_difference_upfront() {
    let s = setup();
    s.fund();
    s.minter.mint(&s.guarantor, &(500 * USDC));

    s.client
        .propose_extension(&ID, &(END_DATE + 86400), &(1500 * USDC));
    assert_eq!(s.token.balance(&s.guarantor), 0);
    assert_eq!(s.locked(), AMOUNT); // not counted until accepted

    s.client.accept_extension(&ID);

    let guarantee = s.client.get_guarantee(&ID);
    assert_eq!(guarantee.locked, 1500 * USDC);
    assert_eq!(guarantee.funded, 1500 * USDC);
    assert_eq!(guarantee.end_date, END_DATE + 86400);
    assert_eq!(s.token.balance(&s.client.address), 1500 * USDC);
}

#[test]
fn extending_with_a_smaller_amount_returns_the_difference_net_of_fee() {
    let s = setup();
    s.fund();

    s.client
        .propose_extension(&ID, &(END_DATE + 86400), &(600 * USDC));
    s.client.accept_extension(&ID);

    let refund = 400 * USDC;
    let fee = refund * i128::from(FEE_BPS) / 10_000; // 2 USDC
    assert_eq!(fee, 2 * USDC);
    assert_eq!(s.token.balance(&s.guarantor), refund - fee);
    assert_eq!(s.token.balance(&s.treasury), fee);

    let guarantee = s.client.get_guarantee(&ID);
    assert_eq!(guarantee.locked, 600 * USDC);
    assert_eq!(guarantee.end_date, END_DATE + 86400);
    assert_eq!(guarantee.state, State::Active);
}

#[test]
fn cancelling_an_extension_refunds_the_prefunded_top_up() {
    let s = setup();
    s.fund();
    s.minter.mint(&s.guarantor, &(500 * USDC));

    s.client.propose_extension(&ID, &END_DATE, &(1500 * USDC));
    s.client.cancel_extension(&ID, &s.landlord);

    assert_eq!(s.token.balance(&s.guarantor), 500 * USDC);
    assert_eq!(s.token.balance(&s.client.address), AMOUNT);
    assert_eq!(s.locked(), AMOUNT);
    assert_eq!(
        s.client.try_accept_extension(&ID),
        Err(Ok(Error::NoExtension))
    );
}

#[test]
fn replacing_an_extension_refunds_the_previous_top_up() {
    let s = setup();
    s.fund();
    s.minter.mint(&s.guarantor, &(500 * USDC));

    s.client.propose_extension(&ID, &END_DATE, &(1500 * USDC));
    s.client.propose_extension(&ID, &END_DATE, &(1200 * USDC));

    assert_eq!(s.token.balance(&s.guarantor), 300 * USDC);
    assert_eq!(s.client.get_extension(&ID).top_up, 200 * USDC);
    assert_eq!(s.token.balance(&s.client.address), AMOUNT + 200 * USDC);
}

#[test]
fn the_fee_is_configurable_by_the_admin_only() {
    let s = setup();
    s.fund();
    let new_treasury = Address::generate(&s.env);

    s.client.set_fee_bps(&100); // 1%
    s.client.set_treasury(&new_treasury);
    assert_eq!(s.client.get_config().admin, s.admin);
    assert_eq!(
        s.client.try_set_fee_bps(&(MAX_FEE_BPS + 1)),
        Err(Ok(Error::FeeTooHigh))
    );

    s.settle(100 * USDC, 0);
    assert_eq!(s.token.balance(&new_treasury), USDC);
    assert_eq!(s.token.balance(&s.treasury), 0);
    assert_eq!(s.token.balance(&s.guarantor), 99 * USDC);
}

#[test]
fn changing_the_fee_requires_the_admin_signature() {
    let s = setup();

    s.env.set_auths(&[]);
    assert!(s.client.try_set_fee_bps(&50).is_err());
    assert_eq!(s.client.get_config().fee_bps, FEE_BPS);
}

#[test]
fn the_fee_is_rounded_up_to_the_stroop() {
    let s = setup();
    s.fund();

    // 1 stroop * 5bps = 0.0005 -> rounds up to 1 stroop, all of it fee.
    s.settle(1, 0);
    assert_eq!(s.token.balance(&s.treasury), 1);
    assert_eq!(s.token.balance(&s.guarantor), 0);
    assert_eq!(s.locked(), AMOUNT - 1);
}

#[test]
fn an_unfunded_guarantee_can_be_cancelled() {
    let s = setup();
    s.create();

    s.client.cancel_guarantee(&ID, &s.guarantor);
    let guarantee = s.client.get_guarantee(&ID);
    assert_eq!(guarantee.state, State::Cancelled);
    assert_eq!(guarantee.locked, 0);

    assert_eq!(
        s.client.try_fund_guarantee(&ID),
        Err(Ok(Error::InvalidState))
    );
}

#[test]
fn a_funded_guarantee_cannot_be_cancelled() {
    let s = setup();
    s.fund();

    assert_eq!(
        s.client.try_cancel_guarantee(&ID, &s.landlord),
        Err(Ok(Error::InvalidState))
    );
    assert_eq!(s.token.balance(&s.client.address), AMOUNT);
}

#[test]
fn unknown_guarantees_are_reported_as_missing() {
    let s = setup();

    assert_eq!(
        s.client.try_get_guarantee(&(ID + 99)),
        Err(Ok(Error::NotFound))
    );
    assert_eq!(
        s.client.try_fund_guarantee(&(ID + 99)),
        Err(Ok(Error::NotFound))
    );
}

#[test]
fn closing_a_guarantee_with_a_pending_extension_refunds_the_top_up() {
    let s = setup();
    s.fund();
    s.minter.mint(&s.guarantor, &(300 * USDC));

    // Guarantor pre-funds a +300 USDC extension (total 1300).
    s.client
        .propose_extension(&ID, &(END_DATE + 86400), &(1300 * USDC));
    assert_eq!(s.token.balance(&s.guarantor), 0);

    // Before the extension is resolved, the landlord returns the full 1000 locked.
    s.client.return_to_guarantor(&ID, &AMOUNT);

    let fee = AMOUNT * i128::from(FEE_BPS) / 10_000;
    // Guarantor receives the 1000 return (net of fee) PLUS the 300 pre-funded top-up back.
    assert_eq!(s.token.balance(&s.guarantor), (AMOUNT - fee) + 300 * USDC);
    assert_eq!(s.token.balance(&s.client.address), 0);
    assert_eq!(s.client.get_guarantee(&ID).state, State::Closed);
}

#[test]
fn mutually_appointed_arbiter_can_resolve_dispute_within_locked_balance() {
    let s = setup();
    s.fund();
    let arbiter = Address::generate(&s.env);

    s.client.set_arbiter(&ID, &arbiter);
    assert_eq!(s.client.get_arbiter(&ID), Some(arbiter.clone()));

    s.client
        .resolve_dispute(&ID, &(700 * USDC), &(300 * USDC));

    let fee = 700 * USDC * i128::from(FEE_BPS) / 10_000;
    assert_eq!(s.token.balance(&s.guarantor), 700 * USDC - fee);
    assert_eq!(s.token.balance(&s.landlord), 300 * USDC);
    assert_eq!(s.token.balance(&s.treasury), fee);
    assert_eq!(s.client.get_guarantee(&ID).state, State::Closed);
}

#[test]
fn cannot_resolve_dispute_without_appointed_arbiter() {
    let s = setup();
    s.fund();

    assert_eq!(
        s.client
            .try_resolve_dispute(&ID, &(500 * USDC), &(500 * USDC)),
        Err(Ok(Error::NotAParty))
    );
}

#[test]
fn partial_return_cancels_and_refunds_any_pending_extension_top_up() {
    let s = setup();
    s.fund();
    s.minter.mint(&s.guarantor, &(200 * USDC));

    // Guarantor proposes +200 USDC extension (total 1200).
    s.client
        .propose_extension(&ID, &(END_DATE + 86400), &(1200 * USDC));
    assert_eq!(s.token.balance(&s.guarantor), 0);

    // Before extension is accepted, landlord makes a partial return of 300 USDC.
    s.client.return_to_guarantor(&ID, &(300 * USDC));

    let fee = 300 * USDC * i128::from(FEE_BPS) / 10_000;
    // Pending extension was cancelled and its 200 USDC top-up refunded alongside the 300 return.
    assert_eq!(s.token.balance(&s.guarantor), (300 * USDC - fee) + 200 * USDC);
    assert_eq!(s.locked(), 700 * USDC);
    assert_eq!(
        s.client.try_get_extension(&ID),
        Err(Ok(Error::NoExtension))
    );
}

#[test]
fn zero_amount_settlement_proposal_is_rejected() {
    let s = setup();
    s.fund();

    assert_eq!(
        s.client
            .try_propose_settlement(&ID, &s.guarantor, &0, &0),
        Err(Ok(Error::InvalidSettlement))
    );
}

#[test]
fn extension_decrease_clears_stale_settlement_above_new_locked() {
    let s = setup();
    s.fund();

    // Open proposal for 800/200 (1000 total).
    s.client
        .propose_settlement(&ID, &s.guarantor, &(800 * USDC), &(200 * USDC));

    // Extension decreases locked to 600 USDC.
    s.client
        .propose_extension(&ID, &(END_DATE + 86400), &(600 * USDC));
    s.client.accept_extension(&ID);

    assert_eq!(s.locked(), 600 * USDC);
    assert_eq!(
        s.client.try_get_settlement(&ID),
        Err(Ok(Error::NoSettlement))
    );
}



/// Same vectors as `src/lib/business-rules.test.ts`: the app and the contract
/// must compute exactly the same fee for every amount and `fee_bps`.
const FEE_VECTORS: &str = include_str!("../test_vectors/fee.txt");

fn fee_vectors() -> impl Iterator<Item = (u32, i128, i128)> {
    FEE_VECTORS
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .filter(|line| !line.starts_with("product_fee_bps"))
        .map(|line| {
            let mut fields = line.split_whitespace();
            let mut next = || fields.next().expect("malformed fee vector");
            let bps = next().parse().expect("bps");
            let amount = next().parse().expect("amount");
            let expected = next().parse().expect("expected fee");
            (bps, amount, expected)
        })
}

#[test]
fn the_fee_matches_the_shared_vectors_used_by_the_app() {
    let product_fee_bps: u32 = FEE_VECTORS
        .lines()
        .find_map(|line| line.trim().strip_prefix("product_fee_bps"))
        .expect("product_fee_bps")
        .trim()
        .parse()
        .expect("product_fee_bps value");
    assert_eq!(product_fee_bps, FEE_BPS);

    let s = setup();
    let mut checked = 0;
    for (bps, amount, expected) in fee_vectors() {
        assert_eq!(fee_for(bps, amount), expected, "{bps} bps on {amount}");
        if bps == FEE_BPS {
            assert_eq!(s.client.quote_fee(&amount), expected, "quote_fee on {amount}");
        }
        checked += 1;
    }
    assert!(checked > 0);
}

#[test]
fn the_admin_is_handed_over_in_two_steps() {
    let s = setup();
    let successor = Address::generate(&s.env);

    s.client.propose_admin(&successor);
    assert_eq!(s.env.auths()[0].0, s.admin);
    // Nothing changes until the successor accepts.
    assert_eq!(s.client.get_config().admin, s.admin);
    assert_eq!(s.client.get_pending_admin(), Some(successor.clone()));

    s.client.accept_admin();
    assert_eq!(s.env.auths()[0].0, successor);
    assert_eq!(s.client.get_config().admin, successor);
    assert_eq!(s.client.get_pending_admin(), None);

    // From now on the successor is the one who signs configuration changes.
    s.client.set_fee_bps(&FEE_BPS);
    assert_eq!(s.env.auths()[0].0, successor);
}

#[test]
fn the_admin_handover_needs_both_signatures() {
    let s = setup();
    let successor = Address::generate(&s.env);

    assert_eq!(s.client.try_accept_admin(), Err(Ok(Error::NoPendingAdmin)));

    s.env.set_auths(&[]);
    assert!(s.client.try_propose_admin(&successor).is_err());
    assert_eq!(s.client.get_pending_admin(), None);

    s.env.mock_all_auths();
    s.client.propose_admin(&successor);
    s.env.set_auths(&[]);
    assert!(s.client.try_accept_admin().is_err());
    assert_eq!(s.client.get_config().admin, s.admin);
}

#[test]
fn proposing_the_current_admin_cancels_a_pending_handover() {
    let s = setup();
    let successor = Address::generate(&s.env);

    s.client.propose_admin(&successor);
    s.client.propose_admin(&s.admin);
    s.client.accept_admin();
    assert_eq!(s.client.get_config().admin, s.admin);
}

/// Accounting invariant: the treasury only ever holds the fees charged on what
/// went back to the guarantor — never on the landlord's share, never more.
#[test]
fn the_treasury_balance_always_equals_the_fees_charged_on_returns() {
    let s = setup();
    s.fund();

    // 300 to the guarantor (fee on it) + 100 to the landlord (no fee).
    s.settle(300 * USDC, 100 * USDC);
    s.settle(400 * USDC, 0);
    // The landlord gives 100 back unilaterally: that return is charged too.
    s.client.return_to_guarantor(&ID, &(100 * USDC));

    let returned_to_guarantor = 300 * USDC + 400 * USDC + 100 * USDC;
    let expected_fee = returned_to_guarantor * i128::from(FEE_BPS) / 10_000;
    assert_eq!(expected_fee, 4 * USDC);
    assert_eq!(s.token.balance(&s.treasury), expected_fee);
    assert_eq!(s.locked(), 100 * USDC);
}

/// Accounting invariant across a mixed sequence (returns plus an extension that
/// takes money upfront): `locked` plus everything ever paid out always equals
/// `funded`. Nothing is created or lost between steps.
///
/// `propose_extension(new_amount)` sets the new **locked** balance and takes the
/// difference from the guarantor upfront.
#[test]
fn locked_plus_everything_paid_out_equals_the_funded_amount() {    let s = setup();
    s.fund();
    s.settle(300 * USDC, 100 * USDC); // 400 out, 600 locked, 1000 funded
    s.minter.mint(&s.guarantor, &(600 * USDC));
    s.client
        .propose_extension(&ID, &(END_DATE + 86400), &(1200 * USDC));
    s.client.accept_extension(&ID); // top-up of 600 taken upfront

    let extended = s.client.get_guarantee(&ID);
    assert_eq!(extended.locked, 1200 * USDC);
    assert_eq!(extended.funded, 1600 * USDC);

    s.settle(500 * USDC, 0); // 500 more out
    s.client.return_to_guarantor(&ID, &(100 * USDC)); // 100 more out

    let guarantee = s.client.get_guarantee(&ID);
    let gross_paid_out = 400 * USDC + 500 * USDC + 100 * USDC;
    assert_eq!(guarantee.locked, guarantee.funded - gross_paid_out);
    assert_eq!(guarantee.locked, 600 * USDC);
}

/// Walks a long deterministic pseudo-random sequence of moves and checks the
/// accounting after every one of them. The seed is fixed, so a failure is
/// reproducible; the point is that no interleaving of partial returns, unilateral
/// returns and extensions can make `locked` drift away from `funded` minus what
/// was paid out, nor make the treasury hold anything but the fees.
#[test]
fn the_accounting_closes_after_every_step_of_a_long_sequence() {
    let s = setup();
    s.fund();

    let mut seed: u64 = 0x5AFE_2026_1216;
    let mut roll = |bound: i128| -> i128 {
        seed = seed
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        i128::from((seed >> 33) as u32) % bound
    };

    let mut paid_out = 0i128;
    let mut fees = 0i128;
    let mut funded = AMOUNT;

    // The contract rounds the fee up to the stroop, so the bookkeeping here has
    // to round the same way or the two would drift on odd amounts.
    let fee_on = |amount: i128| -> i128 {
        (amount * i128::from(FEE_BPS) + 9_999) / 10_000
    };

    for step in 0..40 {
        let locked = s.locked();
        assert!(locked > 0, "step {step}: nothing left to move");
        assert_eq!(
            s.client.get_guarantee(&ID).funded,
            funded,
            "step {step}: funded drifted"
        );
        assert_eq!(locked, funded - paid_out, "step {step}: accounting broke");

        // Never spend the whole balance: leave at least 1 USDC locked so the
        // sequence keeps exercising moves instead of closing early.
        let spendable = locked - USDC;
        if spendable < 2 {
            break;
        }
        match roll(3) {
            0 => {
                let to_guarantor = roll(spendable / 2) + 1;
                let to_landlord = roll(spendable - to_guarantor);
                s.settle(to_guarantor, to_landlord);
                paid_out += to_guarantor + to_landlord;
                fees += fee_on(to_guarantor);
            }
            1 => {
                let amount = roll(spendable) + 1;
                s.client.return_to_guarantor(&ID, &amount);
                paid_out += amount;
                fees += fee_on(amount);
            }
            _ => {
                // Extend upwards: the guarantor tops the locked balance up to
                // `new_amount`, which the contract takes upfront.
                let new_locked = locked + roll(200 * USDC) + 1;
                let top_up = new_locked - locked;
                s.minter.mint(&s.guarantor, &top_up);
                s.client
                    .propose_extension(&ID, &(END_DATE + 86400 * (step + 1)), &new_locked);
                s.client.accept_extension(&ID);
                funded += top_up;
            }
        }
    }

    let guarantee = s.client.get_guarantee(&ID);
    assert_eq!(guarantee.funded, funded);
    assert_eq!(guarantee.locked, funded - paid_out);
    assert_eq!(s.token.balance(&s.treasury), fees);
    assert_eq!(s.token.balance(&s.client.address), guarantee.locked);
}
