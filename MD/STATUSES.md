# STATUSES — Estados

## Estados visibles (los únicos que ve el usuario)

| Estado | Significado para el usuario |
| --- | --- |
| Borrador | La estás armando, todavía no la enviaste. |
| Pendiente | Enviada, esperando que el locador la acepte. |
| Activa | Aceptada y con los fondos protegidos. |
| Rechazada | El locador la denegó (con motivo). |
| Vencida | Terminó el período: se puede devolver o extender. |
| En devolución | Hay una devolución pedida o en curso. |
| Completada | El dinero ya se distribuyó; nada queda bloqueado. |
| Cancelada | Se dio de baja (por expiración o antes de estar activa). |

## Mapeo con los estados internos actuales

Los estados internos siguen siendo más detallados; la UI nunca los muestra.

| Interno (`contract_status`) | Visible |
| --- | --- |
| `DRAFT` | Borrador |
| `PENDING_ACCEPTANCE` | Pendiente |
| `AWAITING_FUNDING` | Pendiente |
| `ACTIVE` | Activa |
| `RETURN_REQUESTED`, `NEGOTIATION`, `AGREED` | En devolución |
| `RELEASED`, `COMPLETED` | Completada |
| `CANCELLED` | Cancelada (expiración sin aceptación, o baja antes de estar activa) |
| `REJECTED` | Rechazada |
| `EXPIRED` | Vencida |

`RELEASED` existe en el enum por el flujo viejo de "todo o nada" y ya no se
alcanza; se mantiene por los datos históricos.

## Estados on-chain (contrato Soroban)

`Pending → Active → Closed`, más `Cancelled` para una garantía nunca
financiada. `Active` se mantiene mientras quede saldo bloqueado (`locked > 0`),
así que admite devoluciones parciales sucesivas. Son estados del escrow, no del
producto, y no se muestran crudos.

## Transiciones válidas

Fuente de verdad: `src/lib/contract-state.ts`.

```
DRAFT              → PENDING_ACCEPTANCE | CANCELLED
PENDING_ACCEPTANCE → AWAITING_FUNDING | REJECTED | EXPIRED | CANCELLED
AWAITING_FUNDING   → ACTIVE | CANCELLED
ACTIVE             → RETURN_REQUESTED | EXPIRED | COMPLETED
RETURN_REQUESTED   → NEGOTIATION | AGREED | ACTIVE | EXPIRED
NEGOTIATION        → NEGOTIATION | AGREED | ACTIVE | EXPIRED
AGREED             → ACTIVE (devolución parcial) | COMPLETED
EXPIRED            → RETURN_REQUESTED | NEGOTIATION | ACTIVE (extensión) | COMPLETED
COMPLETED, CANCELLED, REJECTED: finales
```

Una garantía pendiente que vence sin aceptación pasa a `CANCELLED` (con aviso a
ambas partes).
