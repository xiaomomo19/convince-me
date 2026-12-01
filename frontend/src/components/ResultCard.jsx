import { formatEth } from '../utils/format.js'
import { displayName } from '../utils/identity.js'
import { PHASE } from '../mock/phases.js'
import { ACTION } from '../state/demoReducer.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function ResultCard({ caseData }) {
  const { t, name, msg } = useI18n()
  const { dispatch } = useDemo()
  const ended = caseData.phase === PHASE.ENDED_SUCCESS || caseData.phase === PHASE.ENDED_REFUND
  if (!ended || !caseData.result) return null

  const { result } = caseData
  const isRefund = result.type === 'refund'
  const title = result.titleKey ? t(result.titleKey) : msg(result.title)
  const canOpenReport = !isRefund && Boolean(caseData.reportHash)

  return (
    <section className={`card result-card ${isRefund ? 'result-refund' : 'result-success'}`}>
      <div className="result-header">
        <div className="result-icon" aria-hidden="true">{isRefund ? '!' : '✓'}</div>
        <div>
          <div className="result-title">{title}</div>
          <div className="result-sub">{isRefund ? t('result.refundSub') : t('result.payoutSub')}</div>
        </div>
      </div>

      <div className="flow-list">
        {result.flows.map((flow, index) => (
          <div key={`${flow.label}-${index}`} className="flow-row">
            <span className="flow-from">{flow.fromKey ? t(flow.fromKey) : name(flow.from)}</span>
            <span className="flow-arrow" aria-hidden="true">→</span>
            <span className="flow-to">{name(flow.toLabel || displayName(flow.to))}</span>
            <span className="flow-amount mono">{formatEth(flow.amountEth)}</span>
            <span className="flow-label">{flow.labelKey ? t(flow.labelKey) : msg(flow.label)}</span>
          </div>
        ))}
      </div>

      {canOpenReport && (
        <button
          type="button"
          className="btn btn-secondary btn-sm result-report-btn"
          onClick={() => dispatch({ type: ACTION.OPEN_REPORT, reportCaseId: caseData.id })}
        >
          {t('result.viewReport')}
        </button>
      )}
    </section>
  )
}
