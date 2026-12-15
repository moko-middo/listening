import { localDate } from '../lib/earnings'
import { useVocab, type VocabWord } from '../lib/vocab'

const md = (d: string) => {
  const [, m, day] = d.split('-')
  return `${Number(m)}/${Number(day)}`
}

/** いまどうなっているか（短く） */
function statusOf(w: VocabWord, today: string) {
  if (w.learning) return '📕 苦手ドリルで練習中（文が卒業したら、翌日から毎朝のドリルに出ます）'
  if (w.pending) return `🎧 ${md(w.pending.date)} のドリルに出しました（聞くのを待っています）`
  if (w.next_review <= today) return '📅 次のドリルに出ます'
  return `📅 次は ${md(w.next_review)}`
}

/** 卒業した日（最後に届いた日） */
const graduatedOn = (w: VocabWord) => w.reviews?.[w.reviews.length - 1] ?? ''

/** 段階（🌱 苦手ドリルで練習中 → ● 0〜4 個） */
const STAGES: { id: string; label: string; note?: string; pick: (w: VocabWord) => boolean }[] = [
  { id: 'learning', label: '🌱 苦手ドリルで練習中', pick: (w) => !!w.learning },
  ...[0, 1, 2, 3, 4].map((c) => ({
    id: String(c),
    label: '●'.repeat(c) + '○'.repeat(5 - c),
    note: c === 0 ? '歩き始め' : c === 4 ? 'あと1回で卒業' : undefined,
    pick: (w: VocabWord) => !w.learning && w.review_count === c,
  })),
]

/** この 7 日間の進み具合 */
function weekOf(words: VocabWord[], graduated: VocabWord[], today: string) {
  const d = new Date(`${today}T12:00:00`)
  d.setDate(d.getDate() - 6)
  const from = localDate(d)
  const inWeek = (x?: string) => !!x && x >= from && x <= today
  let ok = 0
  let ng = 0
  for (const w of [...words, ...graduated]) {
    if (w.results) {
      for (const r of w.results) if (inWeek(r.date)) r.ok ? ok++ : ng++
    } else if (w.last_result && inWeek(graduatedOn(w))) {
      // 結果を残す前の分は、前回の結果だけ
      w.last_result === 'ok' ? ok++ : ng++
    }
  }
  return {
    added: [...words, ...graduated].filter((w) => inWeek(w.first_seen)).length,
    ok,
    ng,
    graduated: graduated.filter((w) => inWeek(graduatedOn(w))).length,
  }
}

/** 分析タブの単語: 覚えようとしている単語が、どの段階にどれだけあるか（日常の単語を足す欄は設定タブ） */
export function Words() {
  const { vocab, state } = useVocab()
  const today = localDate(new Date())
  const stages = STAGES.map((s) => ({
    ...s,
    words: vocab.words.filter(s.pick).sort((a, b) => a.next_review.localeCompare(b.next_review) || a.word.localeCompare(b.word)),
  }))
  const max = Math.max(1, ...stages.map((s) => s.words.length))
  const week = weekOf(vocab.words, vocab.graduated, today)
  const graduated = [...vocab.graduated].sort((a, b) => graduatedOn(b).localeCompare(graduatedOn(a)))

  return (
    <section className="words">
      <h3 className="section-title">📚 覚えようとしている単語 {vocab.words.length}語</h3>

      {state === 'error' && vocab.words.length === 0 && (
        <p className="muted small">単語リストを読めませんでした（設定タブで同期を確認してください）。</p>
      )}
      {state === 'loading' && vocab.words.length === 0 && <p className="muted small">読み込んでいます…</p>}

      <div className="word-week">
        <p className="small muted">この7日間</p>
        <div className="word-week-grid">
          <div>
            <strong>🎓 {week.graduated}</strong>
            <span className="small muted">語卒業</span>
          </div>
          <div>
            <strong>● {week.ok}</strong>
            <span className="small muted">回届いた</span>
          </div>
          <div>
            <strong>↩️ {week.ng}</strong>
            <span className="small muted">回やり直し</span>
          </div>
          <div>
            <strong>🆕 {week.added}</strong>
            <span className="small muted">語入った</span>
          </div>
        </div>
      </div>

      <div className="word-stages">
        {stages.map((s) => (
          <details key={s.id} className={`word-stage${s.id === '4' ? ' near' : ''}`}>
            <summary>
              <span className="stage-label">
                {s.label}
                {s.note && <span className="small muted"> {s.note}</span>}
              </span>
              <span className="stage-count">{s.words.length}</span>
              <span className="stage-bar">
                <span style={{ width: `${(s.words.length / max) * 100}%` }} />
              </span>
            </summary>
            {s.words.length === 0 ? (
              <p className="muted small">いまはありません</p>
            ) : (
              <ul className="word-list">
                {s.words.map((w) => (
                  <li key={w.word}>
                    <strong>{w.word}</strong>
                    <span className="small">　{w.meaning}</span>
                    <p className="muted small">
                      {statusOf(w, today)}
                      {w.last_result === 'ng' && '・前回はやり直し'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </details>
        ))}
        <details className="word-stage graduated">
          <summary>
            <span className="stage-label">🎓 卒業</span>
            <span className="stage-count">{graduated.length}</span>
            <span className="stage-bar" />
          </summary>
          <ul className="word-list">
            {graduated.map((w) => (
              <li key={w.word}>
                <strong>{w.word}</strong>
                <span className="small">　{w.meaning}</span>
                {graduatedOn(w) && <span className="muted small">　{md(graduatedOn(w))}</span>}
              </li>
            ))}
          </ul>
        </details>
      </div>

      <details className="word-rule">
        <summary className="small">📖 単語のルール</summary>
        <div className="small">
          <p>
            <strong>① 単語の入り方</strong>
          </p>
          <ul>
            <li>
              聞き取りで <strong>📕 覚える</strong> を選んでタップした単語：その文が「📕 覚える苦手」に入ります。同じ文を聞いて、意味と音をセットで覚えます。
              何周目でも、その回で ▶ を1回聞いただけで 🎬 映像まで浮かんだら（文の卒業）、<strong>その翌日</strong>から毎朝のドリルに出ます
            </li>
            <li>設定タブで足した日常の単語：翌朝、単語リストに入り、そのまま毎朝のドリルに出ます</li>
          </ul>
          <p>
            <strong>② 毎朝のドリルでの復習</strong>
          </p>
          <ul>
            <li>毎朝 6:10 に、復習日が来た単語を 1 語 1 文の<strong>新しい文</strong>にしてドリルに入れます（残りは新しい単語の文）</li>
            <li>
              その文を<strong>初めて聞いたとき</strong>、聞き返さずに 🎬 映像まで届いたら ● が 1 つ増えます。次の復習は 1 → 3 → 7 → 14 → 30 日後（聞いた日から数えます）
            </li>
            <li>届かなかったら ● は 0 に戻って、翌日からやり直し</li>
            <li>● が 5 つたまったら、単語も卒業</li>
          </ul>
          <p>
            <strong>③ ドリルの数</strong>
          </p>
          <ul>
            <li>ドリルは全部で 6 本まで。聞き取りか英作文がまだ終わっていないドリルが 6 本になるように、終わった分だけ作ります（作らない日は、そのぶん復習が少し遅れることがあります）</li>
            <li>聞き取りで 20 文全部聞き終わったドリルは、英作文アプリに出ます</li>
            <li>聞き取りと英作文の両方を終えたドリルは、次の朝に新しいドリルと入れかわります（それまでは ✅ で残ります）</li>
          </ul>
        </div>
      </details>
    </section>
  )
}
