import { useEffect, useRef } from 'react'
import { Header } from './components/Header.jsx'
import { useI18n } from './i18n/LocaleContext.jsx'
import { LandingView } from './views/LandingView.jsx'
import { WorkspaceView } from './views/WorkspaceView.jsx'
import { ActivitiesView } from './views/ActivitiesView.jsx'
import { ReportsView } from './views/ReportsView.jsx'
import { VerifyView } from './views/VerifyView.jsx'
import { DetailView } from './views/DetailView.jsx'
import { ActivityReportView } from './views/ActivityReportView.jsx'
import { ReportDetailView } from './views/ReportDetailView.jsx'
import { CompareView } from './views/CompareView.jsx'
import { DemoProvider, useDemo } from './state/DemoContext.jsx'
import { VIEW } from './state/demoReducer.js'

function CurrentView() {
  const { state } = useDemo()
  // 切换视图时回到页首：从长详情页点进报告详情，不该停在滚动后的半截位置。
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [state.view, state.activeCaseId, state.activeReportCaseId])
  switch (state.view) {
    case VIEW.WORKSPACE: return <WorkspaceView />
    case VIEW.ACTIVITIES: return <ActivitiesView />
    case VIEW.REPORTS: return <ReportsView />
    case VIEW.VERIFY: return <VerifyView />
    case VIEW.DETAIL: return <DetailView />
    case VIEW.ACTIVITY_REPORT: return <ActivityReportView />
    case VIEW.REPORT_DETAIL: return <ReportDetailView />
    case VIEW.COMPARE: return <CompareView />
    // 首页只保留三屏叙事。复检工作台在菜单「工作台」里。
    case VIEW.HOME:
    case VIEW.LANDING:
    default: return <LandingView />
  }
}

/**
 * 全站共用一层视频背景。
 * 放在 AppShell 外层，fixed 定位，切视图时组件不卸载 —— 44MB 视频只加载、
 * 只播放一次，首页和其它页面看到的是同一帧画面与同一种颗粒质感。
 */
function SiteBackdrop({ isHome }) {
  const videoRef = useRef(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return undefined
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => {
      if (motion.matches) video.pause()
      else video.play().catch(() => {})
    }
    apply()
    motion.addEventListener('change', apply)
    return () => motion.removeEventListener('change', apply)
  }, [])

  return (
    <div className={`site-backdrop${isHome ? ' is-solo' : ''}`} aria-hidden="true">
      <video
        ref={videoRef}
        className="site-bg-video"
        src="/hero-bg.mp4"
        autoPlay
        muted
        loop
        playsInline
      />
      <div className="site-grain" />
      <div className="site-grid" />
      <div className="site-veil" />
    </div>
  )
}

function AppShell() {
  const { state } = useDemo()
  const { t, msg } = useI18n()
  const isHome = state.view === VIEW.HOME || state.view === VIEW.LANDING
  return (
    <>
      <SiteBackdrop isHome={isHome} />
      {/* 首页 = 纯首屏：链上/操作通知只在活动、报告、验证等页面展示，避免报错条把 100vh
          首屏往下推。连接钱包自身的错误仍由 ConnectWalletModal 内显示，不会被掩盖。 */}
      {!isHome && state.chainError && <div className="notice-bar notice-error">{msg(state.chainError)}</div>}
      {!isHome && state.notice && <div className={`notice-bar notice-${state.notice.kind}`}>{msg(state.notice)}</div>}
      <div className={isHome ? 'app-shell is-home' : 'app-shell'}>
        {/* 菜单栏全站常驻：首页、活动、报告、验证、详情页都是同一条胶囊导航。 */}
        <Header />
        <main className="app-main">
          <CurrentView />
        </main>
        <footer className="site-footer">{t('footer')}</footer>
      </div>
    </>
  )
}

export default function App() {
  return (
    <DemoProvider>
      <AppShell />
    </DemoProvider>
  )
}
