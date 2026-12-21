# REVISIÓN DE SEGURIDAD — Safexy, 2026-12-21

Revisión enfocada de las superficies de la **API de partners (`/api/v1`)**:
autenticación, API keys, webhooks firmados, cron, validación de XDR, validación
de entrada y manejo de secretos. Es una continuación de `MD/AUDIT_2026-12.md`
(15 hallazgos cerrados): nada de lo cerrado ahí se re-reporta.

- **Fecha:** 2026-12-21 · **Modo:** revisión de código fuente, sólo lectura.
- **Alcance:** `src/lib/api-auth.ts`, `src/lib/api-keys.ts`, `src/lib/auth.ts`,
  `src/proxy.ts`, `src/app/api/cron/*`, `src/lib/services/webhooks.ts`,
  `src/lib/stellar/guarantee-contract.ts`, `src/lib/services/chain.ts` (sólo
  lectura), `src/lib/services/errors.ts`, schemas zod de
  `src/lib/services/contracts.ts` y rutas `/api/v1`, `scripts/`, `.env.example`.
- **Fuera de alcance:** ejecución de código, pruebas sobre infraestructura viva,
  auditoría del contrato desplegado, dependencias de terceros.

---

## Resumen ejecutivo

| Severidad | Nuevos | Estado |
| --- | --- | --- |
| **Alta** | 2 | recomendada |
| **Media** | 2 | recomendada |
| **Baja / Info** | 4 | — |

**4 hallazgos nuevos**, todos en la capa de partners (`/api/v1`), que no existía
como superficie en la auditoría de diciembre 6. **Ninguno mueve fondos**: los
pasos on-chain exigen la firma del wallet del usuario (salvo `execute`, que
requiere un acuerdo firmado por ambas partes), y la plataforma no custodia
claves de usuarios. El contrato Soroban, las sesiones, los cron y la firma de
XDR se verificaron y siguen sólidos.

**Qué hay que hacer antes de onboardear un segundo partner:** cerrar A1 y A2.

---

## Hallazgos

| # | Severidad | Hallazgo | Ubicación | Estado |
| --- | --- | --- | --- | --- |
| A1 | **Alta** | `/api/v1/users` devuelve `passwordHash` (bcrypt) de cualquier usuario | `src/app/api/v1/users/[id]/route.ts:20-22`, `src/app/api/v1/users/route.ts:17`, `src/lib/services/managed-users.ts:40-45` | recomendada |
| A2 | **Alta** | Sin aislamiento de tenant: una API key de partner actúa como cualquier usuario | `src/lib/api-auth.ts:72-80`, `src/lib/services/managed-users.ts:40-45`, `src/lib/db/schema.ts:104-129` | recomendada |
| M1 | **Media** | Los webhooks se emiten a **todos** los partners suscriptos, sin scoping | `src/lib/services/webhooks.ts:91-95` | recomendada |
| M2 | **Media** | SSRF: la URL de webhook no se valida (egress controlado por el partner) | `src/app/api/v1/webhooks/route.ts:11`, `src/lib/services/webhooks.ts:143` | recomendada |

### A1 · Fila completa de usuario con `passwordHash` en la API de partners ✗

`GET /api/v1/users/:id` hace `db.select().from(users)` sin selección de
columnas y responde `{ user }`: incluye **`passwordHash`**, `email` y
`sessionVersion`. Lo mismo devuelve `POST /api/v1/users`, que por ser
idempotente por alias (`managed-users.ts:40-45`) entrega la fila completa de un
usuario **existente** — incluidos usuarios autogestionados por la app web, cuyo
hash sí es una contraseña real (bcrypt cost 10, `src/lib/auth.ts:15`).

**Por qué importa:** un partner con `users:read` obtiene el verificador de
contraseña de usuarios ajenos; con cracking offline (contraseñas humanas, bcrypt
cost 10) escala a **takeover de la cuenta web**, que controla sus garantías.
El descubrimiento no exige adivinar UUIDs: basta el alias, que es semipúblico
(se comparte para crear garantías y en links). Contraste: `getContractDetail`
sí proyecta `PUBLIC_USER_COLUMNS` (`contracts.ts:503-511`), sin hash ni email —
el patrón correcto ya existe.

**Remedio (mínimo efectivo):** devolver sólo `PUBLIC_USER_COLUMNS` (más `email`
si el producto lo necesita) en ambas rutas; nunca `passwordHash` ni
`sessionVersion`. Test de regresión que afirme la ausencia del campo.

### A2 · `apiActor` acepta cualquier `x-safexy-user-id` ✗

No existe vínculo partner↔usuario en el esquema (`users` no tiene `partner_id`:
`schema.ts:104-129`) y `apiActor` (`api-auth.ts:72-80`) acepta cualquier id sin
verificar pertenencia. El propio comentario dice "which of **the partner's**
users" — el control que describe no se implementa. Con la idempotencia por alias
(A1), un partner resuelve el id de cualquier usuario y entonces: lee su lista de
garantías y el detalle completo (`getContractDetail`), y **ejecuta acciones como
cualquiera de las dos partes** en contratos pendientes (accept/reject/cancel,
`updatePendingContract`, alta de contratos como garante).

**Límites demostrados:** sin la firma del wallet del usuario no se mueven fondos
(pasos on-chain vía `buildCallXdr` + firma del usuario; `execute` requiere
acuerdo ya firmado on-chain por ambas partes). El daño es lectura y cambio de
estado cross-tenant, no robo de escrow.

**Remedio:** crear un vínculo de pertenencia (p. ej. `managed_users(partner_id,
user_id)` o `users.created_by_partner_id`), validar en `apiActor` que el usuario
pertenece al partner llamante, y negar el upsert idempotente sobre usuarios de
otro tenant. Si el modelo de producto es "un solo partner = plataforma entera",
esto se degrada a riesgo aceptado, pero debe quedar **escrito** en un threat
model (no existe `THREAT-MODEL.md`) — hoy el código afirma lo contrario.

### M1 · Webhooks con fan-out global ✗

`enqueueWebhooks` (`webhooks.ts:91-95`) selecciona **todas** las suscripciones
activas y filtra sólo por tipo de evento: cada partner suscripto recibe los
eventos de los contratos de todos los usuarios (propios de otros partners y de
la web), con `name`, `amount`, `reference` y `contractId` en el payload
(`contracts.ts:187-191`, `chain.ts:395-398, 407-410`). Es una fuga pasiva
cross-tenant, y con A2 + `contractId` escala a lectura completa del contrato.

**Remedio:** restringir la entrega al partner dueño de las partes del contrato
(requiere el vínculo de A2) o al partner que originó el contrato; mientras
exista un solo partner, documentar la exposición en el contrato de datos del
webhook.

### M2 · URL de webhook sin validar (SSRF) ✗

`createSchema` acepta `z.string().url()` sin restricción de esquema ni de
destino, y `attemptDelivery` hace `fetch(subscription.url)` desde la
infraestructura (`webhooks.ts:143`). Un partner con `webhooks:write` puede
apuntar a direcciones internas (loopback, RFC1918, link-local). El SSRF es
**ciego** (el log de entregas con `lastError` no se expone por API) y el cuerpo
es JSON de evento fijo, así que el impacto es acotado: probing de red interna y
egress con la IP de la plataforma.

**Remedio:** exigir `https:`, resolver y bloquear destinos loopback /
privados / link-local, y considerar allowlist de dominios por partner.

---

## Controles verificados (sin hallazgos nuevos)

| Superficie | Evidencia | Veredicto |
| --- | --- | --- |
| Cron secret | `timingSafeEqual`, 503 si falta `CRON_SECRET`, sin modo abierto (`cron/expire/route.ts:18-26`, `cron/webhooks/route.ts:16-24`) | ✅ sigue cerrado |
| API keys | lookup por prefijo público, SHA-256 del secreto, comparación en tiempo constante, revocada rechazada antes de scopes (`api-keys.ts:46-50`, `api-auth.ts:47-62`) | ✅ correcto |
| Sesiones JWT | HS256 + `session_version` (revocación por logout), cookie `httpOnly`/`sameSite`/`secure` (`auth.ts:20-75`) | ✅ M4 sigue cerrado |
| Guarda de rutas | Proxy optimista Next.js 16, matcher completo, autorización real en handlers (`proxy.ts:39-72`) | ✅ correcto |
| Firma de webhooks | HMAC-SHA256 `t=<unix>,v1=<mac de "t.body">`, tolerancia 300 s, comparación constante (`webhooks.ts:32-62`) | ✅ igual que B6 |
| Fugas de errores | 500 → `"Unexpected error"`; `AppError` con códigos cerrados (`api.ts:6-40`, `errors.ts:1-66`) | ✅ M2 sigue cerrado |
| Validación zod | montos como string decimal ≤7 decimales, checksum StrKey, fechas ordenadas, longitudes acotadas (`contracts.ts:33-70`) | ✅ correcto |
| XDR firmado | `assertMatchesCall`: envelope v1, 1 operación, contrato/fn/args exactos, source y firma verificados (`guarantee-contract.ts:180-248`; siempre con `ctx.wallet` en `chain.ts:755`) | ✅ control más fuerte, sin regresiones |
| Secretos en scripts | todo desde `process.env` (`mainnet-launch.ts:28-29`, `bootstrap-core-key.ts:19-46`); `.env.example` sólo placeholders; `.env*.local` en `.gitignore` | ✅ sin secretos hardcodeados |

**Info 1** — las dos salvedades históricas de `assertMatchesCall` (source no
validado si `expectedSource` llega vacío; auth entries sin validar fn/args)
permanecen igual que en la auditoría previa; en el camino crítico `expectedSource`
siempre se pasa. **Info 2** — `errorMessage` con el `errorResult` del RPC se
almacena y se devuelve en `transactions` de `getContractDetail`; son errores de
cadena, no internos, pero conviene truncarlos. **Info 3** — `/api/v1` no tiene
rate limiting (la fuerza bruta sobre claves de 256 bits es inviable); persiste
la limitación conocida del rate limiter en memoria del plan previo. **Info 4** —
`DEMO_SIGNER_SECRETS` auto-firma sin gate de `NEXT_PUBLIC_DEMO_MODE`
(`demo-signer.ts:13-27`): no debe configurarse nunca en producción; conviene un
guard explícito.

---

## Nota de threat model

No existe `THREAT-MODEL.md` en el repositorio. Esta revisión asume: (1) partners
como **tenants mutuamente no confiables** (el modelo que documenta la propia
API: "un partner registra a **sus** usuarios finales"), (2) usuario final dueño
de su wallet — la plataforma nunca custodia, (3) plataforma con clave caliente
sólo para fees y `execute_settlement`, admin en multisig (`MD/CLAVES.md`), (4)
código público por el contexto de concurso. Si los owners declaran que todos los
partners son operadores de plena confianza, A2 y M1 se re-clasifican como riesgo
aceptado — pero la clasificación debe ser una decisión escrita, no una
consecuencia accidental del esquema. Queda ofrecido el borrador del threat
model como siguiente paso.

## Limitaciones

Revisión estática de fuente; no se ejecutó código ni se probó contra la
infraestructura desplegada (mainnet/testnet/Neon). La composición A2 → A1 →
toma de cuenta web es una cadena leída en el código, no reproducida. Los
controles de despliegue (vars de entorno reales, `DEMO_SIGNER_SECRETS`,
`CRON_SECRET`, `STELLAR_SPONSOR_FEES`) no son visibles en el repo: verificarlos
es tarea del operador.
