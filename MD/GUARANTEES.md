# GUARANTEES — La garantía

## Definición

Una garantía es un compromiso de dinero que **un garante** pone **a favor de un
locador**, por un período, y que queda bloqueado en un escrow hasta que ambas
partes acuerden su destino.

## Campos

En `rental_contracts`:

| Campo | Descripción |
| --- | --- |
| `id` | Identificador interno. |
| `reference` | Código legible (`SFX-2026-000123`); de ahí sale el id on-chain (`2026000123`). |
| `guarantor_id` | `user_id` de quien pone el dinero. |
| `landlord_id` | `user_id` de quien la recibe. Se resuelve por alias al crear: a un alias inexistente no se puede enviar. |
| `guarantor_wallet` / `landlord_wallet` | Wallets Stellar de cada parte (la del locador se toma de su perfil al aceptar). |
| `guarantee_amount` | Monto en USDC (7 decimales). |
| `rent_amount`, `agency_fee_amount`, `agency_fee_label` | Alquiler y honorario de la inmobiliaria (informativos, fuera del escrow). |
| `start_date` / `end_date` | Vigencia. |
| `status` | Ver `STATUSES.md`. |
| `created_at`, `accepted_at`, `rejected_at`, `updated_at` | Marcas de tiempo. |
| `rejection_reason` | Motivo obligatorio al denegar. |

En `guarantees` (espejo del escrow): `amount`, `locked_amount`,
`funded_amount`, `asset_code` (USDC), `on_chain_id`, `soroban_contract_id`,
`funded_at`, `released_at`.

La vigencia se muestra siempre en lenguaje humano: `Noviembre 2026 → Octubre 2028`.

## Roles dentro de la garantía

- **Garante**: crea, financia, pide devolución, propone extensión.
- **Locador**: acepta o deniega, acepta o rechaza devoluciones, puede devolver
  unilateralmente (total o parcial).

Nadie puede retirar fondos por su cuenta: toda salida de dinero requiere una
distribución acordada (o una devolución iniciada por el locador, que sólo puede
ir en favor del garante).

## Operaciones

| Operación | Quién | Efecto |
| --- | --- | --- |
| Crear | Garante | Queda pendiente de aceptación; el monto se compromete. |
| Editar (mientras está pendiente) | Garante | Cambia monto, alquiler, fechas o notas; no cambia el locador. |
| Cancelar (mientras está pendiente) | Garante | Se cancela sin pasar por el escrow; el monto vuelve a estar disponible. |
| Aceptar | Locador | Queda esperando el depósito del garante. |
| Depositar | Garante | Registra la garantía en el escrow y bloquea el monto; pasa a activa. |
| Cancelar (aceptada, sin depósito) | Garante | Se cancela sin mover fondos. |
| Denegar | Locador | Queda rechazada con motivo. |
| Vencimiento del período | Sistema | Pasa a "Vencida"; habilita devolver o extender. |
| Expiración sin aceptación | Sistema | Se cancela automáticamente (ver `BUSINESS_RULES.md`). |
| Solicitar devolución (total o parcial) | Garante | Requiere aprobación del locador. |
| Aprobar / rechazar / contraofertar | La otra parte | Aprobar fija el acuerdo; rechazar exige motivo. |
| Ejecutar el acuerdo | Cualquiera de los dos | Libera los fondos acordados. |
| Devolución unilateral | Locador | Libera fondos al garante sin aprobación adicional. |
| Extender | Garante | Nuevo período y/o nuevo monto total. |

## Extensión

- La inicia el garante y la acepta el locador.
- Permite nuevo período y nuevo monto total.
- Si el monto **aumenta**, el garante deposita la diferencia antes de que la
  extensión quede activa.
- Si el monto **disminuye**, la diferencia se devuelve al garante (menos la
  comisión) cuando el locador acepta la extensión: es una devolución parcial
  acoplada a la extensión.

## Devolución parcial

El remanente sigue bloqueado y la garantía continúa activa con el monto
reducido; el período no cambia. Ver la regla completa y su justificación en
`BUSINESS_RULES.md`.

## Historial

Cada garantía guarda una línea de tiempo: creación, envío, aceptación/rechazo,
financiación, solicitudes, aprobaciones, devoluciones, extensiones, vencimiento
y cierre, con autor, fecha, monto y — cuando corresponde — el hash de la
transacción en Stellar.
