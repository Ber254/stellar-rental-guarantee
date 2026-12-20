# Lanzamiento en mainnet — las 5 funciones del frontend

**Contrato (mainnet):** `CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y`
**App (en mainnet):** https://rental-guarantee-stellar.vercel.app
**Garantía de prueba:** `SFX-2026-000210` — 0,9 USDC, ejecutada el 2026-12-20.

Las cinco funciones se ejecutaron **a través de la API de la app** (`/api/v1`,
la misma capa que llama el frontend) con la **firma en dos fases** que usa la
UI: la app construye el XDR, la wallet del usuario lo firma y la app lo envía.

## Cómo usa el frontend cada función

| # | Función del contrato | Botón / flujo en el frontend | Endpoint que llama | Transacción |
| --- | --- | --- | --- | --- |
| 1 | `create_guarantee` | Detalle de la garantía → **"Registrar escrow"** (paso 1) | `POST /api/v1/guarantees/:id/steps/create` | [`b54b049f7cfabc81e72d787852d30c385fafcb6852adbbec6142b931824e54f6`](https://stellar.expert/explorer/public/tx/b54b049f7cfabc81e72d787852d30c385fafcb6852adbbec6142b931824e54f6) |
| 2 | `fund_guarantee` | Detalle → **"Depositar y bloquear"** (paso 2): transfiere el USDC al escrow | `POST /api/v1/guarantees/:id/steps/fund` | [`9d6f4fcc1b8e0775dbfd45a6c0c5e144f7b5cd28efefed575529c48cad34d34e`](https://stellar.expert/explorer/public/tx/9d6f4fcc1b8e0775dbfd45a6c0c5e144f7b5cd28efefed575529c48cad34d34e) |
| 3 | `propose_settlement` | **"Solicitar devolución"** (o contraoferta durante la negociación) | `POST /api/v1/guarantees/:id/steps/propose` | [`9170005ef8618f96ea0fa40646564574c25f522ff42353120fea81d81d42a7a8`](https://stellar.expert/explorer/public/tx/9170005ef8618f96ea0fa40646564574c25f522ff42353120fea81d81d42a7a8) |
| 4 | `accept_settlement` | La contraparte elige **"Aceptar"** la propuesta | `POST /api/v1/guarantees/:id/steps/accept` | [`3978836e6d5a064d2b55f151b110ef2f99925f05874f2100874e7d2c837650be`](https://stellar.expert/explorer/public/tx/3978836e6d5a064d2b55f151b110ef2f99925f05874f2100874e7d2c837650be) |
| 5 | `execute_settlement` | **"Ejecutar liquidación"**: la plataforma la firma y distribuye los fondos | `POST /api/v1/guarantees/:id/steps/execute` | [`2e48021fe60e8a57c70130a97b13c145d54e570235f4416da025857ce20e52d5`](https://stellar.expert/explorer/public/tx/2e48021fe60e8a57c70130a97b13c145d54e570235f4416da025857ce20e52d5) |

## Verificación

- `get_config` del contrato: admin y treasury en `GD6QUTSGLVKHUKP6UIS6ZCGU2OSLOKB6IPKR5TZWK2OLBNDH4CPU4WEU`, `fee_bps = 50`.
- Todas las transacciones son reales, firmadas por las wallets de las partes y
  verificables en https://stellar.expert/explorer/public/contract/CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y
- La misma garantía recorrió el ciclo completo: solicitud → aceptación → escrow
  → fondeo → propuesta → aceptación → liquidación.
- Documentación de la API: https://rental-guarantee-stellar.vercel.app/docs
