// 真链适配器：读 Funding / Ledger，写操作由 MetaMask 签名。
// 页面上看到的 case 全部来自链上；没有预置案例、没有模拟交易、没有模拟 Cron。

import { formatEther, parseEther, getAddress, isHex } from 'viem'
import {
  isChainMode,
  FUNDING_ADDR,
  LEDGER_ADDR,
  CHAIN_ID,
  CHAIN_ID_HEX,
  ZERO_ADDRESS,
  ZERO_HASH,
  publicClient,
  getProvider,
  getWalletClient,
  fundingAbi,
  ledgerAbi,
  caseEventAbi,
} from './chainConfig.js'
import { PHASE } from '../mock/phases.js'
import { i18nError } from '../i18n/messages.js'
import { EVENT_TYPE } from '../mock/eventTemplates.js'
import { shortenAddress, formatEth } from '../utils/format.js'
import { syncChainClock } from './clock.js'

// 与 CaseLedger / DrawReactive 的窗口常量一致。倒计时和超时门禁都以链上时间戳为准，
// 不再用「本机时钟 + 前端写死时长」，避免本机时钟快几秒就提前显示 00:00。
const SHIP_WINDOW_MS = 2 * 60 * 1000
const RECEIVE_WINDOW_MS = 2 * 60 * 1000

const REPORT_KEY = (hash) => `convince-me:report:${String(hash).toLowerCase()}`

function readLocalReport(hash) {
  try {
    return window.localStorage.getItem(REPORT_KEY(hash)) || null
  } catch {
    return null
  }
}

function writeLocalReport(hash, text) {
  try {
    window.localStorage.setItem(REPORT_KEY(hash), text)
  } catch {
    // 浏览器禁用存储时不影响上链，只是全文不保留在本机。
  }
}

const num = (value) => (value === undefined || value === null ? 0 : Number(value))
const ether = (value) => Number(formatEther(value ?? 0n))
const addr = (value) => value || ZERO_ADDRESS
const sameAddr = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()
const isZeroAddr = (value) => sameAddr(value, ZERO_ADDRESS)
const isZeroHash = (value) => !value || String(value).toLowerCase() === ZERO_HASH

function labelFor(address, labIds) {
  if (!address || isZeroAddr(address)) return '—'
  const role = labIds[address]
  if (role === 'lab1') return '实验室 1'
  if (role === 'lab2') return '实验室 2'
  return shortenAddress(address)
}

function actorLabel(actorId, labIds) {
  if (!actorId || actorId === 'system') return '系统 / Cron'
  return labelFor(actorId, labIds)
}

let snapshot = {
  cases: {},
  labs: [],
  labIds: {},
  walletConnected: false,
  identityId: null,
  identityLabel: null,
  chainLoading: true,
  chainError: null,
}

const listeners = new Set()
let refreshPromise = null
let initialized = false
const blockTimeCache = new Map()

function notify() {
  listeners.forEach((listener) => listener(snapshot))
}

function patch(partial) {
  snapshot = { ...snapshot, ...partial }
  notify()
}

function setIdentity(address) {
  if (!address) {
    patch({ walletConnected: false, identityId: null, identityLabel: null })
    return
  }
  const checksummed = getAddress(address)
  patch({
    walletConnected: true,
    identityId: checksummed,
    identityLabel: labelFor(checksummed, snapshot.labIds),
  })
}

function friendlyError(error) {
  const text = String(error?.shortMessage || error?.message || error)
  if (text.includes('User rejected')) return { key: 'error.rejected' }
  if (text.includes('insufficient funds')) return { key: 'error.funds' }
  if (text.includes('does not exist') || text.includes('not found')) return { key: 'error.chain' }
  if (text.includes('pruned history')) return { key: 'error.pruned' }
  return { text: text.slice(0, 180) }
}

function derivePhase(f, r) {
  if (isZeroHash(r.reportHash)) {
    if (f.refunded || r.refunded) return PHASE.ENDED_REFUND
  } else {
    return PHASE.ENDED_SUCCESS
  }
  if (!f.funded) return PHASE.FUNDING
  if (isZeroAddr(r.lab)) return PHASE.FUNDING
  if (!r.shippedAt) return PHASE.AWAIT_SHIP
  if (!r.receivedAt) return PHASE.AWAIT_RECEIVE
  return PHASE.AWAIT_REPORT
}

function phaseStart(phase, f, r) {
  if (phase === PHASE.AWAIT_SHIP) return num(f.fundedAt) * 1000
  if (phase === PHASE.AWAIT_RECEIVE) return num(r.shippedAt) * 1000
  if (phase === PHASE.AWAIT_REPORT) return num(r.receivedAt) * 1000
  return null
}

// 当前段的链上绝对截止时刻（ms）。合约判定超时的依据就是这个值：
// 段① fundedAt + SHIP_WINDOW；段② shippedAt + RECEIVE_WINDOW；段③ r.deadline。
function phaseDeadline(phase, f, r) {
  if (phase === PHASE.AWAIT_SHIP) return num(f.fundedAt) * 1000 + SHIP_WINDOW_MS
  if (phase === PHASE.AWAIT_RECEIVE) return num(r.shippedAt) * 1000 + RECEIVE_WINDOW_MS
  if (phase === PHASE.AWAIT_REPORT) return num(r.deadline) * 1000 || null
  return null
}

function buildResult(f, r, funders, contributions, labIds, stakeEth) {
  if (f.paid) {
    return {
      type: 'payout',
      reason: 'report_submitted',
      titleKey: 'result.payout',
      title: '报告已提交 · 赏金已发放',
      flows: [{
        fromKey: 'flow.pool',
        from: '赏金池',
        to: addr(r.lab),
        toLabel: labelFor(r.lab, labIds),
        amountEth: ether(f.raised),
        labelKey: 'flow.payoutToLab',
        label: '赏金自动打给中签实验室',
      }],
    }
  }
  if (!f.refunded) return null

  const raised = ether(f.raised)
  const noLab = isZeroAddr(r.lab)
  // 段①：发起人还没点「已送达」（shippedAt == 0）就超时 → 全额退款、谁都不罚。
  // 与 CaseLedger.onTimeout 的口径一致：罚不罚只看 shippedAt，不看当前 phase。
  const noShip = !noLab && !num(r.shippedAt)
  const slash = !noLab && !noShip
  const flows = funders.map((funder, index) => ({
    fromKey: 'flow.pool',
    from: '赏金池',
    to: funder,
    toLabel: labelFor(funder, labIds),
    amountEth: ether(contributions[index]),
    labelKey: 'flow.refund',
    label: '赏金原路退回（按出资额）',
  }))
  if (slash && raised > 0) {
    funders.forEach((funder, index) => {
      const share = (stakeEth * ether(contributions[index])) / raised
      if (share > 0) {
        flows.push({
          fromKey: 'flow.stake',
          from: '押金',
          to: funder,
          toLabel: labelFor(funder, labIds),
          amountEth: share,
          labelKey: 'flow.slash',
          label: '押金罚没分给出资人（按出资比例）',
        })
      }
    })
  }
  return {
    type: 'refund',
    reason: noLab ? 'no_lab' : (noShip ? 'phase1_timeout' : 'phase3_timeout'),
    titleKey: noLab ? 'result.noLab' : (noShip ? 'result.noShip' : 'result.timeout'),
    title: noLab ? '无人接单 · 全额退款' : (noShip ? '发起人未送达 · 全额退款，谁都不罚' : '超时退款 · 押金已罚没'),
    flows,
  }
}

function mapCase(f, r, funders, contributions, labIds, stakeEth) {
  const phase = derivePhase(f, r)
  const reportHash = isZeroHash(r.reportHash) ? null : r.reportHash
  const localText = reportHash ? readLocalReport(reportHash) : null
  const report = localText
    ? {
        summary: '本地保存的报告全文（未上链，链上只存指纹）',
        items: [],
        conclusion: localText.slice(0, 160),
        fullText: localText,
        local: true,
      }
    : null
  const lab = addr(r.lab ?? r[2])
  const caseId = num(f.id)

  return {
    id: caseId,
    subject: f.subject || `验证标的 #${caseId}`,
    subjectHash: f.subjectHash,
    subjectId: `sub-${String(f.subjectHash).slice(2, 14)}`,
    round: 1,
    tier: num(f.tier),
    targetEth: ether(f.target),
    raisedEth: ether(f.raised),
    stakeEth,
    creatorId: addr(f.creator),
    creatorLabel: labelFor(f.creator, labIds),
    funders: funders.map((funder, index) => ({
      id: funder,
      label: labelFor(funder, labIds),
      amountEth: ether(contributions[index]),
    })),
    drawnLabId: isZeroAddr(lab) ? null : lab,
    drawnLabLabel: isZeroAddr(lab) ? null : labelFor(lab, labIds),
    reportHash,
    report,
    phase,
    phaseStartedAt: phaseStart(phase, f, r),
    // 优先用链上截止时刻做倒计时/门禁；mock 模式没有这个字段，仍走 phaseStartedAt + 写死时长。
    phaseDeadline: phaseDeadline(phase, f, r),
    deadline: num(r.deadline) * 1000 || null,
    drawnAt: num(r.drawnAt) * 1000 || null,
    createdAt: num(f.fundedAt) * 1000 || num(f.snapshotBlock) || 0,
    eventIndex: 0,
    events: [],
    result: buildResult(f, r, funders, contributions, labIds, stakeEth),
    timeoutFired: Boolean(f.refunded),
    fullFlow: true,
    waitingDraw: Boolean(f.funded && isZeroAddr(lab)),
    labIds: Object.keys(labIds),
    chainCase: true,
  }
}

function eventDetail(log, caseData, labIds) {
  const a = log.args
  switch (log.eventName) {
    case EVENT_TYPE.CASE_CREATED:
      return {
        key: 'detail.created',
        vars: { subject: caseData.subject, tier: num(a.tier), amount: formatEth(ether(a.target)) },
      }
    case EVENT_TYPE.FUNDED:
      return { key: 'detail.funded', vars: { amount: formatEth(ether(a.total)) } }
    case EVENT_TYPE.PAID:
      return { key: 'detail.paid', vars: { amount: formatEth(ether(a.amount)), lab: labelFor(a.lab, labIds) } }
    case EVENT_TYPE.REFUNDED:
      return { key: 'detail.refunded', vars: { amount: formatEth(ether(a.total)) } }
    case EVENT_TYPE.LAB_SLASHED:
      return { key: 'detail.slashed', vars: { amount: formatEth(ether(a.amount)) } }
    case EVENT_TYPE.DRAWN:
      return { key: 'detail.drawn', vars: { lab: labelFor(a.lab, labIds) } }
    case EVENT_TYPE.SHIPPED:
      return { key: 'detail.shipped' }
    case EVENT_TYPE.RECEIVED:
      return { key: a.defaulted ? 'detail.defaultReceived' : 'detail.received' }
    case EVENT_TYPE.REPORT_SUBMITTED:
      return { key: 'detail.reported', vars: { hash: String(a.reportHash).slice(0, 10) } }
    case EVENT_TYPE.TIMED_OUT:
      return { key: 'detail.timedOut' }
    case EVENT_TYPE.NO_LAB_REFUND:
      return { key: 'detail.noLab' }
    default:
      return log.eventName
  }
}

function eventActor(log, caseData) {
  switch (log.eventName) {
    case EVENT_TYPE.CASE_CREATED:
    case EVENT_TYPE.SHIPPED:
      return caseData.creatorId
    case EVENT_TYPE.RECEIVED:
      return log.args.defaulted ? 'system' : caseData.drawnLabId
    case EVENT_TYPE.REPORT_SUBMITTED:
      return caseData.drawnLabId
    default:
      return 'system'
  }
}

async function blockTimestamp(blockNumber) {
  if (blockTimeCache.has(blockNumber)) return blockTimeCache.get(blockNumber)
  try {
    const block = await publicClient.getBlock({ blockNumber })
    const value = num(block.timestamp) * 1000
    blockTimeCache.set(blockNumber, value)
    return value
  } catch {
    return 0
  }
}

export async function refresh() {
  if (!isChainMode) return snapshot
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    try {
      const [nextId, labLength, stakeAmount, latest, latestBlock] = await Promise.all([
        publicClient.readContract({ address: FUNDING_ADDR, abi: fundingAbi, functionName: 'nextCaseId' }),
        publicClient.readContract({ address: LEDGER_ADDR, abi: ledgerAbi, functionName: 'labLength' }),
        publicClient.readContract({ address: FUNDING_ADDR, abi: fundingAbi, functionName: 'stakeAmount' }),
        publicClient.getBlockNumber(),
        publicClient.getBlock(),
      ])
      // 用最新块的打包时刻校准本机时钟：倒计时和「是否已超时」都按链上时间走。
      syncChainClock(num(latestBlock.timestamp) * 1000)

      const labRows = await Promise.all(
        Array.from({ length: num(labLength) }, (_, index) =>
          publicClient.readContract({ address: LEDGER_ADDR, abi: ledgerAbi, functionName: 'labAt', args: [BigInt(index)] }),
        ),
      )
      const labIds = {}
      const labs = labRows.map((row, index) => {
        const key = addr(row.lab)
        const label = index === 0 ? 'lab1' : index === 1 ? 'lab2' : `lab${index + 1}`
        labIds[key] = label
        return {
          address: key,
          label: index < 2 ? `实验室 ${index + 1}` : `实验室 ${index + 1}`,
          tierMask: num(row.tierMask),
          effectiveBlock: num(row.effectiveBlock),
          removedBlock: num(row.removedBlock),
          exists: Boolean(row.exists),
        }
      })

      const ids = Array.from({ length: Math.max(0, num(nextId) - 1) }, (_, index) => index + 1)
      const rawCases = await Promise.all(ids.map(async (id) => {
        const caseId = BigInt(id)
        const [f, r, funders] = await Promise.all([
          publicClient.readContract({ address: FUNDING_ADDR, abi: fundingAbi, functionName: 'getCase', args: [caseId] }),
          publicClient.readContract({ address: LEDGER_ADDR, abi: ledgerAbi, functionName: 'getRecord', args: [caseId] }),
          publicClient.readContract({ address: FUNDING_ADDR, abi: fundingAbi, functionName: 'fundersOf', args: [caseId] }),
        ])
        const contributions = await Promise.all(funders.map((funder) =>
          publicClient.readContract({
            address: FUNDING_ADDR,
            abi: fundingAbi,
            functionName: 'contribution',
            args: [caseId, funder],
          }),
        ))
        return { f, r, funders, contributions }
      }))

      const casesById = {}
      rawCases.forEach(({ f, r, funders, contributions }) => {
        const mapped = mapCase(f, r, funders, contributions, labIds, ether(stakeAmount))
        casesById[mapped.id] = mapped
      })

      // 同一标的的多轮排序，给出「第几轮」。
      const rounds = {}
      Object.values(casesById)
        .sort((a, b) => a.id - b.id)
        .forEach((item) => {
          rounds[item.subjectId] = (rounds[item.subjectId] || 0) + 1
          item.round = rounds[item.subjectId]
        })

      // 公共 RPC 只保留近期日志；演示中的新 case 都在窗口内。
      const fromBlock = latest > 10000n ? latest - 10000n : 0n
      let logs = []
      try {
        logs = await publicClient.getContractEvents({
          address: [FUNDING_ADDR, LEDGER_ADDR],
          abi: caseEventAbi,
          fromBlock,
        })
      } catch {
        logs = []
      }
      const times = await Promise.all(
        [...new Set(logs.map((log) => log.blockNumber))].map((blockNumber) => blockTimestamp(blockNumber)),
      )
      const timeByBlock = new Map(
        [...new Set(logs.map((log) => log.blockNumber))].map((blockNumber, index) => [blockNumber, times[index]]),
      )

      logs.forEach((log) => {
        const caseId = num(log.args.caseId)
        const caseData = casesById[caseId]
        if (!caseData) return
        const type = log.eventName === EVENT_TYPE.RECEIVED && log.args.defaulted
          ? EVENT_TYPE.DEFAULT_RECEIVED
          : log.eventName
        caseData.events.push({
          id: `${log.transactionHash}-${log.logIndex}`,
          type,
          actorId: eventActor(log, caseData),
          actorLabel: actorLabel(eventActor(log, caseData), labIds),
          detail: eventDetail(log, caseData, labIds),
          at: timeByBlock.get(log.blockNumber) || 0,
          txHash: log.transactionHash,
          blockNumber: num(log.blockNumber),
          labAddress: log.args?.lab ? addr(log.args.lab) : null,
        })
      })
      Object.values(casesById).forEach((item) => {
        item.events.sort((a, b) => a.blockNumber - b.blockNumber)
        item.eventIndex = item.events.length
        const created = item.events.find((event) => event.type === EVENT_TYPE.CASE_CREATED)
        if (created?.at) item.createdAt = created.at
        if (!item.drawnLabId) {
          const drawn = item.events.find((event) => event.labAddress && !isZeroAddr(event.labAddress))
          if (drawn) {
            item.drawnLabId = drawn.labAddress
            item.drawnLabLabel = labelFor(drawn.labAddress, labIds)
          }
        }
      })

      patch({
        cases: casesById,
        labs,
        labIds,
        chainLoading: false,
        chainError: null,
        identityLabel: snapshot.identityId ? labelFor(snapshot.identityId, labIds) : null,
      })
    } catch (error) {
      patch({ chainLoading: false, chainError: friendlyError(error) })
    } finally {
      refreshPromise = null
    }
    return snapshot
  })()

  return refreshPromise
}

export async function connect() {
  if (!isChainMode) throw i18nError('error.notChain')
  const provider = getProvider()
  if (!provider) throw i18nError('error.noMetaMask')

  const accounts = await provider.request({ method: 'eth_requestAccounts' })
  if (!accounts?.length) throw i18nError('error.noAccount')
  const chainId = await provider.request({ method: 'eth_chainId' })
  if (Number(chainId) !== CHAIN_ID) {
    try {
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN_ID_HEX }] })
    } catch (error) {
      throw i18nError('error.wrongChain', { id: CHAIN_ID })
    }
  }
  setIdentity(accounts[0])
  await refresh()
  return snapshot
}

export function disconnect() {
  setIdentity(null)
  return snapshot
}

export async function dispatch(action) {
  if (!isChainMode) throw i18nError('error.notRealChain')
  if (!snapshot.identityId) throw i18nError('error.connectFirst')
  const wallet = getWalletClient()
  const account = snapshot.identityId
  let hash

  switch (action.type) {
    case 'CREATE': {
      if (!action.subject?.trim()) throw i18nError('error.needSubject')
      hash = await wallet.writeContract({
        address: FUNDING_ADDR,
        abi: fundingAbi,
        functionName: 'createCase',
        args: [action.subject.trim(), Number(action.tier ?? 2)],
        account,
      })
      break
    }
    case 'FUND': {
      const value = parseEther(String(action.amountEth || 0))
      if (value <= 0n) throw i18nError('error.fundPositive')
      hash = await wallet.writeContract({
        address: FUNDING_ADDR,
        abi: fundingAbi,
        functionName: 'fund',
        args: [BigInt(action.caseId)],
        value,
        account,
      })
      break
    }
    case 'MARK_SHIPPED': {
      hash = await wallet.writeContract({
        address: LEDGER_ADDR,
        abi: ledgerAbi,
        functionName: 'markShipped',
        args: [BigInt(action.caseId)],
        account,
      })
      break
    }
    case 'CONFIRM_RECEIVED': {
      hash = await wallet.writeContract({
        address: LEDGER_ADDR,
        abi: ledgerAbi,
        functionName: 'confirmReceived',
        args: [BigInt(action.caseId)],
        account,
      })
      break
    }
    case 'SUBMIT_REPORT': {
      const reportHash = action.reportHash
      if (!isHex(reportHash, { size: 32 })) {
        throw i18nError('error.badHash')
      }
      if (action.reportText) writeLocalReport(reportHash, action.reportText)
      hash = await wallet.writeContract({
        address: LEDGER_ADDR,
        abi: ledgerAbi,
        functionName: 'submitReport',
        args: [BigInt(action.caseId), reportHash],
        account,
      })
      break
    }
    default:
      throw i18nError('error.badAction', { type: action.type })
  }

  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status === 'reverted') throw new Error('TX_REVERTED')
  await refresh()
  return { hash, receipt }
}

function handleAccountsChanged(accounts) {
  setIdentity(accounts?.[0] || null)
  refresh()
}

function handleChainChanged(chainId) {
  if (Number(chainId) !== CHAIN_ID) {
    patch({ chainError: { key: 'error.wrongChain', vars: { id: CHAIN_ID } } })
  } else {
    patch({ chainError: null })
    refresh()
  }
}

export async function init() {
  if (initialized) return snapshot
  initialized = true
  if (!isChainMode) {
    patch({ chainLoading: false, chainError: { key: 'error.notChain' } })
    return snapshot
  }
  const provider = getProvider()
  if (provider) {
    provider.on?.('accountsChanged', handleAccountsChanged)
    provider.on?.('chainChanged', handleChainChanged)
    try {
      const accounts = await provider.request({ method: 'eth_accounts' })
      if (accounts?.length) setIdentity(accounts[0])
    } catch {
      // 未授权时保持展示态。
    }
  }
  await refresh()
  return snapshot
}

export function getSnapshot() {
  return snapshot
}

export function getIdentity() {
  return snapshot.identityId
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
