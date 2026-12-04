# ENTREGA — Evidencias para Stellar / BAF

Todo lo que hay que subir, listo para copiar y pegar. Fuentes: `MD/VERIFICATION.md`
(evidencia on-chain completa) y `MD/GUIA_REVISORA.md` (guía para la revisora).

---

## Texto para pegar en la plataforma (weekly update / deliverables)

> **SAFEXY — cierre de la etapa 1 del Instaward (Semanas 1 a 4)**
>
> Los tres entregables del SOW están completos y verificados on-chain.
>
> **App en vivo (Stellar testnet):** https://rental-guarantee-stellar.vercel.app
> En la pantalla de ingreso hay dos botones ("Entrar como Garante" / "Entrar como
> Locador"). No hace falta instalar nada ni tener una wallet propia.
>
> **Guía paso a paso (español, 10 minutos):**
> https://github.com/Ber254/stellar-rental-guarantee/blob/main/MD/GUIA_REVISORA.md
>
> **Reporte de verificación (42 transacciones, cada una con su link a
> stellar.expert):**
> https://github.com/Ber254/stellar-rental-guarantee/blob/main/MD/VERIFICATION.md
>
> **Video del recorrido completo desde la UI pública:**
> https://github.com/Ber254/stellar-rental-guarantee/blob/main/MD/screenshots/demo-ui-completo.webm
>
> **Resumen de IDs (contrato, cuentas, USDC):**
> https://github.com/Ber254/stellar-rental-guarantee/blob/main/TESTNET.md (sección 7)
>
> **Repo (MIT):** https://github.com/Ber254/stellar-rental-guarantee
>
> Qué se verificó: registro por alias, aceptación, fondeo con bloqueo de fondos,
> dos devoluciones parciales sucesivas, devolución unilateral del locador,
> extensiones con aumento y con disminución, y cierre con la comisión de 0,5 %
> aplicada **sólo** sobre lo devuelto al garante. Todo se ejecutó dos veces: por
> script y desde la app pública (corrida 5, 13 transacciones).

---

## Checklist para la carpeta de Drive

| Archivo | Qué es | ¿Está? |
| --- | --- | --- |
| `VERIFICATION.md` | Reporte consolidado, 42 tx con links | ✅ en el ZIP |
| `GUIA_REVISORA.md` | Guía para la revisora, sin jerga | ✅ en el ZIP |
| `TESTNET.md` | IDs de contrato, cuentas y USDC | ✅ en el ZIP |
| `PLAN_ETAPA_2.md` | Plan de la segunda etapa | ✅ en el ZIP |
| `COMPETENCIA.md` | Mercado, pros y contras | ✅ en el ZIP |
| `screenshots/` (20 PNG) | Capturas paso a paso de la corrida 5 | ✅ en el ZIP |
| `demo-ui-completo.webm` | Video del recorrido completo (11 MB) | ✅ en el ZIP |
| Repo de GitHub | Código fuente (MIT) | link arriba |

## Puntos a aclarar si preguntan

1. **Comisión:** la comercial es 0,5 % (`fee_bps = 50`). Las corridas 1 a 4 se
   hicieron sobre el contrato anterior, que quedó en 0,05 % porque la clave de su
   admin no está disponible; por eso el 16/11 se redesplegó el mismo código con
   0,5 % y la app apunta a ese contrato. La corrida 5 usa el contrato nuevo.
2. **No custodial:** el dinero va de la wallet del garante al contrato Soroban.
   Safexy no custodia fondos ni guarda claves de usuarios.
3. **Honorario de gestión:** es un dato informativo que vive fuera del escrow, lo
   factura cada inmobiliaria o institución. No altera `locked` ni `funded`.
