# Convince Me

> **中文** · [English](README.md)

> **不信？那就再验一次。**

*They say it's safe. Convince me.*

| 想看什么 | 去哪 |
|---|---|
| **直接看 / 直接点** | [在线网站](https://convince-me-frontend.vercel.app/) · [演示视频](https://youtu.be/vt_OPFZOHyk) |
| **没有钱包也能玩** | [交互模拟](https://convince-me-frontend.vercel.app/?demo=mock&view=activities&speed=10) — 本地状态机，同一套规则，10 倍速，不用 MetaMask |
| 30 秒知道这项目在干嘛 | [一句话](#一句话) · [流程](#流程) |
| 凭什么信它 | [为什么可信](#为什么可信) · [架构](#架构) |
| **真的跑起来了吗** | [真链验证](#真链验证)（合约地址 + 3 个真实案例） |
| 我自己跑一遍 | [快速开始](#快速开始) |
| 答辩 / 深挖细节 | [规则与边界](docs/RULES.zh.md) · [故障与运维](docs/RUNBOOK.zh.md) · [全部交易哈希](docs/ONCHAIN.zh.md) |

---

## 一句话

任何人都能凑钱发起一次独立检测，不信就再发起一次，每一次结果都永久留痕。

## 从哪来

"出了问题我负责。"

2010 年大连漏油，这句话是当着镜头说的。可没人因为它就敢吃海鲜。

有人在通报说的污染范围之外，钓上一条鱼。煮完，一股柴油味。

**报告写着达标，锅里飘着柴油。**

差的从来不是数据，是"凭什么信你"。

这个项目给的不是又一张通报，是**再验一次的权利**——凑钱，随机抽一家不相干的实验室，重新取样、重新测，结果留在链上，删不掉。还不信？那就再抽一家，再验一次。

到最后，信不信不由谁宣布，由摆在那儿的每一次结果说了算。

> 事实依据：2010 年大连 7·16 漏油，官方通报海水达国家Ⅱ类标准、海鲜可放心食用；同期媒体采访到市民不敢吃海鲜，有人在官方公布的污染范围之外钓到带柴油味的鱼。案例来自公开报道，非虚构。

## 它解决什么

普通人在"机构说安全"面前，只能选择信或者不信，没有第三条路。这个项目给的是第三条路：**自己发起复检，且不信任可以无限次表达**——每次复检都公开留痕，结果并排摆着。信任不是谁宣布的，是一次次复检攒出来的。

## 人做什么、链做什么

**用大白话说**：有人出钱悬赏一次复检 → 系统随机挑一家实验室 → 样品送过去 → 实验室把检测报告写出来 → 钱自动打给实验室、报告永久公开。谁想反驳，就再出一次钱、再抽一家、把两份报告并排摆出来。

人只做几个决定：**发不发起、选哪一档、凑不凑钱、实验室要不要登记接单**。钱一到账，后面全部自动——随机抽签、催报告、超时退款、打赏金、结果上链、留痕。这就是赛道 2「设好就不用管」的核心。

承担「自动执行」的是 Reactive Network：它像一个**不用人按按钮的定时器兼跨链信使**——盯着链上发生的事件，到点了就自动把消息送回另一条链，触发抽签或超时结算。没有服务器、没有后台脚本、没有管理员需要盯着。

几个词先说清楚，后面就不解释了：

| 词 | 大白话 |
|---|---|
| Sepolia / Lasna | 两条测试链。钱和报告在 Sepolia，自动化的「定时器」在 Lasna；全是免费测试币，不涉及真钱 |
| 回调 | Lasna 送回 Sepolia 的一条消息，比如「这一单超时了，该退款」 |
| Cron | 定时器每 10 秒扫一次待办，看谁超时了 |
| lREACT | Lasna 上付自动执行燃料的测试币，用完会停机、充值即恢复 |
| 指纹 | 报告全文算出的一串校验码；改一个字，码就变 |

## 流程

1. 有人发起复检（写明标的）、**点档位**（单项 0.0001 / 常规 0.0002 / 全项 0.0003 ETH，测试币），金额由档位自动定，不能自填
2. 大家凑钱达标 → 自动抽签：从「发起那一刻的实验室名单快照」里随机抽一家。**抽签只定实验室，此时不计时**
3. 三段状态机，**各算各的 5 分钟倒计时**（demo 值），责任跟着阶段走：

| 段 | 谁该做什么 | 没做会怎样 |
|---|---|---|
| ① 待送达 | 发起人点「已送达」 | 赏金**扣 1% 抽成后**退回、谁都不罚（实验室还没开工） |
| ② 待接收 | 中签实验室点「已接收」 | **默认已接收**，像快递默示签收，躲不掉责任，自动进第③段 |
| ③ 待交报告 | 实验室交报告全文 | 赏金**扣 1% 抽成后**按出资比例退回，另罚没一份押金 0.0003 ETH 按比例分给出资人 |

4. 实验室交报告：**全文直接写进合约**，指纹由合约按全文自算。任何人在区块浏览器上都能读到全文并核对指纹，不依赖任何人的浏览器或本地存储
5. 按时交报告 → 赏金 **99% 自动打给实验室、1% 归部署人**；押金继续锁定以保持接单资格
6. 平台故障 / 结算迟到 / 超 30 分钟怪单 → **100% 全额退款，不抽成、不罚押金**（用户没做错事，平台不转嫁责任）
7. 另一人不信 → 再发起一次 → 又抽一家 → 同一标的历史全部留着，多份报告并排对比

> 完整 12 条规则、押金为什么这么定、金额从哪来，见 [docs/RULES.zh.md](docs/RULES.zh.md)。

## 为什么可信

| 疑问 | 机制怎么回答 |
|---|---|
| 会不会内定实验室？ | 名单改动**延迟 100 个区块生效**，且每个 case 发起时就冻结名单快照；抽签只在快照内、且声明能接该档的实验室里随机抽。项目方能踢坏人，但动不了某一次具体抽签 |
| 报告会不会被改？ | 报告全文上链、合约自算指纹；改一个字指纹就变，历史删不掉 |
| 自动化会不会乱来？ | 只认指定地址和事件、同一事件只处理一次、单笔 ≤ 0.0006 ETH / 累计 ≤ 0.01 ETH 双上限；账本还用自己记的时间戳复查超时 |
| 平台自己出故障，用户吃亏吗？ | 不吃亏：故障期间不计时、不罚押金，补不回来就 100% 全额无责退款 |

## 架构

三条腿，职责分开。源链和目标链都是 Sepolia（同一条链、不同合约），Reactive 在 Lasna：

| 腿 | 合约 | 所在链 | 职责 |
|---|---|---|---|
| 众筹 + 资金池 | `CaseFunding.sol` | Sepolia | 档位菜单、发起、凑钱、出资人账本、托管赏金和押金、打款 / 按比例退款 |
| 抽签 + 三段超时扫描 | `DrawReactive.sol` | Lasna | 订阅 `Funded` 抽签并登记待办、此时订 Cron；订阅送达 / 接收 / 交报告事件推进或划掉待办；每 tick 判超时；待办清空即退订 Cron；停摆补时、30 分钟强制作废 |
| 账本 | `CaseLedger.sol` | Sepolia | 实验室登记 / 质押 / 名单快照、三段时间戳、存报告全文 + 自算指纹、触发打款 / 退款、故障无责退款、保留全部历史 |

```
发起(选档) + 凑钱达标 ──Funded──> Reactive ①产随机种子回调抽签 + ②登记待办 phase①(5分钟) + ③此刻订 Cron
                                        │  （抽签只定实验室，不计时）
             发起人点「已送达」──Shipped──> Reactive 待办推进 phase②(5分钟)
                                        │
             实验室点「已接收」──Received──> Reactive 待办推进 phase③(5分钟)
                                        │
实验室交报告全文 ──> 账本存全文+自算指纹 ──> 打款 99% 给实验室、1% 给部署人 ──┐
        └─ReportSubmitted──> Reactive 划掉待办；待办清空 → 退订 Cron │
                                                              │
Cron tick ──> Reactive 按段判超时：                                    │
   ①没送达 → onTimeout → 赏金扣1%退回、不罚                              │
   ②没接收 → onDefaultReceived → 默认接收，推进 phase③                    │
   ③没报告 → onTimeout → 赏金扣1%按出资比例退 + 押金罚一份按比例分 ───────┤
   迟到/怪单/故障 → onForceVoid 或迟到判定 → 100% 全额退、不抽成、不罚 ────┤
                                                              │
任何人不信 ─> 再发起一次 ─> 同一标的下多一条记录，历史并排摆着 ─────────────┘
```

**链在这里的作用**：不是记事本，是让「再验一次」这个权利永远不能被剥夺，且让资金处理（打赏金、超时退款、押金罚没）无需任何裁判自动执行。单次报告可能有问题，但任何人都能再发起、历史删不掉，造假成本随次数越堆越高。

## 真链验证

**三个合约（2026-12-03 部署，当前有效）**

| 链 | 合约 | 地址 |
|---|---|---|
| Sepolia | `CaseFunding` | [`0x3bD4ed5c0dd2F6903902da2Fe172d29ed5368222`](https://sepolia.etherscan.io/address/0x3bD4ed5c0dd2F6903902da2Fe172d29ed5368222) |
| Lasna | `DrawReactive` | [`0xD5f4d914E1406449B95de981e5a810F4A11A3996`](https://lasna.reactscan.net/address/0xD5f4d914E1406449B95de981e5a810F4A11A3996) |
| Sepolia | `CaseLedger` | [`0x51f305a59e03C10D6a7b282FfF256f96714074E0`](https://sepolia.etherscan.io/address/0x51f305a59e03C10D6a7b282FfF256f96714074E0) |

链上读回核对：`Funding.ledger()` = `Draw.recipient()` = `Draw.reportContract()` = 新账本；两家实验室各押 0.003 ETH，名单延迟 100 块生效；`REACTIVE_FUND` 实充 10 lREACT。

**三个真实案例（同一版本合约上跑出来的）**

- **case #1**：三段走完后实验室故意不交报告 → 真演段③超时，赏金扣 1% 后按出资比例退回 + 罚没一份押金
- **case #2 / #3**：**同一标的 `Dalian seawater cheack 2` 的两次独立复检**，按时交报告、全文上链、赏金打给实验室。两份英文《Seawater Analysis Report》石油类实测分别 **0.37 / 0.42 mg/L**，前端「报告对比」页能并排逐项核验 —— 这就是「不信？那就再验一次」的链上实证
- case #2 / #3 抽签后各出现过一次 `PauseCompensated`，说明停摆补时机制在真链上真的跑过，且没改变资金分配

**8 笔部署交易 + 3 单每一步的交易哈希**（发起 / 凑满 / `react()` / 抽签 / 送达 / 接收 / 结算，共 24 笔）都在 [docs/ONCHAIN.zh.md](docs/ONCHAIN.zh.md)，可直接点开复核。

**本地测试**：`forge test` → **81 / 81 通过**（`test/ConvinceMe.t.sol` 64 + `test/Guardrails.t.sol` 17）。Cron 真实扣费本地测不出，只能在 Reactscan 上核对订阅确实生效、case 结束后确实退订。

## 快速开始

依赖 Foundry（forge 1.10.0 stable），项目自带 `lib/`，无需额外 install。

```bash
forge build
forge test -vv     # 81/81
```

部署五步（顺序不能乱，私钥只在你本地 `.env` 里）：

```bash
cp .env.example .env
set -a; source .env; set +a    # 每步回填地址后都要重新执行一次

forge script script/Deploy.s.sol:DeployFunding --rpc-url $SEPOLIA_RPC_URL --broadcast
forge script script/Deploy.s.sol:DeployDraw    --rpc-url $LASNA_RPC_URL   --broadcast
forge script script/Deploy.s.sol:DeployLedger  --rpc-url $SEPOLIA_RPC_URL --broadcast
forge script script/Deploy.s.sol:SetRecipient  --rpc-url $LASNA_RPC_URL   --broadcast
PRIVATE_KEY=$LAB1_PRIVATE_KEY forge script script/Deploy.s.sol:RegisterLab --rpc-url $SEPOLIA_RPC_URL --broadcast
PRIVATE_KEY=$LAB2_PRIVATE_KEY forge script script/Deploy.s.sol:RegisterLab --rpc-url $SEPOLIA_RPC_URL --broadcast
```

每步打印的地址按顺序回填 `.env` 的 `FUNDING_ADDR` / `DRAW_REACTIVE_ADDR` / `LEDGER_ADDR`，**重新 `set -a; source .env; set +a`** 再跑下一步。两个实验室各需 ≥ 0.003 ETH 押金，登记后等 100 个块才生效。前端另需把 `frontend/.env` 的三个 `VITE_*` 地址同步，然后：

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173/
```

不想装环境？直接用上表的[在线网站](https://convince-me-frontend.vercel.app/)或[免钱包模拟](https://convince-me-frontend.vercel.app/?demo=mock&view=activities&speed=10)。

> ⚠️ 部署踩过的坑（环境变量优先级、广播记录残留要用 `--start-fresh`、私钥行尾注释）与完整演示操作，见 [docs/RUNBOOK.zh.md](docs/RUNBOOK.zh.md)。

## 出问题怎么办

**余额用完会自动停，但不会自己恢复**：Cron 每 tick 扣 lREACT，欠费后网络静默停止投递、也不再扣费，此时 `cronSubscribed` 仍显示 `true`，要看 `lastTickAt` 才知道停了多久。**恢复办法**：直接给 `DrawReactive` 地址转 lREACT 还债，用 `cast call 0x8888…8888 "debt(address)(uint256)" $DRAW_REACTIVE_ADDR --rpc-url $LASNA_RPC_URL` 查到 0 才算真恢复；只想止血可调 `emergencyUnsubscribe()`（仅部署者）。

**目标链交易失败会怎样**：Lasna 发回调的那个 tick 已划掉待办并退订 Cron；Sepolia 侧回调若失败，**钱不动、状态不变**。两条补救通道：任何人 `retryCallback(caseId)` 重发最后一次回调（只重发通知，账本照旧做时间复查和幂等）；部署钱包 `forceSettle(caseId, fault)` 人工兜底，`fault=true` 走 100% 无责退款、不抽成不罚押金。另有 30 分钟 `MAX_WATCH` 强制作废兜底。

**故障期间不计时、不罚押金**：恢复后第一个 tick 测出停摆时长，把在跑 case 的截止时间整体后移；补不回来就 100% 全额无责退款。owner 借补时拿不到钱、也罚不了人。

> 完整故障模式、充值命令、演示脚本与 81 个测试覆盖清单，见 [docs/RUNBOOK.zh.md](docs/RUNBOOK.zh.md)。

### 三条保护与测试证明

| 保护 | 被拦下时 | 专项测试 |
| --- | --- | --- |
| **只在该触发的时候触发**：只认系统投递者、指定合约地址与事件 topic0，动钱只认指定账本 | 静默丢弃或 `OnlyLedger` revert | `test_G1_*`：1 正常 + 6 拦截 |
| **同一件事不做两次**：待办按 caseId 去重、抽签回调重放直接 return、`funded/paid/refunded` 一次性开关 | 不重复抽签、不重复结算 | `test_G2_*`：1 正常 + 5 拦截 |
| **金额设上限**：单笔 ≤ 0.0006 ETH、累计 ≤ 0.01 ETH，且不许超募 | `PayoutCapExceeded` / `SettlementCapExceeded` / `OverFund` | `test_G3_*`：1 正常 + 3 拦截 |

```bash
forge test --match-contract GuardrailsTest -vv   # 17 个专项用例
```

代码在 `src/DrawReactive.sol` / `src/CaseLedger.sol` / `src/CaseFunding.sol`；三条保护与测试证明见 [docs/RUNBOOK.zh.md](docs/RUNBOOK.zh.md#三条保护与测试证明)。

## 边界（主动说明）

- 机制原型，不改变官方结论的法律效力，不是监管替代品；链上记录是证据线索，法庭采不采是另一回事
- **采样、邮寄、送检都是链下环节**，不追踪实物保管链，也无法保证送检样本与现场一致；「已送达」是发起人的单方声明，链上不验样品真伪
- 实验室资质依赖第三方背书，本系统只做机制、不做认证
- 抽签是伪随机（txHash + 块号 + caseId），公开可查但非密码学安全，真做实需外部 VRF
- **报告全文永久公开、不可删除**（单份上限 20,000 字节）；真实项目需先脱敏再提交
- 所有金额与窗口都是测试网微额演示值，档位是部署时按公开报价定的快照、不随行情实时变动

> 完整 11 条边界、档位定价依据、Chainlink 价格机制说明，见 [docs/RULES.zh.md](docs/RULES.zh.md)。

## 演示视频

- **演示视频**：[在 YouTube 观看](https://youtu.be/vt_OPFZOHyk)
- **在线网站**：[在 Vercel 打开](https://convince-me-frontend.vercel.app/)（连 Sepolia / Lasna 测试网，无需安装）

> 链上可核验的案例：case #1 超时退款全流程、case #2 / #3 两份英文报告在对比页的逐项对照（哈希见 [docs/ONCHAIN.zh.md](docs/ONCHAIN.zh.md)）。

## AI 使用说明

本项目使用 AI 编程助手（WorkBuddy）协作完成，便于复现与审阅：

- **AI 生成**：三个合约主体逻辑、Foundry 配置、部署脚本、全部本地测试、README 结构与文案整理
- **人完成 / 把关**：项目方向与概念（"再验一次"内核、大连案例、赛道选择）、规则集逐条敲定、架构决策、所有命令的实际执行、私钥与部署、提交
- **如何验证**：`forge build` 通过 + `forge test` 81 个测试全绿；每个断言对应一条业务规则；合约沿用 Reactive 官方 `AbstractReactive` / `AbstractCallback` 与官方 Cron 回调模式；部署与链上操作由人核验哈希后执行
