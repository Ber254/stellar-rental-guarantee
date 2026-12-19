# Safexy Core — evidencia del Entregable 1

Corrida: 2026-12-19T09:59:47.162Z · API: http://localhost:3000

Tres garantías completas —creadas, fondeadas y liquidadas— **a través de la API**
(`/api/v1`, autenticada por API key de partner) sobre Stellar testnet. Cubren los
cuatro movimientos del SOW: create, deposit, return, extend.

## Garantía 1 — liquidación acordada (propose → accept → execute)

- Referencia: **SFX-2026-000543**
- `create` → [`03b044e83e7425f75ac189cbbde5c95af4a61a7002d519676f79baca110aa3b2`](https://stellar.expert/explorer/testnet/tx/03b044e83e7425f75ac189cbbde5c95af4a61a7002d519676f79baca110aa3b2)
- `fund` → [`3bf17677a258ec0468e7c1f65c3b313e0a4f0cd093bafed158fb085bb10f3387`](https://stellar.expert/explorer/testnet/tx/3bf17677a258ec0468e7c1f65c3b313e0a4f0cd093bafed158fb085bb10f3387)
- `propose` → [`8e973a960ef4b6e8e5d7256347740a83c4475e2124d716b235f6f45c2aef8f23`](https://stellar.expert/explorer/testnet/tx/8e973a960ef4b6e8e5d7256347740a83c4475e2124d716b235f6f45c2aef8f23)
- `accept` → [`6f18a04ce79ca9d034b35c14c8bff9c93d5cc442125a227bdc0a56389dbdce8f`](https://stellar.expert/explorer/testnet/tx/6f18a04ce79ca9d034b35c14c8bff9c93d5cc442125a227bdc0a56389dbdce8f)
- `execute` → [`77ff31778e14426ee5fef8ed6cf7fac6d6ea2f891fed15997be483d33cb5c610`](https://stellar.expert/explorer/testnet/tx/77ff31778e14426ee5fef8ed6cf7fac6d6ea2f891fed15997be483d33cb5c610)

## Garantía 2 — devolución unilateral parcial + liquidación

- Referencia: **SFX-2026-000544**
- `create` → [`9000522905930aa7ec2a4a1a401064fdf2c4c1a433bb42965f85d1acf18a9a7f`](https://stellar.expert/explorer/testnet/tx/9000522905930aa7ec2a4a1a401064fdf2c4c1a433bb42965f85d1acf18a9a7f)
- `fund` → [`47dd4d89b58bed5ba920171393bdfa4f0fd9246ed4ebc13ab07adf5ce3a909aa`](https://stellar.expert/explorer/testnet/tx/47dd4d89b58bed5ba920171393bdfa4f0fd9246ed4ebc13ab07adf5ce3a909aa)
- `return-unilateral` → [`c5097d13fa8269cd7decaa2346ae277d058e37028953a4f4df1f5609c0854f74`](https://stellar.expert/explorer/testnet/tx/c5097d13fa8269cd7decaa2346ae277d058e37028953a4f4df1f5609c0854f74)
- `propose` → [`193294a8e0f9b008274934a6759490e7c846b552ace87e018247402ab495aff7`](https://stellar.expert/explorer/testnet/tx/193294a8e0f9b008274934a6759490e7c846b552ace87e018247402ab495aff7)
- `accept` → [`d9064e7d3105a076d858ebc4792e650ad0c5c4652311e769bb7ba9919f7bfe5f`](https://stellar.expert/explorer/testnet/tx/d9064e7d3105a076d858ebc4792e650ad0c5c4652311e769bb7ba9919f7bfe5f)
- `execute` → [`450fce6859e4c64f1110ce3d9d17da6953df5e1d69fc492b7cf8a0c247327908`](https://stellar.expert/explorer/testnet/tx/450fce6859e4c64f1110ce3d9d17da6953df5e1d69fc492b7cf8a0c247327908)

## Garantía 3 — extensión de monto y plazo + liquidación

- Referencia: **SFX-2026-000545**
- `create` → [`393c81c8d459b6bc490949e8673f8b9e53816f49aa808042a427c30c135c455d`](https://stellar.expert/explorer/testnet/tx/393c81c8d459b6bc490949e8673f8b9e53816f49aa808042a427c30c135c455d)
- `fund` → [`e2cc15989172ba52af439d980dccfde74efeb0231ba06365eadde7d817f6a9e0`](https://stellar.expert/explorer/testnet/tx/e2cc15989172ba52af439d980dccfde74efeb0231ba06365eadde7d817f6a9e0)
- `extend-propose` → [`9b5d3f9dbce42b04801d70f132e79f590ab332bdfd2b0d2fcad47cd493b43b73`](https://stellar.expert/explorer/testnet/tx/9b5d3f9dbce42b04801d70f132e79f590ab332bdfd2b0d2fcad47cd493b43b73)
- `extend-accept` → [`423b2d0c97f4d5036c0034e3061feae1631791ba7dc69cdb11dc0285e93c5141`](https://stellar.expert/explorer/testnet/tx/423b2d0c97f4d5036c0034e3061feae1631791ba7dc69cdb11dc0285e93c5141)
- `propose` → [`160d06a250628a73c0db4efbc06e9c5b3f2f4461842f41c16a7aeb872dbd1a17`](https://stellar.expert/explorer/testnet/tx/160d06a250628a73c0db4efbc06e9c5b3f2f4461842f41c16a7aeb872dbd1a17)
- `accept` → [`2d0d0333ddfea9e4092fb0fd352e55d93f4f43f8a9bf0f3a9d37f1cc5e5433d4`](https://stellar.expert/explorer/testnet/tx/2d0d0333ddfea9e4092fb0fd352e55d93f4f43f8a9bf0f3a9d37f1cc5e5433d4)
- `execute` → [`6555f42b4720e8f32babdcd603f9a240de45783657b7463e0cb1f29251f74139`](https://stellar.expert/explorer/testnet/tx/6555f42b4720e8f32babdcd603f9a240de45783657b7463e0cb1f29251f74139)

Cada hash está firmado por la wallet del usuario a través de la API y verificable
en el explorador. Las garantías viven en el contrato de escrow
`CCR3OY2DAFWFQAWHOI3XCSDRYFENUQKR5RXSLI7FB5JOEWU7S5CPJZ53` (testnet).