import { callGemini } from './gemini'
import { groupsOf, type ListenLog } from './listening'

/**
 * 🔊 引っかかる音のくせ（分析タブ）
 * 🔁 慣れる で記録した文（タップした語があればその語）を Gemini に見てもらい、
 * イギリス英語の音のパターンごとにまとめる。結果はこの端末に保存する
 */
export const SOUND = 'listening.sound'
/** 分析できる最低の件数 */
export const MIN_ITEMS = 5
/** 一度に見てもらう件数（新しいものから） */
const MAX_ITEMS = 80

export interface SoundPattern {
  name: string
  how: string
  count: number
  examples: { words: string; sentence: string }[]
  tip: string
}
export interface SoundAnalysis {
  at: string
  /** 分析に使った件数 */
  n: number
  summary: string
  patterns: SoundPattern[]
}

export interface SoundItem {
  key: string
  /** いちばん新しく記録した時刻 */
  at: string
  sentence: string
  words: string[]
}

/** 🔁 慣れる で引っかかった記録（同じ文・同じ語は 1 つに） */
export function soundItems(logs: ListenLog[], all = false): SoundItem[] {
  const map = new Map<string, SoundItem>()
  for (const l of [...logs].sort((a, b) => b.at.localeCompare(a.at))) {
    if (!groupsOf(l).some((g) => g === 'habit' || g === 'pron')) continue
    const words = l.words ?? []
    const key = `${l.problemId}|${words.join(',').toLowerCase()}`
    if (!map.has(key)) map.set(key, { key, at: l.at, sentence: l.text, words })
  }
  const items = [...map.values()]
  return all ? items : items.slice(0, MAX_ITEMS)
}

const parse = (text: string): Omit<SoundAnalysis, 'at' | 'n'> => {
  const body = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  const json = JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1))
  return {
    summary: String(json.summary ?? ''),
    patterns: (json.patterns ?? []).map((p: Partial<SoundPattern>) => ({
      name: String(p.name ?? ''),
      how: String(p.how ?? ''),
      count: Number(p.count ?? 0),
      examples: (p.examples ?? []).slice(0, 3).map((e) => ({ words: String(e.words ?? ''), sentence: String(e.sentence ?? '') })),
      tip: String(p.tip ?? ''),
    })),
  }
}

export async function analyzeSound(items: SoundItem[]): Promise<SoundAnalysis> {
  const list = items
    .map((x, i) => `${i + 1}. ${x.sentence}${x.words.length ? `\n   引っかかった語: ${x.words.join(' / ')}` : '\n   引っかかった語: （指定なし。文のどこか）'}`)
    .join('\n')
  const text = await callGemini(`あなたはイギリス在住の日本人向けの英語の先生で、イギリス英語の発音にくわしいです。
学習者はイギリス人との会議で、速いイギリス英語を聞き取れるようになりたいと思っています。
次の英文は、学習者が「単語は知っているのに、音として聞き取れなかった」ものです（イギリス英語の読み上げで聞きました）。

${list}

学習者が引っかかった音を、イギリス英語の音のパターン（例: t が声門閉鎖音になって消える、語尾の r を発音しない、
to / for / of / and などの弱形、語と語がつながる・音が落ちる、母音がちがう（bath の a など）、似た音にまとまる など）ごとにまとめてください。
- 多いものから最大 5 つ。当てはまる記録がないパターンは書かない
- name: パターンの名前（日本語で短く）
- how: どう聞こえるか（カタカナで、例: 「get it out → ゲリラウ」のように 1 つ）
- count: 当てはまる記録の数
- examples: 上の記録から最大 3 つ（words は引っかかった語、sentence は英文そのまま）
- tip: この音に耳を慣らすための、すぐできるコツ（日本語で 1〜2 文）
- summary: 全体を見て、いま一番力を入れるとよいことを日本語で 1〜2 文

次の JSON だけを返してください（前後に何も書かない）。
{"summary": "...", "patterns": [{"name": "...", "how": "...", "count": 0, "examples": [{"words": "...", "sentence": "..."}], "tip": "..."}]}`)
  return { at: new Date().toISOString(), n: items.length, ...parse(text) }
}
