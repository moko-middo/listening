// Gemini に短い説明を書いてもらう（🇬🇧 知る のとき）
// キーはこのブラウザの中にだけ保存する。スピーキング練習（同じサイト）でキーを入れていれば、それを使う

const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest']
const KEY = 'listening.geminiKey'
const SPEAKING_KEY = 'speaking.geminiKey'

const read = (k: string): string => {
  try {
    const v = localStorage.getItem(k)
    return v ? String(JSON.parse(v)) : ''
  } catch {
    return ''
  }
}

/** 自分のキー → スピーキング練習のキーの順 */
export const getGeminiKey = () => read(KEY) || read(SPEAKING_KEY)
export const ownGeminiKey = () => read(KEY)
export const sharedGeminiKey = () => read(SPEAKING_KEY)
export const setGeminiKey = (k: string) => (k.trim() ? localStorage.setItem(KEY, JSON.stringify(k.trim())) : localStorage.removeItem(KEY))

export class GeminiError extends Error {}

const textOf = (data: unknown) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ((data as any)?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('').trim()

/** 1 回呼ぶ。混んでいる・止まったときは次のモデルへ */
export async function callGemini(prompt: string): Promise<string> {
  const key = getGeminiKey()
  if (!key) throw new GeminiError('設定タブで Gemini のキーを入れてください')
  let last = ''
  for (const model of MODELS) {
    // 考える設定は世代で書き方が違うので、だめなら外して頼み直す
    for (const thinking of [{ thinkingBudget: 0 }, null]) {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 30_000)
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 8192, ...(thinking ? { thinkingConfig: thinking } : {}) },
          }),
          signal: ctrl.signal,
        })
        if (res.ok) {
          const text = textOf(await res.json())
          if (text) return text
          last = '返事が空でした'
          break
        }
        last = `${model}: ${res.status}`
        if (res.status === 401 || res.status === 403) throw new GeminiError('Gemini のキーが使えません（設定タブで確認してください）')
        if (res.status === 400 && thinking) continue
        break
      } catch (e) {
        if (e instanceof GeminiError) throw e
        last = ctrl.signal.aborted ? `${model}: 30秒たっても返事がありません` : `${model}: ${String(e)}`
        break
      } finally {
        clearTimeout(timer)
      }
    }
  }
  throw new GeminiError(`説明をもらえませんでした（${last}）`)
}

/** 🇬🇧 知る: イメージが浮かばなかった語の背景を短く説明してもらう。知りたいことを書いていれば、それに答える */
export function explain(sentence: string, ja: string, words: string[], question = '') {
  const target = words.length ? words.map((w) => `「${w}」`).join('と') : '（とくに指定なし。文の中で、日本人がイメージしにくいもの）'
  return callGemini(`あなたはイギリス在住の日本人向けの英語の先生です。
学習者は次の英文を聞いて、意味は分かっても、モノや文化のイメージが浮かびませんでした。

英文: ${sentence}
和訳: ${ja}
イメージが浮かばなかった語: ${target}
${question ? `学習者が知りたいこと: ${question}\n` : ''}
場面が絵として浮かぶように、日本語で説明してください。
- イメージが浮かばなかった語が複数あるときは、1 つずつ、全部について説明する。1 つも飛ばさない
${question ? '- 学習者が知りたいことには、質問が複数あれば全部に、具体的に答える。推測で質問を書き換えない\n' : ''}- イギリスではそれが何で、どんな見た目・どんな場面か。どのくらいよくあることか
- 日本だと何に近いか、どこが違うか
1 つの話題ごとに【話題】の行で始め、それぞれ 150〜250 字ほど。それ以外の見出し・箇条書き・太字などの記号は使わず、ふつうの文章で書いてください。`)
}

/** 📕 覚える: タップした単語の意味・使い方・イメージを説明してもらう。知りたいことを書いていれば、それに答える */
export function explainWord(sentence: string, ja: string, words: string[], question = '') {
  const target = words.length ? words.map((w) => `「${w}」`).join('と') : '（とくに指定なし。文の中で、日本人が知らなそうな単語・言い回し）'
  return callGemini(`あなたはイギリス在住の日本人向けの英語の先生です。
学習者は次の英文を聞いて、知らない単語がありました。

英文: ${sentence}
和訳: ${ja}
覚えたい語: ${target}
${question ? `学習者が知りたいこと: ${question}\n` : ''}
覚えたい語を、聞いたときに意味と場面がすぐ浮かぶように、日本語で説明してください。
- 覚えたい語が複数あるときは、1 つずつ、全部について説明する。1 つも飛ばさない
${question ? '- 学習者が知りたいことには、質問が複数あれば全部に、具体的に答える。推測で質問を書き換えない\n' : ''}- 1 つの語ごとに、次の順で書く
  - 意味（この文での意味。ほかによく使う意味があれば短く）
  - イメージ（どんな見た目・どんな場面で使うか）
  - 使い方（よくいっしょに使う語や言い回しと、短い例文を 1 つ。例文には和訳をつける）
  - 覚え方（語源・つづり・似た語とのちがいなど、覚える手がかりになるものがあれば 1 つ）
1 つの語ごとに【語】の行で始め、それぞれ 150〜300 字ほど。それ以外の見出し・箇条書きの記号・太字などは使わず、ふつうの文章で書いてください。`)
}
