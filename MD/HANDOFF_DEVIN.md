# HANDOFF — Brief para trabajar con Devin

Contexto completo del proyecto para un agente nuevo. **Leer primero
`MD/README.md`** (índice de la documentación) y `AGENTS.md` (reglas de Next.js).

Actualizado: **2026-12-19**.

---

## 1. Qué es Safexy

Una **garantía de alquiler no-custodial sobre Stellar**. Un garante bloquea
USDC en un contrato Soroban a favor de un locador; el dinero queda trabado hasta
que ambos acuerdan cómo repartirlo. La plataforma **no custodia fondos ni claves
de usuarios**, no decide quién tiene razón y no es árbitro: sólo ejecuta lo que
las dos partes acordaron.

Puntos que definen el producto:

- **Roles por garantía**, no por usuario: la misma persona puede ser garante en
  una garantía y locador en otra.
- **Devoluciones parciales sucesivas**: el resto sigue bloqueado hasta llegar a
  cero.
- **Comisión de 0,5 %** (`fee_bps = 50`) sobre lo devuelto al garante, nunca
  sobre lo que recibe el locador.
- **Extensiones** con aumento (top-up) o disminución (devolución de diferencia).
- **Rechazo siempre con motivo**, y expiración automática a los 30 días si nadie
  acepta.

## 2. En qué etapa estamos

| Área | Estado |
| --- | --- |
| **Producto** | Completo y verificado: app en producción, contrato en **mainnet** (desde 2026-12-19) y en testnet (sandbox), 40 tests de Rust + 102 de la app (19 archivos), 42 transacciones on-chain con link público. API de partners `/api/v1` + webhooks firmados + `/docs` |
| **Instaward 1** | **Entregado y cerrado** (2026-12-04): evidencia en Drive con el formato de BAF y formulario de cierre enviado |
| **Instaward 2** | **Pagado** (2026-12-18: 43.079,46 XLM, tx `66dc1a9f…`). Sprint corriendo **18/12 → 17/01**. Entregables **1 (Safexy Core) y 3 (review + mainnet) CERRADOS**; falta solo el **2 (piloto con una institución)** |
| **Comercial** | Pendiente conseguir **una institución para el piloto** (banco, fintech o inmobiliaria). Es el Deliverable 2 y es lo que más puede frenar el sprint |
| **Auditoría** | 15 hallazgos, **15 resueltos** (ver `MD/AUDIT_2026-12.md`); decisión de claves en `MD/CLAVES.md` |

## 3. Estado del sprint (30 dias: 18/12 -> 17/01)

> El pago acreditó el 2026-12-18 y el sprint **está corriendo**. Estado por semana
> abajo: lo único sin cerrar es el piloto (semana 3).

| Semana | Entregable | Responsable |
| --- | --- | --- |
| 1 | **Safexy Core**: exponer la máquina de estados como API — crear garantía, depositar, devolver, extender — con API keys por socio | técnico | ✅ **Hecho** (2026-12-19) — `MD/SAFEXY_CORE_EVIDENCE.md` |
| 2 | Webhooks firmados con reintentos, sandbox público y documentación con ejemplos request/response | técnico | ✅ **Hecho** (2026-12-19) — `/docs`, OpenAPI, cola de entregas |
| 3 | **Piloto**: una institución ejecuta 5 a 10 garantías reales por la API, dentro de su flujo, incluyendo su honorario de gestión | comercial | ⏳ **Único pendiente** |
| 4 | Revisión de seguridad publicada (cada hallazgo con su commit) + deploy del contrato a **mainnet sin fondos reales** | técnico | ✅ **Hecho** (2026-12-19) — `CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y` |

## 4. Cómo está el código

**Stack:** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4 ·
Drizzle ORM sobre Postgres (Neon, con `pg` y TLS validado) · Stellar SDK 17 + Freighter · contrato
Soroban en Rust · Vitest · Vercel.

**Puntos clave del backend:**

- `src/lib/services/contracts.ts` — negocio: alta, aceptación, rechazo,
  detalle, expiración, notificaciones.
- `src/lib/services/chain.ts` — orquestación on-chain en **dos fases**
  (`startStep` construye el XDR para firmar; `completeStep` re-valida y envía).
  11 pasos. `applyStep` aplica cada paso dentro de una transacción de base.
- `src/lib/stellar/guarantee-contract.ts` — construcción de llamadas,
  **`assertMatchesCall`** (la barrera de seguridad: valida que el XDR firmado
  sea exactamente lo que planeó el servidor), fee-bump y envío.
- `src/lib/business-rules.ts` — `FEE_BPS = 50` y expiración a 30 días.
- `src/lib/money.ts` — montos en **bigint con 7 decimales** (stroops). Nunca
  floats en el camino crítico.
- `src/lib/db/pool-config.ts` — conexión única para app y scripts (`pg`; el
  driver `neon-http` no se usa porque no soporta transacciones).
- `scripts/check-key-separation.ts` — corre en cada build: en mainnet falla si
  la clave del servidor es la admin del contrato.
- `contracts/safexy-guarantee/` — contrato Soroban con 37 tests.

**Comandos:**

```bash
npm run lint        # eslint
npm run typecheck   # tsc --noEmit
npm test            # vitest (los de integración se saltan si no hay base)
npm run db:migrate  # migraciones + siembra (sólo con modo demo)
cd contracts && cargo test      # 37 tests del contrato
vercel --prod --yes             # deploy (a veces tira "Not authorized": reintentar)
```

**Base local de tests:** Postgres 18 en el puerto 5433, cluster temporal. Si no
está levantada, los tests de integración se saltan solos. Para correrlos:

```bash
PG="/c/Program Files/PostgreSQL/18/bin"
"$PG/initdb.exe" -D /tmp/pgtest -U postgres -A trust -E UTF8
"$PG/pg_ctl.exe" -D /tmp/pgtest -o "-p 5433" -l /tmp/pgtest.log start
"$PG/psql.exe" -h 127.0.0.1 -p 5433 -U postgres -c "create database safexy_test"
DATABASE_URL=postgres://postgres@127.0.0.1:5433/safexy_test npx tsx scripts/migrate.ts
DATABASE_URL=postgres://postgres@127.0.0.1:5433/safexy_test npm test
"$PG/pg_ctl.exe" -D /tmp/pgtest stop
```

`DATABASE_URL` por variable de entorno tiene prioridad sobre `.env.local`, que
no se toca.

## 5. Invariantes que NO se pueden romper

1. **No custodial**: nunca fondos ni claves de usuarios en el servidor.
2. **Roles por garantía**, verificados en cada paso (`planStep`).
3. **La comisión sólo se cobra sobre lo devuelto al garante.**
4. **Todo rechazo lleva motivo obligatorio.**
5. **`locked` nunca supera `funded`** y ninguna devolución excede el saldo.
6. **Montos en bigint/7 decimales**, no en floats.
7. **El XDR firmado se re-valida** antes de enviar (`assertMatchesCall`). No
   debilitar esa función.

## 6. Trabajo pendiente

De la auditoría (`MD/AUDIT_2026-12.md`), todo lo de código quedó cerrado el
2026-12-06. Queda:

1. **Respaldar fuera de esta PC la clave admin de testnet** (lo hace una
   persona, no un agente): pasos en `MD/CLAVES.md`, sección 3.
2. Rate limiter con almacenamiento externo si crece el tráfico (ya limpia las
   claves viejas; falta compartirlo entre instancias).
3. ~~Eliminar las cuentas demo antes de manejar dinero real~~ — **hecho** (2026-12-17): `npm run db:purge-demo`, avisa en el build si siguen existiendo.

Otros pendientes encontrados al revisar la documentación (2026-12-06):

4. **No se avisa cuando termina el período** (`ACTIVE → EXPIRED`): no hay tipo
   de notificación para ese caso. Los flujos lo describían como si existiera; se
   corrigieron los documentos, falta decidir si se implementa.
5. **Variables sobrantes en Vercel**: `SESSION_SECRET`,
   `NEXT_PUBLIC_DEMO_MODE_ENABLED` y las `NEXT_PUBLIC_*` de red, contrato y USDC
   no las lee el código (sólo `NEXT_PUBLIC_DEMO_MODE`). Se pueden borrar.
6. `STELLAR_SPONSOR_FEES` está apagado en producción: un usuario real con su
   propia wallet necesita XLM para las fees. Decidir antes del piloto.

## 7. Convenciones de trabajo

- **Español rioplatense/LATAM** para producto y documentación; inglés sólo en
  identificadores de código.
- **Todo cambio se prueba**: `lint` + `typecheck` + `npm test` + `cargo test`.
  Después commit, push a `main` y deploy a Vercel.
- **Al cambiar una decisión de negocio, actualizar la documentación** y anotarlo
  en `MD/CHANGELOG.md`. `MD/README.md` es el índice de todo.
- **Nunca**: tocar `.env.local`, commitear claves o frases semilla, cambiar la
  comisión sin que se pida, o romper un invariante de la sección 5.
- Las fechas y números de la documentación histórica (`0,05 %`, `27 tests`,
  `tenant`, `release_funds`) **no se corrigen**: son el registro de lo que pasó
  en su momento.

## 8. Dónde está todo

| Qué | Dónde |
| --- | --- |
| Índice de la documentación | `MD/README.md` |
| Reglas de negocio | `MD/BUSINESS_RULES.md` |
| Arquitectura actual | `MD/ARCHITECTURE_CURRENT.md` |
| Auditoría y pendientes | `MD/AUDIT_2026-12.md` |
| Contrato e invariantes | `SMART_CONTRACT.md` (raíz), `MD/BLOCKCHAIN.md` |
| Claves: quién firma qué, respaldo y mainnet | `MD/CLAVES.md` |
| Evidencia on-chain | `MD/VERIFICATION.md` |
| Plan y SOW de la etapa 2 | `MD/PLAN_ETAPA_2.md`, `MD/SOW_ETAPA_2.md` |
| Aplicación al Instaward 2 | `MD/INSTAWARD2_APPLICATION_EN.md` |
| Deploy a mainnet (hecho, con links) | `MD/MAINNET_DEPLOY.md` |
| Evidencia de Safexy Core (Entregable 1) | `MD/SAFEXY_CORE_EVIDENCE.md` |
| Runbook de claves y mainnet | `MD/CLAVES.md`, `MD/GUIA_BERNARDO.md` |

## 9. Infraestructura y credenciales

- **Repo:** `https://github.com/Ber254/stellar-rental-guarantee`, rama `main`.
- **App:** `https://rental-guarantee-stellar.vercel.app` (Vercel).
- **Contrato mainnet (desde 2026-12-19, `fee_bps = 50`):**
  `CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y` — admin y
  treasury = wallet del proyecto `GD6QUTSGLVKHUKP6UIS6ZCGU2OSLOKB6IPKR5TZWK2OLBNDH4CPU4WEU`;
  pasa a multisig 2-de-2 el 23/12. Detalle: `MD/MAINNET_DEPLOY.md`.
- **Contrato testnet (sandbox, `fee_bps = 50`):**
  `CCR3OY2DAFWFQAWHOI3XCSDRYFENUQKR5RXSLI7FB5JOEWU7S5CPJZ53`
- **Contrato anterior (histórico, `fee_bps = 5`):**
  `CCAT2N5JSRUO2UJDB7RFSUG2FWUO2X77VJBSVLVTZI2VDZOSOYSH76LV`
- **USDC testnet (SAC):** `CDSA3RLXVDMZGV6ZWDZY3HKFDJT2ZSEUCHPMG3OQXQUNU5W64XMHCIIO`
- **Wallet del equipo (donde se paga el Instaward):** `GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA`
- Las claves viven en `.env.local` (gitignored). El contrato de testnet
  vigente **no permite cambiar el admin** (se desplegó antes de
  `propose_admin`), así que esa clave se respalda. Quién firma qué y el
  procedimiento de mainnet (admin multisig 2-de-2): `MD/CLAVES.md`.

## 10. Equipo

- **Bernardo Foco** — founder, negocio y alianzas (`@Berna_F`).
- **Guillermo Farfán** — tech lead, contrato y backend (`@churrasco21`).
- **Daniela Henao** — chapter lead de BAF para Argentina; es la contraparte del
  Instaward.
