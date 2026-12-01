import { keccak256, toHex } from 'viem'
import { PHASE, PHASE_META } from '../mock/phases.js'
import { PHASE_DURATION_MS, FUND_AMOUNTS } from '../mock/demoConfig.js'
import { VIEW, ACTIVITY_FILTER } from './demoReducer.js'
import { formatEth } from '../utils/format.js'
import { EVENT_META } from '../mock/eventTemplates.js'

const same = (a, b) => Boolean(a && b) && String(a).toLowerCase() === String(b).toLowerCase()

// 当前身份在某一单里的角色。真链版身份是钱包地址，实验室地址来自链上。
export function roleInCase(caseData, identityId) {
  if (!caseData || !identityId) return 'observer'
  if (same(identityId, caseData.creatorId)) return 'creator'
  if (caseData.drawnLabId && same(identityId, caseData.drawnLabId)) return 'drawnLab'
  if ((caseData.labIds || []).some((address) => same(identityId, address))) return 'otherLab'
  return 'observer'
}

export function currentRole(state) {
  return roleInCase(state.cases[state.activeCaseId], state.identityId)
}


export function remainingMs(caseData, now = Date.now()) {
  const { phase, phaseStartedAt } = caseData
  const duration = PHASE_DURATION_MS[phase]
  if (!duration || !phaseStartedAt) return null
  return Math.max(0, phaseStartedAt + duration - now)
}

// 按钮权限矩阵：只返回当前身份能点的动作；合约还会再兜底校验一次。
export function availableActions(state, caseData) {
  if (!caseData) return []
  if (!state.walletConnected) return []
  const role = roleInCase(caseData, state.identityId)
  const { phase, raisedEth, targetEth } = caseData
  const actions = []

  if (phase === PHASE.FUNDING && !caseData.waitingDraw && raisedEth < targetEth - 1e-9) {
    const labelKey = role === 'creator' ? 'action.fundSelf' : 'action.fundJoin'
    // 对齐 CaseFunding.fund：不允许超募，所以只露出「不会超过剩余额度」的按钮。
    const remaining = Math.round((targetEth - raisedEth) * 1e12) / 1e12
    const allowed = FUND_AMOUNTS.filter((amountEth) => amountEth <= remaining + 1e-12)
    allowed.forEach((amountEth) => {
      actions.push({
        type: 'FUND',
        labelKey,
        labelVars: { amount: formatEth(amountEth) },
        amountEth,
        variant: 'secondary',
      })
    })
    // 剩余额度不在预设两档里时，补一个「刚好凑满」，避免用户卡在凑不满的死角。
    if (!allowed.some((amountEth) => Math.abs(amountEth - remaining) < 1e-12)) {
      actions.push({
        type: 'FUND',
        labelKey,
        labelVars: { amount: formatEth(remaining) },
        amountEth: remaining,
        variant: 'primary',
      })
    }
  }
  if (phase === PHASE.AWAIT_SHIP && role === 'creator') {
    actions.push({ type: 'MARK_SHIPPED', labelKey: 'action.shipped', variant: 'primary' })
  }
  if (phase === PHASE.AWAIT_RECEIVE && role === 'drawnLab') {
    actions.push({ type: 'CONFIRM_RECEIVED', labelKey: 'action.received', variant: 'primary' })
  }
  if (phase === PHASE.AWAIT_REPORT && role === 'drawnLab') {
    actions.push({ type: 'SUBMIT_REPORT', labelKey: 'action.submit', variant: 'primary', needHash: true })
  }
  return actions
}

export function idleReason(state, caseData) {
  if (!caseData) return ''
  if (!state.walletConnected) return 'idle.connect'
  const role = roleInCase(caseData, state.identityId)
  const { phase } = caseData
  if (phase === PHASE.FUNDING) {
    if (caseData.waitingDraw) return 'idle.drawing'
    return caseData.raisedEth >= caseData.targetEth - 1e-9 ? 'idle.full' : ''
  }
  if (phase === PHASE.AWAIT_SHIP && role !== 'creator') return 'idle.waitShip'
  if (phase === PHASE.AWAIT_RECEIVE && role === 'drawnLab') return ''
  if (phase === PHASE.AWAIT_RECEIVE) return 'idle.waitReceive'
  if (phase === PHASE.AWAIT_REPORT && role === 'drawnLab') return ''
  if (phase === PHASE.AWAIT_REPORT) return 'idle.waitReport'
  if (phase === PHASE.ENDED_SUCCESS || phase === PHASE.ENDED_REFUND) return 'idle.ended'
  return ''
}

export function myCases(state) {
  const id = state.identityId
  return Object.values(state.cases)
    .filter((item) =>
      same(item.creatorId, id) ||
      same(item.drawnLabId, id) ||
      item.funders.some((funder) => same(funder.id, id)),
    )
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function myCaseGroups(state) {
  const id = state.identityId
  const all = myCases(state)
  return {
    created: all.filter((item) => same(item.creatorId, id)),
    joined: all.filter((item) => !same(item.creatorId, id)),
  }
}

export function activityCases(state) {
  return Object.values(state.cases)
    .filter((item) =>
      item.phase === PHASE.FUNDING ||
      item.phase === PHASE.AWAIT_SHIP ||
      item.phase === PHASE.AWAIT_RECEIVE ||
      item.phase === PHASE.AWAIT_REPORT,
    )
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function filteredActivityCases(state) {
  const all = Object.values(state.cases).sort((a, b) => b.createdAt - a.createdAt)
  const filter = state.activityFilter || ACTIVITY_FILTER.ALL
  if (filter === ACTIVITY_FILTER.FUNDING) return all.filter((item) => item.phase === PHASE.FUNDING)
  if (filter === ACTIVITY_FILTER.ONGOING) {
    return all.filter((item) =>
      item.phase === PHASE.AWAIT_SHIP ||
      item.phase === PHASE.AWAIT_RECEIVE ||
      item.phase === PHASE.AWAIT_REPORT,
    )
  }
  if (filter === ACTIVITY_FILTER.ENDED) {
    return all.filter((item) => item.phase === PHASE.ENDED_SUCCESS || item.phase === PHASE.ENDED_REFUND)
  }
  return all
}

export function globalStats(state) {
  const all = Object.values(state.cases)
  const completed = all.filter((item) => item.phase === PHASE.ENDED_SUCCESS).length
  const totalBounty = all.reduce((sum, item) => sum + Number(item.targetEth || 0), 0)
  return {
    totalCases: all.length,
    completed,
    totalBountyEth: Number(totalBounty.toFixed(4)),
  }
}

// 报告中心：链上 reportHash 非空才算交过报告；全文是另一回事。
export function reportCases(state) {
  return Object.values(state.cases)
    .filter((item) => item.phase === PHASE.ENDED_SUCCESS && item.reportHash)
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function phaseStatuses(caseData, timelinePhases) {
  const currentIndex = caseData.phase === PHASE.ENDED_SUCCESS || caseData.phase === PHASE.ENDED_REFUND
    ? timelinePhases.length
    : timelinePhases.indexOf(caseData.phase)
  return timelinePhases.map((phase, index) => ({
    phase,
    status: index < currentIndex ? 'done' : index === currentIndex ? 'active' : 'pending',
    meta: PHASE_META[phase],
  }))
}

// 验证中心：标的指纹用 keccak256 真算一遍；事件哈希是链上交易哈希，给浏览器链接核对。
export function verifyLookup(state, rawQuery) {
  const query = String(rawQuery || '').trim().toLowerCase()
  if (!query) return null

  const cases = Object.values(state.cases)
  const caseData = /^\d+$/.test(query)
    ? cases.find((item) => String(item.id) === query) || null
    : cases.find((item) =>
      item.events.some((event) => event.txHash.toLowerCase().includes(query)) ||
      item.subjectHash.toLowerCase().includes(query) ||
      (item.reportHash || '').toLowerCase().includes(query),
    ) || null
  if (!caseData) return null

  const checks = caseData.events.map((event) => ({
    id: event.id,
    type: event.type,
    label: EVENT_META[event.type]?.label || event.type,
    desc: EVENT_META[event.type]?.desc || '',
    detail: event.detail,
    actorId: event.actorId,
    actorLabel: event.actorLabel,
    at: event.at,
    shownHash: event.txHash,
    recalculatedHash: event.txHash,
    ok: /^0x[0-9a-f]{64}$/i.test(event.txHash),
    // 模拟模式的 txHash 是本地伪哈希，不能拼成真实浏览器链接（点了是死链）。
    explorer: state.isDemo ? null : `https://sepolia.etherscan.io/tx/${event.txHash}`,
  }))

  const recalculatedSubject = keccak256(toHex(caseData.subject))
  return {
    caseData,
    checks,
    subjectCheck: {
      shownHash: caseData.subjectHash,
      recalculatedHash: recalculatedSubject,
      ok: recalculatedSubject.toLowerCase() === caseData.subjectHash.toLowerCase(),
    },
    matched: checks.length + 1,
    passed: checks.filter((item) => item.ok).length +
      (recalculatedSubject.toLowerCase() === caseData.subjectHash.toLowerCase() ? 1 : 0),
  }
}

export function caseStatusLabel(caseData) {
  const map = {
    [PHASE.DRAFT]: { key: 'status.DRAFT', tone: 'neutral' },
    [PHASE.FUNDING]: { key: 'status.FUNDING', tone: 'info' },
    [PHASE.AWAIT_SHIP]: { key: 'status.AWAIT_SHIP', tone: 'info' },
    [PHASE.AWAIT_RECEIVE]: { key: 'status.AWAIT_RECEIVE', tone: 'info' },
    [PHASE.AWAIT_REPORT]: { key: 'status.AWAIT_REPORT', tone: 'warn' },
    [PHASE.ENDED_SUCCESS]: { key: 'status.ENDED_SUCCESS', tone: 'good' },
    [PHASE.ENDED_REFUND]: { key: 'status.ENDED_REFUND', tone: 'bad' },
  }
  return map[caseData.phase] || { text: caseData.phase, tone: 'neutral' }
}

export function subjectRounds(state, subjectId) {
  if (!subjectId) return []
  return Object.values(state.cases)
    .filter((item) => item.subjectId === subjectId)
    .sort((a, b) => (a.round || 1) - (b.round || 1))
}

export function subjectReports(state, subjectId) {
  return subjectRounds(state, subjectId).filter((item) => item.phase === PHASE.ENDED_SUCCESS && item.reportHash)
}

// 两份报告 VS：有本地全文时逐项对齐；没有全文时按链上指纹对照，不编造检测项。
export function compareReports(state, ids) {
  const picked = (ids || []).map((id) => state.cases[id]).filter((item) => item && item.reportHash)
  if (picked.length < 2) return null
  const [left, right] = picked
  const leftItems = left.report?.items || []
  const rightItems = right.report?.items || []
  const names = []
  ;[...leftItems, ...rightItems].forEach((row) => {
    if (!names.includes(row.name)) names.push(row.name)
  })
  const rows = names.map((name) => {
    const a = leftItems.find((item) => item.name === name)
    const b = rightItems.find((item) => item.name === name)
    const rowSame = Boolean(a && b && a.result === b.result && a.pass === b.pass)
    return { name, left: a, right: b, same: rowSame }
  })
  const conflicts = rows.filter((row) => !row.same).length
  const hashSame = left.reportHash.toLowerCase() === right.reportHash.toLowerCase()
  return {
    left,
    right,
    rows,
    conflicts,
    hashSame,
    byHash: rows.length === 0,
    consistent: rows.length ? (conflicts === 0 && left.report?.conclusion === right.report?.conclusion) : hashSame,
  }
}

export { VIEW }
