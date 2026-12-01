import { shortenAddress } from './format.js'

// 真链版没有固定演示身份，地址即身份；实验室地址从链上 labAt 读出来。
export function displayName(id, labIds = {}) {
  if (!id) return '—'
  if (id === 'system') return '系统 / Cron'
  const lab = labIds[id]
  if (lab === 'lab1') return '实验室 1'
  if (lab === 'lab2') return '实验室 2'
  if (lab && lab.startsWith('lab')) return `实验室 ${lab.slice(3)}`
  return shortenAddress(id)
}
