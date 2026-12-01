// 数据源唯一接缝。组件只依赖这个接口，不直接读链 SDK 或 mock 数据。
// chain 模式：读链上真实 case，写操作由 MetaMask 签名；mock 模式保留作为回退。

import { DATASOURCE } from '../mock/demoConfig.js'
import { isChainMode } from './chainConfig.js'
import * as mockAdapter from './mockAdapter.js'
import * as chainAdapter from './chainAdapter.js'

const adapter = isChainMode ? chainAdapter : mockAdapter

const call = (name) => (...args) => (adapter[name] ? adapter[name](...args) : undefined)

export const datasource = {
  getSnapshot: () => adapter.getSnapshot(),
  dispatch: (action) => adapter.dispatch(action),
  subscribe: (listener) => adapter.subscribe(listener),
  getIdentity: () => adapter.getIdentity(),
  init: call('init'),
  refresh: call('refresh'),
  connect: call('connect'),
  disconnect: call('disconnect'),
  isChain: isChainMode,
}

export const activeDatasource = DATASOURCE
