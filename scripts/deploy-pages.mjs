#!/usr/bin/env node
/**
 * 把 dist/ 发布到 GitHub Pages（gh-pages 分支）。
 *
 * 用法：
 *   npm run deploy:build              # 先 build 再发布
 *   GH_TOKEN=ghp_xxx npm run deploy   # 只发布现有 dist
 *
 * 说明：
 * - 只推送构建产物，主分支历史保持干净；
 * - vite base 为 './'、路由为 hash，因此可直接跑在 <user>.github.io/<repo>/ 子路径下；
 * - 临时目录优先用 os.tmpdir()，取不到时退回系统 TEMP。
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const REPO = process.env.GH_REPO || 'TLSecrets/shiroha-quiz-web'
const BRANCH = process.env.GH_PAGES_BRANCH || 'gh-pages'
const TOKEN = process.env.GH_TOKEN || ''
const GIT = process.env.GIT_BIN || 'git'

const distDir = path.resolve('dist')
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('未找到 dist/index.html，请先执行 npm run build')
  process.exit(1)
}

const tmpRoot = (() => {
  try {
    const t = os.tmpdir()
    if (t) return t
  } catch {
    /* ignore */
  }
  return process.env.TEMP || process.env.TMP || '.'
})()
const work = fs.mkdtempSync(path.join(tmpRoot, 'shiroha-quiz-pages-'))
fs.cpSync(distDir, work, { recursive: true })
fs.writeFileSync(path.join(work, '.nojekyll'), '')

const remote = TOKEN
  ? `https://x-access-token:${TOKEN}@github.com/${REPO}.git`
  : `https://github.com/${REPO}.git`

const identity = ['-c', 'user.name=shiroha-quiz-web', '-c', 'user.email=shiroha-quiz-web@users.noreply.github.com']
const git = (args) =>
  execFileSync(GIT, [...identity, ...args], {
    cwd: work,
    stdio: 'inherit',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'shiroha-quiz-web',
      GIT_AUTHOR_EMAIL: 'shiroha-quiz-web@users.noreply.github.com',
      GIT_COMMITTER_NAME: 'shiroha-quiz-web',
      GIT_COMMITTER_EMAIL: 'shiroha-quiz-web@users.noreply.github.com'
    }
  })

git(['init', '-q', '-b', BRANCH])
git(['add', '-A'])
git(['commit', '-q', '-m', `deploy: ${new Date().toISOString()}`])
git(['push', '-q', '-f', remote, `${BRANCH}:${BRANCH}`])

fs.rmSync(work, { recursive: true, force: true })
console.log(`已发布到 https://${REPO.split('/')[0].toLowerCase()}.github.io/${REPO.split('/')[1]}/`)
