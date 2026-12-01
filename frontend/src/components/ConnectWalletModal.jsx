import { ACTION, VIEW } from '../state/demoReducer.js'
import { IDENTITIES } from '../mock/identities.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

// 真链模式：向 MetaMask 请求账户。
// 模拟模式：直接选一个演示身份（发起人 / 实验室1 / 实验室2），不连钱包、不碰私钥。
export function ConnectWalletModal({ onClose }) {
  const { state, dispatch } = useDemo()
  const { t, msg } = useI18n()
  const demo = state.isDemo

  const connect = () => {
    dispatch({ type: ACTION.CONNECT_WALLET })
    if (onClose) onClose()
  }

  const pick = (identityId) => {
    const connecting = !state.walletConnected
    dispatch({ type: ACTION.SWITCH_IDENTITY, identityId })
    if (connecting) dispatch({ type: ACTION.NAVIGATE, view: VIEW.WORKSPACE })
    if (onClose) onClose()
  }

  const reset = () => {
    dispatch({ type: ACTION.RESET })
    if (onClose) onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="wallet-modal" role="dialog" aria-modal="true" aria-label={t('wallet.aria')} onClick={(event) => event.stopPropagation()}>
        <div className="wallet-modal-head">
          <h2>{t(demo ? 'wallet.demoTitle' : 'wallet.title')}</h2>
          <p>{t(demo ? 'wallet.demoBody' : 'wallet.body')}</p>
        </div>
        <div className="wallet-options">
          {demo ? IDENTITIES.map((identity) => {
            const label = identity.id === 'creator' ? t('role.creator') : t('lab.n', { n: identity.id.slice(-1) })
            return (
            <button
              type="button"
              className={`wallet-option ${state.identityId === identity.id ? 'is-active' : ''}`}
              key={identity.id}
              onClick={() => pick(identity.id)}
            >
              <span className="identity-avatar" aria-hidden="true">{label.slice(0, 1)}</span>
              <span className="wallet-option-text">
                <strong>{label}</strong>
                <small>{identity.short}</small>
                <small>{t(identity.id === 'creator' ? 'identity.creatorDesc' : 'identity.labDesc')}</small>
              </span>
              <span className="wallet-option-go">{t('wallet.go')}</span>
            </button>
            )
          }) : (
            <button type="button" className="wallet-option" onClick={connect}>
              <span className="identity-avatar" aria-hidden="true">M</span>
              <span className="wallet-option-text">
                <strong>MetaMask</strong>
                <small>{t('wallet.net')}</small>
                <small>{t('wallet.hint')}</small>
              </span>
              <span className="wallet-option-go">{t('wallet.go')}</span>
            </button>
          )}
        </div>
        {demo && (
          <button type="button" className="btn btn-secondary wallet-reset" onClick={reset}>
            {t('wallet.demoReset')}
          </button>
        )}
        {state.chainError && <p className="wallet-error">{msg(state.chainError)}</p>}
      </div>
    </div>
  )
}
