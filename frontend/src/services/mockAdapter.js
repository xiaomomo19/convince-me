// 本地模拟数据源：内存 store + 纯函数状态机 + 一个模拟 Cron tick 的定时器。
// 不连链、不需要 MetaMask、不改 .env。接口与 chainAdapter 完全一致，
// 所以 DemoContext / 所有展示组件在两种模式下都不用分支。

import { createInitialState, applyAction, advanceTimeouts } from '../mock/simulator.js'

// 这些动作只属于 UI（导航 / 筛选 / 通知），不应写进模拟器。
const UI_ACTIONS = new Set([
  'NAVIGATE', 'OPEN_REPORT', 'TOGGLE_COMPARE', 'SET_NOTICE',
  'SET_ACTIVITY_FILTER', '__TICK__', 'CONNECT_WALLET', 'DISCONNECT_WALLET',
])

let state = createInitialState()
const listeners = new Set()
let tickTimer = null
let initialized = false

function notify() {
  listeners.forEach((listener) => listener(state))
}

function commit(next) {
  if (next === state) return false
  state = next
  notify()
  return true
}

export function getSnapshot() {
  return state
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getIdentity() {
  return state.identityId
}

export function dispatch(action) {
  if (UI_ACTIONS.has(action.type)) return { hash: 'ui' }
  const result = applyAction(state, action, Date.now())
  commit(result.state)
  return { hash: result.hash }
}

// 模拟 Cron10：每 250ms 检查一次到点，判出超时就在同一次调用里结算并清待办。
export function init() {
  if (initialized) return state
  initialized = true
  if (typeof window !== 'undefined') {
    tickTimer = window.setInterval(() => {
      commit(advanceTimeouts(state, Date.now()))
    }, 250)
  }
  return state
}

export function refresh() {
  return state
}

export async function connect() {
  commit(applyAction(state, { type: 'CONNECT' }, Date.now()).state)
  return state
}

export function disconnect() {
  commit(applyAction(state, { type: 'DISCONNECT' }, Date.now()).state)
  return state
}

export function teardown() {
  if (tickTimer !== null && typeof window !== 'undefined') window.clearInterval(tickTimer)
  tickTimer = null
  initialized = false
}
