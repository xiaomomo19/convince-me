import { useState } from 'react'
import { ACTION, VIEW } from '../state/demoReducer.js'
import { subjectRounds, caseStatusLabel } from '../state/selectors.js'
import { displayName } from '../utils/identity.js'
import { formatEth } from '../utils/format.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

function copyText(text) {
  const fallback = () => {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    try { document.execCommand('copy') } catch { /* 复制不可用时静默 */ }
    document.body.removeChild(area)
  }
  if (!navigator.clipboard?.writeText) {
    fallback()
    return Promise.resolve()
  }
  return navigator.clipboard.writeText(text).catch(() => { fallback() })
}

function filedAt(item) {
  const events = item.events || []
  return events.find((event) => event.type === 'ReportSubmitted')?.at || item.createdAt
}

function stampParts(timestamp) {
  if (!timestamp) return { day: '—', clock: '' }
  const date = new Date(timestamp)
  const lang = typeof document !== 'undefined' && String(document.documentElement.lang || '').startsWith('en')
    ? 'en-GB'
    : 'zh-CN'
  return {
    day: date.toLocaleDateString(lang, { month: '2-digit', day: '2-digit' }),
    clock: date.toLocaleTimeString(lang, { hour12: false, hour: '2-digit', minute: '2-digit' }),
  }
}

// 活动报告：一张大卡片收齐同一标的的全部轮次。对比只在这里勾选。
export function ActivityReportView() {
  const { state, dispatch } = useDemo()
  const { t, name, subject } = useI18n()
  const [copied, setCopied] = useState(false)
  const seed = state.cases[state.activeCaseId]
  const back = () => dispatch({ type: ACTION.NAVIGATE, view: VIEW.REPORTS })

  if (!seed) {
    return (
      <div className="view-stack">
        <button type="button" className="back-btn" onClick={back}>{t('activityReport.back')}</button>
        <div className="empty-hint">{t('activityReport.missing')}</div>
      </div>
    )
  }

  const ordered = seed.subjectId ? subjectRounds(state, seed.subjectId) : [seed]
  const rounds = [...ordered].reverse()
  const latest = ordered[ordered.length - 1] || seed
  const reported = rounds.filter((item) => item.reportHash)
  const reportIds = new Set(reported.map((item) => item.id))
  const selectedHere = state.compareIds.filter((id) => reportIds.has(id))
  const ready = state.compareIds.length === 2
  const creator = name(latest.creatorLabel || displayName(latest.creatorId))

  const openReport = (item) => dispatch({ type: ACTION.OPEN_REPORT, reportCaseId: item.id })
  const toggle = (caseId) => dispatch({ type: ACTION.TOGGLE_COMPARE, caseId })
  const clear = () => {
    state.compareIds.forEach((id) => dispatch({ type: ACTION.TOGGLE_COMPARE, caseId: id }))
  }
  const compare = () => dispatch({
    type: ACTION.NAVIGATE,
    view: VIEW.COMPARE,
    caseId: seed.id,
  })
  const openCase = () => dispatch({ type: ACTION.NAVIGATE, view: VIEW.DETAIL, caseId: latest.id })
  const copyHash = () => {
    if (!latest.subjectHash) return
    copyText(latest.subjectHash).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    })
  }

  return (
    <div className="view-stack">
      <button type="button" className="back-btn" onClick={back}>{t('activityReport.back')}</button>

      <article className="activity-report-card">
        <header className="activity-report-head">
          <div className="activity-report-kicker">
            <span>{t('activityReport.kicker')}</span>
            <em>{t('round.count', { n: rounds.length })}</em>
            <em>{t('activityReport.filed', { n: reported.length, total: rounds.length })}</em>
          </div>
          <h1>{subject(latest.subject, latest.id)}</h1>
          <p>{t('activityReport.lead')}</p>
        </header>

        <div className="activity-report-meta">
          <div className="activity-report-hashline">
            <span>{t('activityReport.subject')}</span>
            <b className="mono">{latest.subjectHash}</b>
            <button type="button" className="activity-report-copy" onClick={copyHash}>
              {copied ? t('activityReport.copied') : t('activityReport.copy')}
            </button>
          </div>
          <p className="activity-report-creator">{t('activityReport.creator')} · {creator}</p>
        </div>

        <div className="round-compare activity-report-compare">
          <span>{t('reports.selected', { n: selectedHere.length })}</span>
          <div>
            {state.compareIds.length > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={clear}>{t('reports.clear')}</button>
            )}
            <button type="button" className="btn btn-primary btn-sm" disabled={!ready} onClick={compare}>
              {t('reports.compare')}
            </button>
          </div>
        </div>

        <ol className="activity-timeline">
          {rounds.map((item) => {
            const status = caseStatusLabel(item)
            const selected = state.compareIds.includes(item.id)
            const lab = name(item.drawnLabLabel || displayName(item.drawnLabId))
            const latestRound = item.id === latest.id
            const stamp = stampParts(filedAt(item))
            const filed = Boolean(item.reportHash) && status.key === 'status.ENDED_SUCCESS'
            return (
              <li className={`activity-round${latestRound ? ' is-latest' : ''}`} key={item.id}>
                <span className="activity-round-dot" aria-hidden="true" />
                <div className="activity-round-card">
                  <div className="activity-round-title">
                    <strong>{t('round.n', { n: item.round || 1 })}</strong>
                    <time dateTime={filedAt(item) ? new Date(filedAt(item)).toISOString() : undefined}>
                      <b>{stamp.clock || '—'}</b>
                      <span>{stamp.day}</span>
                    </time>
                  </div>
                  <div className="activity-round-meta">
                    <span className="activity-round-pill">{lab}</span>
                    <span className="activity-round-pill mono">{formatEth(item.targetEth)}</span>
                  </div>
                  {item.reportHash ? (
                    <button
                      type="button"
                      className="activity-round-hash mono"
                      title={item.reportHash}
                      onClick={() => openReport(item)}
                    >
                      <span>{t('report.fingerprint')}</span>
                      <b>{item.reportHash}</b>
                    </button>
                  ) : (
                    <p className="activity-round-empty">{t('activityReport.none')}</p>
                  )}
                  <div className="activity-round-actions">
                    {item.reportHash && (
                      <label className={`compare-check${selected ? ' is-on' : ''}`}>
                        <input type="checkbox" checked={selected} onChange={() => toggle(item.id)} />
                        <span>{selected ? t('report.inCompare') : t('report.select')}</span>
                      </label>
                    )}
                    {!filed && (
                      <span className={`status-chip tone-${status.tone}`}>{status.key ? t(status.key) : status.text}</span>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>

        <footer className="activity-report-foot">
          <button type="button" className="btn btn-secondary btn-sm" onClick={openCase}>
            {t('activityReport.openCase')}
          </button>
        </footer>
      </article>
    </div>
  )
}
