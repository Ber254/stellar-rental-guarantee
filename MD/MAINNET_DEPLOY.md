# Deploy a mainnet — guía de ejecución

## ✅ DESPLEGADO — 2026-12-19

| Dato | Valor |
| --- | --- |
| **Contrato (mainnet)** | `CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y` |
| Tx de subida del WASM | `be521d4c2b767ec5c41a187d7c8f4c35454ee15acb9df0be67b666e2a1464e9c` |
| Tx de creación del contrato | `c1e6b9071342bd69d6a26c8b4663c25baae040723908f592c6618bb505cdf31c` |
| `get_config` verificado | admin = treasury = `GD6Q…U4WEU`, fee_bps = 50 |
| Wallet del proyecto (admin) | `GD6QUTSGLVKHUKP6UIS6ZCGU2OSLOKB6IPKR5TZWK2OLBNDH4CPU4WEU` |
| Wallet de pagos (solo fondeó) | `GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA` |
| Costo real | ~27 XLM (el fee de recursos del WASM de 19 KB es ~26,8, no ~2 como se estimaba) |

**Lecciones del deploy (para el próximo):**
- El RPC público de mainnet de SDF ya no existe: hay que pasar
  `--rpc-url https://mainnet.sorobanrpc.com` y
  `--network-passphrase "Public Global Stellar Network ; September 2015"`.
- La wallet del proyecto necesitó ~28 XLM libres para el deploy.

Preparado el **2026-12-18**, ajustado el **2026-12-18** tras la charla con
Bernardo: **la wallet de pagos se separa de la wallet del proyecto**, y la del
proyecto pasa a ser **compartida 2-de-2** (Guillermo + Bernardo). Es la
evidencia del entregable 3 del Instaward 2 ("security review + mainnet
deployment", sin fondos reales de usuarios) y del ítem **"Lancé en mainnet"**
de Ship It Argentina (Golden Ticket: contrato o app en mainnet con una
transacción real hecha desde el producto).

Las reglas de claves viven en `MD/CLAVES.md`; este documento es la ejecución.
La guía sin tecnicismos para Bernardo está en `MD/GUIA_BERNARDO.md`.

## 1. Cuentas y roles

| Rol | Cuenta | Quién tiene la clave |
| --- | --- | --- |
| **Wallet de pagos** (solo recibe los grants; no se mezcla con el proyecto) | `GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA` | Bernardo |
| **Wallet del proyecto** (admin del contrato y tesorería; se crea nueva) | *(sale del paso 2 de la guía de Bernardo)* | Maestra temporal en la compu de Bernardo (+ respaldo Bitwarden). El **23/12** se convierte en **multisig 2-de-2** (Guillermo + Bernardo, thresholds 2, master weight 0) — misma dirección, sin tocar el contrato |
| **Clave caliente del servidor** (`PLATFORM_SECRET_KEY`) | `GARYNX4ZK6NDQZV7QE7VXZCWVCRI764ON7HEY7NMM2XXPDZBPSYEIDZV` (identidad `safexy-hot`) | Solo esta PC + Vercel. Únicamente paga fees y fee-bumps |
| Firmantes personales | `guille`, `berna` (se generan en sus propios dispositivos) | Cada uno respalda la suya en Bitwarden |

**Separación de claves cumplida:** la clave caliente (`GARYNX…`) nunca es la
admin. `npm run build` corre `scripts/check-key-separation.ts` y en mainnet
**falla** si coinciden, así que un build verde lo prueba.

**Ventana del 19 al 23:** la wallet del proyecto queda con control de una sola
firma (la maestra de Bernardo) hasta que se arma la multisig. No hay fondos de
usuarios reales de por medio (el SOW los excluye), y la dirección del admin no
cambia al convertirla en 2-de-2: el contrato no se toca.

## 2. Fondear la wallet del proyecto

La wallet de pagos manda ~9 XLM a la wallet del proyecto y queda en paz
(reserva base: 1 XLM). **Los montos van en stroops: 9 XLM = `90_000_000`.**

```bash
stellar tx new payment --source-account pagos --network mainnet \
  --destination <PROYECTO> --amount 90_000_000
```

## 3. Deploy del contrato

WASM: `artifacts/safexy_guarantee.wasm` (18,8 KB, build del 2026-12-18, 37
tests de Rust en verde). Se corre desde la compu que tenga la identidad
`proyecto` (la de Bernardo).

```bash
stellar contract deploy \
  --wasm artifacts/safexy_guarantee.wasm \
  --source-account proyecto \
  --network mainnet \
  --alias safexy-mainnet \
  -- \
  --admin <PROYECTO> \
  --treasury <PROYECTO> \
  --fee_bps 50
```

Costo estimado: ~2 XLM de reserva por el WASM + la instancia, más centavos de
fee. Con 9 XLM entra de sobra.

Guarda el hash de la transacción de deploy y el ID del contrato: son la
evidencia para Ship It e Instaward 2.

## 4. Configuración del producto contra mainnet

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

## 5. Primera transacción real desde el producto

1. Levantar el producto con la configuración de arriba.
2. La wallet integrada es **Freighter** (`@stellar/freighter-api`): importar
   una cuenta con XLM para fees (la wallet del proyecto sirve).
3. Crear una garantía desde la UI ("Registrar escrow"): eso firma
   `create_guarantee` con la billetera del usuario a través del producto.
   **No mueve fondos**: el fondeo (`fund_guarantee`) es un paso aparte y queda
   fuera del sprint, como manda el SOW ("real user funds stay out").

Esa transacción es la "transacción real hecha desde tu producto" que pide Ship
It. Publicar ambos links (deploy + `create_guarantee`) en stellar.expert.

## 6. Verificación

```bash
stellar contract invoke --id <CONTRATO> --source-account proyecto --network mainnet -- get_config
```

- `admin` = `<PROYECTO>`, `treasury` = `<PROYECTO>`, `fee_bps` = 50.
- `npm run build` imprime `Key separation: ok`.
- Links públicos: `https://stellar.expert/explorer/public/tx/<hash>`.

## 7. El 23/12 — la wallet del proyecto se vuelve compartida 2-de-2

Mismo procedimiento que `MD/CLAVES.md` §4.2, ensayado en testnet el
2026-12-06. **En este orden** (para no quedar afuera a mitad de camino); las
dos las firma Bernardo con la clave maestra, que después deja de servir:

```bash
stellar tx new set-options --source-account proyecto --network mainnet \
  --signer <G_GUILLE> --signer-weight 1

stellar tx new set-options --source-account proyecto --network mainnet \
  --signer <G_BERNA> --signer-weight 1 --master-weight 0 \
  --low-threshold 2 --med-threshold 2 --high-threshold 2
```

Comprobar en Horizon: umbrales en 2, dos firmantes con peso 1, maestra en 0.
Con una sola firma la red responde `TxBadAuth` y no cambia nada. Desde acá el
admin del contrato (misma dirección) es la **multisig**: la maestra descartada
ya no sirve, y la separación de la wallet de pagos queda cerrada.

## 8. Después (dentro del sprint)

1. Tesorería separada con `set_treasury` (admin multisig, dos firmas) si hace
   falta separarla del admin.
2. Respaldar `safexy-hot` en el gestor de contraseñas compartido (fuera de
   esta máquina).
3. Recargar la clave caliente solo cuando haga falta; nunca dejar saldo de más.
