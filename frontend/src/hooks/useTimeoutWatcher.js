import { useEffect, useRef } from 'react'
import { PHASE } from '../mock/phases.js'
import { TIMEOUT_CALLBACK_DELAY_MS } from '../mock/demoConfig.js'
import { remainingMs } from '../state/selectors.js'
import { ACTION } from '../state/demoReducer.js'

// 模拟链上 Cron：任意 case 的第③段归零就触发一次 TIMEOUT。
// 双重守卫：ref 按 caseId 防重复 dispatch，reducer 内 phase/timeoutFired 兜底。

export function useTimeoutWatcher(state, dispatch) {
  const stateRef = useRef(state)
  stateRef.current = state

  const firedRef = useRef(new Set())
  const delayTimersRef = useRef({})

  useEffect(() => {
    const timers = delayTimersRef.current
    return () => {
      Object.values(timers).forEach((timer) => window.clearTimeout(timer))
      delayTimersRef.current = {}
    }
  }, [])

  useEffect(() => {
    const tick = () => {
      const cases = stateRef.current.cases
      Object.values(cases).forEach((caseData) => {
        if (caseData.phase !== PHASE.AWAIT_REPORT || caseData.timeoutFired || firedRef.current.has(caseData.id)) return
        const ms = remainingMs(caseData, Date.now())
        if (ms !== null && ms > 0) return

        firedRef.current.add(caseData.id)
        // 先让镜头看到 00:00，再模拟 Cron tick + 回调到账。
        delayTimersRef.current[caseData.id] = window.setTimeout(() => {
          dispatch({ type: ACTION.TIMEOUT, caseId: caseData.id })
          delete delayTimersRef.current[caseData.id]
        }, TIMEOUT_CALLBACK_DELAY_MS)
      })
    }

    tick()
    const interval = window.setInterval(tick, 250)
    return () => window.clearInterval(interval)
  }, [dispatch])
}
