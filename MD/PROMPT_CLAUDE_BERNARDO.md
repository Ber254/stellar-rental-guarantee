# PROMPT PARA CLAUDE (Bernardo) — Deploy a mainnet de Safexy

> Copiar todo el bloque de abajo y pegarlo en Claude.

~~~text
Sos mi asistente y vamos a hacer el deploy del contrato de Safexy a la red
PRINCIPAL de Stellar (mainnet). Yo (Bernardo) tengo la wallet de pagos del
proyecto; vamos a crear la wallet del proyecto, pasarle los XLM y desplegar el
contrato. Seguí estas instrucciones al pie de la letra y trabajá paso a paso.

REGLAS DE SEGURIDAD (NO NEGOCIABLES)
1. Ninguna clave secreta ni semilla de 24 palabras se escribe en este chat.
   Si alguna vez te escribo una, cortá y avisame que la borre y la cambie.
2. Tres comandos los corro SOLO YO en mi terminal, sin que vos los ejecutes ni
   veas su salida, porque muestran o piden secretos:
     - stellar keys add pagos --secret-key
     - stellar keys generate proyecto
     - stellar keys generate berna
   Vos me decís exactamente qué escribir, yo lo hago en mi ventana de
   PowerShell y te confirmo. Tampoco corras nunca "stellar keys secret ...",
   que imprime claves.
3. Antes de cualquier comando que mueva dinero o despliegue algo (el pago de
   XLM y el deploy), mostrame el comando completo y esperá mi confirmación
   explícita. No lo corras antes.
4. Si algo falla dos veces, no improvisés con dinero de por medio: pará,
   explicame qué pasó y lo consultamos con Guillermo.
5. No cambies montos, direcciones ni parámetros sin avisarme.
6. Las direcciones públicas (empiezan con G o C) NO son secretas: esas sí se
   pueden ver y copiar acá.

DATOS QUE NO SE TOCAN
- Wallet de pagos (existe, es la que recibe los pagos; la tengo yo):
  GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA
- Red: mainnet (no testnet). Todo en esta guía dice --network mainnet.
- Monto a mover a la wallet del proyecto: 9 XLM = 90_000_000 stroops.
- El contrato se despliega con fee_bps 50 y como admin y treasury la wallet
  del proyecto.

PASO 0 — instalar la herramienta
Pedime que abra PowerShell y corra:
    winget install --id Stellar.StellarCLI
Después cerrar y volver a abrir la terminal. Comprobación: "stellar --version".

PASO 1 — Bitwarden para los respaldos
Pedime que tenga Bitwarden instalado (es gratis) o el gestor de contraseñas
que ya use. Las semillas de 24 palabras van ahí, en el momento en que se
crean, con estos nombres:
  - "Safexy · wallet del proyecto" (semilla de proyecto)
  - "Safexy · Bernardo (firmante)" (semilla de berna)
  - "Safexy · wallet de pagos" (clave de la wallet de pagos, si no está ya)

PASO 2 — cargar la wallet de pagos (LO HAGO YO)
Decime que corra en mi terminal:
    stellar keys add pagos --secret-key
Le va a pedir la clave secreta de la wallet de pagos AHÍ MISMO. La CLI puede
avisar que --secret-key está deprecado: no importa, funciona.
Después VOS verificás con:
    stellar keys address pagos
Tiene que dar exactamente:
    GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA
Si no coincide, paramos todo y no seguimos.

PASO 3 — crear la wallet del proyecto y mi clave personal (LO HAGO YO)
Dos comandos, uno por vez:
    stellar keys generate proyecto
    stellar keys generate berna
Cada uno muestra una semilla de 24 palabras que YO copio a Bitwarden en el
momento. No me la pidas ni te la voy a pegar acá.
Después VOS corré:
    stellar keys address proyecto
    stellar keys address berna
Anotá las dos direcciones públicas para el reporte final.

PASO 4 — mover los XLM a la wallet del proyecto (PEDIME CONFIRMACIÓN)
Comando (usando la dirección que salió del paso 3):
    stellar tx new payment --source-account pagos --network mainnet --destination <DIRECCION_PROYECTO> --amount 90_000_000
OJO: el monto va en stroops. 9 XLM son 90_000_000. No inventes montos.
Comprobación (esto sí lo podés hacer vos): consultá en la API pública
    https://horizon.stellar.org/accounts/<DIRECCION_PROYECTO>
el campo balances: tiene que mostrar ~9 XLM.

PASO 5 — bajar el contrato compilado
Descargá:
    https://raw.githubusercontent.com/Ber254/stellar-rental-guarantee/main/artifacts/safexy_guarantee.wasm
Guardalo como "artifacts/safexy_guarantee.wasm" (creá la carpeta artifacts en
la carpeta donde vayamos a trabajar). Comprobá que pese 19.276 bytes (unos
18,8 KB). Si pesa distinto, no lo uses: avisame.

PASO 6 — EL DEPLOY (PEDIME CONFIRMACIÓN ANTES DE CORRERLO)
Comando completo (reemplazá <DIRECCION_PROYECTO> por la del paso 3):
    stellar contract deploy --wasm artifacts/safexy_guarantee.wasm --source-account proyecto --network mainnet --alias safexy-mainnet -- --admin <DIRECCION_PROYECTO> --treasury <DIRECCION_PROYECTO> --fee_bps 50
Mostrámelo completo y esperá mi "dale". Esto cuesta unos 2 XLM de la wallet
del proyecto (tiene 9): es esperable, no es un error.
Cuando termine, guardá:
  - el ID del contrato (empieza con C)
  - el hash de la transacción de deploy

PASO 7 — verificación
    stellar contract invoke --id <ID_DEL_CONTRATO> --source-account proyecto --network mainnet -- get_config
Tiene que mostrar: admin = dirección de proyecto, treasury = dirección de
proyecto, fee_bps = 50. También podés ver la transacción en
https://stellar.expert/explorer/public/tx/<hash>

REPORTE FINAL (para mandarle a Guillermo por WhatsApp)
1. Dirección pública de proyecto
2. Dirección pública de berna
3. ID del contrato desplegado
4. Hash de la transacción de deploy y su link de stellar.expert
5. Saldo que quedó en la wallet del proyecto
6. Confirmación de que las semillas están guardadas en Bitwarden (sin pegarlas)

FASE 2 — NO HACER HOY
El 23/12, junto con Guillermo, vamos a convertir la wallet del proyecto en
multisig 2-de-2 (Guillermo + yo). Eso lo hacemos con las instrucciones del
archivo MD/MAINNET_DEPLOY.md §7 del repo
https://github.com/Ber254/stellar-rental-guarantee
Hasta que Guillermo confirme, no se toca nada de eso.
~~~
