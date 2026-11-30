# COMPETENCIA — Qué hay hoy para garantizar un alquiler

Referencia rápida para reuniones: quién hace esto hoy, cuánto cobra y en qué se
diferencia Safexy. Fuentes consultadas 2026-11-30 (ver links al pie).

## Los cuatro caminos tradicionales (Argentina)

| Alternativa | Qué es | Costo típico | Problema principal |
| --- | --- | --- | --- |
| **Garantía propietaria** | Un inmueble propio como respaldo | Gratuito en dinero, alto en capital: deja un inmueble embargable | Excluye a quien no tiene propiedad. El 70 % de los jóvenes no califica |
| **Seguro de caución** | Una aseguradora sale de garante (Finaer, FINCOS, Sancor, La Segunda, Banco Nación) | **3 % a 6 % del valor total del contrato**, promedio 4 % | Prima que no vuelve. Aprobación sujeta a verificación de ingresos, 24–72 h |
| **Fianza bancaria** | El banco emite un aval | 1 % a 3 % anual sobre el monto | Requiere relación bancaria e historial; pocos la obtienen |
| **Depósito en efectivo** | Uno o dos meses de alquiler en manos del propietario | Un mes (que se devuelve) | En la práctica no se devuelve completo; se diluye con inflación y discusiones |

### El número que importa

Una caución sobre un contrato de 3 años con alquiler de 500.000 ARS/mes (1.800.000
ARS totales) cuesta **entre 54.000 y 108.000 ARS de prima**, plata que no vuelve.

Safexy cobra **0,5 % sobre lo devuelto al garante**. Sobre esos mismos 1.800.000
ARS devueltos serían **9.000 ARS**, y sólo si el dinero vuelve.

Eso no es un descuento: es otro modelo. La caución cobra por **asumir el riesgo**
(una aseguradora paga si incumplen). Safexy no asume riesgo: **bloquea el dinero
real** de quien lo pone. Son productos distintos y conviven.

## LATAM

- **México:** fianza de arrendamiento (Avla, RSK, Segurenta, Fianzas México) y
  las fintechs digitales tipo Hofix. Mismo esquema: prima que no vuelve,
  aprobación sujeta a ingresos.
- **Chile/Colombia/Perú:** seguros de arrendamiento equivalentes, más el
  depósito en efectivo de costumbre (1 a 2 meses).

En toda la región el patrón se repite: **o dejás capital inmovilizado, o pagás
una prima que no vuelve**.

## En blockchain

Hay experimentos y hackathones sobre depósito de alquiler en escrow
(r3nt, DepositLock, RentGuard sobre Solana, RentEscrow en Devpost), pero **no
hay producto consolidado** ni ninguno sobre Stellar. La mayoría son proyectos
académicos o MVP de un fin de semana, sin contrato auditado, sin reglas de
devolución parcial ni sin app usable.

Hoy Safexy no tiene competencia directa en el nicho: **garantía de alquiler
bloqueada en USDC, no custodial, con devoluciones parciales acordadas**.

## Pros y contras del modelo Safexy (para el análisis de riesgo)

**A favor**

- El dinero existe y está bloqueado: no hay que pagarle a una aseguradora por
  "prometer" que paga.
- Comisión 10 a 20 veces más barata que una caución, y sólo sobre lo devuelto.
- Sin verificación de ingresos, sin inmueble propio, sin aval bancario: accede
  cualquiera que tenga USDC.
- Liquidación transparente: cada peso tiene hash público.

**En contra (y cómo se mitiga)**

- **Frición de fondeo:** hay que comprar USDC y mandarlo a una wallet propia.
  *Mitigación:* guía paso a paso, chequeo automático de la wallet, y el canal
  B2B (quien ya tiene el USDC resuelto vende la garantía).
- **Volatilidad percibida:** el usuario no entiende USDC. *Mitigación:* el
  producto se muestra en dólares, la tecnología queda oculta salvo "ver detalle
  técnico".
- **Adopción del locador:** el propietario quiere algo que entienda. *Mitigación:*
  el certificado PDF + QR con evidencia on-chain, y el modo inmobiliaria.
- **Regulación:** mover cripto en Argentina cambia de marco. *Mitigación:* no
  custodiamos fondos; la factura del honorario de gestión la emite cada
  institución en su propio balance.
- **Competencia eventual:** una aseguradora grande puede copiar la interfaz, no
  el motor no-custodial ni la evidencia pública. *Mitigación:* el contrato como
  estándar abierto, y el canal B2B antes de que lleguen.

## Fuentes

- [Rents — Garantías de alquiler en Argentina: comparativa](https://rents.ar/garantias-alquiler-argentina)
- [Roomix — Seguro de caución alquiler: 3 % a 5 % del contrato](https://roomix.ai/blog/seguro-de-caucion-alquiler)
- [Roomix — 6 tipos de garantía para alquilar](https://roomix.ai/blog/garantias-alquiler-tipos-argentina)
- [Finaer](https://www.finaersa.com.ar/calculadora) · [FINCOS](https://www.fincos.com.ar) · [GarantíaYa](https://garantiaya.com.ar) · [ArgiFianza](https://argifianza.com.ar) · [Banco Nación — Garantía de alquiler](https://www.bna.com.ar/Personas/GarantiaDeAlquiler)
- [Ayling Seguros — Cómo se calcula el costo de una caución](https://aylingseguros.com.ar/blog/cuanto-cuesta-y-que-requisitos-pide-una-caucion-de-alquiler)
- México: [Avla](https://www.avla.com/mx/blog/poliza-fianza-arrendamiento) · [Fianzas México](https://www.fianzasmexico.mx/post/fianza-de-arrendamiento-con-fianzas-mexico-guia-completa)
- Blockchain: [r3nt](https://sqmu.net/guide/2026/04/security-deposits-on-blockchain-how-r3nt-handles-escrow-transparently/) · [DepositLock](https://depositlock.devviy.com) · [RentGuard (Solana)](https://github.com/StaySafe020/Rentguard) · [RentEscrow (Devpost)](https://devpost.com/software/rentescrow)
