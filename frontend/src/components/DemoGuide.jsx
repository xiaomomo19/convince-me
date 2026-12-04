import { PHASE } from '../mock/phases.js'
import { ACTION } from '../state/demoReducer.js'
import { useDemo } from '../state/DemoContext.jsx'
import { roleInCase } from '../state/selectors.js'
import { useI18n } from '../i18n/LocaleContext.jsx'

// 模拟模式专用：把「现在该谁点什么」直接写出来。
// 预置案例大多是已结算的历史单，本来就没有按钮；没有这条引导，容易被误认为功能没做。
// 真链模式不显示：真链身份由 MetaMask 决定，没有「切身份」这回事。
const GUIDE_KEYS = {
  [PHASE.DRAFT]: 'guide.draft',
  [PHASE.FUNDING]: 'guide.funding',
  [PHASE.AWAIT_SHIP]: 'guide.ship',
  [PHASE.AWAIT_RECEIVE]: 'guide.receive',
  [PHASE.AWAIT_REPORT]: 'guide.report',
  [PHASE.ENDED_SUCCESS]: 'guide.ended',
  [PHASE.ENDED_REFUND]: 'guide.ended',
}

export function DemoGuide({ caseData }) {
  const { state, dispatch } = useDemo()
  const { t } = useI18n()
  if (!state.isDemo) return null

  const phase = caseData?.phase
  const drawnId = caseData?.drawnLabId
  const lab = drawnId ? t('lab.n', { n: String(drawnId).slice(-1) }) : ''
  const key = caseData
    ? (caseData.waitingDraw && phase === PHASE.FUNDING
      ? 'guide.drawing'
      : GUIDE_KEYS[phase] || 'guide.overview')
    : 'guide.overview'
  const withLab = key === 'guide.receive' || key === 'guide.report'
  const labPhase = phase === PHASE.AWAIT_RECEIVE || phase === PHASE.AWAIT_REPORT
  const canSwitch = labPhase && drawnId && roleInCase(caseData, state.identityId) !== 'drawnLab'

  return (
    <div className="demo-hint demo-guide">
      <strong>{t('guide.kicker')}</strong>
      <span>{withLab ? t(key, { lab }) : t(key)}</span>
      {canSwitch && (
        <button
          type="button"
          className="btn btn-secondary btn-sm guide-switch"
          onClick={() => dispatch({ type: ACTION.SWITCH_IDENTITY, identityId: drawnId })}
        >
          {t('guide.switchTo', { lab })}
        </button>
      )}
    </div>
  )
}
