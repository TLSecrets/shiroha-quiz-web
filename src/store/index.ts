import { computed, reactive, watch } from 'vue'
import type {
  AppState,
  Bank,
  FavoriteEntry,
  Judged,
  QType,
  Question,
  RecordDetail,
  Settings,
  StudyRecord,
  WrongEntry
} from '../types'
import { uid } from '../utils/id'

export const STORAGE_KEY = 'shiroha_quiz_web_v1'
export const SCHEMA_VERSION = 1

const DAY = 24 * 60 * 60 * 1000
export const REVIEW_INTERVALS = [1, 1, 3, 7, 14, 30, 60]

export function defaultSettings(): Settings {
  return {
    theme: 'light',
    autoNextOnCorrect: true,
    instantJudge: false,
    shuffleOptions: true,
    practiceSize: 20
  }
}

function emptyState(): AppState {
  return {
    version: SCHEMA_VERSION,
    banks: [],
    wrong: [],
    favorites: [],
    records: [],
    seq: {},
    settings: defaultSettings(),
    activeBankId: '',
    createdAt: Date.now()
  }
}

function migrate(raw: unknown): AppState {
  const base = emptyState()
  if (!raw || typeof raw !== 'object') return base
  const data = raw as Partial<AppState>
  return {
    ...base,
    ...data,
    version: SCHEMA_VERSION,
    banks: Array.isArray(data.banks) ? data.banks : [],
    wrong: Array.isArray(data.wrong) ? data.wrong : [],
    favorites: Array.isArray(data.favorites) ? data.favorites : [],
    records: Array.isArray(data.records) ? data.records : [],
    seq: data.seq && typeof data.seq === 'object' ? data.seq : {},
    settings: { ...base.settings, ...(data.settings ?? {}) }
  }
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyState()
    return migrate(JSON.parse(raw))
  } catch {
    return emptyState()
  }
}

export const state = reactive<AppState>(load())

let saveTimer: number | undefined
export function persistNow(): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch (error) {
    console.warn('[shiroha] 本地保存失败', error)
    return false
  }
}
function scheduleSave() {
  if (saveTimer) window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    saveTimer = undefined
    persistNow()
  }, 250)
}
watch(state, scheduleSave, { deep: true })

/* ------------------------------ 题库 ------------------------------ */

export function activeBank(): Bank | null {
  return state.banks.find((b) => b.id === state.activeBankId) ?? state.banks[0] ?? null
}

export function bankById(id: string): Bank | null {
  return state.banks.find((b) => b.id === id) ?? null
}

export function setActiveBank(id: string) {
  state.activeBankId = id
}

export function createBank(name: string, questions: Question[], description = ''): Bank {
  const now = Date.now()
  const bank: Bank = {
    id: uid('bank'),
    name: name.trim() || '未命名题库',
    description,
    createdAt: now,
    updatedAt: now,
    questions
  }
  state.banks.unshift(bank)
  state.activeBankId = bank.id
  return bank
}

export function renameBank(id: string, name: string) {
  const bank = bankById(id)
  if (!bank) return
  bank.name = name.trim() || bank.name
  bank.updatedAt = Date.now()
}

export function updateBankDescription(id: string, description: string) {
  const bank = bankById(id)
  if (!bank) return
  bank.description = description
  bank.updatedAt = Date.now()
}

export function deleteBank(id: string) {
  state.banks = state.banks.filter((b) => b.id !== id)
  state.wrong = state.wrong.filter((w) => w.bankId !== id)
  state.favorites = state.favorites.filter((f) => f.bankId !== id)
  delete state.seq[id]
  if (state.activeBankId === id) state.activeBankId = state.banks[0]?.id ?? ''
}

export function addQuestions(bankId: string, questions: Question[]): number {
  const bank = bankById(bankId)
  if (!bank) return 0
  const existing = new Set(bank.questions.map((q) => q.id))
  const fresh = questions.filter((q) => !existing.has(q.id))
  bank.questions.push(...fresh)
  bank.updatedAt = Date.now()
  return fresh.length
}

export function deleteQuestion(bankId: string, questionId: string) {
  const bank = bankById(bankId)
  if (!bank) return
  bank.questions = bank.questions.filter((q) => q.id !== questionId)
  bank.updatedAt = Date.now()
  state.wrong = state.wrong.filter((w) => !(w.bankId === bankId && w.questionId === questionId))
  state.favorites = state.favorites.filter((f) => !(f.bankId === bankId && f.questionId === questionId))
}

export function saveQuestion(bankId: string, question: Question) {
  const bank = bankById(bankId)
  if (!bank) return
  const index = bank.questions.findIndex((q) => q.id === question.id)
  if (index >= 0) bank.questions[index] = question
  else bank.questions.push(question)
  bank.updatedAt = Date.now()
}

export function bankStats(bank: Bank) {
  return {
    total: bank.questions.length,
    types: bank.questions.reduce<Record<string, number>>((acc, q) => {
      acc[q.type] = (acc[q.type] ?? 0) + 1
      return acc
    }, {})
  }
}

/* ------------------------------ 收藏 ------------------------------ */

export function isFavorite(bankId: string, questionId: string): boolean {
  return state.favorites.some((f) => f.bankId === bankId && f.questionId === questionId)
}

export function toggleFavorite(bankId: string, questionId: string): boolean {
  const i = state.favorites.findIndex((f) => f.bankId === bankId && f.questionId === questionId)
  if (i >= 0) {
    state.favorites.splice(i, 1)
    return false
  }
  state.favorites.unshift({ bankId, questionId, at: Date.now() })
  return true
}

export function favoritesOfBank(bankId: string): FavoriteEntry[] {
  return state.favorites.filter((f) => !bankId || f.bankId === bankId)
}

/* ------------------------------ 错题 ------------------------------ */

export function wrongKey(bankId: string, questionId: string) {
  return bankId + '::' + questionId
}

export function findWrong(bankId: string, questionId: string): WrongEntry | undefined {
  return state.wrong.find((w) => w.bankId === bankId && w.questionId === questionId)
}

function nextReviewAt(entry: WrongEntry): number {
  const days = REVIEW_INTERVALS[Math.max(0, Math.min(REVIEW_INTERVALS.length - 1, entry.reviewLevel))]
  return Date.now() + days * DAY
}

/** 记录一次作答（练习/考试都会调用），维护错题本状态。 */
export function recordWrongOutcome(bankId: string, questionId: string, correct: boolean) {
  let entry = findWrong(bankId, questionId)
  if (correct) {
    if (!entry) return
    entry.rightCount += 1
    entry.streak += 1
    entry.lastRightAt = Date.now()
    if (entry.streak >= 2) entry.status = 'mastered'
    entry.reviewLevel = Math.min(REVIEW_INTERVALS.length - 1, entry.reviewLevel + 1)
    entry.nextReviewAt = nextReviewAt(entry)
    return
  }
  if (!entry) {
    entry = {
      bankId,
      questionId,
      wrongCount: 1,
      rightCount: 0,
      streak: 0,
      status: 'learning',
      reviewLevel: 0,
      lastWrongAt: Date.now(),
      lastRightAt: 0,
      nextReviewAt: 0
    }
    state.wrong.unshift(entry)
  } else {
    entry.wrongCount += 1
    entry.streak = 0
    entry.status = 'learning'
    entry.reviewLevel = 0
    entry.lastWrongAt = Date.now()
    entry.nextReviewAt = nextReviewAt(entry)
  }
}

export function wrongOfBank(bankId: string): WrongEntry[] {
  return state.wrong.filter((w) => !bankId || w.bankId === bankId)
}

export function removeWrong(bankId: string, questionId: string) {
  state.wrong = state.wrong.filter((w) => !(w.bankId === bankId && w.questionId === questionId))
}

export function markWrongMastered(bankId: string, questionId: string) {
  const entry = findWrong(bankId, questionId)
  if (!entry) return
  entry.status = 'mastered'
  entry.streak = Math.max(2, entry.streak)
  entry.reviewLevel = REVIEW_INTERVALS.length - 1
  entry.nextReviewAt = Date.now() + REVIEW_INTERVALS[REVIEW_INTERVALS.length - 1] * DAY
}

export function clearWrong(bankId?: string) {
  state.wrong = bankId ? state.wrong.filter((w) => w.bankId !== bankId) : []
}

/* ------------------------------ 记录 ------------------------------ */

export function pushRecord(record: StudyRecord) {
  state.records.unshift(record)
  // 只保留最近 3000 条，避免本地存储无限膨胀
  if (state.records.length > 3000) state.records.length = 3000
}

export function recordAnswer(
  kind: 'practice' | 'exam',
  bank: Bank,
  q: Question,
  chosen: string[],
  judged: Judged
): StudyRecord {
  const detail: RecordDetail = {
    questionId: q.id,
    type: q.type,
    chosen: [...chosen],
    answer: [...q.answer],
    correct: judged.verdict === 'correct',
    score: judged.score,
    fullScore: judged.fullScore
  }
  const record: StudyRecord = {
    id: uid('rec'),
    kind,
    bankId: bank.id,
    bankName: bank.name,
    title: kind === 'practice' ? '练习：' + q.stem.slice(0, 24) : '模拟考试',
    startedAt: Date.now(),
    finishedAt: Date.now(),
    total: 1,
    correct: detail.correct ? 1 : 0,
    score: detail.score,
    fullScore: detail.fullScore,
    perType: { [q.type]: { total: 1, correct: detail.correct ? 1 : 0 } } as StudyRecord['perType'],
    details: [detail]
  }
  pushRecord(record)
  recordWrongOutcome(bank.id, q.id, detail.correct)
  return record
}

export function clearRecords() {
  state.records = []
}

/* ------------------------------ 顺序进度 ------------------------------ */

export function setSeqIndex(bankId: string, index: number) {
  state.seq[bankId] = index
}

/* ------------------------------ 统计 ------------------------------ */

function dayStart(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export const stats = computed(() => {
  const records = state.records
  const total = records.length
  const correct = records.reduce((sum, r) => sum + (r.correct ?? 0), 0)
  const totalQuestions = records.reduce((sum, r) => sum + (r.total ?? 0), 0)
  const today = dayStart(Date.now())
  const todayCount = records.filter((r) => r.finishedAt >= today).length
  const days = new Set(records.map((r) => new Date(r.finishedAt).toDateString()))
  let streak = 0
  const cursor = new Date()
  cursor.setHours(0, 0, 0, 0)
  while (days.has(cursor.toDateString())) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  const byBank = new Map<string, { name: string; total: number; correct: number }>()
  const byType = new Map<QType, { total: number; correct: number }>()
  for (const r of records) {
    const b = byBank.get(r.bankId) ?? { name: r.bankName, total: 0, correct: 0 }
    b.total += r.total
    b.correct += r.correct
    byBank.set(r.bankId, b)
    for (const [type, v] of Object.entries(r.perType ?? {})) {
      if (!v) continue
      const t = byType.get(type as QType) ?? { total: 0, correct: 0 }
      t.total += v.total
      t.correct += v.correct
      byType.set(type as QType, t)
    }
  }
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const day = dayStart(Date.now() - (13 - i) * DAY)
    const next = day + DAY
    const items = records.filter((r) => r.finishedAt >= day && r.finishedAt < next)
    return {
      day,
      count: items.length,
      correct: items.reduce((s, r) => s + r.correct, 0),
      total: items.length
    }
  })
  return {
    total,
    totalQuestions,
    correct,
    todayCount,
    accuracy: totalQuestions ? Math.round((correct / totalQuestions) * 100) : 0,
    streak,
    activeDays: days.size,
    byBank: [...byBank.entries()].map(([id, v]) => ({ id, ...v, accuracy: v.total ? Math.round((v.correct / v.total) * 100) : 0 })),
    byType: [...byType.entries()].map(([type, v]) => ({ type, ...v, accuracy: v.total ? Math.round((v.correct / v.total) * 100) : 0 })),
    last14,
    dueWrong: state.wrong.filter((w) => w.status === 'learning' && w.nextReviewAt <= Date.now()).length,
    wrongCount: state.wrong.filter((w) => w.status === 'learning').length
  }
})

/* ------------------------------ 备份 ------------------------------ */

export function exportBackup(): string {
  return JSON.stringify({ app: 'shiroha-quiz-web', exportedAt: new Date().toISOString(), data: state }, null, 2)
}

export function importBackup(json: string, mode: 'merge' | 'replace' = 'replace'): { ok: boolean; message: string } {
  try {
    const parsed = JSON.parse(json)
    const data = parsed?.data ?? parsed
    if (!data || !Array.isArray(data.banks)) return { ok: false, message: '不是本应用导出的备份文件' }
    const next = migrate(data)
    if (mode === 'replace') {
      Object.assign(state, next)
    } else {
      const names = new Set(state.banks.map((b) => b.id))
      for (const bank of next.banks) {
        state.banks.push(names.has(bank.id) ? { ...bank, id: uid('bank'), name: bank.name + '（导入）' } : bank)
      }
      const recIds = new Set(state.records.map((r) => r.id))
      state.records.push(...next.records.filter((r) => !recIds.has(r.id)))
      const wrongKeySet = new Set(state.wrong.map((w) => wrongKey(w.bankId, w.questionId)))
      state.wrong.push(...next.wrong.filter((w) => !wrongKeySet.has(wrongKey(w.bankId, w.questionId))))
      const favKeySet = new Set(state.favorites.map((f) => wrongKey(f.bankId, f.questionId)))
      state.favorites.push(...next.favorites.filter((f) => !favKeySet.has(wrongKey(f.bankId, f.questionId))))
    }
    persistNow()
    return { ok: true, message: '导入成功' }
  } catch (error) {
    return { ok: false, message: '备份解析失败：' + (error as Error).message }
  }
}

export function clearAll() {
  state.banks = []
  state.wrong = []
  state.favorites = []
  state.records = []
  state.seq = {}
  state.activeBankId = ''
  state.settings = defaultSettings()
  persistNow()
}

export function seedDemoIfEmpty(banks: Bank[]) {
  if (state.banks.length) return
  for (const bank of banks) state.banks.push(bank)
  state.activeBankId = state.banks[0]?.id ?? ''
  persistNow()
}
