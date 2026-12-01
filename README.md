# Convince Me

> **不信？那就再验一次。**

*They say it's safe. Convince me.*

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

人只做几个决定：**发不发起、选哪一档、凑不凑钱、实验室要不要登记接单**。钱一到账，后面全部自动——随机抽签、催报告、超时退款、打赏金、结果上链、留痕。这是赛道 2 "设好就不用管"的核心。

## 流程（演示要演的就是这几步）

1. 有人发起复检（指定标的）、**点档位**（单项 / 常规 / 全项），金额由档位自动定，不能自填
2. 大家凑钱，钱达标 → 自动进入抽签；从"发起时快照内 + 声明能接该档"的实验室里**随机抽一家**（抽签过程链上可查）。**抽签只定实验室，此时不开始计时**
3. **三段状态机，各算各的倒计时**（demo 固定 2 / 2 / 1 分钟）：
   - **① 待送达（2 分钟）**：发起人点「已送达」；超时 → **全额退款，谁都不罚**（实验室还没开工）
   - **② 待接收（2 分钟）**：中签实验室点「已接收」；超时 → **默认已接收**（像快递默示签收，躲不掉责任），自动进入第③段
   - **③ 待交报告（1 分钟）**：实验室交报告指纹；超时 → **赏金按出资比例退回 + 押金没收后按比例分给出资人**
4. 实验室交报告：**全文公开可看，链上只存全文的数字指纹**（任何一字改动，指纹就变；人人可比对，证明报告从提交起没被改过）；同时通知 Reactive 把该 case 从超时待办划掉
5. 按时交报告 → 赏金自动打给实验室，押金继续锁定以保持接单资格
6. 另一人不信 → 再发起一次 → 又抽一家 → 历史全部留着，多份结果并排

## 规则集（完整，含防操纵设计）

| # | 规则 | 理由 |
|---|---|---|
| 1 | **档位菜单**：单项 0.0001 / 常规 0.0002 / 全项 0.0003 ETH，发起时点选、金额自动带出 | 金额不该由发起人随手填，否则"凭什么定这个数"答不出；档位是**测试网微额演示值**，真实项目按公开检测报价配置（见"档位定价依据"） |
| 2 | **实验室自行登记 + 质押 0.0003 ETH + 声明能接哪几档** | 押金在入口交、不在中签后交；抽中不能拒绝（拒绝=违约=没收）；声明范围让它能拒绝不擅长的档，但在声明范围内抽签仍随机 |
| 3 | **名单改动延迟 100 区块生效 + 每个 case 发起时冻结名单快照** | 名单是控制点：能临时改名单=随机是假的。延迟生效挡"临时塞自己人"；快照挡"事后翻名单"。项目方能增删（踢坏人）但动不了某次具体抽签 |
| 4 | **抽签只在快照内、且声明能接该档的实验室中随机抽；抽完不计时** | 同上，保证抽签池在发起那一刻就锁死；计时从发起人点「已送达」才开始 |
| 5 | **三段状态机，各算各的倒计时**（demo 固定 2 / 2 / 1 分钟） | 倒计时从凑钱那一刻算不公平——样品还没送到就罚实验室。逐段推进，责任跟着阶段走 |
| 6 | **① 待送达超时 → 全额退款、谁都不罚** | 实验室还没开工，罚它没道理 |
| 7 | **② 待接收超时 → 默认已接收，进入第③段** | 实验室"不点接收"本想逃避计时，默认接收把它堵死；发起人的样品不白送 |
| 8 | **③ 待交报告超时 → 赏金按出资比例退回 + 押金没收后按比例分** | 出资人出多少拿多少（不是平均分）；押金让"被收卖出假报告"无利可图，真实项目押金应 ≥ 最高档赏金 |
| 9 | **某档无人声明能接 → 自动全额退款**（不罚任何人） | 抽不出人不能让钱锁死 |
| 10 | **Cron 按需订阅：部署不订、Funded 订、case 结束退订** | 没活动就零消耗，杜绝部署即空转烧光 lREACT（旧版踩过这个坑）；链不会自己执行超时退款，仍需 Cron 扫描。**每单另有 8 分钟硬上限**，异常时强制结算并退订，不再无限烧钱 |
| 11 | **不服就再发起一次，同一标的历史全部留痕** | 项目内核：信任靠一次次复检攒出来，不靠任何单次结论 |
| 12 | **三道保险：只认该触发的回调 / 同一事件只处理一次 / 金额设上限** | 账本用自己记的时间戳复查超时、回调重放不重复计数；不允许超募，单笔结算 ≤ 0.0006 ETH、累计 ≤ 0.01 ETH（见"出问题怎么办"） |

押金为什么要有足够威慑：赏金越高，押金过低就越容易被收买——有人私下给钱让实验室出假报告，若违约只亏一点点押金，就"值得干坏事"。真实项目应让押金 ≥ 最高档赏金，使违约净亏。押金是可退保证金，守约不损失。当前合约里押金 0.0003 ETH 是**测试网微额值**，只为演示罚没流程，不代表真实威慑强度。

## 实验室图什么（DeSci 赏金模式，已有成熟先例）

1. **钱**：众筹的钱进赏金池，谁被抽中、谁交报告，钱自动打给谁
2. **声誉**：公开留下"我做过一次公正检测"的记录，成为招牌
3. **挡箭牌**：随机抽签让它能说"我不是自己站队，是系统抽到我"，比自愿接单安全

## 档位定价依据

**当前合约里是测试网微额演示值**（单项 0.0001 / 常规 0.0002 / 全项及演示档 0.0003 ETH）：测试币难领、不该把演示成本堆高，金额在这里只是驱动机制的数字。这些数字是**部署时写进合约的快照**（`src/CaseFunding.sol` 的 `_tierTargets` 与 `STAKE`），不是运行时从公网拉来的实时价——原因见本节末尾“价格机制：什么能自动化，什么不能”。真实项目应按下表把金额调回真实档位。

真实档位的依据：第三方检测机构公开报价，按 2026-11-25 汇率（1 ETH ≈ 11100 元）换算取整：

| 档位 | 真实项目建议金额 | 当前 demo 金额 | 对应检测 | 公开报价来源 |
|---|---|---|---|---|
| 单项快检 | 0.05 ETH（≈550 元） | 0.0001 ETH | 单项指标（COD / 氨氮等） | 聚检通单项 400–1000 元；韶关检测单项 50–180 元/样 |
| 常规多项 | 0.1 ETH（≈1100 元） | 0.0002 ETH | 地表水常规 10 项 + CMA | 科检检测 500–800 元；九江市政府招标 25 项 2150 元/份 |
| 全项检测 | 0.3 ETH（≈3300 元） | 0.0003 ETH | 全项 + CMA 报告 | 科检检测全指标 2000–4000 元；聚检通海水全套约 3800 元/组；CMA 报告加 20–40% |
| 实验室押金 | ≥ 0.3 ETH（1:1） | 0.0003 ETH | 覆盖最高档赏金形成威慑 | — |

诚实说明：这些是机构公开报价页、不是官方定价，不同城市差异大；demo 用缩水值只为方便复现，不吹成真实成本。真实项目应由懂检测的人定菜单。

### 价格机制：为什么 demo 用固定值，真实项目怎么接 feed

**先拆清“价格”是两层，它俩频率完全不同：**

| 哪一层 | 谁定 | 多久变 | 能不能自动化 |
|---|---|---|---|
| 检测报价（人民币） | 检测机构报价表 | 几个月才动一次 | 没有公共数据源，只能人定、偶尔改一次 |
| ETH 汇率 | 市场 | 天天波动 | Chainlink 价格 feed 现成，节点自动更新 |

上表用 2026-11-25 的汇率换算，是**那一刻的快照**。ETH 价格天天在动，今天的 0.05 ETH 下周就不等于 550 元了。所以数字是“部署时按公开报价定的快照”，不是运行时实时刷新。

**为什么链上不直接“从公网拉价格”：**

1. 链上合约没有联网能力，自己拉不到网页数据。
2. 前端拉取再写进链上也没用——前端给的数字，链上无法验证真假，任何人都能绕过前端填个假数。要让数字可信，必须由预言机节点签名后写到链上，合约只是去读。
3. 那样还需要一个“管理员”每天手工更新——没人有动机天天干这事，而且跟赛道 2“设好就不用管”矛盾。预言机节点则是靠喂价赚 LINK、作恶被罚，是生意不是人情，不需要你雇人。

**Chainlink 价格 feed 的正确心智模型：** 节点（链下，有经济激励）从交易所取数、多家聚合并签名 → 写进链上的聚合合约 → 你的合约用 `latestRoundData()` **免费读最新一轮价格**。这一步是 `view` 调用，**不用 LINK、不用订阅、不用授权**。Sepolia 的 ETH/USD feed 地址是 `0x694AA1769357215DE4FAC081bf1f309aDC325306`。

**关键澄清：测试币没有真实价格。** Sepolia feed 喂的是**真 ETH**的美元价（节点从真实交易所抓的），而你众筹用的是水龙头免费领的**测试 ETH**，它值 0 元、没有任何市场。所以“1 ETH ≈ 3000 美元”跟你的赏金没有计算关系——拿真 ETH 的行情给测试币定价，等号是断的。这是 demo 阶段**不把 feed 接进金额计算**的根本原因。

**本 demo 的处理：** 档位金额固定为快照演示值，不接 feed。若要在前端展示行情，可用只读方式显示“Chainlink 实时 ETH/USD ≈ $xxxx”当作装饰，但**必须说明它不参与金额计算**——不能当成“我们自动定价”来讲，否则评委追问一句就露馅。

**真实产品化才接 feed：** 档位锚定法币金额（检测报价，人定、偶尔改），合约读 ETH/USD feed 把法币换算成应凑的 ETH；每个 case 在创建那一刻锁定换算结果（和实验室名单快照同一套路），避免金额在众筹途中跳动；押金按最高档法币金额换算。这样 ETH 波动自动跟上、不用人维护，且金额全程可验证。

> 顺带区分两组容易混的词：**LINK 是 Chainlink 的代币**（给 VRF 随机数、Functions 等服务付工钱用），跟 Reactive 网络的 **1597 主网**毫无关系，只是中文都带“主网”二字；**测试网 LINK** 是免费水龙头领的练习币，不值钱。本项目不用 VRF、不用 Functions、读 feed 又免费——所以**从头到尾不需要 LINK**。

## 边界（主动说明）

- 机制原型，不改变官方结论的法律效力，不是监管替代品
- **采样、邮寄、送检都是链下环节**：本系统不追踪实物保管链（封条 / GPS / 交接签名），也无法保证送检样本与现场一致。信任不来自任何单次检测，而来自"任何人都能再发起一次、历史删不掉"
- 实验室资质依赖第三方背书，本系统只做机制、不做认证（皮包公司也能押钱登记）
- 链上记录是证据线索，法庭采不采是另一回事
- 伪随机（事件 txHash + 块号 + caseId 混合）公开可查但非密码学安全，验证者可小幅影响；真做实需外部 VRF
- 档位由发起人自选，系统按所选档执行，不对"选错档"负责（报告会写明档位）
- 档位金额是部署时按公开报价定的**快照**，不随 ETH 行情实时变动；demo 用测试币没有真实价格，故不把价格 feed 接进金额计算（详见“档位定价依据 / 价格机制”）
- 「已送达」是发起人的**单方声明**，链上不验样品真伪；默认接收像快递"默示签收"，记录的是"双方声明交接完成"，不证明包裹没被调包。不加"我没收到"反驳按钮——链上无法裁决争议
- 超时退款靠 Cron 每 tick 扫描，**不是精确到秒**：截止时间后的下一次 tick 才处理（Cron10 ≈ 10 秒误差）
- Cron 真实扣费/退订**本地 mock 测不出**，只能部署后在 Reactscan 核对订阅确实生效、case 结束后确实退订；`forge test` 只验证订/退状态标志

---

## 出问题怎么办

**余额用完会自动停，但不会自己恢复。** Reactive 每个 Cron tick 都扣 lREACT；当系统合约记的债务 `debt(DrawReactive)` 大于合约余额，网络会**静默暂停投递**——不再触发 `react()`、也不再扣费，但合约里的 `cronSubscribed` 仍是 `true`，读起来像"还订着"，别被这个标志骗了。旧版充 0.5 lREACT 只撑了 37 个 tick 就欠费停摆，就是这个坑。

**充值恢复**：直接给 `DrawReactive` 合约地址转 lREACT 还债，查到债务归零才算真恢复：

```bash
cast call 0x8888888888888888888888888888888888888888 "debt(address)(uint256)" $DRAW_REACTIVE_ADDR --rpc-url $LASNA_RPC_URL  # 必须为 0
cast balance $DRAW_REACTIVE_ADDR --ether --rpc-url $LASNA_RPC_URL
```

一单 2/2/1 = 5 分钟，Cron10 约 28 个 tick ≈ 0.38 lREACT，`REACTIVE_FUND` 建议 2–3 lREACT（约 5–8 单余量）。**历史日志不重放**：欠费期间漏掉的事件不会补跑，卡住的 case 只能重开一单。只想先止住扣费可调 `emergencyUnsubscribe()`（只认部署者，不依赖 tick）；`setPaused(true)` **不退订**，暂停的 tick 照样扣钱，不能当止损用。

**目标链交易失败会怎样**：Lasna 发出回调的同一个 tick 里已经划掉待办、退订 Cron；Sepolia 侧回调若因 gas 不足或 revert 失败，**钱不动、状态不变，也不会自动重试**，需要人核对后介入。所以账本不再无条件相信"回调到达即超时"，会拿自己记的三段时间戳复查是否真到点；`onDrawn` 重放也只算一次；单笔结算 ≤ 0.0006 ETH、累计 ≤ 0.01 ETH，异常状态下不会被反复提款。

**兜底停机**：单笔待办看护超过 8 分钟（`MAX_WATCH`）仍没结束，视为异常，同一个 tick 里发一次 `onTimeout` 退赏金、划掉待办、退订 Cron，宁可停掉也不无限烧钱。

---

## 架构

三条腿，职责分开。源链和目标链都是 Sepolia（同一条链、不同合约），Reactive 在 Lasna：

| 腿 | 合约 | 所在链 | 职责 |
|---|---|---|---|
| 众筹 + 资金池 | `CaseFunding.sol` | Sepolia | 档位菜单、发起（记 `creator`）、凑钱、出资人账本、托管赏金和押金、打款/按比例退款 |
| 抽签 + 三段超时扫描 | `DrawReactive.sol` | Lasna | 订阅 `Funded` 产随机种子并登记待办 phase①，此时**订 Cron**；订阅账本 `Shipped`/`Received`/`ReportSubmitted` 推进或划掉待办；Cron tick 按当前段判超时；待办清空即**退订 Cron** |
| 账本 | `CaseLedger.sol` | Sepolia | 实验室登记/质押/名单快照、三段时间戳（`shippedAt`/`receivedAt`）、`markShipped`/`confirmReceived`/默认接收、存报告指纹、触发打款/退款、保留全部历史 |

数据流：

```
发起(选档) + 凑钱达标 ──Funded──> Reactive ①产随机种子回调抽签 + ②登记待办 phase①(2分钟) + ③此刻订 Cron
                                        │  （抽签只定实验室，不计时）
             发起人点「已送达」──Shipped──> Reactive 待办推进 phase②(2分钟)
                                        │
             实验室点「已接收」──Received──> Reactive 待办推进 phase③(1分钟)
                                        │
实验室交报告指纹 ──> 账本存指纹 ──> 打款给实验室 ──┐
        └─ReportSubmitted──> Reactive 划掉待办；待办清空 → 退订 Cron │
                                                              │
Cron tick ──> Reactive 按段判超时：                                    │
   ①没送达 → onTimeout → 全额退、不罚                                    │
   ②没接收 → onDefaultReceived → 默认接收，推进 phase③                    │
   ③没报告 → onTimeout → 赏金按出资比例退 + 押金没收按比例分 ────────────┤
                                                              │
任何人不信 ─> 再发起一次 ─> 同一标的下多一条记录，历史并排摆着 ─────┘
```

**链在这里的作用**：不是记事本，是让"再验一次"这个权利永远不能被剥夺，且让众筹资金的处理（打赏金、超时退款、押金罚没）无需任何裁判自动执行。单次报告可能有问题，但任何人都能再发起、历史删不掉，造假成本随次数越堆越高。

## 安装 / 部署 / 运行

依赖 Foundry（forge 1.10.0 stable）。项目自带 `lib/`，无需额外 install。

```bash
forge build     # 编译
forge test -vv  # 本地全链路测试（当前 43/43 通过）
```

部署（五步，顺序不能乱；私钥只在你本地 `.env` 里，切勿提交）：

```bash
cp .env.example .env      # 填入私钥、RPC
source .env

# ① Sepolia：众筹 + 资金池
forge script script/Deploy.s.sol:DeployFunding --rpc-url $SEPOLIA_RPC_URL --broadcast
# ② Lasna：抽签 + 超时扫描（带 lREACT 预付款，供每个 Cron tick 计费）
forge script script/Deploy.s.sol:DeployDraw    --rpc-url $LASNA_RPC_URL   --broadcast
# ③ Sepolia：账本（脚本内自动 setLedger）
forge script script/Deploy.s.sol:DeployLedger  --rpc-url $SEPOLIA_RPC_URL --broadcast
# ④ Lasna：绑定回调地址 + 补订账本三事件（ReportSubmitted / Shipped / Received）
forge script script/Deploy.s.sol:SetRecipient  --rpc-url $LASNA_RPC_URL   --broadcast
# ⑤ 各实验室用自己的私钥自行登记质押（延迟 100 区块生效）
forge script script/Deploy.s.sol:RegisterLab   --rpc-url $SEPOLIA_RPC_URL --broadcast
```

每步 `console.log` 会打印地址，按顺序回填 `.env` 的 `FUNDING_ADDR` / `DRAW_REACTIVE_ADDR` / `LEDGER_ADDR` 再跑下一步。

> ⚠️ 新增保护：`CaseFunding.setLedger` 现在只允许**部署者**调用（防止第 ①③ 步之间被抢跑绑到假账本）。所以第 ① 步部署 Funding 和第 ③ 步部署 Ledger 必须用**同一个私钥**，否则第 ③ 步会 revert。

> ⚠️ **回填防呆（2026-11-30 踩过）**：Foundry 读环境变量的优先级是 **命令前缀 > 终端 shell 变量 > `.env` 文件**。如果终端 `source .env` 过，只改文件里的地址**不会生效**，脚本仍读 shell 里的旧值——11-27 第 ④ 步就是这样把 `reportContract` 绑到旧账本，而该 setter 只能调一次、无法补救，三个合约全部重部署。
> 稳妥跑法：RPC 直接写完整网址，新地址用**命令前缀**写死（`FUNDING_ADDR=0x… DRAW_REACTIVE_ADDR=0x… forge script …`），每步跑完 `cast call` 读回核对；④ 之后必须核 `reportContract()` 和 `recipient()` 都等于新账本才继续。
> 第 ⑤ 步两家实验室各用自己的私钥：可临时在 `.env` 加 `LAB1_PRIVATE_KEY` / `LAB2_PRIVATE_KEY`，用 `PRIVATE_KEY=$(grep '^LAB1_PRIVATE_KEY=' .env | cut -d= -f2 | tr -d '\r')` 前缀喂值，保留原 `PRIVATE_KEY` 不动、跑完删掉那两行。

演示操作（3 分钟视频，三段状态机；前两段手动点推进，第三段真演超时退款）：

1. 发起人调 `CaseFunding.createCase("大连海水复检", 2)`（全项 0.0003 ETH）→ 两个账户 `fund` 凑够（真链演示实际为发起人 0.0002 + 筹款人 0.0001）→ Funded
2. Reactive 自动抽签 + 登记待办 phase① **并订上 Cron** → 账本记中签实验室
3. 发起人调 `ledger.markShipped(caseId)` → 进入②（2 分钟）
4. 中签实验室调 `ledger.confirmReceived(caseId)` → 进入③（1 分钟）
5. **真演超时**：中签实验室故意不交报告 → 1 分钟走完 → Cron tick → `onTimeout` 回调 → 赏金按出资比例原路退回 + 押金没收按比例分给出资人；待办清空 → **退订 Cron**
6. 前端配合：三个独立浏览器窗口（发起人 / 实验室1 / 实验室2），未中签那家只旁观；画面特写两条资金流

> 前两段（待送达 / 待接收）的超时后果用旁白讲清，不真等 2 分钟；只有第三段 1 分钟真演。完整脚本见 `notes/ConvinceMe-前端界面设计与演示脚本.md`。

## 如何验证

1. **本地逻辑**：`forge test -vv`，**43 个测试全绿**，覆盖：档位金额、出资人比例账本、`creator` 权限、抽签后不计时、三段推进、默认接收、**段①全额退不罚 / 段③退款+罚押金**、回调鉴权、名单快照/延迟生效/声明档位筛选、交报告打款、重复提交拦截、**Cron 部署不订 / Funded 订 / case 结束退订（含六参数一致）**、暂停开关、再验留痕；另加三道保险测试：`setLedger` 只认部署者、提前回调被拒、抽签回调重放只算一次、不允许超募、单笔/累计金额上限、**Funded 双值 data 解码正确**、8 分钟硬上限止损、owner 一键退订、清单为空自愈。Cron 真实扣费本地测不出。
2. **链上逐笔可查**：两轮演示的发起 / 凑满 / Reactive `react()` / 抽签（`onDrawn` 回调写入账本）/ 送达 / 接收 / 交报告+打款，每笔哈希见下方「交易哈希」表，点开即可在对应浏览器复核。
3. **回调真实性**：直接调 `CaseLedger.onDrawn` / `onTimeout` 会被拒绝（鉴权 modifier），证明记录只能由 Reactive 经 Callback Proxy 写入。
4. **防操纵验证**：`test_labRegisteredAfterCaseStart_notInSnapshot`（后登记的实验室进不了已发起 case）、`test_removedLabStillInExistingCaseSnapshot`（移除延迟生效，已发起 case 不受影响）、`test_labDeclaringOnlySingle_neverDrawnForFull`（只声明单项的不会被抽去全项档）。

## 合约地址

| 链 | 合约 | 地址 | 浏览器 |
|---|---|---|---|
| 源链 Sepolia | `CaseFunding` | `0x37772f08380a594aB378D41d7F661802B06500C3` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0x37772f08380a594aB378D41d7F661802B06500C3) |
| Reactive Lasna | `DrawReactive` | `0xC67896d8d132b8086D6faE42a7803De15048AA6A` | [Reactscan](https://lasna.reactscan.net/address/0xC67896d8d132b8086D6faE42a7803De15048AA6A) |
| 目标链 Sepolia | `CaseLedger` | `0xa4b6d65bd3674FBF51D4911c1017D97e93f4ef80` | [Sepolia Etherscan](https://sepolia.etherscan.io/address/0xa4b6d65bd3674FBF51D4911c1017D97e93f4ef80) |

> ✅ **2026-12-01 重新部署完成**（三段状态机 + 4 位小数金额版，规则与金额不变）。以上三地址是当前生效版本，按下方「安装 / 部署 / 运行」五步流程部署，部署后逐项链上读回核对绑定关系（`Funding.ledger`、`Ledger._CALLBACK_SENDER`、`Draw.recipient` / `reportContract`）。四档 `0.0001/0.0002/0.0003/0.0003 ETH`、押金 `0.0003 ETH`。两家实验室已登记并质押，**名单延迟 100 块生效**，生效后才能发起 case。


### 部署交易哈希（2026-12-01）

> 五步部署的真实交易哈希，均由链上浏览器回读确认（CREATE 用 Contract Creator，CALL 按方法签名核对 input）。

| 步骤 | 链 | 交易 | 哈希 | 浏览器 |
|---|---|---|---|---|
| ① 部署 Funding | Sepolia | CREATE | `0xf7e17dc055ac1f49c812a4c6325bc1fe8289a4958f0c9ce479ef285cbf236433` | [Etherscan](https://sepolia.etherscan.io/tx/0xf7e17dc055ac1f49c812a4c6325bc1fe8289a4958f0c9ce479ef285cbf236433) |
| ② 部署 DrawReactive | Lasna | CREATE | `0x50a2d0c02d821b088b24c93731f7fa2b78426ad8f115565efa4c06239a5cdf82` | [Reactscan](https://lasna.reactscan.net/tx/0x50a2d0c02d821b088b24c93731f7fa2b78426ad8f115565efa4c06239a5cdf82) |
| ③ 部署 Ledger | Sepolia | CREATE | `0xb095e4ca639b27ce591ddc7f3fbb95c3c04eaa8d71a688c51f6138a09cbff4b3` | [Etherscan](https://sepolia.etherscan.io/tx/0xb095e4ca639b27ce591ddc7f3fbb95c3c04eaa8d71a688c51f6138a09cbff4b3) |
| ③ `setLedger` | Sepolia | CALL | `0xca0e5df2240d83d6bac942f46c4c47c8281cfac0ae5a3f7af81ef74730d85e46` | [Etherscan](https://sepolia.etherscan.io/tx/0xca0e5df2240d83d6bac942f46c4c47c8281cfac0ae5a3f7af81ef74730d85e46) |
| ④ `setRecipient` | Lasna | CALL | `0x4eb23583c3eb2a2d66a06234d25e6cb6e08141b48bc3c79b36bbc44c2dc8b9d1` | [Reactscan](https://lasna.reactscan.net/tx/0x4eb23583c3eb2a2d66a06234d25e6cb6e08141b48bc3c79b36bbc44c2dc8b9d1) |
| ④ `setReportContract` | Lasna | CALL | `0x16e8879b6a6fdec7c358538581525f29a09cc2c1f21137bd37864c1fff77c528` | [Reactscan](https://lasna.reactscan.net/tx/0x16e8879b6a6fdec7c358538581525f29a09cc2c1f21137bd37864c1fff77c528) |
| ⑤ 实验室1 登记 | Sepolia | registerLab | `0xca7ac95a21ed02995dbcd582f96de7086d623533e5fb7db382d2885951a3790c` | [Etherscan](https://sepolia.etherscan.io/tx/0xca7ac95a21ed02995dbcd582f96de7086d623533e5fb7db382d2885951a3790c) |
| ⑤ 实验室2 登记 | Sepolia | registerLab | `0xed769368bcc39145639a4c36e5bc4067345f61e1f046c3fe280d5c2f5e0d2700` | [Etherscan](https://sepolia.etherscan.io/tx/0xed769368bcc39145639a4c36e5bc4067345f61e1f046c3fe280d5c2f5e0d2700) |

## 交易哈希（两轮真链演示）

> 2026-12-01 两轮「大连海水复检」真实成功案例：均为全项档 0.0003 ETH，按时交报告、赏金打给中签实验室。下面每笔哈希都可点开查看；同一笔交易同时触发 `ReportSubmitted` 和 `Paid`，所以两行哈希相同。

| 步骤 | 链 | case #1（实验室2 中签） | case #2 |
|---|---|---|---|
| 发起 `CaseCreated` | Sepolia | [`0x0856b6d5…e1b0a3`](https://sepolia.etherscan.io/tx/0x0856b6d563c7556f361cb57f913a055cb907bb6a3cc72e5758232c134ee1b0a3) | [`0xb85295d6…869c811`](https://sepolia.etherscan.io/tx/0xb85295d66dd589cade380831947b827d6099e677d4d8585bd7872eb08869c811) |
| 凑满 `Funded` | Sepolia | [`0x4d7a8ecb…80e7`](https://sepolia.etherscan.io/tx/0x4d7a8ecb3068b9a79fd52803ca90b55850682887859d83ea8d12c65ec97b80e7) | [`0x4e712a74…4104c8`](https://sepolia.etherscan.io/tx/0x4e712a745fcc826824f9c11819e1d9e3afd9d847df0319ec38fe4e08044104c8) |
| Reactive `react()` | Lasna | [`0xb57f4366…56a549`](https://lasna.reactscan.net/tx/0xb57f43661187702ac166e2a7628546fbbf6dc89c37e7e6afa098c2580a56a549) | [`0x8f01872d…273ad9`](https://lasna.reactscan.net/tx/0x8f01872d333c2cfaa714625968e6f5aeed04d1a77d138a92fbad6992be273ad9) |
| 抽签 `Drawn` | Sepolia | [`0x38129857…fe4349c`](https://sepolia.etherscan.io/tx/0x3812985710ddc291c8158f7aa1c7e6c6ac7f2ce73903ef8a0a571a635fe4349c) | [`0x13ad9cf1…d70c56d`](https://sepolia.etherscan.io/tx/0x13ad9cf1170c2b18043411586a62cc086e2de1ccdf81bb6d5e4b94857d70c56d) |
| 已送达 `Shipped` | Sepolia | [`0x985ac6d9…2a9964`](https://sepolia.etherscan.io/tx/0x985ac6d9ba090767f675b5d29953475429481006f2835190b5172810512a9964) | [`0x42324053…894a3ee`](https://sepolia.etherscan.io/tx/0x42324053a0631bb2d7839cc86830adf133b42243249e6f436fb962528894a3ee) |
| 已接收 `Received` | Sepolia | [`0x0f80454a…e8721d`](https://sepolia.etherscan.io/tx/0x0f80454aaf1adf2590efbd34f684ab1234a2e871121f290fb032f5085ae8721d) | [`0x790b7e73…444ec`](https://sepolia.etherscan.io/tx/0x790b7e730daaea50f34c722d86a2c9c971035877f8806633b9614f354af444ec) |
| 交报告 + 打款 `ReportSubmitted` / `Paid` | Sepolia | [`0xb6f0a075…92076d60`](https://sepolia.etherscan.io/tx/0xb6f0a07503e502089b1fb15885c4d01e3491daa03b9835bd862e69ba92076d60) | [`0xbcf6a917…c71757`](https://sepolia.etherscan.io/tx/0xbcf6a917813bd496ff497810a258130266fdc1e96d9eec4f66da1902c8b71757) |

## 演示视频

> 录制并复核官方表单限制后填写链接。

## AI 使用说明

本项目使用 AI 编程助手（WorkBuddy）协作完成，说明如下，便于复现与审阅：

- **AI 生成的部分**：三个合约的主体逻辑、Foundry 配置（foundry.toml）、部署脚本、全部本地测试、README 的结构与文案整理。
- **人完成/把关的部分**：项目方向与概念（"再验一次"的内核、大连案例、赛道选择（Set It and Forget It））、规则集逐条敲定（档位/押金/名单快照/超时退款/Cron）、架构决策（三条腿分工、demo 简化的取舍）、所有命令的实际执行、私钥与部署、提交。
- **如何验证 AI 产出**：
  1. `forge build` 编译通过，`forge test -vv` 43 个测试全绿；
  2. 每个测试的断言对应一条业务规则（只有被抽中的实验室能交报告、回调只能由系统代理写入、超时按比例退款、名单快照防操纵等）；
  3. 合约沿用 Reactive 官方 `AbstractReactive` / `AbstractCallback` 写法，Cron 扫描用官方定时回调模式，未自造跨链 API；
  4. 部署与链上操作由人核验交易哈希后执行。
