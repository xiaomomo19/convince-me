import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'
import { formatEth } from '../utils/format.js'

// 列表页顶部的全局预警：真链模式下如果没有任何实验室能接单，
// 提前告诉用户「现在发起活动凑满就会立刻被自动退款（赏金扣 1% 抽成）」，别等退款了才发现。
// demo 模式没有 labHealth，组件自动不渲染，不影响本地模拟。
export function LabHealthBanner() {
  const { state } = useDemo()
  const { t } = useI18n()
  const health = state.labHealth

  if (state.isDemo || !health || health.anyEligible) return null

  const empty = health.total === 0
  const short = health.shortfall.length > 0
  const required = formatEth(health.requiredEth)
  const bannerKey = empty ? 'labHealth.bannerEmpty' : (short ? 'labHealth.bannerStake' : 'labHealth.bannerOther')

  return (
    <section className="lab-health-banner" role="status">
      <div className="lab-health-icon" aria-hidden="true">!</div>
      <div className="lab-health-body">
        <div className="lab-health-title">{t('labHealth.title')}</div>
        <p>{t(bannerKey, {
          n: short ? health.shortfall.length : health.total,
          required,
        })}</p>
        {short && (
          <ul className="lab-health-list">
            {health.shortfall.map((lab) => (
              <li key={lab.address}>
                {t('result.labStakeLine', {
                  label: lab.label,
                  stake: formatEth(lab.stakeEth),
                  required,
                })}
              </li>
            ))}
          </ul>
        )}
        <p className="lab-health-fix">{t('labHealth.bannerFix', { required })}</p>
      </div>
    </section>
  )
}
