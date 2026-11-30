<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { activeBank, state, stats } from '../store'
import { formatDate } from '../utils/text'
import { TYPE_LABEL } from '../types'
import EmptyState from '../components/EmptyState.vue'

const router = useRouter()
const bank = computed(() => activeBank())
const recent = computed(() => state.records.slice(0, 6))

const bankAccuracy = (id: string) => stats.value.byBank.find((b) => b.id === id)
const typeSummary = computed(() => {
  if (!bank.value) return []
  const map = new Map<string, number>()
  for (const q of bank.value.questions) map.set(q.type, (map.get(q.type) ?? 0) + 1)
  return [...map.entries()].map(([type, count]) => ({ type, count, label: TYPE_LABEL[type as keyof typeof TYPE_LABEL] }))
})
</script>

<template>
  <div class="view">
    <section class="hero">
      <div class="hero-main">
        <div class="pill">本地优先 · 无需登录 · 数据留在浏览器</div>
        <h2>把题库整理成<br />可以每天刷的练习册</h2>
        <p>导入题库、顺序或随机练习、限时模拟考试、自动收集错题与收藏，学习记录按题留存，随时复盘。</p>
        <div class="hero-actions">
          <button class="btn primary" @click="router.push('/practice')">开始练习</button>
          <button class="btn" @click="router.push('/exam')">模拟考试</button>
          <button class="btn ghost" @click="router.push('/import')">导入题库</button>
        </div>
      </div>
      <div class="hero-art" aria-hidden="true">
        <svg viewBox="0 0 260 220" width="100%">
          <rect x="20" y="30" width="150" height="170" rx="16" fill="var(--card-strong)" />
          <rect x="36" y="52" width="80" height="10" rx="5" fill="var(--line-strong)" />
          <rect x="36" y="74" width="118" height="8" rx="4" fill="var(--line)" />
          <rect x="36" y="92" width="104" height="8" rx="4" fill="var(--line)" />
          <rect x="36" y="120" width="118" height="30" rx="10" fill="var(--accent-soft)" />
          <rect x="36" y="160" width="118" height="30" rx="10" fill="var(--accent-soft)" />
          <circle cx="190" cy="150" r="52" fill="var(--accent)" opacity="0.14" />
          <path d="M170 152l14 14 26-32" stroke="var(--accent)" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="196" cy="58" r="18" fill="var(--accent)" opacity="0.22" />
          <circle cx="232" cy="92" r="9" fill="var(--accent)" opacity="0.35" />
        </svg>
      </div>
    </section>

    <section class="tiles">
      <div class="tile">
        <span class="tile-label">累计作答</span>
        <strong>{{ stats.totalQuestions }}</strong>
        <span class="tile-hint">今天 {{ stats.todayCount }} 题</span>
      </div>
      <div class="tile">
        <span class="tile-label">总正确率</span>
        <strong>{{ stats.totalQuestions ? stats.accuracy + '%' : '—' }}</strong>
        <span class="tile-hint">答对 {{ stats.correct }} 题</span>
      </div>
      <div class="tile">
        <span class="tile-label">连续学习</span>
        <strong>{{ stats.streak }}<small>天</small></strong>
        <span class="tile-hint">累计 {{ stats.activeDays }} 天</span>
      </div>
      <div class="tile">
        <span class="tile-label">错题待复习</span>
        <strong>{{ stats.wrongCount }}</strong>
        <span class="tile-hint">今天到期 {{ stats.dueWrong }} 题</span>
      </div>
    </section>

    <div class="grid-2">
      <section class="panel">
        <header class="panel-head">
          <h3>当前题库</h3>
          <RouterLink class="link" to="/banks">管理题库 →</RouterLink>
        </header>
        <template v-if="bank">
          <div class="bank-highlight">
            <div>
              <h4>{{ bank.name }}</h4>
              <p class="muted">{{ bank.description || '未填写说明' }}</p>
            </div>
            <div class="bank-figures">
              <div><strong>{{ bank.questions.length }}</strong><span>题</span></div>
              <div><strong>{{ bankAccuracy(bank.id)?.accuracy ?? 0 }}%</strong><span>正确率</span></div>
            </div>
          </div>
          <div class="chips">
            <span v-for="t in typeSummary" :key="t.type" class="chip">{{ t.label }} {{ t.count }}</span>
          </div>
          <div class="row-actions">
            <button class="btn primary small" @click="router.push('/practice')">顺序练习</button>
            <button class="btn small" @click="router.push({ path: '/exam' })">模拟考试</button>
            <button class="btn small ghost" @click="router.push('/wrong')">复习错题</button>
          </div>
        </template>
        <EmptyState v-else title="还没有题库" hint="导入一份题库，或先用内置示例题库试试。" action="去导入题库" @action="router.push('/import')" />
      </section>

      <section class="panel">
        <header class="panel-head">
          <h3>最近记录</h3>
          <RouterLink class="link" to="/records">全部记录 →</RouterLink>
        </header>
        <ul v-if="recent.length" class="timeline">
          <li v-for="r in recent" :key="r.id">
            <span class="dot" :class="r.kind"></span>
            <div class="timeline-body">
              <div class="timeline-title">{{ r.title }}</div>
              <div class="muted small">{{ r.bankName }} · {{ formatDate(r.finishedAt) }}</div>
            </div>
            <span class="timeline-score" :class="{ good: r.total && r.correct === r.total }">{{ r.correct }}/{{ r.total }}</span>
          </li>
        </ul>
        <EmptyState v-else title="还没有学习记录" hint="做完一组练习后，这里会按题记录你的作答。" action="去练习" @action="router.push('/practice')" />
      </section>
    </div>

    <section class="panel tips">
      <header class="panel-head"><h3>学习建议</h3></header>
      <div class="tips-grid">
        <div><span>1</span><p>先用顺序练习建立题感，再用随机练习抽查薄弱点。</p></div>
        <div><span>2</span><p>答错的题会自动进入错题本，复习时按 1/3/7/14/30 天的间隔安排。</p></div>
        <div><span>3</span><p>考试前用限时模拟确认节奏，交卷后可以逐题复盘。</p></div>
      </div>
    </section>
  </div>
</template>
