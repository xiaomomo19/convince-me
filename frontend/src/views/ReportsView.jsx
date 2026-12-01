import { ACTION, VIEW } from '../state/demoReducer.js'
import { reportActivities } from '../state/selectors.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

function hashPreview(hash) {
  if (!hash) return ''
  if (hash.length <= 22) return hash
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`
}

export function ReportsView() {
  const { state, dispatch } = useDemo()
  const { t, subject } = useI18n()
  const activities = reportActivities(state)

  const openCase = (caseId) => dispatch({ type: ACTION.NAVIGATE, view: VIEW.ACTIVITY_REPORT, caseId })
  const openReport = (caseId) => dispatch({ type: ACTION.OPEN_REPORT, reportCaseId: caseId })

  return (
    <div className="view-stack">
      <section className="page-heading">
        <h1>{t('reports.title')}</h1>
        <p>{t('reports.lead')}</p>
      </section>

      {activities.length ? (
        <div className="report-activities">
          {activities.map((activity) => (
            <article className="report-activity" key={activity.key}>
              <button
                type="button"
                className="report-activity-open"
                onClick={() => openCase(activity.openCaseId)}
              >
                <span className="report-activity-kicker">
                  {t('reports.openCase')}
                  <em>{t('round.count', { n: activity.rounds.length })}</em>
                </span>
                <h2>{subject(activity.subject, activity.openCaseId)}</h2>
                <span className="report-activity-index" aria-hidden="true">
                  <b>{activity.rounds.length}</b>
                  <small>{t('round.unit')}</small>
                </span>
              </button>
              <ul className="report-activity-rounds">
                {activity.preview.map((round) => (
                  <li key={round.id}>
                    {round.reportHash ? (
                      <button
                        type="button"
                        className="report-activity-hash"
                        title={round.reportHash}
                        onClick={() => openReport(round.id)}
                      >
                        <i aria-hidden="true">{String(round.round || 1).padStart(2, '0')}</i>
                        <span>{t('round.n', { n: round.round || 1 })}</span>
                        <b className="mono">{hashPreview(round.reportHash)}</b>
                      </button>
                    ) : (
                      <div className="report-activity-hash is-empty">
                        <i aria-hidden="true">{String(round.round || 1).padStart(2, '0')}</i>
                        <span>{t('round.n', { n: round.round || 1 })}</span>
                        <b>{t('round.none')}</b>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              {activity.rounds.length > 3 && (
                <p className="report-activity-more">{t('reports.more', { n: activity.rounds.length })}</p>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-hint">{t('reports.empty')}</div>
      )}
    </div>
  )
}
