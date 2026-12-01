import { TIMELINE_PHASES, PHASE } from '../mock/phases.js'
import { phaseStatuses, remainingMs, isAwaitingDraw } from '../state/selectors.js'
import { displayName } from '../utils/identity.js'
import { Countdown } from './Countdown.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function PhaseTimeline({ caseData }) {
  const { t, name } = useI18n()
  const statuses = phaseStatuses(caseData, TIMELINE_PHASES)
  const ended = caseData.phase === PHASE.ENDED_SUCCESS || caseData.phase === PHASE.ENDED_REFUND
  const drawing = isAwaitingDraw(caseData)
  const activeMs = remainingMs(caseData)
  const activeIndex = statuses.findIndex((item) => item.status === 'active')
  const active = activeIndex >= 0 ? statuses[activeIndex] : null
  const urgent = Boolean(active) && activeMs !== null && activeMs <= 15000
  const labName = caseData.drawnLabId
    ? name(caseData.drawnLabLabel || displayName(caseData.drawnLabId))
    : ''

  return (
    <section className="card phase-card">
      <div className="card-heading phase-card-heading">
        <div>
          <span className="eyebrow">{t('phase.kicker')}</span>
          <h2>{t('phase.title')}</h2>
        </div>
        <span className="chip chip-soft">
          {ended ? t('phase.ended') : drawing ? t('status.DRAWING') : t('phase.running')}
        </span>
      </div>

      <div className={`phase-focus${urgent ? ' is-urgent' : ''}${drawing ? ' is-drawing' : ''}${active ? '' : ' is-idle'}`}>
        <div className="phase-focus-index" aria-hidden="true">
          {active ? String(activeIndex + 1) : ended ? '✓' : drawing ? t('phase.drawMark') : '·'}
        </div>
        <div className="phase-focus-body">
          <span className="eyebrow">
            {ended ? t('phase.final') : active ? t('phase.current') : drawing ? t('phase.drawingKicker') : t('phase.upcoming')}
          </span>
          <div className="phase-focus-line">
            <strong className="phase-focus-title">
              {active ? t(`phase.${active.phase}.title`) : ended ? t('phase.finished') : drawing ? t('status.DRAWING') : t('phase.waiting')}
            </strong>
            {(labName && !drawing) && (
              <span className="lab-stamp" title={t('detail.drawnKicker')}>
                <i aria-hidden="true" />
                <span>{labName}</span>
              </span>
            )}
          </div>
          <span className="phase-focus-hint">
            {active
              ? t(`phase.${active.phase}.hint`)
              : ended
                ? t('phase.finishedHint')
                : drawing
                  ? t('phase.drawingHint')
                  : t('phase.waitingHint')}
          </span>
        </div>
        {active && (
          <div className="phase-focus-clock">
            <Countdown ms={activeMs} isUrgent={urgent} />
            <span className="phase-clock-label">{t(`phase.clock.${active.phase}`)}</span>
          </div>
        )}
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
