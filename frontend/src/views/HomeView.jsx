import { useEffect, useState } from 'react'
import { myCaseGroups, globalStats, myLedgerStats, reportCases, activityCases } from '../state/selectors.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'
import { ActivityCard } from '../components/ActivityCard.jsx'
import { formatEth, shortenAddress } from '../utils/format.js'
import { subscribeWalletName } from '../utils/walletName.js'

function Stat({ value, label, meter, live }) {
  return (
    <div className={`zl-stat${live ? ' is-live' : ''}`}>
      <span>{live && <em />}{label}</span>
      <strong>{value}</strong>
      <b aria-hidden="true" style={{ width: `${meter}%` }} />
    </div>
  )
}

function HelloName({ name }) {
  const cut = name.indexOf(' · ')
  if (cut < 0) return <strong>{name}</strong>
  return (
    <>
      <strong>{name.slice(0, cut)}</strong>
      <em className="mono">{name.slice(cut + 3)}</em>
    </>
  )
}

function Amount({ value }) {
  const text = formatEth(value)
  const cut = text.lastIndexOf(' ')
  if (cut < 0) return <strong className="zl-amount">{text}</strong>
  return (
    <strong className="zl-amount">
      {text.slice(0, cut)}
      <small>{text.slice(cut)}</small>
    </strong>
  )
}

function Queue({ title, count, empty, children }) {
  return (
    <section className="zl-queue">
      <div className="zl-queue-head">
        <h2>{title}</h2>
        <span>{count}</span>
      </div>
      {children || (empty ? <div className="zl-empty">{empty}</div> : null)}
    </section>
  )
}

export function HomeView() {
  const { state } = useDemo()
  const { t, name } = useI18n()
  const connected = state.walletConnected
  const stats = globalStats(state)
  const ledger = myLedgerStats(state)
  const reports = reportCases(state)
  const { created, joined } = myCaseGroups(state)
  const [walletName, setWalletName] = useState(null)
  useEffect(() => {
    if (!state.walletConnected || state.isDemo || !state.identityId) {
      setWalletName(null)
      return undefined
    }
    return subscribeWalletName(state.identityId, setWalletName)
  }, [state.walletConnected, state.isDemo, state.identityId])
  const who = state.identityLabel ? name(state.identityLabel) : t('home.helloFallback')
  const shortAddr = !state.isDemo && state.identityId ? shortenAddress(state.identityId) : ''
  const labelIsAddress = Boolean(shortAddr) && (!state.identityLabel || who === '—' || who === shortAddr)
  const helloName = labelIsAddress && walletName ? `${walletName} · ${shortAddr}` : who

  const openCases = activityCases(state)
  const mineIds = new Set([...created, ...joined].map((item) => item.id))
  const live = openCases.filter((item) => !mineIds.has(item.id)).slice(0, 2)
  const newest = Object.values(state.cases).sort((a, b) => b.createdAt - a.createdAt).slice(0, 4)
  const recent = openCases.length ? openCases.slice(0, 4) : newest
  const total = Math.max(stats.totalCases, 1)
  const meters = {
    all: stats.totalCases ? 100 : 0,
    done: Math.round((stats.completed / total) * 100),
    live: Math.round((openCases.length / total) * 100),
    reports: Math.round((reports.length / total) * 100),
    eth: stats.totalBountyEth > 0
      ? Math.max(12, Math.min(100, Math.round((ledger.amountEth / stats.totalBountyEth) * 100)))
      : 0,
  }

  return (
    <div className="zl-stage">
      <header className="page-heading">
        <h1>{t('workspace.title')}</h1>
        <p>{t(connected ? 'workspace.lead' : 'home.publicSub')}</p>
      </header>

      <section className="zl-panel">
        <div className="zl-edge" aria-hidden="true" />
        <div className="zl-bento">
          {connected ? (
            <div className="zl-identity">
              <span className="zl-orb" aria-hidden="true" />
              <div className="zl-bar">
                <span className="zl-mark" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <rect x="3" y="6.5" width="18" height="12" rx="2.2" />
                    <path d="M3 10h18" />
                    <path d="M15.5 14.2h2.2" strokeLinecap="round" />
                  </svg>
                </span>
                <p className="zl-hello">
                  <span>{t('home.helloLead')}</span>
                  <HelloName name={helloName} />
                </p>
              </div>
              <div className="zl-fortune">
                <span>{t(ledger.labelKey)}</span>
                <Amount value={ledger.amountEth} />
                <b aria-hidden="true" style={{ width: `${meters.eth}%` }} />
              </div>
            </div>
          ) : (
            <div className="zl-identity">
              <span className="zl-orb" aria-hidden="true" />
              <p className="zl-hello">
                <span>{t('home.publicKicker')}</span>
              </p>
              <div className="zl-fortune">
                <span>{t('home.statBounty')}</span>
                <Amount value={stats.totalBountyEth} />
                <b aria-hidden="true" style={{ width: stats.totalBountyEth ? '100%' : '0%' }} />
              </div>
              <p className="zl-identity-note">{t('home.publicNote')}</p>
            </div>
          )}

          <div className="zl-stats">
            <Stat value={stats.totalCases} label={t('home.statAll')} meter={meters.all} />
            <Stat value={stats.completed} label={t('home.statDone')} meter={meters.done} />
            <Stat value={openCases.length} label={t('home.statLive')} meter={meters.live} live={openCases.length > 0} />
            {!connected && <Stat value={reports.length} label={t('home.statReports')} meter={meters.reports} />}
          </div>
        </div>

        <div className={connected ? 'zl-queues' : 'zl-queues is-single'}>
          {connected ? (
            <>
              <Queue title={t('home.created')} count={t('home.count', { n: created.length })} empty={t('home.emptyCreated')}>
                {created.length ? (
                  <div className="card-grid">
                    {created.map((item) => <ActivityCard key={item.id} caseData={item} relationKey="relation.created" />)}
                  </div>
                ) : null}
              </Queue>
              <Queue title={t('home.joined')} count={t('home.count', { n: joined.length })} empty={t('home.emptyJoined')}>
                {joined.length ? (
                  <div className="card-grid">
                    {joined.map((item) => <ActivityCard key={item.id} caseData={item} relationKey="relation.joined" />)}
                  </div>
                ) : null}
              </Queue>
            </>
          ) : (
            <Queue title={t('home.recent')} count={t('home.recentHint')}>
              {recent.length ? (
                <div className="card-grid">
                  {recent.map((item) => <ActivityCard key={item.id} caseData={item} />)}
                </div>
              ) : null}
            </Queue>
          )}
        </div>

        {connected && live.length > 0 && (
          <div className="zl-queues is-single">
            <Queue title={t('home.liveQueue')} count={t('home.count', { n: live.length })}>
              <div className="card-grid">
                {live.map((item) => <ActivityCard key={item.id} caseData={item} />)}
              </div>
            </Queue>
          </div>
        )}
      </section>
    </div>
  )
}
