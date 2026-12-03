import { ACTION } from '../state/demoReducer.js'
import { formatEth } from '../utils/format.js'
import { displayName } from '../utils/identity.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

// 报告卡：链上只有指纹；本机保存了全文时才展示正文，并明确标注「未上链」。
export function ReportCard({ caseData, selectable = false }) {
  const { state, dispatch } = useDemo()
  const { t, name, subject } = useI18n()
  const selected = state.compareIds.includes(caseData.id)
  const items = caseData.report?.items || []
  const lab = name(caseData.drawnLabLabel || displayName(caseData.drawnLabId))

  const openDetail = () => dispatch({ type: ACTION.OPEN_REPORT, reportCaseId: caseData.id })
  const toggleSelect = (event) => {
    event.stopPropagation()
    dispatch({ type: ACTION.TOGGLE_COMPARE, caseId: caseData.id })
  }

  return (
    <article
      className={`card report-card ${selectable ? 'is-selectable' : ''} ${selected ? 'is-selected' : ''}`}
      onClick={openDetail}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => { if (event.key === 'Enter') openDetail() }}
    >
      <div className="report-head">
        <div>
          <div className="report-title">
            {subject(caseData.subject, caseData.id)}
            <span className="round-chip">{t('report.round', { n: caseData.round || 1 })}</span>
          </div>
          <div className="report-meta">
            {t('report.meta', { id: caseData.id, lab, bounty: formatEth(caseData.targetEth) })}
          </div>
        </div>
        {selectable ? (
          <label className="compare-check" onClick={(event) => event.stopPropagation()}>
            <input type="checkbox" checked={selected} onChange={toggleSelect} />
            <span>{t('report.select')}</span>
          </label>
        ) : (
          <span className="status-chip tone-good">{t('report.done')}</span>
        )}
      </div>

      {caseData.report?.fullText ? (
        <>
          <div className="report-summary">
            {caseData.report.onChain
              ? t('report.chainLead')
              : caseData.report.local
                ? t('report.localLead')
                : caseData.report.summary}
          </div>
          {items.length > 0 && (
            <table className="report-table">
              <thead>
                <tr>
                  <th>{t('report.colItem')}</th>
                  <th>{t('report.colResult')}</th>
                  <th>{t('report.colLimit')}</th>
                  <th>{t('report.colVerdict')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row, index) => (
                  <tr key={`${row.name}-${index}`}>
                    <td>{row.name}</td>
                    <td className="mono">{row.result}</td>
                    <td className="mono muted">{row.standard}</td>
                    <td><span className={row.pass ? 'verdict pass' : 'verdict fail'}>{row.pass ? t('report.pass') : t('report.fail')}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!caseData.report.local && caseData.report.conclusion && (
            <div className="report-conclusion"><strong>{t('report.conclusion')}</strong>{caseData.report.conclusion}</div>
          )}
          <div className="report-local-note">{t(caseData.report.onChain ? 'report.chainNote' : 'report.localNote')}</div>
        </>
      ) : (
        <div className="report-summary muted">{t('report.hashOnly')}</div>
      )}

      <div className="report-fingerprint">
        <span>{t('report.fingerprint')}</span>
        <span className="mono truncate" title={caseData.reportHash}>{caseData.reportHash}</span>
      </div>
      <button type="button" className="report-open" onClick={(event) => { event.stopPropagation(); openDetail() }}>
        {t('report.open')}
      </button>
    </article>
  )
}
