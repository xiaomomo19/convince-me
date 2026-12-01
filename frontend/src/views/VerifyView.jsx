import { useMemo, useState } from 'react'
import { useDemo } from '../state/DemoContext.jsx'
import { verifyLookup, caseStatusLabel } from '../state/selectors.js'
import { formatEth, formatTime, shortenAddress } from '../utils/format.js'
import { displayName } from '../utils/identity.js'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function VerifyView() {
  const { state } = useDemo()
  const { t, name, detail, subject: subjectText } = useI18n()
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const result = useMemo(() => verifyLookup(state, submitted), [state, submitted])
  const searched = submitted.trim().length > 0

  const doSearch = (event) => {
    event.preventDefault()
    setSubmitted(query)
  }

  return (
    <div className="view-stack">
      <section className="page-heading">
        <h1>{t('verify.title')}</h1>
        <p>{t('verify.lead')}</p>
      </section>

      <section className="card verify-search-card">
        <form className="verify-form" onSubmit={doSearch}>
          <label className="verify-label" htmlFor="verify-query">{t('verify.query')}</label>
          <div className="verify-form-row">
            <input
              id="verify-query"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('verify.ph')}
              spellCheck={false}
            />
            <button type="submit" className="btn btn-primary">{t('verify.submit')}</button>
          </div>
        </form>
        <div className="verify-hint">{t('verify.hintBefore')} <button type="button" className="link-btn" onClick={() => { setQuery('1'); setSubmitted('1') }}>1</button> {t('verify.hintAfter')}</div>
      </section>

      {searched && !result && (
        <section className="card verify-empty">
          <div className="verify-empty-title">{t('verify.missing')}</div>
          <div className="muted small">{t('verify.missingSub')}</div>
        </section>
      )}

      {result && (
        <>
          <section className="card verify-summary">
            <div className="verify-summary-head">
              <div>
                <div className="verify-case-title">{subjectText(result.caseData.subject, result.caseData.id)}</div>
                <div className="muted small">{t('verify.meta', {
                  id: result.caseData.id,
                  name: name(result.caseData.creatorLabel || displayName(result.caseData.creatorId)),
                  bounty: formatEth(result.caseData.targetEth),
                })}</div>
              </div>
              <span className={`status-chip tone-${caseStatusLabel(result.caseData).tone}`}>{caseStatusLabel(result.caseData).key ? t(caseStatusLabel(result.caseData).key) : caseStatusLabel(result.caseData).text}</span>
            </div>
            <div className={`verify-verdict ${result.passed === result.matched ? 'is-pass' : 'is-fail'}`}>
              {result.passed === result.matched
                ? t('verify.pass', { passed: result.passed, matched: result.matched })
                : t('verify.fail', { passed: result.passed, matched: result.matched })}
            </div>
            <div className="verify-verdict-sub">{t('verify.note')}</div>
          </section>

          <section className="card verify-checklist">
            <div className="card-heading">
              <h2>{t('verify.list')}</h2>
              <span className="chip chip-soft">{t('verify.items', { n: result.matched })}</span>
            </div>
            <div className="check-list">
              <div className="check-row">
                <span className={`check-mark ${result.subjectCheck.ok ? 'ok' : 'bad'}`}>{result.subjectCheck.ok ? '✓' : '✗'}</span>
                <div className="check-body">
                  <div className="check-title">{t('verify.subjectHash', { subject: subjectText(result.caseData.subject, result.caseData.id) })}</div>
                  <div className="check-detail mono">{t('verify.shown', { shown: shortenAddress(result.subjectCheck.shownHash), recalc: shortenAddress(result.subjectCheck.recalculatedHash) })}</div>
                </div>
              </div>
              {result.checks.map((check) => (
                <div key={check.id} className="check-row">
                  <span className={`check-mark ${check.ok ? 'ok' : 'bad'}`}>{check.ok ? '✓' : '✗'}</span>
                  <div className="check-body">
                    <div className="check-title">
                      {t(`event.${check.type}`)}
                      <span className="check-time">{formatTime(check.at)} · {name(check.actorLabel)}</span>
                    </div>
                    <div className="check-detail">{detail(check.detail)}</div>
                    <div className="check-detail mono">{t('verify.tx', { hash: shortenAddress(check.shownHash) })}</div>
                    {check.explorer && (
                      <a className="check-link" href={check.explorer} target="_blank" rel="noreferrer">{t('verify.explorer')}</a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
