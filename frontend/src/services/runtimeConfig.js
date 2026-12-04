// 运行期开关：URL 参数优先于 .env，不用改配置文件就能切演示模式。
//   ?demo=mock            强制本地模拟（不连链、不连 MetaMask）
//   ?demo=chain           强制真链（读 frontend/.env 的合约地址）
//   &speed=2              把三段 5/5/5 分钟压成 2.5 分钟一段，方便快速点一遍
// 没有任何参数时完全沿用原来的 VITE_DATASOURCE 行为。

const env = import.meta.env || {}

function params() {
  if (typeof window === 'undefined') return new URLSearchParams('')
  return new URLSearchParams(window.location.search)
}

const q = params()
const configured = env.VITE_DATASOURCE || 'mock'
const override = q.get('demo')

export const DATASOURCE = override === 'mock' || override === 'chain' ? override : configured

const rawSpeed = Number(q.get('speed'))
export const DEMO_SPEED = Number.isFinite(rawSpeed) && rawSpeed >= 1
  ? Math.min(60, Math.floor(rawSpeed))
  : 1

export const isDemoMode = DATASOURCE !== 'chain'

// ?view=activities 让链接一打开就落在活动页，省掉一次点击。只用白名单，不接任意路由。
// 真链和模拟模式都支持：真链演示时直接打开活动页看链上真实 case。
const VIEWS = {
  home: 'home',
  landing: 'home',
  workspace: 'workspace',
  activities: 'activities',
  reports: 'reports',
  verify: 'verify',
}
export const INITIAL_VIEW = VIEWS[q.get('view')] || null
