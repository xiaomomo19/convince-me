// 不打开浏览器，直接跑一遍前端本地状态机，验证它与 src/*.sol 的规则是否对齐。
// 口径：三段 5/5/5 分钟、30 分钟硬上限、正常退款逐人扣 1% 抽成、成功结算 99%+1%。
//   node scripts/simulate.mjs
// 每个用例都从干净状态开始，时间用固定基准 T0 推进，结果可复现。

import { createInitialState, applyAction, advanceTimeouts } from '../src/mock/simulator.js'
import { PHASE } from '../src/mock/phases.js'
import { formatEth } from '../src/utils/format.js'

const T0 = 1_800_000_000_000
const REPORT_HASH = `0x${'ab'.repeat(32)}`
let state = createInitialState(T0)
const wrong = []

function step(label, action, at = T0, expectReject = false) {
  let rejected = false
  try {
    state = applyAction(state, action, at).state
    console.log(`  ${expectReject ? '✗ 本应被拒却成功' : '·'} ${label}`)
  } catch (error) {
    rejected = true
    console.log(`  ${expectReject ? '✓' : '✗ 本应成功却被拒'} ${label} → ${error.message}`)
  }
  if (rejected !== expectReject) wrong.push(`${label}（预期 ${expectReject ? '拒绝' : '成功'}）`)
}

function tick(label, at) {
  state = advanceTimeouts(state, at)
  console.log(`  · ${label}`)
}

function show(caseId) {
  const c = state.cases[caseId]
  if (!c) return
  console.log(`    phase=${c.phase}  raised=${formatEth(c.raisedEth)}  events=${c.events.length}  累计结算=${formatEth(state.totalSettledEth)}`)
  ;(c.result?.flows || []).forEach((flow) => {
    console.log(`      ↳ ${flow.toLabel} ← ${formatEth(flow.amountEth)}  ${flow.label}`)
  })
}

function assert(label, ok) {
  console.log(`  ${ok ? '✓' : '✗'} ${label}`)
  if (!ok) wrong.push(label)
}

function fresh(label) {
  state = createInitialState(T0)
  console.log(`\n${label}`)
}

// ---------------------------------------------------------------- 用例 1
fresh('[1] 正常演示：凑钱 → 抽签 → 已送达 → 已接收 → 不交报告，段③真超时')
step('发起 case（全项 0.0003 ETH）', { type: 'CREATE', subject: '大连海水复检', tier: 2 })
step('发起人出 0.00021', { type: 'FUND', caseId: 8, amountEth: 0.00021 })
step('切到实验室 2', { type: 'SWITCH_IDENTITY', identityId: 'lab2' })
step('实验室 2 出 0.00009（达标 → 抽签 → 第①段）', { type: 'FUND', caseId: 8, amountEth: 0.00009 })
step('切回发起人', { type: 'SWITCH_IDENTITY', identityId: 'creator' })
step('点「已送达」', { type: 'MARK_SHIPPED', caseId: 8 })
step('切到中签实验室 1', { type: 'SWITCH_IDENTITY', identityId: 'lab1' })
step('点「已接收」（第③段 5 分钟）', { type: 'CONFIRM_RECEIVED', caseId: 8 })
tick('什么都不点，等第③段 5 分钟走完', T0 + 301_000)
show(8)
assert('段③超时 → 已结束·已退款', state.cases[8].phase === PHASE.ENDED_REFUND)
assert('退款+抽成+罚押金，共 5 条资金流（2 退款 + 1 抽成 + 2 罚金分成）', state.cases[8].result?.flows?.length === 5)
assert('罚金按 7:3 出资比例分', Math.abs((state.cases[8].result?.flows?.[4]?.amountEth ?? 0) - 0.00009) < 1e-12)
assert('退款逐人扣 1% 抽成：0.0002079 / 0.0000891', Math.abs((state.cases[8].result?.flows?.[0]?.amountEth ?? 0) - 0.0002079) < 1e-12 && Math.abs((state.cases[8].result?.flows?.[1]?.amountEth ?? 0) - 0.0000891) < 1e-12)
assert('部署人抽成 1% = 0.000003 单独成流', Math.abs((state.cases[8].result?.flows?.[2]?.amountEth ?? 0) - 0.000003) < 1e-12 && state.cases[8].result?.flows?.[2]?.labelKey === 'flow.deployerFee')
assert('累计结算 = 赏金 0.0003 + 押金 0.0003', Math.abs(state.totalSettledEth - 0.0006) < 1e-12)

// ---------------------------------------------------------------- 用例 2
fresh('[2] 段①超时：凑满后发起人没点「已送达」→ 赏金扣 1% 抽成后退回，不罚押金')
step('发起 case（单项 0.0001 ETH）', { type: 'CREATE', subject: '某湖水重金属筛查', tier: 0 })
step('一次凑满 0.0001', { type: 'FUND', caseId: 8, amountEth: 0.0001 })
tick('第①段 5 分钟走完', T0 + 301_000)
show(8)
assert('段①超时 → 已退款', state.cases[8].phase === PHASE.ENDED_REFUND)
assert('2 条资金流：退款（扣 1%）+ 部署人抽成，没有押金罚没', state.cases[8].result?.flows?.length === 2 && !state.cases[8].result?.flows?.some((f) => f.labelKey === 'flow.slash'))
assert('结算金额只记赏金 0.0001', Math.abs(state.totalSettledEth - 0.0001) < 1e-12)

// ---------------------------------------------------------------- 用例 3
fresh('[3] 段②超时：点了已送达但实验室不接收 → 默认已接收，再走段③')
step('发起 case（常规 0.0002 ETH）', { type: 'CREATE', subject: '某海域微塑料调查', tier: 1 })
step('一次凑满 0.0002', { type: 'FUND', caseId: 8, amountEth: 0.0002 })
step('点「已送达」', { type: 'MARK_SHIPPED', caseId: 8 })
tick('第②段 5 分钟走完', T0 + 301_000)
show(8)
assert('段②超时不退款，只推进到第③段', state.cases[8].phase === PHASE.AWAIT_REPORT)
assert('此时一分钱没有结算', state.totalSettledEth === 0)
tick('第③段 5 分钟走完', T0 + 601_000)
show(8)
assert('段③超时 → 退款 + 抽成 + 罚押金', state.cases[8].phase === PHASE.ENDED_REFUND && state.cases[8].result?.flows?.length === 3)

// ---------------------------------------------------------------- 用例 4
fresh('[4] 按时交报告 → 赏金打给实验室，待办清空')
step('发起 case（全项 0.0003 ETH）', { type: 'CREATE', subject: '某厂区土壤复检', tier: 2 })
step('一次凑满 0.0003', { type: 'FUND', caseId: 8, amountEth: 0.0003 })
step('点「已送达」', { type: 'MARK_SHIPPED', caseId: 8 })
step('切到中签实验室 2', { type: 'SWITCH_IDENTITY', identityId: 'lab2' })
step('点「已接收」', { type: 'CONFIRM_RECEIVED', caseId: 8 })
step('交报告全文', { type: 'SUBMIT_REPORT', caseId: 8, reportHash: REPORT_HASH, reportText: '复检结论：达标' })
show(8)
assert('已结束·已打赏金', state.cases[8].phase === PHASE.ENDED_SUCCESS)
assert('99% = 0.000297 打给中签实验室', Math.abs((state.cases[8].result?.flows?.[0]?.amountEth ?? 0) - 0.000297) < 1e-12)
assert('1% = 0.000003 给部署人，两条合计 0.0003', Math.abs((state.cases[8].result?.flows?.[1]?.amountEth ?? 0) - 0.000003) < 1e-12 && Math.abs(state.cases[8].result.flows.reduce((a, f) => a + f.amountEth, 0) - 0.0003) < 1e-12)

// ---------------------------------------------------------------- 用例 5
fresh('[5] 三道保险：不超募 / 只认指定身份 / 同一件事不做两次')
step('发起 case（单项 0.0001 ETH）', { type: 'CREATE', subject: '某工厂排放复检', tier: 0 })
step('试图超募 0.0002（应被拒）', { type: 'FUND', caseId: 8, amountEth: 0.0002 }, T0, true)
step('凑满 0.0001', { type: 'FUND', caseId: 8, amountEth: 0.0001 })
step('切到实验室 2', { type: 'SWITCH_IDENTITY', identityId: 'lab2' })
step('用实验室 2 点「已送达」（应被拒：只认发起人）', { type: 'MARK_SHIPPED', caseId: 8 }, T0, true)
step('切回发起人', { type: 'SWITCH_IDENTITY', identityId: 'creator' })
step('点「已送达」', { type: 'MARK_SHIPPED', caseId: 8 })
step('重复点「已送达」（应被拒：幂等）', { type: 'MARK_SHIPPED', caseId: 8 }, T0, true)
step('凑满后再次出资（应被拒：已 closed）', { type: 'FUND', caseId: 8, amountEth: 0.0001 }, T0, true)
assert('被拒绝的 4 次都没有改动状态', state.cases[8].phase === PHASE.AWAIT_RECEIVE && state.cases[8].raisedEth === 0.0001)

// ---------------------------------------------------------------- 用例 6
fresh('[6] 30 分钟硬上限：复现 11-30 真链「deadline 被写成天文数字」也能兜住')
step('发起 case（单项 0.0001 ETH）', { type: 'CREATE', subject: '某河口水质复检', tier: 0 })
step('一次凑满 0.0001', { type: 'FUND', caseId: 8, amountEth: 0.0001 })
// 人为把 deadline 写成天文数字，模拟 DrawReactive._onFunded 把 total 当时间戳的旧 bug
state = {
  ...state,
  cases: { ...state.cases, 8: { ...state.cases[8], deadline: T0 + 9_999_999_000 } },
}
tick('看护超过 30 分钟（MAX_WATCH）', T0 + 1_801_000)
show(8)
assert('硬上限强制结算，不再无限挂着烧钱', state.cases[8].phase === PHASE.ENDED_REFUND)
assert('结果标记为 watch_aborted', state.cases[8].result?.reason === 'watch_aborted')

// ---------------------------------------------------------------- 汇总
console.log('\n================ 汇总 ================')
if (wrong.length) {
  console.log(`✗ ${wrong.length} 项不符合预期：`)
  wrong.forEach((item) => console.log(`   - ${item}`))
  process.exit(1)
}
console.log('✓ 全部断言通过：三段 5/5/5、正常退款扣 1% 抽成、成功结算 99%+1%、权限 / 幂等 / 金额上限 / 30 分钟硬上限与合约一致')
