import { ACTION, VIEW } from '../state/demoReducer.js'
import { compareReports } from '../state/selectors.js'
import { displayName } from '../utils/identity.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function CompareView() {
  const { state, dispatch } = useDemo()
  const { t, name, subject } = useI18n()
  const result = compareReports(state, state.compareIds)
  const back = () => dispatch({ type: ACTION.NAVIGATE, view: state.previousView === VIEW.REPORTS ? VIEW.REPORTS : VIEW.REPORTS })

  if (!result) {
    return (
      <div className="view-stack">
        <button type="button" className="back-btn" onClick={back}>{t('compare.back')}</button>
        <div className="empty-hint">{t('compare.need')}</div>
      </div>
    )
  }

  const { left, right, rows, conflicts, consistent, byHash, hashSame } = result
  const verdictTone = consistent ? 'same' : 'diff'
  const party = (item) => t('compare.partyMeta', {
    id: item.id,
    round: t('round.n', { n: item.round || 1 }),
    lab: name(item.drawnLabLabel || displayName(item.drawnLabId)),
  })

  return (
    <div className="view-stack">
      <button type="button" className="back-btn" onClick={back}>{t('compare.back')}</button>

      <section className="page-heading">
        <h1>{t('compare.title')}</h1>
        <p>{t('compare.lead')}</p>
      </section>

      <section className={`compare-verdict ${verdictTone}`}>
        <div className="compare-verdict-title">
          {byHash
            ? (hashSame ? t('compare.hashSame') : t('compare.hashDiff'))
            : (consistent ? t('compare.consistent') : t('compare.conflicts', { n: conflicts }))}
        </div>
        <div className="compare-verdict-sub">
          {byHash
            ? t('compare.hashNote')
            : (consistent ? t('compare.consistentNote') : t('compare.conflictNote'))}
        </div>
      </section>

      <section className="card compare-card">
        <div className="compare-heads">
          <div className="compare-party">
            <div className="compare-party-label">{t('compare.reportA')}</div>
            <div className="compare-party-name">{subject(left.subject, left.id)}</div>
            <div className="compare-party-meta">{party(left)}</div>
            <div className="compare-party-hash mono" title={left.reportHash}>{t('compare.fp', { hash: left.reportHash.slice(0, 14) })}</div>
          </div>
          <div className="compare-vs">VS</div>
          <div className="compare-party">
            <div className="compare-party-label">{t('compare.reportB')}</div>
            <div className="compare-party-name">{subject(right.subject, right.id)}</div>
            <div className="compare-party-meta">{party(right)}</div>
            <div className="compare-party-hash mono" title={right.reportHash}>{t('compare.fp', { hash: right.reportHash.slice(0, 14) })}</div>
          </div>
        </div>

        {byHash ? (
          <div className="compare-hash-box">
            <div className="compare-hash-row"><span>{t('compare.hashA')}</span><span className="mono">{left.reportHash}</span></div>
            <div className="compare-hash-row"><span>{t('compare.hashB')}</span><span className="mono">{right.reportHash}</span></div>
            <p className="muted small">{hashSame ? t('compare.hashFootSame') : t('compare.hashFootDiff')}</p>
          </div>
        ) : (
          <table className="compare-table">
            <thead>
              <tr>
                <th>{t('compare.colItem')}</th>
                <th>{t('compare.colA')}</th>
                <th>{t('compare.colB')}</th>
                <th>{t('compare.colFlag')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={`${row.name}-${index}`} className={row.same ? 'row-same' : 'row-diff'}>
                  <td>{row.name}</td>
                  <td>
                    <span className="mono">{row.left?.result || '—'}</span>
                    {row.left && <span className={row.left.pass ? 'verdict pass' : 'verdict fail'}>
                      {row.left.pass ? t('report.pass') : t('report.fail')}
                    </span>}
                  </td>
                  <td>
                    <span className="mono">{row.right?.result || '—'}</span>
                    {row.right && <span className={row.right.pass ? 'verdict pass' : 'verdict fail'}>
                      {row.right.pass ? t('report.pass') : t('report.fail')}
                    </span>}
                  </td>
                  <td>
                    <span className={row.same ? 'compare-flag same' : 'compare-flag diff'}>
                      {row.same ? t('compare.same') : t('compare.diff')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="compare-conclusions">
          <div className="compare-conclusion">
            <div className="conclusion-label">{t('compare.conclusionA')}</div>
            <div>{left.report?.conclusion || t('compare.noText')}</div>
          </div>
          <div className="compare-conclusion">
            <div className="conclusion-label">{t('compare.conclusionB')}</div>
            <div>{right.report?.conclusion || t('compare.noText')}</div>
          </div>
        </div>
      </section>
    </div>
  )
}
