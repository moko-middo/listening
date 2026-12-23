import { useEffect, useMemo, useRef, useState } from 'react'
import { DONE_DRILLS, DRILLS } from '../lib/drills'
import { useLocalStorage } from '../hooks/useLocalStorage'
import {
  describe,
  graduated,
  groupsOf,
  latest,
  LEVELS,
  newId,
  REASONS,
  sentenceOf,
  wordsOf,
  type Level,
  type ListenLog,
  type Reason,
  type WordMemo,
} from '../lib/listening'
import { cachedExplain, EXPLAINED, EXPLAINS, getExplain, type Explain } from '../lib/explains'
import { speak, stopSpeaking } from '../lib/speech'
import { whenQuiet } from '../lib/celebrate'
import { scheduleSync, WORDS } from '../lib/sync'

/** 苦手ドリル（何で引っかかったかで分ける） */
const WEAKS: { id: Reason; label: string; note: string }[] = [
  { id: 'memorize', label: '📕 覚える苦手', note: '文字を見ると、タップした単語の意味・使い方・イメージを Gemini が説明します。同じ文で意味と音を覚えます。卒業したら、タップした単語が翌日から毎朝のドリルに出てきます。' },
  { id: 'confuse', label: '🔀 まぎらわしい苦手', note: '似た単語とまちがえた文です。同じ文を聞いて、正しい語で浮かぶようにします。' },
  { id: 'habit', label: '🔁 慣れる苦手', note: '同じ文を何度も聞いて、耳を慣らします。' },
  { id: 'pron', label: '🗣 発音苦手', note: 'イギリス特有の発音で聞き取れなかった文です。同じ文を聞いて、その音に耳を慣らします。' },
  { id: 'learn', label: '🇬🇧 知る苦手', note: '文字を見ると、引っかかった語の背景を Gemini が説明します。読んでからもう一度聞きましょう。' },
]
/** 苦手の文がどれに入るか（理由を選ばなかった文は 🔁 慣れる） */
const weakGroupOf = (l: ListenLog): Reason => groupsOf(l)[0] ?? 'habit'
const RATES = [1, 1.1, 1.2, 1.3]
const FILTER_KEY = 'listening.filter' // 前回聞いていたドリル

interface Item {
  id: string
  text: string
  ja: string
  tag: string
  note?: string
  /** 聞き取り苦手の復習のときは、前回の判定 */
  prev?: ListenLog
}


/** 聞くタブ: ドリルの英文を 1 文ずつ聞いて、どこまで届いたかを自分で記録する */
export function Listen({ logs, setLogs }: { logs: ListenLog[]; setLogs: (f: (prev: ListenLog[]) => ListenLog[]) => void }) {
  const [, setMemos] = useLocalStorage<WordMemo[]>(WORDS, [])
  const [savedRate, setRate] = useLocalStorage('listening.rate', 1)
  const rate = RATES.includes(savedRate) ? savedRate : 1
  // 開いたときは、前回のドリルの続きから（終わっていたら、残りのあるドリル → 聞き取り苦手の順）
  const [filter, setFilter] = useState(() => {
    const last = latest(logs)
    const left = (label: string) => DRILLS.find((d) => d.label === label)?.problems.some((p) => !last.has(p.id)) ?? false
    const weakIn = (label: string) => {
      const g = WEAKS.find((w) => w.label === label)?.id
      return !!g && [...last.values()].some((l) => !graduated(l) && weakGroupOf(l) === g)
    }
    let saved = ''
    try {
      saved = localStorage.getItem(FILTER_KEY) ?? ''
    } catch {
      // 読めなければ前回なし
    }
    if (left(saved) || weakIn(saved)) return saved
    return DRILLS.find((d) => left(d.label))?.label ?? WEAKS.find((w) => weakIn(w.label))?.label ?? DRILLS[0]?.label ?? WEAKS.find((w) => w.id === 'habit')!.label
  })
  // この回にもう出した文（聞き取り苦手は、判定が ok になるまで残るので、ひと回りずつ出す）
  const [seen, setSeen] = useState<Set<string>>(new Set())
  const [phase, setPhase] = useState<'listen' | 'reveal' | 'why'>('listen')
  const [level, setLevel] = useState<Level | null>(null)
  const [reasons, setReasons] = useState<Set<Reason>>(new Set())
  // 英文の語をタップして選ぶ（どの理由でも。いま選んでいる理由の語として記録する）
  const [picks, setPicks] = useState<Set<number>>(new Set())
  const pickMode: Reason | null = [...reasons][0] ?? null
  const [replays, setReplays] = useState(0) // 文字を見る前に聞き返した回数
  // 開いたときは鳴らさない。一度 ▶ を押して始めたら、次の文からは自動で読み上げる
  const started = useRef(false)
  const cancelAuto = useRef<() => void>(() => {})
  const [heard, setHeard] = useState(false) // この文をもう聞いたか（最初の 1 回は聞き返しに数えない）
  const [count, setCount] = useState(0) // 何文目か（同じ文がもう一度出たときも読み上げ直すため）
  // 🇬🇧 知る の説明
  const [explainText, setExplainText] = useState('')
  // 裏で先に書いておいた説明（書けたら読み直される）
  const [explains] = useLocalStorage<Explain[]>(EXPLAINS, [])
  const [explainState, setExplainState] = useState<'idle' | 'busy' | string>('idle')
  const [waited, setWaited] = useState(0)

  const last = useMemo(() => latest(logs), [logs])
  const weak = [...last.values()].filter((l) => !graduated(l))
  const weakBy = (g: Reason) => weak.filter((l) => weakGroupOf(l) === g)
  const weakGroup = WEAKS.find((w) => w.label === filter)?.id
  const isWeak = !!weakGroup
  const remaining = (label: string) => DRILLS.find((d) => d.label === label)?.problems.filter((p) => !last.has(p.id)).length ?? 0

  const queue: Item[] =
    weakGroup
      ? weakBy(weakGroup).map((l) => ({
          id: l.problemId,
          text: l.text,
          ja: l.ja,
          tag: l.tag,
          prev: l,
        }))
      : (DRILLS.find((d) => d.label === filter)?.problems ?? [])
          .filter((p) => !last.has(p.id))
          .map((p) => ({ id: p.id, text: sentenceOf(p), ja: p.ja, tag: p.tag, note: p.note }))
  let pending = queue.filter((x) => !seen.has(x.id))
  // 聞き取り苦手をひと回りしたら、もう一周
  if (isWeak && pending.length === 0 && queue.length > 0) pending = queue
  const current = pending[0]
  // 速さは自分で選んだものだけ（この端末に保存して、次に変えるまでそのまま）
  const playRate = rate

  const play = () => {
    if (!current) return
    if (phase === 'listen' && heard) setReplays((n) => n + 1)
    setHeard(true)
    started.current = true
    cancelAuto.current()
    speak(current.text, { rate: playRate })
  }

  // 新しい文になったら、最初の状態に戻す（始めたあとなら、そのまま読み上げる）
  useEffect(() => {
    setPhase('listen')
    setLevel(null)
    setReasons(new Set())
    setPicks(new Set())
    setReplays(0)
    setHeard(false)
    setExplainText('')
    setExplainState('idle')
    stopSpeaking()
    if (started.current && current) {
      setHeard(true) // 自動の 1 回目は、聞き返しに数えない
      // 目標達成のファンファーレが鳴るときは、鳴り終わってから読み上げる
      const text = current.text
      cancelAuto.current = whenQuiet(() => speak(text, { rate: playRate }))
      return () => cancelAuto.current()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, count])

  useEffect(() => () => stopSpeaking(), [])

  const choose = (f: string) => {
    stopSpeaking()
    setFilter(f)
    try {
      localStorage.setItem(FILTER_KEY, f)
    } catch {
      // 保存できなくても続ける
    }
    setSeen(new Set())
  }

  const record = (lv: Level) => {
    if (!current) return
    const picked = lv === 'image' ? [] : REASONS.map((r) => r.id).filter((r) => reasons.has(r))
    // 苦手ドリルで理由を選ばなかったときは、前の理由のまま（同じ苦手ドリルに残る）
    // 🎬 映像まで届いても聞き返していたら卒業ではないので、これも前の理由のまま
    const carry = !(lv === 'image' && !replays) && picked.length === 0 && !!current.prev && groupsOf(current.prev).length > 0
    const why = carry ? groupsOf(current.prev!) : picked
    const words = wordsOf(current.text)
    // 隣り合った語は 1 つの表現にまとめる（sort + it + out → sort it out）
    const chosen: string[] = []
    let prev = -2
    for (const i of why.length ? [...picks].sort((a, b) => a - b) : []) {
      if (i === prev + 1) chosen[chosen.length - 1] += ` ${words[i]}`
      else chosen.push(words[i])
      prev = i
    }
    const log: ListenLog = {
      problemId: current.id,
      at: new Date().toISOString(),
      level: lv,
      ...(why.length ? { reasons: why } : {}),
      ...(replays ? { replays } : {}),
      ...(chosen.length ? { words: chosen } : carry && current.prev?.words?.length ? { words: current.prev.words } : {}),
      ...(shownExplain ? { explain: shownExplain } : {}),
      text: current.text,
      ja: current.ja,
      tag: current.tag,
    }
    setLogs((prev) => [...prev, log])
    const memoWords = why.includes('memorize') ? chosen : []
    if (memoWords.length) {
      setMemos((prev) => {
        const have = new Set(prev.map((m) => m.word.toLowerCase()))
        const add: WordMemo[] = memoWords
          .filter((w, i) => !have.has(w.toLowerCase()) && memoWords.findIndex((x) => x.toLowerCase() === w.toLowerCase()) === i)
          .map((w) => ({ id: newId(), word: w, at: log.at, source: 'listening' as const, context: current.text, ja: current.ja, problemId: current.id }))
        return [...prev, ...add]
      })
    }
    scheduleSync()
    stopSpeaking()
    setSeen((s) => new Set([...s, current.id]))
    setCount((c) => c + 1)
  }

  // 引っかかりは一番大きい理由を 1 つだけ（もう一度押すと外れる）
  const toggleReason = (r: Reason) => {
    const on = !reasons.has(r)
    setReasons(on ? new Set([r]) : new Set())
    setPicks(new Set())
  }

  // 🇬🇧 知る苦手: 文字を見たら、前に選んだ語の背景を Gemini が勝手に説明する（前に説明があればそれを出す）
  const currentId = useRef('')
  currentId.current = current?.id ?? ''
  const cached = useMemo(
    () => (current ? cachedExplain(current.id, current.prev?.words ?? []) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current?.id, explains],
  )
  const needExplain = !!weakGroup && EXPLAINED.includes(weakGroup) && phase !== 'listen' && !!current && !current.prev?.explain && !cached
  const askExplain = async () => {
    if (!current) return
    const id = current.id
    setExplainState('busy')
    setWaited(0)
    const t0 = Date.now()
    const tick = window.setInterval(() => setWaited(Math.floor((Date.now() - t0) / 1000)), 1000)
    try {
      // 裏で書いている最中なら、それを待つ（二重に頼まない）
      const text = await getExplain({ id, text: current.text, ja: current.ja, words: current.prev?.words ?? [], kind: weakGroup === 'memorize' ? 'memorize' : 'learn' })
      if (currentId.current !== id) return
      setExplainText(text)
      setExplainState('idle')
    } catch (e) {
      if (currentId.current === id) setExplainState(`⚠️ ${(e as Error).message}`)
    } finally {
      window.clearInterval(tick)
    }
  }
  useEffect(() => {
    if (needExplain && !explainText && explainState === 'idle') void askExplain()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needExplain, current?.id, count])
  const shownExplain = explainText || current?.prev?.explain || cached

  const toggle = (i: number) => {
    if (!pickMode) return
    setPicks((p) => {
      const n = new Set(p)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })
  }

  const others = DRILLS.filter((d) => d.label !== filter && remaining(d.label) > 0)
  const words = current ? wordsOf(current.text) : []

  return (
    <div className="listening">
      <div className="filter">
        <select value={filter} onChange={(e) => choose(e.target.value)} aria-label="聞き取るドリル">
          {DRILLS.map((d) => (
            <option key={d.name} value={d.label}>
              {d.label}（残り{remaining(d.label)}）
            </option>
          ))}
          {DONE_DRILLS.map((d) => (
            <option key={d.name} value={`done:${d.name}`} disabled>
              ✅ {d.label}（完了）
            </option>
          ))}
          {WEAKS.map((w) => (
            <option key={w.id} value={w.label} disabled={weakBy(w.id).length === 0 && filter !== w.label}>
              {w.label}（{weakBy(w.id).length}）
            </option>
          ))}
        </select>
        {weakGroup && (
          <p className="muted small review-note">
            {WEAKS.find((w) => w.id === weakGroup)!.note}何周目でもかまいません。その回で ▶ を1回聞いただけで「🎬 映像」まで浮かべば卒業です（もう一度聞くを押した回は、卒業になりません）。
          </p>
        )}
      </div>

      {current ? (
        <div className="practice">
          <div className="q-meta">
            <span className="tag">{current.tag}</span>
            <span className="muted small">{weakGroup ? `残り ${weakBy(weakGroup).length}文` : `残り ${pending.length}文`}</span>
          </div>

          <div className="listen-controls">
            <button className="primary-btn listen-play" onClick={() => play()}>
              {heard ? '▶ もう一度聞く' : '▶ 聞く'}
            </button>
            <div className="listen-rates" role="group" aria-label="速さ">
              {RATES.map((r) => (
                <button key={r} className={r === rate ? 'active' : ''} onClick={() => setRate(r)}>
                  {r === 1 ? '等速' : `${r}×`}
                </button>
              ))}
            </div>
          </div>

          {current.prev && phase === 'listen' && (
            <p className="muted small">
              前回：{describe(current.prev)}
            </p>
          )}

          {phase === 'listen' ? (
            <button className="primary-btn next" onClick={() => setPhase('reveal')}>
              文字を見る{replays ? `（聞き返し${replays}回）` : ''}
            </button>
          ) : (
            <>
              <p className="listen-text">
                {words.map((w, i) =>
                  phase === 'why' && pickMode ? (
                    <button
                      key={i}
                      className={`listen-word${picks.has(i) ? ' picked' : ''}`}
                      onClick={() => toggle(i)}
                    >
                      {w}
                    </button>
                  ) : (
                    <span key={i}>{w} </span>
                  ),
                )}
              </p>
              <p className="listen-ja">{current.ja}</p>
              {current.note && <p className="note">{current.note}</p>}
              {(needExplain || shownExplain) && (
                <div className="explain-box">
                  {shownExplain ? (
                    <>
                      <p className="explain-text">{shownExplain}</p>
                      <button className="link-btn small" onClick={() => play()}>
                        ▶ 読んだらもう一度聞く
                      </button>
                    </>
                  ) : explainState === 'busy' || explainState === 'idle' ? (
                    <p className="muted">🇬🇧 Gemini が説明を書いています…（{waited}秒）</p>
                  ) : (
                    <>
                      <p className="small">{explainState}</p>
                      <button className="link-btn small" onClick={() => void askExplain()}>
                        🔄 もう一度頼む
                      </button>
                    </>
                  )}
                </div>
              )}

              {phase === 'reveal' ? (
                <>
                  <p className="judge-q">どこまで届いた？</p>
                  <div className="levels">
                    {LEVELS.map((l) => (
                      <button
                        key={l.id}
                        className={`level-btn${l.id === 'image' ? ' ok' : ''}`}
                        onClick={() => {
                          if (l.id === 'image') record('image')
                          else {
                            setLevel(l.id)
                            setPhase('why')
                          }
                        }}
                      >
                        <b>{l.label}</b>
                        <small>{l.hint}</small>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <p className="judge-q">
                    {LEVELS.find((l) => l.id === level)!.label}まで。一番の引っかかりは？<small>（1つだけ・なしでもOK）</small>
                  </p>
                  <div className="reasons">
                    {REASONS.map((r) => (
                      <button key={r.id} className={`reason-chip${reasons.has(r.id) ? ' on' : ''}`} onClick={() => toggleReason(r.id)}>
                        <b>{r.label}</b>
                        <small>{r.short}</small>
                      </button>
                    ))}
                  </div>
                  <details className="reason-help">
                    <summary>？ 選び方と、あとでどう復習するか</summary>
                    {REASONS.map((r) => (
                      <div key={r.id}>
                        <p>
                          <b>{r.label}</b>（{r.short}）
                        </p>
                        <p>{r.detail}</p>
                      </div>
                    ))}
                  </details>
                  {pickMode === 'memorize' && (
                    <p className="listen-pick-note">📕 知らなかった単語を上の英文でタップ（続けて選ぶと 1 つの表現になります。単語メモに入り、「📕 覚える苦手」で復習するときに Gemini が説明します）</p>
                  )}
                  {pickMode === 'confuse' && <p className="listen-pick-note">🔀 似た単語とまちがえた語を上の英文でタップ（いくつでも。単語メモには入りません）</p>}
                  {pickMode === 'habit' && <p className="listen-pick-note">🔁 引っかかったところを上の英文でタップ（なくてもOK。単語メモには入りません）</p>}
                  {pickMode === 'pron' && <p className="listen-pick-note">🗣 発音で聞き取れなかった語を上の英文でタップ（いくつでも。単語メモには入りません）</p>}
                  {pickMode === 'learn' && (
                    <p className="listen-pick-note">🇬🇧 イメージが浮かばなかった語を上の英文でタップ（いくつでも）。「🇬🇧 知る苦手」で復習するときに Gemini が説明します</p>
                  )}
                  <div className="judge">
                    <button className="primary-btn" onClick={() => record(level!)}>
                      記録して次へ{memoCount(reasons, picks) ? `（単語メモに${memoCount(reasons, picks)}つ）` : ''}
                    </button>
                    <button
                      className="sub-btn"
                      onClick={() => {
                        setReasons(new Set())
                        setPicks(new Set())
                        setPhase('reveal')
                      }}
                    >
                      戻る
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="done">
          <p>
            {isWeak
              ? `🎉 ${filter}を全部卒業しました！`
              : others.length > 0
                ? `🎉 ${filter}を全部聞きました！`
                : weak.length > 0
                  ? `🎉 今あるドリルは全部聞きました！完璧でなかった${weak.length}文は苦手ドリルで復習しましょう。`
                  : '🎉 今あるドリルは全部聞きました！新しいドリルが届くのを待ちましょう。'}
          </p>
          {(others.length > 0 || weak.length > 0) && (
            <div className="next-drills">
              {(isWeak ? [] : others).map((d) => (
                <button key={d.name} className="sub-btn" onClick={() => choose(d.label)}>
                  次は {d.label}（残り{remaining(d.label)}）
                </button>
              ))}
              {(isWeak || others.length === 0) &&
                WEAKS.filter((w) => w.label !== filter && weakBy(w.id).length > 0).map((w) => (
                  <button key={w.id} className="sub-btn" onClick={() => choose(w.label)}>
                    {w.label}（{weakBy(w.id).length}）
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** 選んだ語のまとまりの数（隣り合った語は 1 つの表現） */
const groups = (picked: Set<number>) => [...picked].filter((i) => !picked.has(i - 1)).length

/** 単語メモに入る数（📕 覚える で選んだ語のまとまり） */
const memoCount = (reasons: Set<Reason>, picks: Set<number>) => (reasons.has('memorize') ? groups(picks) : 0)
