# ARCHITECTURE_CURRENT — El sistema tal como está hoy

Estado real de la arquitectura después del refactor SAFEXY (completado). Para el
análisis de seguridad ver `AUDIT_2026-12.md`; para las reglas de negocio,
`BUSINESS_RULES.md`.

## Stack

Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4 · Drizzle ORM sobre
Postgres (Neon, con `pg` y TLS validado) · Stellar SDK 17 + Freighter · contrato Soroban en Rust ·
Vitest · desplegado en Vercel.

## Estructura

```
src/app/                      páginas (Server Components) y rutas de API
  page.tsx                    home pública
  login, register             autenticación
  dashboard                   lista de garantías del usuario
  contracts/new               alta de garantía (envío por alias)
  contracts/[id]              ficha + acciones on-chain
  contracts/[id]/certificate  certificado QR/PDF imprimible
  how-to-fund, faq            guía de fondeo y preguntas frecuentes (públicas)
  profile, notifications      perfil, alias, wallet y avisos
  api/
    auth/{register,login,logout}
    contracts, contracts/[id], contracts/[id]/{accept,reject,cancel}
    contracts/[id]/chain      orquestación on-chain (11 pasos)
    contracts/[id]/onchain    lectura/sincronización con Soroban RPC
    users/{alias,lookup,wallet}
    cron/expire               expiración diaria (protegida con CRON_SECRET)
src/components/               Client Components (formularios, acciones, wallet,
                              certificado, inspector on-chain, simulador)
src/lib/
  auth.ts                     sesión JWT en cookie httpOnly + bcrypt
  api.ts                      respuestas de error con código estable
  alias.ts                    alias legible, normalización e historial
  business-rules.ts           FEE_BPS = 50 (0,5 %) y expiración a 30 días
  contract-state.ts           máquina de estados de la garantía
  money.ts                    decimal ↔ stroops (7 decimales, bigint)
  rate-limit.ts               límite por IP y scope
  env.ts                      configuración y detección de modo demo
  db/                         esquema Drizzle (16 tablas) y conexión (pool-config)
  i18n/                       diccionarios es/en, cookies de idioma y tema
  services/
    contracts.ts              negocio: alta, aceptación, rechazo, detalle,
                              expiración, notificaciones
    chain.ts                  orquestación on-chain en dos fases
    errors.ts                 catálogo de errores con código estable
  stellar/
    guarantee-contract.ts     construcción de llamadas, validación del XDR
                              firmado, fee-bump y envío
    network.ts                config de red, explorador y lecturas Horizon
    demo-signer.ts            firmante para la demo (sólo testnet)
    key-separation.ts         regla: la clave del servidor no es la admin
contracts/                    contrato Soroban (Rust) + 37 tests
scripts/                      migraciones, control de claves del build,
                              siembra demo y flujos end-to-end
```

## Backend

- **Autenticación**: `src/lib/auth.ts` — registro/login con bcrypt (cost 10),
  JWT firmado con `AUTH_SECRET`, cookie `rg_session` httpOnly de 7 días. Cada
  request vuelve a leer el usuario de la base y compara la `session_version`
  del token: cerrar sesión la incrementa e invalida todos los tokens anteriores,
  y borrar la cuenta invalida la sesión.
- **Negocio**: `src/lib/services/contracts.ts` — alta de garantía (crea
  propiedad opcional, referencia `SFX-AAAA-NNNNNN` con contador atómico y fila
  de garantía), aceptación/rechazo con motivo obligatorio, cancelación del
  garante, detalle por usuario, expiración y notificaciones. La expiración es
  una sola regla (`expireDue`) para la visita y el cron diario, re-chequeada en
  SQL dentro de una transacción: nunca pisa una garantía que cambió de estado
  y no duplica avisos.
- **Roles por garantía**, no por usuario: la misma persona puede ser garante en
  una y locador en otra. Cada operación chequea el rol (`roleOf` +
  `requireContractParty`).
- **Orquestación on-chain**: `src/lib/services/chain.ts` — un único endpoint
  (`POST /api/contracts/[id]/chain`) con **11 pasos** (`create`, `fund`,
  `cancel`, `propose`, `accept`, `reject`, `execute`, `return-unilateral`,
  `extend-propose`, `extend-accept`, `extend-cancel`). Funciona en dos fases:
  `startStep` valida rol/estado y construye el XDR para que el usuario firme en
  su wallet; `completeStep` **re-valida el XDR firmado** contra la llamada
  planeada (`assertMatchesCall`) antes de enviarlo. El registro del resultado
  (`applyStep`) corre en una transacción de base: se aplica entero o no se
  aplica.
- **Errores**: `AppError` con `ErrorCode` estable; la API serializa
  `{ error, code }` y el cliente traduce el código. Los errores inesperados se
  loggean en el servidor y vuelven genéricos.

## Capa Stellar

- `buildCallXdr` arma la transacción con una sola operación y la prepara por
  simulación.
- `assertMatchesCall` es la barrera de seguridad: envelope v1, una sola
  operación, invocación al contrato correcto, función exacta, argumentos byte a
  byte, y auth entries que sólo autorizan al contrato de la garantía.
- `buildFeeBumpXdr` + `submitSignedXdr`: con `STELLAR_SPONSOR_FEES=true` la
  plataforma paga la fee de red para que el usuario sólo necesite USDC (hoy
  está apagado en producción: las cuentas demo tienen XLM). Reintenta
  `TRY_AGAIN_LATER` y espera la confirmación.
- **Claves**: la clave del servidor sólo paga fees, envía pagos ya acordados y
  hace lecturas. La admin del contrato es otra cuenta (wallet del proyecto en mainnet,
  multisig 2-de-2 desde el 23/12); ver `MAINNET_DEPLOY.md`. cada build lo verifica. Ver `CLAVES.md`.
- **Modo demo**: si falta configuración de cadena, el flujo completo corre
  off-chain y las operaciones se marcan `simulated`.

## Contrato Soroban

`contracts/safexy-guarantee` (37 tests): roles por garantía con `require_auth`,
`locked` monótono decreciente, sin doble liberación, devoluciones parciales
sucesivas, extensión con top-up o devolución de diferencia, comisión
`fee_bps` (techo 5 %) **sólo sobre lo devuelto al garante**, y consumo del
`Agreement` antes de transferir (anti reentrancy). Incluye un árbitro
designado por ambas partes (sin uso en la app), traspaso de admin en dos pasos
y bumps de TTL. Ver `SMART_CONTRACT.md` y `BLOCKCHAIN.md`.

## Base de datos

Doce tablas, detalladas en `DATABASE.md`. Únicos en email, alias, referencia,
`invite_token` (legado), `contract_id` y `on_chain_id`; claves foráneas con
`onDelete: restrict` en las entidades fuertes y `cascade` en las tablas hijas;
17 `CHECK` constraints sobre montos, fechas y `locked <= funded`.

## Flujo actual completo

```
registro → alta de garantía enviada por alias → el locador acepta o rechaza
(con motivo) → el garante registra y financia el escrow on-chain → ACTIVE
→ cualquiera pide la devolución → propuestas y contraofertas → aceptación
→ execute_settlement paga el split (comisión sólo sobre lo devuelto al garante)
→ COMPLETED. En paralelo: extensiones con aumento/disminución y devolución
unilateral del locador. Si nadie acepta dentro del mes siguiente al inicio
del período, se cancela sola.
```

## Estado del refactor

El plan original de este documento ya se ejecutó completo. Lo que se cambió:

| Área | Estado |
| --- | --- |
| Alias único + historial | ✅ hecho |
| Roles por garantía (garante/locador) | ✅ hecho |
| Garantía como entidad principal, propiedad opcional | ✅ hecho |
| Envío por alias (en vez de link de invitación) | ✅ hecho |
| Estados `REJECTED` y `EXPIRED` | ✅ hecho |
| Devolución total/parcial + unilateral con motivo | ✅ hecho |
| Extensiones con aumento y disminución | ✅ hecho |
| Comisión configurable (0,5 %) en un solo lugar | ✅ hecho |
| Expiración automática a los 30 días | ✅ hecho |
| Notificaciones tipadas y traducibles | ✅ hecho |
| UX nueva (home, panel, ficha, certificado, FAQ) | ✅ hecho |

Deudas conocidas y plan de remediación: ver `AUDIT_2026-12.md`.

## Qué NO se toca

Las integraciones reales de Stellar/Soroban/USDC y la validación de seguridad
del XDR. Si un flujo nuevo excede lo que el contrato permite, se documenta el
límite y se decide explícitamente (ver `BLOCKCHAIN.md`).

## Ampliación (2026-12-19): Safexy Core y mainnet

- API de partners `/api/v1` (API keys con scopes), webhooks firmados con cola
  de reintentos, `/docs` + OpenAPI (`src/app/api/v1/*`, `src/lib/services/webhooks.ts`).
- `src/proxy.ts`: guarda central de rutas privadas (Next.js 16).
- Contrato desplegado en **mainnet** (`CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y`):
  `MD/MAINNET_DEPLOY.md`.
