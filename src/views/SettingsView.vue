<script setup lang="ts">
import { ref } from 'vue'
import { clearAll, exportBackup, importBackup, persistNow, state, stats } from '../store'

const message = ref('')
const messageKind = ref<'ok' | 'error'>('ok')
const mode = ref<'replace' | 'merge'>('replace')

function flash(text: string, kind: 'ok' | 'error' = 'ok') {
  message.value = text
  messageKind.value = kind
  window.setTimeout(() => {
    message.value = ''
  }, 3200)
}

function download() {
  const blob = new Blob([exportBackup()], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'shiroha-quiz-backup-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  URL.revokeObjectURL(url)
  flash('备份已导出（含题库、错题、收藏、记录与设置）')
}

async function onImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const text = await file.text()
  const result = importBackup(text, mode.value)
  flash(result.message, result.ok ? 'ok' : 'error')
  input.value = ''
}

function setTheme(theme: 'light' | 'dark') {
  state.settings.theme = theme
  document.documentElement.dataset.theme = theme
  persistNow()
}

function doClear() {
  if (!window.confirm('清空本机全部数据（题库、错题、收藏、记录、设置）？此操作不可撤销，建议先导出备份。')) return
  clearAll()
  flash('已清空本机数据')
}
</script>

<template>
  <div class="view">
    <section class="panel">
      <header class="panel-head"><h3>外观</h3></header>
      <div class="theme-cards">
        <button class="theme-card" :class="{ active: state.settings.theme === 'light' }" @click="setTheme('light')">
          <span class="theme-preview light"></span>
          <span>浅色</span>
        </button>
        <button class="theme-card" :class="{ active: state.settings.theme === 'dark' }" @click="setTheme('dark')">
          <span class="theme-preview dark"></span>
          <span>深色</span>
        </button>
      </div>
    </section>

    <section class="panel">
      <header class="panel-head">
        <div>
          <h3>练习偏好</h3>
          <p class="muted small">这里设置的是默认值，每次开始练习时仍可临时修改。</p>
        </div>
      </header>
      <div class="setting-list">
        <label class="setting-row">
          <div><b>答对后自动下一题</b><span class="muted small">答错会停留在当前题。</span></div>
          <input v-model="state.settings.autoNextOnCorrect" type="checkbox" class="switch-input" />
        </label>
        <label class="setting-row">
          <div><b>选择后立即判题</b><span class="muted small">单选与判断题点选即判分，不用再点提交。</span></div>
          <input v-model="state.settings.instantJudge" type="checkbox" class="switch-input" />
        </label>
        <label class="setting-row">
          <div><b>打乱选项顺序</b><span class="muted small">每次进入题目时重新排列 A/B/C/D，答案按选项内容对应。</span></div>
          <input v-model="state.settings.shuffleOptions" type="checkbox" class="switch-input" />
        </label>
        <label class="setting-row">
          <div><b>默认题量</b><span class="muted small">练习设置里的默认值，0 表示全部。</span></div>
          <select v-model.number="state.settings.practiceSize" class="input narrow">
            <option :value="0">全部</option>
            <option :value="10">10 题</option>
            <option :value="20">20 题</option>
            <option :value="50">50 题</option>
          </select>
        </label>
      </div>
    </section>

    <section class="panel">
      <header class="panel-head">
        <div>
          <h3>数据备份</h3>
          <p class="muted small">所有数据都存在这台设备的浏览器里，换设备或清理缓存前请先导出。</p>
        </div>
      </header>
      <div class="chips">
        <span class="chip">题库 {{ state.banks.length }} 套</span>
        <span class="chip">题目 {{ state.banks.reduce((s, b) => s + b.questions.length, 0) }}</span>
        <span class="chip">错题 {{ stats.wrongCount }}</span>
        <span class="chip">收藏 {{ state.favorites.length }}</span>
        <span class="chip">记录 {{ state.records.length }}</span>
      </div>

      <div class="row-actions">
        <button class="btn primary" @click="download">导出备份 JSON</button>
        <label class="btn">
          导入备份
          <input type="file" accept="application/json,.json" hidden @change="onImport" />
        </label>
        <div class="segmented">
          <button :class="{ active: mode === 'replace' }" @click="mode = 'replace'">覆盖</button>
          <button :class="{ active: mode === 'merge' }" @click="mode = 'merge'">合并</button>
        </div>
      </div>
      <p v-if="message" class="alert" :class="messageKind">{{ message }}</p>

      <div class="danger-zone">
        <div>
          <b>清空本机数据</b>
          <p class="muted small">删除题库、错题、收藏、记录与设置，不可撤销。</p>
        </div>
        <button class="btn danger" @click="doClear">清空</button>
      </div>
    </section>

    <section class="panel">
      <header class="panel-head"><h3>关于</h3></header>
      <p class="muted small">
        Shiroha Quiz Web 是基于 Vue 3 + TypeScript + Vite 的独立重制版，交互参照
        <a href="https://github.com/reiqr/shiroha-quiz" target="_blank" rel="noreferrer">reiqr/shiroha-quiz</a>
        的 Web 版功能独立实现，未复制其源码、样式与素材（参考项目为 GPL-3.0）。
      </p>
      <ul class="about-list">
        <li>已实现：题库导入（文本 / JSON / CSV）、练习（顺序 / 随机 / 错题 / 收藏 / 即时判题 / 答对自动下一题）、限时模拟考试与答题卡、错题本与复习间隔、收藏、记录、统计、备份。</li>
        <li>未实现（参考项目的服务型功能）：AI 核对与解析、WebDAV 云备份、PDF / DOCX / OCR 导入、完形填空题型。</li>
      </ul>
      <p class="muted small">数据仅保存在 localStorage（键名 shiroha_quiz_web_v1），不发送任何网络请求。</p>
    </section>
  </div>
</template>
