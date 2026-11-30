<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { createBank, setActiveBank } from '../store'
import { parseBankFile, toQuestions, type ParseResult } from '../utils/parse'
import { TYPE_LABEL } from '../types'
import { short } from '../utils/text'

const router = useRouter()
const name = ref('')
const text = ref('')
const fileName = ref('')
const parsed = ref<ParseResult | null>(null)
const error = ref('')
const imported = ref('')
const dragging = ref(false)

const tab = ref<'text' | 'json' | 'csv'>('text')

const samples = {
  text: ['一、单选题', '1. 中华人民共和国的首都是？', 'A. 北京', 'B. 上海', 'C. 广州', 'D. 深圳', '答案：A', '解析：北京是首都。', '', '二、判断题', '2. HTTP 是一种无状态协议。', '答案：正确'].join('\n'),
  json: JSON.stringify(
    {
      name: '示例题库',
      questions: [
        { type: 'single', stem: '下列哪个是前端框架？', options: [{ key: 'A', text: 'Vue' }, { key: 'B', text: 'MySQL' }], answer: ['A'], score: 2, analysis: 'Vue 是渐进式前端框架。' },
        { type: 'multiple', stem: '下列属于 HTTP 方法的有？', options: [{ key: 'A', text: 'GET' }, { key: 'B', text: 'POST' }, { key: 'C', text: 'COOKIE' }], answer: ['A', 'B'], score: 3 },
        { type: 'judge', stem: 'CSS 用于描述网页的表现。', answer: ['正确'], score: 2 }
      ]
    },
    null,
    2
  ),
  csv: ['题型,题干,A,B,C,D,答案,解析,分值', '单选题,水的化学式是？,H2O,CO2,O2,NaCl,A,常识题,2', '多选题,下列属于编程语言的有？,Python,HTML,Java,SQL,ACD,HTML 是标记语言,3'].join('\n')
}

const typeCounts = computed(() => {
  const map = new Map<string, number>()
  for (const q of parsed.value?.questions ?? []) map.set(q.type, (map.get(q.type) ?? 0) + 1)
  return [...map.entries()]
})

function useSample() {
  text.value = samples[tab.value]
  if (!name.value) name.value = tab.value === 'text' ? '示例题库 · 文本导入' : tab.value === 'json' ? '示例题库 · JSON 导入' : '示例题库 · CSV 导入'
  parse()
}

async function readFile(file: File) {
  fileName.value = file.name
  if (!name.value) name.value = file.name.replace(/\.[^.]+$/, '')
  text.value = await file.text()
  parse()
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) await readFile(file)
  input.value = ''
}

async function onDrop(event: DragEvent) {
  dragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) await readFile(file)
}

function parse() {
  error.value = ''
  imported.value = ''
  parsed.value = null
  if (!text.value.trim()) {
    error.value = '请先粘贴内容或选择文件'
    return
  }
  try {
    parsed.value = parseBankFile(text.value, fileName.value, name.value.trim() || '导入题库')
    if (parsed.value.name && !name.value.trim()) name.value = parsed.value.name
  } catch (e) {
    error.value = '解析失败：' + (e as Error).message
  }
}

function confirmImport() {
  if (!parsed.value) return
  const questions = toQuestions(parsed.value.questions)
  if (!questions.length) {
    error.value = '没有解析到任何题目'
    return
  }
  const bank = createBank(name.value.trim() || parsed.value.name || '导入题库', questions, parsed.value.description ?? '')
  setActiveBank(bank.id)
  imported.value = '已导入「' + bank.name + '」，共 ' + questions.length + ' 题'
  parsed.value = null
  text.value = ''
  name.value = ''
  fileName.value = ''
  window.setTimeout(() => router.push('/banks'), 900)
}
</script>

<template>
  <div class="view">
    <section class="panel">
      <header class="panel-head">
        <div>
          <h3>导入题库</h3>
          <p class="muted small">支持粘贴文本、上传 .txt / .md / .json / .csv 文件，自动识别题型、选项、答案与解析。</p>
        </div>
        <button class="btn small ghost" @click="router.push('/banks')">查看题库</button>
      </header>

      <div class="import-grid">
        <div class="import-main">
          <label class="field">
            <span>题库名称</span>
            <input v-model="name" class="input" placeholder="例如：计算机网络期末复习" />
          </label>

          <label class="field">
            <span>题库内容</span>
            <textarea v-model="text" class="textarea code" rows="14" placeholder="在此粘贴题目文本，或把文件拖到下面的区域"></textarea>
          </label>

          <div
            class="dropzone"
            :class="{ dragging }"
            @dragover.prevent="dragging = true"
            @dragleave.prevent="dragging = false"
            @drop.prevent="onDrop"
          >
            <p>把 .txt / .md / .json / .csv 文件拖到这里</p>
            <label class="btn small">
              选择文件
              <input type="file" accept=".txt,.md,.json,.csv,text/plain,application/json" hidden @change="onFile" />
            </label>
            <span v-if="fileName" class="muted small">已读取：{{ fileName }}</span>
          </div>

          <div class="row-actions">
            <button class="btn primary" @click="parse">解析并预览</button>
            <button class="btn ghost" @click="text = ''; parsed = null; fileName = ''; error = ''">清空</button>
          </div>
          <p v-if="error" class="alert error">{{ error }}</p>
          <p v-if="imported" class="alert ok">{{ imported }}</p>
        </div>

        <aside class="import-help">
          <div class="tabs">
            <button :class="{ active: tab === 'text' }" @click="tab = 'text'">文本</button>
            <button :class="{ active: tab === 'json' }" @click="tab = 'json'">JSON</button>
            <button :class="{ active: tab === 'csv' }" @click="tab = 'csv'">CSV</button>
          </div>
          <pre class="sample">{{ samples[tab] }}</pre>
          <button class="btn small ghost" @click="useSample">用这个示例试一试</button>
          <ul class="help-list">
            <li>文本格式：用「一、单选题」这类分区标题指定题型，选项写 <code>A. 内容</code>，答案行写 <code>答案：A</code>。</li>
            <li>判断题答案写「正确 / 错误」或「对 / 错」。</li>
            <li>多选题答案连写（如 <code>ABCD</code>），或写成 <code>A,B,D</code>。</li>
            <li>多空填空题用「；」分隔每个空。</li>
            <li>JSON 支持数组、<code>{ questions: [...] }</code> 与参考项目的 <code>{ banks: [...] }</code> 结构。</li>
          </ul>
        </aside>
      </div>
    </section>

    <section v-if="parsed" class="panel">
      <header class="panel-head">
        <h3>解析预览 <span class="muted small">（{{ parsed.questions.length }} 题）</span></h3>
        <div class="chips">
          <span v-for="[type, count] in typeCounts" :key="type" class="chip">{{ TYPE_LABEL[type as keyof typeof TYPE_LABEL] }} {{ count }}</span>
        </div>
      </header>

      <ul v-if="parsed.issues.length" class="issue-list">
        <li v-for="(issue, i) in parsed.issues" :key="i" :class="issue.level">
          <b>{{ issue.level === 'error' ? '错误' : '提示' }}</b>
          <span v-if="issue.no">第 {{ issue.no }} 题</span>
          {{ issue.message }}
        </li>
      </ul>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th style="width: 48px">#</th>
              <th style="width: 84px">题型</th>
              <th>题干</th>
              <th style="width: 120px">答案</th>
              <th style="width: 70px">分值</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(q, i) in parsed.questions.slice(0, 50)" :key="i">
              <td class="muted">{{ i + 1 }}</td>
              <td><span class="tag" :class="'tag-' + q.type">{{ TYPE_LABEL[q.type] }}</span></td>
              <td class="cell-stem">{{ short(q.stem, 80) }}</td>
              <td>{{ q.answer.join('') }}</td>
              <td>{{ q.score }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="parsed.questions.length > 50" class="muted small">仅预览前 50 题，导入时会包含全部 {{ parsed.questions.length }} 题。</p>

      <div class="row-actions">
        <button class="btn primary" @click="confirmImport">确认导入 {{ parsed.questions.length }} 题</button>
        <button class="btn ghost" @click="parsed = null">返回修改</button>
      </div>
    </section>
  </div>
</template>
