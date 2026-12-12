import { useState } from 'react'
import { localDate } from '../lib/earnings'
import { describe, graduated, groupsOf, latest, LEVELS, REASONS, type ListenLog } from '../lib/listening'

const md = (date: string) => {
  const d = new Date(`${date}T12:00:00`)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/** 最初に出す日数（「もっと見る」で全部） */
const DAYS = 7

/** 履歴タブ: 引っかかりの内訳と、日ごとに聞いた文 */
export function History({ logs }: { logs: ListenLog[] }) {
  const [all, setAll] = useState(false)
  const last = latest(logs)
  const weak = [...last.values()].filter((l) => !graduated(l)).length
  const counted = logs.filter((l) => l.level)
  const levelCount = (id: string) => counted.filter((l) => l.level === id).length
  const reasonCount = (id: string) => counted.filter((l) => groupsOf(l).includes(id as never)).length

  const days = new Map<string, ListenLog[]>()
  for (const l of [...logs].sort((a, b) => b.at.localeCompare(a.at))) {
    const d = localDate(new Date(l.at))
    days.set(d, [...(days.get(d) ?? []), l])
  }
  const list = [...days.entries()]

  if (logs.length === 0) return <p className="muted small">まだ記録がありません。「聞く」タブで聞くと、ここに入ります。</p>

  return (
    <section className="listen-history">
      <h3 className="section-title">これまで</h3>
      <p className="small">
        聞いた文 {last.size}文（のべ {logs.length}回）・卒業 {last.size - weak}文・聞き取り苦手 {weak}文
      </p>

      <h3 className="section-title">どこまで届いたか</h3>
      <ul className="breakdown small">
        {LEVELS.map((l) => (
          <li key={l.id}>
            <span>{l.label}</span>
            <strong>{levelCount(l.id)}</strong>
          </li>
        ))}
      </ul>

      <h3 className="section-title">一番の引っかかり</h3>
      <ul className="breakdown small">
        {REASONS.map((r) => (
          <li key={r.id}>
            <span>{r.label}</span>
            <strong>{reasonCount(r.id)}</strong>
          </li>
        ))}
      </ul>

      <h3 className="section-title">日ごと</h3>
      {(all ? list : list.slice(0, DAYS)).map(([date, ls]) => (
        <details key={date} className="history-day">
          <summary>
            {md(date)}　{ls.length}文
          </summary>
          <ul className="history small">
            {ls.map((l) => (
              <li key={`${l.problemId}|${l.at}`}>
                <p>{l.text}</p>
                <p className="muted">{describe(l)}</p>
                {l.explain && (
                  <details className="explain-old">
                    <summary>🇬🇧 説明</summary>
                    <p className="explain-text">{l.explain}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </details>
      ))}
      {!all && list.length > DAYS && (
        <button className="link-btn small more" onClick={() => setAll(true)}>
          もっと見る（全 {list.length} 日）
        </button>
      )}
    </section>
  )
}
