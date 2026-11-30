<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import EmptyState from '../components/EmptyState.vue'
import { clearRecords, state } from '../store'
import { startQuickPractice } from '../store/practice'
import { TYPE_LABEL, type QType, type StudyRecord } from '../types'
import { formatDate } from '../utils/text'

const router = useRouter()
const kind = ref<'all' | 'practice' | 'exam'>('all')
const limit = ref(30)
const expanded = ref<string | null>(null)

const rows = computed(() => state.records.filter((r) => (kind.value === 'all' ? true : r.kind === kind.value)).slice(0, limit.value))
const total = computed(() => state.records.length)

function perTypeRows(r: StudyRecord) {
  return Object.entries(r.perType)
    .filter(([, v]) => !!v)
    .map(([type, v]) => ({ type: type as QType, total: v!.total, correct: v!.correct }))
}

function toggle(id: string) {
  expanded.value = expanded.value === id ? null : id
}

function reviewWrong(bankId: string, questionId: string) {
  if (startQuickPractice(bankId, [questionId], '记录回看')) router.push('/practice')
}

function doClear() {
  if (!window.confirm('清空全部学习记录？错题本与收藏不受影响。')) return
  clearRecords()
}
</script>

<template>
  <div class="view">
    <section class="panel">
      <header class="panel-head">
        <div>
          <h3>学习记录 <span class="muted small">（最近 {{ rows.length }} / 共 {{ total }} 条）</span></h3>
          <p class="muted small">练习按题记录，考试按整卷记录；展开可以看到每一题的对错。</p>
        </div>
        <button class="btn small danger" :disabled="!state.records.length" @click="doClear">清空记录</button>
      </header>

      <div class="filter-row">
        <div class="segmented">
          <button :class="{ active: kind === 'all' }" @click="kind = 'all'">全部</button>
          <button :class="{ active: kind === 'practice' }" @click="kind = 'practice'">练习</button>
          <button :class="{ active: kind === 'exam' }" @click="kind = 'exam'">考试</button>
        </div>
        <select v-model.number="limit" class="input">
          <option :value="30">最近 30 条</option>
          <option :value="100">最近 100 条</option>
          <option :value="1000">全部</option>
        </select>
      </div>

      <ul v-if="rows.length" class="record-list">
        <li v-for="r in rows" :key="r.id" class="record-item">
          <button class="record-head" @click="toggle(r.id)">
            <span class="record-kind" :class="r.kind">{{ r.kind === 'exam' ? '考试' : '练习' }}</span>
            <span class="record-title">{{ r.title }}</span>
            <span class="muted small">{{ r.bankName }} · {{ formatDate(r.finishedAt) }}</span>
            <span class="record-score">{{ r.correct }}/{{ r.total }}</span>
            <span class="record-arrow">{{ expanded === r.id ? '▾' : '▸' }}</span>
          </button>
          <div v-if="expanded === r.id" class="record-body">
            <div class="chips">
              <span class="chip">得分 {{ r.score }} / {{ r.fullScore }}</span>
              <span v-for="row in perTypeRows(r)" :key="row.type" class="chip">{{ TYPE_LABEL[row.type] }} {{ row.correct }}/{{ row.total }}</span>
            </div>
            <ul class="detail-list">
              <li v-for="(d, i) in r.details" :key="d.questionId + i" :class="{ ok: d.correct }">
                <span class="detail-no">{{ i + 1 }}</span>
                <span class="tag" :class="'tag-' + d.type">{{ TYPE_LABEL[d.type] }}</span>
                <span class="detail-text">
                  作答 {{ d.chosen.length ? d.chosen.join('、') : '—' }} / 答案 {{ d.answer.join('、') }}
                </span>
                <button class="link-btn" @click.stop="reviewWrong(r.bankId, d.questionId)">回看</button>
                <span class="detail-flag" :class="{ ok: d.correct }">{{ d.correct ? '对' : '错' }}</span>
              </li>
            </ul>
          </div>
        </li>
      </ul>
      <EmptyState v-else title="还没有记录" hint="练习或考试之后，这里会留下每一题的作答结果。" action="去练习" @action="router.push('/practice')" />
    </section>
  </div>
</template>
