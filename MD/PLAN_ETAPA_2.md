# PLAN — Safexy etapa 2: de producto a infraestructura

> **Estado (2026-12-19): superado.** El Instaward 2 se aprobó y pagó (2026-12-18)
> y el sprint está corriendo; los entregables 1 (Safexy Core) y 3 (review + mainnet)
> ya están hechos (`MD/SAFEXY_CORE_EVIDENCE.md`, `MD/MAINNET_DEPLOY.md`). Este
> documento queda como **registro de la propuesta** enviada al checkpoint de BAF
> del 1 de diciembre de 2026. El estado actual vive en `MD/HANDOFF_DEVIN.md`.

Documento de trabajo para la reunión con el equipo de BAF / Daniela Henao
(1 de diciembre de 2026) y para enviar después como cierre del checkpoint.

---

## 1. Avances desde el último checkpoint (etapa 1 cerrada)

Los tres entregables del SOW están **completos y verificados on-chain**:

| Entregable | Estado | Evidencia |
| --- | --- | --- |
| Contrato Soroban v2 en testnet | Hecho | 33 tests Rust en verde, contrato desplegado |
| Lifecycle completo con cuentas fondeadas | Hecho, dos veces | Por script y desde la app pública, con hashes en `MD/VERIFICATION.md` |
| App usable en español | Hecho | https://rental-guarantee-stellar.vercel.app |

Mecánicas ejecutadas on-chain de punta a punta: registro por alias, aceptación,
fondeo con bloqueo de fondos, devoluciones parciales sucesivas, devolución
unilateral del locador, extensión con aumento y con disminución, y cierre con la
comisión de plataforma aplicada sólo sobre lo devuelto al garante.

**Extra fuera del SOW:** modo inmobiliaria (link + QR de solicitud pre-cargada,
exportación CSV), honorario de gestión para el corredor, guía de fondeo con
chequeo automático de la wallet, certificado QR/PDF, y la corrección de la
comisión a 0,5 % con todo alineado (app, contrato, simulador y documentación).

## 2. Customer discovery — qué aprendimos

- **El corredor inmobiliario no quiere un pedazo de nuestra comisión** (0,5 % de
  una garantía son centavos para quien cobra comisiones de millones). Quiere
  **cobrar su propia gestión**, y eso cambió el producto: apareció el honorario
  de gestión, que vive fuera del escrow y lo factura la inmobiliaria.
- **La fricción real no es el contrato, es el fondeo.** Pregunta recurrente:
  *"¿cómo cargan USDC?"*. Resuelto con guía paso a paso y chequeo previo de la
  wallet (trustline, saldo, XLM para comisiones).
- **El modelo gusta más como infraestructura que como app.** Al plantear que
  bancos y financieras pudieran implementar la tecnología ellos mismos, la
  reacción fue directamente positiva.

## 3. Hipótesis de la etapa 2

**El motor de garantías vale más como servicio que como aplicación.**
La app queda como implementación de referencia, y sumamos **Safexy Core**: la
misma garantía, expuesta como API, para que una fintech, billetera o institución
la ofrezca dentro de su propio producto.

Dos canales sobre el mismo motor, sin duplicar nada:

- **Canal directo (app):** garante ↔ locador, con inmobiliarias como
  distribuidoras.
- **Canal institucional (API):** la institución pone su marca y su base de
  usuarios; Safexy pone el contrato, las reglas y la evidencia.

### Qué le aporta a una institución que adopta

1. Un producto nuevo sin construir tecnología propia.
2. **El honorario de gestión es suyo**: lo cobra por su cuenta, fuera del escrow,
  en su propio balance. Safexy ni lo cobra ni lo custodia.
3. Participación en la comisión de plataforma (revenue share), a definir con el
   piloto arriba de la mesa.
4. Diferenciación: ofrecer algo que las aseguradoras tradicionales no pueden —
   dinero real bloqueado, no una promesa de pago.

## 4. Entregables de la etapa 2

| # | Entregable | Criterio de salida |
| --- | --- | --- |
| 1 | **Mainnet** | Contrato desplegado con auditoría previa, comisión 0,5 %, claves de admin con respaldo, y una transacción real de punta a punta |
| 2 | **Safexy Core (API)** | Sandbox público + API documentada (crear garantía, depositar, devolver) + webhooks firmados. Un desarrollador externo integra sin nuestra ayuda |
| 3 | **Piloto institucional** | Una institución ya convencida usando la garantía: 5 a 10 garantías reales, con tiempos y fricción medidos |

## 5. Métricas

- 5 a 10 garantías reales cerradas (no demo).
- 1 institución integrada en sandbox.
- Tiempo de cierre de una garantía < 1 día (hoy: minutos, medido end-to-end).
- Al menos 10 entrevistas con corredores y 3 con instituciones, con evidencia.

## 6. Bloqueos y riesgos

- **Mainnet necesita presupuesto de auditoría** y las claves del equipo con
  respaldo real (gestor de contraseñas + copia).
- **Lección aplicada:** en testnet la clave admin del primer contrato quedó sin
  respaldo y la comisión quedó fija en 0,05 %. Por eso el contrato nuevo se
  desplegó con la cuenta que el equipo ya tiene respaldada, y por eso en mainnet
  el admin va con respaldo desde el día uno.
- **Regulación:** la garantía vive fuera de todo balance nuestro (no custodial),
  y el honorario de gestión lo factura cada institución. Eso es lo que hace
  viable el canal institucional.

## 7. Comparación con el mercado

Ver `MD/COMPETENCIA.md`. Resumen: hoy se garantiza con garantía propietaria
(capital inmovilizado), seguro de caución (3 % a 6 % del contrato, prima que no
vuelve) o fianza bancaria. Safexy cobra **0,5 % sobre lo devuelto** y el dinero
está realmente bloqueado. En blockchain hay experimentos pero ningún producto
consolidado, y ninguno sobre Stellar.

## 8. El ask

**Segunda ronda de Instaward** para mainnet + API (tope acumulado del programa:
USD 15.000), con los tres entregables anteriores como compromiso.

Si el piloto funciona, el siguiente paso natural es el **Stellar Community Fund
(SCF Build)**, con métricas reales de adopción para mostrar.
