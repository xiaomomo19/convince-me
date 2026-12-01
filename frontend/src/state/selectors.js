import { keccak256, toHex } from 'viem'
import { PHASE, PHASE_META } from '../mock/phases.js'
import { PHASE_DURATION_MS, FUND_AMOUNTS } from '../mock/demoConfig.js'
import { VIEW, ACTIVITY_FILTER } from './demoReducer.js'
import { formatEth } from '../utils/format.js'
import { parseReportText } from '../utils/reportParse.js'
import { builtinReportByHash } from '../mock/builtinReports.js'
import { EVENT_META } from '../mock/eventTemplates.js'
import { chainNow } from '../services/clock.js'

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


// 当前段的截止时刻（ms）：真链模式用合约时间戳算出的 phaseDeadline；
// mock 模式没有该字段，退回「起点 + 前端写死时长」。这样倒计时和超时门禁口径一致。
export function phaseDeadlineMs(caseData) {
  if (!caseData) return null
  if (caseData.phaseDeadline) return caseData.phaseDeadline
  const { phase, phaseStartedAt } = caseData
  const duration = PHASE_DURATION_MS[phase]
  if (!duration || !phaseStartedAt) return null
  return phaseStartedAt + duration
}

export function remainingMs(caseData, now = chainNow()) {
  const deadline = phaseDeadlineMs(caseData)
  if (!deadline) return null
  return Math.max(0, deadline - now)
}

// 真链模式下第③段是否已经真的超时（按链上时间 + 链上 deadline 判断）。
// 前端据此在提交前拦住，避免用户白签一笔注定 revert 的交易。
export function isReportExpired(caseData, now = chainNow()) {
  if (!caseData || caseData.phase !== PHASE.AWAIT_REPORT) return false
  const deadline = phaseDeadlineMs(caseData)
  if (!deadline) return false
  return now > deadline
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
  if (phase === PHASE.AWAIT_REPORT && role === 'drawnLab' && !isReportExpired(caseData)) {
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
  if (phase === PHASE.AWAIT_REPORT && role === 'drawnLab') {
    return isReportExpired(caseData) ? 'idle.expired' : ''
  }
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

// 工作台第三张卡：按当前身份换口径。实验室看「我赚到的赏金」，
// 其他人看「我出资的金额」。两者都来自链上真实 case 数据，未连钱包时回退到全站累计赏金。
export function myLedgerStats(state) {
  const all = Object.values(state.cases)
  const id = state.identityId
  // 实验室身份：身份标签是「实验室 N」，或任一 case 的实验室名单里有当前地址。
  // 标签是真链/mock 共用的中文硬编码，不随界面语言变，英文界面同样命中。
  const isLab = String(state.identityLabel || '').startsWith('实验室') ||
    all.some((item) => (item.labIds || []).some((address) => same(address, id)))

  if (isLab) {
    // 只有中签且成功结算的单子才算赚到；金额取结算时实际打给实验室的那笔。
    const earned = all.reduce((sum, item) => {
      if (item.phase !== PHASE.ENDED_SUCCESS || !same(item.drawnLabId, id)) return sum
      const paid = item.result?.flows?.[0]?.amountEth
      return sum + Number(paid ?? item.raisedEth ?? 0)
    }, 0)
    return { isLab: true, amountEth: Number(earned.toFixed(4)), labelKey: 'home.statEarned' }
  }

  // 我出资的金额：所有 case 里我出的钱累加（含自己发起时自筹的那份）。
  const contributed = all.reduce((sum, item) =>
    sum + (item.funders || []).reduce((inner, funder) =>
      inner + (same(funder.id, id) ? Number(funder.amountEth || 0) : 0), 0), 0)
  return { isLab: false, amountEth: Number(contributed.toFixed(4)), labelKey: 'home.statContributed' }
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

export function isAwaitingDraw(caseData) {
  if (!caseData || caseData.phase !== PHASE.FUNDING) return false
  if (caseData.waitingDraw) return true
  const target = Number(caseData.targetEth) || 0
  const raised = Number(caseData.raisedEth) || 0
  return target > 0 && raised >= target - 1e-9
}

export function caseStatusLabel(caseData) {
  if (isAwaitingDraw(caseData)) return { key: 'status.DRAWING', tone: 'draw' }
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
  const rounds = Object.values(state.cases)
    .filter((item) => item.subjectId === subjectId)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || Number(a.id) - Number(b.id))
  const storedRounds = new Set(rounds.map((item) => item.round || 1))
  const keepStored = storedRounds.size === rounds.length
  return rounds.map((item, index) => (keepStored ? item : { ...item, round: index + 1 }))
}

// 报告中心按活动（同一标的）收成一张卡。卡上只预览最近三轮，最新的在前。
export function reportActivities(state) {
  const groups = new Map()
  Object.values(state.cases).forEach((item) => {
    const key = item.subjectId || `case-${item.id}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  })
  return [...groups.entries()]
    .map(([key, items]) => {
      const sample = items[0]
      const rounds = sample.subjectId
        ? subjectRounds(state, sample.subjectId)
        : [...items]
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || Number(a.id) - Number(b.id))
          .map((item, index) => ({ ...item, round: item.round || index + 1 }))
      const reported = rounds.filter((item) => item.phase === PHASE.ENDED_SUCCESS && item.reportHash)
      if (!reported.length) return null
      const latest = rounds[rounds.length - 1]
      const newestFirst = [...rounds].reverse()
      return {
        key,
        subject: latest.subject,
        openCaseId: latest.id,
        latestAt: latest.createdAt || 0,
        rounds: newestFirst,
        preview: newestFirst.slice(0, 3),
        reportCount: reported.length,
      }
    })
    .filter(Boolean)
    .sort((a, b) => (b.latestAt - a.latestAt) || (b.openCaseId - a.openCaseId))
}

export function subjectReports(state, subjectId) {
  return subjectRounds(state, subjectId).filter((item) => item.phase === PHASE.ENDED_SUCCESS && item.reportHash)
}

function reportBody(report, hash) {
  const stored = (report?.items || []).filter((item) => item?.name)
  if (stored.length) {
    return {
      items: stored.map((item) => ({
        name: item.name,
        limit: item.standard || item.limit || '',
        result: item.result || '',
        pass: Boolean(item.pass),
        verdict: item.verdict || (item.pass ? '符合' : '超标'),
      })),
      conclusion: report?.conclusion || '',
    }
  }
  const text = report?.fullText || builtinReportByHash(hash) || ''
  const parsed = parseReportText(text)
  const rawConclusion = report?.conclusion || ''
  const conclusion = parsed.conclusion || (rawConclusion.includes('═') ? '' : rawConclusion)
  return { items: parsed.items, conclusion }
}

function rowFlag(left, right) {
  if (!left || !right) return 'missing'
  if (left.pass !== right.pass) return 'verdict'
  if (left.result !== right.result || left.verdict !== right.verdict) return 'value'
  return 'same'
}

// 两份报告 VS：优先对检测结果和结论。没有检测项时不拿指纹说明充数。
export function compareReports(state, ids) {
  const picked = (ids || []).map((id) => state.cases[id]).filter((item) => item && item.reportHash)
  if (picked.length < 2) return null
  const [left, right] = picked
  const leftBody = reportBody(left.report, left.reportHash)
  const rightBody = reportBody(right.report, right.reportHash)
  const names = []
  ;[...leftBody.items, ...rightBody.items].forEach((row) => {
    if (!names.includes(row.name)) names.push(row.name)
  })
  const rows = names.map((name) => {
    const a = leftBody.items.find((item) => item.name === name)
    const b = rightBody.items.find((item) => item.name === name)
    const flag = rowFlag(a, b)
    return { name, left: a, right: b, flag, same: flag === 'same' }
  })
  const conflicts = rows.filter((row) => !row.same).length
  const hashSame = left.reportHash.toLowerCase() === right.reportHash.toLowerCase()
  const leftConclusion = leftBody.conclusion
  const rightConclusion = rightBody.conclusion
  const conclusionSame = Boolean(leftConclusion && rightConclusion && leftConclusion === rightConclusion)
  return {
    left,
    right,
    rows,
    conflicts,
    hashSame,
    byHash: rows.length === 0,
    leftConclusion,
    rightConclusion,
    conclusionSame,
    consistent: rows.length ? (conflicts === 0 && conclusionSame) : hashSame,
  }
}

export { VIEW }
