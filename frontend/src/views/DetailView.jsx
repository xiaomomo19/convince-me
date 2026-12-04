import { ACTION, VIEW } from '../state/demoReducer.js'
import { PHASE } from '../mock/phases.js'
import { useDemo } from '../state/DemoContext.jsx'
import { CaseCard } from '../components/CaseCard.jsx'
import { PhaseTimeline } from '../components/PhaseTimeline.jsx'
import { ActionPanel } from '../components/ActionPanel.jsx'
import { IdentitySwitcher } from '../components/IdentitySwitcher.jsx'
import { DemoGuide } from '../components/DemoGuide.jsx'
import { ResultCard } from '../components/ResultCard.jsx'
import { LabHealthBanner } from '../components/LabHealthBanner.jsx'
import { EventFeed } from '../components/EventFeed.jsx'
import { RoundTimeline } from '../components/RoundTimeline.jsx'
import { caseStatusLabel, isAwaitingDraw, subjectRounds } from '../state/selectors.js'
import { formatEth, shortenAddress } from '../utils/format.js'
import { displayName } from '../utils/identity.js'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function DetailView() {
  const { state, dispatch } = useDemo()
  const { t, name, subject } = useI18n()
  const caseData = state.cases[state.activeCaseId]

  const backViews = {
    activities: VIEW.ACTIVITIES,
    reports: VIEW.REPORTS,
    home: VIEW.HOME,
    workspace: VIEW.WORKSPACE,
  }

  if (!caseData) {
    return (
      <div className="view-stack">
        <div className="empty-hint">{t('detail.missing')}</div>
      </div>
    )
  }

  const finished = caseData.phase === PHASE.ENDED_SUCCESS || caseData.phase === PHASE.ENDED_REFUND
  const displayRound = subjectRounds(state, caseData.subjectId).find((item) => item.id === caseData.id)?.round || caseData.round || 1
  const canReverify = finished && state.walletConnected
  const status = caseStatusLabel(caseData)
  const statusText = status.key ? t(status.key) : status.text
  const funded = caseData.targetEth > 0 ? Math.min(100, (caseData.raisedEth / caseData.targetEth) * 100) : 0
  const started = caseData.phase !== PHASE.DRAFT
  const drawing = isAwaitingDraw(caseData)
  const labFromEvent = (caseData.events || []).find((event) =>
    event.detail?.vars?.lab && event.detail.vars.lab !== '—')
  const labName = caseData.drawnLabLabel && caseData.drawnLabLabel !== '—'
    ? name(caseData.drawnLabLabel)
    : caseData.drawnLabId
      ? name(displayName(caseData.drawnLabId))
      : labFromEvent
        ? name(labFromEvent.detail.vars.lab)
        : ''

  return (
    <div className="view-stack detail-view">
      <div className="detail-crumb">
        <button
          type="button"
          className="back-btn"
          onClick={() => dispatch({ type: ACTION.NAVIGATE, view: backViews[state.previousView] || VIEW.HOME })}
        >
          {t('detail.back')}
        </button>
        <span className="crumb-path">{t('detail.crumb', { id: caseData.id })}</span>
      </div>

      {state.isDemo && <DemoGuide caseData={caseData} />}
      <LabHealthBanner />

      <section className="case-hero">
        <div className="case-hero-head">
          <div className="case-hero-identity">
            <div className="case-hero-kicker">
              <span>CASE FILE</span>
              <span className="kicker-sep" aria-hidden="true">/</span>
              <span>#{String(caseData.id).padStart(2, '0')}</span>
              <span className="kicker-sep" aria-hidden="true">/</span>
              <span>ROUND {displayRound}</span>
            </div>
            <div className="case-hero-title-row">
              <h1>{subject(caseData.subject, caseData.id)}</h1>
              {(drawing || labName) && (
                <span className={`lab-stamp${drawing ? ' is-drawing' : ''}`} title={drawing ? t('phase.drawingHint') : t('detail.drawnKicker')}>
                  <i aria-hidden="true" />
                  <span>{drawing ? t('status.DRAWING') : labName}</span>
                </span>
              )}
            </div>
            <div className="case-hero-sub">
              <span className="case-hash-label">{t('detail.hash')}</span>
              <span className="mono">{started ? shortenAddress(caseData.subjectHash) : t('dossier.awaitHash')}</span>
            </div>
          </div>
          <div className="case-hero-status">
            <span className={`status-chip tone-${status.tone}`}>{statusText}</span>
            <span className="eyebrow">{finished ? t('detail.closed') : t('detail.live')}</span>
          </div>
        </div>

        <div className="case-hero-metrics">
          <div className="hero-metric">
            <span className="hero-metric-label">{t('detail.target')}</span>
            <strong className="mono">{formatEth(caseData.targetEth)}</strong>
          </div>
          <div className="hero-metric hero-metric-raised">
            <span className="hero-metric-label">{t('detail.raised')}</span>
            <strong className="mono">{formatEth(caseData.raisedEth)}</strong>
            <div className="hero-progress" aria-label={t('detail.progress', { n: funded.toFixed(0) })}>
              <span style={{ width: `${funded}%` }} />
            </div>
            <span className="hero-metric-foot">{t('detail.fundedPct', { n: funded.toFixed(0) })}</span>
          </div>
          <div className="hero-metric">
            <span className="hero-metric-label">{t('detail.stake')}</span>
            <strong className="mono">{formatEth(caseData.stakeEth)}</strong>
            <span className="hero-metric-foot">{t('detail.stakeNote')}</span>
          </div>
        </div>

        <div className="case-hero-foot">
          <span className="sub-label">{t('detail.funders', { n: caseData.funders.length })}</span>
          {caseData.funders.length === 0 ? (
            <span className="muted small">{t('detail.noFunders')}</span>
          ) : (
            <div className="funder-chips">
              {caseData.funders.map((funder) => (
                <span className="funder-chip" key={funder.id}>
                  <span>{name(funder.label || displayName(funder.id))}</span>
                  <b className="mono">{formatEth(funder.amountEth)}</b>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="detail-grid">
        <div className="detail-left">
          <PhaseTimeline caseData={caseData} />
          <ResultCard caseData={caseData} />
          {canReverify && (
            <section className="card reverify-card">
              <div className="card-heading">
                <h2>{t('detail.reverifyTitle')}</h2>
                <span className="chip">{t('detail.core')}</span>
              </div>
              <p>{t('detail.reverifyBody')}</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => dispatch({ type: ACTION.CREATE, subject: caseData.subject, tier: caseData.tier })}
              >
                {t('detail.reverifyGo')}
              </button>
            </section>
          )}
          <RoundTimeline caseData={caseData} />
        </div>
        <div className="detail-right">
          {state.isDemo && <IdentitySwitcher />}
          <ActionPanel caseData={caseData} />
          <CaseCard caseData={caseData} />
          <EventFeed caseData={caseData} />
        </div>
      </div>
    </div>
  )
}
