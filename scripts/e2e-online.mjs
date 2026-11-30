// 线上冒烟：直接跑 GitHub Pages 地址
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = process.env.E2E_BASE || 'https://tlsecrets.github.io/shiroha-quiz-web/'
const EDGE = process.env.E2E_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out')
mkdirSync(OUT, { recursive: true })

const results = []
const errors = []
const check = (n, ok, d = '') => { results.push({n, ok}); console.log((ok?'PASS  ':'FAIL  ')+n+(d?' — '+d:'')) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--no-proxy-server'] })
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'zh-CN' })
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))

try {
  const resp = await page.goto(BASE, { waitUntil: 'load', timeout: 60000 })
  check('线上首页 HTTP 200', resp && resp.status() === 200, String(resp && resp.status()))
  await page.waitForSelector('.hero', { timeout: 20000 })
  check('线上首页 hero 渲染', (await page.locator('.hero h2').innerText()).includes('题库'))
  check('线上内置题库 2 套', (await page.locator('.bank-picker select option').count()) === 2)

  await page.goto(BASE + '#/practice', { waitUntil: 'load' })
  await page.waitForSelector('.form-grid', { timeout: 20000 })
  await page.locator('label.check', { hasText: '打乱选项顺序' }).locator('input').uncheck()
  await page.locator('label.check', { hasText: '答对后自动下一题' }).locator('input').uncheck()
  await page.getByRole('button', { name: '开始练习' }).click()
  await page.waitForSelector('.question-card', { timeout: 20000 })
  await page.locator('.option', { hasText: '北京' }).click()
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.waitForSelector('.result-badge')
  check('线上答对判分', (await page.locator('.result-badge').innerText()).trim() === '回答正确')

  await page.goto(BASE + '#/stats', { waitUntil: 'load' })
  await page.waitForSelector('.chart', { timeout: 20000 })
  check('线上统计图渲染', (await page.locator('.chart-col').count()) === 14)

  await page.goto(BASE + '#/banks', { waitUntil: 'load' })
  await page.waitForSelector('.bank-card', { timeout: 20000 })
  check('线上题库页 2 套', (await page.locator('.bank-card').count()) === 2)
  await page.screenshot({ path: join(OUT, 'online-banks.png') })
  check('线上无控制台报错', errors.length === 0, errors.slice(0,3).join(' | '))
} catch (e) {
  check('线上脚本执行未中断', false, e.message)
  await page.screenshot({ path: join(OUT, 'online-failure.png') }).catch(() => {})
} finally {
  await browser.close()
}
const failed = results.filter((r) => !r.ok)
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' 项通过')
if (errors.length) console.log('控制台错误：\n' + errors.join('\n'))
process.exit(failed.length ? 1 : 0)
