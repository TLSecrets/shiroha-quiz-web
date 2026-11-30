<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { activeBank, bankById, deleteBank, deleteQuestion, renameBank, setActiveBank, state, stats, updateBankDescription } from '../store'
import { TYPE_LABEL, TYPE_ORDER, type QType } from '../types'
import { formatDate, packImageUrl, renderRich, short } from '../utils/text'
import type { Question } from '../types'
import EmptyState from '../components/EmptyState.vue'

const router = useRouter()

/** 表格里的答案简写：选择题拼字母，填空/简答按空用；分隔，避免多空答案粘在一起 */
function answerLabel(q: Question): string {
  return q.type === 'blank' || q.type === 'short' ? q.answer.join('；') : q.answer.join('')
}
const bank = computed(() => activeBank())
const editingId = ref('')
const editName = ref('')
const editDesc = ref('')
const keyword = ref('')
const typeFilter = ref<'all' | QType>('all')
const detail = ref<Question | null>(null)

const filtered = computed(() => {
  if (!bank.value) return []
  const kw = keyword.value.trim().toLowerCase()
  return bank.value.questions.filter((q) => {
    if (typeFilter.value !== 'all' && q.type !== typeFilter.value) return false
    if (!kw) return true
    return q.stem.toLowerCase().includes(kw) || q.options.some((o) => o.text.toLowerCase().includes(kw))
  })
})

const typeCounts = computed(() => {
  const map = new Map<QType, number>()
  for (const q of bank.value?.questions ?? []) map.set(q.type, (map.get(q.type) ?? 0) + 1)
  return map
})

function startEdit(id: string) {
  const b = bankById(id)
  if (!b) return
  editingId.value = id
  editName.value = b.name
  editDesc.value = b.description ?? ''
}

function commitEdit() {
  if (!editingId.value) return
  renameBank(editingId.value, editName.value)
  updateBankDescription(editingId.value, editDesc.value)
  editingId.value = ''
}

function exportBank() {
  if (!bank.value) return
  const blob = new Blob([JSON.stringify({ name: bank.value.name, questions: bank.value.questions }, null, 2)], {
    type: 'application/json'
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = bank.value.name + '.json'
  a.click()
  URL.revokeObjectURL(url)
}

function confirmDeleteBank() {
  if (!bank.value) return
  if (!window.confirm('删除后，该题库的错题、收藏与顺序进度也会一起移除。确定删除「' + bank.value.name + '」？')) return
  deleteBank(bank.value.id)
}

function removeQuestion(q: Question) {
  if (!bank.value) return
  if (!window.confirm('删除这道题？')) return
  deleteQuestion(bank.value.id, q.id)
}

const plain = (html: string) => html.replace(/<[^>]+>/g, '')
</script>

<template>
  <div class="view">
    <div v-if="!state.banks.length">
      <EmptyState title="还没有题库" hint="粘贴文本或上传 JSON / CSV / TXT 文件即可导入。" action="导入题库" @action="router.push('/import')" />
    </div>

    <template v-else>
      <section class="panel">
        <header class="panel-head">
          <h3>全部题库 <span class="muted small">（{{ state.banks.length }} 套）</span></h3>
          <div class="row-actions">
            <button class="btn small" @click="router.push('/import')">导入新题库</button>
            <button class="btn small ghost" @click="router.push('/settings')">备份全部数据</button>
          </div>
        </header>
        <div class="bank-list">
          <article v-for="b in state.banks" :key="b.id" class="bank-card" :class="{ active: b.id === bank?.id }">
            <div class="bank-card-main">
              <div class="bank-card-top">
                <h4>{{ b.name }}</h4>
                <span v-if="b.id === bank?.id" class="chip accent">当前题库</span>
              </div>
              <p class="muted small">{{ b.description || '未填写说明' }}</p>
              <div class="chips">
                <span class="chip">{{ b.questions.length }} 题</span>
                <span v-for="type in TYPE_ORDER" :key="type" class="chip">
                  {{ TYPE_LABEL[type] }} {{ b.questions.filter((q) => q.type === type).length }}
                </span>
                <span class="chip">{{ stats.byBank.find((x) => x.id === b.id)?.accuracy ?? 0 }}% 正确率</span>
                <span class="chip muted">更新于 {{ formatDate(b.updatedAt) }}</span>
              </div>
            </div>
            <div class="bank-card-actions">
              <button class="btn small" :disabled="b.id === bank?.id" @click="setActiveBank(b.id)">设为当前</button>
              <button class="btn small ghost" @click="startEdit(b.id)">重命名</button>
              <button class="btn small ghost" @click="setActiveBank(b.id); exportBank()">导出</button>
              <button class="btn small danger" @click="setActiveBank(b.id); confirmDeleteBank()">删除</button>
            </div>
            <div v-if="editingId === b.id" class="inline-edit">
              <input v-model="editName" class="input" placeholder="题库名称" />
              <input v-model="editDesc" class="input" placeholder="题库说明（可选）" />
              <button class="btn small primary" @click="commitEdit">保存</button>
              <button class="btn small ghost" @click="editingId = ''">取消</button>
            </div>
          </article>
        </div>
      </section>

      <section class="panel">
        <header class="panel-head">
          <h3>题目列表 <span class="muted small">（{{ bank?.name }} · {{ filtered.length }} 题）</span></h3>
          <div class="filters">
            <input v-model="keyword" class="input" placeholder="搜索题干或选项" />
            <select v-model="typeFilter" class="input">
              <option value="all">全部题型</option>
              <option v-for="t in TYPE_ORDER" :key="t" :value="t">{{ TYPE_LABEL[t] }}（{{ typeCounts.get(t) ?? 0 }}）</option>
            </select>
          </div>
        </header>

        <div v-if="filtered.length" class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th style="width: 52px">#</th>
                <th style="width: 88px">题型</th>
                <th>题干</th>
                <th style="width: 140px">答案</th>
                <th style="width: 120px">分类</th>
                <th style="width: 120px"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(q, i) in filtered" :key="q.id">
                <td class="muted">{{ i + 1 }}</td>
                <td><span class="tag" :class="'tag-' + q.type">{{ TYPE_LABEL[q.type] }}</span></td>
                <td class="cell-stem">{{ short(q.stem, 70) }}</td>
                <td>{{ answerLabel(q) }}</td>
                <td class="muted">{{ q.category || '—' }}</td>
                <td class="cell-actions">
                  <button class="link-btn" @click="detail = q">查看</button>
                  <button class="link-btn danger" @click="removeQuestion(q)">删除</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState v-else title="没有匹配的题目" hint="换个关键词或切换题型筛选试试。" />
      </section>
    </template>

    <div v-if="detail" class="modal-mask" @click.self="detail = null">
      <div class="modal">
        <header class="modal-head">
          <h3>题目详情</h3>
          <button class="icon-btn" @click="detail = null">✕</button>
        </header>
        <div class="modal-body">
          <div class="chips">
            <span class="tag" :class="'tag-' + detail.type">{{ TYPE_LABEL[detail.type] }}</span>
            <span class="chip">{{ detail.score }} 分</span>
            <span v-if="detail.category" class="chip">{{ detail.category }}</span>
          </div>
          <div class="q-stem" v-html="renderRich(detail.stem)"></div>
          <figure v-if="detail.image" class="q-figure">
            <img :src="packImageUrl(detail.image)" alt="原题配图" />
          </figure>
          <ul class="plain-options">
            <li v-for="o in detail.options" :key="o.key"><b>{{ o.key }}</b> {{ o.text }}</li>
          </ul>
          <p><b>答案：</b>{{ plain(detail.answer.join('；')) }}</p>
          <p><b>解析：</b>{{ detail.analysis || '无' }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
