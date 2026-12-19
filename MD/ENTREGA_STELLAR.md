# ENTREGA — Evidencias del Instaward (formato oficial de BAF)

> **Nota (2026-12-19):** registro congelado de la entrega del Instaward 1
> (2026-12-04). Donde dice "contrato vigente" se refiere al contrato de testnet de
> esa fecha; desde el 2026-12-19 hay además un contrato en mainnet
> (`MD/MAINNET_DEPLOY.md`).

Fuente oficial: **"Manual para subir evidencias — Instawards · Guía para equipos"**
de BAF. Este documento resume cómo lo aplicamos a Safexy y dónde están los
archivos.

## Cómo se entrega

1. **Carpeta de Google Drive** creada por el equipo, nombrada `AR · Safexy`.
2. Estructura obligatoria (sin carpetas de más):
   - `00 · SOW` → el SOW aprobado en PDF y la **ficha de entrega** (una sola).
   - `01 · Entregable 1 · …` → evidencia del entregable 1.
   - `02 · Entregable 2 · …` → evidencia del entregable 2.
   - `03 · Entregable 3 · …` → evidencia del entregable 3.
3. Los archivos se nombran `E[nº entregable]-[nº evidencia] · [qué muestra]`,
   por ejemplo `E1-03 · Primera devolución parcial ejecutada on-chain.png`.
4. La carpeta se comparte como **Cualquier persona con el enlace · Lector** y se
   prueba en incógnito antes de mandarla.
5. Se manda el enlace de la carpeta raíz al Chapter Lead con el mensaje del
   punto 7 del manual.

## Dónde está la carpeta armada

Se genera en el escritorio como **`AR · Safexy`** con las 22 evidencias ya
renombradas y distribuidas, lista para arrastrar a Google Drive. La ficha va en
`00 · SOW`.

## Reglas que aplican a Safexy

- **Evidencia tipo A por entregable** (enlaces verificables): contrato y
  transacciones en stellar.expert, commits de GitHub, la URL pública de la app.
  Nuestras corridas tienen 42 transacciones con hash y link.
- **Testnet se puede reiniciar**: por eso además dejamos capturas de cada paso y
  los scripts en `scripts/` que repiten el flujo.
- **Nada de claves ni datos personales** en la carpeta. Los accesos de prueba de
  la revisora se pasan por el canal habitual, nunca en la carpeta.
- **Sólo evidencia de este Instaward.** Lo anterior al SOW no cuenta.

## Mensaje para mandar con el enlace

```
Hola, comparto la carpeta de evidencias de nuestro Instaward.
Proyecto y país: Safexy, Argentina
Instaward: 1.º
Fecha exacta del depósito: [AAAA-MM-DD]
Carpeta: [enlace]
Entregables listos: 3 de 3
Pendientes: ninguno
```

## Enlaces principales

- App: https://rental-guarantee-stellar.vercel.app
- Repo: https://github.com/Ber254/stellar-rental-guarantee
- Contrato (vigente, `fee_bps = 50`): `CCR3OY2DAFWFQAWHOI3XCSDRYFENUQKR5RXSLI7FB5JOEWU7S5CPJZ53`
- Reporte de verificación: `MD/VERIFICATION.md`
- Guía para la revisora: `MD/GUIA_REVISORA.md`

## Entrega realizada (2026-12-04)

- **Carpeta raíz compartida** (Cualquier persona con el enlace · Lector):
  https://drive.google.com/drive/folders/1htK8F42M8eAmmq_jT4hoNnmu3wDMLNvg
- **Fecha exacta del depósito:** 2026-11-04 (4.900 XLM a la wallet del equipo).
- **Formulario de cierre** (Sprint Closeout Submission) enviado el 2026-12-04,
  vinculado al registro `Safexy · Ambassador Chapter Argentina · Daniela Henao`,
  con autocalificación `Fully Completed`, `Quality Score 5` y
  `Suggested Next Step: Follow-on Sprint`.
- **Pendiente:** ninguno. El video `demo-ui-completo.webm` se subió el 2026-12-04 a
  `02 · Entregable 2` como `E2-01 · Video del recorrido completo desde la UI.webm`.
