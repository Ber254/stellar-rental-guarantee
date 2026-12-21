# CHANGELOG — Decisiones funcionales

Sólo decisiones de producto y reglas de negocio. Los cambios de código viven en
el historial de git.

## Para quien retome el trabajo (Devin u otro agente)

**Trabajá sobre `main`.** Es la única rama con trabajo vivo y está siempre
sincronizada con `origin/main`. Las ramas `claude/*` y `devin/*` son restos de
trabajos anteriores: todas están mergeadas salvo
`devin/1789997333-safexy-notifications-i18n`, cuyo único valor —los tests de
integración del ciclo de la garantía— ya se rescató en `main`; el resto de esa
rama es obsoleto (migración duplicada y modelo de notificaciones anterior) y no
se va a mergear.

Antes de tocar código: `MD/HANDOFF_DEVIN.md` (estado, qué hacer, invariantes y
convenciones) y `MD/README.md` (índice de la documentación).

El flujo completo contra el contrato de testnet está verificado varias veces con
cuentas fondeadas: ver `MD/VERIFICATION.md`.

## 2026-09-20

- Se crea el context package `/MD` y se documenta el sistema actual antes de
  empezar el refactor a SAFEXY (`ARCHITECTURE_CURRENT.md`).
- Se define el modelo: la garantía es la entidad central; garante y locador son
  roles **de la garantía**, no del usuario.
- Se define el alias como máscara legible y modificable sobre un `user_id`
  inmutable; las garantías referencian siempre al `user_id`.
- Se fija la comisión en **0,05 % del valor devuelto**, cobrada al devolver y
  configurada en un único módulo.
- Se fija la expiración automática: pendiente por más de un mes desde el inicio
  del período → cancelación y liberación de fondos.
- Se define el conjunto de estados visibles y su mapeo con los internos;
  se agregan `REJECTED` y `EXPIRED`, que hoy no existen.
- Devolución parcial: el remanente queda bloqueado y la garantía sigue activa
  con el monto reducido. Pendiente de elegir la implementación (cerrar-y-recrear
  vs. liberación parcial en el contrato) — ver `BUSINESS_RULES.md`.
- Se conservan sin cambios la integración real con Stellar/Soroban/USDC, la
  validación del XDR firmado, la autenticación, los idiomas (es/en) y los temas
  (modern/retro).

## 2026-09-20 (continuación — auditoría y consolidación)

- **Motivo:** se retomó el trabajo con la consigna de auditar el repo antes de
  tocar nada. Hallazgo clave: el trabajo de Devin descrito arriba no estaba en
  `main` — vivía en dos Pull Requests abiertos y nunca mergeados:
  - PR #1 `devin/1789647103-i18n-themes` — i18n es/en + temas modern/retro.
  - PR #2 `devin/1789910654-safexy-md` — el `/MD` completo (12 documentos) +
    reescritura del contrato (`contracts/rental-guarantee` →
    `contracts/safexy-guarantee`) con saldo `locked` para devoluciones
    parciales, comisión configurable (`fee_bps`, tesorería on-chain) y
    extensión (`propose_extension`/`accept_extension`), ya **redesplegado en
    testnet** (`CCAT2N5JSRUO2UJDB7RFSUG2FWUO2X77VJBSVLVTZI2VDZOSOYSH76LV`),
    27 tests de Rust en verde.
  - **Impacto:** ambas ramas se mergearon sin conflictos a
    `claude/dreamy-curie-eopllt` (base `main`). `npm run lint`,
    `npm run typecheck`, `npm test` (22/22) y `npm run build` quedaron en
    verde; `cargo test` en `contracts/` sigue en 27/27. Los PRs #1 y #2 siguen
    abiertos en GitHub — no se cerraron, quedan a criterio del dueño del repo.
- Se corrige `BUSINESS_RULES.md`: la sección de devolución parcial recomendaba
  todavía la opción "cerrar y recrear" como entrega inicial, pero el PR #2 ya
  había implementado y verificado en testnet la opción de liberación parcial
  dentro del contrato. Documento actualizado para reflejar lo que realmente
  está desplegado.
- **Riesgo identificado (no resuelto todavía):** el cliente TypeScript
  (`src/lib/stellar/guarantee-contract.ts`), los servicios
  (`src/lib/services/contracts.ts`, `chain.ts`) y el esquema de base de datos
  (`src/lib/db/schema.ts`, tablas `rental_contracts`/`guarantees`/`proposals`)
  siguen apuntando a la interfaz v1 del contrato viejo
  (`create_guarantee`/`propose_distribution`/`release_funds` sobre
  `tenant`/`landlord`, sin comisión, sin extensión, sin saldo parcial) y a
  `SOROBAN_CONTRACT_ID` vacío (modo demo). Nada de esto mueve fondos reales
  hoy porque todo corre en modo simulado, pero es el motivo por el que **no**
  se tocó el esquema de base de datos ni las rutas de API en esta sesión:
  renombrar columnas (`tenant_id` → `guarantor_id`) o cambiar la forma de
  `guarantees` en un solo paso sin reescribir a la vez servicios, rutas y UI
  habría dejado el build roto. Es trabajo real pendiente, no una decisión de
  arquitectura abierta: el contrato v2 y el modelo de datos objetivo ya están
  definidos en `BLOCKCHAIN.md` y `DATABASE.md`.

### Próximos pasos, en orden

1. Migrar `src/lib/stellar/guarantee-contract.ts` a la interfaz v2
   (`create_guarantee`/`fund_guarantee`/`propose_settlement`/
   `accept_settlement`/`execute_settlement`/`return_to_guarantor`/
   `propose_extension`/`accept_extension`/`quote_fee`, roles
   `guarantor`/`landlord`).
2. Migrar el esquema (`users.alias` + `user_alias_history`,
   `rental_contracts` → conceptualmente `guarantees` con `guarantor_id`,
   estados `REJECTED`/`EXPIRED` + `rejection_reason`, tablas `returns` y
   `extensions`, `notifications.kind`) con una migración Drizzle generada
   (`npm run db:generate`), revisada a mano, no editada.
3. Reescribir `src/lib/services/contracts.ts` y las rutas de
   `src/app/api/contracts/**` sobre el nuevo esquema y el cliente v2:
   alta por alias (no por link), aceptar/denegar con motivo, solicitar
   devolución total/parcial, devolución unilateral del locador, extensión.
4. Expiración automática (chequeo perezoso al leer + job) según
   `BUSINESS_RULES.md`.
5. UI: perfil con alias, dashboard "Mis garantías" / "Garantías a mi favor",
   flujo de devolución/extensión, FAQ y "¿Cómo funciona?" por pantalla.
6. Actualizar `SOROBAN_CONTRACT_ID` en `.env`/Vercel al contrato v2 una vez
   el cliente esté migrado.

## 2026-09-20 (continuación — integración completa de la capa de aplicación)

Se ejecutaron los 6 pasos del backlog anterior. Cambios principales (el
detalle de cada archivo vive en el historial de git de la rama
`claude/dreamy-curie-eopllt`):

- **Cliente Stellar v2** (`src/lib/stellar/guarantee-contract.ts`): habla la
  interfaz completa de `safexy-guarantee` (`create_guarantee`,
  `fund_guarantee`, `cancel_guarantee`, `propose_settlement`,
  `accept_settlement`, `reject_settlement`, `execute_settlement`,
  `return_to_guarantor`, `propose_extension`, `accept_extension`,
  `cancel_extension`, `quote_fee`).
- **Esquema** (`src/lib/db/schema.ts` + `drizzle/0001_safexy_model_v2.sql`):
  alias/`user_alias_history`, roles `guarantor`/`landlord`, propiedad
  opcional, `REJECTED`/`EXPIRED` + motivo, tabla `extensions`,
  `guarantees.locked_amount`/`funded_amount` (saldo vivo, no el monto fijo
  original), `notifications.kind`. Aplicada y probada contra un Postgres real.
- **`src/lib/business-rules.ts`**: único lugar para la comisión (0,05 %,
  redondeo hacia arriba al stroop) y el umbral de expiración por falta de
  aceptación (30 días desde el inicio del período).
- **`src/lib/alias.ts`**: normalización, validación de formato, verificación
  de disponibilidad y registro de historial al cambiar de alias.
- **Servicios** (`src/lib/services/contracts.ts`, `chain.ts`): alta por
  alias (ya no por link de invitación — se eliminó `/invite/[token]` y
  `/api/invites/[token]`), aceptar/rechazar con motivo obligatorio,
  expiración perezosa (`applyPendingExpiry`, corre en cada lectura), 11 pasos
  de cadena (`create`, `fund`, `cancel`, `propose`, `accept`, `reject`,
  `execute`, `return-unilateral`, `extend-propose`, `extend-accept`,
  `extend-cancel`). Las devoluciones parciales, la devolución unilateral y
  las extensiones se modelan reutilizando `proposals`/`agreements` (con un
  `kind` nuevo) en vez de tablas separadas — ver `DATABASE.md`.
- **API**: nuevas rutas `POST /api/contracts/[id]/accept`,
  `GET /api/users/lookup`, `GET`/`PATCH /api/users/alias`; `reject` ahora
  exige `{ reason }`; `chain` acepta los payloads de devolución unilateral y
  extensión.
- **UI**: alta con alias + apellido y verificación de disponibilidad en vivo
  (registro y perfil), alta de garantía por alias con verificación previa del
  locador, dashboard partido en "Garantías que di" / "Garantías a mi favor",
  detalle de garantía con todas las acciones nuevas (solicitar devolución
  total/parcial, aprobar/rechazar con motivo, devolución unilateral,
  proponer/aceptar/retirar extensión), página de perfil (alias, wallet, monto
  comprometido), página `/faq` con las 15 preguntas mínimas del brief, y un
  `¿Cómo funciona?` colapsable en el detalle de la garantía (oculto por
  defecto). Página `/notifications` + contador de no leídas en el header.
- **Referencia**: prefijo de garantía `RG-` → `SFX-` (`SFX-2026-000123`).

**Verificado end-to-end** contra un Postgres real y el servidor Next.js en
modo simulado (sin contrato desplegado): registro, creación por alias,
aceptar/rechazar con motivo, fondeo, dos devoluciones parciales sucesivas más
una devolución unilateral que cierra la garantía, y una extensión con aumento
seguida de una extensión con disminución — en todos los casos el saldo
bloqueado y el estado terminan donde deberían. `npm run lint`,
`npm run typecheck`, `npm test` (24/24) y `cargo test` (27/27) en verde.

**Pendiente (no bloqueante, documentado para continuar):**

1. Correr el mismo flujo contra el contrato v2 ya desplegado en testnet
   (requiere cuentas fondeadas con USDC de prueba; ver `TESTNET.md`).
2. `notifications.title`/`body` siguen en inglés y ya renderizados; falta
   traducir por `kind`.
3. El perfil muestra el monto comprometido en garantías, no el saldo real de
   la wallet (requeriría consultar el balance USDC en Horizon).
4. La expiración por falta de aceptación y por vencimiento de período es
   perezosa (corre al leer una garantía); no hay todavía un job en segundo
   plano para garantías que nadie vuelve a abrir.
5. No se agregó un test de integración automatizado para los flujos de
   devolución parcial/unilateral/extensión — se verificaron manualmente con
   un script (`scripts/demo-flow.ts` cubre la negociación; el resto se probó
   ad hoc y no quedó como test del repositorio).

## 2026-09-21 — Cierre de huecos contra el mensaje original

Revisión punto por punto del mensaje original (regla 10, 14, 8/21, 22) contra
lo implementado; se encontraron y cerraron cuatro huecos reales:

1. **Editar/cancelar antes de la aceptación** (regla 10: "Antes de ser
   aceptada: puede editarse; puede cancelarse"). Antes sólo se podía cancelar
   después de que el locador aceptaba y antes de fondear. Ahora, mientras la
   garantía está `PENDING_ACCEPTANCE`, el garante puede:
   - Editar monto, alquiler, fechas y notas (`PATCH /api/contracts/[id]`,
     `updatePendingContract`). No se puede cambiar el locador ni el alias —
     eso es crear una garantía nueva, no editar la existente.
   - Cancelarla directamente (`POST /api/contracts/[id]/cancel`,
     `cancelPendingContract`), sin pasar por el escrow porque todavía no hay
     nada registrado on-chain.
2. **Motivo obligatorio al rechazar una devolución.** El rechazo de la
   invitación ya lo exigía; el rechazo de una propuesta de devolución durante
   la negociación no tenía campo en la UI y era opcional en el backend.
   Ahora `chain.ts` rechaza el paso `reject` con `reasonRequired` si no hay
   motivo, y la UI muestra el campo obligatorio.
3. **Saldo disponible real** (regla 8/21: "saldo disponible = fondos en la
   wallet − comprometido"). Se agregó `fetchUsdcBalance` (lee el balance USDC
   de Horizon para la wallet del usuario) en `src/lib/stellar/network.ts`. El
   perfil ahora muestra el saldo disponible real (`balance − comprometido`)
   cuando hay un emisor de USDC configurado (`STELLAR_USDC_ISSUER`); en modo
   demo, sin emisor configurado, sigue mostrando sólo lo comprometido, con la
   etiqueta que ya aclaraba esa limitación.
4. **"¿Cómo funciona?" en cada pantalla importante** (regla 22). Estaba sólo
   en el detalle de la garantía. Se agregó también en el dashboard y en el
   alta de nueva garantía, con texto propio de cada pantalla, siempre
   colapsado por defecto.

Efecto colateral corregido de paso: `proposePayloadSchema` exigía
`toGuarantor`/`toLandlord` incluso para el paso `reject` (que sólo necesita
`reason`), lo que rompía el request con un 422 antes de llegar a la
validación de negocio. Se separó en `proposePayloadSchema` (campos opcionales,
para la validación de forma en la ruta) y `settlementAmountsSchema` /
`proposeWithReasonSchema` (campos requeridos, usados dentro de `propose`).

Verificado con dos escenarios nuevos contra un Postgres real (edición +
cancelación pendiente, incluyendo que el locador no puede editar ni aceptar
una garantía ya cancelada; rechazo de devolución sin motivo devuelve 400
`reasonRequired` y con motivo pasa) además de repetir los cinco escenarios
anteriores para confirmar que no se rompió nada. `lint`, `typecheck`,
`vitest` (24/24) y `next build` en verde.

**Lo que sigue pendiente** (sin cambios respecto a la entrada anterior): job
de expiración en segundo plano, notificaciones traducidas, tests
automatizados en el repo, verificación contra testnet real, y la decisión
sobre el link de invitación como fallback.

## 2026-09-21 — Job de expiración, notificaciones traducidas, tests, decisión de alcance

Cierre de los cuatro puntos que quedaban en la lista de prioridades anterior.

1. **Job de expiración en segundo plano.** `expireStaleContracts()` en
   `contracts.ts` reutiliza exactamente la misma regla que el chequeo
   perezoso (`applyPendingExpiry`), pero barre todas las garantías
   `PENDING_ACCEPTANCE`/`ACTIVE` en vez de una sola. Expuesto en
   `GET /api/cron/expire`, protegido con `CRON_SECRET` (rechaza toda
   request si no está configurado — no hay modo abierto, porque esto puede
   cancelar o vencer garantías reales). `vercel.json` lo programa a diario
   vía Vercel Cron; fuera de Vercel, cualquier scheduler puede pegarle con
   `Authorization: Bearer $CRON_SECRET`.
2. **Notificaciones traducidas.** `notifications.kind` pasó a `NOT NULL` y
   se agregó `notifications.data` (jsonb) con los valores de interpolación.
   `notify()` ya no recibe `title`/`body` armados en inglés, sólo `kind` +
   `data`; el kind se granularizó (por ejemplo `GUARANTEE_REJECTED` se
   separó en `GUARANTEE_REJECTED_BY_LANDLORD`, `GUARANTEE_WITHDRAWN` y
   `GUARANTEE_CANCELLED_UNFUNDED`, que antes compartían un mensaje
   ambiguo). El diccionario tiene `notifications.titles[kind]` y
   `notifications.bodies[kind]` en ambos idiomas; la página de
   notificaciones interpola en el idioma de quien la lee, no del que la
   generó. Filas viejas (`data` null) siguen mostrando su texto en inglés
   ya guardado, como fallback.
3. **Tests automatizados.** `business-rules.test.ts` y `alias.test.ts`
   (puros, sin DB) más `services/settlement-flows.integration.test.ts`, que
   corre contra un Postgres real y codifica exactamente los escenarios que
   se venían verificando a mano: devoluciones parciales sucesivas + una
   devolución unilateral que cierra la garantía, que un settlement no puede
   superar el saldo bloqueado, motivo obligatorio al rechazar, extensión
   con aumento y con disminución, editar/cancelar sólo antes de la
   aceptación (y que el locador no puede hacerlo), expiración automática, y
   que la comisión se cobra sólo sobre lo que recibe el garante. La suite
   se salta sola (`describe.skipIf`) si no hay una base de datos
   alcanzable, así que no rompe un entorno sin Postgres (por ejemplo, si
   algún día se corre `npm test` en el build de Vercel).
4. **Decisión de alcance: no se repone el link de invitación.** El modelo
   SAFEXY ya asume que el locador tiene cuenta (alta por alias, "si se
   envió a un alias inexistente no se permite"); un fallback por link
   reabriría el caso que el modelo descarta a propósito. Se documenta como
   decisión cerrada en `BUSINESS_RULES.md`, no como pendiente.

Nota operativa para quien aplique `0002_notifications_data_kind.sql` sobre
una base con datos de demo previos a este cambio: el `ALTER TYPE` del enum
de notificaciones falla si hay filas con un valor de `kind` que ya no
existe (por ejemplo `GUARANTEE_REJECTED`). Sobre una base sin datos reales
(testnet/demo), lo más simple es vaciar `notifications` antes de migrar.

Verificado: los tres scripts de verificación manuales anteriores
(`demo-flow.ts` + los dos scripts ad hoc de las sesiones previas) se
volvieron a correr contra Postgres real después de estos cambios y siguen
pasando; se confirmó además que una notificación nueva se renderiza en
español con los datos interpolados correctamente. `lint`, `typecheck`,
`vitest` (43/43, siete de ellos de integración contra Postgres real),
`next build` y `cargo test` (27/27) en verde.

**Pendiente real:** correr contra el contrato desplegado en testnet con
cuentas fondeadas (sigue sin poder hacerse desde este entorno de
desarrollo, que no tiene salida de red a Stellar ni a Postgres externo).

## 2026-10-03 — Verificación end-to-end contra el contrato v2 en testnet

Cerrado el último pendiente real del repo. Se levantó un entorno local completo
(Postgres descartable en `127.0.0.1:5433`, migraciones `0000`–`0002`, servidor
Next.js con `.env.local` apuntando a testnet y al contrato v2) y se corrió
`scripts/demo-flow.ts` con las cuentas de testnet `guarantor`
(`GDGZ7E2PJZ33M2X7EDDZ65KJCJWQP5QCZWDEBHSBRNHNQRYCGMHXJGBH`) y `landlord`
(`GBYME6KARFMF4GX62SOH6WWJJXBOUKZNBJN3XOPOYQUOG3RGF4A3HX5A`).

Resultado (`SFX-2026-000101`, on-chain id `2026000101`): registro por alias,
aceptación del locador, fondeo de 1000 USDC, pedido de devolución total,
contraoferta 700/300, contraoferta 850/150, aceptación y ejecución —
**transacciones reales**, no simuladas.

Verificación on-chain y de balances (previo → posterior):
- `get_guarantee(2026000101)` → `funded = 1000`, `locked = 0`, `state = Closed`.
- Garante: 1849,575 → **1699,15** USDC (−1000 fondeado + 849,575 devuelto).
- Locador: 150 → **300** USDC (+150).
- Tesorería: 0,575 → **1,00** USDC (+0,425 = 0,05 % de los 850 devueltos).

El split 850/150 y la comisión de 0,05 % sobre lo devuelto al garante coinciden
exactamente con lo esperado. Quedan confirmados `SOROBAN_CONTRACT_ID =
CCAT2N5J...` y el SAC de USDC `CDSA3RLX...` como los del contrato v2.

Nota operativa: `contract_counters` se inicializó en 100 para no colisionar con
las garantías `1`/`2` que ya existían en testnet de la verificación previa.

**Pendiente real:** ninguno en el flujo principal. Queda el paso a mainnet y la
decisión de producto que implica — fuera del MVP, que es testnet por diseño.

## 2026-11-08 — Semana 1 Instaward: devoluciones parciales sucesivas on-chain

Ejecutado el entregable de la **Semana 1** del SOW (`scripts/partial-returns-flow.ts`)
contra el contrato v2 en Stellar testnet (`CCAT2N5JSRUO2UJDB7RFSUG2FWUO2X77VJBSVLVTZI2VDZOSOYSH76LV`),
forzando el flujo real de firma en 2 pasos (`startStep` → XDR firmado por la
wallet → `completeStep` con validación `assertMatchesCall` → envío a Soroban RPC).

### Ajustes de integración resueltos al correr contra la red real

1. **Validación de cuenta origen en `assertMatchesCall` (`guarantee-contract.ts` / `chain.ts`)**:
   se verifica que `tx.source` coincida con la wallet de la parte que ejecuta el
   paso (`expectedSource`), además del contrato, método y argumentos, y se
   reintentan envíos cuando Soroban RPC responde `TRY_AGAIN_LATER`.
2. **Numeración de rondas y auto-aceptación en `chain.ts`**: en devoluciones
   parciales sucesivas, `round` ahora continúa la secuencia histórica de la
   garantía (`lastProposalRound + 1`) en lugar de reiniciarse a `1` tras cada
   liquidación parcial; además se bloquea off-chain que quien propuso acepte su
   propia propuesta.
3. **Contraofertas parciales en UI (`contract-actions.tsx`) y validación de
   monto cero (`money.ts`)**: se habilitó el campo editable para el locador en
   contraofertas para permitir repartos parciales (`toGuarantor + toLandlord <= locked`),
   se limpian los inputs tras cada paso y `amountsWithinLocked` rechaza
   propuestas `0 / 0`.
4. **Aislamiento de tests de integración (`settlement-flows.integration.test.ts`)**:
   se fuerza modo simulado en la suite de Postgres cuando `.env.local` tiene
   cargadas las variables de testnet, y se amplió el test para cubrir dos
   devoluciones parciales negociadas sucesivas antes de la devolución unilateral
   (44/44 tests en verde).

### Evidencia on-chain (`SFX-2026-000102`, on-chain id `2026000102`)

| Paso | Operación Soroban | Tx hash | Explorer |
| --- | --- | --- | --- |
| 1. Registro | `create_guarantee(2026000102, 1000 USDC)` | `4eacf18f2bec60137c9774becadc0bda05d9907612223b209d6170bc8dcf16e3` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/4eacf18f2bec60137c9774becadc0bda05d9907612223b209d6170bc8dcf16e3) |
| 2. Fondeo | `fund_guarantee(2026000102)` | `efcd03fb379ac02f9db759c32c2c6135a3ebf224562e873b7a50250cf9f72f59` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/efcd03fb379ac02f9db759c32c2c6135a3ebf224562e873b7a50250cf9f72f59) |
| 3. Parcial #1 — propuesta garante | `propose_settlement(350 / 0)` | `e30dc41d6a0b995dd3867843f4167152d342cb9e9f2a1a003228d7371637ce7f` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/e30dc41d6a0b995dd3867843f4167152d342cb9e9f2a1a003228d7371637ce7f) |
| 4. Parcial #1 — contraoferta locador | `propose_settlement(250 / 50)` | `e09a05153e69a0c9fd0531f2360072bb80d065b3d592fff577d4d19723173ab2` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/e09a05153e69a0c9fd0531f2360072bb80d065b3d592fff577d4d19723173ab2) |
| 5. Parcial #1 — aceptación garante | `accept_settlement(2026000102)` | `587d1bc1f155a5223c2c71e92d982b0cb47dfa014dd5e20af8d315a7107e8ef5` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/587d1bc1f155a5223c2c71e92d982b0cb47dfa014dd5e20af8d315a7107e8ef5) |
| 6. Parcial #1 — ejecución | `execute_settlement(2026000102)` | `a024210adc300cec65af8716fa190d0146f5e3786f47b9692256d1b6af45f637` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/a024210adc300cec65af8716fa190d0146f5e3786f47b9692256d1b6af45f637) |
| 7. Parcial #2 — propuesta garante | `propose_settlement(300 / 0)` | `82c4902d13f2fd6d32d148c453036083b6e11ea872df98eedd0f3822d548ae19` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/82c4902d13f2fd6d32d148c453036083b6e11ea872df98eedd0f3822d548ae19) |
| 8. Parcial #2 — aceptación locador | `accept_settlement(2026000102)` | `faab3c3f3b41efe2dfdd0c0984c12aa3773b950906fc2c4c45be2effb6e654ac` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/faab3c3f3b41efe2dfdd0c0984c12aa3773b950906fc2c4c45be2effb6e654ac) |
| 9. Parcial #2 — ejecución | `execute_settlement(2026000102)` | `fcac62ed1c2b6cae23108a08ac2881c18294504b8c666339d384788195e88b49` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/fcac62ed1c2b6cae23108a08ac2881c18294504b8c666339d384788195e88b49) |

Verificación de estado on-chain y balances (antes → después de Parcial #1 → después de Parcial #2):
- `get_guarantee(2026000102)` tras Parcial #1: `funded = 1000` USDC, **`locked = 700` USDC**, `state = Active`.
- `get_guarantee(2026000102)` tras Parcial #2: `funded = 1000` USDC, **`locked = 400` USDC**, `state = Active`.
- Garante (`GDGZ7E…JGBH`): 1699,15 → **1248,875** USDC (−1000 fondeado + 249,875 neto en Parcial #1 + 299,85 neto en Parcial #2).
- Locador (`GBYME6…HX5A`): 300,00 → **350,00** USDC (+50 en Parcial #1 + 0 en Parcial #2).
- Tesorería (`GCBM7P…UZUB`): 1,00 → **1,275** USDC (+0,125 en Parcial #1 + 0,15 en Parcial #2 = 0,05 % de 550 USDC devueltos al garante).

## 2026-11-08 — Semanas 2, 3 y 4 Instaward: devolución unilateral, extensiones, demo pública y reporte consolidado

Cerrados los entregables restantes del SOW de 30 días:

### Semana 2 — Devolución unilateral del locador y extensiones (aumento y reducción) on-chain

Ejecutado `scripts/unilateral-and-extensions-flow.ts` contra el contrato v2 en
Stellar testnet (`SFX-2026-000103`, on-chain id `2026000103`) con firma de XDR en
2 pasos:

| Paso | Operación Soroban | Tx hash | Explorer |
| --- | --- | --- | --- |
| 1. Registro | `create_guarantee(2026000103, 600 USDC)` | `a59454541b03f4db9dab105c25cddbb511824b312310bad4a61d9b5f44640aa4` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/a59454541b03f4db9dab105c25cddbb511824b312310bad4a61d9b5f44640aa4) |
| 2. Fondeo | `fund_guarantee(2026000103)` | `3534565a9f3ffc75fb78c6e1de444f35136b4e6b0982fe1971d2b9a3ca0aadad` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/3534565a9f3ffc75fb78c6e1de444f35136b4e6b0982fe1971d2b9a3ca0aadad) |
| 3. Devolución unilateral #1 (parcial) | `return_to_guarantor(2026000103, 200 USDC)` | `ba2bd381ec8568a17a430d2429d30a8a2300f6b1f90b1260d67a242573b61076` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/ba2bd381ec8568a17a430d2429d30a8a2300f6b1f90b1260d67a242573b61076) |
| 4. Extensión aumento — propuesta (+300 top-up) | `propose_extension(2026000103, 2027-06-30, 700 USDC)` | `f6e2dad170ce58576e4a60d5c62b5ad008112c1a357c1740f04c0091d8269318` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/f6e2dad170ce58576e4a60d5c62b5ad008112c1a357c1740f04c0091d8269318) |
| 5. Extensión aumento — aceptación | `accept_extension(2026000103)` | `92b8a4a591e8ab30baaa2817fa41e8fc75027f45b7ae9d69acd396f4d6197ef1` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/92b8a4a591e8ab30baaa2817fa41e8fc75027f45b7ae9d69acd396f4d6197ef1) |
| 6. Extensión reducción — propuesta (−200 reembolso) | `propose_extension(2026000103, 2027-12-31, 500 USDC)` | `629a903d3057c24e9d9632efc4bc4bbf0d95e4dbe701b45a87b11c5fc8d4e863` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/629a903d3057c24e9d9632efc4bc4bbf0d95e4dbe701b45a87b11c5fc8d4e863) |
| 7. Extensión reducción — aceptación | `accept_extension(2026000103)` | `24ba11152cb342ef7b4ed678dc480046ed8f1da8d5999d5f1d0891d70cee397c` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/24ba11152cb342ef7b4ed678dc480046ed8f1da8d5999d5f1d0891d70cee397c) |
| 8. Devolución unilateral #2 (cierre) | `return_to_guarantor(2026000103, 500 USDC)` | `94e0e9768870c7f53650bb25bda0941db86fab40ccf9d1b4c7b1cfc222c3f5f6` | [stellar.expert](https://stellar.expert/explorer/testnet/tx/94e0e9768870c7f53650bb25bda0941db86fab40ccf9d1b4c7b1cfc222c3f5f6) |

Estado on-chain verificado tras cada mecánica (`get_guarantee(2026000103)`):
- Tras `fund`: `funded = 600` USDC, `locked = 600` USDC, `state = Active`.
- Tras devolución unilateral #1 (`200` USDC): `funded = 600` USDC, **`locked = 400` USDC**, `state = Active`.
- Tras extensión con aumento (`400 → 700` USDC): **`funded = 900` USDC**, **`locked = 700` USDC**, `endDate = 2027-06-30`, `state = Active`.
- Tras extensión con reducción (`700 → 500` USDC): **`funded = 900` USDC**, **`locked = 500` USDC**, `endDate = 2027-12-31`, `state = Active`.
- Tras devolución unilateral de cierre (`500` USDC): **`funded = 900` USDC**, **`locked = 0` USDC**, **`state = Closed`**.
- Balances en Horizon: garante `1248,875` → **`1248,425` USDC**; locador `350,00` → **`350,00` USDC**; tesorería `1,275` → **`1,725` USDC** (`+0,45` USDC = 0,05 % sobre los 900 USDC devueltos al garante).

### Semana 3 — Deploy público en Vercel y acceso rápido para evaluadores

- `scripts/migrate.ts` inicializa `contract_counters >= 200` (evitando colisiones con garantías previas en testnet) y asegura las cuentas de prueba `@alice.guarantor` (`alice@example.com`) y `@bob.landlord` (`bob@example.com`, contraseña `demo1234`) vinculadas a las wallets fondeadas de testnet.
- Se agregaron botones de acceso en 1 clic para evaluadores en `/login` (`src/components/auth-form.tsx`) y el walkthrough paso a paso en `MD/VERIFICATION.md` y `TESTNET.md`.

### Semana 4 — Reporte consolidado de verificación

- Creado `MD/VERIFICATION.md` con las 24 transacciones reales firmadas de las tres corridas end-to-end (`2026000101`, `2026000102`, `2026000103`), links directos a `stellar.expert`, estados on-chain, balances de Horizon, logs de ejecución y guía para evaluadores.

## 2026-11-10 — Comisión corregida a 0,5 % (mitad del 1 %)

Se corrige el valor de la comisión de plataforma: había quedado tipeada como
`0,05 %` (5 bps) en lugar de la **mitad del 1 % (`0,5 %` = 50 bps)** que era la
intención comercial desde el origen del proyecto.

- `src/lib/business-rules.ts`: `FEE_BPS = 50` (0,5 %). Con una devolución de
  `1.000 USDC` la comisión pasa a **`5,00 USDC`** y el neto a **`995,00 USDC`**.
- `contracts/safexy-guarantee`: el contrato ya era parametrizable en
  `fee_bps`; los tests ahora usan `50` (0,5 %) y siguen cubriendo el redondeo
  hacia arriba al stroop y la regla de cobrar sólo sobre lo devuelto al garante.
- UI, simulador de costo/rendimiento, textos de i18n (es/en), FAQ, deck y
  documentación (`BUSINESS_RULES.md`, `BLOCKCHAIN.md`, `FUNDING.md`,
  `USER_FLOWS.md`, `README.md`, `SMART_CONTRACT.md`, `TESTNET.md`) actualizados
  a 0,5 %.
- **Acción operativa pendiente:** el contrato ya desplegado en testnet conserva
  `fee_bps = 5`; para alinearlo hay que ejecutar `set_fee_bps(50)` desde la
  cuenta `admin` (`GCE5L7F…MWM7V`). No requiere redesplegar.
- Las corridas de verificación on-chain previas (`SFX-2026-000101/102/103`) se
  mantienen tal cual porque documentan lo que realmente ocurrió con la
  configuración vigente en ese momento (5 bps).
- Decisión de producto asociada: la comisión de los **corredores inmobiliarios**
  se cobra aparte, como honorario de gestión propio del corredor, para que el
  incentivo sea relevante para ellos.
## 2026-11-10 — Honorario de gestión inmobiliaria (fuera del escrow)

Pedido de producto de la reunión del 04/11: darle al corredor inmobiliario un
incentivo propio, en lugar de compartirle centavos de la comisión de Safexy.

- Nueva columna `rental_contracts.agency_fee_amount` (numeric 20,7) y
  `rental_contracts.agency_fee_label` (texto), migración
  `drizzle/0003_giant_eternals.sql` + backfill en `scripts/migrate.ts`.
- `createContractSchema` / `updateContractSchema` aceptan ambos campos como
  opcionales; se pueden editar sólo antes de la aceptación, igual que el resto.
- **El honorario no entra al escrow**: Safexy no lo cobra ni lo custodia. Se
  muestra en la ficha de la garantía, en el Certificado QR/PDF y en el link/QR
  de solicitud pre-cargada del Modo Inmobiliaria.
- El Modo Inmobiliaria (`/dashboard`) ahora permite fijar el honorario y el
  concepto antes de generar el link/QR, para que el corredor lo tenga listo al
  hablar con el inquilino/garante.
- Invariante respetado: `locked`/`funded` del contrato Soroban siguen siendo
  exclusivamente el monto de la garantía (test de integración
  `keeps the real-estate agency fee as informational data outside the escrow`).

## 2026-11-11 — Guía "cómo cargar USDC" y chequeo previo al depósito

Pregunta recurrente de los primeros contactos comerciales: *"¿cómo hacen para
cargar USDC en la garantía?"*. Se agrega soporte explícito en producto:

- Nueva página pública **`/how-to-fund`**: explica en 6 pasos el camino
  recomendado (comprar USDC en un exchange → retirar **por red Stellar** a la
  wallet propia → habilitar trustline → bloquear en Safexy), con advertencias
  sobre red equivocada, memo obligatorio, XLM para comisiones y la regla de que
  Safexy nunca pide la frase semilla.
- Nuevo panel **"¿Cómo cargo el USDC de la garantía?"** en la ficha de la
  garantía (visible para el garante mientras está `AWAITING_FUNDING`): lee
  Horizon y muestra si la wallet existe, si tiene trustline de USDC, si el saldo
  alcanza y si tiene XLM para la comisión, con un resumen "todo listo / falta X".
- `fetchAccountSnapshot` en `src/lib/stellar/network.ts` (cuenta, XLM, USDC,
  trustline) reutilizado por ese panel.
- Recordatorio de modelo: el dinero **nunca pasa por Safexy**; el garante firma
  una transferencia desde su wallet al contrato Soroban.

## 2026-11-16 — Contrato redesplegado con comisión 0,5 % y corrida completa desde la UI pública

- La clave del admin del contrato anterior (`GCE5L7F…MWM7V`) no está disponible,
  así que no se pudo ejecutar `set_fee_bps(50)`. Se desplegó el mismo código
  con `fee_bps = 50`: `CCR3OY2DAFWFQAWHOI3XCSDRYFENUQKR5RXSLI7FB5JOEWU7S5CPJZ53`
  (admin `GDN67WX…UL7J`, misma tesorería y mismo USDC). Vercel apunta al nuevo.
- La evidencia de las semanas 1 y 2 sigue en el contrato anterior (5 bps) y no
  se modifica.
- Se recorrió en la URL pública, sólo con la UI y las cuentas demo, todo el
  ciclo: crear, aceptar, depositar, dos devoluciones parciales, devolución
  unilateral y extensiones con aumento y disminución. Capturas y video en
  `MD/screenshots/ui-run/`, hashes en `MD/VERIFICATION.md` (Run 5).
- Guía para la revisora en lenguaje simple: `MD/GUIA_REVISORA.md`.

## 2026-11-30 — Plan de la etapa 2 y análisis de competencia

- Se documenta el **plan de la segunda etapa** (`MD/PLAN_ETAPA_2.md`) para el
  checkpoint con BAF: los tres entregables del SOW cerrados, los aprendizajes de
  customer discovery y la hipótesis de la etapa 2 — **Safexy Core**, el motor de
  garantías expuesto como API para que una fintech o institución lo ofrezca
  dentro de su producto. La app queda como implementación de referencia.
- Sobre el honorario de gestión: puede canalizarse a cualquier institución que
  adopte la tecnología, porque lo factura ella y vive fuera del escrow. La
  participación en la comisión de plataforma (revenue share) se define recién
  con el piloto sobre la mesa: en el documento no se fija ningún porcentaje.
- Nuevo `MD/COMPETENCIA.md`: garantía propietaria, seguro de caución (3 % a 6 %
  del contrato), fianza bancaria y depósito en efectivo, más el estado en
  blockchain. Safexy cobra 0,5 % sobre lo devuelto y el dinero queda realmente
  bloqueado.
- Decisión de redacción: el giro B2B **no** se presenta como "Safexy se
  transforma en solo una tecnología" (suena a abandono del producto), sino como
  **"el mismo motor, dos canales"**.

## 2026-12-04 — Cierre del Instaward: evidencia subida y formulario enviado

- Se aplicó el **Manual para subir evidencias** de BAF: carpeta de Drive
  `AR · Safexy` con `00 · SOW`, una carpeta por entregable con los nombres del
  SOW (`Remaining mechanics run on-chain`, `Public demo deployment`,
  `Evidence report`) y archivos nombrados `E#-## · Qué muestra`.
- **Carpeta raíz** compartida como *Cualquier persona con el enlace · Lector* y
  verificada abriendo sin sesión. Link y detalle en `MD/ENTREGA_STELLAR.md`.
- **Ficha de entrega** completa, fila por fila contra la sección 6.1 del SOW.
  Fecha exacta del depósito: **2026-11-04**.
- **Formulario de cierre** (Sprint Closeout Submission) enviado, vinculado al
  registro `Safexy · Argentina · Daniela Henao`.
- El video `demo-ui-completo.webm` se subió manualmente a `02 · Entregable 2`
  como `E2-01`: la carpeta queda completa, sin pendientes.

## 2026-12-06 — Aplicación al Instaward 2 (cohort de diciembre)

- **Aplicación enviada** al cohort de diciembre de Instawards LATAM
  (formulario de BAF) y recibida con confirmación por mail al contacto
  principal. Deadline era el 07/12; se mandó el 06/12.
- **Alcance pedido — Safexy Core:** (1) API headless en testnet con sandbox,
  API keys por socio y webhooks firmados; (2) piloto con una institución, con
  5 a 10 garantías reales ejecutadas por fuera del equipo; (3) revisión de
  seguridad publicada del contrato y de la ruta de firma, con deploy a mainnet
  **sin fondos reales**.
- **Monto:** hasta 5.000 USD pagos en **XLM** a la wallet del equipo
  (`GCDC…KAKA`, misma que el Instaward 1). Reparto 2.000 / 1.500 / 1.500.
- Sprint sugerido a partir del 15/12/2026. Próximo paso declarado: SCF Build.
- Documentos: `MD/INSTAWARD2_APPLICATION_EN.md` (respuestas campo por campo,
  todo en inglés porque SDF lo exige) y `MD/SOW_ETAPA_2.md` (versión en
  español). SOW adjunto: `SAFEXY-SOW-Stage2-EN.docx`.
- Siguiente paso del proceso: BAF revisa, conecta con Daniela para ajustar el
  sprint, y recién ahí va a SDF para la decisión final.

## 2026-12-06 — Auditoría de seguridad de punta a punta

Se revisó todo el proyecto (contrato, capa de firma, API, auth, base de datos,
scripts y frontend) y se documentó en `MD/AUDIT_2026-12.md`. Los hallazgos
están verificados sobre el código, no inferidos.

Correcciones aplicadas hoy:

1. **Credenciales demo fuera de producción (severidad alta).**
   `scripts/migrate.ts` se corre en cada build y creaba `alice@example.com` /
   `bob@example.com` con password `demo1234` en la base. Ahora el seeding está
   condicionado a `NEXT_PUBLIC_DEMO_MODE === "true"`.
2. **`cancel` ahora exige rol garante.** En `chain.ts` cualquier parte podía
   cancelar una garantía sin fondear; la UI y `cancelPendingContract` ya lo
   limitaban al garante. Se alineó el servidor.
3. **La API dejó de filtrar mensajes internos.** El 500 respondía
   `error.message` (mensajes de Postgres, del SDK); ahora responde genérico y
   el detalle queda en el log.
4. **Rate limiting en `/api/contracts/[id]/chain`.** Es el único endpoint que
   mueve estado de escrow y gasta fee-bumps de la plataforma.

Quedan pendientes, priorizados en el informe: transacción de base de datos en
`applyStep`, rate limit del resto de endpoints de dinero, revocación de
sesiones, validación de UUID y checksum StrKey, `CHECK` constraints, unificación
de la expiración y HMAC en el webhook de notificaciones.

**Segunda ronda (mismo día).** Se cerraron además:

- **`applyStep` es atómico**: todo paso on-chain corre dentro de
  `db.transaction`, incluido `setStatus`. Un fallo a mitad hace rollback
  completo en vez de dejar la base a medias.
- **Rate limiting** en `accept`, `reject`, `cancel`, `POST /onchain` y el GET
  público de aliases.
- **`id` inválido responde 404** en vez de un error de Postgres.
- **Checksum StrKey** en las tres validaciones de direcciones del servidor.
- **Firma HMAC** en el webhook de notificaciones (`x-safexy-signature`).

Sólo quedan abiertos, con su esfuerzo estimado en `AUDIT_2026-12.md`: las
`CHECK` constraints, la revocación de sesiones, la unificación de la expiración,
la validación del TLS de Neon y la concentración de la clave de plataforma (que
es de diseño, no un bug).

También se reescribió `MD/ARCHITECTURE_CURRENT.md`: describía el refactor
previo (6 pasos, referencias `RG-`, link de invitación) como si fuera el estado
actual, cuando ese refactor ya está completo.

**Tercera ronda (mismo día).** Se cerraron los pendientes de la auditoría:

- **Paridad de comisión TypeScript ↔ Rust:** vectores compartidos en
  `contracts/safexy-guarantee/test_vectors/fee.txt`, usados por los dos
  lenguajes. No cambia la comisión (sigue en 0,5 %).
- **`CHECK` constraints** en la base (migración `0004`).
- **Revocación de sesiones:** cerrar sesión invalida todos los tokens anteriores
  del usuario (migración `0005`, `users.session_version`).
- **Expiración unificada:** una sola regla para la visita y el cron, sin
  carreras ni notificaciones duplicadas.
- **TLS de Neon con validación de certificado.**
- **Hallazgo nuevo, corregido (A2):** con Neon, la app usaba un driver sin
  transacciones, así que la corrección atómica de `applyStep` habría roto los
  pasos on-chain en producción. Ahora usa `pg` para cualquier base.
- Los tests de integración usan fechas relativas a hoy: los anteriores tenían
  fechas fijas de 2026 y empezaban a fallar solos a fin de año.

Queda abierta sólo la decisión de diseño sobre `PLATFORM_SECRET_KEY` (dos claves
o multisig antes de mainnet).

**Limpieza (mismo día).**

- Se quitó la dependencia `@neondatabase/serverless`: ya no se usa.
- `inviteToken` ya no se genera; la columna admite `NULL` (migración `0006`) y
  las filas viejas conservan su valor. No se borró ningún dato.
- El rate limiter olvida cada minuto a los clientes cuya ventana terminó, en vez
  de acumular IPs en memoria para siempre.
- Se mantienen a propósito `RELEASED` y `notifications.title/body` (datos
  históricos que la app todavía lee) y el árbitro del contrato (quitarlo es una
  decisión de producto y cambia el WASM desplegado).

## 2026-12-06 — Decisión de claves: admin multisig y clave caliente separada

- **Decisión:** la clave del servidor (`PLATFORM_SECRET_KEY`) queda sólo para
  fees, envíos y lecturas. La admin del contrato (tesorería y comisión) es una
  cuenta multisig **2-de-2** de Guillermo y Bernardo y nunca está en el
  servidor. Detalle y procedimiento en `MD/CLAVES.md`.
- **Contrato:** traspaso de admin en dos pasos (`propose_admin` /
  `accept_admin`) para poder rotar la admin o pasarla a la multisig. El contrato
  vigente de testnet no lo tiene (se desplegó antes) y no se redespliega porque
  tiene garantías con fondos; el código nuevo es el que va a mainnet.
- **Build:** `scripts/check-key-separation.ts` corta el deploy en mainnet si la
  clave del servidor es la admin del contrato; en testnet sólo avisa.
- **Ensayo en testnet** con cuentas y contrato descartables
  (`CDSADKBR…VJHJ`): traspaso a una multisig 2-de-2, rechazo con una firma
  (`TxBadAuth`), cambio con las dos y la clave del servidor sin poder de admin.
- Las copias de la clave admin de testnet (CLI, `.env.local`, Vercel) se
  verificaron por su dirección pública. Falta un respaldo fuera de esta PC, que
  hace una persona: pasos en `MD/CLAVES.md`.
- La comisión no cambió (sigue en 0,5 %).

## 2026-12-06 — Revisión completa de la documentación

Se revisó cada documento vivo contra el código. Además de actualizar conteos y
referencias, se corrigieron afirmaciones que ya no eran ciertas:

- `MD/FAQ.md` decía que la comisión sobre 1000 USDC era 0,50 USDC: son
  **5 USDC** (la página de la app ya lo tenía bien).
- `STATUSES.md` describía los estados on-chain de la v1 y decía que
  `Rechazada` y `Vencida` no existían; ahora refleja la v2 y las transiciones de
  `contract-state.ts`.
- `USER_FLOWS.md` y `GUARANTEES.md` decían que los fondos se bloquean al crear
  la garantía: se bloquean cuando el garante deposita, después de la aceptación.
  También se ajustaron los campos a las columnas reales.
- `BUSINESS_RULES.md` decía que el cliente TypeScript seguía en la interfaz v1.
- `DATABASE.md` decía que los avisos no se traducían; se agregó la lista de
  migraciones.
- `SMART_CONTRACT.md` listaba errores que no existen y omitía las funciones de
  árbitro y de traspaso de admin.
- `README.md`, `ARCHITECTURE.md`, `TESTNET.md` y `.env.example`: variables
  faltantes (`STELLAR_SPONSOR_FEES`, webhook), qué corre en el build, conexión
  con `pg`, revocación de sesiones y separación de claves.
- Se documentó que el fee-bump está apagado en producción y que no hay aviso al
  terminar el período (anotados como pendientes en el handoff).

No se tocaron los documentos históricos (`VERIFICATION.md`, `ENTREGA_STELLAR.md`,
`PLAN_ETAPA_2.md`, `SOW_ETAPA_2.md`, `INSTAWARD2_APPLICATION_EN.md` y las
entradas viejas de este changelog).

## 2026-12-16 — CI, infraestructura de la API y rescate de tests

> **Regla del proyecto:** el Instaward 2 está aplicado pero **sin aprobar y sin
> pagar**, y hasta que el depósito no acredite **no se ejecutan sus entregables**.
> Igual que en el Instaward 1: el pago primero, el sprint después. Lo de este
> día es infraestructura genérica de la plataforma (útil tenga o no Instaward),
> no trabajo del sprint.

- **CI en GitHub Actions** (`.github/workflows/ci.yml`): lint, typecheck, tests
  de la app y `cargo test` en cada push a `main`.
- **Infraestructura de API keys** para el futuro Safexy Core: tabla `partners`
  y `api_keys` (migración `0007`), con el secreto guardado como hash SHA-256
  (nunca en claro), prefijo para listar y revocar, scopes y comparación en
  tiempo constante, más la autenticación por `Authorization: Bearer`. 11 tests
  nuevos. **Quedan sin hacer los endpoints y los webhooks**, que son los
  entregables propiamente dichos.
- **Tests rescatados de una rama abandonada.** La rama
  `devin/1789997333-safexy-notifications-i18n` tenía un `chain.integration.test.ts`
  con cobertura del ciclo completo de la garantía (crear, aceptar, fondear,
  devolver, extender) contra una base real, que `main` no tenía. Se portó al
  modelo actual de notificaciones (`kind`/`data`) y corre en verde.
  **El resto de esa rama es obsoleto**: su migración `0002_notification_templates`
  choca con el `0002_notifications_data_kind` de `main` y su modelo de
  notificaciones es anterior al `kind+data` implementado. No se va a mergear.
- **Sincronización completa:** `main` local == `origin/main`, producción
  desplegada desde `main` y verificada, 77 tests corriendo contra base real
  (sin skips).

## 2026-12-17 — Guarda central de rutas, demo de 88 segundos y cierre total de la auditoría

- **`src/proxy.ts`**: Next.js 16 renombró Middleware a **Proxy** (aviso de
  `AGENTS.md`, verificado en `node_modules/next/dist/docs/`). Es una guarda
  optimista de las rutas privadas: sin cookie de sesión, las páginas vuelven al
  login y las API responden 401. La autorización real sigue en cada handler.
- **Volver a donde iba el usuario**: el login y el registro ahora respetan
  `?next=` (lo pone el proxy), con validación anti *open redirect* en
  `src/lib/next-path.ts` y sus tests.
- **Video de 88 segundos** (`MD/screenshots/Safexy-demo-88s.mp4`): recorte del
  recorrido completo, dentro de la ventana de 60–90 s que pide la misión 08 de
  Ship It. El original sin cortar sigue disponible.
- **`npm run db:purge-demo`**: elimina las cuentas demo antes de que un
  despliegue toque dinero real, y avisa en el build si siguen existiendo con el
  modo demo apagado. Con esto la auditoría queda **sin pendientes**.

Sin cambios de alcance del Instaward 2: sus entregables siguen esperando el
pago, como está documentado.

## 2026-12-18 — Pago del Instaward 2: arranca el sprint y el deploy a mainnet

- **El pago del Instaward 2 aterrizó** (43.079,46 XLM de `SDF Growth Hot 1`,
  tx `66dc1a9f46fdb011391b11fcd0f870d26f91a6ea8d7826ab10fb8eddbbac1693`).
  Con la regla de "pago primero" cumplida, el sprint de 30 días corre **desde
  hoy hasta 2027-01-17** y arrancan los tres entregables del SOW
  (`MD/INSTAWARD2_APPLICATION_EN.md`): Safexy Core (API headless + sandbox +
  webhooks), piloto con una institución, y review de seguridad + deploy a
  mainnet sin fondos reales.
- **Plan de claves para mainnet** documentado en `MD/MAINNET_DEPLOY.md`:
  admin = la cuenta de Bernardo (`GCDC…KAKA`) en el deploy — se traspasa a la
  multisig 2-de-2 después con `propose_admin`/`accept_admin` — y **clave
  caliente nueva y separada** para el servidor (`GARYNX…IDZV`, identidad
  `safexy-hot`). Cumple `check-key-separation.ts`, que en mainnet **rompe el
  build** si admin y clave caliente coinciden.
- **USDC de mainnet verificado contra la documentación oficial de Circle**:
  emisor `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`; SAC
  `CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75` derivado con
  `stellar contract id asset`.
- **Los links del explorer ya no asumen testnet**: `explorerContractUrl` en
  `src/lib/stellar/network.ts`, usado por el certificado de la garantía y el
  footer. Antes apuntaban a testnet fijo incluso con el producto en mainnet.
- **Decisión de Bernardo (por chat, última hora del 18): wallet de pagos
  separada de la wallet del proyecto.** `GCDC…KAKA` queda solo para recibir los
  grants; el proyecto usa una wallet nueva que pasa a ser **compartida 2-de-2**
  el 23/12 (Guillermo + Bernardo). El deploy a mainnet se hace con esa wallet
  nueva como admin — misma dirección antes y después de la multisig, así que el
  contrato no se toca. Guía sin tecnicismos en `MD/GUIA_BERNARDO.md`; runbook
  ajustado en `MD/MAINNET_DEPLOY.md`. El WASM compilado queda en
  `artifacts/safexy_guarantee.wasm` para ejecutar el deploy desde la compu de
  Bernardo.

## 2026-12-19 — Safexy Core completo: API headless, webhooks firmados y evidencia

El Entregable 1 del SOW queda **construido y probado**:

- **API headless `/api/v1`** autenticada por API keys por partner con scopes
  (`users:read/write`, `guarantees:read/write`, `webhooks:read/write`):
  usuarios gestionados (idempotentes por alias), garantías (crear, leer,
  editar, aceptar, rechazar, cancelar) y los **11 movimientos on-chain** vía
  `POST /guarantees/:id/steps/:step` con firma en dos fases (la API devuelve
  el XDR, la wallet del usuario firma, se repite con `signedXdr`). Emisión de
  claves con `npm run core:key` (el secreto se muestra una sola vez).
- **Webhooks firmados por suscripción** con cola de entregas y reintentos
  (backoff 1 min → 24 h, 6 intentos, log persistente), fan-out en las 15
  transiciones de estado y cron `/api/cron/webhooks`. Firma
  `t=<unix>,v1=<hmac>` con verificación anti-replay (ejemplos Node y Python
  en la documentación).
- **Documentación pública** en `/docs` (bilingüe, con ejemplos
  request/response) y **OpenAPI 3.1** en `/safexy-core-openapi.json`.
- **Evidencia del entregable** (`MD/SAFEXY_CORE_EVIDENCE.md`): 3 garantías
  completas —creadas, fondeadas y liquidadas— **a través de la API** con 18
  transacciones reales en testnet, cubriendo los cuatro movimientos del SOW
  (create, deposit, return, extend). Hashes verificados en Horizon
  (`successful: true`).
- 102 tests en verde (19 archivos), incluido el ciclo de vida completo vía
  HTTP con scopes, webhooks y firma de dos fases.
- **La evidencia se corrió contra el sandbox público**
  (`https://rental-guarantee-stellar.vercel.app`), no en local: 3 garantías ×
  6 movimientos = 18 transacciones reales firmadas a través de la API.
  Documentación pública en `/docs` y OpenAPI en `/safexy-core-openapi.json`.
- **Bootstrap de clave del operador** (`scripts/bootstrap-core-key.ts`): como
  el `DATABASE_URL` de producción es *sensitive* en Vercel y no se puede
  extraer, el build registra una clave del operador provista por variable de
  entorno (`CORE_BOOTSTRAP_KEY`, solo el hash queda en la base). Idempotente,
  nunca sobreescribe, y sin la variable no hace nada.

Quedan del sprint: el **piloto con una institución** (Entregable 2) y el
**deploy a mainnet** (Entregable 3, guía lista para Bernardo + la multisig
el 23).

## 2026-12-19 (mediodía) — MAINNET: contrato desplegado y verificado

**El contrato de Safexy está en la red principal de Stellar.** Entregable 3
del Instaward 2 cerrado, e ítem "Lancé en mainnet" de Ship It entregado (en
revisión → Golden Ticket).

- **Contrato:** `CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y`
- **Tx de subida del WASM:** `be521d4c2b767ec5c41a187d7c8f4c35454ee15acb9df0be67b666e2a1464e9c`
- **Tx de creación del contrato:** `c1e6b9071342bd69d6a26c8b4663c25baae040723908f592c6618bb505cdf31c`
- **`get_config` verificado on-chain:** admin = treasury =
  `GD6QUTSGLVKHUKP6UIS6ZCGU2OSLOKB6IPKR5TZWK2OLBNDH4CPU4WEU` (wallet del
  proyecto, creada por Bernardo), fee_bps = 50.
- **Arquitectura de cuentas respetada:** la wallet de pagos `GCDC…KAKA` solo
  fondeó la wallet del proyecto desde su app (3 pagos: 9 + 14,58 + 14,1 XLM);
  su clave nunca tocó una terminal. La wallet del proyecto administra el
  contrato y pasa a multisig 2-de-2 el 23.
- **Costo real del deploy: ~27 XLM** — el fee de recursos del WASM de 19 KB
  es ~26,8 XLM (escritura + alquiler), muy por encima de la estimación
  inicial de ~2. Quedan ~14,3 XLM en la wallet del proyecto.
- **Ajuste técnico:** el RPC público de mainnet de SDF ya no existe
  ("Bring Your Own"): el deploy usa `https://mainnet.sorobanrpc.com` +
  `--network-passphrase` explícito.

## 2026-12-19 (tarde) — Auditoría de documentación

Auditoría completa de los ~35 documentos cruzados contra el código real
(schema, servicios, contrato, endpoints), en dos pasadas (docs de producto y
docs meta/registros). Resultado:

- **Actualizados a la realidad:** `HANDOFF_DEVIN` (el banner "el sprint NO
  arranca / no ejecutar" estaba falso desde el 18; tabla de estado, semanas,
  conteos y doc map), `PLAN_ETAPA_2` (banner "pendiente de pago" superado),
  `TESTNET.md` (premisa "The MVP never targets mainnet" + "24" → 42 tx),
  `README.md` raíz (banner de lanzamiento en pasado, badges 102/40 tests,
  sección nueva Safexy Core), `MD/README.md` (índice con los docs nuevos),
  `ARCHITECTURE.md` y `ARCHITECTURE_CURRENT.md` (16 tablas, `/api/v1` y
  webhooks, estado real del admin hasta el handover del 23/12),
  `BUSINESS_RULES.md` (la matriz decía que solo el garante propone devoluciones
  — el código permite que ambas partes propongan, contraoferten y respondan;
  + contrato mainnet), `DATABASE.md` (16 tablas, enum `RELEASED` — decía
  `CLOSED` —, migraciones 0007/0008), `BLOCKCHAIN.md` (sección mainnet, 40
  tests), `DECK.md` (ejemplo de comisión corregido: 1000 → **5 USDC**, no
  0,50 — error de aritmética que contradecía el resto; 40 tests; 42 tx),
  `SMART_CONTRACT.md` (deploys), `GUIA_REVISORA.md` (nota de mainnet).
- **Secciones obsoletas eliminadas:** `PRODUCT.md` ("Alcance del refactor" —
  el refactor terminó hace semanas) y `USERS.md` (la tabla "Qué cambia respecto
  del sistema actual" describía el sistema pre-refactor como si fuera el hoy).
- **Notas fechadas sin tocar el registro histórico:** `FUNDING.md` (las
  secciones "Paso a mainnet" y el borrador de aplicación quedaron superadas) y
  `ENTREGA_STELLAR.md` (donde dice "vigente" es a la fecha de la entrega).
- **Preservado sin tocar** por ser evidencia de los concursos: `VERIFICATION`,
  `SAFEXY_CORE_EVIDENCE`, `AUDIT_2026-12`, `CHANGELOG`, `CLAVES`,
  `MAINNET_DEPLOY`, `SOW_ETAPA_2`, `INSTAWARD2_APPLICATION_EN`, `COMPETENCIA`
  y todo `MD/ship-it/` y `MD/screenshots/`.
- **Higiene:** `avatar-Ber254.png` (suelto en la raíz) movido a `MD/ship-it/`.
- **Dato verificado:** el contrato tiene **40 tests** de Rust (los documentos
  decían 37 desde antes de las últimas adiciones de arbitraje y admin).

## 2026-12-20/21 � Cierre del challenge, arsenal de skills y endurecimiento total

**Ship It Argentina � cerrado.** Safexy termin� **3.� de 22 con 420 pts** y badge
**""MAINNET + MISIONES � GOLDEN TICKET""** (asado/merch asegurado). Entregado
todo antes del congelamiento del 20 23:59: misi�n especial de mainnet (+150,
las 5 funciones del frontend ejecutadas on-chain), misiones, funciones de
testnet 5/5, contenido. Evidencia de la especial:
MD/MAINNET_LAUNCH_EVIDENCE.md.

**arsenal de skills instalado en `.agents/skills/` (19)** � viaja con el repo:
seguridad, accesibilidad, dise�o web, identidad de marca, canvas, superdesign,
copywriting + antislop, CRO, i18n, pptx/docx, code review, frontend
engineering, auditor�a de calidad web y testing E2E.

**Identidad de marca** (MD/BRAND_IDENTITY.md): paleta ""ink & signal""
(tinta + lima), s�mbolo de dos partes sosteniendo el dep�sito
(src/components/logo.tsx, src/app/icon.svg), y eliminaci�n del gradiente
azul-violeta en toda la app (el clich� ""web de IA"" que marcaron los usuarios
de prueba).

**Seguridad** (MD/SECURITY_REVIEW_2026-12-21.md ? todo corregido):
- /api/v1/users filtraba passwordHash � corregido a columnas p�blicas.
- **Aislamiento entre partners**: users.partnerId (migraci�n 0009),
  piActor y upsertManagedUser acotados al partner de la API key.
- **Webhooks por tenant**: cada evento solo llega a los partners de las partes
  del contrato.
- **Anti-SSRF**: validaci�n de URLs de webhooks (https, hosts privados
  bloqueados, revalidaci�n por hop en redirects � el code review
  MD/CODE_REVIEW_2026-12-21.md encontr� y cerr� dos bypass: IPv6 y
  redirects).
- JSON malformado responde 400 (antes 500).

**Calidad** (MD/A11Y_AUDIT_2026-12-21.md, MD/WEB_QUALITY_AUDIT_2026-12-21.md):
18 hallazgos de accesibilidad corregidos (cr�tico: inputs de archivo
inalcanzables por teclado) + **Lighthouse 100/100/100** (accesibilidad, mejores
pr�cticas, SEO), robots.txt + sitemap.xml, OG image con Satori, skip link,
reduced-motion.

**Copy y conversi�n de la landing** (skills copywriting/antislop/CRO): jargon
fuera del hero, CTA ""Crear cuenta gratis"", objeciones al lado del bot�n, CTA
de cierre (la p�gina terminaba sin pr�ximo paso), demo etiquetado como
demostraci�n.

**Testing**: suite Playwright (	ests/e2e/, 
pm run test:e2e) � 8 tests base
verificados contra producci�n + ciclo completo de garant�a verificado dos veces
contra testnet con transacciones reales. **111 tests de vitest** (19 archivos),
lint y typecheck limpios; vitest/eslint excluyen .agents/ y artefactos de
Playwright.

## 2026-12-21 (cierre) � Limpieza de documentaci�n

- **Eliminados por obsoletos** (el historial de git los preserva):
  MD/FUNDING.md (paquete hist�rico del push de financiamiento oct-nov;
  objetivo cumplido con los dos Instaward) y MD/PROMPT_CLAUDE_BERNARDO.md
  (prompt de una operaci�n terminada el 19/12). Referencias limpiadas en
  MD/README.md y MD/HANDOFF_DEVIN.md.
- **Conservados** por ser evidencia o estar referenciados desde ella:
  GUIA_BERNARDO.md (citado por MAINNET_DEPLOY.md), las capturas antiguas
  (VERIFICATION.md las referencia) y el resto de registros congelados.
- CORE_BOOTSTRAP_KEY documentada en .env.example.
- Auditor�a final: los 33 documentos restantes de MD/ est�n vigentes o
  congelados como registro; el �ndice (MD/README.md) referencia a todos.
