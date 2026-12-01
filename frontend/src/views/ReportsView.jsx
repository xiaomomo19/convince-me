import { ACTION, VIEW } from '../state/demoReducer.js'
import { reportCases } from '../state/selectors.js'
import { useDemo } from '../state/DemoContext.jsx'
import { ReportCard } from '../components/ReportCard.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function ReportsView() {
  const { state, dispatch } = useDemo()
  const { t } = useI18n()
  const reports = reportCases(state)
  const ready = state.compareIds.length === 2

  return (
    <div className="view-stack">
      <section className="page-heading">
        <h1>{t('reports.title')}</h1>
        <p>{t('reports.lead')}</p>
      </section>

      <section className="compare-bar">
        <div className="compare-bar-text">
          {t('reports.selected', { n: state.compareIds.length })}
          {state.compareIds.length > 0 && (
            <span className="mono muted"> · {state.compareIds.map((id) => '#' + id).join(' vs ')}</span>
          )}
        </div>
        <div className="compare-bar-actions">
          {state.compareIds.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => state.compareIds.forEach((id) => dispatch({ type: ACTION.TOGGLE_COMPARE, caseId: id }))}
            >
              {t('reports.clear')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!ready}
            onClick={() => dispatch({ type: ACTION.NAVIGATE, view: VIEW.COMPARE })}
          >
            {t('reports.compare')}
          </button>
        </div>
      </section>

      {reports.length ? (
        <div className="report-list">
          {reports.map((item) => <ReportCard key={item.id} caseData={item} selectable />)}
        </div>
      ) : (
        <div className="empty-hint">{t('reports.empty')}</div>
      )}
    </div>
  )
}
