import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react'
import { datasource } from '../services/datasource.js'
import { isDemoMode, INITIAL_VIEW } from '../services/runtimeConfig.js'
import { demoReducer, initialState, ACTION, VIEW } from './demoReducer.js'
import { PHASE } from '../mock/phases.js'

const DemoContext = createContext(null)

// 两类动作都交给数据源：链上交易（MetaMask 签名）或本地模拟状态机推进。
const DATA_ACTIONS = new Set([
  ACTION.CREATE,
  ACTION.FUND,
  ACTION.MARK_SHIPPED,
  ACTION.CONFIRM_RECEIVED,
  ACTION.SUBMIT_REPORT,
  ACTION.FORCE_SETTLE,
  ACTION.REVERIFY,
])

// 只在模拟模式有意义的辅助动作。
const DEMO_SIDE_ACTIONS = new Set([ACTION.SWITCH_IDENTITY, ACTION.RESET])

function messageOf(error) {
  if (error?.i18nKey) return { key: error.i18nKey, vars: error.i18nVars }
  const text = String(error?.shortMessage || error?.message || error)
  if (text.includes('User rejected')) return { key: 'error.rejected' }
  if (text.includes('insufficient funds')) return { key: 'error.funds' }
  if (text.includes('TX_REVERTED')) return { key: 'error.reverted' }
  return { text: text.slice(0, 200) }
}

export function DemoProvider({ children }) {
  const [ui, uiDispatch] = useReducer(
    demoReducer,
    undefined,
    () => (INITIAL_VIEW ? { ...initialState(), view: INITIAL_VIEW } : initialState()),
  )
  const [chain, setChain] = useState(() => datasource.getSnapshot())

  useEffect(() => {
    const unsubscribe = datasource.subscribe((snapshot) => setChain({ ...snapshot }))
    datasource.init()
    return unsubscribe
  }, [])

  // 链不会主动推状态给前端：定期重读合约，接上 Cron 回调后的结果。模拟模式下 refresh 是空操作。
  useEffect(() => {
    const id = window.setInterval(() => datasource.refresh(), 10000)
    return () => window.clearInterval(id)
  }, [])

  const dispatch = useCallback((action) => {
    if (action.type === ACTION.CONNECT_WALLET) {
      uiDispatch({
        type: ACTION.SET_NOTICE,
        notice: { kind: 'pending', key: isDemoMode ? 'notice.demoConnecting' : 'notice.connecting' },
      })
      Promise.resolve(datasource.connect())
        .then(() => {
          uiDispatch({
            type: ACTION.SET_NOTICE,
            notice: { kind: 'ok', key: isDemoMode ? 'notice.demoConnected' : 'notice.connected' },
          })
          uiDispatch({ type: ACTION.NAVIGATE, view: VIEW.WORKSPACE })
        })
        .catch((error) => uiDispatch({ type: ACTION.SET_NOTICE, notice: { kind: 'error', ...messageOf(error) } }))
      return
    }

    if (action.type === ACTION.DISCONNECT_WALLET) {
      datasource.disconnect()
      uiDispatch({ type: ACTION.DISCONNECT_WALLET })
      return
    }

    if (isDemoMode && DEMO_SIDE_ACTIONS.has(action.type)) {
      try {
        datasource.dispatch(action)
        if (action.type === ACTION.RESET) {
          uiDispatch({ type: ACTION.RESET })
          uiDispatch({ type: ACTION.SET_NOTICE, notice: { kind: 'ok', key: 'notice.demoReset' } })
        }
      } catch (error) {
        uiDispatch({ type: ACTION.SET_NOTICE, notice: { kind: 'error', ...messageOf(error) } })
      }
      return
    }

    if (DATA_ACTIONS.has(action.type)) {
      uiDispatch({
        type: ACTION.SET_NOTICE,
        notice: { kind: 'pending', key: isDemoMode ? 'notice.demoConfirming' : 'notice.confirming' },
      })
      Promise.resolve(datasource.dispatch(action))
        .then((result) => uiDispatch({
          type: ACTION.SET_NOTICE,
          notice: {
            kind: 'ok',
            key: isDemoMode ? 'notice.demoConfirmed' : 'notice.confirmed',
            vars: { hash: String(result?.hash ?? '').slice(0, 12) },
          },
        }))
        .catch((error) => uiDispatch({ type: ACTION.SET_NOTICE, notice: { kind: 'error', ...messageOf(error) } }))
      return
    }

    uiDispatch(action)
  }, [])

  const state = useMemo(
    () => ({ ...ui, ...chain, cases: chain.cases || {}, isDemo: !datasource.isChain }),
    [ui, chain],
  )

  // 三段都要心跳：以前只盯第③段，模拟模式下段①/②倒计时不会刷新。
  const hasRunningPhase = Object.values(state.cases).some((item) =>
    item.phase === PHASE.AWAIT_SHIP ||
    item.phase === PHASE.AWAIT_RECEIVE ||
    item.phase === PHASE.AWAIT_REPORT)
  useEffect(() => {
    if (!hasRunningPhase) return undefined
    const id = window.setInterval(() => uiDispatch({ type: '__TICK__' }), 500)
    return () => window.clearInterval(id)
  }, [hasRunningPhase])

  useEffect(() => {
    if (!ui.notice || ui.notice.kind === 'pending') return undefined
    const id = window.setTimeout(() => uiDispatch({ type: ACTION.SET_NOTICE, notice: null }), 6000)
    return () => window.clearTimeout(id)
  }, [ui.notice])

  const value = useMemo(() => ({ state, dispatch }), [state, dispatch])
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>
}

export function useDemo() {
  const ctx = useContext(DemoContext)
  if (!ctx) throw new Error('useDemo 必须在 DemoProvider 内使用')
  return ctx
}
