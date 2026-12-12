import { useState } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { newId, type WordMemo } from '../lib/listening'
import { scheduleSync, WORDS } from '../lib/sync'

/** 単語メモ: 聞き取りで知らなかった単語と、生活の中で出会った単語。毎朝のドリル作りで使う */
export function WordMemos() {
  const [memos, setMemos] = useLocalStorage<WordMemo[]>(WORDS, [])
  const [word, setWord] = useState('')
  const [context, setContext] = useState('')
  const [all, setAll] = useState(false)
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
  const list = [...memos].reverse()
  return (
    <section className="word-memos">
      <h3 className="section-title">📝 単語メモ（{memos.length}）</h3>
      <p className="muted small">聞き取りで 📕 知らない単語・🐢 すぐ出てこない・🧩 言い回しとして選んだものと、ここで足した単語は、毎朝のドリル作りに使います。会議やポッドキャストで出会った単語もどうぞ。</p>
      <div className="memo-form">
        <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="単語・表現（例: ballpark figure）" />
        <input value={context} onChange={(e) => setContext(e.target.value)} placeholder="どこで出会ったか・メモ（なくてもOK）" />
        <button className="primary-btn" onClick={add} disabled={!word.trim()}>
          足す
        </button>
      </div>
      <ul className="memo-list">
        {(all ? list : list.slice(0, 10)).map((m) => (
          <li key={m.id}>
            <span className="memo-src">{m.kind === 'phrase' ? '🧩' : m.source === 'listening' ? '📕' : '📝'}</span>
            <strong>{m.word}</strong>
            {m.context && <span className="muted small"> {m.context}</span>}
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
          </li>
        ))}
      </ul>
      {!all && list.length > 10 && (
        <button className="sub-btn" onClick={() => setAll(true)}>
          もっと見る（{list.length - 10}）
        </button>
      )}
    </section>
  )
}


