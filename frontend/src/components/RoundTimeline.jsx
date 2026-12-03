import { ACTION } from '../state/demoReducer.js'
import { subjectRounds, caseStatusLabel } from '../state/selectors.js'
import { displayName } from '../utils/identity.js'
import { formatEth, formatTime } from '../utils/format.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

// 活动档案里的复检记录。对比不在这里，而在活动报告页。
export function RoundTimeline({ caseData }) {
  const { state, dispatch } = useDemo()
  const { t, name } = useI18n()
  const rounds = [...subjectRounds(state, caseData.subjectId)].reverse()

  const openReport = (item) => dispatch({ type: ACTION.OPEN_REPORT, reportCaseId: item.id })

  return (
    <section className="card round-timeline">
      <div className="card-heading">
        <h2>{t('round.title')}</h2>
        <span className="chip chip-soft">{t('round.count', { n: rounds.length })}</span>
      </div>
      <p className="round-timeline-note">{t('round.note')}</p>
      <div className="round-track">
        {rounds.map((item) => {
          const status = caseStatusLabel(item)
          const isCurrent = item.id === caseData.id
          return (
            <article className={`round-item${isCurrent ? ' is-current' : ''}`} key={item.id}>
              <span className="round-item-dot" aria-hidden="true" />
              <div className="round-item-body">
                <div className="round-item-top">
                  <strong>{t('round.n', { n: item.round || 1 })}</strong>
                  <span className={`status-chip tone-${status.tone}`}>{status.key ? t(status.key) : status.text}</span>
                  {isCurrent && <span className="round-current-chip">{t('round.current')}</span>}
                </div>
                <span className="round-item-meta">
                  #{item.id} · {name(item.drawnLabLabel || displayName(item.drawnLabId))} · {formatEth(item.targetEth)}
                </span>
                {item.reportHash ? (
                  <button
                    type="button"
                    className="round-hash"
                    title={item.reportHash}
                    onClick={() => openReport(item)}
                  >
                    <span>{t('report.fingerprint')}</span>
                    <b className="mono">{item.reportHash}</b>
                  </button>
                ) : (
                  <span className="round-item-report">{t('round.none')}</span>
                )}
                {/* 无人接单退款：在每一轮上直接标出原因，不用点开结果卡才知道。 */}
                {item.chainCase && item.result?.reason === 'no_lab' && !item.result?.faultReason && (
                  <span className="round-item-reason">
                    {t(item.labHealth?.shortfall?.length ? 'card.refundNoLab' : 'card.refundNoLabOther')}
                  </span>
                )}
                <span className="round-item-time">{formatTime(item.createdAt)}</span>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
