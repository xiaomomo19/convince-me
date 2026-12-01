import { useState } from 'react'
import { createPortal } from 'react-dom'
import { keccak256, toHex, isHex } from 'viem'
import { ACTION } from '../state/demoReducer.js'
import { availableActions, idleReason, roleInCase } from '../state/selectors.js'
import { STAKE_ETH } from '../mock/demoConfig.js'
import { formatEth } from '../utils/format.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function ActionPanel({ caseData }) {
  const { state, dispatch } = useDemo()
  const { t } = useI18n()
  const [reportText, setReportText] = useState('')
  const [reportHash, setReportHash] = useState('')
  const [hashError, setHashError] = useState('')
  const [pendingFund, setPendingFund] = useState(null)
  const role = roleInCase(caseData, state.identityId)
  const actions = availableActions(state, caseData)
  const reason = idleReason(state, caseData)

  const makeHash = () => {
    if (!reportText.trim()) return
    const hash = keccak256(toHex(reportText.trim()))
    setReportHash(hash)
    setHashError('')
  }

  const send = (item) => {
    const base = { caseId: caseData.id }
    if (item.type === 'FUND') {
      setPendingFund(item)
      return
    }
    if (item.type === 'SUBMIT_REPORT') {
      const hash = reportHash.trim()
      if (!isHex(hash, { size: 32 })) {
        setHashError('action.hashError')
        return
      }
      setHashError('')
      dispatch({
        ...base,
        type: item.type,
        reportHash: hash,
        reportText: reportText.trim() || undefined,
      })
      return
    }
    dispatch({ ...base, type: item.type, amountEth: item.amountEth })
  }

  return (
    <section className="card action-card">
      <div className="card-heading action-heading">
        <div>
          <span className="eyebrow">{t('action.kicker')}</span>
          <h2>{t('action.title')}</h2>
        </div>
        <span className="chip chip-soft">{t('action.role', { role: t(`role.${role}`) })}</span>
      </div>

      <div className="action-grid">
        {actions.length === 0 && (
          <div className="action-idle">
            <span className="idle-mark" aria-hidden="true">◷</span>
            <span>{reason ? t(reason) : t('idle.none')}</span>
          </div>
        )}

        {actions.some((item) => item.needHash) && (
          <div className="hash-input">
            <label htmlFor="report-text">{t('action.reportLabel')}</label>
            <textarea
              id="report-text"
              value={reportText}
              onChange={(event) => setReportText(event.target.value)}
              rows={3}
              placeholder={t('action.reportPh')}
            />
            <button type="button" className="btn btn-secondary btn-sm" onClick={makeHash}>
              {t('action.makeHash')}
            </button>
            <label htmlFor="report-hash">{t('action.hashLabel')}</label>
            <input
              id="report-hash"
              type="text"
              value={reportHash}
              onChange={(event) => { setReportHash(event.target.value); setHashError('') }}
              placeholder={t('action.hashPh')}
              spellCheck={false}
            />
            {hashError && <div className="hash-error">{t(hashError)}</div>}
            <small className="muted">{t('action.stakeNote', { amount: formatEth(STAKE_ETH) })}</small>
          </div>
        )}

        {actions.map((item, index) => (
          <button
            type="button"
            key={`${item.type}-${index}`}
            className={`btn btn-${item.variant || 'primary'}`}
            onClick={() => send(item)}
          >
            {item.labelKey ? t(item.labelKey, item.labelVars) : item.label}
          </button>
        ))}
      </div>

      {pendingFund && createPortal(
        <div className="modal-backdrop confirm-backdrop" onClick={() => setPendingFund(null)}>
          <div
            className="confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fund-confirm-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="fund-confirm-title">{t('fund.confirmTitle')}</h2>
            <p>{t('fund.confirmBody', { subject: caseData.subject, amount: formatEth(pendingFund.amountEth) })}</p>
            <div className="confirm-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setPendingFund(null)}>
                {t('fund.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  dispatch({ caseId: caseData.id, type: 'FUND', amountEth: pendingFund.amountEth })
                  setPendingFund(null)
                }}
              >
                {t('fund.confirmOk')}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </section>
  )
}
