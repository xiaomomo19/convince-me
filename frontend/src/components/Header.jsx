import { useEffect, useState } from 'react'
import { ACTION, VIEW } from '../state/demoReducer.js'
import { useDemo } from '../state/DemoContext.jsx'
import { shortenAddress } from '../utils/format.js'
import { subscribeWalletName } from '../utils/walletName.js'
import { ConnectWalletModal } from './ConnectWalletModal.jsx'
import { LangSwitch } from './LangSwitch.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

const NAV_ITEMS = [
  { view: VIEW.HOME, key: 'nav.home' },
  { view: VIEW.ACTIVITIES, key: 'nav.cases' },
  { view: VIEW.REPORTS, key: 'nav.reports' },
  { view: VIEW.WORKSPACE, key: 'nav.work' },
  { view: VIEW.VERIFY, key: 'nav.verify' },
]

const ACTIVE_VIEWS = {
  // 首页与旧的 landing 别名指向同一个视图，高亮都落在「首页」上。
  [VIEW.LANDING]: VIEW.HOME,
  // 活动档案属于「活动」。从工作台或报告进来时，下面再改回来源。
  [VIEW.DETAIL]: VIEW.ACTIVITIES,
  [VIEW.ACTIVITY_REPORT]: VIEW.REPORTS,
  [VIEW.REPORT_DETAIL]: VIEW.REPORTS,
  [VIEW.COMPARE]: VIEW.REPORTS,
}

export function Header() {
  const { state, dispatch } = useDemo()
  const { t, name } = useI18n()
  const [showWallet, setShowWallet] = useState(false)
  const [walletName, setWalletName] = useState(null)
  useEffect(() => {
    if (!state.walletConnected || state.isDemo || !state.identityId) {
      setWalletName(null)
      return undefined
    }
    return subscribeWalletName(state.identityId, setWalletName)
  }, [state.walletConnected, state.isDemo, state.identityId])
  const shortAddr = state.isDemo ? 'DEMO' : shortenAddress(state.identityId)
  const label = state.identityLabel ? name(state.identityLabel) : ''
  const labelIsAddress = !state.isDemo && (!label || label === '—' || label === shortAddr)
  // 实验室显示角色名。普通账户显示钱包名，旁边只留一次地址。读不到钱包名就只留地址。
  const primary = state.isDemo
    ? (label || t('nav.connected'))
    : (labelIsAddress ? (walletName || shortAddr) : label)
  const secondary = state.isDemo
    ? 'DEMO'
    : (labelIsAddress ? (walletName ? shortAddr : null) : shortAddr)
  const go = (view) => {
    // 已经在同一个视图时（例如在首页再点「首页」），也回到页首。
    if (view === state.view) {
      window.dispatchEvent(new CustomEvent('cm-scroll-top'))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    dispatch({ type: ACTION.NAVIGATE, view })
  }
  // 从工作台或报告中心点进活动档案时，高亮留在来源。
  const activeView = state.view === VIEW.DETAIL && (state.previousView === VIEW.WORKSPACE || state.previousView === VIEW.REPORTS)
    ? state.previousView
    : (ACTIVE_VIEWS[state.view] || state.view)

  return (
    <>
      <div className="site-bar">
      <nav className="ps-nav site-nav" aria-label={t('nav.aria')}>
        <span className="ps-grid" aria-hidden="true">
          <i /><i /><i /><i />
        </span>
        <span
          className={`ps-live${!state.isDemo && state.chainError ? ' is-down' : ''}`}
          title={state.isDemo
            ? t('nav.demoHint')
            : t(state.chainError ? 'nav.liveDownHint' : (state.chainLoading ? 'nav.liveWaitHint' : 'nav.liveHint'))}
        >
          <i />
          {state.isDemo
            ? t('nav.demo')
            : t(state.chainError ? 'nav.liveDown' : (state.chainLoading ? 'nav.liveWait' : 'nav.live'))}
        </span>
        <span className="ps-links">
          {NAV_ITEMS.map((item) => (
            <button
              type="button"
              key={item.view}
              className={activeView === item.view ? 'is-active' : ''}
              onClick={() => go(item.view)}
            >
              {t(item.key)}
            </button>
          ))}
        </span>
        {state.walletConnected ? (
          <button
            type="button"
            className="ps-wallet"
            onClick={() => (state.isDemo ? setShowWallet(true) : dispatch({ type: ACTION.DISCONNECT_WALLET }))}
            title={t(state.isDemo ? 'nav.switchIdentity' : 'nav.disconnect')}
          >
            <span className="ps-wallet-dot" aria-hidden="true" />
            <span className="ps-wallet-name">{primary}</span>
            {secondary && <span className="mono ps-wallet-addr">{secondary}</span>}
            <span className="ps-wallet-off">{t(state.isDemo ? 'nav.switchShort' : 'nav.disconnectShort')}</span>
          </button>
        ) : (
          <button type="button" className="ps-wallet-primary" onClick={() => setShowWallet(true)}>
            <span className="ps-wallet-primary-dot" aria-hidden="true" />
            {t('nav.connect')}
          </button>
        )}
      </nav>
      <LangSwitch />
      </div>
      {showWallet && <ConnectWalletModal onClose={() => setShowWallet(false)} />}
    </>
  )
}
