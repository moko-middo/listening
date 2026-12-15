import { useState } from 'react'
import { GOAL, localDate } from '../lib/earnings'
import { graduated, latest, type ListenLog } from '../lib/listening'

const WEEK = ['日', '月', '火', '水', '木', '金', '土']

/** 聞いた数で色の濃さを決める（0 / 少し / 目標達成 / 目標の 2 倍以上） */
const levelOf = (n: number) => (n === 0 ? 0 : n < GOAL ? 1 : n < GOAL * 2 ? 2 : 3)

/** 履歴タブ: がんばった日がひと目で分かるカレンダー（やる気を出すためのもの） */
export function History({ logs }: { logs: ListenLog[] }) {
  const now = new Date()
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))

  const byDay = new Map<string, ListenLog[]>()
  for (const l of logs) {
    const d = localDate(new Date(l.at))
    byDay.set(d, [...(byDay.get(d) ?? []), l])
  }
  const last = latest(logs)
  const done = [...last.values()].filter(graduated).length

  // カレンダーのマス（月の初めの曜日まで空ける）
  const y = month.getFullYear()
  const m = month.getMonth()
  const days = new Date(y, m + 1, 0).getDate()
  const cells: (string | null)[] = [...Array(new Date(y, m, 1).getDay()).fill(null)]
  for (let d = 1; d <= days; d++) cells.push(localDate(new Date(y, m, d)))
  const monthDays = cells.filter((c): c is string => !!c && byDay.has(c))
  const monthCount = monthDays.reduce((s, d) => s + byDay.get(d)!.length, 0)
  const today = localDate(now)
  const isThisMonth = y === now.getFullYear() && m === now.getMonth()


  return (
    <section className="calendar-page">
      <div className="effort">
        <div>
          <strong>{logs.length}</strong>
          <span className="small muted">文聞いた</span>
        </div>
        <div>
          <strong>{logs.length ? Math.round((logs.filter(graduated).length / logs.length) * 100) : 0}%</strong>
          <span className="small muted">一発で🎬</span>
        </div>
        <div>
          <strong>🎬 {done}</strong>
          <span className="small muted">文卒業</span>
        </div>
      </div>

      <div className="cal-head">
        <button className="link-btn" onClick={() => setMonth(new Date(y, m - 1, 1))} aria-label="前の月">
          ‹
        </button>
        <strong>
          {y}年{m + 1}月
        </strong>
        <button className="link-btn" onClick={() => setMonth(new Date(y, m + 1, 1))} disabled={isThisMonth} aria-label="次の月">
          ›
        </button>
      </div>
      <p className="muted small cal-sum">
        この月：{monthDays.length}日・{monthCount}文
      </p>

      <div className="cal">
        {WEEK.map((w) => (
          <span key={w} className="cal-week small muted">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />
          const n = byDay.get(d)?.length ?? 0
          return (
            <div key={d} className={`cal-day lv${levelOf(n)}${d === today ? ' today' : ''}`}>
              <span className="cal-date">{Number(d.slice(8))}</span>
              {n > 0 && <span className="cal-n">{n}</span>}
            </div>
          )
        })}
      </div>
      <p className="muted small cal-legend">
        <span className="cal-key lv1" /> 少し　<span className="cal-key lv2" /> {GOAL}文以上　<span className="cal-key lv3" /> {GOAL * 2}文以上
      </p>

    </section>
  )
}
