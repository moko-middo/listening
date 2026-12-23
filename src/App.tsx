import { useEffect, useMemo, useState } from 'react'
import { Confetti } from './components/Confetti'
import { GoalBar } from './components/GoalBar'
import { Earnings } from './components/Earnings'
import { GeminiSettings } from './components/GeminiSettings'
import { History } from './components/History'
import { Listen } from './components/Listen'
import { SyncSettings, useSyncConfig } from './components/SyncSettings'
import { Analysis } from './components/Analysis'
import { WordAdd } from './components/WordAdd'
import { useLocalStorage } from './hooks/useLocalStorage'
import { useGoalCelebration } from './hooks/useGoalCelebration'
import { useNewVersion } from './hooks/useNewVersion'
import { LOADED_DRILLS } from './lib/drills'
import { daily, earnings, GOAL, localDate, yen } from './lib/earnings'
import type { ListenLog } from './lib/listening'
import { prefetchExplains } from './lib/explains'
import { LOGS, syncNow } from './lib/sync'

type Tab = 'listen' | 'memos' | 'history' | 'settings' | 'rewards' // rewards は💰ボタンから開くページ

export default function App() {
  const [tab, setTab] = useState<Tab>('listen')
  const [logs, setLogs] = useLocalStorage<ListenLog[]>(LOGS, [])
  const days = useMemo(() => earnings(logs), [logs])
  // 📕 覚える苦手 に入った文の単語の説明を、裏で先に書いておく（苦手ドリルで待たないように）
  useEffect(() => {
    void prefetchExplains(logs)
  }, [logs])
  const earned = days.reduce((s, d) => s + d.total, 0)
  const today = daily(logs)
  const [sound, setSound] = useLocalStorage('listening.sound', true)
  const celebrate = useGoalCelebration(today.today, GOAL, sound)
  const todayEarned = days.find((d) => d.date === localDate(new Date()))?.total ?? 0
  const sync = useSyncConfig()
  const updateReady = useNewVersion()

  // はじめて開いたとき（ドリルがまだない）は、届いたらすぐ読み込み直す
  useEffect(() => {
    if (updateReady && LOADED_DRILLS.length === 0) location.reload()
  }, [updateReady])

  // GitHub との同期: 開いたとき・電波が戻ったとき・アプリを離れたとき
  useEffect(() => {
    void syncNow()
    const onHide = () => document.visibilityState === 'hidden' && void syncNow()
    const onOnline = () => void syncNow()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  return (
    <div className="app">
      <header className="header">
        <div className="header-row">
          <h1>
            聞き取り<span>ドリル</span>
          </h1>
          <button className="balance-chip" onClick={() => setTab('rewards')} aria-label="かせいだお金">
            💰 {yen(earned)}
          </button>
        </div>
        <GoalBar goal={{ ...today, goal: GOAL }} unit="文" sound={sound} onToggleSound={() => setSound(!sound)} />
      </header>
      {celebrate && (
        <Confetti
          title="🎉 今日の目標達成！"
          lines={[{ text: `🔥 ${today.streak}日連続` }, { text: `💰 今日 +${yen(todayEarned)}`, earned: true }]}
        />
      )}
      {updateReady && (
        <button className="update-banner" onClick={() => location.reload()}>
          ✨ 新しいドリルが届きました。タップして更新
        </button>
      )}
      {sync?.error && (
        <button className="sync-warning" onClick={() => setTab('settings')}>
          ⚠️ GitHub と同期できていません（設定タブで確認）
        </button>
      )}
      <nav className="tabs">
        <button className={tab === 'listen' ? 'active' : ''} onClick={() => setTab('listen')}>
          練習
        </button>
        <button className={tab === 'memos' ? 'active' : ''} onClick={() => setTab('memos')}>
          分析
        </button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
          履歴
        </button>
        <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>
          設定
        </button>
      </nav>

      {tab === 'rewards' ? (
        <Earnings days={days} onBack={() => setTab('listen')} />
      ) : tab === 'memos' ? (
        <Analysis logs={logs} />
      ) : tab === 'history' ? (
        <History logs={logs} />
      ) : tab === 'settings' ? (
        <>
          <SyncSettings />
          <GeminiSettings />
          <WordAdd />
        </>
      ) : LOADED_DRILLS.length === 0 ? (
        <div className="done">
          {sync ? (
            <p>ドリルを読み込んでいます…（しばらくしても出ないときは、設定タブで同期を確認してください）</p>
          ) : (
            <>
              <p>毎日のドリルは GitHub の非公開リポジトリから読みます。設定タブで鍵を入れてください。</p>
              <button className="primary-btn" onClick={() => setTab('settings')}>
                設定タブへ
              </button>
            </>
          )}
        </div>
      ) : (
        <Listen logs={logs} setLogs={setLogs} />
      )}
    </div>
  )
}
