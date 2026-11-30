import type { Issue, QOption, QType, Question } from '../types'
import { TYPE_LABEL } from '../types'
import { normalizeJudgeAnswer, splitInlineAnswer, splitTextAnswer, stripWhitespace } from './text'
import { questionId } from './id'

export interface ParsedQuestion {
  type: QType
  stem: string
  options: QOption[]
  answer: string[]
  blanks?: string[][]
  analysis?: string
  score: number
  category?: string
}

export interface ParseResult {
  name: string
  description?: string
  questions: ParsedQuestion[]
  issues: Issue[]
}

export const DEFAULT_SCORE: Record<QType, number> = {
  single: 1,
  multiple: 2,
  judge: 1,
  blank: 2,
  short: 5
}

const TYPE_WORDS: Array<[RegExp, QType]> = [
  [/^(单选题|单项选择题|单选|single)$/i, 'single'],
  [/^(多选题|多项选择题|多选|不定项选择题|multiple)$/i, 'multiple'],
  [/^(判断题|是非题|判断|judge|truefalse)$/i, 'judge'],
  [/^(填空题|填空|blank|fill)$/i, 'blank'],
  [/^(简答题|简答|问答|short|shortanswer)$/i, 'short']
]

export function detectType(raw: unknown): QType | null {
  const s = String(raw ?? '').trim()
  if (!s) return null
  for (const [re, type] of TYPE_WORDS) if (re.test(s)) return type
  return null
}

function inferType(options: QOption[], answerRaw: string, stem: string): QType {
  const answer = stripWhitespace(answerRaw)
  const letters = splitInlineAnswer(answerRaw)
  if (options.length === 2) {
    const texts = options.map((o) => stripWhitespace(o.text)).join('|')
    if (/^(正确|错误|对|错|是|否|√|×|T|F|TRUE|FALSE)$/i.test(answer)) return 'judge'
    if (/正确\|错误|对\|错/.test(texts)) return 'judge'
  }
  if (!options.length) {
    if (/(_{2,}|（\s*）|\(\s*\)|【\s*】)/.test(stem) || /填空题/.test(stem)) return 'blank'
    return 'short'
  }
  if (letters.length > 1) return 'multiple'
  if (letters.length === 1) return options.length === 2 ? 'judge' : 'single'
  if (options.length >= 3) return 'single'
  return 'single'
}

function normalizeLetterAnswer(raw: string, options: QOption[]): string[] {
  const letters = splitInlineAnswer(raw)
  if (!letters.length) return []
  const valid = new Set(options.map((o) => o.key))
  return [...new Set(letters.filter((l) => valid.has(l)))].sort()
}

function judgeOptions(): QOption[] {
  return [
    { key: 'A', text: '正确' },
    { key: 'B', text: '错误' }
  ]
}

export function finalizeQuestion(
  input: {
    typeHint: QType | null
    stem: string
    options: QOption[]
    answerRaw: string
    analysis?: string
    category?: string
    score?: number
    no: number
  },
  issues: Issue[]
): ParsedQuestion | null {
  const stem = String(input.stem ?? '').trim()
  let options = input.options
    .map((o) => ({ key: String(o.key || '').toUpperCase(), text: String(o.text ?? '').trim() }))
    .filter((o) => o.key && o.text)
  let type: QType = input.typeHint ?? inferType(options, input.answerRaw, stem)
  if (!stem) {
    issues.push({ no: input.no, level: 'error', message: '题干为空，已跳过' })
    return null
  }
  let answerRaw = String(input.answerRaw ?? '').trim()
  let answer: string[] = []
  let blanks: string[][] | undefined

  if (type === 'judge') {
    if (!options.length) options = judgeOptions()
    if (options.length !== 2) {
      issues.push({ no: input.no, level: 'warn', message: '判断题选项数不是 2，已按前两项处理' })
      options = options.slice(0, 2)
    }
    const letter = normalizeJudgeAnswer(answerRaw)
    const asLetters = normalizeLetterAnswer(answerRaw, options)
    if (letter) {
      answer = [options[0] && letter === 'A' ? options[0].key : options[1] ? options[1].key : letter]
    } else if (asLetters.length) {
      answer = asLetters.slice(0, 1)
      if (asLetters.length > 1) issues.push({ no: input.no, level: 'warn', message: '判断题答案出现多个字母，取第一个' })
    } else {
      issues.push({ no: input.no, level: 'error', message: '判断题答案无法识别（应为 正确/错误/对/错/√/×）' })
      answer = []
    }
  } else if (type === 'blank') {
    answer = splitTextAnswer(answerRaw)
    if (answer.length) blanks = answer.map((a) => [a])
    if (!answer.length) issues.push({ no: input.no, level: 'error', message: '填空题缺少答案（多个空用分号分隔）' })
  } else if (type === 'short') {
    answer = answerRaw ? [answerRaw] : []
    if (!answer.length) issues.push({ no: input.no, level: 'error', message: '简答题缺少参考答案' })
  } else {
    if (!options.length) {
      issues.push({ no: input.no, level: 'error', message: '选择题没有选项，已跳过' })
      return null
    }
    answer = normalizeLetterAnswer(answerRaw, options)
    if (!answer.length) {
      issues.push({ no: input.no, level: 'error', message: '选择题答案无法匹配选项（应写 A / AB / A,B）' })
    }
    if (type === 'single' && answer.length > 1) {
      issues.push({ no: input.no, level: 'warn', message: '单选题答案出现多个字母，已按多选题处理' })
      type = 'multiple'
    }
    if (type === 'multiple' && answer.length === 1) {
      issues.push({ no: input.no, level: 'warn', message: '多选题答案只有 1 个字母，请核对' })
    }
  }

  return {
    type,
    stem,
    options,
    answer,
    blanks,
    analysis: input.analysis?.trim() || undefined,
    score: input.score && input.score > 0 ? input.score : DEFAULT_SCORE[type],
    category: input.category || undefined
  }
}

/* ------------------------------ 文本 / Word 复制文本 ------------------------------ */

const SECTION_RE =
  /^\s*(?:[一二三四五六七八九十]+[、.．]|第[一二三四五六七八九十\d]+(?:部分|章|节)[、.．]?)?\s*(单选题|单项选择题|多选题|多项选择题|判断题|是非题|填空题|简答题)\s*(?:[（(][^）)]*[）)])?\s*$/
const CATEGORY_RE = /^\s*(第[一二三四五六七八九十\d]+[章节][^\n]{0,60})$/ 
const QUESTION_RE = /^\s*(\d{1,4})\s*[.、．)）]\s*(.*)$/
const OPTION_RE = /^\s*([A-Ha-h])\s*[.、．:：)）]\s*(.+?)\s*$/
const ANSWER_RE = /^\s*(?:正确答案|参考答案|标准答案|答案|Answer)\s*[:：]?\s*(.*)$/i
const ANALYSIS_RE = /^\s*(?:解析|答案解析|试题解析|题目解析|分析与解答|解答)\s*[:：]?\s*(.*)$/i

interface Draft {
  no: number
  typeHint: QType | null
  stemLines: string[]
  options: QOption[]
  answerRaw: string
  analysisLines: string[]
  category?: string
}

export function parseTextBank(text: string, fallbackName: string): ParseResult {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  const issues: Issue[] = []
  const questions: ParsedQuestion[] = []
  let sectionType: QType | null = null
  let category: string | undefined
  let draft: Draft | null = null
  let mode: 'stem' | 'option' | 'analysis' = 'stem'
  let no = 0

  const finish = () => {
    if (!draft) return
    const q = finalizeQuestion(
      {
        typeHint: draft.typeHint ?? sectionType,
        stem: draft.stemLines.join('\n'),
        options: draft.options,
        answerRaw: draft.answerRaw,
        analysis: draft.analysisLines.join('\n'),
        category: draft.category,
        no: draft.no
      },
      issues
    )
    if (q) questions.push(q)
    draft = null
  }

  for (const rawLine of lines) {
    const line = rawLine.replace(/\u00a0/g, ' ').trimEnd()
    if (!line.trim()) {
      if (draft && mode === 'stem') draft.stemLines.push('')
      continue
    }
    const section = SECTION_RE.exec(line)
    if (section) {
      finish()
      sectionType = detectType(section[1])
      mode = 'stem'
      continue
    }
    const cat = CATEGORY_RE.exec(line)
    if (cat) {
      finish()
      category = cat[1].trim()
      continue
    }
    const qm = QUESTION_RE.exec(line)
    if (qm) {
      finish()
      no += 1
      let rest = qm[2].trim()
      let typeHint: QType | null = null
      const inlineType = /^(单选题|单项选择题|多选题|多项选择题|判断题|是非题|填空题|简答题)\s*[:：]\s*(.*)$/.exec(rest)
      if (inlineType) {
        typeHint = detectType(inlineType[1])
        rest = inlineType[2]
      }
      draft = {
        no: Number(qm[1]) || no,
        typeHint,
        stemLines: rest ? [rest] : [],
        options: [],
        answerRaw: '',
        analysisLines: [],
        category
      }
      mode = 'stem'
      continue
    }
    if (!draft) continue
    const om = OPTION_RE.exec(line)
    if (om && (mode === 'stem' || mode === 'option')) {
      draft.options.push({ key: om[1].toUpperCase(), text: om[2] })
      mode = 'option'
      continue
    }
    const am = ANSWER_RE.exec(line)
    if (am) {
      draft.answerRaw = am[1].trim()
      mode = 'analysis'
      continue
    }
    const anm = ANALYSIS_RE.exec(line)
    if (anm) {
      if (anm[1].trim()) draft.analysisLines.push(anm[1].trim())
      mode = 'analysis'
      continue
    }
    if (mode === 'stem') {
      draft.stemLines.push(line.trim())
    } else if (mode === 'option' && draft.options.length) {
      const last = draft.options[draft.options.length - 1]
      last.text = (last.text + ' ' + line.trim()).trim()
    } else {
      draft.analysisLines.push(line.trim())
    }
  }
  finish()

  if (!questions.length) issues.push({ no: 0, level: 'error', message: '没有识别到题目：请确认每题以“1.”开头，选项写成“A.”，答案写成“答案：A”' })
  return { name: fallbackName, questions, issues }
}

/* ------------------------------ JSON ------------------------------ */

function optionList(raw: unknown): QOption[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw
      .map((item, index) => {
        if (item && typeof item === 'object') {
          const o = item as Record<string, unknown>
          const key = String(o.key ?? o.k ?? o.label ?? String.fromCharCode(65 + index)).toUpperCase()
          const text = String(o.text ?? o.t ?? o.value ?? o.content ?? '')
          return { key, text }
        }
        return { key: String.fromCharCode(65 + index), text: String(item ?? '') }
      })
      .filter((o) => o.text)
  }
  if (typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>)
      .map(([key, text]) => ({ key: key.toUpperCase(), text: String(text ?? '') }))
      .filter((o) => o.text)
  }
  return []
}

function answerRawOf(raw: Record<string, unknown>): string {
  const candidate = raw.answer ?? raw.answerKeys ?? raw.answers ?? raw.correct ?? raw.correctAnswer ?? raw.key
  if (Array.isArray(candidate)) return candidate.map((x) => String(x)).join('')
  return String(candidate ?? '')
}

export function normalizeJsonQuestion(raw: Record<string, unknown>, index: number, issues: Issue[]): ParsedQuestion | null {
  const type = detectType(raw.type ?? raw.typeLabel ?? raw.questionType ?? '')
  const stem = String(raw.stem ?? raw.question ?? raw.title ?? raw.content ?? '').trim()
  const options = optionList(raw.options ?? raw.choices ?? raw.items)
  const answerRaw = answerRawOf(raw)
  const analysis = String(raw.analysis ?? raw.explanation ?? raw.explain ?? raw.analyze ?? '').trim()
  const scoreRaw = Number(raw.score ?? raw.points ?? raw.point ?? 0)
  const category = String(raw.category ?? raw.chapter ?? raw.group ?? raw.topic ?? raw.section ?? '').trim()
  return finalizeQuestion(
    {
      typeHint: type,
      stem,
      options,
      answerRaw,
      analysis,
      category: category || undefined,
      score: scoreRaw,
      no: index + 1
    },
    issues
  )
}

export function parseJsonBank(text: string, fallbackName: string): ParseResult {
  const issues: Issue[] = []
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (error) {
    return { name: fallbackName, questions: [], issues: [{ no: 0, level: 'error', message: 'JSON 解析失败：' + (error as Error).message }] }
  }
  const root = (Array.isArray(data) ? { questions: data } : data) as Record<string, unknown>
  const list = (root.questions ??
    root.data ??
    (root.bank as Record<string, unknown>)?.questions ??
    (Array.isArray(root.banks) ? (root.banks as Record<string, unknown>[])[0]?.questions : null)) as unknown
  const meta = (root.meta ?? {}) as Record<string, unknown>
  const name = String(root.name ?? root.title ?? meta.title ?? meta.name ?? (Array.isArray(root.banks) ? (root.banks as Record<string, unknown>[])[0]?.name : '') ?? fallbackName).trim() || fallbackName
  if (!Array.isArray(list)) {
    return { name, questions: [], issues: [{ no: 0, level: 'error', message: 'JSON 结构不认识：需要题目数组，或包含 questions 数组的对象' }] }
  }
  const questions = list
    .map((item, i) => normalizeJsonQuestion((item ?? {}) as Record<string, unknown>, i, issues))
    .filter((q): q is ParsedQuestion => !!q)
  if (!questions.length) issues.push({ no: 0, level: 'error', message: 'JSON 中没有可用题目' })
  return { name, questions, issues }
}

/* ------------------------------ CSV ------------------------------ */

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i += 1
      } else if (c === '"') {
        quoted = false
      } else {
        cur += c
      }
    } else if (c === '"') {
      quoted = true
    } else if (c === ',') {
      out.push(cur)
      cur = ''
    } else {
      cur += c
    }
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

export function parseCsvBank(text: string, fallbackName: string): ParseResult {
  const issues: Issue[] = []
  const rows = String(text ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => l.trim())
    .map(splitCsvLine)
  if (!rows.length) return { name: fallbackName, questions: [], issues: [{ no: 0, level: 'error', message: 'CSV 为空' }] }
  const header = rows[0].map((h) => h.replace(/\s+/g, ''))
  const indexOf = (...names: string[]) => header.findIndex((h) => names.some((n) => h === n || h.includes(n)))
  const iType = indexOf('题型', '类型', 'type')
  const iStem = indexOf('题干', '题目', '问题', 'question')
  const iAnswer = indexOf('答案', 'answer')
  const iAnalysis = indexOf('解析', 'analysis')
  const iScore = indexOf('分值', '分数', 'score')
  const iCategory = indexOf('章节', '分类', '类别', 'category', 'chapter')
  const optionCols: Array<{ idx: number; key: string }> = []
  header.forEach((h, i) => {
    const m = /^([A-H])$/.exec(h) || /^选项([A-H])$/.exec(h)
    if (m) optionCols.push({ idx: i, key: m[1] })
  })
  if (iStem < 0 || !optionCols.length) {
    return {
      name: fallbackName,
      questions: [],
      issues: [{ no: 0, level: 'error', message: 'CSV 需要表头包含「题干」和至少一个选项列（A/B/C/D）' }]
    }
  }
  const questions: ParsedQuestion[] = []
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r]
    const options = optionCols
      .filter((c) => (row[c.idx] ?? '').length > 0)
      .map((c) => ({ key: c.key, text: row[c.idx] }))
    const q = finalizeQuestion(
      {
        typeHint: iType >= 0 ? detectType(row[iType]) : null,
        stem: row[iStem] ?? '',
        options,
        answerRaw: iAnswer >= 0 ? row[iAnswer] ?? '' : '',
        analysis: iAnalysis >= 0 ? row[iAnalysis] : '',
        score: iScore >= 0 ? Number(row[iScore]) : 0,
        category: iCategory >= 0 ? row[iCategory] : undefined,
        no: r
      },
      issues
    )
    if (q) questions.push(q)
  }
  if (!questions.length) issues.push({ no: 0, level: 'error', message: 'CSV 中没有可用题目' })
  return { name: fallbackName, questions, issues }
}

/* ------------------------------ 入口 ------------------------------ */

export function parseBankFile(text: string, fileName: string, fallbackName = '导入题库'): ParseResult {
  const clean = String(text ?? '').replace(/^\uFEFF/, '')
  const baseName = fileName ? fileName.replace(/\.[^.]+$/, '') : fallbackName
  const head = clean.trimStart().slice(0, 1)
  if (head === '{' || head === '[') return parseJsonBank(clean, baseName)
  if (/\.csv$/i.test(fileName)) return parseCsvBank(clean, baseName)
  const firstLine = clean.split('\n')[0] ?? ''
  if (firstLine.includes(',') && /题干|题目|题型|question/i.test(firstLine)) return parseCsvBank(clean, baseName)
  return parseTextBank(clean, baseName)
}

export function toQuestions(parsed: ParsedQuestion[]): Question[] {
  return parsed.map((q) => ({
    id: questionId(q.type, q.stem, q.options.map((o) => o.key + o.text)),
    type: q.type,
    stem: q.stem,
    options: q.options,
    answer: q.answer,
    blanks: q.blanks,
    analysis: q.analysis,
    score: q.score,
    category: q.category
  }))
}

export function typeLabel(type: QType): string {
  return TYPE_LABEL[type]
}
