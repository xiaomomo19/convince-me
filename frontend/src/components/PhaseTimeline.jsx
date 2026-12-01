import { TIMELINE_PHASES, PHASE } from '../mock/phases.js'
import { phaseStatuses, remainingMs } from '../state/selectors.js'
import { Countdown } from './Countdown.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function PhaseTimeline({ caseData }) {
  const { t } = useI18n()
  const statuses = phaseStatuses(caseData, TIMELINE_PHASES)
  const ended = caseData.phase === PHASE.ENDED_SUCCESS || caseData.phase === PHASE.ENDED_REFUND
  const activeMs = remainingMs(caseData)
  const activeIndex = statuses.findIndex((item) => item.status === 'active')
  const active = activeIndex >= 0 ? statuses[activeIndex] : null
  const urgent = Boolean(active) && activeMs !== null && activeMs <= 15000

  return (
    <section className="card phase-card">
      <div className="card-heading phase-card-heading">
        <div>
          <span className="eyebrow">{t('phase.kicker')}</span>
          <h2>{t('phase.title')}</h2>
        </div>
        <span className="chip chip-soft">{ended ? t('phase.ended') : t('phase.running')}</span>
      </div>

      <div className={`phase-focus ${urgent ? 'is-urgent' : ''}`}>
        <div className="phase-focus-index" aria-hidden="true">
          {active ? String(activeIndex + 1) : ended ? '✓' : '·'}
        </div>
        <div className="phase-focus-body">
          <span className="eyebrow">{ended ? t('phase.final') : active ? t('phase.current') : t('phase.upcoming')}</span>
          <strong className="phase-focus-title">
            {active ? t(`phase.${active.phase}.title`) : ended ? t('phase.finished') : t('phase.waiting')}
          </strong>
          <span className="phase-focus-hint">
            {active
              ? t(`phase.${active.phase}.hint`)
              : ended
                ? t('phase.finishedHint')
                : t('phase.waitingHint')}
          </span>
        </div>
        <div className="phase-focus-clock">
          <Countdown ms={active ? activeMs : null} isUrgent={urgent} />
          <span className="phase-clock-label">{active ? t('phase.remain') : '—'}</span>
        </div>
      </div>

      <div className="phase-rail">
        {statuses.map(({ phase, status }, index) => (
          <div className={`rail-step status-${status}`} key={phase}>
            <span className="rail-dot" aria-hidden="true">{status === 'done' ? '✓' : index + 1}</span>
            <span className="rail-title">{t(`phase.${phase}.title`)}</span>
            <span className="rail-line" aria-hidden="true" />
          </div>
        ))}
      </div>

      <div className="phase-rules">
        <span className="eyebrow">{t('phase.rules')}</span>
        <div className="rule-grid">
          {TIMELINE_PHASES.map((phase) => (
            <div className="rule-item" key={phase}>
              <span className="rule-name">{t(`phase.${phase}.title`)}</span>
              <span className="rule-text">{t(`phase.${phase}.timeout`)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
