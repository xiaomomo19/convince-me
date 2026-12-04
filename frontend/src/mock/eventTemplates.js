// 事件类型 → 中文标签、色调、说明模板。事件流只展示，mock 事件明确标注「演示」。

export const EVENT_TYPE = {
  CASE_CREATED: 'CaseCreated',
  FUNDED: 'Funded',
  DRAWN: 'Drawn',
  SHIPPED: 'Shipped',
  RECEIVED: 'Received',
  DEFAULT_RECEIVED: 'DefaultReceived',
  REPORT_SUBMITTED: 'ReportSubmitted',
  PAID: 'Paid',
  TIMED_OUT: 'TimedOut',
  REFUNDED: 'Refunded',
  LAB_SLASHED: 'LabSlashed',
}

export const EVENT_META = {
  [EVENT_TYPE.CASE_CREATED]: { label: 'CaseCreated', tone: 'neutral', desc: 'case 已发起' },
  [EVENT_TYPE.FUNDED]: { label: 'Funded', tone: 'good', desc: '众筹达标，抽签完成' },
  [EVENT_TYPE.DRAWN]: { label: 'Drawn', tone: 'good', desc: '抽签结果上链' },
  [EVENT_TYPE.SHIPPED]: { label: 'Shipped', tone: 'neutral', desc: '发起人声明样品已送达' },
  [EVENT_TYPE.RECEIVED]: { label: 'Received', tone: 'neutral', desc: '实验室手动确认接收' },
  [EVENT_TYPE.DEFAULT_RECEIVED]: { label: 'DefaultReceived', tone: 'warn', desc: '超时未接收，系统默认已接收' },
  [EVENT_TYPE.REPORT_SUBMITTED]: { label: 'ReportSubmitted', tone: 'good', desc: '报告全文已上链，赏金已发放' },
  [EVENT_TYPE.PAID]: { label: 'Paid', tone: 'good', desc: '赏金打给中签实验室' },
  [EVENT_TYPE.TIMED_OUT]: { label: 'TimedOut', tone: 'bad', desc: 'Cron 判定超时' },
  [EVENT_TYPE.REFUNDED]: { label: 'Refunded', tone: 'warn', desc: '赏金扣 1% 抽成后退回出资人' },
  [EVENT_TYPE.LAB_SLASHED]: { label: 'LabSlashed', tone: 'bad', desc: '押金没收，按出资比例分给出资人' },
  DeployerFee: { label: 'DeployerFee', tone: 'warn', desc: '部署人抽成' },
  FaultRefund: { label: 'FaultRefund', tone: 'warn', desc: '平台异常，全额退款' },
}
