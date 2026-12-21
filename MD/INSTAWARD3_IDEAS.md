# Ideas para el Instaward 3 — billetera de futuro

> Notas de trabajo (2026-12-21). Nada de esto es un compromiso: es la caja de
> ideas para el próximo round del grant y para el camino al Stellar Build
> Award (SCF, hasta USD 150.000 — el reglamento de BAF confirma que los
> Instawards son el primer paso de ese pipeline).

## ⭐ La idea principal: comisión de origen para partners (0,4 / 0,1)

**Propuesta:** de la comisión total del 0,5% que cobra Safexy sobre lo devuelto
al garante, **0,4% va a quien origina la garantía** (inmobiliaria/agente que la
propone) y **0,1% se queda en Safexy**. El objetivo no es la comisión: es
**volumen de usuarios** — el canal tiene incentivo real para meter garantías.

**Por qué funciona:**
- La inmobiliaria monetiza cada garantía que origina (más que cualquier
  programa de referidos) → motor de adquisición.
- El 0,1% de Safexy es fino pero escala sin costo marginal: 1M USD en
  garantías devueltas = 1.000 USD.
- El producto ya tiene el concepto ("honorario de agencia" en la app): la
  comisión de gestión del canal es una extensión natural del flujo.

**Cómo implementarlo (decisión técnica):**
- **Off-chain (recomendado):** el contrato sigue depositando todo en la
  tesorería; la plataforma liquida el 0,4% al partner periódicamente. La
  atribución ya existe: cada usuario managed tiene `partnerId` (migración
  0009, aislamiento de tenants) — se sabe quién originó cada garantía.
- On-chain (dos destinatarios de fee): no recomendado — requiere cambio de
  contrato, re-auditoría y re-deploy.
- El fee on-chain es un solo `treasury`; `fee_bps` máximo 500 (5%). El split
  se hace después de la recaudación, no cambia el contrato.

**Módulo propuesto (para Safexy Core):**
- Ledger de comisiones por partner (acumulada por garantía liquidada).
- Liquidación periódica (payout manual o automático) + reporte descargable.
- Dashboard del partner con sus comisiones generadas.

## El resto del backlog del Instaward 3 (tesis: de infraestructura a adopción)

| # | Entregable | USD | Nota |
| --- | --- | --- | --- |
| 1 | **Primeras garantías reales**: 3-5 instituciones onboarded, 20+ garantías con dinero real, dashboard público de métricas | 2,000 | La prueba de adopción — todo verificable on-chain |
| 2 | **Producto para instituciones**: widget embebible white-label (el "embeddable flow" prometido), dashboard del partner, conciliación y reportes | 1,500 | Lo que hace que una inmobiliaria quede |
| 3 | **Comisiones + fondos reales + marco legal**: el módulo de arriba, contratos tipo AR, montos chicos al inicio, compliance simple | 1,500 | El diferenciador grande, con estructura |

**Reglas aprendidas de los rounds 1 y 2 (no repetir errores):**
- No comprometer fondos reales sin marco legal (la letra chica del SOW 2 salvó).
- Que las instituciones estén comprometidas ANTES de firmar (el piloto se trabó esperando personas).
- Máximo 3 rondas por proyecto, acumulado 15.000 USD — el 3 sería la última
  ronda posible: tiene que cerrar con broche.
- "Pago primero, sprint después" — regla de oro del proceso.

## Intel competitiva del cohort ganador del ABC (para diferenciarnos)

| Equipo | Lugar | Qué | Nuestra jugada |
| --- | --- | --- | --- |
| Fractachain | 1.º | Mercado RWA regulado (tokenización de inmuebles) | **Complementarios**: ellos inversión, nosotros alquiler. Sin choque, posible integración |
| **Safexy** | **2.º** | Garantías de alquiler + API | — |
| Changuito | 3.º | Agente de compras + USDC | Ellos: uso real. Nosotros: infraestructura + mainnet |
| Lumina | ⭐ | Indexer Stellar + GraphQL | **Integración**: su indexer puede publicar los eventos de nuestro contrato |
| Cavos | ⭐ | Wallets embebidas | Su login sin fricción en nuestro widget para instituciones |
| E4C | ⭐ | Tokenización + educación | Sin roce |

**Integración propuesta (impacto de ecosistema para el SCF):** Lumina indexa
los eventos del contrato de Safexy → su explorador muestra las garantías; a
nosotros nos da visibilidad, a ellos adopción. El chat de BAF lo pidió
explícitamente: "la matriz de integración: no reinventar lo que ya existe".

## Lo que gana el SCF (checklist de Apex + criterios)

- Criterios (25% c/u): validación del problema · foco de negocio · foco de
  producto · ejecución técnica. **Desempate: ejecución técnica primero** —
  nuestro fuerte.
- Checklist del pipeline: completed Instaward ✓ (ronda 1) · 3+ verified
  deliverables (la ronda 2 los cierra) · MVP ✓ · commits recientes ✓ · demo
  pública ✓ · repo open source ✓ · **evidencia de usuario externo** (el piloto
  lo cierra).
