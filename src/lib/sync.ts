import { STORAGE_SYNCED } from '../hooks/useLocalStorage'
import { earningLedger } from './earnings'
import type { ListenLog } from './listening'

/**
 * 英作文ドリルと共通の非公開リポジトリ（moko-middo/eisakubun-data）の listening.json に記録を保存し、複数の端末で同じ記録を使う。
 * 英作文ドリル（moko-middo/eisakubun）の src/lib/sync.ts と同じ仕組み。
 *
 * - トークンはこの端末の localStorage（listening.sync）にだけ置く。同期のファイルには入れない
 *   この端末で英作文ドリルを同期していれば、その鍵をそのまま使う（同じリポジトリなので）
 * - 合わせ方は「前回の同期のときの内容」を基準にした 3 方向マージ
 *   - 聞いた記録・単語メモ（一覧）: 両方で増えたものは両方残し、どちらかで消したものは消す
 *   - かせいだ記録（listening.earnings）: 合わせたあとの聞いた記録から作り直す。お財布アプリ（moko-middo/wallet）が読む
 */

export const SYNC_REPO = { owner: 'moko-middo', repo: 'eisakubun-data', path: 'listening.json' }
const CONFIG_KEY = 'listening.sync'
const BASE_KEY = 'listening.sync.base'
/** 英作文ドリルの同期の設定（同じ鍵を使えるように読む） */
const EISAKUBUN_CONFIG = 'eisakubun.sync'

export const LOGS = 'listening.logs'
export const WORDS = 'listening.words'

/** 同期するもの。速さは端末ごと */
const LISTS: Record<string, (x: Record<string, unknown>) => string> = {
  [LOGS]: (x) => `${x.problemId}|${x.at}`,
  // 単語メモ（毎朝のドリル作りで読む）
  [WORDS]: (x) => String(x.id),
  // 📕 覚える の単語の説明（先に裏で書いておいたもの。文ごとに 1 つ）
  'listening.explains': (x) => String(x.id),
}
/** 記録から作るもの（手で書きかえない） */
const EARNINGS = 'listening.earnings'
const KEYS = [...Object.keys(LISTS), EARNINGS]

type Data = Record<string, unknown>

export interface SyncConfig {
  token: string
  lastSyncedAt?: string
  error?: string
}

export function loadConfig(): SyncConfig | null {
  try {
    const own = JSON.parse(localStorage.getItem(CONFIG_KEY) ?? 'null')
    if (own) return own
    // この端末で英作文ドリルを同期していれば、その鍵ではじめる
    const token = JSON.parse(localStorage.getItem(EISAKUBUN_CONFIG) ?? 'null')?.token
    if (!token) return null
    localStorage.setItem(CONFIG_KEY, JSON.stringify({ token }))
    return { token }
  } catch {
    return null
  }
}

export function saveConfig(config: SyncConfig | null) {
  if (config) localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
  else {
    localStorage.removeItem(CONFIG_KEY)
    localStorage.removeItem(BASE_KEY)
  }
}

/** この端末にだけ残っている、英作文ドリルの聞き取りタブ時代の記録と単語メモを引き継ぐ（1 回だけ） */
export function migrateFromEisakubun() {
  const FLAG = 'listening.migrated'
  try {
    if (localStorage.getItem(FLAG)) return
    const pairs: [string, string][] = [
      ['sakubun.listen.logs', LOGS],
      ['sakubun.words', WORDS],
    ]
    for (const [from, to] of pairs) {
      const old = JSON.parse(localStorage.getItem(from) ?? '[]')
      const now = JSON.parse(localStorage.getItem(to) ?? '[]')
      if (!Array.isArray(old) || old.length === 0) continue
      localStorage.setItem(to, JSON.stringify(mergeList(now, old, [], LISTS[to])))
    }
    localStorage.setItem(FLAG, new Date().toISOString())
  } catch {
    // 読めなければ引き継がない（同期で GitHub から入る）
  }
}

// ── 合わせ方 ──────────────────────────────────

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function mergeList(local: unknown, remote: unknown, base: unknown, id: (x: Record<string, unknown>) => string) {
  const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : [])
  const l = arr(local)
  const r = arr(remote)
  const baseIds = new Set(arr(base).map(id))
  const localIds = new Set(l.map(id))
  const remoteIds = new Set(r.map(id))
  const out = new Map<string, Record<string, unknown>>()
  for (const x of [...r, ...l]) {
    const k = id(x)
    // 前回の同期のときにあって、どちらかで消えたものは消したとみなす
    if (baseIds.has(k) && (!localIds.has(k) || !remoteIds.has(k))) continue
    out.set(k, x)
  }
  const list = [...out.values()]
  if (list.every((x) => typeof x.at === 'string')) list.sort((a, b) => String(a.at).localeCompare(String(b.at)))
  return list
}

export function merge(local: Data, remote: Data, base: Data): Data {
  const out: Data = {}
  for (const [key, id] of Object.entries(LISTS)) out[key] = mergeList(local[key], remote[key], base[key], id)
  out[EARNINGS] = earningLedger(out[LOGS] as ListenLog[])
  return out
}

// ── GitHub とのやりとり ──────────────────────────

const url = () => `https://api.github.com/repos/${SYNC_REPO.owner}/${SYNC_REPO.repo}/contents/${SYNC_REPO.path}`
const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
})

const toBase64 = (s: string) => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(bin)
}
const fromBase64 = (b64: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)))

class SyncError extends Error {}

function explain(status: number) {
  if (status === 401) return '鍵（トークン）が正しくないか、期限が切れています'
  if (status === 403) return '鍵に書き込みの権限がありません（Contents: Read and write にしてください）'
  if (status === 404) return 'リポジトリ eisakubun-data が見つかりません（鍵で選んだリポジトリを確認してください）'
  return `GitHub との通信に失敗しました（${status}）`
}

async function fetchRemote(token: string): Promise<{ data: Data; sha?: string }> {
  const res = await fetch(url(), { headers: headers(token), cache: 'no-store' })
  if (res.status === 404) {
    // ファイルがまだない（はじめての同期）か、リポジトリが見えないかを区別する
    const repo = await fetch(`https://api.github.com/repos/${SYNC_REPO.owner}/${SYNC_REPO.repo}`, { headers: headers(token) })
    if (!repo.ok) throw new SyncError(explain(repo.status))
    return { data: {} }
  }
  if (!res.ok) throw new SyncError(explain(res.status))
  const body = await res.json()
  return { data: JSON.parse(fromBase64(body.content)).data ?? {}, sha: body.sha }
}

async function pushRemote(token: string, data: Data, sha?: string) {
  const content = toBase64(JSON.stringify({ app: 'listening', version: 1, savedAt: new Date().toISOString(), data }, null, 1))
  const res = await fetch(url(), {
    method: 'PUT',
    headers: headers(token),
    body: JSON.stringify({ message: `sync ${new Date().toISOString()}`, content, ...(sha ? { sha } : {}) }),
  })
  if (res.status === 409 || res.status === 422) return false // ほかの端末が先に書いた
  if (!res.ok) throw new SyncError(explain(res.status))
  return true
}

const readLocal = (): Data => {
  const d: Data = {}
  for (const key of KEYS) {
    const v = localStorage.getItem(key)
    if (v !== null) d[key] = JSON.parse(v)
  }
  return d
}

let running: Promise<void> | null = null

/**
 * GitHub と同期する。GitHub の内容を読み、手元と合わせて、変わったところを両方に書く。
 * 同時に呼ばれたら 1 回にまとめる。結果は設定（lastSyncedAt / error）に残す
 */
export function syncNow(): Promise<void> {
  running ??= (async () => {
    const config = loadConfig()
    if (!config) return
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const remote = await fetchRemote(config.token)
        const local = readLocal()
        const base: Data = JSON.parse(localStorage.getItem(BASE_KEY) ?? '{}')
        const merged = merge(local, remote.data, base)
        if (!same(merged, local)) {
          for (const [k, v] of Object.entries(merged)) localStorage.setItem(k, JSON.stringify(v))
          window.dispatchEvent(new Event(STORAGE_SYNCED))
        }
        if (!same(merged, remote.data) && !(await pushRemote(config.token, merged, remote.sha))) continue
        localStorage.setItem(BASE_KEY, JSON.stringify(merged))
        saveConfig({ token: config.token, lastSyncedAt: new Date().toISOString() })
        return
      }
      throw new SyncError('ほかの端末と同時に保存したため、同期できませんでした。もう一度お試しください')
    } catch (e) {
      const message = e instanceof SyncError ? e.message : '通信できませんでした（電波のよいところで自動でやり直します）'
      saveConfig({ ...config, error: message })
    } finally {
      window.dispatchEvent(new Event(SYNC_CHANGED))
    }
  })().finally(() => {
    running = null
  })
  return running
}

/** 同期の状態（最後に同期した時刻・エラー）が変わったときのイベント */
export const SYNC_CHANGED = 'listening-sync-changed'

let timer: number | undefined
/** 少し待ってから同期する（続けて解いているあいだは 1 回にまとめる） */
export function scheduleSync(ms = 10_000) {
  if (!loadConfig()) return
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void syncNow(), ms)
}
