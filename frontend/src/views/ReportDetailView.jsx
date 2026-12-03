import { useState } from 'react'
import { keccak256, toHex } from 'viem'
import { ACTION, VIEW } from '../state/demoReducer.js'
import { subjectRounds, caseStatusLabel } from '../state/selectors.js'
import { formatEth, formatTime, shortenAddress } from '../utils/format.js'
import { displayName } from '../utils/identity.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'
import { builtinReportByHash } from '../mock/builtinReports.js'

function findCase(cases, id) {
  if (id == null || !cases) return null
  return cases[id] || cases[Number(id)] || null
}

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

// 正文取数优先级：① 链上全文（新单，权威）→ ② 本机存的（旧单）→ ③ 内置演示文本（旧单兜底，重算指纹复核）。
// 内置文本若被改动，指纹必然对不上，页面就只显示指纹、不显示正文。
function resolveReportText(caseData) {
  const report = caseData.report
  if (report?.onChain && report.fullText) return { text: report.fullText, source: 'chain' }
  const local = report?.fullText
  if (local) return { text: local, source: 'local' }
  const hash = caseData.reportHash
  const builtin = builtinReportByHash(hash)
  if (!builtin) return { text: null, source: null }
  try {
    const recomputed = keccak256(toHex(builtin.trim()))
    if (recomputed.toLowerCase() !== String(hash).toLowerCase()) {
      return { text: null, source: null }
    }
  } catch {
    return { text: null, source: null }
  }
  return { text: builtin, source: 'builtin' }
}

export function ReportDetailView() {
  const { state, dispatch } = useDemo()
  const { t, name, subject } = useI18n()
  const [copied, setCopied] = useState(false)
  const caseData = findCase(state.cases, state.activeReportCaseId)
  const fromActivity = state.previousView === VIEW.ACTIVITY_REPORT && state.activeCaseId
  const back = () => dispatch({
    type: ACTION.NAVIGATE,
    view: fromActivity ? VIEW.ACTIVITY_REPORT : VIEW.REPORTS,
    ...(fromActivity ? { caseId: state.activeCaseId } : {}),
  })
  const copyFull = () => {
    if (!fullText) return
    copyText(fullText).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    })
  }

  if (!caseData || !caseData.reportHash) {
    return (
      <div className="view-stack detail-view">
        <button type="button" className="back-btn" onClick={back}>{t(fromActivity ? 'report.backActivity' : 'report.back')}</button>
        <div className="empty-hint">{t('report.missing')}</div>
      </div>
    )
  }

  const events = caseData.events || []
  const filedAt = events.find((event) => event.type === 'ReportSubmitted')?.at || caseData.createdAt
  const orderedRounds = subjectRounds(state, caseData.subjectId)
  const displayRound = orderedRounds.find((item) => item.id === caseData.id)?.round || caseData.round || 1
  const rounds = [...orderedRounds].reverse()
  const status = caseStatusLabel(caseData)
  const lab = name(caseData.drawnLabLabel || displayName(caseData.drawnLabId))
  const creator = name(caseData.creatorLabel || displayName(caseData.creatorId))
  const { text: fullText, source: textSource } = resolveReportText(caseData)
  const openActivityReport = () => dispatch({ type: ACTION.NAVIGATE, view: VIEW.ACTIVITY_REPORT, caseId: caseData.id })

  return (
    <div className="view-stack detail-view report-detail">
      <div className="detail-crumb">
        <button type="button" className="back-btn" onClick={back}>{t(fromActivity ? 'report.backActivity' : 'report.back')}</button>
        <span className="crumb-path">{t('report.filed', { id: caseData.id, time: formatTime(filedAt) })}</span>
      </div>

      <section className="case-hero">
        <div className="case-hero-head">
          <div className="case-hero-identity">
            <div className="case-hero-kicker">
              <span>{t('report.kicker')}</span>
              <span className="kicker-sep" aria-hidden="true">/</span>
              <span>#{String(caseData.id).padStart(2, '0')}</span>
              <span className="kicker-sep" aria-hidden="true">/</span>
              <span>{t('round.n', { n: displayRound })}</span>
            </div>
            <h1>{subject(caseData.subject, caseData.id)}</h1>
            <div className="case-hero-sub">
              <span className="case-hash-label">{t('report.fingerprint')}</span>
              <span className="mono report-hash" title={caseData.reportHash}>{caseData.reportHash}</span>
            </div>
          </div>
          <div className="case-hero-status">
            <span className={`status-chip tone-${status.tone}`}>{status.key ? t(status.key) : status.text}</span>
            <span className="eyebrow">{lab}</span>
          </div>
        </div>
        <div className="case-hero-metrics">
          <div className="hero-metric">
            <span className="hero-metric-label">{t('report.bounty')}</span>
            <strong className="mono">{formatEth(caseData.targetEth)}</strong>
          </div>
          <div className="hero-metric">
            <span className="hero-metric-label">{t('report.creator')}</span>
            <strong>{creator}</strong>
          </div>
          <div className="hero-metric">
            <span className="hero-metric-label">{t('report.lab')}</span>
            <strong>{lab}</strong>
          </div>
        </div>
      </section>

      <div className="detail-grid">
        <div className="detail-left">
          <section className="card report-body-card">
            <div className="card-heading">
              <h2>{t('report.bodyTitle')}</h2>
              {fullText && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={copyFull}>
                  {copied ? t('report.copied') : t('report.copyFull')}
                </button>
              )}
            </div>
            {fullText ? (
              <>
                <p className="report-local-lead">
                  {t(textSource === 'chain' ? 'report.chainLead' : textSource === 'builtin' ? 'report.builtinLead' : 'report.localLead')}
                </p>
                <pre className="report-fulltext">{fullText}</pre>
                <p className="report-local-note">
                  {t(textSource === 'chain' ? 'report.chainNote' : textSource === 'builtin' ? 'report.builtinNote' : 'report.localNote')}
                </p>
              </>
            ) : (
              <div className="report-hash-only">
                <strong>{t('report.noTextTitle')}</strong>
                <p>{t('report.hashOnly')}</p>
              </div>
            )}
          </section>
        </div>

        <div className="detail-right">
          <section className="card">
            <div className="card-heading">
              <h2>{t('report.facts')}</h2>
            </div>
            <dl className="dossier-list">
              <div className="dossier-row">
                <dt>{t('report.subjectHash')}</dt>
                <dd className="mono" title={caseData.subjectHash}>{shortenAddress(caseData.subjectHash)}</dd>
              </div>
              <div className="dossier-row">
                <dt>{t('report.creator')}</dt>
                <dd>{creator}</dd>
              </div>
              <div className="dossier-row">
                <dt>{t('report.lab')}</dt>
                <dd>{lab}</dd>
              </div>
            </dl>
            <div className="report-detail-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={openActivityReport}>
                {t('report.viewCase')}
              </button>
            </div>
          </section>

          <section className="section-block">
            <div className="section-heading">
              <h2>{t('report.other')}</h2>
              <span className="section-count">{t('report.rounds', { n: rounds.length })}</span>
            </div>
            <div className="round-list">
              {rounds.map((item) => {
                const itemStatus = caseStatusLabel(item)
                const current = item.id === caseData.id
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`round-row${current ? ' is-current' : ''}`}
                    onClick={() => (item.reportHash
                      ? dispatch({ type: ACTION.OPEN_REPORT, reportCaseId: item.id })
                      : dispatch({ type: ACTION.NAVIGATE, view: VIEW.DETAIL, caseId: item.id }))}
                  >
                    <span className="round-no">{t('round.n', { n: item.round || 1 })}</span>
                    <span className="round-subject">#{item.id} · {name(item.drawnLabLabel || displayName(item.drawnLabId))}</span>
                    <span className={`status-chip tone-${itemStatus.tone}`}>{itemStatus.key ? t(itemStatus.key) : itemStatus.text}</span>
                    <span className="round-go">{item.reportHash ? t('round.report') : t('round.activity')}</span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
