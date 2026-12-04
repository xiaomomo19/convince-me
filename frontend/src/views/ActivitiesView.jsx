import { useEffect, useRef, useState } from 'react'
import { ACTION, ACTIVITY_FILTER } from '../state/demoReducer.js'
import { filteredActivityCases } from '../state/selectors.js'
import { useDemo } from '../state/DemoContext.jsx'
import { ActivityCard } from '../components/ActivityCard.jsx'
import { LabHealthBanner } from '../components/LabHealthBanner.jsx'
import { IdentitySwitcher } from '../components/IdentitySwitcher.jsx'
import { DemoGuide } from '../components/DemoGuide.jsx'
import { DEFAULT_TIER, TIERS } from '../mock/demoConfig.js'
import { formatEth } from '../utils/format.js'
import { useI18n } from '../i18n/LocaleContext.jsx'

const FILTERS = [
  { key: ACTIVITY_FILTER.ALL, label: 'filter.all' },
  { key: ACTIVITY_FILTER.FUNDING, label: 'filter.funding' },
  { key: ACTIVITY_FILTER.ONGOING, label: 'filter.active' },
  { key: ACTIVITY_FILTER.ENDED, label: 'filter.closed' },
]

function TierMenu({ value, onChange, labelId }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const textOf = (item) => `${t(`tier.${item.tier}`)} · ${formatEth(item.amountEth)}`
  const current = TIERS.find((item) => item.tier === value) || TIERS[0]

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className={`tier-menu${open ? ' is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="tier-menu-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId}
        onClick={() => setOpen((next) => !next)}
      >
        <span>{textOf(current)}</span>
        <i aria-hidden="true" />
      </button>
      {open && (
        <ul className="tier-menu-list" role="listbox" aria-labelledby={labelId}>
          {TIERS.map((item) => (
            <li key={item.tier}>
              <button
                type="button"
                role="option"
                aria-selected={item.tier === value}
                className={item.tier === value ? 'is-on' : ''}
                onClick={() => {
                  onChange(item.tier)
                  setOpen(false)
                }}
              >
                {textOf(item)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function ActivitiesView() {
  const { state, dispatch } = useDemo()
  const { t } = useI18n()
  const demo = state.isDemo
  const cases = filteredActivityCases(state)
  const [subject, setSubject] = useState('')
  const [tier, setTier] = useState(DEFAULT_TIER)

  const create = () => {
    if (!subject.trim()) return
    dispatch({ type: ACTION.CREATE, subject: subject.trim(), tier: Number(tier) })
    setSubject('')
  }

  return (
    <div className="view-stack">
      <section className="page-heading">
        <h1>{t('activities.title')}</h1>
        <p>{t(demo ? 'activities.leadDemo' : 'activities.lead')}</p>
      </section>

      {demo && <div className="demo-hint">{t('demo.hint')}</div>}
      {demo && <DemoGuide />}
      {demo && <IdentitySwitcher />}
      <LabHealthBanner />

      <section className="create-card">
        <header className="create-card-head">
          <p className="create-kicker">{t(demo ? 'activities.onchainDemo' : 'activities.onchain')}</p>
          <h2>{t('activities.create')}</h2>
          <span className="create-index" aria-hidden="true">OPEN</span>
        </header>
        <div className="create-row">
          <label className="create-field">
            <span>{t('activities.subject')}</span>
            <input
              type="text"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              placeholder={t('activities.subjectPh')}
            />
          </label>
          <div className="create-field">
            <span id="activity-tier-label">{t('activities.tier')}</span>
            <TierMenu value={tier} onChange={setTier} labelId="activity-tier-label" />
          </div>
          <button
            type="button"
            className="btn btn-primary create-go"
            onClick={create}
            disabled={!state.walletConnected || !subject.trim()}
          >
            {state.walletConnected
              ? t(demo ? 'activities.submitDemo' : 'activities.submit')
              : t('activities.connectFirst')}
          </button>
        </div>
        <small className="create-note">{t(demo ? 'activities.tierNoteDemo' : 'activities.tierNote')}</small>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <h2>{t('activities.list')}</h2>
          <span className="section-count">{t('activities.count', { n: cases.length })}</span>
        </div>
        <div className="filter-tabs" role="tablist" aria-label={t('activities.filter')}>
          {FILTERS.map((item) => (
            <button
              type="button"
              role="tab"
              aria-selected={state.activityFilter === item.key}
              key={item.key}
              className={`filter-tab ${state.activityFilter === item.key ? 'is-active' : ''}`}
              onClick={() => dispatch({ type: 'SET_ACTIVITY_FILTER', filter: item.key })}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
        {cases.length ? (
          <div className="card-grid">
            {cases.map((item) => <ActivityCard key={item.id} caseData={item} />)}
          </div>
        ) : (
          <div className="empty-hint">
            {state.chainLoading ? t('activities.loading') : t('activities.empty')}
          </div>
        )}
      </section>
    </div>
  )
}
