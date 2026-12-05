# SOW — Instaward 2 (borrador)

**Safexy Core: la garantía de alquiler como servicio embebible.**

Borrador para la segunda ronda de Instaward. Está armado con la misma estructa
del SOW 1 para que se pueda copiar al formulario. **Ojo con el alcance:** en el
SOW 1 dejamos explícito que mainnet con dinero real y la auditoría externa no
entran en 30 días — este borrador respeta eso.

---

## 1. Project & Team Information

| Campo | Valor |
| --- | --- |
| Project Name | Safexy |
| Builder / Team Name | Bernardo Foco - Fernando Farfan |
| Primary Contact | Bernardo — bernardofoco@gmail.com |
| Ambassador Chapter | Stellar Argentina |
| Ambassador Chapter Lead | Daniela Henao |
| Instaward | 2.º (1.er Instaward entregado y cerrado) |

## 3. Problem Statement & Objective

**Problem Being Addressed.** El motor de garantías funciona y está verificado
on-chain: escrow no custodial, devoluciones parciales, devolución unilateral,
extensiones y comisión sobre lo devuelto. El bloqueo ya no es técnico, es de
distribución: cada garante y cada locador tienen que abrirse una cuenta y
fondear una wallet propia, y eso frena la adopción. En cambio, las fintechs,
billeteras e inmobiliarias ya tienen al usuario, la confianza y — en el caso de
las billeteras cripto — el USDC resuelto. Lo que no tienen es forma de ofrecer
la garantía dentro de su propio producto.

**Objective of This Instaward.** En 30 días, el motor de garantías queda
expuesto como servicio (**Safexy Core**): una API documentada en sandbox con
webhooks, y una institución ejecutando garantías reales a través de esa API
dentro de su propio flujo. La app actual queda como implementación de
referencia, no como único canal.

## 4. Scope of Work (30-Day Deliverables)

### 4.1 In-Scope Deliverables

| Deliverable | Description | Why this matters |
| --- | --- | --- |
| **Deliverable 1 — Safexy Core API en sandbox** | API headless sobre testnet con los cuatro movimientos del ciclo de garantía (crear, depositar, probar devolución, extender) más webhooks firmados con reintentos, autenticación por API key con scopes por socio y documentación con ejemplos request/response. | Convierte una app en infraestructura: cualquier producto puede ofrecer la garantía sin reimplementar el escrow ni las reglas. |
| **Deliverable 2 — Integración piloto** | Una fintech, billetera o inmobiliaria ejecuta entre 5 y 10 garantías reales en testnet a través de la API, dentro de su propio flujo, con tiempos y fricción medidos. | Prueba que el modelo B2B funciona fuera del equipo, que es la hipótesis de esta etapa. |
| **Deliverable 3 — Kit de integración y preparación de mainnet** | Manual de integración para el socio, auditoría interna del contrato, y checklist de operación de mainnet con respaldo de claves (lección aplicada del primer Instaward). | Sin esto la próxima etapa (mainnet + SCF Build) vuelve a empezar de cero. |

### Out-of-Scope

1. **Mainnet con dinero real** — requiere revisión de seguridad externa y
   claridad regulatoria previas; sigue sin ser responsable dentro de 30 días.
2. **Auditoría externa del contrato** — tiene su propio presupuesto y proceso.
3. **Estructuración legal o regulatoria** — workstream paralelo.
4. **Marketing y adquisición de usuarios** — depende de lo que demuestre este
   sprint.

### 4.2 Budget Request

**USD 4.000** — dos personas durante 30 días: (1) API + webhooks + autenticación
y documentación; (2) integración con el socio piloto y medición; (3) auditoría
interna y checklist de mainnet. No incluye auditoría externa ni legal.

> Decisión pendiente: se puede pedir hasta **5.000** (tope por Instaward).
> Pedir 4.000 deja 6.000 disponibles para una tercera ronda y se lee más
> acotado que el primer sprint.

## 5. 30-Day Execution Plan & Timeline

| Week | Planned Work | Expected Output |
| --- | --- | --- |
| 1 | Exponer la máquina de estados existente como API: crear garantía, depositar, devolución y extensión, con autenticación por API key. | API corriendo en testnet con los cuatro movimientos, verificada contra el contrato. |
| 2 | Webhooks firmados con reintentos, sandbox público y documentación con ejemplos. | Un desarrollador externo integra siguiendo sólo la documentación. |
| 3 | Integración con el socio piloto: alta, mapeo de usuarios y primeras garantías reales en testnet. | 5 a 10 garantías ejecutadas por fuera del equipo. |
| 4 | Medición de tiempos y fricción, auditoría interna del contrato y checklist de mainnet. | Reporte de piloto + kit de integración + plan de mainnet. |

## 6. Evidence of Completion

### 6.1 Planned Evidence

| Deliverable | Evidence Type | Description |
| --- | --- | --- |
| 1 | URL de la API + documentación publicada + commit | Ejemplos request/response y las transacciones en stellar.expert de cada movimiento ejecutado vía API. |
| 2 | Transacciones del piloto + video + tabla de sesiones | Una fila por garantía del piloto con su hash, más el video del flujo dentro del producto del socio. |
| 3 | Documento de auditoría interna + checklist + commit | Tests en verde, hallazgos resueltos, y el checklist de claves y deploy para mainnet. |

## 7. Next-Step Alignment

**Anticipated next step:** ☑ Apply to SCF Build Award (mainnet con auditoría
externa y dinero real).

## 8. Constraints Acknowledgement

- Este alcance se completa en 30 días o menos.
- Los Instawards financian ejecución, no exploración abierta.
- Quedan **2 Instawards de seguimiento** como máximo y **USD 10.000**
  disponibles del tope de 15.000 (5.000 ya ejecutados).
- Un solo Instaward activo por vez: el primero tiene que estar cerrado.
