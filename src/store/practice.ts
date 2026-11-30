import { computed, reactive } from 'vue'
import type { Judged, QOption, QType, Question } from '../types'
import { gradeQuestion, isAnswered, selfGrade as makeSelfGrade } from '../utils/grade'
import { bankById, recordAnswer, setSeqIndex, state } from './index'

export interface PracticeConfig {
  bankId: string
  types: QType[] | 'all'
  source: 'all' | 'wrong' | 'favorite'
  order: 'sequence' | 'random'
  preferUnseen: boolean
  limit: number | null
  shuffleOptions: boolean
  instantJudge: boolean
  autoNext: boolean
  resume: boolean
  /** 只练指定的题（用于错题/收藏/记录里的单题回看） */
  ids?: string[]
}

export interface PracticeItem {
  question: Question
  options: QOption[]
}

interface AnswerState {
  keys: string[]
  texts: string[]
  judged?: Judged
  selfVerdict?: 'correct' | 'wrong'
}

function shuffled<T>(list: T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function answeredQuestionIds(bankId: string): Set<string> {
  const ids = new Set<string>()
  for (const r of state.records) {
    if (r.bankId !== bankId) continue
    for (const d of r.details) ids.add(d.questionId)
  }
  return ids
}

export const practice = reactive<{
  active: boolean
  finished: boolean
  config: PracticeConfig | null
  items: PracticeItem[]
  index: number
  answers: Record<string, AnswerState>
  startedAt: number
  error: string
  title: string
}>({
  active: false,
  finished: false,
  config: null,
  items: [],
  index: 0,
  answers: {},
  startedAt: 0,
  error: '',
  title: ''
})

export const current = computed(() => practice.items[practice.index] ?? null)
export const currentAnswer = computed<AnswerState | null>(() =>
  current.value ? practice.answers[current.value.question.id] ?? null : null
)

export function startPractice(config: PracticeConfig, title = ''): boolean {
  const bank = bankById(config.bankId)
  if (!bank) {
    practice.error = '题库不存在'
    return false
  }
  let pool: Question[] = bank.questions
  if (config.types !== 'all') pool = pool.filter((q) => (config.types as QType[]).includes(q.type))
  if (config.source === 'wrong') {
    const ids = new Set(state.wrong.filter((w) => w.bankId === bank.id && w.status === 'learning').map((w) => w.questionId))
    pool = pool.filter((q) => ids.has(q.id))
  } else if (config.source === 'favorite') {
    const ids = new Set(state.favorites.filter((f) => f.bankId === bank.id).map((f) => f.questionId))
    pool = pool.filter((q) => ids.has(q.id))
  }
  if (config.ids?.length) {
    const keep = new Set(config.ids)
    pool = pool.filter((q) => keep.has(q.id))
  }
  if (!pool.length) {
    practice.error = '当前筛选条件下没有题目'
    return false
  }
  let ordered: Question[]
  let startIndex = 0
  if (config.order === 'sequence') {
    ordered = [...pool]
    if (config.resume) {
      const saved = state.seq[bank.id] ?? 0
      startIndex = Math.min(Math.max(0, saved), ordered.length - 1)
    }
  } else {
    let list = [...pool]
    if (config.preferUnseen) {
      const seen = answeredQuestionIds(bank.id)
      const unseen = shuffled(list.filter((q) => !seen.has(q.id)))
      const seenList = shuffled(list.filter((q) => seen.has(q.id)))
      list = [...unseen, ...seenList]
    } else {
      list = shuffled(list)
    }
    ordered = list
  }
  if (config.limit && config.limit > 0) ordered = ordered.slice(0, config.limit)
  practice.items = ordered.map((question) => ({
    question,
    options: config.shuffleOptions ? shuffled(question.options) : question.options
  }))
  practice.index = Math.min(startIndex, practice.items.length - 1)
  practice.answers = {}
  practice.active = true
  practice.finished = false
  practice.error = ''
  practice.config = config
  practice.startedAt = Date.now()
  practice.title = title || bank.name
  return true
}

export function toggleOption(key: string, multiple: boolean) {
  const item = current.value
  if (!item) return
  const q = item.question
  if (q.type === 'blank' || q.type === 'short') return
  const ans = (practice.answers[q.id] ??= { keys: [], texts: [] })
  if (ans.judged) return
  if (multiple) {
    const i = ans.keys.indexOf(key)
    if (i >= 0) ans.keys.splice(i, 1)
    else ans.keys.push(key)
  } else {
    ans.keys = ans.keys[0] === key ? [] : [key]
  }
  if (practice.config?.instantJudge && ans.keys.length) submit()
}

export function setText(index: number, value: string) {
  const item = current.value
  if (!item) return
  const q = item.question
  const ans = (practice.answers[q.id] ??= { keys: [], texts: [] })
  if (ans.judged) return
  ans.texts[index] = value
}

export function canSubmit(): boolean {
  const item = current.value
  if (!item) return false
  const ans = practice.answers[item.question.id]
  if (!ans) return false
  if (ans.judged) return false
  return isAnswered(item.question, ans.keys, ans.texts)
}

export function submit(): Judged | null {
  const item = current.value
  if (!item) return null
  const q = item.question
  const ans = (practice.answers[q.id] ??= { keys: [], texts: [] })
  if (ans.judged) return ans.judged
  if (!isAnswered(q, ans.keys, ans.texts)) return null
  const judged = gradeQuestion(q, ans.keys, ans.texts)
  ans.judged = judged
  if (judged.verdict !== 'ungraded') {
    const bank = bankById(practice.config?.bankId ?? '')
    if (bank) recordAnswer('practice', bank, q, q.type === 'blank' ? ans.texts : ans.keys, judged)
  }
  return judged
}

export function selfGrade(ok: boolean) {
  const item = current.value
  if (!item) return
  const q = item.question
  const ans = (practice.answers[q.id] ??= { keys: [], texts: [] })
  const judged = makeSelfGrade(q, ok)
  ans.judged = judged
  ans.selfVerdict = ok ? 'correct' : 'wrong'
  const bank = bankById(practice.config?.bankId ?? '')
  if (bank) recordAnswer('practice', bank, q, ans.texts, judged)
}

export function go(index: number) {
  const next = Math.max(0, Math.min(practice.items.length - 1, index))
  practice.index = next
  const cfg = practice.config
  if (cfg && cfg.order === 'sequence') setSeqIndex(cfg.bankId, next)
}

export function next() {
  if (practice.index >= practice.items.length - 1) {
    practice.finished = true
    return
  }
  go(practice.index + 1)
}

export function prev() {
  go(practice.index - 1)
}

export function exitPractice() {
  practice.active = false
}

export function summary() {
  const values = Object.values(practice.answers)
  const judged = values.filter((a) => a.judged)
  const correct = judged.filter((a) => a.judged?.verdict === 'correct').length
  const score = judged.reduce((s, a) => s + (a.judged?.score ?? 0), 0)
  const fullScore = judged.reduce((s, a) => s + (a.judged?.fullScore ?? 0), 0)
  return {
    answered: judged.length,
    correct,
    wrong: judged.length - correct,
    score,
    fullScore,
    total: practice.items.length
  }
}

export function startQuickPractice(bankId: string, questionIds: string[], title = '单题回看'): boolean {
  return startPractice(
    {
      bankId,
      types: 'all',
      source: 'all',
      order: 'sequence',
      preferUnseen: false,
      limit: null,
      shuffleOptions: false,
      instantJudge: state.settings.instantJudge,
      autoNext: false,
      resume: false,
      ids: questionIds
    },
    title
  )
}
