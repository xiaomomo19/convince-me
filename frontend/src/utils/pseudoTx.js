// 确定性伪哈希：同一个种子永远得到同一个结果，避免演示时界面抖动。
// 仅用于 mock 演示，不是真实密码学哈希，也不是真实交易。

export function pseudoHash(seed) {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  const str = String(seed)
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 + c + i, 0x85ebca6b) >>> 0
  }
  const part = (x) => (x >>> 0).toString(16).padStart(8, '0')
  return `0x${part(h1)}${part(h2)}${part(h1 ^ h2)}${part(Math.imul(h1, h2))}${part(h2 ^ 0x9e3779b9)}${part(h1 + h2)}${part(h1 ^ 0xdeadbeef)}${part(h2 + 0x811c9dc5)}`
}

// 用固定种子做"抽签"，结果可预测、可复现，方便演示脚本提前知道中签方。
export function hashMod(seed, mod) {
  return parseInt(pseudoHash(seed).slice(-8), 16) % mod
}
