# /MD — Context package de SAFEXY

Documentación funcional del producto. Es la fuente de verdad para humanos y para
futuras sesiones de IA: antes de tocar código, leer estos documentos; después de
cambiar una decisión funcional, actualizarlos y anotarlo en `CHANGELOG.md`.

**Para empezar:** `HANDOFF_DEVIN.md` — brief de entrada para un agente nuevo:
estado del proyecto, qué hacer, invariantes y convenciones.

## Producto y reglas

| Documento | Contiene |
| --- | --- |
| `PRODUCT.md` | Qué es SAFEXY, para quién, y qué NO es. |
| `USERS.md` | Usuario, alias, perfil, identidad interna vs. máscara legible. |
| `USER_FLOWS.md` | Flujos paso a paso: crear, aceptar, devolver, extender, vencer. |
| `GUARANTEES.md` | La garantía como entidad: campos, roles, vigencia, montos. |
| `STATUSES.md` | Estados visibles y su mapeo con los estados internos y on-chain. |
| `BUSINESS_RULES.md` | Reglas duras: comisión, expiración, quién puede hacer qué. |
| `FAQ.md` | Preguntas frecuentes en lenguaje de usuario (fuente de la página FAQ). |
| `UX_UI.md` | Principios de interfaz, jerarquía, textos, temas e idiomas. |
| `BRAND_IDENTITY.md` | Brief de identidad visual (2026-12-21): dirección de logo, paleta "ink & signal", tipografía y qué evitar. |

## Arquitectura, datos y cadena

| Documento | Contiene |
| --- | --- |
| `ARCHITECTURE_CURRENT.md` | Análisis del sistema tal como está hoy y qué se reutiliza. |
| `DATABASE.md` | Modelo de datos actual y el modelo objetivo. |
| `BLOCKCHAIN.md` | Qué hace Stellar/Soroban hoy y qué límites impone. El contrato está documentado también en `SMART_CONTRACT.md` (raíz del repo). |

## Evidencia y registros (congelados)

| Documento | Contiene |
| --- | --- |
| `VERIFICATION.md` | 42 transacciones on-chain verificadas con links a stellar.expert y walkthrough de la demo pública (Semanas 1–4 Instaward). |
| `SAFEXY_CORE_EVIDENCE.md` | Evidencia del Entregable 1: 3 garantías completas ejecutadas por la API (18 tx reales en testnet). |
| `MAINNET_LAUNCH_EVIDENCE.md` | Misión especial de Ship It: las 5 funciones del contrato ejecutadas en mainnet vía la API, con links a cada tx. |
| `MAINNET_DEPLOY.md` | Deploy a mainnet ejecutado (2026-12-19): contrato, txs y lecciones. |
| `ENTREGA_STELLAR.md` | Cómo se entrega la evidencia del Instaward (formato oficial de BAF) y el registro de la entrega. |
| `INSTAWARD2_APPLICATION_EN.md` | Respuestas campo por campo de la aplicación al cohort de diciembre 2026 (en inglés, como exige SDF). |
| `COMPETENCIA.md` | Qué hay hoy para garantizar un alquiler: caución, fianza, depósito, y en blockchain. Con pros y contras del modelo. |
| `CHANGELOG.md` | Decisiones funcionales, con fecha. Registro: se le agregan entradas nuevas, no se reescribe lo escrito. |

## Auditorías y calidad

| Documento | Contiene |
| --- | --- |
| `AUDIT_2026-12.md` | Auditoría de seguridad y calidad de punta a punta (15 hallazgos): verificados, correcciones aplicadas y plan de remediación. |
| `SECURITY_REVIEW_2026-12-21.md` | Revisión de la API de partners: 4 hallazgos (passwordHash expuesto, aislamiento de tenant, fan-out de webhooks, SSRF) — todos corregidos. |
| `CODE_REVIEW_2026-12-21.md` | Code review multi-eje del endurecimiento: veredictos, fixes (SSRF/redirects, migración 0009), tests y riesgos aceptados. |
| `A11Y_AUDIT_2026-12-21.md` | Accesibilidad WCAG 2.2 AA: 18 hallazgos (1 crítico) con los fixes aplicados. |
| `WEB_QUALITY_AUDIT_2026-12-21.md` | Calidad web (skill `web-quality-audit`): Lighthouse 100/100/100, sin long tasks, mejoras menores de SEO/perf. |

## Operación, negocio y entrega

| Documento | Contiene |
| --- | --- |
| `CLAVES.md` | Quién firma qué (clave caliente, admin multisig, tesorería), respaldo de claves y procedimiento ensayado para mainnet. |
| `GUIA_BERNARDO.md` | Guía sin tecnicismos usada para el deploy de mainnet (operación completada el 2026-12-19). |
| `GUIA_REVISORA.md` | Guía paso a paso en español para que una revisora pruebe la demo sin saber blockchain. |
| `PILOT_REPORT_TEMPLATE.md` | Plantilla del informe del piloto (Entregable 2 del Instaward 2): alcance, tiempos, fricciones y txs. |
| `DECK.md` | Guión del pitch de 10 slides para el Instaward/SCF. |
| `INSTAWARD3_IDEAS.md` | Billetera de ideas para el próximo round: comisiones 0,4/0,1 por origen, entregables propuestos, intel del cohort y checklist del SCF. |
| `PLAN_ETAPA_2.md` | Plan de la segunda etapa: de producto a infraestructura (Safexy Core), entregables, métricas y ask. |
| `SOW_ETAPA_2.md` | Borrador del SOW para el segundo Instaward (Safexy Core), listo para el formulario. |

Además hay dos carpetas de material (no documentos): `screenshots/` (capturas y
videos de la demo) y `ship-it/` (material del concurso Ship It).

Convenciones:

- Español rioplatense/LATAM para el producto; inglés sólo en identificadores de código.
- Montos en USDC con 7 decimales (stroops), nunca en `float`.
- Un usuario no "es" garante ni locador: lo es **dentro de una garantía**.
- Los documentos de evidencia y registro (`VERIFICATION`, `SAFEXY_CORE_EVIDENCE`,
  `MAINNET_LAUNCH_EVIDENCE`, `MAINNET_DEPLOY`, `ENTREGA_STELLAR`,
  `AUDIT_2026-12`, `PLAN_ETAPA_2`, `SOW_ETAPA_2`,
  `INSTAWARD2_APPLICATION_EN`, `COMPETENCIA`, `CLAVES` y las carpetas
  `ship-it/` y `screenshots/`) están **congelados: no se corrigen, son
  registro** de lo que pasó. Lo histórico dentro de los demás documentos
  tampoco se reescribe; se anotan las correcciones con fecha.
