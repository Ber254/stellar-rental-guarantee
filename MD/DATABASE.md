# DATABASE — Modelo de datos

Postgres (Neon) con Drizzle ORM. Esquema en `src/lib/db/schema.ts`, migraciones
SQL en `drizzle/`, aplicadas con `npm run db:migrate`.

## Modelo actual

Dieciséis tablas. Los montos son `numeric(20,7)` y las fechas `timestamptz`.

| Tabla | Rol |
| --- | --- |
| `users` | email único, alias legible (único, normalizado), nombre y apellido, hash de contraseña, `stellar_address`, `photo_url`, `session_version` (se incrementa al cerrar sesión e invalida los tokens anteriores), `partner_id` (nullable → `partners`, `ON DELETE set null`: el partner que lo gestiona vía API; `NULL` = alta web propia, migración `0009`). |
| `user_alias_history` | alias anterior en cada cambio (`src/lib/alias.ts`). |
| `properties` | etiqueta y dirección del inmueble (opcional). |
| `rental_contracts` | la garantía: referencia `SFX-AAAA-NNNNNN`, garante, locador, wallets, monto de garantía, alquiler, **honorario de gestión de la inmobiliaria** (informativo, fuera del escrow), fechas, estado, `invite_token` (legado, sin uso). |
| `guarantees` | espejo off-chain del escrow: monto, `on_chain_id`, contrato Soroban, estado (`CREATED/LOCKED/RELEASED/CANCELLED`), `simulated`. |
| `proposals` | propuestas de distribución (`to_guarantor`, `to_landlord`, ronda, estado, motivo). |
| `proposal_actions` | auditoría: quién propuso, aceptó, rechazó o contraofertó. |
| `agreements` | la distribución acordada y congelada, con la comisión aplicada. |
| `extensions` | prórrogas: nueva fecha, nuevo monto, top-up o devolución, estado. |
| `blockchain_transactions` | una fila por operación on-chain: tipo, estado, hash, ledger, red, monto. |
| `notifications` | avisos por usuario, tipados (`kind` + `data`), con `read_at`. |
| `contract_counters` | secuencia anual de referencias (sembrada por encima de los IDs históricos). |
| `partners` | tenant de la API de partners (Safexy Core): nombre único. |
| `api_keys` | claves por partner: `key_prefix` público único, `key_hash` (SHA-256; la clave nunca se guarda), `scopes`, `revoked_at`. |
| `webhook_subscriptions` | una suscripción por partner: URL, secreto de firma propio, `events` (vacío = todas las transiciones), `active`. |
| `webhook_deliveries` | cola de entregas: `payload` jsonb, estado (`PENDING/DELIVERED/FAILED`), intentos, `next_attempt_at`, `last_error`. |

Índices únicos en `users.email`, `users.alias`,
`rental_contracts.reference`, `rental_contracts.invite_token` (legado: ya no se genera y admite `NULL`),
`guarantees.contract_id`, `guarantees.on_chain_id`, `partners.name` y
`api_keys.key_prefix`. Claves foráneas con
`onDelete: restrict` en las entidades fuertes y `cascade` en las tablas hijas
(`users.partner_id` es la excepción: `set null`, para no borrar usuarios cuando
desaparece un partner).

`CHECK` constraints (migración `0004`): montos de garantía, del alquiler, del
honorario, de propuestas, acuerdos, extensiones y transacciones positivos o no
negativos; `end_date > start_date`; `locked_amount <= funded_amount`; y la
comisión de un acuerdo entre 0 y la parte del garante. La app las valida antes
con zod; la base es la última barrera.

Conexión: `pg` (node-postgres) para cualquier base; con Neon, TLS con
validación de certificado (`src/lib/db/pool-config.ts`). El driver `neon-http`
no se usa porque no soporta transacciones.

## Cambios para SAFEXY (estado: implementados en `0001_safexy_model_v2.sql`)

1. ~~`users`: agregar `alias`...~~ Hecho: `alias` (único, normalizado),
   `last_name`, `photo_url`. `user_alias_history` (`user_id`, `alias`,
   `changed_at`) guarda el alias anterior en cada cambio (`src/lib/alias.ts`).
2. ~~`rental_contracts` → renombrar...~~ Hecho: `tenant_id` → `guarantor_id`,
   `tenant_wallet` → `guarantor_wallet`, `landlord_name`/`landlord_email`
   eliminados (la contraparte se resuelve por alias, no se tipea a mano),
   `property_id` y `landlord_wallet` ahora nullable — SAFEXY no exige inmueble
   y la wallet del locador se toma de su perfil al aceptar, no se pide al
   crear.
3. ~~Estados: agregar `REJECTED` y `EXPIRED`...~~ Hecho, más `rejection_reason`
   y `rejected_at`.
4. **Decisión distinta de la propuesta original:** no se creó una tabla
   `returns` separada. Tanto la devolución negociada (solicitud + aprobación)
   como la devolución unilateral del locador se modelan como filas de
   `proposals`/`agreements` (con `kind`: `SETTLEMENT` o `UNILATERAL_RETURN`),
   reutilizando la misma infraestructura de auditoría que ya tenía el
   sistema — evita duplicar el concepto de "acuerdo de reparto".
5. ~~Nueva tabla `extensions`~~ Hecho: `contract_id`, nuevo período, nuevo
   monto, `top_up_amount`, `refund_amount`, estado.
6. `notifications.kind` (enum `notification_kind`) + `notifications.data`
   (jsonb, migración `0002`): el aviso se traduce al leerlo, en el idioma de
   quien lo lee. `title`/`body` quedan sólo para avisos viejos y ya no se
   escriben.
7. Índices por `guarantor_id` y `landlord_id`, más uno por `alias`. Hecho.

Migración: `drizzle/0001_safexy_model_v2.sql`, generada con
`npm run db:generate` tratando cada columna renombrada como
columna-nueva-más-columna-vieja-eliminada (no como rename): no hay datos
reales que proteger (demo/testnet), así que es la opción más simple y
explícita. Aplicarla sobre una base con datos de demo previos requiere una
base vacía o limpiar `rental_contracts`/`guarantees` antes, porque
`guarantor_id` se agrega `NOT NULL` sin default.

## Migraciones

| Migración | Qué hace |
| --- | --- |
| `0000_legal_genesis` | Esquema inicial. |
| `0001_safexy_model_v2` | Modelo SAFEXY: alias, roles por garantía, extensiones, estados nuevos. |
| `0002_notifications_data_kind` | Avisos tipados (`kind` + `data`). |
| `0003_giant_eternals` | Honorario de gestión de la inmobiliaria. |
| `0004_db_check_constraints` | 17 `CHECK` constraints (se crean `NOT VALID` y se validan; si una fila vieja no cumple, queda sin validar y el build lo informa). |
| `0005_users_session_version` | `users.session_version` para revocar sesiones al cerrar sesión. |
| `0006_invite_token_optional` | `invite_token` admite `NULL` (ya no se genera). |
| `0007_square_azazel` | API de partners: `partners`, `api_keys`. |
| `0008_slim_pride` | Webhooks: `webhook_subscriptions`, `webhook_deliveries`. |
| `0009_reflective_wonder_man` | `users.partner_id` (tenancy de la API de partners, `ON DELETE set null`). |

Corren en cada build de Vercel (`scripts/migrate.ts`), que además informa si
alguna `CHECK` constraint quedó sin validar.

## Reglas

- Nunca referenciar a un usuario por alias en otra tabla: siempre por `user_id`.
- Los montos siempre como texto decimal → stroops (`src/lib/money.ts`); nunca
  `float`.
- Las migraciones se generan con `npm run db:generate` y se revisan a mano
  antes de aplicarse; no se edita el snapshot de Drizzle a mano.

## Nota (2026-12-19 → 2026-12-21)

Las migraciones `0007_square_azazel` y `0008_slim_pride` (2026-12-19) agregaron
cuatro tablas a las doce originales: `partners`, `api_keys` (API de partners con
scopes) y `webhook_subscriptions`, `webhook_deliveries` (webhooks firmados con
reintentos). La `0009_reflective_wonder_man` (2026-12-21) agregó
`users.partner_id` para el aislamiento por tenant. Total actual:
**16 tablas** (`src/lib/db/schema.ts`).
