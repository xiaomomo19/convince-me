import { EVENT_META } from '../mock/eventTemplates.js'
import { formatTime, shortenAddress } from '../utils/format.js'
import { displayName } from '../utils/identity.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function EventFeed({ caseData }) {
  const { state } = useDemo()
  const { t, name, detail } = useI18n()
  const labelOf = (event) => name(event.actorLabel || displayName(event.actorId, state.labIds))
  const events = [...caseData.events].reverse()

  return (
    <section className="card event-card">
      <div className="card-heading">
        <h2>{t('event.title')}</h2>
        <span className="chip chip-soft">{t(state.isDemo ? 'event.demo' : 'event.onchain')}</span>
      </div>

      <div className="event-feed">
        {events.length === 0 ? (
          <div className="muted small">{t('event.empty')}</div>
        ) : (
          events.map((event) => {
            const meta = EVENT_META[event.type] || { label: event.type, tone: 'neutral', desc: '' }
            return (
              <div key={event.id} className="event-row">
                <div className="event-dot" aria-hidden="true" />
                <div className="event-body">
                  <div className="event-line">
                    <strong className={`event-tag tone-${meta.tone}`}>{meta.label}</strong>
                    <span className="event-time">{formatTime(event.at)}</span>
                  </div>
                  <div className="event-detail">{detail(event.detail)}</div>
                  <div className="event-meta">
                    <span>{t('event.actor', { name: labelOf(event) })}</span>
                    <span className="mono" title={event.txHash}>{shortenAddress(event.txHash)}</span>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </section>
  )
}
