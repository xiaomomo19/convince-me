// 纯函数本地状态机：不依赖 React / window / 链 SDK，Node 可以直接 import 跑回归。
// 规则逐条对齐 src/CaseFunding.sol / CaseLedger.sol / DrawReactive.sol：
//   档位金额 4 位小数、fund 不超募、三段 5/5/5、段①扣 1% 抽成退回不罚押金、段②默认接收、
//   段③扣 1% 抽成退回+罚押金按出资比例、成功结算 99%+1% 抽成、报告全文上链、
//   权限校验、重复动作幂等、单笔/累计金额上限、30 分钟硬上限。
// 这里不是「假装一下」：每一步的资金流、状态位、事件都按合约口径算。

import { PHASE } from './phases.js'
import {
  PHASE_DURATION_MS,
  MAX_WATCH_MS,
  TIERS,
  DEFAULT_TIER,
  STAKE_ETH,
  MAX_PAYOUT_ETH,
  MAX_TOTAL_SETTLED_ETH,
} from './demoConfig.js'
import { seedCases, SUBJECTS } from './seedCase.js'
import { EVENT_TYPE } from './eventTemplates.js'
import { pseudoHash } from '../utils/pseudoTx.js'
import { i18nError } from '../i18n/messages.js'
import { parseReportText } from '../utils/reportParse.js'

const LABELS = {
  creator: '发起人',
  lab1: '实验室 1',
  lab2: '实验室 2',
  system: '系统 / Cron',
}
const LAB_POOL = ['lab1', 'lab2']
const labLabel = (id) => LABELS[id] || String(id || '—')
const money = (value) => Math.round(Number(value || 0) * 1e12) / 1e12
const RUNNING = [PHASE.AWAIT_SHIP, PHASE.AWAIT_RECEIVE, PHASE.AWAIT_REPORT]

function txHash(tag) {
  return pseudoHash(tag)
}

// 给历史预置案例补显示名：真链版 displayName 不认 'creator' / 'lab1' 这类演示 id。
function normalize(caseData) {
  return {
    ...caseData,
    labIds: LAB_POOL,
    drawnLabLabel: caseData.drawnLabId
      ? (caseData.drawnLabLabel || labLabel(caseData.drawnLabId))
      : (caseData.drawnLabLabel || null),
    events: (caseData.events || []).map((event) => ({
      ...event,
      actorLabel: event.actorLabel || labLabel(event.actorId),
    })),
  }
}

export function createInitialState(now = Date.now()) {
  const cases = {}
  Object.entries(seedCases()).forEach(([id, value]) => { cases[id] = normalize(value) })

  // 1 号主单：直接给成「待凑钱」，进页面就能点，不用先发起。
  cases[1] = {
    ...cases[1],
    phase: PHASE.FUNDING,
    phaseStartedAt: null,
    deadline: null,
    raisedEth: 0,
    funders: [],
    drawnLabId: null,
    drawnLabLabel: null,
    waitingDraw: false,
    timeoutFired: false,
    result: null,
    createdAt: now,
    fullFlow: true,
    events: [],
    eventIndex: 0,
  }
  cases[1].events = [{
    id: 'demo-seed-1',
    type: EVENT_TYPE.CASE_CREATED,
    actorId: 'creator',
    actorLabel: labLabel('creator'),
    detail: { key: 'detail.seedWait', vars: { subject: '大连海水', round: 1 } },
    at: now,
    txHash: txHash('demo-seed-1'),
    blockNumber: 1,
  }]
  cases[1].eventIndex = 1

  return {
    cases,
    labs: LAB_POOL.map((id, index) => ({
      id,
      address: id === 'lab1'
        ? '0x2222222222222222222222222222222222222222'
        : '0x3333333333333333333333333333333333333333',
      label: labLabel(id),
      tierMask: 15,
      effectiveBlock: 0,
      removedBlock: null,
      exists: true,
      index,
    })),
    labIds: LAB_POOL,
    walletConnected: true,
    identityId: 'creator',
    identityLabel: labLabel('creator'),
    chainLoading: false,
    chainError: null,
    isDemo: true,
    totalSettledEth: 0,
    nextCaseId: 8,
    eventCounter: 100,
  }
}

function makeEvents(entries, caseId, startCounter, now) {
  let counter = startCounter
  const added = entries.map(([type, actorId, text]) => {
    counter += 1
    return {
      id: `demo-${counter}-${type}`,
      type,
      actorId,
      actorLabel: labLabel(actorId),
      detail: text, // 纯字符串：EventFeed 的 formatDetail 会原样显示
      at: now,
      txHash: txHash(`demo-${counter}-${type}-${caseId}`),
      blockNumber: counter,
    }
  })
  return { added, counter }
}

// 一次性写 case 字段 + 追加事件，返回全新的 state（reducer 风格，方便订阅刷新）。
function commit(state, caseId, patch, entries, now) {
  const current = state.cases[caseId]
  const { added, counter } = makeEvents(entries || [], caseId, state.eventCounter || 0, now)
  const events = [...(current.events || []), ...added]
  return {
    ...state,
    eventCounter: counter,
    cases: {
      ...state.cases,
      [caseId]: { ...current, ...patch, events, eventIndex: events.length },
    },
  }
}

function settlementTotal(state, amount) {
  if (amount > MAX_PAYOUT_ETH + 1e-12) {
    throw i18nError('error.payoutCap', { amount: amount.toFixed(4), max: MAX_PAYOUT_ETH.toFixed(4) })
  }
  const total = money((state.totalSettledEth || 0) + amount)
  if (total > MAX_TOTAL_SETTLED_ETH + 1e-12) {
    throw i18nError('error.totalCap', { max: MAX_TOTAL_SETTLED_ETH.toFixed(4) })
  }
  return total
}

function refundFlows(caseData, slash) {
  const bounty = caseData.raisedEth || 0
  const flows = (caseData.funders || []).map((funder) => ({
    fromKey: 'flow.pool',
    from: '赏金池',
    to: funder.id,
    toLabel: funder.label || labLabel(funder.id),
    amountEth: money(funder.amountEth * 0.99),
    labelKey: 'flow.refundFee',
    label: '赏金扣 1% 抽成后原路退回',
  }))
  if (bounty > 0) {
    flows.push({
      fromKey: 'flow.pool',
      from: '赏金池',
      to: 'deployer',
      toLabel: '部署人',
      amountEth: money(bounty * 0.01),
      labelKey: 'flow.deployerFee',
      label: '部署人抽成 1%',
    })
  }
  if (slash && bounty > 0) {
    ;(caseData.funders || []).forEach((funder) => {
      const share = money((STAKE_ETH * funder.amountEth) / bounty)
      if (share > 0) {
        flows.push({
          fromKey: 'flow.stake',
          from: '押金',
          to: funder.id,
          toLabel: funder.label || labLabel(funder.id),
          amountEth: share,
          labelKey: 'flow.slash',
          label: '押金罚没分给出资人（按出资比例）',
        })
      }
    })
  }
  return flows
}

function refundResult(caseData, slash, reason) {
  return {
    type: 'refund',
    reason,
    titleKey: slash ? 'result.timeout' : 'result.noShip',
    title: slash ? '超时退款 · 押金已罚没' : '发起人未送达 · 赏金扣 1% 抽成后退回，不罚押金',
    flows: refundFlows(caseData, slash),
  }
}

function payoutResult(caseData) {
  return {
    type: 'payout',
    reason: 'report_submitted',
    titleKey: 'result.payout',
    title: '报告已提交 · 赏金已发放',
    flows: [
      {
        fromKey: 'flow.pool',
        from: '赏金池',
        to: caseData.drawnLabId,
        toLabel: caseData.drawnLabLabel || labLabel(caseData.drawnLabId),
        amountEth: money(caseData.raisedEth * 0.99),
        labelKey: 'flow.payoutToLab99',
        label: '赏金的 99% 打给中签实验室',
      },
      {
        fromKey: 'flow.pool',
        from: '赏金池',
        to: 'deployer',
        toLabel: '部署人',
        amountEth: money(caseData.raisedEth * 0.01),
        labelKey: 'flow.deployerFee',
        label: '部署人抽成 1%',
      },
    ],
  }
}

function createCase(state, action, now) {
  if (!state.walletConnected) throw i18nError('error.pickIdentity')
  const subject = String(action.subject || '').trim() || '大连海水'
  const tier = Number(action.tier ?? DEFAULT_TIER)
  const tierRow = TIERS.find((item) => item.tier === tier)
  if (!tierRow) throw i18nError('error.badTier')

  const id = state.nextCaseId
  const subjectHash = txHash(subject)
  const matched = Object.entries(SUBJECTS).find(([, value]) => value === subject)
  const subjectId = matched ? matched[0] : `sub-${subjectHash.slice(2, 14)}`
  const round = Object.values(state.cases).filter((item) => item.subject === subject).length + 1
  const fresh = {
    id,
    subject,
    subjectHash,
    subjectId,
    round,
    tier,
    targetEth: tierRow.amountEth,
    raisedEth: 0,
    stakeEth: STAKE_ETH,
    creatorId: state.identityId,
    funders: [],
    drawnLabId: null,
    drawnLabLabel: null,
    reportHash: null,
    report: null,
    phase: PHASE.FUNDING,
    phaseStartedAt: null,
    deadline: null,
    drawnAt: null,
    shippedAt: null,
    receivedAt: null,
    watchStartedAt: null,
    createdAt: now,
    events: [],
    eventIndex: 0,
    result: null,
    timeoutFired: false,
    fullFlow: true,
    waitingDraw: false,
    labIds: LAB_POOL,
    isDemo: true,
  }
  const withCase = { ...state, cases: { ...state.cases, [id]: fresh }, nextCaseId: id + 1 }
  return {
    state: commit(withCase, id, {}, [[
      EVENT_TYPE.CASE_CREATED,
      state.identityId,
      { key: 'detail.demoOpened', vars: { subject, round, amount: tierRow.amountEth.toFixed(4) } },
    ]], now),
    hash: txHash(`demo-create-${id}-${now}`),
  }
}

function fundCase(state, action, now) {
  const caseData = state.cases[action.caseId]
  if (!caseData) throw i18nError('error.noCase')
  if (caseData.phase !== PHASE.FUNDING) throw i18nError('error.notFunding')
  const amount = Number(action.amountEth || 0)
  if (!(amount > 0)) throw i18nError('error.fundPositive')

  // 对齐 CaseFunding.fund：msg.value > target - raised 就 revert（不允许超募）。
  const remaining = money(caseData.targetEth - caseData.raisedEth)
  if (amount > remaining + 1e-12) {
    throw i18nError('error.overFund', { amount: remaining.toFixed(4) })
  }

  const raised = money(caseData.raisedEth + amount)
  const funders = (caseData.funders || []).map((item) => ({ ...item }))
  const existing = funders.find((item) => item.id === state.identityId)
  if (existing) existing.amountEth = money(existing.amountEth + amount)
  else funders.push({ id: state.identityId, label: labLabel(state.identityId), amountEth: amount })

  const patch = { raisedEth: raised, funders }
  const entries = [[
    EVENT_TYPE.FUNDED,
    state.identityId,
    { key: 'detail.demoFunded', vars: { amount: amount.toFixed(4), raised: raised.toFixed(4), target: caseData.targetEth.toFixed(4) } },
  ]]

  if (raised >= caseData.targetEth - 1e-12) {
    // 模拟 Reactive 抽签：确定性伪随机，便于复现（真链是事件哈希+块号混合）。
    const lab = LAB_POOL[(caseData.id + funders.length) % LAB_POOL.length]
    Object.assign(patch, {
      raisedEth: caseData.targetEth,
      phase: PHASE.AWAIT_SHIP,
      phaseStartedAt: now,
      deadline: now + PHASE_DURATION_MS.AWAIT_SHIP,
      drawnAt: now,
      watchStartedAt: now,
      drawnLabId: lab,
      drawnLabLabel: labLabel(lab),
      waitingDraw: false,
    })
    entries.push([
      EVENT_TYPE.DRAWN,
      'system',
      { key: 'detail.demoDrawn', vars: { amount: caseData.targetEth.toFixed(4), lab: labLabel(lab) } },
    ])
  }

  return {
    state: commit(state, caseData.id, patch, entries, now),
    hash: txHash(`demo-fund-${caseData.id}-${funders.length}-${now}`),
  }
}

function markShipped(state, action, now) {
  const caseData = state.cases[action.caseId]
  if (!caseData) throw i18nError('error.noCase')
  if (caseData.phase !== PHASE.AWAIT_SHIP) throw i18nError('error.notShip')
  if (state.identityId !== caseData.creatorId) throw i18nError('error.notCreator')
  return {
    state: commit(state, caseData.id, {
      phase: PHASE.AWAIT_RECEIVE,
      phaseStartedAt: now,
      deadline: now + PHASE_DURATION_MS.AWAIT_RECEIVE,
      shippedAt: now,
    }, [[EVENT_TYPE.SHIPPED, caseData.creatorId, { key: 'detail.shippedNext' }]], now),
    hash: txHash(`demo-ship-${caseData.id}-${now}`),
  }
}

function confirmReceived(state, action, now) {
  const caseData = state.cases[action.caseId]
  if (!caseData) throw i18nError('error.noCase')
  if (caseData.phase !== PHASE.AWAIT_RECEIVE) throw i18nError('error.notReceive')
  if (state.identityId !== caseData.drawnLabId) throw i18nError('error.notLabReceive')
  return {
    state: commit(state, caseData.id, {
      phase: PHASE.AWAIT_REPORT,
      phaseStartedAt: now,
      deadline: now + PHASE_DURATION_MS.AWAIT_REPORT,
      receivedAt: now,
    }, [[EVENT_TYPE.RECEIVED, caseData.drawnLabId, { key: 'detail.receivedNext' }]], now),
    hash: txHash(`demo-receive-${caseData.id}-${now}`),
  }
}

function submitReport(state, action, now) {
  const caseData = state.cases[action.caseId]
  if (!caseData) throw i18nError('error.noCase')
  if (caseData.phase !== PHASE.AWAIT_REPORT) throw i18nError('error.notReport')
  if (state.identityId !== caseData.drawnLabId) throw i18nError('error.notLabReport')
  if (caseData.deadline && now > caseData.deadline) throw i18nError('error.reportLate')
  const hash = String(action.reportHash || '')
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) throw i18nError('error.badHash')

  const total = settlementTotal(state, caseData.raisedEth)
  // 模拟模式按新合约口径：全文与指纹一起写进 Record，报告卡/对比页用同一套解析器出表。
  // 页面在 demo 状态下会标注「模拟数据、伪哈希」，不冒充链上记录。
  const text = action.reportText ? String(action.reportText).trim() : ''
  const parsed = text ? parseReportText(text) : { items: [], conclusion: '' }
  const report = text
    ? {
        summary: '模拟模式 · 本地演示报告全文',
        items: parsed.items.map((row) => ({ ...row, standard: row.limit })),
        conclusion: parsed.conclusion,
        fullText: text,
        local: false,
        onChain: true,
      }
    : null

  const next = commit(state, caseData.id, {
    phase: PHASE.ENDED_SUCCESS,
    phaseStartedAt: null,
    deadline: null,
    reportHash: hash,
    report,
    result: payoutResult(caseData),
  }, [[
    EVENT_TYPE.REPORT_SUBMITTED,
    caseData.drawnLabId,
    { key: 'detail.demoReported', vars: { hash: hash.slice(0, 10), amount: money(caseData.raisedEth * 0.99).toFixed(6), lab: caseData.drawnLabLabel } },
  ]], now)
  return {
    state: { ...next, totalSettledEth: total },
    hash,
  }
}

export function applyAction(state, action, now = Date.now()) {
  const hash = txHash(`demo-${action.type}-${state.eventCounter}-${now}`)
  switch (action.type) {
    case 'CONNECT':
      return { state: { ...state, walletConnected: true, identityId: state.identityId || 'creator', identityLabel: labLabel(state.identityId || 'creator') }, hash }
    case 'DISCONNECT':
      return { state: { ...state, walletConnected: false }, hash }
    case 'SWITCH_IDENTITY': {
      const id = action.identityId
      if (!LABELS[id]) throw i18nError('error.unknownIdentity')
      return { state: { ...state, walletConnected: true, identityId: id, identityLabel: labLabel(id) }, hash }
    }
    case 'RESET':
      return { state: createInitialState(now), hash }
    case 'CREATE':
      return createCase(state, action, now)
    case 'FUND':
      return fundCase(state, action, now)
    case 'MARK_SHIPPED':
      return markShipped(state, action, now)
    case 'CONFIRM_RECEIVED':
      return confirmReceived(state, action, now)
    case 'SUBMIT_REPORT':
      return submitReport(state, action, now)
    default:
      return { state, hash }
  }
}

// 模拟 Cron tick：由 mockAdapter 每 250ms 调一次。
// 到点才结算；段②只推进不结算；30 分钟硬上限强制结算并「退订」（对齐 DrawReactive.MAX_WATCH）。
export function advanceTimeouts(state, now = Date.now()) {
  const cases = { ...state.cases }
  let eventCounter = state.eventCounter || 0
  let totalSettledEth = state.totalSettledEth || 0
  let changed = false

  Object.values(state.cases).forEach((caseData) => {
    if (!RUNNING.includes(caseData.phase)) return
    const hardCap = Boolean(caseData.watchStartedAt && now > caseData.watchStartedAt + MAX_WATCH_MS)
    const expired = Boolean(caseData.deadline && now > caseData.deadline)
    if (!hardCap && !expired) return

    // 段②正常超时：默认已接收，推进段③，不退款、不结算、不清待办。
    if (caseData.phase === PHASE.AWAIT_RECEIVE && !hardCap) {
      const receivedAt = caseData.deadline // 对齐合约：receivedAt = shippedAt + 2min = 原 deadline
      const entries = [[
        EVENT_TYPE.DEFAULT_RECEIVED,
        'system',
        { key: 'detail.defaultNext' },
      ]]
      const { added, counter } = makeEvents(entries, caseData.id, eventCounter, now)
      eventCounter = counter
      const events = [...caseData.events, ...added]
      cases[caseData.id] = {
        ...caseData,
        phase: PHASE.AWAIT_REPORT,
        phaseStartedAt: receivedAt,
        deadline: receivedAt + PHASE_DURATION_MS.AWAIT_REPORT,
        receivedAt,
        events,
        eventIndex: events.length,
      }
      changed = true
      return
    }

    // 段①超时 / 段③超时 / 硬上限：一次结算，同一个 tick 里划掉待办并退订。
    // 罚谁按「样品有没有送达」判（对齐 CaseLedger.onTimeout 用 shippedAt 自判）。
    const slash = Boolean(caseData.shippedAt) || caseData.phase === PHASE.AWAIT_REPORT
    const settleAmount = money(caseData.raisedEth + (slash ? STAKE_ETH : 0))
    if (
      settleAmount > MAX_PAYOUT_ETH + 1e-12 ||
      money(totalSettledEth + settleAmount) > MAX_TOTAL_SETTLED_ETH + 1e-12
    ) return // 模拟合约 revert：钱不动、状态不变

    totalSettledEth = money(totalSettledEth + settleAmount)
    const reason = hardCap ? 'watch_aborted' : (slash ? 'phase3_timeout' : 'phase1_timeout')
    const entries = [
      [EVENT_TYPE.TIMED_OUT, 'system', hardCap
        ? { key: 'detail.hardCap' }
        : { key: 'detail.cronTimeout' }],
      [EVENT_TYPE.REFUNDED, 'system', { key: 'detail.refunded', vars: { amount: `${money(caseData.raisedEth * 0.99).toFixed(6)} ETH` } }],
    ]
    if (slash) {
      entries.push([EVENT_TYPE.LAB_SLASHED, 'system', { key: 'detail.slashed', vars: { amount: `${STAKE_ETH.toFixed(4)} ETH` } }])
    }
    const { added, counter } = makeEvents(entries, caseData.id, eventCounter, now)
    eventCounter = counter
    const events = [...caseData.events, ...added]
    cases[caseData.id] = {
      ...caseData,
      phase: PHASE.ENDED_REFUND,
      phaseStartedAt: null,
      deadline: null,
      timeoutFired: true,
      result: refundResult(caseData, slash, reason),
      events,
      eventIndex: events.length,
    }
    changed = true
  })

  if (!changed) return state
  return { ...state, cases, eventCounter, totalSettledEth }
}
