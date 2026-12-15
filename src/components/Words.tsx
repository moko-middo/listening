import { useState } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { localDate } from '../lib/earnings'
import { newId, type WordMemo } from '../lib/listening'
import { scheduleSync, WORDS } from '../lib/sync'
import { useVocab, type VocabWord } from '../lib/vocab'

const md = (d: string) => {
  const [, m, day] = d.split('-')
  return `${Number(m)}/${Number(day)}`
}

const SOURCES: Record<string, string> = { listening: '👂 聞き取り', phrase: '👂 聞き取り', memo: '📝 日常' }
const sourceOf = (w: { source?: string }) => SOURCES[w.source ?? ''] ?? '📓 以前から'

/** 5 回で卒業。●●○○○ */
const dots = (n: number) => '●'.repeat(Math.min(n, 5)) + '○'.repeat(Math.max(0, 5 - n))

/** いまどうなっているか（短く） */
function statusOf(w: VocabWord, today: string) {
  if (w.learning) return '📕 苦手ドリルで練習中（文が卒業したら、翌日から毎朝のドリルに出ます）'
  if (w.pending) return `🎧 ${md(w.pending.date)} のドリルに出しました（聞くのを待っています）`
  if (w.next_review <= today) return '📅 次のドリルに出ます'
  return `📅 次は ${md(w.next_review)}`
}

/** 単語タブ: 毎朝のドリル作りで復習している単語の一覧と、日常で出会った単語を足す欄 */
export function Words() {
  const { vocab, state } = useVocab()
  const [memos, setMemos] = useLocalStorage<WordMemo[]>(WORDS, [])
  const [word, setWord] = useState('')
  const [context, setContext] = useState('')
  const [all, setAll] = useState(false)
  const today = localDate(new Date())

  const add = () => {
    const w = word.trim()
    if (!w) return
    setMemos((prev) =>
      prev.some((m) => m.word.toLowerCase() === w.toLowerCase())
        ? prev
        : [...prev, { id: newId(), word: w, at: new Date().toISOString(), source: 'memo', ...(context.trim() ? { context: context.trim() } : {}) }],
    )
    scheduleSync()
    setWord('')
    setContext('')
  }

  // まだ単語リストに入っていないメモ（翌朝のドリル作りで入る）
  const processed = new Set(vocab.processed)
  const known = new Set([...vocab.words, ...vocab.graduated].map((w) => w.word.toLowerCase()))
  const fresh = [...memos].reverse().filter((m) => !processed.has(m.id) && !known.has(m.word.toLowerCase()))
  // 聞くのを待っている → 次に出る → 先の順
  const list = [...vocab.words].sort(
    (a, b) => Number(!!b.learning) - Number(!!a.learning) || Number(!!b.pending) - Number(!!a.pending) || a.next_review.localeCompare(b.next_review) || a.word.localeCompare(b.word),
  )
  const shown = all ? list : list.slice(0, 30)

  return (
    <section className="words">
      <h3 className="section-title">
        📚 単語（復習中 {vocab.words.length}・卒業 {vocab.graduated.length}）
      </h3>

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
            <li>この画面で足した日常の単語：翌朝、単語リストに入り、そのまま毎朝のドリルに出ます</li>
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

      <div className="memo-form">
        <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="日常で出会った単語・表現（例: ballpark figure）" />
        <input value={context} onChange={(e) => setContext(e.target.value)} placeholder="どこで出会ったか・メモ（なくてもOK）" />
        <button className="primary-btn" onClick={add} disabled={!word.trim()}>
          足す
        </button>
      </div>

      {fresh.length > 0 && (
        <>
          <h3 className="section-title small-title">🆕 明日、単語リストに入る（{fresh.length}）</h3>
          <ul className="word-list">
            {fresh.map((m) => (
              <li key={m.id}>
                <div className="word-row">
                  <strong>{m.word}</strong>
                  <button
                    className="chip-x"
                    aria-label="消す"
                    onClick={() => {
                      setMemos((prev) => prev.filter((x) => x.id !== m.id))
                      scheduleSync()
                    }}
                  >
                    ✕
                  </button>
                </div>
                <p className="muted small">
                  {m.source === 'memo' ? '📝 日常' : m.problemId ? '👂 聞き取り（📕 覚える苦手で文が卒業したら、ドリルに出ます）' : '👂 聞き取り'}
                  {m.context ? `・${m.context}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      {state === 'error' && vocab.words.length === 0 && (
        <p className="muted small">単語リストを読めませんでした（設定タブで同期を確認してください）。</p>
      )}
      {state === 'loading' && vocab.words.length === 0 && <p className="muted small">読み込んでいます…</p>}

      <ul className="word-list">
        {shown.map((w) => (
          <li key={w.word}>
            <div className="word-row">
              <strong>{w.word}</strong>
              <span className="word-dots" aria-label={`${w.review_count}回届いた`}>
                {dots(w.review_count)}
              </span>
            </div>
            <p className="small">{w.meaning}</p>
            <p className="muted small">
              {sourceOf(w)}・{statusOf(w, today)}
              {w.last_result === 'ng' && '・前回はやり直し'}
            </p>
          </li>
        ))}
      </ul>
      {!all && list.length > shown.length && (
        <button className="sub-btn" onClick={() => setAll(true)}>
          もっと見る（あと {list.length - shown.length}）
        </button>
      )}

      {vocab.graduated.length > 0 && (
        <details className="word-graduated">
          <summary className="small">🎓 卒業した単語（{vocab.graduated.length}）</summary>
          <ul className="word-list">
            {vocab.graduated.map((w) => (
              <li key={w.word}>
                <strong>{w.word}</strong>
                <span className="muted small">　{w.meaning}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
