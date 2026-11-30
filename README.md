# Shiroha Quiz Web · 轻量刷题（从零实现版）

**在线使用**：<https://tlsecrets.github.io/shiroha-quiz-web/>　·　**仓库**：<https://github.com/TLSecrets/shiroha-quiz-web>

一个纯前端、零后端的刷题 Web 应用，参考 [reiqr/shiroha-quiz](https://github.com/reiqr/shiroha-quiz) 的 Web 版行为独立重写：
题库导入与管理、顺序/随机练习、限时模拟考试、错题本、收藏、学习记录、统计与备份。

> 与参考项目的关系：只参考了它 README 里的功能清单、页面分区、localStorage 数据结构与标准题库格式文档，
> **没有复制它的任何代码、样式、插画或字体**（参考仓库为 GPL-3.0）。界面与实现均为本项目独立编写。

## 技术栈

| 层 | 选择 | 说明 |
| --- | --- | --- |
| 框架 | Vue 3.5（`<script setup>` + Composition API） | 单文件组件，无 UI 组件库，样式手写 |
| 语言 | TypeScript 5.7（strict） | `vue-tsc` 参与构建，类型即文档 |
| 构建 | Vite 6 | `base: './'`，构建产物可直接丢到任何静态托管 |
| 路由 | vue-router 4（hash 模式） | 免服务端 rewrite，GitHub Pages 可直接跑 |
| 公式 | KaTeX 0.16 | 题干/选项/解析里的 `$...$`、`$$...$$`、`\(...\)` 渲染 |
| 存储 | localStorage 单键 `shiroha_quiz_web_v1` | 全量状态（题库/错题/收藏/记录/设置）一次写盘，250ms 去抖 |
| 测试 | playwright-core + 本机 Edge | `scripts/e2e.mjs`，43 项断言覆盖全部核心流程 |

## 功能

**题库**
- 导入：粘贴文本 / 选择文件（`.txt` `.md` `.json` `.csv`），解析后先预览（前 50 题 + 问题清单）再入库
- 管理：新建空题库、重命名、改简介、设为当前、导出单库 JSON、删除；题目检索（题干/选项/分类）、按题型筛选、查看、逐题删除
- 内置两套演示题库：`示例题库 · 全题型`（8 题，覆盖单选/多选/判断/单空/多空/简答/六选项）与 `大学生心理健康（2026 秋）`（250 题真题库）
- **题库库**（`#/library`）：6 套内置课程题库包共 1049 题，卡片式一键导入 / 全部导入，导入后即出现在题库管理里

**题库库内置题库包（`public/packs/`，按需 fetch，不进首屏包）**

| 包 | 名称 | 题量 | 题型分布 | 体积 |
| --- | --- | --- | --- | --- |
| `xigai.json` | 习概 | 337 | 单选 197 / 多选 56 / 判断 84 | 113 KB |
| `japanese.json` | 大学日语Ⅲ | 303 | 单选 238 / 填空 65 | 93 KB |
| `rtos.json` | 实时操作系统 | 72 | 填空 46 / 单选 26 | 39 KB |
| `embed.json` | 嵌入式应用开发 | 167 | 单选 99 / 判断 42 / 填空 15 / 多选 11 | 52 KB |
| `comm.json` | 通信系统原理 | 70 | 判断 34 / 单选 32 / 简答 4 | 23 KB |
| `qingxing.json` | 青星赛心理健康 | 100 | 单选 100 | 35 KB |
| — | **合计** | **1049** | 单选 772 / 判断 269 / 多选 134 / 填空 128 / 简答 6 | 355 KB |

- 题库包是静态资源，默认不导入——本地存储只有约 5MB，1049 题一次性写入会挤掉其他数据，因此做成"点一下才导入"。
- 有 6 道题带原题配图（嵌入式 3 题、通信原理 3 题），图片已随包放在 `public/packs/images/`，题干下方直接渲染（题库包 JSON 里的 `image` 字段是相对 `packs/` 的路径）。

**练习**
- 题型筛选（单选/多选/判断/填空/简答，可多选）、来源（全部/仅错题本/仅收藏）
- 顺序 / 随机，随机时可「优先未做过的题」；题量可选 10/20/50/100/全部
- 起点：从头开始 / 继续上次进度（按题库+题型组合记住游标）
- 选项打乱、选择即判题、答对后自动下一题（答错停留）
- 判分即时反馈：正确答案 + 解析；简答题提交后对照参考答案自评
- 答题条快速跳题、单题收藏、退出练习、练习小结（已答/答对/答错/得分）

**考试**
- 名称、题库、题量、限时、及格线、抽题方式（随机/顺序）、题型范围、按题型配置每题分值
- 答题卡、倒计时（最后 1 分钟变红）、交卷二次确认、超时自动交卷
- 结果页：总分/及格判定、按题型统计（题量/答对/得分/正确率）、逐题复盘（你的作答 vs 正确答案）

**复盘**
- 错题本：按题库聚合，显示错误次数/连对次数/掌握状态，单题重练、手动标记已掌握、移除
- 收藏夹：跨题库收藏，单题重练、取消收藏
- 学习记录：练习/考试两类，展开看逐题明细（作答、正确答案、得分），可回看单题、清空
- 统计：累计作答/总正确率/连续学习天数/待复习错题，近 14 天作答或答对趋势柱图，按题型与按题库的正确率条

**设置与备份**
- 浅色/深色主题（刷新保持）、默认练习偏好（自动下一题/即时判题/打乱选项/默认题量）
- 导出完整备份 JSON、导入备份（覆盖或合并）、清空全部数据

## 目录结构

```
shiroha-quiz-web/
├── public/packs/              # 题库库：6 套题库包 + index.json + images/（原题配图）
├── index.html                 # 挂载点 + 内联 favicon
├── package.json
├── tsconfig.json              # strict + noUnusedLocals
├── vite.config.ts             # base './'，dev 5174 / preview 4174
├── scripts/
│   ├── e2e.mjs                # Playwright 冒烟（43 项）
│   └── out/                   # 运行截图（gitignore）
└── src/
    ├── main.ts                # 首次访问注入演示题库、应用主题、落盘
    ├── App.vue                # 侧边导航 + 顶栏（题库切换/开始刷题）+ 移动端抽屉
    ├── router.ts              # 11 条 hash 路由
    ├── styles.css             # 设计令牌（浅/深）+ 全部组件样式，591 行
    ├── types.ts               # Question/Bank/WrongEntry/StudyRecord/AppState 等
    ├── data/demo.ts           # 演示题库（全题型 8 题 + 心理健康 250 题）
    ├── utils/
    │   ├── grade.ts           # 判分纯函数：单选/多选/判断/填空/简答
    │   ├── parse.ts           # 文本/JSON/CSV 三种导入解析器（476 行）
    │   ├── text.ts            # KaTeX 富文本、答案归一化、时间格式化
    │   └── id.ts              # djb2 稳定 id（跨导入去重）
    ├── store/
    │   ├── index.ts           # 全局状态、持久化、错题本、记录、统计、备份
    │   ├── practice.ts        # 练习会话状态机
    │   └── exam.ts            # 考试会话状态机 + 交卷评分
    ├── components/
    │   ├── QuestionCard.vue   # 题卡：题干/选项/填空/简答/结果面板
    │   ├── AnswerSheet.vue    # 考试答题卡
    │   └── EmptyState.vue     # 空状态
    └── views/                 # Home/Banks/Import/Library/Practice/Exam/Wrongbook/
                               # Favorites/Records/Stats/Settings 共 11 个页面
```

## 部署（GitHub Pages）

生产站点跑在 `gh-pages` 分支，主分支只放源码：

```bash
GH_TOKEN=ghp_xxx npm run deploy:build   # 构建 + 用 git 推送 dist 到 gh-pages
GH_TOKEN=ghp_xxx npm run deploy:api     # 同样发 gh-pages，但走 REST API（github.com:443 被重置时用）
GH_REPO=TLSecrets/shiroha-quiz-web      # 可选：换仓库
```

- 构建用 `base: './'` + hash 路由，因此可以直接跑在 `<user>.github.io/<repo>/` 子路径下，无需 rewrite；
- 首次推送 `gh-pages` 后 GitHub 会自动开启 Pages（源：gh-pages / 根目录），此后每次 `deploy` 约 20~40 秒生效；
- `scripts/deploy-pages.mjs` 会把 dist 复制到临时目录、加 `.nojekyll`，再单独提交推送，避免污染主分支历史。

## 本地运行

```bash
npm install
npm run dev        # http://localhost:5174
npm run build      # vue-tsc 类型检查 + vite 构建 → dist/
npm run preview    # http://localhost:4174 预览 dist
npm run e2e        # 需先 npm run preview（默认连 http://localhost:4174/）
```

- 预览服务只监听 `localhost`（IPv6 的 `::1`），用 `127.0.0.1` 会连不上。
- 构建产物是相对路径，放到任意静态目录/静态托管即可，不需要后端。
- 路由是 hash 模式（`#/practice`），所以 GitHub Pages、OSS、Nginx 都不需要 rewrite 规则。

## 题库导入格式

### 1）文本（最接近老师发的习题排版）

```
一、单选题
1. 下列哪个是前端技术？
A. HTML
B. SQL
答案：A
解析：SQL 是数据库查询语言。

二、多选题
2. 人的健康包括（ ）
A. 身体健康
B. 心理健康
C. 社会适应良好
D. 道德健康
答案：ABCD

三、判断题
3. HTTP 是无状态协议。
答案：正确
```

- 分区标题里的「单选题/多选题/判断题/填空题/简答题」决定该分区题型；题目行内也可写「1. 单选题：题干」
- 选项行支持 `A.` `A、` `A)` `A．`；答案行支持 `答案：` `正确答案：` `参考答案：`
- 判断题答案写 `正确/错误`、`对/错`、`√/×`、`T/F` 都能识别
- 多空填空的答案用 `；` 或 `|` 分隔；`解析：` 行进入解析；`第X章` 行作为分类

### 2）JSON

```json
{
  "name": "示例题库",
  "questions": [
    { "type": "single", "question": "首都是？", "options": [{ "key": "A", "text": "北京" }], "answer": ["A"], "analysis": "常识" },
    { "type": "multiple", "question": "前端技术包括？", "options": { "A": "HTML", "B": "SQL" }, "answerKeys": ["A"] },
    { "type": "judge", "question": "HTTP 无状态。", "answer": ["正确"] }
  ]
}
```

也接受顶层数组、`{ data: [...] }`、`{ bank: { questions } }`、`{ banks: [{ questions }] }`；
选项支持 `[{key,text}]`、`[{k,t}]`、`{A: "..."}`、`["..."]`；
答案字段支持 `answer` / `answerKeys` / `answers` / `correct`。

### 3）CSV

表头需含 `题型,题干,A,B,C,D,答案,解析`（列名可写中文或 type/question/optionA/answer/analysis），
题型列写 `single/multiple/judge/blank/short` 或中文题型；选项列 A–H 自适应，多余的会忽略。

## 数据模型

```ts
interface Question {
  id: string            // 'q' + djb2(题型|题干|选项文本)，跨导入稳定，供错题/收藏引用
  type: 'single' | 'multiple' | 'judge' | 'blank' | 'short'
  stem: string          // 支持 $LaTeX$
  options: { key: string; text: string }[]   // A–H 动态，判断题固定 A=正确/B=错误
  answer: string[]      // 选择题存 key；填空按空位；简答存参考答案
  analysis?: string
  score: number
  category?: string
  blanks?: number
}
```

错题条目记录 `wrongCount / rightCount / streak / status(learning|mastered) / reviewLevel / nextReviewAt`，
连续答对 2 次自动标记「已掌握」，复习间隔表 `[1,1,3,7,14,30,60]` 天。

## 判分规则

| 题型 | 判对条件 | 部分分 |
| --- | --- | --- |
| 单选 / 判断 | 选中项完全等于答案 | 无 |
| 多选 | 选中集合与答案**完全一致** | 少选/多选均为 0 分，提示「少选，不得分」 |
| 填空 | 逐空比对，忽略大小写与首尾空白，支持 `；` 分隔多答案 | 部分空对 = `partial`，按比例给分 |
| 简答 | 不自动判分，交卷/练习内自评 | 自评「我答对了」记满分 |

## 测试

```bash
npm run preview        # 一个终端
npm run e2e            # 另一个终端，需本机 Edge
```

覆盖：首页渲染/导航/内置题库、练习 8 种题型作答与判分（含多选少选、简答自评）、练习小结、题库库导入、
考试 4 题交卷与按题型统计、错题本重练、收藏、统计图表、记录展开、文本导入、深色主题持久化、
答对自动下一题、无控制台报错。截图输出到 `scripts/out/`。

## 与参考项目的差异

| 项 | 参考项目 | 本项目 |
| --- | --- | --- |
| 形态 | 单文件 `app.js`（约 650KB）+ 手写 HTML/CSS，无构建 | Vue 3 + TS 组件化，Vite 构建 |
| 存储 | localStorage `shiroha_quiz_state_v28_4_c1` | localStorage `shiroha_quiz_web_v1`，带 schema 版本与备份导入导出 |
| 题库导入 | docx/xlsx/csv/txt/json/粘贴文本 + PDF 文字层 + OCR | 文本 / JSON / CSV（docx、xlsx、PDF、OCR 未实现） |
| 题型 | 单选/多选/多选兼容/判断/填空/简答/完形填空 | 单选/多选/判断/填空/简答（完形填空未实现） |
| AI | 导入核对、补解析、单题追问（多模型） | 未实现 |
| 云备份 | WebDAV（列表/SHA-256/合并或覆盖） | 本地 JSON 备份导出/导入（WebDAV 未实现） |
| 难度/斩题/背题/智能复习 | 仅 Android 端 | 未实现（Web 端本就没有） |
| 其他 | PDF 导出、公式 MathJax CDN | 公式用本地 KaTeX；无 PDF 导出 |

## 已知限制

- 所有数据只在本机浏览器，换设备/清缓存会丢，需先导出备份。
- 题库库全部导入约 1.9MB（localStorage 按 UTF-16 计），加上做题记录后接近 5MB 上限；导入页会显示已用空间，超过 4.2MB 时批量导入自动停止。
- 单题库题量很大时（>5000 题）首次解析与 localStorage 写入会变慢，尚未做分库懒加载。
- 简答题按自评计分，统计中的「正确率」包含自评结果。

## 许可

本项目代码为独立实现，可自由使用。参考项目 reiqr/shiroha-quiz 为 GPL-3.0：本项目未复制其代码与素材，
如需合并其代码请注意许可证传染性。
