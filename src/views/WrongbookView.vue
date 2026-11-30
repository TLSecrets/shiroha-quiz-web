<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import EmptyState from '../components/EmptyState.vue'
import { bankById, markWrongMastered, removeWrong, state, stats } from '../store'
import { startQuickPractice, startPractice } from '../store/practice'
import { TYPE_LABEL } from '../types'
import { formatDate, short } from '../utils/text'

const router = useRouter()
const bankFilter = ref('all')
const statusFilter = ref<'learning' | 'mastered' | 'all'>('learning')

const rows = computed(() => {
  const list = state.wrong
    .filter((w) => (bankFilter.value === 'all' ? true : w.bankId === bankFilter.value))
    .filter((w) => (statusFilter.value === 'all' ? true : w.status === statusFilter.value))
  return list
    .map((w) => {
      const bank = bankById(w.bankId)
      const q = bank?.questions.find((x) => x.id === w.questionId)
      return { w, bank, q }
    })
    .filter((x) => x.q)
    .sort((a, b) => {
      if (a.w.status !== b.w.status) return a.w.status === 'learning' ? -1 : 1
      return a.w.nextReviewAt - b.w.nextReviewAt
    })
})

const learningCount = computed(() => state.wrong.filter((w) => w.status === 'learning').length)
const masteredCount = computed(() => state.wrong.filter((w) => w.status === 'mastered').length)

function practiceOne(bankId: string, questionId: string) {
  if (startQuickPractice(bankId, [questionId], '错题回看')) router.push('/practice')
}

function practiceAllWrong() {
  const bankId = bankFilter.value !== 'all' ? bankFilter.value : state.activeBankId || state.banks[0]?.id
  if (!bankId) return
  if (startPractice({ bankId, types: 'all', source: 'wrong', order: 'random', preferUnseen: false, limit: null, shuffleOptions: false, instantJudge: true, autoNext: false, resume: false }, '错题重练')) router.push('/practice')
}

function dueText(ts: number): string {
  const diff = ts - Date.now()
  if (diff <= 0) return '今天该复习'
  const days = Math.ceil(diff / 86400000)
  return days + ' 天后复习'
}
</script>

<template>
  <div class="view">
    <section class="panel">
      <header class="panel-head">
        <div>
          <h3>错题本</h3>
          <p class="muted small">答错的题自动收录；连续答对 2 次后标记为「已掌握」，复习间隔 1 / 3 / 7 / 14 / 30 天。</p>
        </div>
        <button class="btn small primary" :disabled="!learningCount" @click="practiceAllWrong">重练本库错题</button>
      </header>

      <div class="filter-row">
        <select v-model="bankFilter" class="input">
          <option value="all">全部题库</option>
          <option v-for="b in state.banks" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <div class="segmented">
          <button :class="{ active: statusFilter === 'learning' }" @click="statusFilter = 'learning'">未掌握（{{ learningCount }}）</button>
          <button :class="{ active: statusFilter === 'mastered' }" @click="statusFilter = 'mastered'">已掌握（{{ masteredCount }}）</button>
          <button :class="{ active: statusFilter === 'all' }" @click="statusFilter = 'all'">全部</button>
        </div>
        <span class="muted small">今天到期 {{ stats.dueWrong }} 题</span>
      </div>

      <ul v-if="rows.length" class="wrong-list">
        <li v-for="row in rows" :key="row.w.bankId + row.w.questionId" class="wrong-item">
          <div class="wrong-main">
            <div class="chips">
              <span class="tag" :class="'tag-' + row.q!.type">{{ TYPE_LABEL[row.q!.type] }}</span>
              <span class="chip">{{ row.bank?.name }}</span>
              <span v-if="row.q!.category" class="chip">{{ row.q!.category }}</span>
              <span class="chip" :class="row.w.status === 'mastered' ? 'ok' : 'warn'">{{ row.w.status === 'mastered' ? '已掌握' : '未掌握' }}</span>
            </div>
            <p class="wrong-stem">{{ short(row.q!.stem, 110) }}</p>
            <div class="muted small">
              答错 {{ row.w.wrongCount }} 次 · 答对 {{ row.w.rightCount }} 次 · 最近答错 {{ formatDate(row.w.lastWrongAt) }} · {{ dueText(row.w.nextReviewAt) }}
            </div>
          </div>
          <div class="wrong-actions">
            <button class="btn small" @click="practiceOne(row.w.bankId, row.w.questionId)">重练本题</button>
            <button v-if="row.w.status !== 'mastered'" class="btn small ghost" @click="markWrongMastered(row.w.bankId, row.w.questionId)">标记已掌握</button>
            <button class="btn small danger" @click="removeWrong(row.w.bankId, row.w.questionId)">移除</button>
          </div>
        </li>
      </ul>
      <EmptyState v-else title="没有符合条件的错题" hint="练习中答错的题会自动出现在这里。" action="去练习" @action="router.push('/practice')" />
    </section>
  </div>
</template>
