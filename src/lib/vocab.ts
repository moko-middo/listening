import { useEffect, useState } from 'react'
import { loadConfig } from './sync'

/**
 * 単語リスト（毎朝のドリル作りが管理する、eisakubun-data の vocab/）を読んで、この端末に保存しておく。
 * アプリからは読むだけ（書きかえるのは毎朝のドリル作りだけ）
 */
export interface VocabWord {
  word: string
  meaning: string
  first_seen: string
  review_count: number
  next_review: string
  reviews: string[]
  /** listening: 聞き取りの 📕 / phrase: 言い回し / memo: 自分で足した（日常）。ないものはパソコン時代から */
  source?: string
  /** 復習の文を出して、聞き取りの結果を待っている */
  pending?: { problemId: string; date: string }
  /** 📕覚える の単語: この文が苦手ドリルを卒業するまで、毎朝のドリルに出さない */
  learning?: { problemId: string; since: string }
  /** 前回の結果（ok: 届いた / ng: やり直し） */
  last_result?: 'ok' | 'ng'
  /** 復習の結果（聞いた日と、届いたか） */
  results?: { date: string; ok: boolean }[]
}

export interface Vocab {
  words: VocabWord[]
  graduated: VocabWord[]
  processed: string[]
  at?: string
}

const CACHE = 'listening.vocab'
const BASE = 'https://api.github.com/repos/moko-middo/eisakubun-data/contents/vocab'

const empty: Vocab = { words: [], graduated: [], processed: [] }

function readCache(): Vocab {
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(CACHE) ?? '{}') }
  } catch {
    return empty
  }
}

async function getJson(token: string, file: string) {
  const res = await fetch(`${BASE}/${encodeURIComponent(file)}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw', 'X-GitHub-Api-Version': '2022-11-28' },
    cache: 'no-store',
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

/** 単語リストを読む（保存してある分をすぐ出し、開くたびに GitHub から読み直す） */
export function useVocab() {
  const [vocab, setVocab] = useState<Vocab>(readCache)
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading')
  useEffect(() => {
    const token = loadConfig()?.token
    if (!token) {
      setState('error')
      return
    }
    let alive = true
    ;(async () => {
      try {
        const [v, g] = await Promise.all([getJson(token, 'vocab_data.json'), getJson(token, 'vocab_data_卒業.json')])
        const next: Vocab = {
          words: v?.words ?? [],
          graduated: g?.words ?? [],
          processed: v?.processed_memos ?? [],
          at: new Date().toISOString(),
        }
        try {
          localStorage.setItem(CACHE, JSON.stringify(next))
        } catch {
          // 保存できなくても表示はする
        }
        if (alive) {
          setVocab(next)
          setState('ok')
        }
      } catch {
        if (alive) setState('error')
      }
    })()
    return () => {
      alive = false
    }
  }, [])
  return { vocab, state }
}
