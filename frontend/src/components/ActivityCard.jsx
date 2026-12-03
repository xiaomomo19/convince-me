import { ACTION, VIEW } from '../state/demoReducer.js'
import { caseStatusLabel } from '../state/selectors.js'
import { formatEth } from '../utils/format.js'
import { displayName } from '../utils/identity.js'
import { useDemo } from '../state/DemoContext.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

export function ActivityCard({ caseData, relation, relationKey }) {
  const { state, dispatch } = useDemo()
  const { t, name, subject } = useI18n()
  const status = caseStatusLabel(caseData)
  const pct = Math.min(100, caseData.targetEth > 0 ? (caseData.raisedEth / caseData.targetEth) * 100 : 0)
  const who = name(caseData.creatorLabel || displayName(caseData.creatorId))
  const relationText = relationKey ? t(relationKey) : relation

  return (
    <article className="activity-card">
      {/* Vaultra 氛围层：品红/红/蓝渐变辉光 + 旋转点阵球 + 编号水印。纯装饰，不影响交互。 */}
      <div className="ac-aura" aria-hidden="true" />
      <div className="ac-orb" aria-hidden="true" />
      <span className="ac-index" aria-hidden="true">{String(caseData.id).padStart(2, '0')}</span>

      <div className="activity-head">
        <div className="ac-head-main">
          <div className="ac-eyebrow"><i aria-hidden="true" />{state.isDemo ? 'DEMO / CASE' : 'ON-CHAIN / CASE'}</div>
          <div className="activity-title">{subject(caseData.subject, caseData.id)}</div>
          <div className="activity-meta">
            {t('card.creator', { name: who, id: caseData.id })}
            {relationText && <span className="relation-chip">{relationText}</span>}
          </div>
        </div>
        <span className={`status-chip tone-${status.tone}`}>{status.key ? t(status.key) : status.text}</span>
      </div>

      <div className="progress-block">
        <div className="progress-line">
          <span>{t('card.raised', { amount: '' })}<b>{formatEth(caseData.raisedEth)}</b></span>
          <span>{t('card.target', { amount: formatEth(caseData.targetEth) })}</span>
        </div>
        <div className="progress-track">
          <span className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="ac-progress-foot">
          <span className="ac-pct">{Math.round(pct)}%</span>
          <span>{t('card.stakeLine', { stake: formatEth(caseData.stakeEth), n: caseData.funders.length })}</span>
        </div>
      </div>

      {caseData.drawnLabId && (
        <div className="activity-lab">
          <span>{t('detail.drawnKicker')}</span>
          <strong>{name(caseData.drawnLabLabel || displayName(caseData.drawnLabId))}</strong>
        </div>
      )}

      {/* 无人接单退款：把「为什么退」写在列表卡片上，不用点进详情才知道。 */}
      {caseData.chainCase && caseData.result?.reason === 'no_lab' && !caseData.result?.faultReason && (
        <div className="activity-refund-reason">
          <i aria-hidden="true" />
          <span>{t(
            caseData.labHealth?.shortfall?.length
              ? 'card.refundNoLab'
              : 'card.refundNoLabOther',
          )}</span>
        </div>
      )}

      <div className="activity-foot">
        <span className="activity-detail">{t(state.isDemo ? 'card.demo' : 'card.chain', { id: caseData.id })}</span>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => dispatch({ type: ACTION.NAVIGATE, view: VIEW.DETAIL, caseId: caseData.id })}
        >
          {t('card.open')}
        </button>
      </div>
    </article>
  )
}
