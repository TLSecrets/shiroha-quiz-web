<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import QuestionCard from '../components/QuestionCard.vue'
import EmptyState from '../components/EmptyState.vue'
import {
  activeBank,
  isFavorite,
  state,
  toggleFavorite
} from '../store'
import {
  canSubmit,
  current,
  currentAnswer,
  exitPractice,
  go,
  next,
  practice,
  prev,
  selfGrade,
  setText,
  startPractice,
  submit,
  summary,
  toggleOption
} from '../store/practice'
import { TYPE_LABEL, TYPE_ORDER, type QType } from '../types'
import { formatDuration } from '../utils/text'

const router = useRouter()

const setup = reactive({
  bankId: '',
  types: [] as QType[],
  source: 'all' as 'all' | 'wrong' | 'favorite',
  order: 'sequence' as 'sequence' | 'random',
  preferUnseen: true,
  limit: 0,
  startFrom: 'new' as 'new' | 'resume',
  shuffleOptions: false,
  instantJudge: false,
  autoNext: false
})

const error = ref('')
const startedAt = ref(0)
const elapsed = ref(0)
let tick: number | undefined
let autoTimer: number | undefined

function resetSetup() {
  const bank = activeBank() ?? state.banks[0]
  setup.bankId = bank?.id ?? ''
  setup.types = []
  setup.source = 'all'
  setup.order = 'sequence'
  setup.preferUnseen = true
  setup.limit = 0
  setup.startFrom = 'new'
  setup.shuffleOptions = state.settings.shuffleOptions
  setup.instantJudge = state.settings.instantJudge
  setup.autoNext = state.settings.autoNextOnCorrect
  error.value = ''
}

onMounted(() => {
  resetSetup()
  tick = window.setInterval(() => {
    if (practice.active && startedAt.value) elapsed.value = Date.now() - startedAt.value
  }, 1000)
})

onUnmounted(() => {
  window.clearInterval(tick)
  window.clearTimeout(autoTimer)
})

watch(
  () => practice.active,
  (active) => {
    startedAt.value = active ? Date.now() : 0
    elapsed.value = 0
  }
)

const item = computed(() => current.value)
// 未作答时也要渲染题卡，否则整个练习界面空白
const ans = computed(() => currentAnswer.value ?? { keys: [] as string[], texts: [] as string[] })
const judged = computed(() => ans.value?.judged ?? null)
const finished = computed(() => practice.finished)
const summaryData = computed(() => {
  // 依赖 answers 触发重算
  void practice.answers
  return summary()
})

const bankName = computed(() => state.banks.find((b) => b.id === practice.config?.bankId)?.name ?? '')
const progress = computed(() => (practice.items.length ? Math.round(((practice.index + 1) / practice.items.length) * 100) : 0))

const title = computed(() => {
  const cfg = practice.config
  if (!cfg) return ''
  const order = cfg.order === 'sequence' ? '顺序' : '随机'
  const source = cfg.source === 'wrong' ? '错题' : cfg.source === 'favorite' ? '收藏' : ''
  return (source ? source + order : order) + '练习'
})

const wrongCount = computed(() => {
  const ids = new Set(state.wrong.filter((w) => w.bankId === practice.config?.bankId).map((w) => w.questionId))
  return ids.size
})

const favoriteCount = computed(() => state.favorites.filter((f) => f.bankId === setup.bankId).length)
const bankTypes = computed(() => {
  const bank = state.banks.find((b) => b.id === setup.bankId)
  const map = new Map<QType, number>()
  for (const q of bank?.questions ?? []) map.set(q.type, (map.get(q.type) ?? 0) + 1)
  return TYPE_ORDER.filter((t) => map.has(t)).map((t) => ({ type: t, count: map.get(t)! }))
})

function toggleType(type: QType) {
  const i = setup.types.indexOf(type)
  if (i >= 0) setup.types.splice(i, 1)
  else setup.types.push(type)
}

function start() {
  error.value = ''
  if (!setup.bankId) {
    error.value = '请选择一个题库'
    return
  }
  const ok = startPractice(
    {
      bankId: setup.bankId,
      types: setup.types.length ? [...setup.types] : 'all',
      source: setup.source,
      order: setup.order,
      preferUnseen: setup.preferUnseen,
      limit: setup.limit > 0 ? setup.limit : null,
      shuffleOptions: setup.shuffleOptions,
      instantJudge: setup.instantJudge,
      autoNext: setup.autoNext,
      resume: setup.order === 'sequence' && setup.startFrom === 'resume'
    },
    bankName.value || '练习'
  )
  if (!ok) error.value = practice.error || '无法开始练习：这个范围里没有题目'
}

function pick(key: string) {
  if (!item.value) return
  toggleOption(key, item.value.question.type === 'multiple')
}

function onText(index: number, value: string) {
  setText(index, value)
}

function doSubmit() {
  submit()
}

function doSelf(ok: boolean) {
  selfGrade(ok)
}

function goto(index: number) {
  window.clearTimeout(autoTimer)
  go(index)
}

function goNext() {
  window.clearTimeout(autoTimer)
  next()
}

function goPrev() {
  window.clearTimeout(autoTimer)
  prev()
}

function finish() {
  practice.finished = true
}

function quit() {
  window.clearTimeout(autoTimer)
  exitPractice()
  resetSetup()
}

function favorite() {
  if (!item.value || !practice.config) return
  toggleFavorite(practice.config.bankId, item.value.question.id)
}

watch(
  () => judged.value?.verdict,
  (verdict) => {
    if (!practice.active || practice.finished) return
    if (verdict === 'correct' && practice.config?.autoNext) {
      window.clearTimeout(autoTimer)
      autoTimer = window.setTimeout(() => {
        if (practice.active && !practice.finished) next()
      }, 900)
    }
  }
)
</script>

<template>
  <div class="view">
    <!-- 设置 -->
    <section v-if="!practice.active" class="panel">
      <header class="panel-head">
        <div>
          <h3>刷题练习</h3>
          <p class="muted small">选择范围与节奏，提交后立即看到对错、答案与解析。</p>
        </div>
      </header>

      <div v-if="!state.banks.length">
        <EmptyState title="还没有题库" hint="先导入一份题库，或使用内置示例题库。" action="去导入" @action="router.push('/import')" />
      </div>

      <template v-else>
        <div class="form-grid">
          <label class="field">
            <span>题库</span>
            <select v-model="setup.bankId" class="input">
              <option v-for="b in state.banks" :key="b.id" :value="b.id">{{ b.name }}（{{ b.questions.length }} 题）</option>
            </select>
          </label>

          <div class="field">
            <span>题型</span>
            <div class="chips">
              <button
                v-for="t in bankTypes"
                :key="t.type"
                class="chip toggle"
                :class="{ active: setup.types.includes(t.type) }"
                @click="toggleType(t.type)"
              >
                {{ TYPE_LABEL[t.type] }} {{ t.count }}
              </button>
              <span class="muted small">不选＝全部题型</span>
            </div>
          </div>

          <div class="field">
            <span>题目来源</span>
            <div class="segmented">
              <button :class="{ active: setup.source === 'all' }" @click="setup.source = 'all'">全部题目</button>
              <button :class="{ active: setup.source === 'wrong' }" @click="setup.source = 'wrong'">仅错题（{{ wrongCount }}）</button>
              <button :class="{ active: setup.source === 'favorite' }" @click="setup.source = 'favorite'">仅收藏（{{ favoriteCount }}）</button>
            </div>
          </div>

          <div class="field">
            <span>出题顺序</span>
            <div class="segmented">
              <button :class="{ active: setup.order === 'sequence' }" @click="setup.order = 'sequence'">顺序</button>
              <button :class="{ active: setup.order === 'random' }" @click="setup.order = 'random'">随机</button>
            </div>
          </div>

          <label class="field">
            <span>题量</span>
            <select v-model.number="setup.limit" class="input">
              <option :value="0">全部题目</option>
              <option :value="10">10 题</option>
              <option :value="20">20 题</option>
              <option :value="50">50 题</option>
              <option :value="100">100 题</option>
            </select>
          </label>

          <div class="field">
            <span>练习起点</span>
            <div class="segmented">
              <button :class="{ active: setup.startFrom === 'new' }" :disabled="setup.order === 'random'" @click="setup.startFrom = 'new'">从头开始</button>
              <button :class="{ active: setup.startFrom === 'resume' }" :disabled="setup.order === 'random'" @click="setup.startFrom = 'resume'">继续上次</button>
            </div>
          </div>
        </div>

        <div class="switch-row">
          <label class="check"><input v-model="setup.preferUnseen" type="checkbox" :disabled="setup.order !== 'random'" /> 随机时优先未做过的题</label>
          <label class="check"><input v-model="setup.shuffleOptions" type="checkbox" /> 打乱选项顺序</label>
          <label class="check"><input v-model="setup.instantJudge" type="checkbox" /> 选择后立即判题</label>
          <label class="check"><input v-model="setup.autoNext" type="checkbox" /> 答对后自动下一题</label>
        </div>

        <p v-if="error" class="alert error">{{ error }}</p>
        <div class="row-actions">
          <button class="btn primary" @click="start">开始练习</button>
          <button class="btn ghost" @click="router.push('/import')">导入题库</button>
        </div>
      </template>
    </section>

    <!-- 答题中 -->
    <section v-else-if="!finished" class="practice-run">
      <header class="run-head">
        <div class="run-meta">
          <span class="badge">{{ title }}</span>
          <span class="muted small">{{ bankName }}</span>
          <span class="muted small">用时 {{ formatDuration(elapsed) }}</span>
        </div>
        <div class="run-actions">
          <button class="btn small ghost" @click="quit">退出练习</button>
        </div>
      </header>

      <div class="progress">
        <div class="progress-bar"><span :style="{ width: progress + '%' }"></span></div>
        <span class="muted small">{{ practice.index + 1 }} / {{ practice.items.length }}</span>
      </div>

      <QuestionCard
        v-if="item"
        :question="item.question"
        :options="item.options"
        :keys="ans.keys"
        :texts="ans.texts"
        :judged="judged"
        :editable="!judged"
        :favorited="isFavorite(practice.config!.bankId, item.question.id)"
        :index="practice.index + 1"
        :total="practice.items.length"
        @pick="pick"
        @text="onText"
        @submit="doSubmit"
        @self="doSelf"
        @fav="favorite"
      >
        <template #actions>
          <button class="btn small ghost" :disabled="practice.index === 0" @click="goPrev">上一题</button>
          <button v-if="!judged && canSubmit()" class="btn small primary" @click="doSubmit">提交答案</button>
          <button v-if="!judged && !canSubmit()" class="btn small" disabled>请先作答</button>
          <button class="btn small" @click="goNext">{{ practice.index === practice.items.length - 1 ? '完成练习' : '下一题' }}</button>
          <button class="btn small ghost" @click="finish">结束并查看小结</button>
        </template>
      </QuestionCard>

      <div v-if="practice.items.length > 1" class="jump-strip">
        <button
          v-for="(it, i) in practice.items"
          :key="it.question.id"
          class="jump-dot"
          :class="{ current: i === practice.index, done: practice.answers[it.question.id]?.judged }"
          @click="goto(i)"
        >
          {{ i + 1 }}
        </button>
      </div>
    </section>

    <!-- 小结 -->
    <section v-else class="panel">
      <header class="panel-head">
        <div>
          <h3>练习小结</h3>
          <p class="muted small">{{ title }} · {{ bankName }}</p>
        </div>
        <button class="btn small ghost" @click="quit">回到设置</button>
      </header>
      <div class="tiles">
        <div class="tile"><span class="tile-label">已作答</span><strong>{{ summaryData.answered }}<small>/{{ summaryData.total }}</small></strong></div>
        <div class="tile"><span class="tile-label">答对</span><strong>{{ summaryData.correct }}</strong></div>
        <div class="tile"><span class="tile-label">答错</span><strong>{{ summaryData.wrong }}</strong></div>
        <div class="tile"><span class="tile-label">得分</span><strong>{{ summaryData.score }}<small>/{{ summaryData.fullScore }}</small></strong></div>
      </div>
      <div class="row-actions">
        <button class="btn primary" @click="quit">再练一组</button>
        <button class="btn" @click="router.push('/wrong')">去看错题</button>
        <button class="btn ghost" @click="router.push('/records')">学习记录</button>
      </div>
    </section>
  </div>
</template>
