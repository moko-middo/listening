import { useVocab, type VocabWord } from '../lib/vocab'

/** 段階（植物が育つように。🫘 苦手ドリルで練習中 → 🌱〜🌸 毎朝のドリルで 0〜4 回クリア → 🎓 卒業） */
const GROW: [string, string][] = [['🌱', 'ドリルに登場'], ['🌿', '1回クリア'], ['🪴', '2回クリア'], ['🌳', '3回クリア'], ['🌸', 'あと1回で卒業']]
const STAGES: { id: string; icon: string; label: string; pick: (w: VocabWord) => boolean }[] = [
  { id: 'learning', icon: '🫘', label: '苦手ドリルで練習中', pick: (w) => !!w.learning },
  ...GROW.map(([icon, label], c) => ({ id: String(c), icon, label, pick: (w: VocabWord) => !w.learning && w.review_count === c })),
]

/** 分析タブの単語: 覚えようとしている単語が、どの段階にどれだけあるか（日常の単語を足す欄は設定タブ） */
export function Words() {
  const { vocab, state } = useVocab()
  const stages = STAGES.map((s) => ({
    ...s,
    words: vocab.words.filter(s.pick).sort((a, b) => a.next_review.localeCompare(b.next_review) || a.word.localeCompare(b.word)),
  }))
  const max = Math.max(1, ...stages.map((s) => s.words.length))

  return (
    <section className="words">
      <h3 className="section-title">📚 単語</h3>

      {state === 'error' && vocab.words.length === 0 && (
        <p className="muted small">単語リストを読めませんでした（設定タブで同期を確認してください）。</p>
      )}
      {state === 'loading' && vocab.words.length === 0 && <p className="muted small">読み込んでいます…</p>}

      <div className="word-stages">
        {stages.map((s) => (
          <details key={s.id} className={`word-stage${s.id === '4' ? ' near' : ''}`}>
            <summary>
              <span className="stage-icon">{s.icon}</span>
              <span className="stage-label">{s.label}</span>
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
                  </li>
                ))}
              </ul>
            )}
          </details>
        ))}
        <div className="word-stage graduated">
          <div className="stage-summary">
            <span className="stage-icon">🎓</span>
            <span className="stage-label">卒業</span>
            <span className="stage-count">{vocab.graduated.length}</span>
            <span className="stage-bar" />
          </div>
        </div>
      </div>

      <details className="word-rule">
        <summary className="small">📖 単語のルール</summary>
        <div className="small">
          <p>
            <strong>① 単語の入り方</strong>
          </p>
          <ul>
            <li>
              聞き取りで <strong>📕 覚える</strong> を選んでタップした単語：その文が「📕 覚える苦手」に入ります（🫘 苦手ドリルで練習中）。同じ文を聞いて、意味と音をセットで覚えます。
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
              その文を<strong>初めて聞いたとき</strong>、聞き返さずに 🎬 映像まで届いたら 1 段階育ちます（🌱 → 🌿 → 🪴 → 🌳 → 🌸）。次の復習は 1 → 3 → 7 → 14 → 30 日後（聞いた日から数えます）
            </li>
            <li>届かなかったら 🌱 に戻って、翌日からやり直し</li>
            <li>🌸 からもう 1 回届いたら、単語も卒業 🎓</li>
            <li>卒業から 30 日たった単語は、ときどき「おさらい」の文としてドリルに出ます（1 本に 2 文まで）。届かなかったら 🌱 に戻ります</li>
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
