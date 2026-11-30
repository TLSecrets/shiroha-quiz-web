import type { Judged, Question, QType } from '../types'
import { normalizeTextAnswer, splitInlineAnswer, stripWhitespace } from './text'

export function sameSet(a: string[], b: string[]): boolean {
  const x = [...new Set(a)].sort().join('')
  const y = [...new Set(b)].sort().join('')
  return x === y && x.length > 0
}

export function isSubset(a: string[], b: string[]): boolean {
  const s = new Set(b)
  return a.length > 0 && a.every((k) => s.has(k))
}

export function gradeQuestion(q: Question, chosen: string[], texts: string[] = []): Judged {
  const fullScore = q.score || 1
  if (q.type === 'single' || q.type === 'judge') {
    const picked = chosen.slice(0, 1)
    const ok = picked.length === 1 && picked[0] === q.answer[0]
    return { verdict: ok ? 'correct' : 'wrong', score: ok ? fullScore : 0, fullScore, correctKeys: q.answer }
  }
  if (q.type === 'multiple') {
    if (chosen.length === 0) return { verdict: 'wrong', score: 0, fullScore, correctKeys: q.answer }
    if (sameSet(chosen, q.answer)) return { verdict: 'correct', score: fullScore, fullScore, correctKeys: q.answer }
    // 少选：按“少选不得分”处理，但保留 partial 供复盘区分
    if (isSubset(chosen, q.answer)) return { verdict: 'partial', score: 0, fullScore, correctKeys: q.answer }
    return { verdict: 'wrong', score: 0, fullScore, correctKeys: q.answer }
  }
  if (q.type === 'blank') {
    const targets = q.answer
    const ok = targets.every((ans, i) => {
      const accepts = q.blanks?.[i]?.length ? q.blanks[i] : [ans]
      const got = normalizeTextAnswer(texts[i] ?? '')
      return got.length > 0 && accepts.some((a) => normalizeTextAnswer(a) === got)
    })
    const anyFilled = targets.some((_, i) => normalizeTextAnswer(texts[i] ?? '').length > 0)
    return {
      verdict: ok ? 'correct' : anyFilled ? 'partial' : 'wrong',
      score: ok ? fullScore : 0,
      fullScore,
      correctKeys: targets
    }
  }
  return { verdict: 'ungraded', score: 0, fullScore, correctKeys: q.answer }
}

export function selfGrade(q: Question, ok: boolean): Judged {
  const fullScore = q.score || 1
  return { verdict: ok ? 'correct' : 'wrong', score: ok ? fullScore : 0, fullScore, correctKeys: q.answer }
}

export function isAnswered(q: Question, keys: string[], texts: string[]): boolean {
  if (q.type === 'blank') return texts.some((t) => stripWhitespace(t).length > 0)
  if (q.type === 'short') return texts.some((t) => stripWhitespace(t).length > 0)
  return keys.length > 0
}

export function parseAnswerInput(raw: string, type: QType): string[] {
  if (type === 'blank' || type === 'short') {
    return raw.split(/[；;]/).map((s) => s.trim()).filter(Boolean)
  }
  return splitInlineAnswer(raw)
}
