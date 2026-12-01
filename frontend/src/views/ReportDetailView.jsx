import { ACTION, VIEW } from '../state/demoReducer.js'
import { subjectRounds, caseStatusLabel } from '../state/selectors.js'
import { formatEth, formatTime } from '../utils/format.js'
import { displayName } from '../utils/identity.js'
import { useDemo } from '../state/DemoContext.jsx'
import { ReportCard } from '../components/ReportCard.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function ReportDetailView() {
  const { state, dispatch } = useDemo()
  const { t, name, subject } = useI18n()
  const caseData = state.cases[state.activeReportCaseId]
  const back = () => dispatch({ type: ACTION.NAVIGATE, view: VIEW.REPORTS })
  const openActivity = () => dispatch({ type: ACTION.NAVIGATE, view: VIEW.DETAIL, caseId: caseData.id })

  if (!caseData || !caseData.reportHash) {
    return (
      <div className="view-stack">
        <button type="button" className="back-btn" onClick={back}>{t('report.back')}</button>
        <div className="empty-hint">{t('report.missing')}</div>
      </div>
    )
  }

  const rounds = subjectRounds(state, caseData.subjectId)
  const selected = state.compareIds.includes(caseData.id)

  return (
    <div className="view-stack">
      <button type="button" className="back-btn" onClick={back}>{t('report.back')}</button>

      <section className="page-heading">
        <h1>{t('report.heading', { subject: subject(caseData.subject, caseData.id), n: caseData.round || 1 })}</h1>
        <p>{t('report.filed', { id: caseData.id, time: formatTime(caseData.events.find((e) => e.type === 'ReportSubmitted')?.at || caseData.createdAt) })}</p>
      </section>

      <div className="report-detail-bar">
        <button type="button" className="btn btn-secondary btn-sm" onClick={openActivity}>
          {t('report.viewCase')}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => dispatch({ type: ACTION.TOGGLE_COMPARE, caseId: caseData.id })}
        >
          {selected ? t('report.selected') : t('report.select')}
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={state.compareIds.length !== 2}
          onClick={() => dispatch({ type: ACTION.NAVIGATE, view: VIEW.COMPARE })}
        >
          {t('report.compare')}
        </button>
      </div>

      <ReportCard caseData={caseData} />

      <section className="section-block">
        <div className="section-heading">
          <h2>{t('report.other')}</h2>
          <span className="section-count">{t('report.rounds', { n: rounds.length })}</span>
        </div>
        <div className="round-list">
          {rounds.map((item) => {
            const status = caseStatusLabel(item)
            return (
              <button
                type="button"
                key={item.id}
                className="round-row"
                onClick={() => item.reportHash
                  ? dispatch({ type: ACTION.OPEN_REPORT, reportCaseId: item.id })
                  : dispatch({ type: ACTION.NAVIGATE, view: VIEW.DETAIL, caseId: item.id })}
              >
                <span className="round-no">{t('round.n', { n: item.round || 1 })}</span>
                <span className="round-subject">#{item.id} · {name(item.drawnLabLabel || displayName(item.drawnLabId))}</span>
                <span className="round-fee">{formatEth(item.targetEth)}</span>
                <span className={`status-chip tone-${status.tone}`}>{status.key ? t(status.key) : status.text}</span>
                <span className="round-go">{item.reportHash ? t('round.report') : t('round.activity')}</span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
