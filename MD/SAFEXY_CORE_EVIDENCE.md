# Safexy Core — evidencia del Entregable 1

Corrida: 2026-12-19T10:11:42.518Z · API: https://rental-guarantee-stellar.vercel.app

Tres garantías completas —creadas, fondeadas y liquidadas— **a través de la API**
(`/api/v1`, autenticada por API key de partner) sobre Stellar testnet. Cubren los
cuatro movimientos del SOW: create, deposit, return, extend.

## Garantía 1 — liquidación acordada (propose → accept → execute)

- Referencia: **SFX-2026-000207**
- `create` → [`180a8922382fbaccd93f95798e607ba9a202d78693c664dc6d03a10747c99b05`](https://stellar.expert/explorer/testnet/tx/180a8922382fbaccd93f95798e607ba9a202d78693c664dc6d03a10747c99b05)
- `fund` → [`0a18c537723845965c05015e671d3775d4359ad9eb851079f7791985dfd98cef`](https://stellar.expert/explorer/testnet/tx/0a18c537723845965c05015e671d3775d4359ad9eb851079f7791985dfd98cef)
- `propose` → [`47d9c59dd035eb6895cca8db9986f91acac544d2bd81a3b5616a4cebfd9ae552`](https://stellar.expert/explorer/testnet/tx/47d9c59dd035eb6895cca8db9986f91acac544d2bd81a3b5616a4cebfd9ae552)
- `accept` → [`1abbf8573d3de03e16980b9d4bc96826761afa00375fe9f1c6fea3f266ab11fe`](https://stellar.expert/explorer/testnet/tx/1abbf8573d3de03e16980b9d4bc96826761afa00375fe9f1c6fea3f266ab11fe)
- `execute` → [`cd8c04fb1e58fe5ad64ee8bf62dd4f920dc7e889ccf9850c4ba221cf6c484c48`](https://stellar.expert/explorer/testnet/tx/cd8c04fb1e58fe5ad64ee8bf62dd4f920dc7e889ccf9850c4ba221cf6c484c48)

## Garantía 2 — devolución unilateral parcial + liquidación

- Referencia: **SFX-2026-000208**
- `create` → [`86c50f394a823ac3b12363483802360e2ba513eb6b5d07c8e4b9494a31326aa2`](https://stellar.expert/explorer/testnet/tx/86c50f394a823ac3b12363483802360e2ba513eb6b5d07c8e4b9494a31326aa2)
- `fund` → [`e2f5d7ed029c5266e914eeaaacaa03ff138c9fab212e6ba5854221075db411ef`](https://stellar.expert/explorer/testnet/tx/e2f5d7ed029c5266e914eeaaacaa03ff138c9fab212e6ba5854221075db411ef)
- `return-unilateral` → [`9fab78cd0546f56db6d4cbef504d4cef0d5e5d2eb760a03a33203af93ea4aff3`](https://stellar.expert/explorer/testnet/tx/9fab78cd0546f56db6d4cbef504d4cef0d5e5d2eb760a03a33203af93ea4aff3)
- `propose` → [`f515f4725a95d5097820c8c04af6843dd72413cadbf6990e0586447cad579cc5`](https://stellar.expert/explorer/testnet/tx/f515f4725a95d5097820c8c04af6843dd72413cadbf6990e0586447cad579cc5)
- `accept` → [`1f8ae7a188483110d6478545b0361ef30e437e2a268dd7b4e108c062f3831449`](https://stellar.expert/explorer/testnet/tx/1f8ae7a188483110d6478545b0361ef30e437e2a268dd7b4e108c062f3831449)
- `execute` → [`7f570f19f1657f9273b6bb121ce9854fdd3e0dc1dd1f126d0c36fa01c721a564`](https://stellar.expert/explorer/testnet/tx/7f570f19f1657f9273b6bb121ce9854fdd3e0dc1dd1f126d0c36fa01c721a564)

## Garantía 3 — extensión de monto y plazo + liquidación

- Referencia: **SFX-2026-000209**
- `create` → [`920f7dc41fb37e045d43e3707be58d185eb6ac8c18bee0d53aadb53185279ba9`](https://stellar.expert/explorer/testnet/tx/920f7dc41fb37e045d43e3707be58d185eb6ac8c18bee0d53aadb53185279ba9)
- `fund` → [`a664bd5a449560c6adee9db826f5379f269aaa556155bb67bab691b39ef67a08`](https://stellar.expert/explorer/testnet/tx/a664bd5a449560c6adee9db826f5379f269aaa556155bb67bab691b39ef67a08)
- `extend-propose` → [`1d61237e94f065e83c77dca7cd53a8c9bed1f7398e7ac059043d1e86f3ad217b`](https://stellar.expert/explorer/testnet/tx/1d61237e94f065e83c77dca7cd53a8c9bed1f7398e7ac059043d1e86f3ad217b)
- `extend-accept` → [`b428503c075a8583f3c476370ab3573f4879f71f053ad04a2ff95ffeccd73cad`](https://stellar.expert/explorer/testnet/tx/b428503c075a8583f3c476370ab3573f4879f71f053ad04a2ff95ffeccd73cad)
- `propose` → [`bf455d1fbca919587308303d71540108e905ac682c4df36507c4f2d4b1e87432`](https://stellar.expert/explorer/testnet/tx/bf455d1fbca919587308303d71540108e905ac682c4df36507c4f2d4b1e87432)
- `accept` → [`56d5c7e99abd05b2e4ac2652bcbcd5d4c3f9240046b399e338c4ce6408aea73e`](https://stellar.expert/explorer/testnet/tx/56d5c7e99abd05b2e4ac2652bcbcd5d4c3f9240046b399e338c4ce6408aea73e)
- `execute` → [`0b361e25122d87071b5b22e1d323428f910e9996896a0690fa72e38b214c721a`](https://stellar.expert/explorer/testnet/tx/0b361e25122d87071b5b22e1d323428f910e9996896a0690fa72e38b214c721a)

Cada hash está firmado por la wallet del usuario a través de la API y verificable
en el explorador. Las garantías viven en el contrato de escrow
`CCR3OY2DAFWFQAWHOI3XCSDRYFENUQKR5RXSLI7FB5JOEWU7S5CPJZ53` (testnet).