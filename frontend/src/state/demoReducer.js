// 界面状态机：只管视图、筛选、对比、通知和倒计时心跳。
// 真链联调后，case 数据全部来自 datasource，reducer 不再模拟任何链上迁移。

export const ACTION = {
  NAVIGATE: 'NAVIGATE',
  CONNECT_WALLET: 'CONNECT_WALLET',
  DISCONNECT_WALLET: 'DISCONNECT_WALLET',
  SWITCH_IDENTITY: 'SWITCH_IDENTITY',
  CREATE: 'CREATE',
  FUND: 'FUND',
  MARK_SHIPPED: 'MARK_SHIPPED',
  CONFIRM_RECEIVED: 'CONFIRM_RECEIVED',
  DEFAULT_RECEIVED: 'DEFAULT_RECEIVED',
  SUBMIT_REPORT: 'SUBMIT_REPORT',
  FORCE_SETTLE: 'FORCE_SETTLE',
  TIMEOUT: 'TIMEOUT',
  PHASE1_TIMEOUT: 'PHASE1_TIMEOUT',
  REVERIFY: 'REVERIFY',
  OPEN_REPORT: 'OPEN_REPORT',
  TOGGLE_COMPARE: 'TOGGLE_COMPARE',
  RESET: 'RESET',
  SET_NOTICE: 'SET_NOTICE',
  SET_ACTIVITY_FILTER: 'SET_ACTIVITY_FILTER',
}

export const VIEW = {
  LANDING: 'landing',
  HOME: 'home',
  WORKSPACE: 'workspace',
  ACTIVITIES: 'activities',
  REPORTS: 'reports',
  VERIFY: 'verify',
  DETAIL: 'detail',
  ACTIVITY_REPORT: 'activityReport',
  REPORT_DETAIL: 'reportDetail',
  COMPARE: 'compare',
}

export const ACTIVITY_FILTER = {
  ALL: 'all',
  FUNDING: 'funding',
  ONGOING: 'ongoing',
  ENDED: 'ended',
}

export function initialState() {
  return {
    cases: {},
    walletConnected: false,
    identityId: null,
    identityLabel: null,
    view: VIEW.HOME,
    activeCaseId: null,
    activeReportCaseId: null,
    compareIds: [],
    previousView: null,
    activityFilter: ACTIVITY_FILTER.ALL,
    notice: null,
    tick: 0,
  }
}

export function demoReducer(state, action) {
  switch (action.type) {
    case '__TICK__':
      return { ...state, tick: Date.now() }

    case ACTION.SET_NOTICE:
      return { ...state, notice: action.notice || null }

    case ACTION.DISCONNECT_WALLET:
      return { ...state, walletConnected: false, identityId: null, identityLabel: null, view: VIEW.HOME }

    case ACTION.SWITCH_IDENTITY:
      // 真链版身份由 MetaMask 决定，不能手动切换。
      return state

    case ACTION.SET_ACTIVITY_FILTER:
      return { ...state, activityFilter: action.filter }

    case ACTION.TOGGLE_COMPARE: {
      // 案件数据在链快照里，不在这份界面状态里，所以这里只记录选中的编号。
      const id = Number(action.caseId)
      if (!Number.isInteger(id)) return state
      const exists = state.compareIds.includes(id)
      if (exists) return { ...state, compareIds: state.compareIds.filter((item) => item !== id) }
      if (state.compareIds.length >= 2) return { ...state, compareIds: [state.compareIds[1], id] }
      return { ...state, compareIds: [...state.compareIds, id] }
    }

    case ACTION.NAVIGATE:
      return {
        ...state,
        previousView: action.caseId || action.reportCaseId ? state.view : state.previousView,
        view: action.view ?? state.view,
        activeCaseId: action.caseId ?? null,
        activeReportCaseId: action.reportCaseId ?? null,
      }

    case ACTION.OPEN_REPORT:
      return {
        ...state,
        previousView: state.view,
        view: VIEW.REPORT_DETAIL,
        activeReportCaseId: action.reportCaseId,
      }

    case ACTION.RESET:
      return initialState()

    case ACTION.CONNECT_WALLET:
    case ACTION.CREATE:
    case ACTION.FUND:
    case ACTION.MARK_SHIPPED:
    case ACTION.CONFIRM_RECEIVED:
    case ACTION.SUBMIT_REPORT:
    case ACTION.REVERIFY:
    case ACTION.TIMEOUT:
    case ACTION.PHASE1_TIMEOUT:
    case ACTION.DEFAULT_RECEIVED:
      // 这些动作由 DemoContext 转给数据源，reducer 不本地改状态。
      return state

    default:
      return state
  }
}
