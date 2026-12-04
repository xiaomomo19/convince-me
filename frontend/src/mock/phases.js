import { PHASE_DURATION_MS } from './demoConfig.js'

export const PHASE = {
  DRAFT: 'DRAFT',
  FUNDING: 'FUNDING',
  AWAIT_SHIP: 'AWAIT_SHIP',
  AWAIT_RECEIVE: 'AWAIT_RECEIVE',
  AWAIT_REPORT: 'AWAIT_REPORT',
  ENDED_SUCCESS: 'ENDED_SUCCESS',
  ENDED_REFUND: 'ENDED_REFUND',
}

export const PHASE_META = {
  [PHASE.DRAFT]: {
    title: '未发起',
    hint: '点「发起 case」开始演示',
    timeoutText: '',
  },
  [PHASE.FUNDING]: {
    title: '凑钱中',
    hint: '切到出资人身份凑钱，达标后抽签',
    timeoutText: '',
  },
  [PHASE.AWAIT_SHIP]: {
    title: '① 待送达',
    hint: '请发起人点「已送达」',
    timeoutText: '超时：赏金扣 1% 抽成后退回，不罚押金',
    durationMs: PHASE_DURATION_MS.AWAIT_SHIP,
  },
  [PHASE.AWAIT_RECEIVE]: {
    title: '② 待接收',
    hint: '等待接收；不点则 5 分钟后自动接收',
    timeoutText: '超时：默认已接收，进入第③段',
    durationMs: PHASE_DURATION_MS.AWAIT_RECEIVE,
  },
  [PHASE.AWAIT_REPORT]: {
    title: '③ 待交报告',
    hint: '请中签实验室提交报告全文',
    timeoutText: '超时：赏金扣 1% 抽成后退回 + 押金罚给出资人',
    durationMs: PHASE_DURATION_MS.AWAIT_REPORT,
  },
  [PHASE.ENDED_SUCCESS]: {
    title: '已结束 · 已打赏金',
    hint: '报告全文已上链，赏金自动打给实验室',
    timeoutText: '',
  },
  [PHASE.ENDED_REFUND]: {
    title: '已结束 · 已退款',
    hint: '超时退款，押金罚给出资人',
    timeoutText: '',
  },
}

// 三段进度条要展示的阶段顺序（结束态三段都完成）。
export const TIMELINE_PHASES = [
  PHASE.AWAIT_SHIP,
  PHASE.AWAIT_RECEIVE,
  PHASE.AWAIT_REPORT,
]

export const PHASE_ORDER = [
  PHASE.DRAFT,
  PHASE.FUNDING,
  PHASE.AWAIT_SHIP,
  PHASE.AWAIT_RECEIVE,
  PHASE.AWAIT_REPORT,
  PHASE.ENDED_SUCCESS,
  PHASE.ENDED_REFUND,
]
