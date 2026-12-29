import { graduated, type ListenLog } from './listening'

/**
 * 聞き取りでかせぐお金。聞いた記録から計算する（記録が同期されれば、どの端末でも同じ金額になる）
 */
export const EARN = {
  /** 1 文聞いて記録するごと */
  sentence: 5,
  /** 🎬 映像まで届いた文（上乗せ） */
  image: 5,
  /** 1 日 GOAL 文聞いた */
  goal: 50,
  /** 聞き取り苦手の文を卒業した（上乗せ） */
  graduate: 10,
}
/** 🎬 と卒業を半分にした日（話す練習のごほうびを上げた分）。これより前の日は、もとの金額で数える */
const HALF_FROM = '2026-12-31'
const imageOn = (date: string) => (date < HALF_FROM ? 10 : EARN.image)
const graduateOn = (date: string) => (date < HALF_FROM ? 20 : EARN.graduate)
export const GOAL = 20
/** 目標を 10 文から 20 文にした日。これより前の日は、もとの 10 文で数える（前の日のお金が変わらないように） */
const GOAL_FROM = '2026-12-25'
export const goalOn = (date: string) => (date < GOAL_FROM ? 10 : GOAL)

export interface Line {
  label: string
  amount: number
}

export interface DayEarning {
  date: string
  count: number
  lines: Line[]
  total: number
}

/** その端末の時刻での日付（YYYY-MM-DD） */
export function localDate(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const byTime = (logs: ListenLog[]) => [...logs].sort((a, b) => a.at.localeCompare(b.at))

/** 日ごとにかせいだお金（古い日から） */
export function earnings(logs: ListenLog[]): DayEarning[] {
  const days = new Map<string, { count: number; image: number; grad: number }>()
  const last = new Map<string, ListenLog>()
  for (const l of byTime(logs)) {
    const date = localDate(new Date(l.at))
    const d = days.get(date) ?? { count: 0, image: 0, grad: 0 }
    d.count++
    if (l.level === 'image' || l.result === 'ok') d.image++
    const prev = last.get(l.problemId)
    if (prev && !graduated(prev) && graduated(l)) d.grad++
    last.set(l.problemId, l)
    days.set(date, d)
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => {
      const lines: Line[] = [{ label: `聞いた ${d.count}文`, amount: d.count * EARN.sentence }]
      if (d.image) lines.push({ label: `🎬 映像まで ${d.image}文`, amount: d.image * imageOn(date) })
      if (d.count >= goalOn(date)) lines.push({ label: '今日の目標達成', amount: EARN.goal })
      if (d.grad) lines.push({ label: `🎓 苦手を卒業 ${d.grad}文`, amount: d.grad * graduateOn(date) })
      return { date, count: d.count, lines, total: lines.reduce((s, x) => s + x.amount, 0) }
    })
}

/** かせいだ記録（お財布アプリ moko-middo/wallet が listening.json から読む。ほかのアプリと同じ形） */
export interface Earning {
  id: string
  at: string
  label: string
  amount: number
  detail: Line[]
}

export function earningLedger(logs: ListenLog[]): Earning[] {
  return earnings(logs)
    .filter((d) => d.total > 0)
    .map((d) => ({
      id: `day:${d.date}`,
      at: new Date(`${d.date}T23:59:59`).toISOString(),
      label: `👂 ${d.count}文聞いた`,
      amount: d.total,
      detail: d.lines,
    }))
}

export interface Daily {
  today: number
  streak: number
  doneToday: boolean
}

/** 今日聞いた数と、目標（GOAL 文）を続けた日数 */
export function daily(logs: ListenLog[], now = new Date()): Daily {
  const counts = new Map<string, number>()
  for (const l of logs) {
    const d = localDate(new Date(l.at))
    counts.set(d, (counts.get(d) ?? 0) + 1)
  }
  const todayKey = localDate(now)
  const today = counts.get(todayKey) ?? 0
  const doneToday = today >= goalOn(todayKey)
  let streak = 0
  const d = new Date(now)
  if (!doneToday) d.setDate(d.getDate() - 1)
  while ((counts.get(localDate(d)) ?? 0) >= goalOn(localDate(d))) {
    streak++
    d.setDate(d.getDate() - 1)
  }
  return { today, streak, doneToday }
}

export const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`
