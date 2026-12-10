import type { Drill } from '../types'
import { parseDrill } from './drill'
import { loadRemoteDrills } from './remoteDrills'

/** 聞き取りに出すドリルの数（新しいものから） */
export const ACTIVE_DRILLS = 3

/** この端末に保存したドリル（非公開リポジトリ eisakubun-data の drills/）。新しい日付が先頭 */
export const DRILLS: Drill[] = Object.entries(loadRemoteDrills())
  .map(([name, md]) => parseDrill(name, md))
  .filter((d) => d.problems.length > 0)
  .sort((a, b) => b.name.localeCompare(a.name))
  .slice(0, ACTIVE_DRILLS)
