<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import QuestionCard from '../components/QuestionCard.vue'
import AnswerSheet from '../components/AnswerSheet.vue'
import EmptyState from '../components/EmptyState.vue'
import { activeBank, state } from '../store'
import {
  exam,
  examAnsweredCount,
  examCurrent,
  examSelfGrade,
  examSetText,
  examToggle,
  exitExam,
  startExam,
  submitExam,
  type ExamConfig
} from '../store/exam'
import { DEFAULT_SCORE } from '../utils/parse'
import { TYPE_LABEL, TYPE_ORDER, type QType } from '../types'
import { formatDuration } from '../utils/text'

const router = useRouter()
const now = ref(Date.now())
let timer: number | undefined
const confirmOpen = ref(false)

const form = reactive({
  bankId: '',
  name: '模拟考试',
  types: [] as QType[],
  count: 20,
  minutes: 20,
  passScore: 60,
  order: 'random' as 'random' | 'sequence',
  shuffleOptions: false,
  scores: { ...DEFAULT_SCORE } as Record<QType, number>
})

const error = ref('')

function resetForm() {
  const bank = activeBank() ?? state.banks[0]
  form.bankId = bank?.id ?? ''
  form.name = '模拟考试'
  form.types = []
  form.count = Math.min(20, bank?.questions.length ?? 20)
  form.minutes = 20
  form.passScore = 60
  form.order = 'random'
  form.shuffleOptions = state.settings.shuffleOptions
  form.scores = { ...DEFAULT_SCORE }
  error.value = ''
}

onMounted(() => {
  resetForm()
  timer = window.setInterval(() => {
    now.value = Date.now()
  }, 500)
})

onUnmounted(() => window.clearInterval(timer))

const bank = computed(() => state.banks.find((b) => b.id === form.bankId) ?? null)
const available = computed(() => {
  const list = bank.value?.questions ?? []
  if (!form.types.length) return list.length
  return list.filter((q) => form.types.includes(q.type)).length
})

const running = computed(() => exam.active && !exam.submitted)
const result = computed(() => exam.result)
const item = computed(() => examCurrent.value)
const ans = computed(() => (item.value ? exam.answers[item.value.question.id] : null) ?? { keys: [], texts: [] })

const remaining = computed(() => (exam.deadline ? Math.max(0, exam.deadline - now.value) : 0))
const remainingText = computed(() => (exam.deadline ? formatDuration(remaining.value) : '不限时'))

watch(remaining, (ms) => {
  if (exam.active && !exam.submitted && exam.deadline && ms <= 0) submitExam(true)
})

const typeCounts = computed(() => {
  const map = new Map<QType, number>()
  for (const q of bank.value?.questions ?? []) map.set(q.type, (map.get(q.type) ?? 0) + 1)
  return TYPE_ORDER.filter((t) => map.has(t)).map((t) => ({ type: t, count: map.get(t)! }))
})

function toggleType(type: QType) {
  const i = form.types.indexOf(type)
  if (i >= 0) form.types.splice(i, 1)
  else form.types.push(type)
}

function begin() {
  error.value = ''
  if (!form.bankId) {
    error.value = '请选择一个题库'
    return
  }
  if (form.count > available.value) {
    error.value = '该范围内的题目只有 ' + available.value + ' 道，请把题量调小'
    return
  }
  const config: ExamConfig = {
    bankId: form.bankId,
    name: form.name || '模拟考试',
    types: form.types.length ? [...form.types] : 'all',
    count: form.count,
    minutes: form.minutes,
    passScore: form.passScore,
    scores: { ...form.scores },
    order: form.order,
    shuffleOptions: form.shuffleOptions
  }
  if (!startExam(config)) error.value = exam.error || '无法开始考试'
}

function pick(key: string) {
  examToggle(key)
}

function onText(index: number, value: string) {
  examSetText(index, value)
}

function goTo(index: number) {
  exam.index = Math.max(0, Math.min(exam.items.length - 1, index))
}

function askSubmit() {
  if (!examAnsweredCount()) {
    if (!window.confirm('你还没有作答任何题目，仍要交卷吗？')) return
    submitExam()
    return
  }
  confirmOpen.value = true
}

function confirmSubmit() {
  confirmOpen.value = false
  submitExam()
}

function retry() {
  exitExam()
  resetForm()
}

function backHome() {
  exitExam()
  router.push('/')
}

const perTypeRows = computed(() => result.value?.perType ?? [])
const passLine = computed(() => (result.value ? result.value.passed : false))
</script>

<template>
  <div class="view">
    <!-- 设置 -->
    <section v-if="!exam.active" class="panel">
      <header class="panel-head">
        <div>
          <h3>模拟考试</h3>
          <p class="muted small">限时抽卷、答题卡跳题、交卷后按题型统计得分，并可逐题复盘。</p>
        </div>
      </header>

      <div v-if="!state.banks.length">
        <EmptyState title="还没有题库" hint="导入题库后即可开始模拟考试。" action="去导入" @action="router.push('/import')" />
      </div>

      <template v-else>
        <div class="form-grid">
          <label class="field">
            <span>考试名称</span>
            <input v-model="form.name" class="input" placeholder="模拟考试" />
          </label>
          <label class="field">
            <span>题库</span>
            <select v-model="form.bankId" class="input">
              <option v-for="b in state.banks" :key="b.id" :value="b.id">{{ b.name }}（{{ b.questions.length }} 题）</option>
            </select>
          </label>
          <label class="field">
            <span>题量</span>
            <input v-model.number="form.count" type="number" min="1" class="input" />
            <small class="muted">范围内共 {{ available }} 题</small>
          </label>
          <label class="field">
            <span>限时（分钟，0 = 不限时）</span>
            <input v-model.number="form.minutes" type="number" min="0" class="input" />
          </label>
          <label class="field">
            <span>及格线（分）</span>
            <input v-model.number="form.passScore" type="number" min="0" class="input" />
          </label>
          <div class="field">
            <span>抽题方式</span>
            <div class="segmented">
              <button :class="{ active: form.order === 'random' }" @click="form.order = 'random'">随机抽题</button>
              <button :class="{ active: form.order === 'sequence' }" @click="form.order = 'sequence'">顺序取题</button>
            </div>
          </div>
          <div class="field">
            <span>题型范围</span>
            <div class="chips">
              <button
                v-for="t in typeCounts"
                :key="t.type"
                class="chip toggle"
                :class="{ active: form.types.includes(t.type) }"
                @click="toggleType(t.type)"
              >
                {{ TYPE_LABEL[t.type] }} {{ t.count }}
              </button>
              <span class="muted small">不选＝全部题型</span>
            </div>
          </div>
        </div>

        <div class="score-grid">
          <label v-for="t in TYPE_ORDER" :key="t" class="field">
            <span>{{ TYPE_LABEL[t] }}每题分值</span>
            <input v-model.number="form.scores[t]" type="number" min="0" step="1" class="input" />
          </label>
        </div>

        <label class="check"><input v-model="form.shuffleOptions" type="checkbox" /> 打乱选项顺序</label>

        <p v-if="error" class="alert error">{{ error }}</p>
        <div class="row-actions">
          <button class="btn primary" @click="begin">开始考试</button>
          <button class="btn ghost" @click="router.push('/practice')">先去练习</button>
        </div>
      </template>
    </section>

    <!-- 结果 -->
    <template v-else-if="exam.submitted && result">
      <section class="panel result-hero" :class="passLine ? 'pass' : 'fail'">
        <div>
          <div class="pill">{{ passLine ? '已通过' : '未达及格线' }}</div>
          <h2>{{ result.score }} <small>/ {{ result.fullScore }} 分</small></h2>
          <p class="muted">答对 {{ result.correct }} / {{ result.total }} 题 · 及格线 {{ exam.config?.passScore }} 分{{ result.autoSubmitted ? '（自动交卷）' : '' }}</p>
        </div>
        <div class="row-actions">
          <button class="btn" @click="retry">再考一次</button>
          <button class="btn ghost" @click="backHome">回到首页</button>
        </div>
      </section>

      <section class="panel">
        <header class="panel-head"><h3>按题型统计</h3></header>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr><th>题型</th><th>题量</th><th>答对</th><th>得分</th><th>正确率</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in perTypeRows" :key="row.type">
                <td>{{ TYPE_LABEL[row.type] }}</td>
                <td>{{ row.total }}</td>
                <td>{{ row.correct }}</td>
                <td>{{ row.score }} / {{ row.fullScore }}</td>
                <td>{{ row.total ? Math.round((row.correct / row.total) * 100) : 0 }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <header class="panel-head"><h3>逐题复盘</h3></header>
        <ul class="review-list">
          <li v-for="(d, i) in result.details" :key="d.questionId" :class="{ ok: d.correct }">
            <span class="review-no">{{ i + 1 }}</span>
            <div class="review-body">
              <div class="review-stem">{{ d.stem }}</div>
              <div class="muted small">
                你的作答：{{ d.chosen.length ? d.chosen.join('、') : '未作答' }} · 正确答案：{{ d.answer.join('、') }} · {{ d.score }}/{{ d.fullScore }} 分
              </div>
            </div>
            <span class="review-flag" :class="{ ok: d.correct }">{{ d.correct ? '正确' : '错误' }}</span>
          </li>
        </ul>
      </section>
    </template>

    <!-- 答题中 -->
    <template v-else-if="running">
      <header class="run-head">
        <div class="run-meta">
          <span class="badge">{{ exam.config?.name }}</span>
          <span class="muted small">已答 {{ examAnsweredCount() }} / {{ exam.items.length }}</span>
        </div>
        <div class="run-actions">
          <span class="countdown" :class="{ urgent: remaining > 0 && remaining < 60000 }">⏱ {{ remainingText }}</span>
          <button class="btn small" @click="askSubmit">交卷</button>
        </div>
      </header>

      <div class="exam-layout">
        <div class="exam-main">
          <div class="progress">
            <div class="progress-bar"><span :style="{ width: ((exam.index + 1) / exam.items.length) * 100 + '%' }"></span></div>
            <span class="muted small">{{ exam.index + 1 }} / {{ exam.items.length }}</span>
          </div>

          <QuestionCard
            v-if="item"
            :question="item.question"
            :options="item.options"
            :keys="ans.keys"
            :texts="ans.texts"
            :judged="null"
            editable
            :index="exam.index + 1"
            :total="exam.items.length"
            @pick="pick"
            @text="onText"
            @self="examSelfGrade"
          >
            <template #actions>
              <button class="btn small ghost" :disabled="exam.index === 0" @click="goTo(exam.index - 1)">上一题</button>
              <button class="btn small" :disabled="exam.index === exam.items.length - 1" @click="goTo(exam.index + 1)">下一题</button>
              <button class="btn small primary" @click="askSubmit">交卷</button>
            </template>
          </QuestionCard>
        </div>

        <aside class="exam-side">
          <AnswerSheet :items="exam.items" :index="exam.index" :answers="exam.answers" @jump="goTo" />
          <div class="side-tip muted small">点击题号可跳转；未作答的题交卷后按错处理。</div>
        </aside>
      </div>
    </template>

    <div v-if="confirmOpen" class="modal-mask" @click.self="confirmOpen = false">
      <div class="modal narrow">
        <header class="modal-head"><h3>确认交卷</h3></header>
        <div class="modal-body">
          <p>已作答 <b>{{ examAnsweredCount() }}</b> / {{ exam.items.length }} 题。交卷后不能修改答案，确定交卷？</p>
          <div class="row-actions">
            <button class="btn ghost" @click="confirmOpen = false">继续作答</button>
            <button class="btn primary" @click="confirmSubmit">确认交卷</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
