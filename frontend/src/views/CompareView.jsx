import { ACTION, VIEW } from '../state/demoReducer.js'
import { compareReports, subjectRounds } from '../state/selectors.js'
import { displayName } from '../utils/identity.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

function leadingNumber(text) {
  const match = String(text || '').trim().match(/^(-?\d+(?:\.\d+)?)/)
  return match ? Number(match[1]) : null
}

function formatDelta(left, right) {
  const a = leadingNumber(left?.result)
  const b = leadingNumber(right?.result)
  if (a == null || b == null) return null
  const places = (value) => {
    const text = String(value)
    const dot = text.indexOf('.')
    return dot === -1 ? 0 : text.length - dot - 1
  }
  const digits = Math.min(6, Math.max(places(a), places(b)))
  const rounded = Number((a - b).toFixed(digits))
  const body = Math.abs(rounded).toFixed(digits)
  if (rounded === 0) return body
  return `${rounded > 0 ? '+' : '−'}${body}`
}

function Reading({ row, t }) {
  if (!row) return <span className="compare-reading is-empty"><span className="mono">—</span></span>
  return (
    <span className="compare-reading">
      <span className="mono">{row.result || '—'}</span>
      <span className={row.pass ? 'verdict pass' : 'verdict fail'}>
        {row.pass ? t('compare.pass') : (row.verdict || t('compare.fail'))}
      </span>
    </span>
  )
}

export function CompareView() {
  const { state, dispatch } = useDemo()
  const { t, name, subject } = useI18n()
  const result = compareReports(state, state.compareIds)
  const backCaseId = result?.left?.id || state.compareIds[0]
  const back = () => {
    const caseId = state.activeCaseId || backCaseId
    dispatch({
      type: ACTION.NAVIGATE,
      view: caseId ? VIEW.ACTIVITY_REPORT : VIEW.REPORTS,
      ...(caseId ? { caseId } : {}),
    })
  }

  if (!result) {
    return (
      <div className="view-stack">
        <button type="button" className="back-btn" onClick={back}>{t('compare.back')}</button>
        <div className="empty-hint">{t('compare.need')}</div>
      </div>
    )
  }

  const { left, right, rows, byHash, leftConclusion, rightConclusion, conclusionSame } = result
  const verdicts = rows.filter((row) => row.flag === 'verdict' || row.flag === 'missing').length
  const valueDiffs = rows.filter((row) => row.flag === 'value').length
  const displayRound = (item) => subjectRounds(state, item.subjectId).find((round) => round.id === item.id)?.round || item.round || 1
  const party = (item) => t('compare.partyMeta', {
    id: item.id,
    round: t('round.n', { n: displayRound(item) }),
    lab: name(item.drawnLabLabel || displayName(item.drawnLabId)),
  })

  return (
    <div className="view-stack">
      <button type="button" className="back-btn" onClick={back}>{t('compare.back')}</button>

      <section className="page-heading">
        <h1>{t('compare.title')}</h1>
        <p>{t('compare.lead')}</p>
      </section>

      <section className="card compare-card">
        <div className="compare-stage">
          <article className="compare-side is-a">
            <span className="compare-side-mark" aria-hidden="true">A</span>
            <div>
              <div className="compare-party-label">{t('compare.reportA')}</div>
              <div className="compare-party-name">{subject(left.subject, left.id)}</div>
              <div className="compare-party-meta">{party(left)}</div>
            </div>
          </article>
          <div className="compare-vs" aria-hidden="true">VS</div>
          <article className="compare-side is-b">
            <span className="compare-side-mark" aria-hidden="true">B</span>
            <div>
              <div className="compare-party-label">{t('compare.reportB')}</div>
              <div className="compare-party-name">{subject(right.subject, right.id)}</div>
              <div className="compare-party-meta">{party(right)}</div>
            </div>
          </article>
        </div>

        {byHash ? (
          <p className="compare-empty">{t('compare.noFindings')}</p>
        ) : (
          <>
            <div className="compare-summary">
              {verdicts > 0 && <span className="is-diff">{t('compare.summaryVerdict', { n: verdicts })}</span>}
              {valueDiffs > 0 && <span className="is-value">{t('compare.summaryValue', { n: valueDiffs })}</span>}
              {verdicts === 0 && valueDiffs === 0 && <span className="is-same">{t('compare.consistent')}</span>}
            </div>
            <table className="compare-table">
              <thead>
                <tr>
                  <th>{t('compare.colItem')}</th>
                  <th>{t('compare.colLimit')}</th>
                  <th className="col-a"><span className="compare-col-mark" aria-hidden="true">A</span>{t('compare.colA')}</th>
                  <th className="col-b"><span className="compare-col-mark" aria-hidden="true">B</span>{t('compare.colB')}</th>
                  <th>{t('compare.colFlag')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const delta = row.flag === 'value' ? formatDelta(row.left, row.right) : null
                  return (
                  <tr key={`${row.name}-${index}`} className={`row-${row.flag}`}>
                    <td className="compare-item">{row.name}</td>
                    <td className="mono compare-limit">{row.left?.limit || row.right?.limit || '—'}</td>
                    <td className={`col-a${row.flag === 'verdict' && row.left && !row.left.pass ? ' cell-bad' : ''}`}>
                      <Reading row={row.left} t={t} />
                    </td>
                    <td className={`col-b${row.flag === 'verdict' && row.right && !row.right.pass ? ' cell-bad' : ''}`}>
                      <Reading row={row.right} t={t} />
                    </td>
                    <td className="compare-gap">
                      {delta ? (
                        <span className="compare-delta">
                          <span className="compare-delta-num">{delta}</span>
                          <span className="compare-delta-hint">A−B</span>
                        </span>
                      ) : (
                        <span className={`compare-flag ${row.flag === 'same' ? 'same' : row.flag === 'value' ? 'value' : 'diff'}`}>
                          {t(`compare.flag${row.flag === 'same' ? 'Same' : row.flag === 'value' ? 'Value' : row.flag === 'verdict' ? 'Verdict' : 'Missing'}`)}
                        </span>
                      )}
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </>
        )}

        {(leftConclusion || rightConclusion) && (
          <div className="compare-conclusions">
            <div className="compare-conclusion is-a">
              <div className="conclusion-label">
                <span className="compare-col-mark" aria-hidden="true">A</span>
                {t('compare.conclusionA')}
                {!conclusionSame && <span className="compare-flag diff">{t('compare.diff')}</span>}
              </div>
              <p>{leftConclusion || t('compare.noText')}</p>
            </div>
            <div className="compare-conclusion is-b">
              <div className="conclusion-label">
                <span className="compare-col-mark" aria-hidden="true">B</span>
                {t('compare.conclusionB')}
                {!conclusionSame && <span className="compare-flag diff">{t('compare.diff')}</span>}
              </div>
              <p>{rightConclusion || t('compare.noText')}</p>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
