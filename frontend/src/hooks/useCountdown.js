import { useEffect, useState } from 'react'
import { remainingMs } from '../state/selectors.js'
import { chainNow } from '../services/clock.js'

// 倒计时只做展示，用绝对时间戳算，不写进全局状态。
// setInterval 仅用于触发重渲染；切后台再回来会自动按真实时间追平。
// now 走校准后的链上时间，避免本机时钟偏差造成提前归零。

export function useCountdown(caseData, intervalMs = 250) {
  const [now, setNow] = useState(() => chainNow())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(chainNow()), intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])

  const ms = remainingMs(caseData, now)
  return {
    ms,
    seconds: ms === null ? null : Math.ceil(ms / 1000),
    isUrgent: ms !== null && ms <= 15000,
  }
}
