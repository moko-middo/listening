import type { Drill } from '../types'
import { parseDrill } from './drill'
import { loadRemoteDrills } from './remoteDrills'

/** この端末に保存したドリル（非公開リポジトリ eisakubun-data の drills/）。新しい日付が先頭 */
export const LOADED_DRILLS: Drill[] = Object.entries(loadRemoteDrills())
  .map(([name, md]) => parseDrill(name, md))
  .filter((d) => d.problems.length > 0)
  .sort((a, b) => b.name.localeCompare(a.name))

/** 開いたときに聞いた文（この端末の記録） */
const heard = (() => {
  try {
    return new Set((JSON.parse(localStorage.getItem('listening.logs') ?? '[]') as { problemId: string }[]).map((l) => l.problemId))
  } catch {
    return new Set<string>()
  }
})()

/**
 * 聞き取りに出すドリル: まだ 20 文全部聞き終わっていないもの全部（新しいものから）。
 * 毎朝のドリル作りも「聞き終わっていないドリルが 3 本」になるように作るので、ここに出ている本数と合う。
 * 聞き終わったドリルは英作文アプリへ（次に開いたときから出ない）
 */
export const DRILLS: Drill[] = LOADED_DRILLS.filter((d) => d.problems.some((p) => !heard.has(p.id)))
/** 聞き終わったドリル（新しいものから）。毎朝のドリル作りで消えるまで、✅ として出す（達成感のため。選べない） */
export const DONE_DRILLS: Drill[] = LOADED_DRILLS.filter((d) => d.problems.every((p) => heard.has(p.id)))
