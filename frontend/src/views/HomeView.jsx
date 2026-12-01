import { useEffect, useState } from 'react'
import { myCaseGroups, globalStats, reportCases, activityCases } from '../state/selectors.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'
import { ActivityCard } from '../components/ActivityCard.jsx'
import { formatEth, shortenAddress } from '../utils/format.js'
import { subscribeWalletName } from '../utils/walletName.js'

function Stat({ value, label }) {
  return (
    <div className="zl-stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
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

  const recent = activityCases(state).slice(0, 4)

  return (
    <div className="zl-stage">
      <header className="zl-hero">
        <p className="zl-kicker">{t(connected ? 'workspace.kicker' : 'home.publicLabel')}</p>
        <h2>
          {connected ? t('workspace.titleA') : t('home.publicTitle')}
          {connected && <span>{t('workspace.titleB')}</span>}
        </h2>
        <p className="zl-lead">{t(connected ? 'workspace.lead' : 'home.publicSub')}</p>
      </header>

      <section className="zl-panel">
        <div className="zl-edge" aria-hidden="true" />
        {connected && (
          <div className="zl-bar">
            <span className="zl-mark" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="14" height="14">
                <path d="M9.2 1.2 3.4 9.1h3.2L6.4 14.8l6.2-8.4H9.2L9.2 1.2Z" fill="currentColor" />
              </svg>
            </span>
            <strong>{t('home.hello', { name: helloName })}</strong>
          </div>
        )}

        <div className="zl-stats">
          <Stat value={stats.totalCases} label={t('home.statAll')} />
          <Stat value={stats.completed} label={t('home.statDone')} />
          <Stat value={formatEth(stats.totalBountyEth)} label={t('home.statBounty')} />
          {connected
            ? <Stat value={who} label={t('home.identity')} />
            : <Stat value={reports.length} label={t('home.statReports')} />}
        </div>

        {connected && (
          <p className="zl-mine">{t('home.mineLine', { created: created.length, joined: joined.length })}</p>
        )}

        <div className="zl-queues">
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
      </section>
    </div>
  )
}
