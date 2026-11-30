import { computed, reactive } from 'vue'
import type { Judged, QOption, QType, Question, RecordDetail, StudyRecord } from '../types'
import { gradeQuestion, selfGrade as makeSelfGrade } from '../utils/grade'
import { bankById, pushRecord, recordWrongOutcome } from './index'
import { uid } from '../utils/id'
import { TYPE_ORDER } from '../types'

export interface ExamConfig {
  bankId: string
  name: string
  types: QType[] | 'all'
  count: number
  minutes: number
  passScore: number
  scores: Record<QType, number>
  order: 'random' | 'sequence'
  shuffleOptions: boolean
}

export interface ExamItem {
  question: Question
  options: QOption[]
  score: number
}

interface ExamAnswer {
  keys: string[]
  texts: string[]
  judged?: Judged
}

export interface ExamResult {
  score: number
  fullScore: number
  passed: boolean
  correct: number
  total: number
  autoSubmitted: boolean
  perType: Array<{ type: QType; total: number; correct: number; score: number; fullScore: number }>
  details: Array<RecordDetail & { stem: string }>
}

export const exam = reactive<{
  active: boolean
  submitted: boolean
  config: ExamConfig | null
  items: ExamItem[]
  index: number
  answers: Record<string, ExamAnswer>
  startedAt: number
  deadline: number
  result: ExamResult | null
  error: string
}>({
  active: false,
  submitted: false,
  config: null,
  items: [],
  index: 0,
  answers: {},
  startedAt: 0,
  deadline: 0,
  result: null,
  error: ''
})

export const examCurrent = computed(() => exam.items[exam.index] ?? null)

function shuffle<T>(list: T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function startExam(config: ExamConfig): boolean {
  const bank = bankById(config.bankId)
  if (!bank) {
    exam.error = '题库不存在'
    return false
  }
  let pool = bank.questions
  if (config.types !== 'all') pool = pool.filter((q) => (config.types as QType[]).includes(q.type))
  if (!pool.length) {
    exam.error = '当前条件没有可考题目'
    return false
  }
  let picked = config.order === 'random' ? shuffle(pool) : [...pool]
  if (config.count > 0) picked = picked.slice(0, config.count)
  if (!picked.length) {
    exam.error = '当前条件没有可考题目'
    return false
  }
  exam.items = picked.map((question) => ({
    question,
    options: config.shuffleOptions ? shuffle(question.options) : question.options,
    score: config.scores[question.type] ?? question.score
  }))
  exam.answers = {}
  exam.index = 0
  exam.active = true
  exam.submitted = false
  exam.result = null
  exam.error = ''
  exam.config = config
  exam.startedAt = Date.now()
  exam.deadline = config.minutes > 0 ? Date.now() + config.minutes * 60000 : 0
  return true
}

export function examToggle(key: string) {
  const item = examCurrent.value
  if (!item || exam.submitted) return
  const q = item.question
  const ans = (exam.answers[q.id] ??= { keys: [], texts: [] })
  if (q.type === 'blank' || q.type === 'short') return
  if (q.type === 'multiple') {
    const i = ans.keys.indexOf(key)
    if (i >= 0) ans.keys.splice(i, 1)
    else ans.keys.push(key)
  } else {
    ans.keys = ans.keys[0] === key ? [] : [key]
  }
}

export function examSetText(index: number, value: string) {
  const item = examCurrent.value
  if (!item || exam.submitted) return
  const ans = (exam.answers[item.question.id] ??= { keys: [], texts: [] })
  ans.texts[index] = value
}

export function submitExam(auto = false): ExamResult | null {
  if (!exam.active || exam.submitted) return exam.result
  exam.submitted = true
  const perTypeMap = new Map<QType, { total: number; correct: number; score: number; fullScore: number }>()
  const details: Array<RecordDetail & { stem: string }> = []
  let score = 0
  let fullScore = 0
  let correct = 0
  for (const item of exam.items) {
    const ans = exam.answers[item.question.id]
    const q = item.question
    let judged: Judged
    if (q.type === 'short') {
      judged = ans?.judged ?? { verdict: 'ungraded', score: 0, fullScore: item.score, correctKeys: q.answer }
    } else {
      judged = gradeQuestion({ ...q, score: item.score }, ans?.keys ?? [], ans?.texts ?? [])
    }
    score += judged.score
    fullScore += item.score
    if (judged.verdict === 'correct') correct += 1
    const bucket = perTypeMap.get(q.type) ?? { total: 0, correct: 0, score: 0, fullScore: 0 }
    bucket.total += 1
    bucket.correct += judged.verdict === 'correct' ? 1 : 0
    bucket.score += judged.score
    bucket.fullScore += item.score
    perTypeMap.set(q.type, bucket)
    details.push({
      questionId: q.id,
      type: q.type,
      chosen: q.type === 'blank' ? ans?.texts ?? [] : ans?.keys ?? [],
      answer: q.answer,
      correct: judged.verdict === 'correct',
      score: judged.score,
      fullScore: item.score,
      stem: q.stem
    })
    if (judged.verdict !== 'ungraded') recordWrongOutcome(exam.config?.bankId ?? '', q.id, judged.verdict === 'correct')
  }
  const result: ExamResult = {
    score,
    fullScore,
    passed: score >= (exam.config?.passScore ?? 0),
    correct,
    total: exam.items.length,
    autoSubmitted: auto,
    perType: TYPE_ORDER.filter((t) => perTypeMap.has(t)).map((t) => ({ type: t, ...perTypeMap.get(t)! })),
    details
  }
  exam.result = result
  const bank = bankById(exam.config?.bankId ?? '')
  if (bank) {
    const perType: StudyRecord['perType'] = {}
    for (const row of result.perType) perType[row.type] = { total: row.total, correct: row.correct }
    pushRecord({
      id: uid('rec'),
      kind: 'exam',
      bankId: bank.id,
      bankName: bank.name,
      title: '考试：' + (exam.config?.name || '模拟考试') + (auto ? '（自动交卷）' : ''),
      startedAt: exam.startedAt,
      finishedAt: Date.now(),
      total: result.total,
      correct: result.correct,
      score: result.score,
      fullScore: result.fullScore,
      perType,
      details: result.details.map(({ stem: _stem, ...rest }) => rest)
    })
  }
  return result
}

export function examSelfGrade(ok: boolean) {
  const item = examCurrent.value
  if (!item) return
  const ans = (exam.answers[item.question.id] ??= { keys: [], texts: [] })
  if (ans.judged) return
  ans.judged = makeSelfGrade({ ...item.question, score: item.score }, ok)
}

export function exitExam() {
  exam.active = false
}

export function examAnsweredCount(): number {
  return exam.items.filter((item) => {
    const ans = exam.answers[item.question.id]
    if (!ans) return false
    if (item.question.type === 'blank' || item.question.type === 'short') return ans.texts.some((t) => t.trim())
    return ans.keys.length > 0
  }).length
}
