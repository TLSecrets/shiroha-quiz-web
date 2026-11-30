// 用 GitHub REST API 把 dist/ 发布到 gh-pages 分支。
// 用途：本机到 github.com:443 的 TCP 连接会被重置（git push 失败），但 api.github.com 可用。
// 用法：GH_TOKEN=... node scripts/deploy-pages-api.mjs
// 环境变量：GH_REPO（默认 TLSecrets/shiroha-quiz-web）、GH_PAGES_BRANCH（默认 gh-pages）、GH_TOKEN（必填）
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = process.env.GH_REPO || 'TLSecrets/shiroha-quiz-web'
const BRANCH = process.env.GH_PAGES_BRANCH || 'gh-pages'
const TOKEN = process.env.GH_TOKEN
if (!TOKEN) {
  console.error('缺少 GH_TOKEN 环境变量')
  process.exit(1)
}

const ROOT = fileURLToPath(new URL('../dist/', import.meta.url))
const API = 'https://api.github.com'

async function api(path, init = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'shiroha-quiz-web-deploy',
      ...(init.headers || {})
    }
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${init.method || 'GET'} ${path} -> ${res.status} ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : {}
}

function walk(dir, base = '', acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? base + '/' + e.name : e.name
    if (e.isDirectory()) walk(join(dir, e.name), rel, acc)
    else acc.push({ path: rel, abs: join(dir, e.name), size: statSync(join(dir, e.name)).size })
  }
  return acc
}

const files = walk(ROOT)
files.push({ path: '.nojekyll', abs: null, size: 0 })
console.log(`上传 ${files.length} 个文件（${(files.reduce((a, b) => a + b.size, 0) / 1024 / 1024).toFixed(2)} MB）`)

// 并发建 blob
const tree = []
let done = 0
const CONCURRENCY = 6
let cursor = 0
async function worker() {
  while (cursor < files.length) {
    const f = files[cursor++]
    const content = f.abs ? readFileSync(f.abs).toString('base64') : ''
    const blob = await api(`/repos/${REPO}/git/blobs`, {
      method: 'POST',
      body: JSON.stringify({ content, encoding: 'base64' })
    })
    tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha })
    done++
    if (done % 20 === 0) console.log(`  ${done}/${files.length}`)
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker))

const newTree = await api(`/repos/${REPO}/git/trees`, {
  method: 'POST',
  body: JSON.stringify({ tree })
})
const ref = await api(`/repos/${REPO}/git/ref/heads/${BRANCH}`).catch(() => null)
const parents = ref ? [ref.object.sha] : []
const commit = await api(`/repos/${REPO}/git/commits`, {
  method: 'POST',
  body: JSON.stringify({
    message: `chore(pages): 发布 ${new Date().toISOString().slice(0, 10)} 构建`,
    tree: newTree.sha,
    parents
  })
})
if (ref) {
  await api(`/repos/${REPO}/git/refs/heads/${BRANCH}`, {
    method: 'PATCH',
    body: JSON.stringify({ sha: commit.sha, force: true })
  })
} else {
  await api(`/repos/${REPO}/git/refs`, {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: commit.sha })
  })
}
console.log('gh-pages =', commit.sha)
