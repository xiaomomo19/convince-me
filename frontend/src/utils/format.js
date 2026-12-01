// 档位与押金是 4 位小数（0.0001 / 0.0002 / 0.0003），但按出资比例分摊后会到
// 5 位（0.00021 / 0.00009 / 0.00042），固定 4 位会把它们吞成 0.0002 / 0.0001，
// 资金流加起来对不上。这里「至少 4 位、最多 6 位，去掉多余尾零」：
//   0.0003 → 0.0003、0.00021 → 0.00021、0 → 0.0000
export function formatEth(value) {
  const n = Number(value || 0)
  if (!Number.isFinite(n)) return '0.0000 ETH'
  let text = n.toFixed(6)
  if (text.endsWith('00')) text = text.slice(0, -2)
  else if (text.endsWith('0')) text = text.slice(0, -1)
  return `${text} ETH`
}

export function shortenAddress(address) {
  if (!address) return '—'
  const text = String(address)
  if (!text.startsWith('0x') || text.length <= 12) return text
  return `${text.slice(0, 6)}…${text.slice(-4)}`
}

export function formatMMSS(ms) {
  const total = Math.max(0, Math.ceil(Number(ms || 0) / 1000))
  const mm = String(Math.floor(total / 60)).padStart(2, '0')
  const ss = String(total % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

export function formatTime(timestamp) {
  if (!timestamp) return ''
  const lang = typeof document !== 'undefined' && String(document.documentElement.lang || '').startsWith('en')
    ? 'en-GB'
    : 'zh-CN'
  return new Date(timestamp).toLocaleTimeString(lang, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
