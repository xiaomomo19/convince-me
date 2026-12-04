// 演示参数集中在这里，UI 不散落魔法数字。
// 本版为 mock 演示，所有值都是测试网微额演示值，不接价格 feed。

import { DATASOURCE, DEMO_SPEED, isDemoMode } from '../services/runtimeConfig.js'

export { DATASOURCE }

// 模拟模式可用 ?speed=N 压缩窗口，便于快速点一遍；真链模式永远是合约的 5/5/5。
const speed = isDemoMode ? DEMO_SPEED : 1

// 三段时长（毫秒）。倒计时起点取 phaseStartedAt 绝对时间戳。
// 与 CaseLedger / DrawReactive 的 SHIP_WINDOW / RECEIVE_WINDOW / REPORT_WINDOW 一致。
export const PHASE_DURATION_MS = {
  AWAIT_SHIP: 300000 / speed, // ① 待送达 5 分钟
  AWAIT_RECEIVE: 300000 / speed, // ② 待接收 5 分钟
  AWAIT_REPORT: 300000 / speed, // ③ 待交报告 5 分钟
}

// 对齐 DrawReactive.MAX_WATCH：单笔待办看护超过 30 分钟视为异常，强制结算并退订。
export const MAX_WATCH_MS = 30 * 60 * 1000 / speed

// 归零后模拟 Cron tick + 回调的延迟，让镜头先看到 00:00 再看到结果卡。
export const TIMEOUT_CALLBACK_DELAY_MS = 1000

// 对齐 CaseFunding.MAX_PAYOUT / MAX_TOTAL_SETTLED（单位是 ETH 不是 wei）。
export const MAX_PAYOUT_ETH = 0.0006
export const MAX_TOTAL_SETTLED_ETH = 0.01

// 档位金额（ETH）。2026-11-27 合约侧已从 3 位小数降到 4 位小数，这里同步：
// CaseFunding._tierTargets = 0.0001 / 0.0002 / 0.0003 / 0.0003，MIN_STAKE = 0.003 / SLASH_AMOUNT = 0.0003。
// 预付金 CALLBACK_FUND (0.002 ETH) 与 REACTIVE_FUND (本版实充 10 lREACT) 是网络费用，与档位无关，前端不展示。
// 显示口径统一走 utils/format.js 的 formatEth()（固定 4 位），别再写死 3 位小数。
export const TIERS = [
  { tier: 0, label: '单项检测', amountEth: 0.0001 },
  { tier: 1, label: '常规检测', amountEth: 0.0002 },
  { tier: 2, label: '全项检测', amountEth: 0.0003 },
]

// 出资按钮的两档额度：两笔相加正好凑满全项档 0.0003 ETH。
// 和 TIERS 分开定义，是因为出资是「凑钱动作」而不是「档位选择」，语义不同。
export const FUND_AMOUNTS = [TIERS[0].amountEth, TIERS[1].amountEth]

export const DEFAULT_TIER = 2
// 对齐 CaseFunding.SLASH_AMOUNT：每次超时固定罚没一份（登记下限 MIN_STAKE 是 0.003）。
export const STAKE_ETH = 0.0003
