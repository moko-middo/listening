import { useState } from 'react'
import { EARN, GOAL, yen, type DayEarning } from '../lib/earnings'

const WALLET_URL = 'https://moko-middo.github.io/wallet/'

const md = (date: string) => {
  const d = new Date(`${date}T12:00:00`)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

const HISTORY = 10

/** 聞き取りでかせいだお金（使い道はお財布アプリで） */
export function Earnings({ days, onBack }: { days: DayEarning[]; onBack: () => void }) {
  const [showAll, setShowAll] = useState(false)
  const earned = days.reduce((s, d) => s + d.total, 0)
  const history = days.filter((d) => d.total > 0).reverse()

  return (
    <section className="rewards">
      <button className="back-link" onClick={onBack}>← もどる</button>
      <div className="balance-card">
        <span className="muted small">聞き取りドリルでこれまでにかせいだ</span>
        <strong>💰 {yen(earned)}</strong>
        <a className="small" href={WALLET_URL}>
          使い道は、お財布アプリで →
        </a>
      </div>

      <h3 className="section-title">かせいだ履歴</h3>
      {history.length === 0 && <p className="muted small">まだありません。聞いて記録すると、ここに入ります。</p>}
      <ul className="history">
        {(showAll ? history : history.slice(0, HISTORY)).map((d) => (
          <li key={d.date}>
            <div className="history-row">
              <span className="muted small">{md(d.date)}</span>
              <span>{d.count}文聞いた</span>
              <strong className="plus">+{yen(d.total)}</strong>
            </div>
            <p className="muted small">{d.lines.map((l) => `${l.label} +${l.amount}`).join('・')}</p>
          </li>
        ))}
      </ul>
      {!showAll && history.length > HISTORY && (
        <button className="link-btn small more" onClick={() => setShowAll(true)}>
          もっと見る（全 {history.length} 件）
        </button>
      )}

      <details className="earn-rules">
        <summary className="small">お金のもらい方</summary>
        <ul className="small">
          <li>1文聞いて記録するごと：+{EARN.sentence}円</li>
          <li>🎬 映像まで届いた文：さらに +{EARN.image}円</li>
          <li>1日 {GOAL}文聞く：+{EARN.goal}円</li>
          <li>苦手ドリルの文を卒業（その回で ▶ を1回聞いただけで 🎬 映像まで）：さらに +{EARN.graduate}円</li>
        </ul>
      </details>
    </section>
  )
}
