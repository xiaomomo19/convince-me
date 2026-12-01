// 链上时间校准：合约用 block.timestamp 判定三段超时，而浏览器本机时钟可能和链上差几秒。
// chain 模式每次 refresh 用「最新区块时间」对齐一次，之后按本机经过时间平滑推进。
// 这样倒计时和「能否提交」都以链上时间为准，不会出现「前端显示 00:00、链上其实没到点」。
// mock 模式不调用 syncChainClock，chainNow() 等价于 Date.now()，演示行为不变。

let offsetMs = 0

export function syncChainClock(chainTimestampMs) {
  if (!Number.isFinite(chainTimestampMs) || chainTimestampMs <= 0) return
  offsetMs = chainTimestampMs - Date.now()
}

export function chainNow() {
  return Date.now() + offsetMs
}
