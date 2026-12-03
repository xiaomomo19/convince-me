# 链上证据：地址与全部交易哈希

> **中文** · [English](ONCHAIN.md)

> 本文是 [README](../README.zh.md) 的深挖附录：本版部署的三个合约地址、8 笔部署交易、3 个真链案例的每一步哈希。全部由链上事件日志 / `cast tx` 逐笔回读确认，可直接点开在浏览器复核。规则见 [RULES.zh.md](RULES.zh.md)，运维见 [RUNBOOK.zh.md](RUNBOOK.zh.md)。

---

## 合约地址（2026-12-03 重新部署，当前有效）

| 链 | 合约 | 地址 | 浏览器 |
|---|---|---|---|
| 源链 Sepolia | `CaseFunding` | `0x3bD4ed5c0dd2F6903902da2Fe172d29ed5368222` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0x3bD4ed5c0dd2F6903902da2Fe172d29ed5368222) |
| Reactive Lasna | `DrawReactive` | `0xD5f4d914E1406449B95de981e5a810F4A11A3996` | [Reactscan](https://lasna.reactscan.net/address/0xD5f4d914E1406449B95de981e5a810F4A11A3996) |
| 目标链 Sepolia | `CaseLedger` | `0x51f305a59e03C10D6a7b282FfF256f96714074E0` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0x51f305a59e03C10D6a7b282FfF256f96714074E0) |

> ✅ **2026-12-03 重新部署完成**（三段 5/5/5、押金下限 0.003 ETH、可充值/取回、报告全文上链）。上表地址与下方哈希均为**本版真实链上数据**，已从链上事件日志逐笔回读核对。
>
> 部署后绑定关系链上读回：`Funding.ledger()` = `Draw.recipient()` = `Draw.reportContract()` = `0x51f305…074E0`；`Draw.cronSubscribed()` 为 `false` 是正常状态（没活动单时自动退订，凑满后自动重订）。四档 `0.0001/0.0002/0.0003/0.0003 ETH`；`REACTIVE_FUND` 实充 **10 lREACT**。两家实验室各押 `0.003 ETH` 登记，**名单延迟 100 块生效**后才发起 case；每次超时仍只罚 `0.0003 ETH`。`frontend/.env` 的三个 `VITE_*` 地址已同步为同一组新地址。

---

## 部署交易哈希（2026-12-03 本版）

> 五步部署的真实交易哈希，均由链上事件日志 / `cast tx` 回读确认。① 的广播记录曾因缺回执被 Foundry 判为「unfinished」，③ 用 `--start-fresh` 归档后继续；链上核对 `cast code` 有代码、`ledger()` 仍为 0，未重复部署。

| 步骤 | 链 | 交易 | 哈希 | 浏览器 |
|---|---|---|---|---|
| ① 部署 Funding | Sepolia | CREATE | `0x469015e5647e2ec1149dda2733a8b6201144cf580c0f43a2f5db58750bef3b38` | [Etherscan](https://sepolia.etherscan.io/tx/0x469015e5647e2ec1149dda2733a8b6201144cf580c0f43a2f5db58750bef3b38) |
| ② 部署 DrawReactive | Lasna | CREATE | `0xe40c99a814de8bc968b1f221718b1798b82d9e2593c055deff81b0d51a8bf7a4` | [Reactscan](https://lasna.reactscan.net/tx/0xe40c99a814de8bc968b1f221718b1798b82d9e2593c055deff81b0d51a8bf7a4) |
| ③ 部署 Ledger | Sepolia | CREATE | `0x1fcbc6d06ff516d30e3601d74ba21a86ac0af72e158fd004f426bf3d7ddafe26` | [Etherscan](https://sepolia.etherscan.io/tx/0x1fcbc6d06ff516d30e3601d74ba21a86ac0af72e158fd004f426bf3d7ddafe26) |
| ③ `setLedger` | Sepolia | CALL | `0xd78f6a9b8e8c7f61764706cfb43ceb61ba800cec252527a517d4feff9b28b16e` | [Etherscan](https://sepolia.etherscan.io/tx/0xd78f6a9b8e8c7f61764706cfb43ceb61ba800cec252527a517d4feff9b28b16e) |
| ④ `setRecipient` | Lasna | CALL | `0x7c0cfdf28c4b9a849ac5513fe72b723d59b72096bd4160877db597f5c544bd45` | [Reactscan](https://lasna.reactscan.net/tx/0x7c0cfdf28c4b9a849ac5513fe72b723d59b72096bd4160877db597f5c544bd45) |
| ④ `setReportContract` | Lasna | CALL | `0x4893e67f13acf2ac1fc36c79983dba21c7d6b8a932d22945225df169fe19ae07` | [Reactscan](https://lasna.reactscan.net/tx/0x4893e67f13acf2ac1fc36c79983dba21c7d6b8a932d22945225df169fe19ae07) |
| ⑤ 实验室1 登记 | Sepolia | registerLab | `0x07a2388883834074a55518aa73aa2003f14bfab4c2c9f57fa592078c4e8e1b7d` | [Etherscan](https://sepolia.etherscan.io/tx/0x07a2388883834074a55518aa73aa2003f14bfab4c2c9f57fa592078c4e8e1b7d) |
| ⑤ 实验室2 登记 | Sepolia | registerLab | `0x52356b28200757bf6cda8520458191ca366622bf7a03ebfd5c974ea88aa061d4` | [Etherscan](https://sepolia.etherscan.io/tx/0x52356b28200757bf6cda8520458191ca366622bf7a03ebfd5c974ea88aa061d4) |

---

## 交易哈希（2026-12-03 本轮三单真链演示）

> 本版重新部署后整理的 **3 个真实案例**，均为全项档 0.0003 ETH：
> - **case #1**：三段走完后中签实验室故意不交报告 → 段③超时，赏金扣 1% 抽成后按出资比例退回 + 罚没一份押金；同一笔交易里 `TimedOut` / `Refunded` / `LabSlashed` / `DeployerFee` 一起发生。
> - **case #2 / #3**：按时交报告全文上链 → 赏金 99% 打给中签实验室、1% 抽成给部署人；`ReportSubmitted` / `Paid` / `DeployerFee` 是同一笔交易。两单 subjectHash 均为 `0x2232536a…ba669`（同一标的的两次复检）；两份英文《Seawater Analysis Report》石油类实测分别为 **0.37 / 0.42 mg/L**，可在前端对比页并排逐项核验。
>
> 下面每笔哈希都可点开查看。另：case #2 / #3 抽签后链上各出现一次 `PauseCompensated` 事件，说明 Lasna 停摆补时机制在真链上被实际触发过，补时只平移截止时间、没有改变资金分配。

| 步骤 | 链 | case #1（超时退款） | case #2（按时交报告） | case #3（按时交报告） |
|---|---|---|---|---|
| 发起 `CaseCreated` | Sepolia | [`0x8548…f670`](https://sepolia.etherscan.io/tx/0x85488aad1709161f24ab0ae67678a5748222dcac8b37f1116dc1e4dce62ff670) | [`0xd22a…4d37`](https://sepolia.etherscan.io/tx/0xd22a6be28d128b37bde7bf96f076c6385eafc88bce54735610cf0c4ab5164d37) | [`0xa5f0…465f`](https://sepolia.etherscan.io/tx/0xa5f0f75dcac61d63718f29fc0c72b71780855d9c4ee0866b9017607f8662465f) |
| 凑满 `Funded` | Sepolia | [`0x7a43…51fc`](https://sepolia.etherscan.io/tx/0x7a43452369873cb59c6e67581337e3bf99ee51436e3c7ed06891939fa6f551fc) | [`0xa130…4ad3`](https://sepolia.etherscan.io/tx/0xa130a68855eed97770a17e663d95d7d9e0b0db30bf8d27fef30a39e530de4ad3) | [`0xc67e…c81e`](https://sepolia.etherscan.io/tx/0xc67eab6602f3a9392f1ea36d1ac39bf3b62343125a83ee3c620c94a6b89bc81e) |
| Reactive `react()` + 登记待办 | Lasna | [`0x0d46…52a8`](https://lasna.reactscan.net/tx/0x0d46b32dd666ade6408369b7007e475791fe118d31bc2206fa207cc359ac52a8) | [`0x2f58…2c9`](https://lasna.reactscan.net/tx/0x2f58654438fe5dc7fca0691a16c99274d3e43bbb793c20ce62472889cc34f2c9) | [`0xa383…4a0`](https://lasna.reactscan.net/tx/0xa3830a442b0c58972ce9b2caf4a51e186db2cc1f761ef0b4cbe1660cd6b7f4a0) |
| 抽签回调 `Drawn` | Sepolia | [`0xb11d…a489`](https://sepolia.etherscan.io/tx/0xb11d4e904ee9d2a13684714ca59efd44071ada7d5a9d99520016efa0999aa489) | [`0x0951…fad1`](https://sepolia.etherscan.io/tx/0x0951039097d2bd204998547adf99c96be0d91d11306b5c86712dee1d32befad1) | [`0x4e0e…a5e4`](https://sepolia.etherscan.io/tx/0x4e0e0d7542ee154f18c8db40cd1b2efe1f0fb3591202472d3c22480bc6b7a5e4) |
| 已送达 `Shipped` | Sepolia | [`0x8247…3a99`](https://sepolia.etherscan.io/tx/0x8247f30633483b6b6bd72e4adf5521a38153fa23c9f60799724a3136c8db3a99) | [`0xfe9b…12f2`](https://sepolia.etherscan.io/tx/0xfe9be5068b040c5f1ca9e4d2bfffa4abb54e567415c0c4a49eb23599c02e12f2) | [`0xd25c…daaa`](https://sepolia.etherscan.io/tx/0xd25cd5b24fd3d3966909c94f9e8e21d823cbf84987c44e82eeeb1941da3edaaa) |
| 已接收 `Received` | Sepolia | [`0xaf8d…20b6`](https://sepolia.etherscan.io/tx/0xaf8d9b734905e4d846dfcf0f1fcf803d75b7de4410952de5934ff3392d6c20b6) | [`0x49b1…bc6a`](https://sepolia.etherscan.io/tx/0x49b1c84f90231612079328c631875b5b8755ffdb6fcdf73045e0fe6116a0bc6a) | [`0x71f6…2bb8`](https://sepolia.etherscan.io/tx/0x71f65769144b02622bbdc26e670d0dcab30058da09287ca98ba30e9f9ddb2bb8) |
| 结果（超时退款 / 交报告+打款） | Sepolia | [`0x8741…c820`](https://sepolia.etherscan.io/tx/0x87418848d934723b9d5a3ff21c32ccaf75c8ae931cbe8710eded97eeea04c820) | [`0xcba1…fba9`](https://sepolia.etherscan.io/tx/0xcba10db545217db40d76490b6e72228f9f01074258424b443c6628f93f4bfba9) | [`0x3eaf…e76`](https://sepolia.etherscan.io/tx/0x3eaf2e105270901c66b8666e19759bb62e3b91976a8ba062d0f5e5351f0dee76) |
| 收尾 tick（超时 / 划掉待办） | Lasna | [`0x4f51…a70f`](https://lasna.reactscan.net/tx/0x4f5145183ee8f79a8f98bf1328c71678cb49ca1c4cfa47edca6b76da96b4a70f) | [`0xf8d9…afba`](https://lasna.reactscan.net/tx/0xf8d9caff614cfb8e4d96d371032769ff017544f5dddd3f97067b30a2228bafba) | [`0xc36e…4ae0`](https://lasna.reactscan.net/tx/0xc36e2839e55c64f71b20e030d76d4292341e6dc229fb254a368272d4b4d4aae0) |
