import { GOAL, type Daily } from '../lib/earnings'

/** 連続日数と今日の進み具合 */
export function DailyBar({ daily }: { daily: Daily }) {
  const { today, streak, doneToday } = daily
  const progress = Math.min(1, today / GOAL)
  const r = 15
  const c = 2 * Math.PI * r
  const left = GOAL - today

  return (
    <div className="daily">
      <div className={`streak${doneToday ? ' lit' : ''}`}>
        <span className="flame">🔥</span>
        <strong>{streak}</strong>
        <span className="small">日連続</span>
      </div>
      <div className="today">
        <svg viewBox="0 0 36 36" className="ring" aria-hidden="true">
          <circle cx="18" cy="18" r={r} className="ring-bg" />
          <circle
            cx="18"
            cy="18"
            r={r}
            className={`ring-fg${doneToday ? ' done' : ''}`}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - progress)}
          />
        </svg>
        <div>
          <strong>
            {today}
            <span className="small muted">/{GOAL}文</span>
          </strong>
          <p className="small muted">
            {doneToday ? '今日の目標達成！' : streak > 0 ? `あと${left}文で${streak + 1}日連続` : `あと${left}文で連続記録スタート`}
          </p>
        </div>
      </div>
    </div>
  )
}
