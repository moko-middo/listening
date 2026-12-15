import { useState } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { newId, type WordMemo } from '../lib/listening'
import { scheduleSync, WORDS } from '../lib/sync'
import { useVocab } from '../lib/vocab'

/** 設定タブ: 日常で出会った単語を足す（翌朝、単語リストに入って毎朝のドリルに出る） */
export function WordAdd() {
  const { vocab } = useVocab()
  const [memos, setMemos] = useLocalStorage<WordMemo[]>(WORDS, [])
  const [word, setWord] = useState('')
  const [context, setContext] = useState('')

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

  return (
    <section className="sync words">
      <h3 className="section-title">📝 単語を足す</h3>
      <p className="muted small">日常で出会った単語・表現を足すと、翌朝、単語リストに入って毎朝のドリルに出てきます。</p>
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

    </section>
  )
}
