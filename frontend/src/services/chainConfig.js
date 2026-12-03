// 真链配置：地址 / RPC / ABI / client。
// 地址来自项目根目录 .env（2026-11-30 重新部署那套），RPC 沿用 publicnode，未改。
// 私钥永远不进前端，只由 MetaMask 签名。

import { createPublicClient, createWalletClient, custom, http, parseAbi } from 'viem'
import { sepolia } from 'viem/chains'
import { DATASOURCE } from './runtimeConfig.js'
import { i18nError } from '../i18n/messages.js'

const env = import.meta.env || {}

export { DATASOURCE }
export const FUNDING_ADDR = env.VITE_FUNDING_ADDR || ''
export const LEDGER_ADDR = env.VITE_LEDGER_ADDR || ''
export const RPC_URL = env.VITE_SEPOLIA_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'
export const CHAIN_ID = 11155111
export const CHAIN_ID_HEX = '0xaa36a7'

export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
export const ZERO_HASH = '0x0000000000000000000000000000000000000000000000000000000000000000'

export const fundingAbi = parseAbi([
  'function nextCaseId() view returns (uint256)',
  // Case 是 struct：用双括号声明为单个 tuple，viem 才会返回带字段名的对象。
  // 写成平铺的 12 个返回值会把 subjectHash 误当成 string 的偏移量去解码，直接抛 safe integer 错误。
  'function getCase(uint256 caseId_) view returns ((uint256 id, address creator, bytes32 subjectHash, string subject, uint8 tier, uint256 target, uint256 raised, uint256 snapshotBlock, uint256 fundedAt, bool funded, bool paid, bool refunded))',
  'function fundersOf(uint256 caseId_) view returns (address[])',
  'function contribution(uint256 caseId_, address funder_) view returns (uint256)',
  'function tierTarget(uint8 tier_) view returns (uint256)',
  'function stakeAmount() view returns (uint256)',
  'function MIN_STAKE() view returns (uint256)',
  'function SLASH_AMOUNT() view returns (uint256)',
  // 实验室押金余额：public mapping 自动生成的 getter，用来判断「还有没有实验室能接单」。
  'function stakes(address lab_) view returns (uint256)',
  'function createCase(string subject_, uint8 tier_) returns (uint256 id)',
  'function fund(uint256 caseId_) payable',
  'event CaseCreated(uint256 indexed caseId, bytes32 indexed subjectHash, uint8 tier, uint256 target)',
  'event Funded(uint256 indexed caseId, bytes32 indexed subjectHash, uint8 indexed tier, uint256 total, uint256 fundedAt)',
  'event Paid(uint256 indexed caseId, address indexed lab, uint256 amount)',
  'event Refunded(uint256 indexed caseId, uint256 total)',
  'event LabStaked(address indexed lab, uint256 amount)',
  'event LabStakeAdded(address indexed lab, uint256 amount, address indexed from)',
  'event LabStakeWithdrawn(address indexed lab, uint256 amount)',
  'event LabSlashed(address indexed lab, uint256 amount, uint256 indexed caseId)',
])

export const ledgerAbi = parseAbi([
  'function getRecord(uint256 caseId_) view returns ((uint256 caseId, bytes32 subjectHash, address lab, bytes32 reportHash, uint256 originTxHash, uint256 shippedAt, uint256 receivedAt, uint256 deadline, uint256 drawnAt, uint256 reportedAt, bool refunded, string reportText))',
  'function getHistory(bytes32 subjectHash_) view returns (uint256[])',
  'function labLength() view returns (uint256)',
  'function labAt(uint256 index_) view returns ((address lab, uint8 tierMask, uint256 effectiveBlock, uint256 removedBlock, bool exists))',
  // 合约按「名单生效块 + 档位 + 押金足额」自己算出的当前可接单实验室数，比前端推算权威。
  'function eligibleCount(uint8 tier_) view returns (uint256)',
  'function compensatedPause(uint256 caseId_) view returns (uint256)',
  'function markShipped(uint256 caseId_)',
  'function confirmReceived(uint256 caseId_)',
  'function submitReport(uint256 caseId_, string reportText_)',
  'function forceSettle(uint256 caseId_, bool fault_)',
  'function addStake(address lab_) payable',
  'function withdrawStake()',
  'event Drawn(uint256 indexed caseId, bytes32 indexed subjectHash, address indexed lab)',
  'event Shipped(uint256 indexed caseId, uint256 shippedAt)',
  'event Received(uint256 indexed caseId, uint256 receivedAt, bool defaulted)',
  'event ReportSubmitted(uint256 indexed caseId, bytes32 indexed reportHash, address indexed lab)',
  'event TimedOut(uint256 indexed caseId, address indexed lab)',
  'event NoLabRefund(uint256 indexed caseId)',
  'event FaultRefund(uint256 indexed caseId, bytes32 indexed reason)',
  'event DeployerFee(uint256 indexed caseId, address indexed deployer, uint256 amount)',
])

// 只订阅带 caseId 的事件，用于详情页事件流。
export const caseEventAbi = parseAbi([
  'event CaseCreated(uint256 indexed caseId, bytes32 indexed subjectHash, uint8 tier, uint256 target)',
  'event Funded(uint256 indexed caseId, bytes32 indexed subjectHash, uint8 indexed tier, uint256 total, uint256 fundedAt)',
  'event Paid(uint256 indexed caseId, address indexed lab, uint256 amount)',
  'event Refunded(uint256 indexed caseId, uint256 total)',
  'event LabSlashed(address indexed lab, uint256 amount, uint256 indexed caseId)',
  'event Drawn(uint256 indexed caseId, bytes32 indexed subjectHash, address indexed lab)',
  'event Shipped(uint256 indexed caseId, uint256 shippedAt)',
  'event Received(uint256 indexed caseId, uint256 receivedAt, bool defaulted)',
  'event ReportSubmitted(uint256 indexed caseId, bytes32 indexed reportHash, address indexed lab)',
  'event TimedOut(uint256 indexed caseId, address indexed lab)',
  'event NoLabRefund(uint256 indexed caseId)',
  'event FaultRefund(uint256 indexed caseId, bytes32 indexed reason)',
  'event DeployerFee(uint256 indexed caseId, address indexed deployer, uint256 amount)',
])

export const isChainMode = DATASOURCE === 'chain' && Boolean(FUNDING_ADDR && LEDGER_ADDR)

export const publicClient = createPublicClient({
  chain: sepolia,
  transport: http(RPC_URL),
})

export function getProvider() {
  if (typeof window === 'undefined' || !window.ethereum) return null
  return window.ethereum
}

export function getWalletClient() {
  const provider = getProvider()
  if (!provider) throw i18nError('error.noMetaMask')
  return createWalletClient({ chain: sepolia, transport: custom(provider) })
}
