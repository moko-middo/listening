import { useState } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { GeminiError } from '../lib/gemini'
import type { ListenLog } from '../lib/listening'
import { analyzeSound, MIN_ITEMS, SOUND, soundItems, type SoundAnalysis } from '../lib/sound'
import { Words } from './Words'

const md = (iso: string) => {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/** 分析タブ: 次に何をすれば伸びるかが分かるもの */
export function Analysis({ logs }: { logs: ListenLog[] }) {
  const [result, setResult] = useLocalStorage<SoundAnalysis | null>(SOUND, null)
  const [state, setState] = useState<'idle' | 'busy' | string>('idle')
  const items = soundItems(logs)
  // 前の分析のあとに記録したもの
  const fresh = result ? soundItems(logs, true).filter((x) => x.at > result.at).length : items.length

  const run = async () => {
    setState('busy')
    try {
      setResult(await analyzeSound(items))
      setState('idle')
    } catch (e) {
      setState(e instanceof GeminiError ? e.message : `分析できませんでした（${String(e)}）`)
    }
  }

  return (
    <div className="analysis">
      <section className="sound">
        <h3 className="section-title">🔊 引っかかる音のくせ</h3>
        <p className="muted small">
          🔁 慣れる で記録した文から、聞き取れなかった音をイギリス英語の音のパターンごとにまとめます（Gemini）。苦手な音が分かると、その音に絞って耳を慣らせます。
        </p>

        {items.length < MIN_ITEMS ? (
          <p className="muted small">🔁 慣れる の記録があと {MIN_ITEMS - items.length} 件たまると分析できます。</p>
        ) : (
          <button className="primary-btn" onClick={() => void run()} disabled={state === 'busy'}>
            {state === 'busy' ? '分析しています…' : result ? (fresh ? `分析し直す（新しく ${fresh} 件）` : '分析し直す') : `分析する（${items.length} 件から）`}
          </button>
        )}
        {state !== 'idle' && state !== 'busy' && <p className="small sync-status ng">{state}</p>}

        {result && (
          <>
            <p className="muted small">
              {md(result.at)} に {result.n} 件から分析
            </p>
            {result.summary && <p className="sound-summary">💡 {result.summary}</p>}
            <ol className="sound-list">
              {result.patterns.map((p, i) => (
                <li key={i}>
                  <div className="word-row">
                    <strong>{p.name}</strong>
                    <span className="muted small">{p.count}件</span>
                  </div>
                  {p.how && <p className="small">🗣 {p.how}</p>}
                  <ul className="sound-examples small">
                    {p.examples.map((e, j) => (
                      <li key={j}>
                        <strong>{e.words}</strong>
                        <span className="muted">　{e.sentence}</span>
                      </li>
                    ))}
                  </ul>
                  {p.tip && <p className="small sound-tip">👂 {p.tip}</p>}
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      <Words />
    </div>
  )
}
