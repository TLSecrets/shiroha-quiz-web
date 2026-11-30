export type QType = 'single' | 'multiple' | 'judge' | 'blank' | 'short'

export const TYPE_LABEL: Record<QType, string> = {
  single: '单选题',
  multiple: '多选题',
  judge: '判断题',
  blank: '填空题',
  short: '简答题'
}

export const TYPE_ORDER: QType[] = ['single', 'multiple', 'judge', 'blank', 'short']

export interface QOption {
  key: string
  text: string
}

export interface Question {
  id: string
  type: QType
  stem: string
  options: QOption[]
  /** 客观题：正确答案选项 key；填空题：每个空的标准答案（按空位顺序）；简答题：参考答案文本 */
  answer: string[]
  /** 多选题是否“少选即不得分”（与标准答案完全一致才算对），默认 true */
  strict?: boolean
  analysis?: string
  score: number
  /** 章节 / 分类 */
  category?: string
  /** 题图：相对 packs/ 的路径，如 images/comm-37.png */
  image?: string
  /** 多空填空：每个空的可接受答案（包含 answer 中的那一项） */
  blanks?: string[][]
}

export interface Bank {
  id: string
  name: string
  description?: string
  createdAt: number
  updatedAt: number
  questions: Question[]
}

export interface WrongEntry {
  bankId: string
  questionId: string
  wrongCount: number
  rightCount: number
  streak: number
  /** learning=未掌握/复习中；mastered=已掌握（连续答对 2 次） */
  status: 'learning' | 'mastered'
  reviewLevel: number
  lastWrongAt: number
  lastRightAt: number
  nextReviewAt: number
}

export interface FavoriteEntry {
  bankId: string
  questionId: string
  at: number
}

export interface RecordDetail {
  questionId: string
  type: QType
  chosen: string[]
  answer: string[]
  correct: boolean
  score: number
  fullScore: number
}

export interface StudyRecord {
  id: string
  kind: 'practice' | 'exam'
  bankId: string
  bankName: string
  title: string
  startedAt: number
  finishedAt: number
  total: number
  correct: number
  score: number
  fullScore: number
  perType: Partial<Record<QType, { total: number; correct: number }>>
  details: RecordDetail[]
}

export interface Settings {
  theme: 'light' | 'dark'
  autoNextOnCorrect: boolean
  instantJudge: boolean
  shuffleOptions: boolean
  practiceSize: number
}

export interface SeqProgress {
  bankId: string
  index: number
  updatedAt: number
}

export interface AppState {
  version: number
  banks: Bank[]
  wrong: WrongEntry[]
  favorites: FavoriteEntry[]
  records: StudyRecord[]
  seq: Record<string, number>
  settings: Settings
  activeBankId: string
  createdAt: number
}

export type Verdict = 'correct' | 'wrong' | 'partial' | 'ungraded'

export interface Judged {
  verdict: Verdict
  score: number
  fullScore: number
  correctKeys: string[]
}

export interface Issue {
  no: number
  level: 'error' | 'warn'
  message: string
}
