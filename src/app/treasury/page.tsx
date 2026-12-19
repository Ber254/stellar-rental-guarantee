import Link from "next/link";

import { Card } from "@/components/ui";
import { getLocale } from "@/lib/i18n/server";
import {
  explorerAccountUrl,
  explorerTxUrl,
  fetchAccountSnapshot,
  fetchRecentPayments,
  MAINNET_HORIZON_URL,
  shortenAddress,
} from "@/lib/stellar/network";

/**
 * The operating wallet the team uses for the project itself (grants, payouts).
 * It is a plain Stellar account: everything on it is public anyway, so the page
 * just points at it instead of leaving people to guess.
 *
 * It is deliberately NOT where guarantees live. Guarantee money is held by the
 * Soroban escrow, never by this wallet — that is the whole point of the product.
 */
const TEAM_WALLET = "GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA";

export const dynamic = "force-dynamic";

export default async function TreasuryPage() {
  const isEs = (await getLocale()) === "es";
  const [snapshot, payments] = await Promise.all([
    fetchAccountSnapshot(TEAM_WALLET, MAINNET_HORIZON_URL),
    fetchRecentPayments(TEAM_WALLET, 6, MAINNET_HORIZON_URL),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
          {isEs ? "Dónde está la plata" : "Where the money is"}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {isEs
            ? "Saldo en vivo de la wallet del equipo, leído directo de la red Stellar. Nada de esto es custodia de usuarios: las garantías viven en el contrato inteligente, no acá."
            : "Live balance of the team wallet, read straight from the Stellar network. None of this holds user funds: guarantees live in the smart contract, not here."}
        </p>
      </div>

      <Card
        title={isEs ? "Wallet del equipo" : "Team wallet"}
        actions={
          <a
            href={explorerAccountUrl(TEAM_WALLET, "public")}
            target="_blank"
            rel="noreferrer"
            className="rounded-card border border-line bg-surface-muted px-3 py-1.5 text-xs font-semibold text-fg transition hover:border-accent"
          >
            {isEs ? "Ver en el explorador" : "Open in the explorer"}
          </a>
        }
      >
        <p className="font-mono text-xs text-muted">{TEAM_WALLET}</p>

        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-line/70 bg-surface-muted/50 px-4 py-3">
            <dt className="text-xs font-medium uppercase tracking-wider text-muted">
              XLM
            </dt>
            <dd className="mt-1 font-mono text-2xl font-bold text-fg">
              {snapshot.exists ? Number(snapshot.xlm).toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 7,
              }) : "—"}
            </dd>
          </div>
          <div className="rounded-lg border border-line/70 bg-surface-muted/50 px-4 py-3">
            <dt className="text-xs font-medium uppercase tracking-wider text-muted">
              USDC
            </dt>
            <dd className="mt-1 font-mono text-2xl font-bold text-fg">
              {snapshot.usdc === null
                ? "—"
                : Number(snapshot.usdc).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 7,
                  })}
            </dd>
          </div>
        </dl>
      </Card>

      <Card
        title={isEs ? "Últimos movimientos" : "Latest movements"}
        description={
          isEs
            ? "Los pagos más recientes de esa wallet, con su transacción en la red."
            : "The most recent payments on that wallet, each with its network transaction."
        }
      >
        {payments === null ? (
          <p className="text-sm text-muted">
            {isEs ? "No se pudieron leer los movimientos." : "No movements could be read."}
          </p>
        ) : payments.length === 0 ? (
          <p className="text-sm text-muted">
            {isEs
              ? "Todavía no hay movimientos en esta wallet."
              : "This wallet has no movements yet."}
          </p>
        ) : (
          <ul className="divide-y divide-line/70">
            {payments.map((payment) => (
              <li key={payment.id} className="flex items-center gap-3 py-2.5">
                <span
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    payment.direction === "in"
                      ? "bg-ok-bg text-ok-fg"
                      : "bg-warn-bg text-warn-fg"
                  }`}
                >
                  {payment.direction === "in" ? "↓" : "↑"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm font-semibold text-fg">
                    {payment.direction === "in" ? "+" : "−"}
                    {Number(payment.amount).toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 7,
                    })}{" "}
                    {payment.asset}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {new Date(payment.at).toLocaleString(isEs ? "es-AR" : "en-US")} ·{" "}
                    {shortenAddress(payment.counterparty)}
                  </p>
                </div>
                {payment.hash && (
                  <a
                    href={explorerTxUrl(payment.hash, "public")}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 text-xs font-semibold text-accent hover:underline"
                  >
                    tx ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/how-to-fund"
          className="rounded-card border border-line bg-surface-muted px-4 py-2.5 text-sm font-semibold text-fg"
        >
          {isEs ? "Cómo se fondea una garantía" : "How a guarantee gets funded"}
        </Link>
        <Link
          href="/dashboard"
          className="rounded-card bg-gradient-to-r from-[#12A8FF] via-[#3B68FF] to-[#6D28D9] px-4 py-2.5 text-sm font-semibold text-white"
        >
          {isEs ? "Volver a mis garantías" : "Back to my guarantees"}
        </Link>
      </div>
    </div>
  );
}
