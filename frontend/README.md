# Convince Me 前端（真链 + 免钱包模拟）

不信？那就再验一次。赛道：Set It and Forget It。
主文档见 [README.zh.md](../README.zh.md)（英文版见 [README.md](../README.md)）。

## 这一版是什么

**双数据源**：默认按 `frontend/.env` 的 `VITE_DATASOURCE` 走（当前为 `chain`），URL 参数可以临时覆盖，`.env` 一行都不用改。

- **真链模式**：活动、资金、三段状态、事件流、报告全文全部来自 Sepolia 合约，没有预置案例；写操作（发起、出资、已送达、已接收、交报告全文）由 MetaMask 真实账户签名，超时退款由 Lasna 上的 Reactive Cron 处理，前端每 12 秒重读一次合约。
- **模拟模式**：本地纯函数状态机（`src/mock/simulator.js`），不连链、不签名、不碰私钥。资金流、三段窗口、超时、金额上限与报告解析都按合约口径实现；所有哈希是伪哈希，界面标注「模拟 / 演示」，不冒充链上记录。

界面中英双语：首次打开默认英文（评委多为英文环境），右上角可切中文并记在 `localStorage`，`html lang` 和页面标题跟着变。

线上：<https://convince-me-frontend.vercel.app/> ｜ 演示视频：<https://youtu.be/vt_OPFZOHyk>

## 启动

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173/
```

`npm run build` 出静态包到 `dist/`（主 chunk 约 624 KB）。`index.html` 引 Google Fonts 的 Inter Tight，断网时只是字体回退，功能不依赖 CDN。网站图标用方案 A「复检印章」：`public/` 下有 `favicon.svg`、`favicon.ico`（16/32/48/64）、16–512 各尺寸 PNG 与 `apple-touch-icon.png`，`theme-color` 为 `#202020`；16px 是单独画的位图，避免细线条在小尺寸糊掉。

## 免钱包一键模拟

**给地址加参数就能进模拟模式**，真链模式不受影响：

```
https://convince-me-frontend.vercel.app/?demo=mock&view=activities&speed=2
http://localhost:5173/?demo=mock&view=activities&speed=2
```

| 参数 | 作用 |
|---|---|
| `demo=mock` | 本地状态机，不连链、不要 MetaMask、不碰私钥 |
| `demo=chain` | 强制回真链（读 `frontend/.env` 的三个地址） |
| `view=activities` | 一打开就落在活动中心，省一次点击 |
| `speed=2` | 三段 5/5/5 分钟压缩 2 倍（每段 2.5 分钟），可填 1–60；不填就是真实时长 |

不带任何参数 = 沿用 `VITE_DATASOURCE` 的行为。真链链路（`chainAdapter.js` / `chainConfig.js`）一行没改。

### 怎么点一遍

1. 顶部显示「模拟模式」，右上角身份条可在发起人 / 实验室 1 / 实验室 2 间切换。
2. 活动中心填标的、选档位 →「发起」→ 凑钱到目标金额，凑满瞬间抽签，进入①待送达。
3. 发起人点「已送达」→ 中签实验室点「已接收」→ 进入③待交报告。
4. **两条分支**：粘贴报告全文提交 → 赏金 99% 打给实验室、1% 给部署人；什么都不点 → 倒计时归零自动退款（赏金扣 1% 抽成后退回，段③另罚一份押金）。
5. 列表里抽中实验室的案例大多是**已结算的历史记录**，按设计不会再出现操作按钮。活动页和详情页的「演示指引」会写明当前阶段、该切哪个身份、下一步点什么；段②/③ 还有「一键切到中签实验室」快捷按钮。
6. 想重来：右上角身份 →「重置演示」。

模拟器在 `src/mock/simulator.js`，纯函数、无浏览器依赖。不开页面也能跑 6 组回归（含 1% 抽成、99%+1% 分账、30 分钟硬上限）：

```bash
node scripts/simulate.mjs
```

### 与合约对齐了什么

| 合约侧 | 前端模拟 |
|---|---|
| `fund` 禁止超募 | 出资按钮只露出不超过剩余额度的选项，模拟器也拒绝超募 |
| 三段 5/5/5 分钟（`SHIP_WINDOW` / `RECEIVE_WINDOW` / `REPORT_WINDOW`） | `PHASE_DURATION_MS` 各 300000 ms，`speed` 只压缩演示时长 |
| 段①扣 1% 抽成后退回、不罚押金 / 段②默认接收 / 段③扣 1% 抽成后退回 + 罚押金 | 按 `shippedAt` 判罚，退款逐人扣 1%，另有一条汇总的「部署人抽成 1%」资金流 |
| 按时交报告：99% 打给中签实验室 + 1% 部署人抽成 | 结果卡显示两条资金流（99% / 1%） |
| 平台故障 / 结算迟到 / 30 分钟强制作废：100% 全额退、不抽成不罚押金 | 独立的无责退款分支 |
| `MIN_STAKE` 0.003 ETH（≥ 即可，可 `addStake` 追加）、`SLASH_AMOUNT` 0.0003、资格线 `stakeAmount()` 0.0003 | `STAKE_ETH` 对齐罚款额；真链 `labHealth` 用 `stakeAmount()` 判资格 |
| `MAX_PAYOUT` 0.0006 / `MAX_TOTAL_SETTLED` 0.01 ETH | 结算前检查并累计 `totalSettledEth` |
| `MAX_WATCH` 30 分钟强制作废并退订 | `MAX_WATCH_MS` 30 分钟 |
| 报告全文上链（≤ 20000 字节），指纹由合约按全文自算 | 提交传全文；`utils/reportParse.js` 对中英文报告都能抽出 9 项检测表与结论段 |
| `NotCreator` / `NotDrawnLab` / 状态位幂等 | 同样校验，重复点击报错且不改状态 |

模拟模式下所有哈希都是本地伪哈希，验证中心不会生成 Etherscan 外链；报告卡 / 详情页会显示「模拟模式 · 本地演示报告全文（非真实链上记录）」。

## 界面结构

- **首页**：3D 首屏 + 四步流程 + 往下滚的复检工作台；全站只有一条胶囊菜单栏（首页 / 活动 / 报告 / 验证）。
- **身份 / 钱包**：真链模式点「连接钱包」向 MetaMask 请求账户；模拟模式点身份条直接切角色。
- **活动中心**：链上全部 case，四个筛选 tab；凑钱中的可以「加入出资」。
- **活动详情页**：三段状态机 + 倒计时 + 操作区 + 链上事件流 + 结果卡（资金流逐条列出）。
- **报告中心 / 对比页**：勾选两份报告并排逐项对照（项目 / 限值 / A / B / 差值与判定）。解析器同时支持中文《海水复检报告》与英文《Seawater Analysis Report》格式。
- **报告详情页**：正文唯一来源是链上 `getRecord` 的 `reportText`（合约把全文与指纹一起写入）；不再有本机保存 / 内置备份 / 旧单兼容分支。模拟模式显式标注为演示数据，不冒充链上。
- **验证中心**：`keccak256` 重算标的指纹，列出事件与浏览器链接（仅真链模式）。
- **`LabHealthBanner`**：真链模式下若无合格实验室，提前预警并给出 `addStake(实验室地址)` 补押金指引（不用退出重登记、不用等 100 块）。

## 链上数据（不是预置案例）

2026-12-03 重新部署，`nextCaseId=4`：case #1 演段③超时退款、#2 / #3 是同一标的 `Dalian seawater cheack 2` 的两次独立复检，报告全文已上链（英文，石油类 0.37 / 0.42 mg/L），可在对比页并排核验。两个实验室押金分别为 0.003 / 0.0027 ETH，都在 0.0003 资格线之上。

| 链 | 合约 | 地址 |
|---|---|---|
| Sepolia | `CaseFunding` | `0x3bD4ed5c0dd2F6903902da2Fe172d29ed5368222` |
| Reactive Lasna | `DrawReactive` | `0xD5f4d914E1406449B95de981e5a810F4A11A3996` |
| Sepolia | `CaseLedger` | `0x51f305a59e03C10D6a7b282FfF256f96714074E0` |

每笔交易哈希见 [docs/ONCHAIN.zh.md](../docs/ONCHAIN.zh.md)。

## 联调怎么走（真链）

准备三个独立 Chrome profile / MetaMask 账户（发起人、实验室 1、实验室 2），都切到 Sepolia 并领足测试 ETH。

1. 连接钱包（Sepolia）。
2. 活动中心填标的、选档位 →「发起并上链」→ MetaMask 确认。
3. 两笔出资凑满档位金额 → Reactive 自动抽签，前端重读到中签实验室，进入①待送达。
4. 发起人点「已送达」；中签实验室点「已接收」；进入③待交报告。
5. 中签实验室粘贴**报告全文**提交（`submitReport(uint256,string)`，合约自己算指纹并把正文写进链上记录）→ 赏金 99% 打给实验室、1% 给部署人。
6. 想演超时：第 5 步什么都不做，等 5 分钟走完，Cron 回调后前端重读到退款结果卡。

**注意**：前端绝不替你签名，也不会模拟 Cron；所有确认都在 MetaMask 里完成。

## 规则口径

- ① 待送达 5 分钟：超时赏金扣 1% 抽成后退回、不罚押金。
- ② 待接收 5 分钟：超时默认已接收，直接进③段。
- ③ 待交报告 5 分钟：按时交全文则打赏金（99% + 1%），超时扣 1% 抽成后退款 + 罚没一份 0.0003 ETH 押金按出资比例分给出资人。
- 平台故障 / 结算迟到 / 超 30 分钟怪单：100% 全额退款，不抽成、不罚押金。
- 档位：单项 0.0001 / 常规 0.0002 / 全项 0.0003 ETH（合约 `TIER_COUNT=4`，产品暴露 3 档）。押金登记下限 0.003 ETH（可多交、可 `addStake` 追加），每次超时固定罚 0.0003，资格线 `stakeAmount()` 也是 0.0003。
- 金额显示统一走 `formatEth()`：至少 4 位、最多 6 位并去掉多余尾零，资金流分摊的 0.00021 / 0.00009 不会被吞。

## 视觉规范（2026-11-30 四次调整：全站共用一层视频背景）

**主题色取自视频背景实测值 `#202020`（炭灰），不是纯黑 `#050505`**：从首屏截图取色，暗部像素 62% 落在 `#202020`，四角采样 `#1b1b1b`–`#262626`。视频自带颗粒噪点、细网格 / 十字定位线、中心发光球体（彩色色散）、椭圆轨道线 —— 这些质感**每个页面都有**。

- **背景层**：`App.jsx` 的 `SiteBackdrop` 是全站唯一一层 `position: fixed` 视频，挂在 `AppShell` 外层，切视图不卸载。`public/hero-bg.mp4`（44MB）只加载、只播放一次。其上依次叠颗粒噪点、细网格、暗化 veil；落地页传 `is-solo` 关掉 veil，用户制作的首屏构图原样保留。视频未解码时兜底仍是 `#202020` + CSS 噪点 / 网格，不会退回纯色。
- **主题色 / 色板**：底 `#202020` / veil `rgba(32,32,32,.55)`（用背景主色本身暗化，色相不跑偏）/ 卡片 `rgba(24,24,27,.72)` + `blur(18px)` 半透明玻璃 / 次级面 `rgba(255,255,255,.06)` / 深墨块与表头 `rgba(12,12,14,.84)`；主文字 `#F4F4F4` / 次 `#BCC3C9` / 弱 `#8B949C`；细线半透明白。**荧光黄绿 `#DFF25A`** 仍是唯一强调色，成功 / LIVE `#8DFF63`、冲突 / 失败 `#FF6B57`。
- **菜单栏（v9 起全站统一，详见下方 v9 条目）**：唯一一条 `Header.jsx` 胶囊导航（田字图标 + 时钟 + LIVE 绿点「复检在线」+ 首页 / 活动 / 报告 / 验证 + 黄绿实心「连接钱包」），`position: fixed` 悬浮、`999px` 圆角、毛玻璃；**任何页面都长一样，只换选中态**。
- **其余组件**：卡片 / 输入框 / 二级容器统一为半透明玻璃，浮在视频上；页面 `h1` 改超细大字（`font-weight:200`、`clamp(38px,5vw,62px)`、负字距）；按钮 / 筛选 tab / 状态标签全胶囊；钱包弹窗也是毛玻璃。
- **字体 / 形状 / 可访问性 / 响应式**：沿用 `Inter Tight` + 等宽编号、14px 卡片圆角、2px 黄绿焦点环、按钮 ≥40px、`prefers-reduced-motion` 暂停视频、980 / 880 / 560 断点。切换视图 `App.jsx` 会 `scrollTo(0,0)`。
- **实现位置**：`src/styles/global.css` 是 token 层；`src/styles/app.css` 末尾「质感统一层 v3」是最终视觉口径；`App.jsx` 的 `SiteBackdrop` 负责挂载背景。
- **落地页首屏（2026-11-30 六次调整）**：**恢复用户制作的原始构图** —— 大标题「不信 再验」、顶部胶囊导航、左下角 slogan，中间发光球 / 色散 / 椭圆轨道完整露出、大片留白；**没有横带、没有分割线**。四步流程收进右下角极小的纯文字角标 `.ps-peek`（「流程 ↗」），点击从右侧滑出 `.ps-drawer` 浮层。
- **浮层「高端光轨版」（2026-11-30 七次调整）**：视觉语言取自 MotionSites 公开预览 `Neural Pathway`（深黑 + 放射光轨 + 细体大字 + 光晕）与 `Rare Gallery`（克制留白）。实现：`480px` 多层液态玻璃（径向光晕 + `blur(28px)`）、左缘渐变发光轨、顶部 `HOW IT WORKS / 04 STEPS` 胶囊、超细大字标题（第二行黄绿）、循环扫光细线、四步用竖向光轴串联发光节点、**88px 超大描边编号水印**、底部三格大数字统计。动效：遮罩 blur 渐入、面板 `460ms` 弹性滑入、四步 `95ms` 递增 stagger、hover 编号描边转黄绿 + 节点发光 + 行右移。打开时 `body.panel-open` 让首屏退到后景，关闭完全复位。Esc / 遮罩 / 关闭按钮退出，焦点落到关闭按钮，reduce 下关闭全部动效。
- **落地页 v8（2026-11-30 八次调整，历史口径，已被 v9 取代）· 三点重做**：
  1. **首页就是首屏，工作台就是工作台**：首屏导航去掉「首页 / 活动 / 报告 / 验证」四个工作台内部链接，只留品牌状态（田字 / 时钟 / LIVE）+ 主 CTA + 描边「进入工作台」；四个菜单只在工作台 `Header` 出现。
  2. **连接钱包醒目**：导航里改为**唯一实心黄绿发光胶囊**（`ps-wallet-primary`，脉冲光晕动画），「进入工作台 / 返回首屏」降为描边；左下 slogan 下新增一枚大号 3D 悬浮主按钮 `.ps-cta`（透视 `rotateX(7deg) rotateY(-5deg)`、hover 抬升 `translateZ(28px)`、呼吸光晕）。已连接时主按钮文案自动切「进入工作台」。工作台 Header 同步同一套。
  3. **可滚动 + 隐藏滚动条 + 纯 CSS 3D**：落地页放开为 **3 屏**（首屏 / 3D 流程 / 3D 收尾 CTA），`html.is-landing-page` 用 `scrollbar-width:none` + `::-webkit-scrollbar{display:none}` 隐藏滚动条（工作台保留滚动条）；底部极细 `SCROLL` 提示（`crystal-scroll` 语言）点击平滑滚到流程屏。3D 全部纯 CSS、不引 three.js：`.ps-depth` 鼠标视差 `rotateX/rotateY` tilt、`.ps-orbit` 4 层 `preserve-3d` 线框环缓慢自转与视频光球轨道融合、`.ps-card3d` 滚动进入时 `rotateX(24deg) translateZ(-90px)` 翻正并递增 stagger、`.ps-finale-word` 用 7 层 `text-shadow` 做 3D 挤出 + 黄绿描边色散。
  - **参考来源**：MotionSites 素材库 `particle-self`（Scroll-Driven 3D，即用户视频背景的语言；胶囊里唯一黄绿实心 CTA）、`crystal-scroll`（极细 SCROLL 提示 / 中心 3D 玻璃体）、`vaultra-hero`（3D 点阵球纵深）。三套为 premium，仅公开预览图可读，`get_prompt` 全文需 Studio 方案；**没有导入或生成任何 MotionSites 页面**，改动全部是本地 React + CSS。
  - **首屏纯净度**：第 2/3 屏独立成段，不给首屏加压；原构图（大标题、光球、色散、轨道、留白）一点未动，浮层与 `PANELS` 扩展位保留。
  - **链上通知条**：`App.jsx` 只在 `!isLanding` 时渲染 `notice-bar`。真链模式 `chainAdapter` 的 BigInt 溢出报错条曾占顶部约 100px，把 `100vh` 首屏往下推、导致手机端左下 CTA 被裁出视口；移走后恢复正常。**不掩盖错误**：工作台仍显示顶部通知，落地页连接钱包失败仍由 `ConnectWalletModal` 内 `wallet-error` 显示。
  - **扩展位**：四步流程由第 2 屏 `LandingView.jsx` 的 `STEPS` 数组驱动；后续要加「为什么适用 Reactive」等内容，直接新增一屏 section。原 `PANELS` 右下角浮层入口已在 v10 下线。
- **响应式 / 无障碍**：980 断点 3D 流程卡改 2 列、560 改单列并隐藏 SCROLL 提示；`prefers-reduced-motion` 下关闭 tilt、自转、脉冲、卡片翻入，所有内容直接可见。
- **v9（2026-11-30 九次调整，当前口径）· 菜单栏全站统一**：以下取代上面 v8 关于「两套导航 / 进入工作台 / 返回首屏」的描述。
  1. **一套导航**：`App.jsx` 在**所有视图**渲染同一个 `Header`，首页、活动、报告、验证、详情页看到的菜单栏完全一致，只有选中态随视图变化。删掉 `LandingView` 自带的第二套 `ps-nav`，以及「返回首屏 ↗」「进入工作台 ↗」两个切换按钮。
  2. **首页就是首屏，工作台是原本首页的内容**：`VIEW.HOME` 直接渲染 `LandingView`（3 屏 3D 首屏），其后追加第 4 屏 `#ps-workbench`，内嵌原 `HomeView`（公开概览 / 我的状态 / 我发起的 / 我参与的）。同一页往下滚即可到达，没有页面切换。`VIEW.LANDING` 保留为兼容别名，初始视图与断开钱包都回 `VIEW.HOME`。
  3. **CTA 语义**：未连接时首屏主按钮与菜单栏都是「连接钱包」；已连接后主按钮变「查看我的复检」，点击平滑滚到工作台区块；点已选中的「首页」菜单也会回到页首。
  4. **样式**：`.app-shell.is-home` 全宽给 3D 首屏，工作台用 `.workbench-inner` 限宽 1180px 居中；首页仍隐藏滚动条、仍关掉 veil 让视频质感原样透出，活动 / 报告 / 验证页保留滚动条与 veil。小屏（≤980px）覆盖旧的 `.ps-links{display:none}`，四个菜单在手机上完整显示（时钟 / LIVE 由 ≤560px 断点自行收起）。
- **v10（2026-11-30 十次调整，当前口径）· 首屏文案重排 + 流程入口下线**：
  1. **文案不贴边**：用户指出左下文案组离屏幕左 / 下边太近、CTA 几乎压到视口底。对照 MotionSites `particle-self` 公开预览的编辑式排版重排：`.ps-hero .ps-foot` 改 `left: clamp(48px, 6.5vw, 104px)`、`bottom: clamp(76px, 9vh, 116px)`；Edge 实测桌面左边 73px / 底部 73px（原 40 / 36），手机 `24px / 92px`，实测左右各 18px / 底部 81px。
  2. **层级与定位线**：`.ps-lead` 由 500 字重改 300 细体、`clamp(27px, 2.7vw, 39px)`；kicker 改等宽小字 + 描边胶囊；间距拉开为 20 / 11 / 30px。新增两条极细定位线 —— 左缘 1px 渐隐竖线 + 顶部 20px 黄绿短横线（呼应视频背景的十字定位线），**不铺底、不加横带、不切画面**。SCROLL 提示上移到 `clamp(32px, 5vh, 52px)`。
  3. **流程功能去重**：右下角「流程 ↗」`.ps-peek` 入口、右侧 `.ps-drawer` 光轨浮层、`PANELS` 常量、`activePanel` 状态、Esc / 遮罩关闭逻辑全部从 `LandingView.jsx` 移除 —— 四步流程已在第 2 屏用 3D 卡片完整讲过一遍，浮层属于重复信息。第 2 屏、SCROLL 提示、第 3 屏收尾、第 4 屏工作台全部保留。旧 drawer / peek CSS 仅作历史样式保留，页面已不再渲染这些节点。
- **v11（2026-11-30 十一次调整，当前口径）· 动态大字 + 二次留白**（参考 MotionSites `Cinematic Brand` / `Box Set` 的编辑式大字排版 + kinetic typography；覆盖 v10 的留白数值）：
  1. **不再贴边**：旧 `.ps-title` 用 `inset:0` + `space-between` + `padding:0 4vw`，四个字被顶到屏幕左右两端，大字下缘还紧挨左下文案。现改 `top: clamp(178px, 26vh, 292px)` + `left/right: clamp(64px, 8.5vw, 150px)`，字号 `16vw → 10.5vw`；`.ps-hero .ps-foot` 与标题共用同一左基线，底部提到 `clamp(96px, 12vh, 148px)`。Edge 实测 1440×950：标题左右各 122px、文案左 103px / 离底 102px、大字底到文案顶 242px（原约 50px）。手机 390×844：标题两行左右各 26px、文案离底 98px。
  2. **文字不再死板**：`TITLE_WORDS` 把四个字拆成 `.ps-char`（逐字入场）> `.ps-char-face`（常驻漂浮）两层，动画各管 `transform` / `text-shadow`，互不打架。「不信」空心描边 = 怀疑，「再」实心白，「验」品牌黄绿 `#dff25a` = 行动；两组上方各有 `01 / DOUBT`、`02 / VERIFY` 编号小标 + 黄绿短细线；每字叠 2px 青 / 品红色散重影呼应视频光球。
  3. **动感**：逐字 stagger 入场（110ms 间隔、从下方 54px + `rotateX(-62deg)` 翻入）、常驻错落漂浮、实心字呼吸发光；往下滚时 `LandingView` 的被动监听只写一个 `--ps-scroll` 变量，左组向左、右组向右各散开 110px 并淡出（实测滚动 165px → 变量 0.232 / 字组 opacity 0.787 / 位移 25.5px）。`prefers-reduced-motion` 下全部动画关闭，字静态完整可见、黄绿保留。
  4. **手机专处理**：≤620px 标题改上下两行、`再验` 靠右错落；`.ps-hero::after` 加上下两端渐晕（不是横带，中间光球保持通透），解决竖屏视频放大后亮球把字吃掉的问题。
  5. **实现取舍**：`background-clip:text` 流光方案在 Edge 实测渲染成空心字，已改为明确的实心字色 + `text-shadow` 呼吸。菜单栏、状态机、金额、合约 / RPC、`.env`、commit 一律未动。

> 2026-11-30 变更记录：① 初版「暖纸底 / 复检档案」按反馈移除；② 中性冷灰白 + 朱红；③ 暗色 + 荧光黄绿但不铺视频；④ 全站共用一层视频背景、主题色改实测 `#202020`、菜单栏与落地页同款；⑤ 曾把四步流程硬塞进 `.ps-flow` 横带，**该版被否**，已完整撤销；⑥ 恢复原始纯净首屏 + 右侧滑出浮层；⑦ 浮层升级为光轨版；⑧ 本版按用户三点重做首屏 / 工作台分工、醒目连接钱包、3 屏可滚 + 隐藏滚动条 + 纯 CSS 3D。⑨ 按反馈统一菜单栏口径（全站一条导航、首页即首屏、去掉来回切换按钮，详见 v9）；⑩ 首屏文案加大留白 + 细线定位、下线重复的「流程」浮层（详见 v10）；⑪ 首屏大字重做为动态字组（空心 / 实心 / 黄绿强调 + 逐字入场 + 漂浮 + 呼吸 + 滚动散开），标题与文案二次加大留白、手机加上下渐晕（详见 v11）。十一版均只改视觉层与外壳挂载方式，状态机、按钮矩阵、金额数据、合约 / RPC 一律未动。

## 目录结构

```
src/
├── mock/        模拟状态机、演示配置、三段时长、演示种子案例
├── state/       demoReducer / selectors / DemoContext
├── services/    runtimeConfig（URL 参数）、datasource（唯一接缝）、chainAdapter（真链读写）、chainConfig（ABI 与地址）、clock
├── i18n/        LocaleContext + messages.js（中英各 519 条）
├── views/       LandingView / ActivitiesView / DetailView / ReportsView / CompareView / VerifyView / ReportDetailView
├── components/  Header / ActionPanel / DemoGuide（演示指引）/ ResultCard / ReportCard / LabHealthBanner / LangSwitch 等
└── utils/       format.js / reportParse.js（中英文报告解析）/ identity.js
```

## 真链接入了什么

1. `frontend/.env`：`VITE_DATASOURCE=chain` + 三个 `VITE_*` 合约地址 + 公共 RPC。
2. `src/services/chainConfig.js`：viem client、地址、Funding / Ledger ABI（含 `getRecord` 12 字段、`stakes`、`addStake`）。
3. `src/services/chainAdapter.js`：读 `getCase` / `getRecord` / `fundersOf` / `labAt` / `stakes` / `eligibleCount` 与事件日志；写 `createCase` / `fund` / `markShipped` / `confirmReceived` / `submitReport(uint256,string)`；报告全文到手即解析成检测表。
4. `src/state/DemoContext.jsx`：链上动作转给数据源，UI 动作走本地 reducer；每 12 秒重读。
5. `src/i18n/`：默认英文、可切中文，519 对文案与占位符一一对应。

合约重部署后必须同步 `frontend/.env` 的三个地址并重启 Vite，否则新 ABI 读旧合约会报 `Position ... is out of bounds`。Vercel 项目把 Root Directory 设为 `frontend` 即可，仓库里不需要 `vercel.json`。

## 约束

- 私钥只在用户自己的 MetaMask / `.env` 里；前端不出现私钥输入框，不读取、不显示、不替提交。
- RPC 保持公共节点，不擅自改。
- 源码验证：Sepolia 走 Etherscan，Lasna 走 Reactscan。
