// 端到端冒烟：真实浏览器（本机 Edge）+ 本地 preview 服务
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = process.env.E2E_BASE || 'http://localhost:4174/'
const EDGE = process.env.E2E_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out')
mkdirSync(OUT, { recursive: true })

const results = []
const errors = []

function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? ' — ' + detail : ''))
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--no-proxy-server'] })
const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'zh-CN' })
const page = await context.newPage()
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push('console: ' + msg.text())
})
page.on('pageerror', (err) => errors.push('pageerror: ' + err.message))

async function go(hash, waitFor) {
  await page.goto(BASE + hash, { waitUntil: 'load' })
  if (waitFor) await page.waitForSelector(waitFor, { timeout: 10000 })
  await sleep(200)
}

async function text(selector) {
  return (await page.locator(selector).first().innerText()).trim()
}

try {
  /* ---------- 1. 首页 ---------- */
  await go('', '.hero')
  const heroTitle = await text('.hero h2')
  check('首页 hero 渲染', heroTitle.includes('题库'), heroTitle.replace(/\s+/g, ' '))
  const navCount = await page.locator('.nav-item').count()
  check('侧边导航 11 项', navCount === 11, String(navCount))
  const bankOptions = await page.locator('.bank-picker select option').count()
  check('内置题库已注入', bankOptions >= 2, String(bankOptions))
  await page.screenshot({ path: join(OUT, '01-home.png'), fullPage: false })

  /* ---------- 2. 练习：全题型顺序作答 ---------- */
  await go('#/practice', '.form-grid')
  await page.locator('.form-grid select').first().selectOption('demo-all-types')
  await page.locator('label.check', { hasText: '打乱选项顺序' }).locator('input').uncheck()
  await page.locator('label.check', { hasText: '答对后自动下一题' }).locator('input').uncheck()
  await page.getByRole('button', { name: '开始练习' }).click()
  await page.waitForSelector('.question-card')

  // 收藏第一题
  await page.locator('.q-head-right .icon-btn').click()
  check('收藏按钮可点击', (await page.locator('.q-head-right .icon-btn').innerText()).includes('★'))

  // Q1 单选
  check('第 1 题是单选', (await text('.q-stem')).includes('首都'))
  await page.locator('.option', { hasText: '北京' }).click()
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.waitForSelector('.result-badge')
  check('单选题判对', (await text('.result-badge')) === '回答正确')
  check('结果面板显示正确答案', (await text('.result-panel')).includes('正确答案'))
  await page.getByRole('button', { name: '下一题' }).click()
  await sleep(300)

  // Q2 多选（选 A/B/C）
  await page.locator('.option', { hasText: 'HTML' }).click()
  await page.locator('.option', { hasText: 'CSS' }).click()
  await page.locator('.option', { hasText: 'JavaScript' }).click()
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.waitForSelector('.result-badge')
  check('多选题判对', (await text('.result-badge')) === '回答正确')
  await page.screenshot({ path: join(OUT, '02-practice-multiple.png') })
  await page.getByRole('button', { name: '下一题' }).click()
  await sleep(300)

  // Q3 判断
  check('第 3 题是判断', (await text('.q-stem')).includes('HTTP'))
  await page.locator('.option', { hasText: '正确' }).click()
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.waitForSelector('.result-badge')
  check('判断题判对', (await text('.result-badge')) === '回答正确')
  await page.getByRole('button', { name: '下一题' }).click()
  await sleep(300)

  // Q4 单空填空
  await page.locator('.blank-input').first().fill('H2O')
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.waitForSelector('.result-badge')
  check('填空题判对', (await text('.result-badge')) === '回答正确')
  await page.getByRole('button', { name: '下一题' }).click()
  await sleep(300)

  // Q5 多空填空
  const blanks = page.locator('.blank-input')
  await blanks.nth(0).fill('绿')
  await blanks.nth(1).fill('蓝')
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.waitForSelector('.result-badge')
  check('多空填空判对', (await text('.result-badge')) === '回答正确')
  await page.getByRole('button', { name: '下一题' }).click()
  await sleep(300)

  // Q6 简答（自评）
  await page.locator('.short-input').fill('错题本能定位薄弱点，集中练习。')
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.waitForSelector('.result-badge.ungraded')
  check('简答题进入待自评', (await text('.result-badge')) === '简答题待自评')
  await page.getByRole('button', { name: '我答对了' }).click()
  await sleep(300)
  check('简答自评后记分', (await text('.result-badge')) === '回答正确')
  await page.getByRole('button', { name: '下一题' }).click()
  await sleep(300)

  // Q7 六选项单选（答错，制造错题）
  await page.locator('.option', { hasText: 'GET' }).click()
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.waitForSelector('.result-badge')
  check('单选题判错', (await text('.result-badge')) === '回答错误')
  await page.getByRole('button', { name: '下一题' }).click()
  await sleep(300)

  // Q8 多选少选（partial，不得分）
  await page.locator('.option', { hasText: 'GET' }).click()
  await page.locator('.option', { hasText: 'POST' }).click()
  await page.getByRole('button', { name: '提交答案' }).click()
  await page.waitForSelector('.result-badge')
  const partialText = await text('.result-badge')
  check('多选少选判为不得分', partialText.includes('少选'), partialText)
  await page.getByRole('button', { name: '完成练习' }).click()
  await page.waitForSelector('.tiles')
  const summaryText = await text('.panel')
  check('练习小结统计 8 题', summaryText.includes('8'), summaryText.replace(/\s+/g, ' ').slice(0, 60))
  await page.screenshot({ path: join(OUT, '03-practice-summary.png') })

  /* ---------- 3. 模拟考试 ---------- */
  await go('#/exam', '.form-grid')
  await page.locator('.form-grid select').first().selectOption('demo-all-types')
  const countInput = page.locator('.form-grid input[type=number]').first()
  await countInput.fill('4')
  await page.getByRole('button', { name: '开始考试' }).click()
  await page.waitForSelector('.question-card')
  check('考试进入答题页', (await page.locator('.sheet-cell').count()) === 4)
  for (let i = 0; i < 4; i++) {
    const opt = page.locator('.option').first()
    if (await opt.count()) await opt.click()
    const blank = page.locator('.blank-input').first()
    if (await blank.count()) await blank.fill('x')
    const short = page.locator('.short-input').first()
    if (await short.count()) await short.fill('x')
    if (i < 3) await page.getByRole('button', { name: '下一题' }).click()
    await sleep(150)
  }
  await page.getByRole('button', { name: '交卷' }).last().click()
  await page.waitForSelector('.modal')
  await page.getByRole('button', { name: '确认交卷' }).click()
  await page.waitForSelector('.result-hero')
  const resultText = await text('.result-hero')
  check('交卷后显示成绩与及格判定', /分/.test(resultText), resultText.replace(/\s+/g, ' ').slice(0, 60))
  check('按题型统计表存在', (await page.locator('.table tbody tr').count()) >= 1)
  check('逐题复盘条目数 = 4', (await page.locator('.review-list li').count()) === 4)
  await page.screenshot({ path: join(OUT, '04-exam-result.png') })

  /* ---------- 4. 错题本 ---------- */
  await go('#/wrong', '.panel')
  const wrongCount = await page.locator('.wrong-item').count()
  check('错题本收录错题', wrongCount >= 1, String(wrongCount))
  if (wrongCount) {
    await page.locator('.wrong-item .btn', { hasText: '重练本题' }).first().click()
    await page.waitForSelector('.question-card')
    check('错题可单题重练', (await page.locator('.question-card').count()) === 1)
    await page.getByRole('button', { name: '退出练习' }).click()
    await page.waitForSelector('.form-grid')
  }

  /* ---------- 5. 收藏夹 ---------- */
  await go('#/favorites', '.panel')
  const favCount = await page.locator('.fav-item').count()
  check('收藏夹有 1 条记录', favCount === 1, String(favCount))

  /* ---------- 6. 统计 ---------- */
  await go('#/stats', '.chart')
  check('14 天趋势图渲染', (await page.locator('.chart-col').count()) === 14)
  const statsText = await text('.tiles')
  check('统计卡片显示作答数', /累计作答/.test(statsText))
  await page.screenshot({ path: join(OUT, '05-stats.png') })

  /* ---------- 7. 记录 ---------- */
  await go('#/records', '.record-item')
  const recCount = await page.locator('.record-item').count()
  check('学习记录已写入', recCount >= 2, String(recCount))
  await page.locator('.record-head').first().click()
  check('记录可展开逐题明细', (await page.locator('.detail-list li').count()) >= 1)
  await page.screenshot({ path: join(OUT, '06-records.png') })

  /* ---------- 8. 导入 ---------- */
  await go('#/import', '.import-grid')
  await page.getByRole('button', { name: '用这个示例试一试' }).click()
  await page.waitForSelector('.table')
  const previewRows = await page.locator('.table tbody tr').count()
  check('文本题库解析出题目', previewRows >= 2, String(previewRows))
  await page.getByRole('button', { name: /确认导入/ }).click()
  await page.waitForSelector('.bank-card', { timeout: 5000 })
  const bankCards = await page.locator('.bank-card').count()
  check('导入后题库数 +1', bankCards === 3, String(bankCards))
  await page.screenshot({ path: join(OUT, '07-banks-after-import.png') })

  /* ---------- 8b. 题库库（内置题库包） ---------- */
  await go('#/library', '.pack-grid')
  const packCards = await page.locator('.pack-card').count()
  check('题库库列出 6 套题库包', packCards === 6, String(packCards))
  const packText = await text('.pack-grid')
  check('题库包显示题型分布', packText.includes('单选题') && packText.includes('题'), packText.replace(/\s+/g, ' ').slice(0, 50))
  await page.screenshot({ path: join(OUT, '08-library.png') })
  const firstPack = page.locator('.pack-card').first()
  const firstPackName = await firstPack.locator('h3').innerText()
  await firstPack.getByRole('button', { name: /导入题库|重新导入/ }).click()
  await page.waitForSelector('.alert.ok', { timeout: 15000 })
  const okMsg = await text('.alert.ok')
  check('导入题库包成功', okMsg.includes('已导入'), okMsg.replace(/\s+/g, ' ').slice(0, 40))
  check('卡片标记已导入', (await firstPack.locator('.tag-ok').count()) === 1, firstPackName)
  await go('#/banks', '.bank-card')
  const bankCardsAfterPack = await page.locator('.bank-card').count()
  check('题库管理新增该题库', bankCardsAfterPack === 4, String(bankCardsAfterPack))
  const banksText = await text('.bank-list')
  check('新题库可在题库页看到', banksText.includes(firstPackName.trim()), firstPackName.trim())

  const imgProbe = await page.evaluate(async () => {
    const list = ['images/embed-111.png', 'images/embed-132.png', 'images/embed-140.png', 'images/comm-37.png', 'images/comm-38.png', 'images/comm-39.png']
    const out = []
    for (const p of list) {
      const r = await fetch(new URL('packs/' + p, document.baseURI))
      const b = await r.blob()
      out.push({ p, status: r.status, size: b.size })
    }
    return out
  })
  check('题库包 6 张原题配图可加载', imgProbe.every((x) => x.status === 200 && x.size > 1000), imgProbe.map((x) => x.size).join('/'))

  /* ---------- 9. 设置与持久化 ---------- */
  await go('#/settings', '.theme-cards')
  await page.locator('.theme-card', { hasText: '深色' }).click()
  await sleep(200)
  const theme = await page.evaluate(() => document.documentElement.dataset.theme)
  check('切换深色主题', theme === 'dark', String(theme))
  await page.reload({ waitUntil: 'load' })
  await page.waitForSelector('.theme-cards')
  const themeAfter = await page.evaluate(() => document.documentElement.dataset.theme)
  check('主题设置刷新后保持', themeAfter === 'dark', String(themeAfter))
  const persistedBanks = await page.evaluate(() => {
    const raw = localStorage.getItem('shiroha_quiz_web_v1')
    return raw ? JSON.parse(raw).banks.length : 0
  })
  check('localStorage 持久化 4 套题库', persistedBanks === 4, String(persistedBanks))
  await page.screenshot({ path: join(OUT, '09-settings-dark.png') })

  /* ---------- 10. 答对自动下一题 ---------- */
  await go('#/practice', '.form-grid')
  await page.locator('.form-grid select').first().selectOption('demo-all-types')
  await page.locator('label.check', { hasText: '打乱选项顺序' }).locator('input').uncheck()
  const autoNextBox = page.locator('label.check', { hasText: '答对后自动下一题' }).locator('input')
  if (!(await autoNextBox.isChecked())) await autoNextBox.check()
  await page.getByRole('button', { name: '开始练习' }).click()
  await page.waitForSelector('.question-card')
  const firstStem = await text('.q-stem')
  await page.locator('.option', { hasText: '北京' }).click()
  await page.getByRole('button', { name: '提交答案' }).click()
  await sleep(1600)
  const progressText = await text('.progress')
  const secondStem = await text('.q-stem')
  check('答对后自动跳到下一题', progressText.includes('2 /') && secondStem !== firstStem, progressText.replace(/\s+/g, ' '))
  await page.screenshot({ path: join(OUT, '09-autonext.png') })

  /* ---------- 10b. 原题配图在题目里渲染 ---------- */
  await go('#/library', '.pack-grid')
  const commPack = page.locator('.pack-card', { hasText: '通信系统原理' }).first()
  await commPack.getByRole('button', { name: /导入题库|重新导入/ }).click()
  await page.waitForSelector('.alert.ok', { timeout: 15000 })
  await go('#/banks', '.bank-card')
  await page.locator('input[placeholder*="搜索"]').first().fill('分别画出DSB')
  await sleep(400)
  await page.locator('tbody tr').first().getByRole('button', { name: '查看' }).click()
  await page.waitForSelector('.modal img', { timeout: 8000 })
  const figOK = await page.$eval('.modal img', (img) => img.naturalWidth > 0 && img.src.includes('/packs/images/'))
  check('题目详情渲染原题配图', figOK, 'comm-37.png')
  await page.locator('.modal .icon-btn').first().click()
  await page.screenshot({ path: join(OUT, '10b-figure.png') })

  /* ---------- 11. 无控制台报错 ---------- */
  check('无控制台/页面错误', errors.length === 0, errors.slice(0, 3).join(' | '))
} catch (err) {
  check('脚本执行未中断', false, err.message)
  await page.screenshot({ path: join(OUT, '99-failure.png') }).catch(() => {})
} finally {
  await browser.close()
}

const failed = results.filter((r) => !r.ok)
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' 项通过')
if (errors.length) console.log('控制台错误：\n' + errors.join('\n'))
process.exit(failed.length ? 1 : 0)
