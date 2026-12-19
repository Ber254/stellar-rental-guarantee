# Guía para Bernardo — wallet del proyecto (15 minutos)

Nada de esto se manda por WhatsApp: las claves se piden en la terminal y quedan
en la compu. Al final tenés la wallet del proyecto **separada de la de pagos**,
y el 23 la volvemos compartida (vos + Guille): ninguno de los dos puede mover
nada solo. No hay formularios, ni Estados Unidos, ni KYC: es una cuenta que
armamos nosotros.

**Respaldos:** instalá [Bitwarden](https://bitwarden.com) (es gratis). Las
semillas de 24 palabras van ahí, **nunca** por WhatsApp ni en una captura.

## Paso 1 — instalar la CLI de Stellar

Abrí una terminal (PowerShell) y corrá:

```
winget install --id Stellar.StellarCLI
```

Cerrá y volvé a abrir la terminal. Comprobación: `stellar --version`.

## Paso 2 — cargar la wallet de pagos

Es la que recibió el pago (`GCDC…KAKA`). La usamos SOLO para mandar los XLM a
la wallet del proyecto; después queda quieta.

```
stellar keys add pagos --secret-key
```

Te pide la clave secreta **ahí mismo**. Comprobación:
`stellar keys address pagos` tiene que dar
`GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA`.

## Paso 3 — crear la wallet del proyecto

```
stellar keys generate proyecto
```

Te muestra una **semilla de 24 palabras**. Copiala a Bitwarden como
*"Safexy · wallet del proyecto"*. Después guardala (la CLI la guarda en la
compu también).

```
stellar keys generate berna
```

Tu clave personal (la del multisig). Otra entrada en Bitwarden:
*"Safexy · Bernardo (firmante)"*. **Esta es la que va a firmar junto con
Guille.**

## Paso 4 — pasarme las direcciones públicas

Las direcciones **públicas** no son secreto: mandame por WhatsApp las dos que
salen de:

```
stellar keys address proyecto
stellar keys address berna
```

Con eso yo tengo todo para seguir.

## Paso 5 — pasar los XLM del proyecto

De la wallet de pagos a la wallet del proyecto (9 XLM; el monto va en stroops:
9 XLM = 90.000.000):

```
stellar tx new payment --source-account pagos --network mainnet --destination <dirección de proyecto> --amount 90_000_000
```

Comprobación: `stellar keys balance proyecto` — tiene que ver ~9 XLM.

## Paso 6 — el deploy

El contrato ya está compilado; se baja de:
https://github.com/Ber254/stellar-rental-guarantee/blob/main/artifacts/safexy_guarantee.wasm

```
stellar contract deploy --wasm artifacts/safexy_guarantee.wasm --source-account proyecto --network mainnet --alias safexy-mainnet -- --admin <dirección de proyecto> --treasury <dirección de proyecto> --fee_bps 50
```

Al final imprime el **ID del contrato** y el **hash de la transacción**:
mandámelo y yo hago el resto (verificación, configuración del producto,
primera transacción real, entrega en Ship It).

## Paso 7 (el 23, con Guille) — volverla compartida

Lo hacemos juntos: se agregan las dos firmas y la clave maestra deja de servir.
Desde ese día, mover nada requiere **las dos firmas**. Está escrito en
`MD/MAINNET_DEPLOY.md` §7.

## Por qué esto te cubre

- **La wallet de pagos queda separada**: solo recibe; no depende de ningún
  programa ni de nadie más.
- **La wallet del proyecto la controlamos nosotros**: hasta el 23 la tenés vos;
  después, vos y Guille juntos. Si a uno le roban la compu, no alcanza para
  mover nada.
- **Los respaldos son tuyos**: Bitwarden, semillas de 24 palabras. Si se pierde
  una compu, se restaura desde ahí.
