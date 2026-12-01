import { IDENTITIES } from '../mock/identities.js'
import { ACTION } from '../state/demoReducer.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

function identityLabel(identity, t) {
  return identity.id === 'creator' ? t('role.creator') : t('lab.n', { n: identity.id.slice(-1) })
}

function identityDesc(identity, t) {
  return t(identity.id === 'creator' ? 'identity.creatorDesc' : 'identity.labDesc')
}

export function IdentitySwitcher() {
  const { state, dispatch } = useDemo()
  const { t } = useI18n()

  return (
    <section className="identity-switcher" aria-label={t('identity.aria')}>
      <div className="section-label">{t('home.identity')}</div>
      <div className="identity-buttons">
        {IDENTITIES.map((identity) => {
          const active = state.identityId === identity.id
          const label = identityLabel(identity, t)
          return (
            <button
              type="button"
              key={identity.id}
              className={`identity-btn ${active ? 'is-active' : ''}`}
              onClick={() => dispatch({ type: ACTION.SWITCH_IDENTITY, identityId: identity.id })}
              title={identityDesc(identity, t)}
            >
              <span className="identity-avatar" aria-hidden="true">{label.slice(0, 1)}</span>
              <span className="identity-text">
                <strong>{label}</strong>
                <small>{identity.short}</small>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
