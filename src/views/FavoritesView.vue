<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import EmptyState from '../components/EmptyState.vue'
import { bankById, setActiveBank, state, toggleFavorite } from '../store'
import { startPractice, startQuickPractice } from '../store/practice'
import { TYPE_LABEL } from '../types'
import { formatDate, short } from '../utils/text'

const router = useRouter()
const bankFilter = ref('all')

const rows = computed(() =>
  state.favorites
    .filter((f) => (bankFilter.value === 'all' ? true : f.bankId === bankFilter.value))
    .map((f) => {
      const bank = bankById(f.bankId)
      const q = bank?.questions.find((x) => x.id === f.questionId)
      return { f, bank, q }
    })
    .filter((x) => x.q)
    .sort((a, b) => b.f.at - a.f.at)
)

function practiceOne(bankId: string, questionId: string) {
  if (startQuickPractice(bankId, [questionId], '收藏回看')) router.push('/practice')
}

function practiceAll() {
  const bankId = bankFilter.value !== 'all' ? bankFilter.value : state.activeBankId || state.banks[0]?.id
  if (!bankId) return
  setActiveBank(bankId)
  if (startPractice({ bankId, types: 'all', source: 'favorite', order: 'random', preferUnseen: false, limit: null, shuffleOptions: false, instantJudge: true, autoNext: false, resume: false }, '收藏练习')) router.push('/practice')
}
</script>

<template>
  <div class="view">
    <section class="panel">
      <header class="panel-head">
        <div>
          <h3>收藏夹 <span class="muted small">（{{ rows.length }}）</span></h3>
          <p class="muted small">练习或浏览时点 ☆ 收藏，方便考前集中回看。</p>
        </div>
        <button class="btn small" :disabled="!rows.length" @click="practiceAll">练习收藏题</button>
      </header>

      <div class="filter-row">
        <select v-model="bankFilter" class="input">
          <option value="all">全部题库</option>
          <option v-for="b in state.banks" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
      </div>

      <ul v-if="rows.length" class="fav-list">
        <li v-for="row in rows" :key="row.f.bankId + row.f.questionId" class="fav-item">
          <div class="fav-main">
            <div class="chips">
              <span class="tag" :class="'tag-' + row.q!.type">{{ TYPE_LABEL[row.q!.type] }}</span>
              <span class="chip">{{ row.bank?.name }}</span>
              <span class="chip">{{ formatDate(row.f.at) }}</span>
            </div>
            <p class="wrong-stem">{{ short(row.q!.stem, 110) }}</p>
            <div class="muted small">答案：{{ row.q!.answer.join('、') }}{{ row.q!.category ? ' · ' + row.q!.category : '' }}</div>
          </div>
          <div class="wrong-actions">
            <button class="btn small" @click="practiceOne(row.f.bankId, row.f.questionId)">练习本题</button>
            <button class="btn small ghost" @click="toggleFavorite(row.f.bankId, row.f.questionId)">取消收藏</button>
          </div>
        </li>
      </ul>
      <EmptyState v-else title="还没有收藏" hint="在题目卡片右上角点 ☆ 即可收藏。" action="去练习" @action="router.push('/practice')" />
    </section>
  </div>
</template>
