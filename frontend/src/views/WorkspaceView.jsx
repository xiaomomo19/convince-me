import { HomeView } from './HomeView.jsx'

// 工作台只放内容层。背景沿用全站视频底，不再另铺一层纯黑星空。
export function WorkspaceView() {
  return (
    <div className="workspace-page">
      <HomeView />
    </div>
  )
}
