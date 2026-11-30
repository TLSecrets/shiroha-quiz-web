import katex from 'katex'

const ESC: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

export function escapeHtml(s: string): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c])
}

/** 把题干/选项里的 $...$、$$...$$、\\(...\\) 交给 KaTeX 渲染，其余内容做 HTML 转义。 */
export function renderRich(input: string): string {
  const text = String(input ?? '')
  let out = ''
  let i = 0
  const pushText = (chunk: string) => {
    out += escapeHtml(chunk).replace(/\n/g, '<br>')
  }
  while (i < text.length) {
    const rest = text.slice(i)
    const block = /^\$\$([\s\S]+?)\$\$/.exec(rest)
    const inline = /^\$([^$\n]+?)\$/.exec(rest)
    const paren = /^\\\(([\s\S]+?)\\\)/.exec(rest)
    const m = block || inline || paren
    if (m) {
      const tex = m[1]
      try {
        out += katex.renderToString(tex, { throwOnError: false, displayMode: !!block })
      } catch {
        out += escapeHtml(m[0])
      }
      i += m[0].length
      continue
    }
    const next = text.indexOf('$', i + 1)
    if (next < 0) {
      pushText(text.slice(i))
      break
    }
    pushText(text.slice(i, next))
    i = next
  }
  return out
}

export function stripWhitespace(s: string): string {
  return String(s ?? '').replace(/\s+/g, '')
}

/** 判断题答案归一化为 A(正确) / B(错误) */
export function normalizeJudgeAnswer(raw: string): string {
  const s = stripWhitespace(raw).replace(/[。．.]$/, '')
  if (/^(A|对|正确|是|√|✓|✔|T|TRUE|Y|YES)$/i.test(s)) return 'A'
  if (/^(B|错|错误|否|×|✗|✘|X|F|FALSE|N|NO)$/i.test(s)) return 'B'
  return ''
}

/** 文本答案比较：去空白、统一大小写、去常见中英文标点 */
export function normalizeTextAnswer(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[，。；、,.;:!?！？"'“”‘’()（）\[\]【】]/g, '')
}

export function splitInlineAnswer(raw: string): string[] {
  const compact = stripWhitespace(raw).toUpperCase()
  const letters = compact.match(/^[A-H]{1,8}$/)
  if (letters) return compact.split('')
  const parts = String(raw ?? '')
    .split(/[;,，；、|/\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (parts.length > 1 && parts.every((p) => /^[A-H]$/i.test(p))) return parts.map((p) => p.toUpperCase())
  return []
}

export function splitTextAnswer(raw: string): string[] {
  return String(raw ?? '')
    .split(/[；;]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function short(s: string, n = 60): string {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}

export function formatDate(ts: number): string {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function formatDay(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** 题库包内的图片路径（packs/images/xxx.png）→ 可在页面直接引用的绝对 URL */
export function packImageUrl(p?: string): string {
  return p ? new URL('packs/' + p, document.baseURI).href : ''
}
