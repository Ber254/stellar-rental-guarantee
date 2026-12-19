# /MD — Context package de SAFEXY

Documentación funcional del producto. Es la fuente de verdad para humanos y para
futuras sesiones de IA: antes de tocar código, leer estos documentos; después de
cambiar una decisión funcional, actualizarlos y anotarlo en `CHANGELOG.md`.

| Documento | Contiene |
| --- | --- |
| `PRODUCT.md` | Qué es SAFEXY, para quién, y qué NO es. |
| `HANDOFF_DEVIN.md` | Brief de entrada para un agente nuevo: estado del proyecto, qué hacer, invariantes y convenciones. |
| `USERS.md` | Usuario, alias, perfil, identidad interna vs. máscara legible. |
| `USER_FLOWS.md` | Flujos paso a paso: crear, aceptar, devolver, extender, vencer. |
| `GUARANTEES.md` | La garantía como entidad: campos, roles, vigencia, montos. |
| `STATUSES.md` | Estados visibles y su mapeo con los estados internos y on-chain. |
| `BUSINESS_RULES.md` | Reglas duras: comisión, expiración, quién puede hacer qué. |
| `DATABASE.md` | Modelo de datos actual y el modelo objetivo. |
| `BLOCKCHAIN.md` | Qué hace Stellar/Soroban hoy y qué límites impone. |
| `UX_UI.md` | Principios de interfaz, jerarquía, textos, temas e idiomas. |
| `FAQ.md` | Preguntas frecuentes en lenguaje de usuario (fuente de la página FAQ). |
| `ARCHITECTURE_CURRENT.md` | Análisis del sistema tal como está hoy y qué se reutiliza. |
| `FUNDING.md` | Funding-readiness package: camino a Instaward/SCF, deck, roadmap y evidencia en testnet. |
| `DECK.md` | Guión del pitch de 10 slides para el Instaward/SCF. |
| `CLAVES.md` | Quién firma qué, respaldo de claves y procedimiento de mainnet. |
| `MAINNET_DEPLOY.md` | Deploy a mainnet ejecutado (2026-12-19): contrato, txs y lecciones. |
| `SAFEXY_CORE_EVIDENCE.md` | Evidencia del Entregable 1: 3 garantías completas por la API. |
| `AUDIT_2026-12.md` | Auditoría de seguridad: hallazgos y remediación. |
| `VERIFICATION.md` | 42 transacciones on-chain verificadas con links. |
| `GUIA_BERNARDO.md` / `PROMPT_CLAUDE_BERNARDO.md` | Guía y prompt usados para el deploy. |
| `GUIA_REVISORA.md` | Guía paso a paso en español para que una revisora pruebe la demo sin saber blockchain. |
| `ENTREGA_STELLAR.md` | Cómo se entrega la evidencia del Instaward (formato oficial de BAF) y el registro de la entrega. |
| `INSTAWARD2_APPLICATION_EN.md` | Respuestas campo por campo de la aplicación al cohort de diciembre 2026 (en inglés, como exige SDF). |
| `PLAN_ETAPA_2.md` | Plan de la segunda etapa: de producto a infraestructura (Safexy Core), entregables, métricas y ask. |
| `SOW_ETAPA_2.md` | Borrador del SOW para el segundo Instaward (Safexy Core), listo para el formulario. |
| `COMPETENCIA.md` | Qué hay hoy para garantizar un alquiler: caución, fianza, depósito, y en blockchain. Con pros y contras del modelo. |
| `VERIFICATION.md` | Reporte consolidado de evidencia on-chain (42 tx con links a stellar.expert) y walkthrough de la demo pública (Semanas 1–4 Instaward). |
| `CLAVES.md` | Quién firma qué (clave caliente, admin multisig, tesorería), respaldo de claves y procedimiento ensayado para mainnet. |
| `AUDIT_2026-12.md` | Auditoría de seguridad y calidad de punta a punta: hallazgos verificados, correcciones aplicadas y plan de remediación. |
| `CHANGELOG.md` | Decisiones funcionales, con fecha. |

Convenciones:

- Español rioplatense/LATAM para el producto; inglés sólo en identificadores de código.
- Montos en USDC con 7 decimales (stroops), nunca en `float`.
- Un usuario no "es" garante ni locador: lo es **dentro de una garantía**.
