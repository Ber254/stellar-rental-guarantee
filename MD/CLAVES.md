# CLAVES — Quién firma qué, y cómo se pasa a mainnet

Decisión de diseño que cierra el hallazgo B7 de `AUDIT_2026-12.md`
(concentración de `PLATFORM_SECRET_KEY`). Actualizado: **2026-12-06**.

## 1. Roles

| Rol | Qué hace | Dónde vive | Si se filtra |
| --- | --- | --- | --- |
| **Clave caliente** (`PLATFORM_SECRET_KEY`) | Envía los `execute_settlement` ya acordados, hace las lecturas simuladas y, con `STELLAR_SPONSOR_FEES=true`, paga fee-bumps | Vercel (y `.env.local` para desarrollo) | Pueden gastar su XLM en fees. **No** pueden mover fondos de garantías ni cambiar la configuración del contrato |
| **Admin del contrato** | `set_treasury`, `set_fee_bps`, `propose_admin` | Cuenta multisig **2-de-2** (Guillermo + Bernardo). **Nunca** en el servidor | Con una sola firma no alcanza |
| **Tesorería** | Recibe la comisión | Cuenta propia, también multisig en mainnet | — |

La app **nunca** usa las funciones de admin en runtime, así que separar la clave
admin de la caliente no cambia ningún flujo.

**Por qué importa:** si la clave caliente fuera también la admin, quien la robe
de Vercel podría llamar a `set_treasury` (mandarse la comisión a sí mismo) y a
`set_fee_bps` (subirla hasta el techo de 5 %) sobre todas las devoluciones
futuras.

## 2. Qué lo garantiza

1. **Traspaso de admin en dos pasos en el contrato** (`propose_admin` +
   `accept_admin`): la admin actual propone y la sucesora tiene que firmar para
   aceptar. Un error de tipeo nunca deja el contrato sin admin, y la clave se
   puede rotar si se pierde (lo que no se pudo hacer con el contrato anterior).
2. **Control en cada build** (`scripts/check-key-separation.ts`): lee `get_config`
   on-chain y compara el admin con la clave caliente.
   - En **mainnet**, si son la misma, **el build falla** y no se publica. Si no
     puede leer el contrato, también falla.
   - En **testnet** sólo avisa.

## 3. Estado actual (testnet)

- Contrato `CCR3OY2DAFWFQAWHOI3XCSDRYFENUQKR5RXSLI7FB5JOEWU7S5CPJZ53`: el admin
  **es** la clave caliente (`GDN67WX…UL7J`). Se acepta en testnet (el build lo
  avisa). Ese contrato se desplegó antes de `propose_admin`, así que no se puede
  traspasar sin redesplegar, y tiene garantías con fondos (`SFX-2026-000203` y
  `000204`): no vale la pena.
- La tesorería `GCBM7PF…KUZUB` es de la configuración original; su clave **no
  está** en esta máquina. En testnet da igual (son USDC de prueba); en mainnet la
  tesorería se crea con este procedimiento.

### Respaldo de la clave admin de testnet

Hoy la misma cuenta `GDN67WX…UL7J` está en tres lugares, verificados por su
dirección pública (sin mostrar la clave):

| Copia | Estado |
| --- | --- |
| Identidad `platform` del CLI de Stellar (`~/.config/stellar/identity/`, con frase semilla) | Coincide |
| `.env.local` (`PLATFORM_SECRET_KEY`) | Coincide. **Ojo:** la carpeta del proyecto está dentro de OneDrive, así que se sincroniza |
| Vercel (`PLATFORM_SECRET_KEY`, tipo Secret) | Coincide (es la cuenta que firma las transacciones de la app) |

Las tres están en una sola PC más Vercel. **Falta un respaldo fuera de esta
máquina**, y eso lo tiene que hacer una persona, no un agente:

1. En tu terminal (no en un chat): `stellar keys secret platform`.
2. Guardala en un gestor de contraseñas compartido con Bernardo (Bitwarden,
   1Password) como *Safexy · testnet · admin y plataforma (GDN67…UL7J)*.
3. Comprobá el respaldo restaurándolo en una identidad temporal:
   `stellar keys add prueba-respaldo --secret-key` (pega la clave cuando la
   pide), `stellar keys address prueba-respaldo` tiene que dar
   `GDN67WXNNV6RJIYLBLP5FMP2QOYYID45LSC4ZADQM3ZMTRQ2Y57LUL7J`, y después
   `stellar keys rm prueba-respaldo --force`.
4. Nunca por WhatsApp, mail, Drive ni pegada en un chat con un agente.

## 4. Procedimiento para mainnet (ensayado en testnet)

Se ensayó completo el 2026-12-06 con cuentas y contrato descartables
(`CDSADKBRFGXOGA3WVHA63SLHPSHTPQDZEUU4XDO3XFHZGWD3RULEVJHJ`): traspaso de la
clave caliente a una multisig 2-de-2, rechazo con una sola firma (`TxBadAuth`),
cambio de configuración con las dos firmas, y la clave caliente ya sin poder de
admin. El control del build dio `ok` contra ese contrato.

**1. Claves personales.** Cada uno genera su clave en su propio dispositivo
(idealmente hardware wallet o Freighter). Sólo se comparten las direcciones
públicas: `G_GUILLE` y `G_BERNA`.

**2. Cuenta admin multisig.** Una cuenta nueva `admin`, fondeada con XLM. Primero
se agrega un firmante; en la segunda transacción el otro, los umbrales en 2 y la
clave maestra en 0 (en ese orden, para no quedar afuera a mitad de camino):

```bash
stellar tx new set-options --source admin --network mainnet \
  --signer G_GUILLE --signer-weight 1
stellar tx new set-options --source admin --network mainnet \
  --signer G_BERNA --signer-weight 1 --master-weight 0 \
  --low-threshold 2 --med-threshold 2 --high-threshold 2
```

Comprobar en Horizon: umbrales en 2, dos firmantes con peso 1 y la maestra en 0.
Desde acá la clave maestra de `admin` ya no sirve: se puede descartar.

**3. Tesorería.** Igual que el paso 2, con trustline de USDC.

**4. Clave caliente nueva** para el servidor, sólo con XLM para fees (saldo
bajo, se recarga). Va a `PLATFORM_SECRET_KEY` en Vercel.

**5. Deploy del contrato** con `--admin` = la cuenta multisig y `--treasury` =
la tesorería. Si se despliega con otra admin, se traspasa con
`propose_admin` / `accept_admin` (paso 6).

**6. Firmar una operación de admin** (por ejemplo `accept_admin` o
`set_fee_bps`). La multisig es el origen de la transacción y cada firmante firma
por separado:

```bash
stellar contract invoke --id $CONTRATO --source $ADMIN --network mainnet \
  --build-only -- set_fee_bps --fee_bps 50 > tx.xdr
stellar tx simulate --network mainnet --source $ADMIN < tx.xdr > tx-sim.xdr
stellar tx sign --network mainnet --sign-with-key guille < tx-sim.xdr > tx-1.xdr   # Guillermo
stellar tx sign --network mainnet --sign-with-key berna  < tx-1.xdr > tx-2.xdr     # Bernardo
stellar tx send --network mainnet < tx-2.xdr
```

Con una sola firma la red responde `TxBadAuth` y no cambia nada.

**7. Verificar** con `get_config` que el admin es la multisig, y que el build de
Vercel imprime `Key separation: ok`.
