import { useState } from 'react'
import { EVENT_META } from '../mock/eventTemplates.js'
import { formatTime, shortenAddress } from '../utils/format.js'
import { displayName } from '../utils/identity.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

function copyText(text) {
  const fallback = () => {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    try { document.execCommand('copy') } catch { /* 复制不可用时静默 */ }
    document.body.removeChild(area)
  }
  if (!navigator.clipboard?.writeText) {
    fallback()
    return Promise.resolve()
  }
  return navigator.clipboard.writeText(text).catch(() => { fallback() })
}

export function EventFeed({ caseData }) {
  const { state } = useDemo()
  const { t, name, detail } = useI18n()
  const [copiedId, setCopiedId] = useState('')
  const labelOf = (event) => name(event.actorLabel || displayName(event.actorId, state.labIds))
  const events = [...(caseData.events || [])].reverse()

  const copy = (event) => {
    if (!event.txHash) return
    copyText(event.txHash).then(() => {
      setCopiedId(event.id)
      window.setTimeout(() => setCopiedId(''), 1200)
    })
  }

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
                    <strong className={`event-tag tone-${meta.tone}`}>{t(`event.${event.type}`)}</strong>
                    <span className="event-time">{formatTime(event.at)}</span>
                  </div>
                  <div className="event-detail">{detail(event.detail)}</div>
                  <div className="event-meta">
                    <span>{t('event.actor', { name: labelOf(event) })}</span>
                    {event.txHash && (
                      <span className="event-hash">
                        <span className="mono" title={event.txHash}>{shortenAddress(event.txHash)}</span>
                        <button
                          type="button"
                          className={`event-copy${copiedId === event.id ? ' is-copied' : ''}`}
                          aria-label={t('event.copy')}
                          title={copiedId === event.id ? t('event.copied') : t('event.copy')}
                          onClick={() => copy(event)}
                        >
                          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                            <rect x="5" y="5" width="8" height="8" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                            <path d="M4 11H3.2A1.2 1.2 0 0 1 2 9.8V3.2A1.2 1.2 0 0 1 3.2 2h6.6A1.2 1.2 0 0 1 11 3.2V4" fill="none" stroke="currentColor" strokeWidth="1.4" />
                          </svg>
                        </button>
                      </span>
                    )}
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
