import { STORAGE_SYNCED } from '../hooks/useLocalStorage'
import { explain, explainWord } from './gemini'
import { graduated, groupsOf, latest, type ListenLog } from './listening'

/**
 * 🇬🇧 知る の背景の説明と、📕 覚える の単語の説明を、先に裏で書いておく。
 * 文が「🇬🇧 知る苦手」「📕 覚える苦手」に入ったとき（記録したとき・アプリを開いたとき）に Gemini に頼み、ここに保存する。
 * 苦手ドリルで文字を見たときは、ここにあればすぐ出す（待たない）。同期するので、ほかの端末でも使える。
 */
export const EXPLAINS = 'listening.explains'

export interface Explain {
  /** 文（problemId） */
  id: string
  at: string
  /** 説明した語（選び直したら書き直すため） */
  words: string[]
  text: string
}

const sig = (words: string[]) => words.join('|').toLowerCase()

function readAll(): Explain[] {
  try {
    return JSON.parse(localStorage.getItem(EXPLAINS) ?? '[]')
  } catch {
    return []
  }
}

/** 保存してある説明（選んだ語が同じときだけ） */
export function cachedExplain(id: string, words: string[]): string {
  return readAll().find((x) => x.id === id && sig(x.words) === sig(words))?.text ?? ''
}

function store(e: Explain) {
  try {
    localStorage.setItem(EXPLAINS, JSON.stringify([...readAll().filter((x) => x.id !== e.id), e]))
    window.dispatchEvent(new Event(STORAGE_SYNCED))
  } catch {
    // 保存できなくても、画面には出せる
  }
}

interface Target {
  id: string
  text: string
  ja: string
  words: string[]
  /** learn: 🇬🇧 知る（背景の説明） / memorize: 📕 覚える（単語の説明） */
  kind: 'learn' | 'memorize'
}

/** 説明をつける苦手ドリル */
export const EXPLAINED: string[] = ['learn', 'memorize']

const inflight = new Map<string, Promise<string>>()
/** この回の起動で失敗した文（キーがない・電波がないときに何度も頼まない） */
const failed = new Set<string>()

/** 1 文の説明をもらう。頼んでいる最中なら、それを待つ（二重に頼まない） */
export function getExplain(t: Target): Promise<string> {
  const have = cachedExplain(t.id, t.words)
  if (have) return Promise.resolve(have)
  const key = `${t.id}|${sig(t.words)}`
  let p = inflight.get(key)
  if (!p) {
    p = (t.kind === 'memorize' ? explainWord : explain)(t.text, t.ja, t.words)
      .then((text) => {
        store({ id: t.id, at: new Date().toISOString(), words: t.words, text })
        failed.delete(key)
        return text
      })
      .catch((e) => {
        failed.add(key)
        throw e
      })
      .finally(() => inflight.delete(key))
    inflight.set(key, p)
  }
  return p
}

/** 🇬🇧 知る苦手・📕 覚える苦手 に入っていて、まだ説明がない文 */
export function needingExplain(logs: ListenLog[]): Target[] {
  return [...latest(logs).values()]
    .filter((l) => !graduated(l) && EXPLAINED.includes(groupsOf(l)[0] ?? 'habit') && !l.explain)
    .map((l) => ({ id: l.problemId, text: l.text, ja: l.ja, words: l.words ?? [], kind: groupsOf(l)[0] as Target['kind'] }))
    .filter((t) => !cachedExplain(t.id, t.words) && !failed.has(`${t.id}|${sig(t.words)}`))
}

let running = false
let latestLogs: ListenLog[] = []
/** 裏で 1 つずつ説明を書いておく（同時に頼みすぎない）。書いている間に増えた文も続けて書く */
export async function prefetchExplains(logs: ListenLog[]) {
  latestLogs = logs
  if (running) return
  running = true
  try {
    for (let t = needingExplain(latestLogs)[0]; t; t = needingExplain(latestLogs)[0]) {
      try {
        await getExplain(t)
      } catch {
        // キーがない・混んでいる → 次の文へ（苦手ドリルで見たときにもう一度頼める）
      }
    }
  } finally {
    running = false
  }
}
