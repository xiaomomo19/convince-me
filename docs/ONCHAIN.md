# On-Chain Evidence: Addresses and All Transaction Hashes

> **English** · [中文](ONCHAIN.zh.md)

> Deep-dive appendix to the [README](../README.md): the three contract addresses of this version, 8 deployment transactions, and the hash for every step of 3 real on-chain cases. All were read back one by one from on-chain event logs / `cast tx` and can be opened directly in an explorer. Rules are in [RULES.md](RULES.md), operations in [RUNBOOK.md](RUNBOOK.md).

---

## Contract Addresses (Redeployed 2026-12-03, Currently Active)

| Chain | Contract | Address | Explorer |
|---|---|---|---|
| Source chain Sepolia | `CaseFunding` | `0x3bD4ed5c0dd2F6903902da2Fe172d29ed5368222` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0x3bD4ed5c0dd2F6903902da2Fe172d29ed5368222) |
| Reactive Lasna | `DrawReactive` | `0xD5f4d914E1406449B95de981e5a810F4A11A3996` | [Reactscan](https://lasna.reactscan.net/address/0xD5f4d914E1406449B95de981e5a810F4A11A3996) |
| Destination chain Sepolia | `CaseLedger` | `0x51f305a59e03C10D6a7b282FfF256f96714074E0` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0x51f305a59e03C10D6a7b282FfF256f96714074E0) |

> ✅ **Redeployment completed 2026-12-03** (three phases at 5/5/5, stake floor 0.003 ETH, top-up / withdrawal, full report text on-chain). The addresses above and the hashes below are **real on-chain data for this version**, verified one by one against event logs.
>
> Binding relationships read back on-chain after deployment: `Funding.ledger()` = `Draw.recipient()` = `Draw.reportContract()` = `0x51f305…074E0`; `Draw.cronSubscribed()` reading `false` is normal (auto-unsubscribed when idle, auto-resubscribed once a case is funded). Four tiers at `0.0001/0.0002/0.0003/0.0003 ETH`; `REACTIVE_FUND` actually funded with **10 lREACT**. Both labs registered with `0.003 ETH` each, and cases were only opened **after the 100-block list delay**. Each timeout still slashes only `0.0003 ETH`. The three `VITE_*` addresses in `frontend/.env` were synced to this same new set.

---

## Deployment Transaction Hashes (2026-12-03, This Version)

> The real transaction hashes of the five deployment steps, all confirmed from on-chain event logs / `cast tx`. Step 1's broadcast record was once judged "unfinished" by Foundry because a receipt was missing; step 3 used `--start-fresh` to archive it and continue. On-chain checks confirmed `cast code` showed deployed code and `ledger()` was still 0 — nothing was deployed twice.

| Step | Chain | Transaction | Hash | Explorer |
|---|---|---|---|---|
| 1) Deploy Funding | Sepolia | CREATE | `0x469015e5647e2ec1149dda2733a8b6201144cf580c0f43a2f5db58750bef3b38` | [Etherscan](https://sepolia.etherscan.io/tx/0x469015e5647e2ec1149dda2733a8b6201144cf580c0f43a2f5db58750bef3b38) |
| 2) Deploy DrawReactive | Lasna | CREATE | `0xe40c99a814de8bc968b1f221718b1798b82d9e2593c055deff81b0d51a8bf7a4` | [Reactscan](https://lasna.reactscan.net/tx/0xe40c99a814de8bc968b1f221718b1798b82d9e2593c055deff81b0d51a8bf7a4) |
| 3) Deploy Ledger | Sepolia | CREATE | `0x1fcbc6d06ff516d30e3601d74ba21a86ac0af72e158fd004f426bf3d7ddafe26` | [Etherscan](https://sepolia.etherscan.io/tx/0x1fcbc6d06ff516d30e3601d74ba21a86ac0af72e158fd004f426bf3d7ddafe26) |
| 3) `setLedger` | Sepolia | CALL | `0xd78f6a9b8e8c7f61764706cfb43ceb61ba800cec252527a517d4feff9b28b16e` | [Etherscan](https://sepolia.etherscan.io/tx/0xd78f6a9b8e8c7f61764706cfb43ceb61ba800cec252527a517d4feff9b28b16e) |
| 4) `setRecipient` | Lasna | CALL | `0x7c0cfdf28c4b9a849ac5513fe72b723d59b72096bd4160877db597f5c544bd45` | [Reactscan](https://lasna.reactscan.net/tx/0x7c0cfdf28c4b9a849ac5513fe72b723d59b72096bd4160877db597f5c544bd45) |
| 4) `setReportContract` | Lasna | CALL | `0x4893e67f13acf2ac1fc36c79983dba21c7d6b8a932d22945225df169fe19ae07` | [Reactscan](https://lasna.reactscan.net/tx/0x4893e67f13acf2ac1fc36c79983dba21c7d6b8a932d22945225df169fe19ae07) |
| 5) Lab 1 register | Sepolia | registerLab | `0x07a2388883834074a55518aa73aa2003f14bfab4c2c9f57fa592078c4e8e1b7d` | [Etherscan](https://sepolia.etherscan.io/tx/0x07a2388883834074a55518aa73aa2003f14bfab4c2c9f57fa592078c4e8e1b7d) |
| 5) Lab 2 register | Sepolia | registerLab | `0x52356b28200757bf6cda8520458191ca366622bf7a03ebfd5c974ea88aa061d4` | [Etherscan](https://sepolia.etherscan.io/tx/0x52356b28200757bf6cda8520458191ca366622bf7a03ebfd5c974ea88aa061d4) |

---

## Transaction Hashes (2026-12-03, Three On-Chain Cases in This Round)

> **3 real cases** recorded after this version's redeployment, all on the full-panel 0.0003 ETH tier:
> - **case #1**: after all three phases the drawn lab deliberately withheld the report → phase ③ timeout; bounty refunded pro rata minus the 1% fee, plus one stake slashed. `TimedOut` / `Refunded` / `LabSlashed` / `DeployerFee` all occur in the same transaction.
> - **case #2 / #3**: full report text submitted on time and written on-chain → 99% of the bounty to the drawn lab, 1% fee to the deployer; `ReportSubmitted` / `Paid` / `DeployerFee` are the same transaction. Both cases share subjectHash `0x2232536a…ba669` (two re-checks of the same subject); two English "Seawater Analysis Report" files measured petroleum oils at **0.37 / 0.42 mg/L** and can be compared item by item on the front-end comparison page.
>
> Every hash below is clickable. Also: a `PauseCompensated` event appeared once after the draw in each of cases #2 / #3, showing the Lasna outage-compensation mechanism really fired on-chain — it only shifted deadlines and did not change how funds were split.

| Step | Chain | case #1 (timeout refund) | case #2 (report on time) | case #3 (report on time) |
|---|---|---|---|---|
| Open `CaseCreated` | Sepolia | [`0x8548…f670`](https://sepolia.etherscan.io/tx/0x85488aad1709161f24ab0ae67678a5748222dcac8b37f1116dc1e4dce62ff670) | [`0xd22a…4d37`](https://sepolia.etherscan.io/tx/0xd22a6be28d128b37bde7bf96f076c6385eafc88bce54735610cf0c4ab5164d37) | [`0xa5f0…465f`](https://sepolia.etherscan.io/tx/0xa5f0f75dcac61d63718f29fc0c72b71780855d9c4ee0866b9017607f8662465f) |
| Target reached `Funded` | Sepolia | [`0x7a43…51fc`](https://sepolia.etherscan.io/tx/0x7a43452369873cb59c6e67581337e3bf99ee51436e3c7ed06891939fa6f551fc) | [`0xa130…4ad3`](https://sepolia.etherscan.io/tx/0xa130a68855eed97770a17e663d95d7d9e0b0db30bf8d27fef30a39e530de4ad3) | [`0xc67e…c81e`](https://sepolia.etherscan.io/tx/0xc67eab6602f3a9392f1ea36d1ac39bf3b62343125a83ee3c620c94a6b89bc81e) |
| Reactive `react()` + todo registered | Lasna | [`0x0d46…52a8`](https://lasna.reactscan.net/tx/0x0d46b32dd666ade6408369b7007e475791fe118d31bc2206fa207cc359ac52a8) | [`0x2f58…2c9`](https://lasna.reactscan.net/tx/0x2f58654438fe5dc7fca0691a16c99274d3e43bbb793c20ce62472889cc34f2c9) | [`0xa383…4a0`](https://lasna.reactscan.net/tx/0xa3830a442b0c58972ce9b2caf4a51e186db2cc1f761ef0b4cbe1660cd6b7f4a0) |
| Draw callback `Drawn` | Sepolia | [`0xb11d…a489`](https://sepolia.etherscan.io/tx/0xb11d4e904ee9d2a13684714ca59efd44071ada7d5a9d99520016efa0999aa489) | [`0x0951…fad1`](https://sepolia.etherscan.io/tx/0x0951039097d2bd204998547adf99c96be0d91d11306b5c86712dee1d32befad1) | [`0x4e0e…a5e4`](https://sepolia.etherscan.io/tx/0x4e0e0d7542ee154f18c8db40cd1b2efe1f0fb3591202472d3c22480bc6b7a5e4) |
| Shipped | Sepolia | [`0x8247…3a99`](https://sepolia.etherscan.io/tx/0x8247f30633483b6b6bd72e4adf5521a38153fa23c9f60799724a3136c8db3a99) | [`0xfe9b…12f2`](https://sepolia.etherscan.io/tx/0xfe9be5068b040c5f1ca9e4d2bfffa4abb54e567415c0c4a49eb23599c02e12f2) | [`0xd25c…daaa`](https://sepolia.etherscan.io/tx/0xd25cd5b24fd3d3966909c94f9e8e21d823cbf84987c44e82eeeb1941da3edaaa) |
| Received | Sepolia | [`0xaf8d…20b6`](https://sepolia.etherscan.io/tx/0xaf8d9b734905e4d846dfcf0f1fcf803d75b7de4410952de5934ff3392d6c20b6) | [`0x49b1…bc6a`](https://sepolia.etherscan.io/tx/0x49b1c84f90231612079328c631875b5b8755ffdb6fcdf73045e0fe6116a0bc6a) | [`0x71f6…2bb8`](https://sepolia.etherscan.io/tx/0x71f65769144b02622bbdc26e670d0dcab30058da09287ca98ba30e9f9ddb2bb8) |
| Outcome (timeout refund / report + payout) | Sepolia | [`0x8741…c820`](https://sepolia.etherscan.io/tx/0x87418848d934723b9d5a3ff21c32ccaf75c8ae931cbe8710eded97eeea04c820) | [`0xcba1…fba9`](https://sepolia.etherscan.io/tx/0xcba10db545217db40d76490b6e72228f9f01074258424b443c6628f93f4bfba9) | [`0x3eaf…e76`](https://sepolia.etherscan.io/tx/0x3eaf2e105270901c66b8666e19759bb62e3b91976a8ba062d0f5e5351f0dee76) |
| Closing tick (timeout / todo cleared) | Lasna | [`0x4f51…a70f`](https://lasna.reactscan.net/tx/0x4f5145183ee8f79a8f98bf1328c71678cb49ca1c4cfa47edca6b76da96b4a70f) | [`0xf8d9…afba`](https://lasna.reactscan.net/tx/0xf8d9caff614cfb8e4d96d371032769ff017544f5dddd3f97067b30a2228bafba) | [`0xc36e…4ae0`](https://lasna.reactscan.net/tx/0xc36e2839e55c64f71b20e030d76d4292341e6dc229fb254a368272d4b4d4aae0) |
