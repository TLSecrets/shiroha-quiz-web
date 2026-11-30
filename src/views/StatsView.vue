<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import EmptyState from '../components/EmptyState.vue'
import { clearRecords, stats, state } from '../store'
import { TYPE_LABEL, TYPE_ORDER } from '../types'

const router = useRouter()
const chartMetric = ref<'count' | 'correct'>('count')

const max = computed(() => Math.max(1, ...stats.value.last14.map((d) => (chartMetric.value === 'count' ? d.count : d.correct))))
const chart = computed(() =>
  stats.value.last14.map((d) => {
    const value = chartMetric.value === 'count' ? d.count : d.correct
    const date = new Date(d.day)
    return {
      ...d,
      value,
      height: Math.round((value / max.value) * 100),
      label: date.getMonth() + 1 + '/' + date.getDate()
    }
  })
)

const byType = computed(() =>
  TYPE_ORDER.map((t) => stats.value.byType.find((x) => x.type === t)).filter((x): x is NonNullable<typeof x> => !!x)
)

const topBanks = computed(() => [...stats.value.byBank].sort((a, b) => b.total - a.total).slice(0, 8))

function doClear() {
  if (!window.confirm('清空统计（即清空全部学习记录）？')) return
  clearRecords()
}
</script>

<template>
  <div class="view">
    <section class="tiles">
      <div class="tile"><span class="tile-label">累计作答</span><strong>{{ stats.totalQuestions }}</strong><span class="tile-hint">共 {{ stats.total }} 条记录</span></div>
      <div class="tile"><span class="tile-label">总正确率</span><strong>{{ stats.totalQuestions ? stats.accuracy + '%' : '—' }}</strong><span class="tile-hint">答对 {{ stats.correct }} 题</span></div>
      <div class="tile"><span class="tile-label">连续学习</span><strong>{{ stats.streak }}<small>天</small></strong><span class="tile-hint">累计 {{ stats.activeDays }} 天</span></div>
      <div class="tile"><span class="tile-label">错题待复习</span><strong>{{ stats.wrongCount }}</strong><span class="tile-hint">今天到期 {{ stats.dueWrong }} 题</span></div>
    </section>

    <section class="panel">
      <header class="panel-head">
        <h3>近 14 天趋势</h3>
        <div class="segmented">
          <button :class="{ active: chartMetric === 'count' }" @click="chartMetric = 'count'">作答次数</button>
          <button :class="{ active: chartMetric === 'correct' }" @click="chartMetric = 'correct'">答对题数</button>
        </div>
      </header>
      <div class="chart">
        <div v-for="d in chart" :key="d.day" class="chart-col" :title="d.label + '：' + d.value">
          <span class="chart-value">{{ d.value || '' }}</span>
          <div class="chart-bar"><span :style="{ height: Math.max(d.height, d.value ? 6 : 0) + '%' }"></span></div>
          <span class="chart-label">{{ d.label }}</span>
        </div>
      </div>
      <div class="row-actions">
        <button class="btn small ghost" @click="doClear">清空统计</button>
        <span class="muted small">数据来自本机的每一次判分，不上传服务器。</span>
      </div>
    </section>

    <div class="grid-2">
      <section class="panel">
        <header class="panel-head"><h3>按题型</h3></header>
        <div v-if="byType.length" class="bar-list">
          <div v-for="row in byType" :key="row.type" class="bar-row">
            <span class="bar-label">{{ TYPE_LABEL[row.type] }}</span>
            <div class="bar-track"><span :style="{ width: row.accuracy + '%' }"></span></div>
            <span class="bar-value">{{ row.accuracy }}%（{{ row.correct }}/{{ row.total }}）</span>
          </div>
        </div>
        <p v-else class="muted">还没有作答数据。</p>
      </section>

      <section class="panel">
        <header class="panel-head"><h3>按题库</h3></header>
        <div v-if="topBanks.length" class="bar-list">
          <div v-for="row in topBanks" :key="row.id" class="bar-row">
            <span class="bar-label">{{ row.name }}</span>
            <div class="bar-track"><span :style="{ width: row.accuracy + '%' }"></span></div>
            <span class="bar-value">{{ row.accuracy }}%（{{ row.correct }}/{{ row.total }}）</span>
          </div>
        </div>
        <p v-else class="muted">还没有作答数据。</p>
      </section>
    </div>

    <section v-if="!state.records.length" class="panel">
      <EmptyState title="还没有统计数据" hint="做几道题之后，这里会出现趋势与正确率对比。" action="去练习" @action="router.push('/practice')" />
    </section>
  </div>
</template>
