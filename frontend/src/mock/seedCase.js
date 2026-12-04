import { DEFAULT_TIER, STAKE_ETH, TIERS } from './demoConfig.js'
import { PHASE } from './phases.js'
import { EVENT_TYPE } from './eventTemplates.js'
import { pseudoHash } from '../utils/pseudoTx.js'
import { formatEth } from '../utils/format.js'

const TIER = TIERS.find((item) => item.tier === DEFAULT_TIER)
const HOUR = 3600 * 1000

// 标的编号：同一个标的可以被复检多轮，每轮是一个活动。
export const SUBJECTS = {
  'sub-dalian': '大连海水',
  'sub-river': '某河口水质',
  'sub-lake': '某湖水重金属筛查',
  'sub-sea': '某海域微塑料调查',
  'sub-factory': '某工厂排放',
  'sub-soil': '某厂区土壤',
}

// 每次调用返回全新对象树，保证重置后是干净状态。
export function makeEvent(type, actorId, detail, eventIndex) {
  return {
    id: `evt-${eventIndex}`,
    type,
    actorId,
    detail,
    at: Date.now(),
    txHash: pseudoHash(`tx-${eventIndex}-${type}`),
  }
}

function baseCase(overrides) {
  return {
    id: 1,
    subject: '大连海水',
    subjectHash: pseudoHash('大连海水'),
    subjectId: 'sub-dalian',
    round: 1,
    tier: DEFAULT_TIER,
    targetEth: TIER.amountEth,
    raisedEth: 0,
    stakeEth: STAKE_ETH,
    creatorId: 'creator',
    funders: [],
    drawnLabId: null,
    reportHash: null,
    report: null,
    phase: PHASE.DRAFT,
    phaseStartedAt: null,
    createdAt: Date.now(),
    eventIndex: 0,
    events: [],
    result: null,
    timeoutFired: false,
    // true = 可走完整三段的主单；false = 别人发起的单，只能加入出资
    fullFlow: false,
    ...overrides,
  }
}

function withEvents(caseData, entries) {
  const events = entries.map(([type, actorId, detail], index) =>
    makeEvent(type, actorId, detail, index + 1),
  )
  return { ...caseData, events, eventIndex: events.length }
}

// 「再次发起验证」：基于上一轮生成一个同标的新轮次，直接进入①待送达，
// 并预置一份与上一轮冲突的报告草稿，交报告后立刻可做两份报告 VS。
export function makeReverifyCase(previous, id, round, otherLabId) {
  const template = previous.report?.items
    ? previous.report.items.map((row) => ({ ...row }))
    : [
        { name: '关键指标 A', result: '在限值内', standard: '≤ 限值', pass: true },
        { name: '关键指标 B', result: '在限值内', standard: '≤ 限值', pass: true },
      ]
  // 第一个指标故意翻转判定，制造两轮结论冲突。
  if (template[0]) {
    template[0] = {
      ...template[0],
      result: template[0].pass ? '超出限值' : '在限值内',
      pass: !template[0].pass,
    }
  }
  const seedReport = {
    summary: `${previous.subject} · 第 ${round} 轮独立复检，由另一家实验室重做。`,
    items: template,
    conclusion: template.some((row) => !row.pass)
      ? `第 ${round} 轮复检发现超标项，与上一轮结论不一致，需要重新审视。`
      : `第 ${round} 轮复检各项达标，与上一轮结论一致。`,
  }
  return withEvents(
    baseCase({
      id,
      subject: previous.subject,
      subjectHash: previous.subjectHash,
      subjectId: previous.subjectId,
      round,
      tier: previous.tier,
      targetEth: previous.targetEth,
      raisedEth: previous.raisedEth || previous.targetEth,
      funders: previous.funders.map((funder) => ({ ...funder })),
      creatorId: previous.creatorId,
      drawnLabId: otherLabId,
      phase: PHASE.AWAIT_SHIP,
      phaseStartedAt: Date.now(),
      report: seedReport,
      fullFlow: true,
      createdAt: Date.now(),
    }),
    [
      [EVENT_TYPE.CASE_CREATED, previous.creatorId, { key: 'detail.reverifyOpen', vars: { subject: previous.subject, round } }],
      [EVENT_TYPE.FUNDED, previous.creatorId, { key: 'detail.fundsReady', vars: { amount: formatEth(previous.targetEth) } }],
      [EVENT_TYPE.DRAWN, 'system', { key: 'detail.drawn', vars: { lab: otherLabId === 'lab1' ? '实验室 1' : '实验室 2' } }],
    ],
  )
}

export function seedCases() {
  const now = Date.now()

  // 主单：大连海水。发起人身份点「发起 case」后走完整三段。
  const primary = baseCase({
    id: 1,
    fullFlow: true,
    subject: '大连海水',
    subjectHash: pseudoHash('大连海水'),
    subjectId: 'sub-dalian',
    round: 1,
  })

  // 河口水质 · 第 1 轮：报告①（三项达标）。
  const river = withEvents(
    baseCase({
      id: 2,
      subject: '某河口水质',
      subjectHash: pseudoHash('某河口水质'),
      subjectId: 'sub-river',
      round: 1,
      creatorId: 'lab1',
      tier: 2,
      targetEth: 0.0003,
      raisedEth: 0.0003,
      stakeEth: STAKE_ETH,
      funders: [
        { id: 'creator', amountEth: 0.0001 },
        { id: 'lab2', amountEth: 0.0002 },
      ],
      drawnLabId: 'lab2',
      phase: PHASE.ENDED_SUCCESS,
      createdAt: now - 72 * HOUR,
      reportHash: pseudoHash('某河口水质-第1轮-报告全文'),
      report: {
        summary: '针对河口断面水样做检测，重点核对总氮、总磷与溶解氧三项指标。',
        items: [
          { name: '总氮', result: '1.8 mg/L', standard: '≤ 2.0 mg/L', pass: true },
          { name: '总磷', result: '0.18 mg/L', standard: '≤ 0.2 mg/L', pass: true },
          { name: '溶解氧', result: '5.6 mg/L', standard: '≥ 5.0 mg/L', pass: true },
        ],
        conclusion: '本次检测三项指标均在限值内，原报告结论成立。',
      },
      result: {
        type: 'payout',
        reason: 'report_submitted',
        titleKey: 'result.payout',
        title: '报告已提交 · 赏金已发放',
        flows: [
          { fromKey: 'flow.pool', from: '赏金池', to: 'lab2', amountEth: 0.000297, labelKey: 'flow.payoutToLab99', label: '赏金的 99% 打给中签实验室' },
          { fromKey: 'flow.pool', from: '赏金池', to: 'deployer', amountEth: 0.000003, labelKey: 'flow.deployerFee', label: '部署人抽成 1%', toLabel: '部署人' },
        ],
      },
    }),
    [
      [EVENT_TYPE.CASE_CREATED, 'lab1', { key: 'detail.created', vars: { subject: '某河口水质', tier: 2, amount: '0.0003 ETH' } }],
      [EVENT_TYPE.DRAWN, 'system', { key: 'detail.drawn', vars: { lab: '实验室 2' } }],
      [EVENT_TYPE.REPORT_SUBMITTED, 'lab2', { key: 'detail.reportPaid', vars: { amount: '0.000297 ETH' } }],
    ],
  )

  // 河口水质 · 第 2 轮：报告②（总氮超标），与第 1 轮冲突，供 VS 对比。
  const river2 = withEvents(
    baseCase({
      id: 7,
      subject: '某河口水质',
      subjectHash: pseudoHash('某河口水质'),
      subjectId: 'sub-river',
      round: 2,
      creatorId: 'lab2',
      tier: 2,
      targetEth: 0.0003,
      raisedEth: 0.0003,
      stakeEth: STAKE_ETH,
      funders: [
        { id: 'lab1', amountEth: 0.0001 },
        { id: 'creator', amountEth: 0.0002 },
      ],
      drawnLabId: 'lab1',
      phase: PHASE.ENDED_SUCCESS,
      createdAt: now - 30 * HOUR,
      reportHash: pseudoHash('某河口水质-第2轮-报告全文'),
      report: {
        summary: '另一家实验室对同一河口断面独立复检，核对总氮、总磷与溶解氧。',
        items: [
          { name: '总氮', result: '2.4 mg/L', standard: '≤ 2.0 mg/L', pass: false },
          { name: '总磷', result: '0.19 mg/L', standard: '≤ 0.2 mg/L', pass: true },
          { name: '溶解氧', result: '5.4 mg/L', standard: '≥ 5.0 mg/L', pass: true },
        ],
        conclusion: '总氮超标，第 2 轮结论与第 1 轮不一致，建议扩大采样复核。',
      },
      result: {
        type: 'payout',
        reason: 'report_submitted',
        titleKey: 'result.payout',
        title: '报告已提交 · 赏金已发放',
        flows: [
          { fromKey: 'flow.pool', from: '赏金池', to: 'lab1', amountEth: 0.000297, labelKey: 'flow.payoutToLab99', label: '赏金的 99% 打给中签实验室' },
          { fromKey: 'flow.pool', from: '赏金池', to: 'deployer', amountEth: 0.000003, labelKey: 'flow.deployerFee', label: '部署人抽成 1%', toLabel: '部署人' },
        ],
      },
    }),
    [
      [EVENT_TYPE.CASE_CREATED, 'lab2', { key: 'detail.reverifyOpen', vars: { subject: '某河口水质', round: 2 } }],
      [EVENT_TYPE.FUNDED, 'lab2', { key: 'detail.fundsReady', vars: { amount: '0.0003 ETH' } }],
      [EVENT_TYPE.DRAWN, 'system', { key: 'detail.drawn', vars: { lab: '实验室 1' } }],
      [EVENT_TYPE.REPORT_SUBMITTED, 'lab1', { key: 'detail.reportPaid', vars: { amount: '0.000297 ETH' } }],
    ],
  )

  // 可加入的活动：别人发起，正在凑钱。
  const lake = withEvents(
    baseCase({
      id: 3,
      subject: '某湖水重金属筛查',
      subjectHash: pseudoHash('某湖水重金属筛查'),
      subjectId: 'sub-lake',
      round: 1,
      creatorId: 'lab2',
      tier: 2,
      targetEth: 0.0003,
      raisedEth: 0.0001,
      funders: [{ id: 'creator', amountEth: 0.0001 }],
      phase: PHASE.FUNDING,
      createdAt: now - 5 * HOUR,
    }),
    [
      [EVENT_TYPE.CASE_CREATED, 'lab2', { key: 'detail.created', vars: { subject: '某湖水重金属筛查', tier: 2, amount: '0.0003 ETH' } }],
      [EVENT_TYPE.FUNDED, 'creator', { key: 'detail.contrib', vars: { amount: '0.0001 ETH', total: '0.0001 ETH' } }],
    ],
  )

  const sea = withEvents(
    baseCase({
      id: 4,
      subject: '某海域微塑料调查',
      subjectHash: pseudoHash('某海域微塑料调查'),
      subjectId: 'sub-sea',
      round: 1,
      creatorId: 'lab1',
      tier: 1,
      targetEth: 0.0002,
      raisedEth: 0.0001,
      funders: [{ id: 'lab2', amountEth: 0.0001 }],
      phase: PHASE.FUNDING,
      createdAt: now - 2 * HOUR,
    }),
    [
      [EVENT_TYPE.CASE_CREATED, 'lab1', { key: 'detail.created', vars: { subject: '某海域微塑料调查', tier: 1, amount: '0.0002 ETH' } }],
      [EVENT_TYPE.FUNDED, 'lab2', { key: 'detail.contrib', vars: { amount: '0.0001 ETH', total: '0.0001 ETH' } }],
    ],
  )

  // 历史退款单：展示超时后果，报告中心不收录。
  const factory = withEvents(
    baseCase({
      id: 5,
      subject: '某工厂排放',
      subjectHash: pseudoHash('某工厂排放'),
      subjectId: 'sub-factory',
      round: 1,
      creatorId: 'lab2',
      tier: 2,
      targetEth: 0.0003,
      raisedEth: 0.0003,
      funders: [
        { id: 'lab1', amountEth: 0.0001 },
        { id: 'creator', amountEth: 0.0002 },
      ],
      drawnLabId: 'lab1',
      phase: PHASE.ENDED_REFUND,
      createdAt: now - 120 * HOUR,
      result: {
        type: 'refund',
        reason: 'phase3_timeout',
        titleKey: 'result.timeout',
        title: '超时退款 · 押金已罚没',
        flows: [
          { fromKey: 'flow.pool', from: '赏金池', to: 'lab1', amountEth: 0.000099, labelKey: 'flow.refundFee', label: '赏金扣 1% 抽成后原路退回' },
          { fromKey: 'flow.pool', from: '赏金池', to: 'creator', amountEth: 0.000198, labelKey: 'flow.refundFee', label: '赏金扣 1% 抽成后原路退回' },
          { fromKey: 'flow.pool', from: '赏金池', to: 'deployer', amountEth: 0.000003, labelKey: 'flow.deployerFee', label: '部署人抽成 1%', toLabel: '部署人' },
          { fromKey: 'flow.stake', from: '押金', to: 'lab1', amountEth: 0.0001, labelKey: 'flow.slash', label: '押金罚没分给出资人' },
          { fromKey: 'flow.stake', from: '押金', to: 'creator', amountEth: 0.0002, labelKey: 'flow.slash', label: '押金罚没分给出资人' },
        ],
      },
    }),
    [
      [EVENT_TYPE.CASE_CREATED, 'lab2', { key: 'detail.created', vars: { subject: '某工厂排放', tier: 2, amount: '0.0003 ETH' } }],
      [EVENT_TYPE.TIMED_OUT, 'system', { key: 'detail.stage3Timeout' }],
      [EVENT_TYPE.REFUNDED, 'system', { key: 'detail.refunded', vars: { amount: '0.000297 ETH' } }],
    ],
  )

  // 第二份独立成功报告。
  const soil = withEvents(
    baseCase({
      id: 6,
      subject: '某厂区土壤',
      subjectHash: pseudoHash('某厂区土壤'),
      subjectId: 'sub-soil',
      round: 1,
      creatorId: 'creator',
      tier: 2,
      targetEth: 0.0003,
      raisedEth: 0.0003,
      funders: [
        { id: 'creator', amountEth: 0.0001 },
        { id: 'lab2', amountEth: 0.0002 },
      ],
      drawnLabId: 'lab1',
      phase: PHASE.ENDED_SUCCESS,
      createdAt: now - 36 * HOUR,
      reportHash: pseudoHash('某厂区土壤-报告全文'),
      report: {
        summary: '对厂区周边环境土壤采样，检测重金属与酸碱度，核对原报告是否漏项。',
        items: [
          { name: '铅', result: '82 mg/kg', standard: '≤ 100 mg/kg', pass: true },
          { name: '镉', result: '0.9 mg/kg', standard: '≤ 0.8 mg/kg', pass: false },
          { name: 'pH', result: '6.7', standard: '6.5–8.5', pass: true },
        ],
        conclusion: '镉超标，原报告结论需要修正；检测发现的问题已写入报告全文。',
      },
      result: {
        type: 'payout',
        reason: 'report_submitted',
        titleKey: 'result.payout',
        title: '报告已提交 · 赏金已发放',
        flows: [
          { fromKey: 'flow.pool', from: '赏金池', to: 'lab1', amountEth: 0.000297, labelKey: 'flow.payoutToLab99', label: '赏金的 99% 打给中签实验室' },
          { fromKey: 'flow.pool', from: '赏金池', to: 'deployer', amountEth: 0.000003, labelKey: 'flow.deployerFee', label: '部署人抽成 1%', toLabel: '部署人' },
        ],
      },
    }),
    [
      [EVENT_TYPE.CASE_CREATED, 'creator', { key: 'detail.created', vars: { subject: '某厂区土壤', tier: 2, amount: '0.0003 ETH' } }],
      [EVENT_TYPE.DRAWN, 'system', { key: 'detail.drawn', vars: { lab: '实验室 1' } }],
      [EVENT_TYPE.REPORT_SUBMITTED, 'lab1', { key: 'detail.reportPaid', vars: { amount: '0.000297 ETH' } }],
    ],
  )

  return {
    1: primary,
    2: river,
    3: lake,
    4: sea,
    5: factory,
    6: soil,
    7: river2,
  }
}

export { EVENT_TYPE }
