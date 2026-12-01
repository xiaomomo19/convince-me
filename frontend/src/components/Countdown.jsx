import { formatMMSS } from '../utils/format.js'

export function Countdown({ ms, isUrgent }) {
  if (ms === null || ms === undefined) {
    return <span className="countdown countdown-idle">—</span>
  }
  return (
    <span className={`countdown ${isUrgent ? 'is-urgent' : ''}`}>
      {formatMMSS(ms)}
    </span>
  )
}
