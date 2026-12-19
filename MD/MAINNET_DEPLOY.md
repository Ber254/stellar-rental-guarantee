# Deploy a mainnet — guía de ejecución

Preparado el **2026-12-18**. Es la evidencia del entregable 3 del Instaward 2
("security review + mainnet deployment", sin fondos reales de usuarios) y del
ítem **"Lancé en mainnet"** de Ship It Argentina (Golden Ticket: contrato o app
en mainnet con una transacción real hecha desde el producto).

Las reglas de claves viven en `MD/CLAVES.md`; este documento es la ejecución.

## 1. Cuentas y roles

| Rol | Cuenta | Quién tiene la clave |
| --- | --- | --- |
| Deployer y admin del contrato (por ahora) | `GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA` | Bernardo (la billetera que recibió el pago del Instaward) |
| Tesorería (por ahora, la misma; se rota después) | `GCDC…KAKA` | Bernardo |
| Clave caliente del servidor (`PLATFORM_SECRET_KEY`) | `GARYNX4ZK6NDQZV7QE7VXZCWVCRI764ON7HEY7NMM2XXPDZBPSYEIDZV` | Identidad `safexy-hot` del CLI en esta PC + Vercel |

**Separación de claves cumplida:** el admin (`GCDC…KAKA`) no es la clave
caliente (`GARYNX…`). `npm run build` corre `scripts/check-key-separation.ts`
y en mainnet **falla** si coinciden, así que un build verde lo prueba.

**Pendiente dentro del sprint:** traspasar el admin a la multisig 2-de-2
(Guillermo + Bernardo) con `propose_admin` / `accept_admin` y crear la
tesorería separada, según `MD/CLAVES.md` §4. El contrato lo soporta en dos
pasos; por eso el deploy puede empezar con admin simple sin riesgo residual.

## 2. Prerrequisito — la firma

Solo esto lo hace una persona: cargar la llave de `GCDC…KAKA` en la PC, en una
terminal (nunca en un chat):

```bash
stellar keys add deployer --secret-key
```

Comprobar: `stellar keys address deployer` tiene que dar `GCDC…KAKA`.

## 3. Fondear la clave caliente (~3 XLM)

La clave caliente solo paga fees y hace fee-bumps; saldo bajo, se recarga.

```bash
stellar tx new payment --source deployer --network mainnet \
  --destination GARYNX4ZK6NDQZV7QE7VXZCWVCRI764ON7HEY7NMM2XXPDZBPSYEIDZV \
  --amount 3
```

## 4. Deploy del contrato

WASM: `contracts/target/wasm32v1-none/release/safexy_guarantee.wasm`
(18,8 KB, build del 2026-12-18, 37 tests de Rust en verde).

```bash
cd contracts
stellar contract deploy \
  --wasm target/wasm32v1-none/release/safexy_guarantee.wasm \
  --source-account deployer \
  --network mainnet \
  --alias safexy-mainnet \
  -- \
  --admin GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA \
  --treasury GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA \
  --fee_bps 50
```

Costo estimado: ~2 XLM de reserva por el WASM + la instancia, más centavos de
fee. Con el saldo de `GCDC…KAKA` (~10,5 XLM el 2026-12-18) entra de sobra.

Guarda el hash de la transacción de deploy y el ID del contrato: son la
evidencia para Ship It e Instaward 2.

## 5. Configuración del producto contra mainnet

Variables de entorno (Vercel → Preview, o `.env.local` para correr local):
el código ya las lee todas en `src/lib/env.ts`, sin cambios de código.

| Variable | Valor |
| --- | --- |
| `STELLAR_NETWORK` | `mainnet` |
| `STELLAR_RPC_URL` | `https://soroban-rpc.mainnet.stellar.org` |
| `STELLAR_HORIZON_URL` | `https://horizon.stellar.org` |
| `STELLAR_NETWORK_PASSPHRASE` | `Public Global Stellar Network ; September 2015` |
| `SOROBAN_CONTRACT_ID` | *(el que salga del deploy)* |
| `STELLAR_USDC_ISSUER` | `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` |
| `STELLAR_USDC_CODE` | `USDC` |
| `STELLAR_USDC_CONTRACT_ID` | `CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75` |
| `PLATFORM_SECRET_KEY` | *(la de la identidad `safexy-hot`)* |
| `NEXT_PUBLIC_DEMO_MODE` | `false` (obligatorio: el seeding demo nunca toca mainnet) |

- USDC oficial de Circle en Stellar: emisor `GA5Z…KZVN` (fuente: páginas de
  direcciones de Circle). El SAC `CCW67…MI75` se derivó con
  `stellar contract id asset --asset USDC:GA5Z… --network mainnet`.
- Producción sigue en testnet (el sandbox del entregable 1 es testnet). La
  pasada por mainnet se hace con un deployment Preview y la misma base.

## 6. Primera transacción real desde el producto

1. Levantar el producto con la configuración de arriba.
2. Entrar con una cuenta que tenga XLM para fees (la propia `GCDC…KAKA` sirve).
3. Crear una garantía desde la UI ("Registrar escrow"): eso firma
   `create_guarantee` con la billetera del usuario a través del producto.
   **No mueve fondos**: el fondeo (`fund_guarantee`) es un paso aparte y queda
   fuera del sprint, como manda el SOW ("real user funds stay out").

Esa transacción es la "transacción real hecha desde tu producto" que pide Ship
It. Publicar ambos links (deploy + `create_guarantee`) en stellar.expert.

## 7. Verificación

```bash
stellar contract invoke --id $CONTRATO --source deployer --network mainnet -- get_config
```

- `admin` = `GCDC…KAKA`, `treasury` = `GCDC…KAKA`, `fee_bps` = 50.
- `npm run build` imprime `Key separation: ok`.
- Links públicos: `https://stellar.expert/explorer/public/tx/<hash>`.

## 8. Después del deploy (dentro del sprint)

1. Multisig 2-de-2 de admin + tesorería separada (`MD/CLAVES.md` §4, ensayado
   en testnet el 2026-12-06): `propose_admin` desde `GCDC…KAKA` y
   `accept_admin` desde la multisig.
2. Respaldar `safexy-hot` en el gestor de contraseñas compartido (fuera de
   esta máquina).
3. Recargar la clave caliente solo cuando haga falta; nunca dejar saldo de más.
