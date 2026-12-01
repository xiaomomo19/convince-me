import { ACTION, VIEW } from '../state/demoReducer.js'
import { subjectRounds, caseStatusLabel } from '../state/selectors.js'
import { displayName } from '../utils/identity.js'
import { formatEth, formatTime } from '../utils/format.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

// 详情页的「本标的复检记录」：每轮一行，按时间排成序列，有报告的进报告详情。
export function RoundTimeline({ caseData }) {
  const { state, dispatch } = useDemo()
  const { t, name } = useI18n()
  const rounds = subjectRounds(state, caseData.subjectId)
  const open = (item) => item.reportHash
    ? dispatch({ type: ACTION.OPEN_REPORT, reportCaseId: item.id })
    : dispatch({ type: ACTION.NAVIGATE, view: VIEW.DETAIL, caseId: item.id })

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
          const next = item.reportHash ? t('round.report') : t('round.activity')
          return (
            <button
              type="button"
              key={item.id}
              className={`round-item ${isCurrent ? 'is-current' : ''}`}
              onClick={() => open(item)}
            >
              <span className="round-item-dot" aria-hidden="true" />
              <span className="round-item-body">
                <span className="round-item-top">
                  <strong>{t('round.n', { n: item.round || 1 })}</strong>
                  <span className={`status-chip tone-${status.tone}`}>{status.key ? t(status.key) : status.text}</span>
                  {isCurrent && <span className="round-current-chip">{t('round.current')}</span>}
                </span>
                <span className="round-item-meta">
                  #{item.id} · {name(item.drawnLabLabel || displayName(item.drawnLabId))} · {formatEth(item.targetEth)}
                </span>
                <span className="round-item-report">
                  {item.reportHash
                    ? t('round.hash', { hash: item.reportHash.slice(0, 14) })
                    : t('round.none')}
                </span>
                <span className="round-item-time">
                  {t('round.when', { time: formatTime(item.createdAt), next })}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
