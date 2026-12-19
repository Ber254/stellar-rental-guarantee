# USER_FLOWS — Flujos

## 1. Alta y alias

1. Crear cuenta (email + contraseña).
2. Completar nombre, apellido y foto opcional.
3. Elegir alias (disponibilidad en vivo) y vincular wallet.
4. Ir al panel.

## 2. Crear una garantía (garante)

1. Botón principal **Crear garantía**.
2. Alias del locador → confirmación visual de la persona encontrada
   (foto, nombre y apellido, `@alias`).
3. Monto en USDC, alquiler mensual y honorario de la inmobiliaria
   (opcionales).
4. Período: fecha de inicio y fecha de fin.
5. Al enviar, la garantía queda **Pendiente** y se notifica al locador. Todavía
   no se movió dinero.
6. Mientras está pendiente, el garante puede editar monto, alquiler, fechas y
   notas (no el locador), o cancelarla.

## 3. Aceptación o rechazo (locador)

El locador ve en su panel: **Tenés una garantía para revisar**, con garante,
alias, monto y vigencia.

- **Aceptar** → se avisa al garante, que registra la garantía en el escrow y
  deposita el monto desde su wallet. Con el depósito los fondos quedan
  bloqueados y la garantía pasa a **Activa**. Hasta depositar, el garante todavía
  puede cancelarla.
- **Denegar** → se pide motivo (obligatorio); queda **Rechazada** y se notifica
  al garante.

## 4. Expiración sin respuesta

Pendiente por más de un mes desde el inicio del período → cancelación
automática y aviso a ambos. Como todavía no había depósito, no hay fondos que
liberar.

## 5. Vida de la garantía activa

La ficha muestra estado, monto, persona a favor, fecha inicial, fecha final y
sólo las acciones que corresponden al rol de quien mira.

## 6. Fin del período

Al llegar la fecha final la garantía pasa a **Vencida**. Opciones:
**Devolver** o **Extender**. Hoy no se envía un aviso en este momento (está
anotado como pendiente en `HANDOFF_DEVIN.md`).

## 7. Devolución

Iniciada por el garante:

1. Elige total o parcial (monto).
2. El locador recibe la solicitud y acepta, rechaza (con motivo) o hace una
   contraoferta; las contraofertas pueden ir y venir.
3. Con el acuerdo, cualquiera de los dos ejecuta: se libera el monto, se
   descuenta la comisión de 0,5 % sobre lo que recibe el garante y se registra
   la operación en Stellar.
4. Si es parcial, el remanente sigue bloqueado (ver `BUSINESS_RULES.md`).

Iniciada por el locador (unilateral), total o parcial: se libera a favor del
garante sin aprobación adicional.

## 8. Extensión

1. La inicia el garante: nuevo período y/o nuevo monto total.
2. Si el monto sube, deposita la diferencia al proponer (se le devuelve si la
   extensión se retira o se reemplaza).
3. El locador acepta la extensión. Si el monto baja, al aceptar se devuelve la
   diferencia al garante, menos la comisión.
4. Aceptada la extensión, la garantía vuelve a **Activa** con la nueva vigencia.

## 9. Historial

Cada usuario ve el historial completo de sus garantías (dadas y recibidas) con
todos los eventos y montos, y puede abrir el la actividad en Stellar de cada operación
on-chain si quiere.
