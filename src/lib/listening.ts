import type { Problem } from '../types'

/**
 * 聞き取り。ドリルの英文を 1 文ずつ聞いて、どこまで届いたか・何で引っかかったかを自分で記録する
 * - level（どこまで届いたか）: sound 音 → gist 大意 → detail 詳細 → image 映像（＝完璧）
 * - reasons（何で引っかかったか、一番大きいもの 1 つ）: あとで何をすればなおるかで分ける
 *   memorize 📕 覚える（単語アプリで） / confuse 🔀 まぎらわしい（似た単語とまちがえた） / habit 🔁 慣れる（同じ文を聞き直す）
 *   pron 🗣 発音（イギリス特有の発音） / learn 🇬🇧 知る（Gemini の説明を読む）
 *   🔀 と 🗣 は、ここでは仕分けて記録するだけ（学ぶのは別のアプリで）
 *   以前の版の理由（unknown / slow / phrase / sound / thing / culture）は groupOf で読み替える
 * - replays: 文字を見る前に「もう一度聞く」を押した回数
 * 映像まで届いて、聞き返しが 0 回なら卒業。そうでない文は、理由ごとの苦手ドリル（📕 覚える・🔁 慣れる・🇬🇧 知る）に入る。
 * 文の中身も記録に残すので、ドリルのファイルが消えても復習できる
 */
export type Level = 'sound' | 'gist' | 'detail' | 'image'
export type Reason = 'memorize' | 'confuse' | 'habit' | 'pron' | 'learn'
/** 以前の版の判定（読み込みのためだけに残す） */
type OldResult = 'ok' | 'guess' | 'slow' | 'unknown' | 'sound'

export interface ListenLog {
  problemId: string
  at: string
  level?: Level
  /** 以前の版の理由も入っている（groupOf で読み替える） */
  reasons?: string[]
  replays?: number
  /** 英文から選んだ語 */
  words?: string[]
  /** 以前の版：ピンと来なかった言い回し（cough … clear up） */
  phrase?: string
  /** 🇬🇧 知る で Gemini に書いてもらった説明 */
  explain?: string
  /** 以前の版の判定 */
  result?: OldResult
  text: string
  ja: string
  tag: string
}

export const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'sound', label: '🔈 音', hint: '単語は聞こえた' },
  { id: 'gist', label: '💬 大意', hint: '何の話かは分かった' },
  { id: 'detail', label: '🔍 詳細', hint: '誰が何をどうしたかまで' },
  { id: 'image', label: '🎬 映像', hint: '場面が絵として浮かんだ' },
]
export const REASONS: { id: Reason; label: string; short: string; detail: string }[] = [
  {
    id: 'memorize',
    label: '📕 覚える',
    short: '見たことも聞いたこともない単語',
    detail:
      '知らない単語は、覚えるしかありません。まず「📕 覚える苦手」で同じ文を聞いて、意味と音をセットで覚えます。文字を見ると、タップした単語の意味・使い方・イメージを Gemini が説明します。何周目でも、その回で ▶ を1回聞いただけで 🎬 映像まで浮かべば卒業。タップした単語は、その翌日から毎朝のドリルに新しい文で出てきます（くわしくは分析タブの単語のルール）。',
  },
  {
    id: 'confuse',
    label: '🔀 まぎらわしい',
    short: '似たつづり・似た音の単語とまちがえた',
    detail:
      '知っている単語なのに、似た単語（crunch と curdle など）とごちゃまぜになっていた状態です。まちがえた語をタップしておくと記録に残ります（単語メモには入りません）。どの単語とまちがえたかは、あとでじっくり考えます。この文は「🔀 まぎらわしい苦手」に入り、同じ文を聞き直します。',
  },
  {
    id: 'habit',
    label: '🔁 慣れる',
    short: '音がつながって取れない・速くて追いつかない・知ってるのにすぐ出てこない・言い回しがピンと来ない',
    detail:
      '頭では知っているのに、耳が追いついていない状態です。語と語がつながったり、速くて追いつかなかったりしたのが、ここに入ります（その語そのもののイギリス特有の発音で聞き取れなかったときは 🗣 発音）。単語を覚え直す必要はありません。「🔁 慣れる苦手」で同じ文を何度も聞いて、耳を慣らします。何周目でも、その回で ▶ を1回聞いただけで場面が浮かべば卒業です（もう一度聞くを押した回は、卒業になりません）。引っかかったところをタップすると記録に残ります（単語メモには入りません）。',
  },
  {
    id: 'pron',
    label: '🗣 発音',
    short: 'その語そのものの、イギリス特有の発音で聞き取れなかった',
    detail:
      'bus の u、water の t、語尾の r を言わない など、イギリス英語ならではの発音で、知っている語が聞き取れなかった状態です。聞き取れなかった語をタップしておくと記録に残ります（単語メモには入りません）。発音の理屈は、あとで別のアプリで学びます。この文は「🗣 発音苦手」に入り、同じ文を聞き直します。',
  },
  {
    id: 'learn',
    label: '🇬🇧 知る',
    short: 'モノや文化のイメージがない',
    detail:
      '言葉ではなく、背景を知らないのが原因です。イメージが浮かばなかった語をタップしておくと（いくつでも）、「🇬🇧 知る苦手」で復習するときに、Gemini がイギリスでの様子や日本との違いを説明します。読んでからもう一度聞きましょう。説明は記録に残ります。',
  },
]

/** 以前の版の理由も含めて、どれに当たるか */
export function groupOf(r: string): Reason {
  if (r === 'memorize' || r === 'unknown') return 'memorize'
  if (r === 'confuse' || r === 'pron') return r
  if (r === 'learn' || r === 'thing' || r === 'culture') return 'learn'
  return 'habit'
}
export const groupsOf = (l: ListenLog): Reason[] => [...new Set((l.reasons ?? []).map(groupOf))]

/** 卒業したか（映像まで届いて、聞き返しなし） */
export const graduated = (l: ListenLog) => (l.level ? l.level === 'image' && !l.replays : l.result === 'ok')

/** 記録の中身を短く（前回の表示用） */
export function describe(l: ListenLog) {
  if (!l.level) {
    const old: Record<OldResult, string> = { ok: '🎯 完璧', guess: '🤔 推測あり', slow: '🔤 意味が遅れた', unknown: '📕 知らない単語', sound: '👂 聞き取れなかった' }
    return l.result ? old[l.result] : ''
  }
  const parts = [`${LEVELS.find((x) => x.id === l.level)!.label}まで`]
  if (l.replays) parts.push(`聞き返し${l.replays}回`)
  for (const r of groupsOf(l)) parts.push(REASONS.find((x) => x.id === r)!.label)
  if (l.words?.length) parts.push(`（${l.words.join(' / ')}）`)
  if (l.phrase) parts.push(`（${l.phrase}）`)
  return parts.join('・')
}

/** 単語メモ（あとで毎朝のドリル作りに使う） */
export interface WordMemo {
  id: string
  word: string
  at: string
  /** listening: 聞き取りで知らなかった単語 / memo: 自分で足した単語 */
  source: 'listening' | 'memo'
  /** phrase: 単語は知っているのに組み合わせがピンと来なかった言い回し */
  kind?: 'phrase'
  /** 出会った文やメモ */
  context?: string
  ja?: string
  /** 📕覚える でタップした文（この文が苦手ドリルを卒業したら、単語が毎朝のドリルの復習に入る） */
  problemId?: string
}

export const sentenceOf = (p: Problem) => p.tokens.map((t) => (t.prefix ? `${t.prefix} ${t.display}` : t.display)).join(' ')

/** 文の各語（タップで選ぶ用）。句読点は外す */
export const wordsOf = (text: string) =>
  text
    .split(/\s+/)
    .map((w) => w.replace(/^[^\w£$€']+|[^\w']+$/g, ''))
    .filter(Boolean)

/** 文ごとの最後の判定 */
export function latest(logs: ListenLog[]): Map<string, ListenLog> {
  const map = new Map<string, ListenLog>()
  for (const l of [...logs].sort((a, b) => a.at.localeCompare(b.at))) {
    const prev = map.get(l.problemId)
    // 卒業しなかったのに理由がない記録（🎬 映像まで届いたけれど聞き返した、など）は、前の理由のまま（同じ苦手ドリルに残る）
    if (prev && !graduated(l) && !l.reasons?.length && prev.reasons?.length) {
      map.set(l.problemId, { ...l, reasons: prev.reasons, ...(l.words?.length || !prev.words?.length ? {} : { words: prev.words }) })
    } else map.set(l.problemId, l)
  }
  return map
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
