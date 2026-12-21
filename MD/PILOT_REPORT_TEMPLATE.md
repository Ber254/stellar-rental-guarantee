# Informe de piloto — Safexy Core _(plantilla)_

> Plantilla para el Entregable 2 del Instaward 2 ("primer piloto con una
> institución"). Completar con los datos reales del piloto y adjuntar las
> transacciones. Redactar en pasado, con números concretos.

## 1. Resumen ejecutivo

- **Quién participó:** _(institución / personas — rol de cada una: garante,
  locador, operador)_
- **Cuándo:** _(fechas del piloto)_
- **Qué se probó:** _(flujo completo en el sandbox: solicitud → aceptación →
  fondeo → devolución/liquidación; más lo que el piloto haya usado: API,
  webhooks, extensión)_
- **Resultado en una línea:** _(ej: "3 garantías completas ejecutadas por la
  API sin intervención del equipo técnico")_

## 2. Alcance recorrido

| Paso del flujo | ¿Se usó? | Cómo (app / API) | Observación |
| --- | --- | --- | --- |
| Alta de usuarios (mapeo) | | | |
| Creación de garantía | | | |
| Aceptación | | | |
| Fondeo (escrow en USDC) | | | |
| Devolución / negociación | | | |
| Liquidación | | | |
| Extensión (si aplica) | | | |
| Webhooks recibidos | | | |

## 3. Tiempos medidos

| Acción | Tiempo observado | Nota |
| --- | --- | --- |
| Onboarding de usuarios | | |
| Crear → aceptar | | |
| Fondeo → liquidación | | |
| Latencia de webhooks | | |

## 4. Fricciones encontradas

Para cada una: **qué pasó · severidad · si se arregló en el sprint**.

1. _(ej: "El monto en USDC generó dudas sobre la conversión a pesos — se
   agregó al FAQ; ver issue #7")_
2. …
3. …

## 5. Qué se arregló durante el piloto

- _(commit / link por arreglo)_

## 6. Resultado on-chain

Las transacciones del piloto en stellar.expert (una línea por transacción):

| Garantía | Paso | Tx |
| --- | --- | --- |
| | | `https://stellar.expert/explorer/testnet/tx/…` |

## 7. Veredicto del piloto

- **¿El producto resolvió el caso real?** _(sí/no/parcial + por qué)_
- **¿Qué le pediría el usuario antes de usarlo en serio?**
- **Siguiente paso recomendado:** _(piloto ampliado / ajustes / comercial)_

## 8. Evidencia adjunta

- Capturas del recorrido _(MD/screenshots/pilot/…)_
- Transacciones on-chain (arriba)
- Feedback escrito de los participantes _(link al issue #7 o al documento)_
- Webhooks recibidos (log del receptor, si aplica)
