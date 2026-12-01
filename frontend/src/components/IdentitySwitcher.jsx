import { IDENTITIES } from '../mock/identities.js'
import { ACTION } from '../state/demoReducer.js'
import { useDemo } from '../state/DemoContext.jsx'

export function IdentitySwitcher() {
  const { state, dispatch } = useDemo()

  return (
    <section className="identity-switcher" aria-label="切换身份">
      <div className="section-label">当前身份</div>
      <div className="identity-buttons">
        {IDENTITIES.map((identity) => {
          const active = state.identityId === identity.id
          return (
            <button
              type="button"
              key={identity.id}
              className={`identity-btn ${active ? 'is-active' : ''}`}
              onClick={() => dispatch({ type: ACTION.SWITCH_IDENTITY, identityId: identity.id })}
              title={identity.desc}
            >
              <span className="identity-avatar" aria-hidden="true">{identity.label.slice(-1)}</span>
              <span className="identity-text">
                <strong>{identity.label}</strong>
                <small>{identity.short}</small>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
