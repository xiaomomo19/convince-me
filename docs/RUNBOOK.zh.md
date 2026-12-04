# 运维与复现手册

> **中文** · [English](RUNBOOK.md)

> 本文是 [README](../README.zh.md) 的深挖附录：出故障怎么救、五步怎么部署、81 个测试覆盖什么、演示脚本怎么走。链上地址与哈希见 [ONCHAIN.zh.md](ONCHAIN.zh.md)，规则与边界见 [RULES.zh.md](RULES.zh.md)。

---

## 出问题怎么办

**余额用完会自动停，但不会自己恢复。** Reactive 每个 Cron tick 都扣 lREACT；当系统合约记的债务 `debt(DrawReactive)` 大于合约余额，网络会**静默暂停投递**——不再触发 `react()`、也不再扣费，但合约里的 `cronSubscribed` 仍是 `true`，读起来像"还订着"，别被这个标志骗了。合约新增 `lastTickAt`，前端/运维一眼能看出"上次 tick 距今多久"，不必靠订阅标志猜。

**充值恢复**：直接给 `DrawReactive` 合约地址转 lREACT 还债，查到债务归零才算真恢复：

```bash
cast call 0x8888888888888888888888888888888888888888 "debt(address)(uint256)" $DRAW_REACTIVE_ADDR --rpc-url $LASNA_RPC_URL  # 必须为 0
cast balance $DRAW_REACTIVE_ADDR --ether --rpc-url $LASNA_RPC_URL
```

一单 5/5/5 = 15 分钟（原 5 分钟的 3 倍），Cron10 约 84 个 tick ≈ 1.1 lREACT，`REACTIVE_FUND` 建议 5–8 lREACT（2026-12-03 本次部署实充 **10 lREACT**）；异常兜底上限同步提到 30 分钟。只想先止住扣费可调 `emergencyUnsubscribe()`（只认部署者，不依赖 tick）；`setPaused(true)` 现在也会**退订**（暂停的 tick 照扣钱，退订才真止损）。

**故障期间不计时、不罚押金**：停摆期间链上时间照走，但用户没做错任何事。恢复后第一个 tick 用 `lastTickAt` 测出停了多久（`NORMAL_TICK_GAP=30s` 以上算停摆），发 `onPauseCompensated` 把在跑 case 的截止时间整体后移——**停多久补多久，不设上限**；只排除"本来就没 case、Cron 已自动退订"的空档。补时只平移时间、不改变钱怎么分，owner 也借它拿不到钱。若来不及补、补扫已经迟到（`LATE_THRESHOLD=60s`），则走 **100% 全额无责退款、不抽成、不罚押金**。

**目标链结算失败会怎样**：Lasna 发出回调的同一个 tick 里已划掉待办、退订 Cron；Sepolia 侧回调若因 gas 不足或 revert 失败，钱不动、状态不变。现在有两条补救通道：
- **纸条没发出去** → 任何人可调 `retryCallback(caseId)`，把最后一次回调重发一次。它只重发通知、不改钱怎么分，账本照常做时间复查、幂等挡重复结算。调用者付 Lasna gas + 合约余额扣 lREACT。
- **Sepolia 卡死** → 部署钱包调 `forceSettle(caseId, fault)` 直接结算。`fault=true` 只做无责退款（不抽成、不罚押金），`fault=false` 自带时间复查、确实到点才按正常口径结。owner 拿不到钱、也罚不了人。

**兜底停机**：单笔待办看护超过 30 分钟（`MAX_WATCH`）仍没结束，视为异常（日志漏投 / deadline 写错 / 回调失败），发专门的 `onForceVoid` 强制作废回调——账本收到直接 100% 无责退款，不再做正常时间复查（复查会因"实际没到点"静默丢弃，钱就卡死）。待办表用 swap-and-pop 真正收缩，多单并存时 tick gas 不会无限涨。

**金额保险**：账本不无条件相信"回调到达即超时"，拿三段时间戳复查；`onDrawn` 重放只算一次；单笔结算 ≤ 0.0006 ETH、累计 ≤ 0.01 ETH，异常状态下不会被反复提款。

### 三条保护与测试证明

「防误触发、防重复、设上限」这三条都落在合约里，并由 `test/Guardrails.t.sol` 逐条给出**正常执行 / 应该被拦下**两个方向的用例：

| 保护 | 实现位置 | 被拦下时 | 专项测试 |
| --- | --- | --- | --- |
| **只在该触发的时候触发** | `DrawReactive.react()` 只认系统投递者（`onlySystem`）、订阅的合约地址与 topic0；`_onFunded()` 复查档位 ≤ 3 与时间戳合理性；`CaseFunding.onlyLedger` 只认指定账本地址 | 静默丢弃（不 revert —— Reactive 里 revert 照样扣 lREACT），或 `OnlyLedger` / `NotOwner` 直接 revert | `test_G1_*`：1 个正常、6 个拦截 |
| **同一件事不做两次** | `watchDeadline[caseId] != 0` → `Skipped(dup)`；`onDrawn` 见已抽签直接 return；`funded` / `paid` / `refunded` 三个一次性开关 | 不新增回调、不重复抽签、不重复结算（`CaseClosed` / `AlreadyPaid` / `AlreadyRefunded`） | `test_G2_*`：1 个正常、5 个拦截 |
| **金额设上限** | `MAX_PAYOUT = 0.0006 ETH`（单笔）、`MAX_TOTAL_SETTLED = 0.01 ETH`（累计）、`_settleGuard()`；`fund()` 不许超募 | `PayoutCapExceeded` / `SettlementCapExceeded` / `OverFund` | `test_G3_*`：1 个正常、3 个拦截 |

```bash
forge test --match-contract GuardrailsTest -vv   # 17 个专项用例
forge test                                      # 全量 81 个用例（含原有 64 个）
```

原有 `test/ConvinceMe.t.sol` 也继续覆盖这些路径（`test_react_onlySystem`、`test_duplicateFundedSkipped`、`test_payout_respectsSingleCap`、`test_totalSettledCap_stopsFurtherSettlement` 等）。本轮只补测试与文档，**合约代码未改**，已部署地址与链上演示不受影响。

---

## 安装 / 部署 / 运行

依赖 Foundry（forge 1.10.0 stable）。项目自带 `lib/`，无需额外 install。

```bash
forge build     # 编译
forge test -vv  # 本地全链路测试（当前 81/81 通过：ConvinceMe.t.sol 64 + Guardrails.t.sol 17）
```

部署（五步，顺序不能乱；私钥只在你本地 `.env` 里，切勿提交）：

```bash
cp .env.example .env      # 填入私钥、RPC
set -a; source .env; set +a    # 每步回填地址后都要重新执行一次

# ① Sepolia：众筹 + 资金池
forge script script/Deploy.s.sol:DeployFunding --rpc-url $SEPOLIA_RPC_URL --broadcast
# ② Lasna：抽签 + 超时扫描（带 lREACT 预付款，供每个 Cron tick 计费）
forge script script/Deploy.s.sol:DeployDraw    --rpc-url $LASNA_RPC_URL   --broadcast
# ③ Sepolia：账本（脚本内自动 setLedger）
forge script script/Deploy.s.sol:DeployLedger  --rpc-url $SEPOLIA_RPC_URL --broadcast
# ④ Lasna：绑定回调地址 + 补订账本三事件（ReportSubmitted / Shipped / Received）
forge script script/Deploy.s.sol:SetRecipient  --rpc-url $LASNA_RPC_URL   --broadcast
# ⑤ 各实验室用自己的私钥自行登记质押（>= 0.003 ETH，延迟 100 区块生效）
PRIVATE_KEY=$LAB1_PRIVATE_KEY forge script script/Deploy.s.sol:RegisterLab --rpc-url $SEPOLIA_RPC_URL --broadcast
PRIVATE_KEY=$LAB2_PRIVATE_KEY forge script script/Deploy.s.sol:RegisterLab --rpc-url $SEPOLIA_RPC_URL --broadcast
```

每步 `console.log` 会打印地址，按顺序回填 `.env` 的 `FUNDING_ADDR` / `DRAW_REACTIVE_ADDR` / `LEDGER_ADDR`，**重新执行 `set -a; source .env; set +a`** 再跑下一步。① 打印的 4 个 topic0 只是核对用，脚本会用代码里的默认值，不必回填。

> ⚠️ 新增保护：`CaseFunding.setLedger` 现在只允许**部署者**调用（防止第 ①③ 步之间被抢跑绑到假账本）。所以第 ① 步部署 Funding 和第 ③ 步部署 Ledger 必须用**同一个私钥**，否则第 ③ 步会 revert。

> ⚠️ **回填防呆（2026-11-30 踩过）**：Foundry 读环境变量的优先级是 **命令前缀 > 终端 shell 变量 > `.env` 文件**。如果终端 `source .env` 过，只改文件里的地址**不会生效**，脚本仍读 shell 里的旧值——11-27 第 ④ 步就是这样把 `reportContract` 绑到旧账本，而该 setter 只能调一次、无法补救，三个合约全部重部署。
> 本版统一跑法：每步回填 `.env` 后**重新 `set -a; source .env; set +a`**，让 shell 里的变量同步更新；每步跑完 `cast call` 读回核对；④ 之后必须核 `reportContract()` 和 `recipient()` 都等于新账本才继续。若担心旧值残留，可先 `env -u FUNDING_ADDR` 清掉再 source，或用命令前缀临时写死。
> 第 ⑤ 步两家实验室各用自己的私钥：在 `.env` 配好 `LAB1_PRIVATE_KEY` / `LAB2_PRIVATE_KEY`，用命令前缀临时换值即可，保留原 `PRIVATE_KEY` 不动。别用 `grep | cut` 取值——行尾中文注释会被一起带进去，导致 `vm.envUint: failed parsing $PRIVATE_KEY`（本次部署踩过）。

> ⚠️ **广播记录残留（2026-12-03 踩过）**：若报 `the previous broadcast ... has unfinished operations`，先用 `cast code <地址>` 确认交易是否已上链。**已上链就用 `--start-fresh` 归档旧记录**，千万别用 `--resume` —— 后者会重新部署一个新的 Funding，导致 `.env` 地址与已部署的 DrawReactive 对不上，三个合约得全部重来。

演示操作（3 分钟视频，三段状态机；前两段手动点推进，第三段真演超时退款）—— [在 YouTube 观看](https://youtu.be/vt_OPFZOHyk)；在线网站在 [Vercel](https://convince-me-frontend.vercel.app/)：

1. 发起人调 `CaseFunding.createCase("Dalian seawater cheack 2", 2)`（全项 0.0003 ETH；链上标的名原文拼写为 `cheack`，与 subjectHash 对应）→ 两个账户 `fund` 凑够（发起人 0.0002 + 出资人 0.0001）→ Funded
2. Reactive 自动抽签 + 登记待办 phase① **并订上 Cron** → 账本记中签实验室
3. 发起人调 `ledger.markShipped(caseId)` → 进入②（5 分钟）
4. 中签实验室调 `ledger.confirmReceived(caseId)` → 进入③（5 分钟）
5. **真演超时**：中签实验室故意不交报告 → 5 分钟走完 → Cron tick → `onTimeout` 回调 → 赏金按出资比例原路退回 + 押金没收按比例分给出资人；待办清空 → **退订 Cron**
6. 前端配合：三个独立浏览器窗口（发起人 / 实验室1 / 实验室2），未中签那家只旁观；画面特写两条资金流

> 前两段（待送达 / 待接收）的超时后果用旁白讲清，不真等 5 分钟；只有第三段 5 分钟真演。完整脚本见 `notes/ConvinceMe-前端界面设计与演示脚本.md`（该脚本在仓库外，未随本版同步）。
>
> **本轮链上实际整理了 3 单**：case #1 标的 `Dalian seawater cheack 1`，演段③超时退款（见 [ONCHAIN.zh.md](ONCHAIN.zh.md) 三单哈希表的第 1 列）；case #2 / #3 用**同一标的** `Dalian seawater cheack 2` 各发起一次，subjectHash 完全相同，两次独立复检的报告全文都已上链，前端据此归入同一标的历史、在「报告对比」页并排逐项核验——这正是「不信？那就再验一次」的链上实证。三单每步哈希见 [ONCHAIN.zh.md](ONCHAIN.zh.md)。

---

## 如何验证

1. **本地逻辑**：`forge test -vv`，**81 个测试全绿**（`ConvinceMe.t.sol` 64 + `Guardrails.t.sol` 三条保护专项 17），覆盖：档位金额、出资人比例账本、`creator` 权限、抽签后不计时、三段推进、默认接收、**段①扣 1% 抽成退回、不罚押金 / 段③扣 1% 抽成退回 + 罚押金**、回调鉴权、名单快照/延迟生效/声明档位筛选、交报告打款、重复提交拦截、**Cron 部署不订 / Funded 订 / case 结束退订（含六参数一致）**、暂停开关、再验留痕；另加三道保险测试：`setLedger` 只认部署者、提前回调被拒、抽签回调重放只算一次、不允许超募、单笔/累计金额上限、**Funded 双值 data 解码正确**、30 分钟硬上限止损、owner 一键退订、清单为空自愈；本版另加 8 条：5/5/5 窗口与 30 分钟硬上限常量、登记下限 0.003 / 资格线 0.0003 / 罚款 0.0003 三者解耦、低于下限拒绝登记/超额登记、任何人代充押金不用重登记、零金额与陌生地址充值被拒、取回的三道拦截与成功路径、充值后超时只罚一份且仍保资格、只交下限的实验室超时一次后仍有资格。另加三条保护专项测试（`Guardrails.t.sol` 17 条），按「正常执行 / 应该被拦下」两个方向验证防误触发、防重复、金额上限（详见上文「三条保护与测试证明」）。Cron 真实扣费本地测不出。
2. **链上逐笔可查**：2026-12-03 本轮三单演示（1 单超时退款 + 2 单按时交报告打款）的发起 / 凑满 / Reactive `react()` / 抽签（`onDrawn` 回调写入账本）/ 送达 / 接收 / 超时结算或交报告+打款，每笔哈希见 [ONCHAIN.zh.md](ONCHAIN.zh.md)，点开即可在对应浏览器复核。
3. **回调真实性**：直接调 `CaseLedger.onDrawn` / `onTimeout` 会被拒绝（鉴权 modifier），证明记录只能由 Reactive 经 Callback Proxy 写入。
4. **防操纵验证**：`test_labRegisteredAfterCaseStart_notInSnapshot`（后登记的实验室进不了已发起 case）、`test_removedLabStillInExistingCaseSnapshot`（移除延迟生效，已发起 case 不受影响）、`test_labDeclaringOnlySingle_neverDrawnForFull`（只声明单项的不会被抽去全项档）。
