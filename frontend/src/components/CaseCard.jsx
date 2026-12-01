import { displayName } from '../utils/identity.js'
import { shortenAddress } from '../utils/format.js'
import { useI18n } from '../i18n/LocaleContext.jsx'

// 详情页右栏的「案件档案」：只放身份与指纹类字段，金额与出资人已上移到 Hero。
export function CaseCard({ caseData }) {
  const { t, name } = useI18n()
  const params = [
    { label: t('dossier.creator'), value: name(caseData.creatorLabel || displayName(caseData.creatorId)) },
    {
      label: t('dossier.lab'),
      value: caseData.drawnLabId
        ? name(caseData.drawnLabLabel || displayName(caseData.drawnLabId))
        : t('dossier.awaitDraw'),
      highlight: Boolean(caseData.drawnLabId),
    },
    {
      label: t('dossier.reportHash'),
      value: caseData.reportHash ? `${caseData.reportHash.slice(0, 14)}…` : t('dossier.awaitReport'),
      mono: true,
      highlight: Boolean(caseData.reportHash),
    },
    {
      label: t('dossier.subjectHash'),
      value: caseData.subjectHash ? shortenAddress(caseData.subjectHash) : t('dossier.awaitHash'),
      mono: true,
    },
  ]

  return (
    <section className="card dossier-card">
      <div className="card-heading">
        <h2>{t('dossier.title')}</h2>
        <span className="chip chip-soft">{t('dossier.onchain')}</span>
      </div>
      <dl className="dossier-list">
        {params.map((item) => (
          <div className="dossier-row" key={item.label}>
            <dt>{item.label}</dt>
            <dd className={item.mono ? 'mono' : ''}>
              <span className={item.highlight ? 'emphasis' : ''}>{item.value}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
