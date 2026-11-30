<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { createBank, setActiveBank, state, STORAGE_KEY } from '../store'
import { TYPE_LABEL, type QType, type Question } from '../types'

interface PackEntry {
  id: string
  name: string
  description: string
  file: string
  questions: number
  byType: Partial<Record<QType, number>>
  sizeKB: number
  withMedia?: number
}

const router = useRouter()
const packs = ref<PackEntry[]>([])
const loading = ref(true)
const error = ref('')
const message = ref('')
const busyId = ref('')
const busyAll = ref(false)
const usedBytes = ref(0)

const packUrl = (file: string) => new URL('packs/' + file, document.baseURI).toString()

function installedOf(p: PackEntry): number {
  const bank = state.banks.find((b) => b.name === p.name)
  return bank ? bank.questions.length : 0
}

const usedMB = computed(() => (usedBytes.value / 1024 / 1024).toFixed(2))

function refreshUsage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? ''
    usedBytes.value = raw.length * 2 // localStorage 以 UTF-16 计
  } catch {
    usedBytes.value = 0
  }
}

async function loadIndex() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetch(packUrl('index.json'), { cache: 'no-cache' })
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const data = (await res.json()) as { packs: PackEntry[] }
    packs.value = data.packs ?? []
  } catch (err) {
    error.value = '题库库读取失败：' + (err as Error).message + '（若从本地文件直接打开页面，请改用 npm run dev 或静态服务器）'
  } finally {
    loading.value = false
  }
}

async function fetchPack(p: PackEntry): Promise<Question[]> {
  const res = await fetch(packUrl(p.file), { cache: 'no-cache' })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  const data = (await res.json()) as { questions: Question[] }
  return data.questions ?? []
}

async function importPack(p: PackEntry): Promise<boolean> {
  if (busyId.value) return false
  busyId.value = p.id
  error.value = ''
  try {
    const questions = await fetchPack(p)
    if (!questions.length) throw new Error('题库包为空')
    const existing = state.banks.find((b) => b.name === p.name)
    if (existing) {
      // 覆盖：删除旧库后重建，避免同名两套
      const idx = state.banks.indexOf(existing)
      state.banks.splice(idx, 1)
    }
    const bank = createBank(p.name, questions, p.description)
    setActiveBank(bank.id)
    message.value = '已导入《' + p.name + '》' + questions.length + ' 题'
    refreshUsage()
    return true
  } catch (err) {
    const msg = (err as Error).message
    error.value = /quota|exceed/i.test(msg)
      ? '本地存储已满，无法导入。请先到「设置与备份」导出备份并删除部分题库。'
      : '导入失败：' + msg
    return false
  } finally {
    busyId.value = ''
  }
}

async function importAll() {
  if (busyAll.value || busyId.value) return
  busyAll.value = true
  error.value = ''
  let done = 0
  let added = 0
  for (const p of packs.value) {
    if (installedOf(p)) { done++; continue }
    busyId.value = p.id
    const questions = await fetchPack(p).catch(() => [])
    if (questions.length) {
      createBank(p.name, questions, p.description)
      added += questions.length
    }
    busyId.value = ''
    done++
    refreshUsage()
    if (usedBytes.value > 4.2 * 1024 * 1024) {
      error.value = '本地存储接近上限，已停止批量导入，以免丢失数据。'
      break
    }
  }
  busyAll.value = false
  message.value = '批量导入完成：新增 ' + added + ' 题（已处理 ' + done + '/' + packs.value.length + ' 套）'
}

function goPractice(p: PackEntry) {
  const bank = state.banks.find((b) => b.name === p.name)
  if (bank) setActiveBank(bank.id)
  router.push('/practice')
}

onMounted(async () => {
  refreshUsage()
  await loadIndex()
})
</script>

<template>
  <section class="panel">
    <header class="panel-head">
      <div>
        <h2 class="panel-title">题库库</h2>
        <p class="muted small">
          内置课程题库包，一键导入到本机。<span v-if="packs.length">共 {{ packs.length }} 套 /
          {{ packs.reduce((s, p) => s + p.questions, 0) }} 题</span>，导入后可在练习、考试里选择。
        </p>
      </div>
      <div class="row-actions">
        <button class="btn" :disabled="busyAll || loading || !packs.length" @click="importAll">
          {{ busyAll ? '导入中…' : '全部导入' }}
        </button>
      </div>
    </header>

    <p v-if="error" class="alert error">{{ error }}</p>
    <p v-if="message" class="alert ok">{{ message }}</p>
    <p v-if="loading" class="muted">正在读取题库库…</p>

    <div class="pack-grid">
      <article v-for="p in packs" :key="p.id" class="pack-card">
        <header class="pack-head">
          <h3>{{ p.name }}</h3>
          <span v-if="installedOf(p)" class="tag tag-ok">已导入 {{ installedOf(p) }} 题</span>
          <span v-else class="tag">{{ p.questions }} 题</span>
        </header>
        <p class="muted small">{{ p.description }}</p>
        <div class="tag-row">
          <span v-for="(n, t) in p.byType" :key="t" class="tag">{{ TYPE_LABEL[t as QType] }} {{ n }}</span>
          <span v-if="p.withMedia" class="tag tag-warn">含图 {{ p.withMedia }} 题</span>
          <span class="tag muted">{{ p.sizeKB }} KB</span>
        </div>
        <div class="row-actions">
          <button class="btn small primary" :disabled="busyId === p.id || busyAll" @click="importPack(p)">
            {{ busyId === p.id ? '导入中…' : installedOf(p) ? '重新导入' : '导入题库' }}
          </button>
          <button v-if="installedOf(p)" class="btn small ghost" @click="goPractice(p)">去练习</button>
        </div>
      </article>
    </div>

    <div class="storage-line muted small">
      本地已用约 {{ usedMB }} MB（浏览器 localStorage 上限约 5 MB）。
      <button class="btn small ghost" @click="refreshUsage">刷新</button>
    </div>
  </section>
</template>
