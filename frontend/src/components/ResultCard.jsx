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
  const faultKey = {
    late: 'result.faultLate',
    force_void: 'result.faultVoid',
    force_settle: 'result.faultSettle',
  }[result.faultReason]
  const faultReasonLabel = result.faultReason
    ? (faultKey ? t(faultKey) : result.faultReason)
    : null

  // 「无人接单」退款：链上事实（抽签时没有合格实验室）始终显示，不随当前押金状态消失；
  // 押金体检只是「当前状态」，用「当前检查」措辞，不倒推当时一定就是这个原因。
  const health = caseData.labHealth
  const noLabCase = isRefund && caseData.chainCase && result.reason === 'no_lab'
    && !result.faultReason && Boolean(health)
  const short = Boolean(health?.shortfall?.length)
  const required = formatEth(health?.requiredEth || 0)
  const causeKey = !health?.anyEligible
    ? (short ? 'result.noLabCause' : 'result.noLabCauseOther')
    : 'result.noLabRecovered'

  return (
    <section className={`card result-card ${isRefund ? 'result-refund' : 'result-success'}`}>
      <div className="result-header">
        <div className="result-icon" aria-hidden="true">{isRefund ? '!' : '✓'}</div>
        <div>
          <div className="result-title">{title}</div>
          <div className="result-sub">{result.reason === 'no_lab' && !result.faultReason
            ? t('result.noLabSub')
            : (isRefund ? t('result.refundSub') : t('result.payoutSub'))}</div>
          {faultReasonLabel && (
            <div className="result-fault-reason">{t('result.faultReason')}：{faultReasonLabel}</div>
          )}
        </div>
      </div>

      {noLabCase && (
        <div className="result-nolab-cause">
          <p>{t(causeKey, {
            n: short ? health.shortfall.length : health.total,
            required,
          })}</p>
          {short && (
            <ul>
              {health.shortfall.map((lab) => (
                <li key={lab.address}>
                  {t('result.labStakeLine', {
                    label: name(lab.label),
                    stake: formatEth(lab.stakeEth),
                    required,
                  })}
                </li>
              ))}
            </ul>
          )}
          {!health.anyEligible && (
            <p className="result-nolab-fix">{t('result.noLabFix', { required })}</p>
          )}
        </div>
      )}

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
