<script setup lang="ts">
import { computed } from 'vue'
import type { Judged, QOption, Question } from '../types'
import { TYPE_LABEL } from '../types'
import { packImageUrl, renderRich } from '../utils/text'

const props = defineProps<{
  question: Question
  options: QOption[]
  keys: string[]
  texts: string[]
  judged?: Judged | null
  editable: boolean
  favorited?: boolean
  index?: number
  total?: number
}>()

const emit = defineEmits<{
  (e: 'pick', key: string): void
  (e: 'text', index: number, value: string): void
  (e: 'submit'): void
  (e: 'self', ok: boolean): void
  (e: 'fav'): void
}>()

const q = computed(() => props.question)
const multiple = computed(() => q.value.type === 'multiple')
const judged = computed(() => props.judged ?? null)
const showAnswer = computed(() => !!judged.value && judged.value.verdict !== 'ungraded')

const answerText = computed(() => {
  if (q.value.type === 'judge') {
    return q.value.answer.map((k) => (k === 'A' ? '正确' : '错误')).join(' / ')
  }
  if (q.value.type === 'single' || q.value.type === 'multiple') {
    return q.value.answer
      .map((k) => {
        const opt = q.value.options.find((o) => o.key === k)
        return opt ? k + '. ' + opt.text : k
      })
      .join('　')
  }
  return q.value.answer.join('；')
})

const blankCount = computed(() => Math.max(1, q.value.answer.length))

/** 题图：题库包内的相对路径（images/xxx.png），以站点 base 解析 */
const imageSrc = computed(() => packImageUrl(q.value.image))

function optionState(key: string) {
  const isPicked = props.keys.includes(key)
  const isAnswer = showAnswer.value && q.value.answer.includes(key)
  return {
    picked: isPicked,
    correct: isAnswer,
    wrong: showAnswer.value && isPicked && !isAnswer
  }
}

const verdictText = computed(() => {
  if (!judged.value) return ''
  if (judged.value.verdict === 'correct') return '回答正确'
  if (judged.value.verdict === 'partial') return q.value.type === 'multiple' ? '少选，不得分' : '部分正确，未得分'
  if (judged.value.verdict === 'wrong') return '回答错误'
  return '待自评'
})

function blankInput(event: Event, i: number) {
  emit('text', i, (event.target as HTMLInputElement).value)
}
</script>

<template>
  <article class="question-card">
    <header class="q-head">
      <div class="q-head-left">
        <span class="tag" :class="'tag-' + q.type">{{ TYPE_LABEL[q.type] }}</span>
        <span class="q-score">{{ judged?.fullScore ?? q.score }} 分</span>
        <span v-if="q.category" class="q-cat">{{ q.category }}</span>
      </div>
      <div class="q-head-right">
        <span v-if="index && total" class="q-index">{{ index }} / {{ total }}</span>
        <button class="icon-btn" :class="{ active: favorited }" :title="favorited ? '取消收藏' : '收藏本题'" @click="emit('fav')">
          {{ favorited ? '★' : '☆' }}
        </button>
      </div>
    </header>

    <div class="q-stem" v-html="renderRich(q.stem)"></div>

    <figure v-if="imageSrc" class="q-figure">
      <img :src="imageSrc" alt="原题配图" loading="lazy" />
    </figure>

    <!-- 选择题 / 判断题 -->
    <div v-if="q.type !== 'blank' && q.type !== 'short'" class="options" :class="{ multiple }">
      <button
        v-for="opt in options"
        :key="opt.key"
        class="option"
        :class="optionState(opt.key)"
        :disabled="!editable"
        @click="emit('pick', opt.key)"
      >
        <span class="option-key">{{ opt.key }}</span>
        <span class="option-body" v-html="renderRich(opt.text)"></span>
        <span v-if="optionState(opt.key).correct" class="option-mark ok">✓</span>
        <span v-else-if="optionState(opt.key).wrong" class="option-mark bad">✗</span>
        <span v-else class="option-mark ghost"></span>
      </button>
    </div>

    <!-- 填空题 -->
    <div v-else-if="q.type === 'blank'" class="blank-list">
      <label v-for="i in blankCount" :key="i" class="blank-row">
        <span class="blank-no">第 {{ i }} 空</span>
        <input
          class="blank-input"
          :value="texts[i - 1] ?? ''"
          :disabled="!editable"
          placeholder="填写答案"
          @input="blankInput($event, i - 1)"
        />
        <span v-if="showAnswer" class="blank-answer">标准答案：{{ q.answer[i - 1] ?? '—' }}</span>
      </label>
    </div>

    <!-- 简答题 -->
    <div v-else class="short-box">
      <textarea
        class="short-input"
        :value="texts[0] ?? ''"
        :disabled="!editable"
        rows="4"
        placeholder="写下你的答案，提交后对照参考答案自评"
        @input="blankInput($event, 0)"
      ></textarea>
      <div v-if="showAnswer" class="short-answer">
        <div class="label">参考答案</div>
        <div class="value" v-html="renderRich(q.answer[0] ?? '')"></div>
      </div>
    </div>

    <section v-if="showAnswer" class="result-panel" :class="judged?.verdict">
      <div class="result-head">
        <span class="result-badge" :class="judged?.verdict">{{ verdictText }}</span>
        <span class="result-score">{{ judged?.score }} / {{ judged?.fullScore }} 分</span>
      </div>
      <div class="result-answer">
        <span class="label">正确答案</span>
        <span class="value" v-html="renderRich(answerText)"></span>
      </div>
      <div v-if="q.analysis" class="result-analysis">
        <span class="label">解析</span>
        <span class="value" v-html="renderRich(q.analysis)"></span>
      </div>
      <div v-else class="result-analysis muted">
        <span class="label">解析</span>
        <span class="value">本题暂无解析</span>
      </div>
    </section>

    <section v-else-if="judged && judged.verdict === 'ungraded'" class="result-panel ungraded">
      <div class="result-head">
        <span class="result-badge ungraded">简答题待自评</span>
      </div>
      <div class="result-answer">
        <span class="label">参考答案</span>
        <span class="value" v-html="renderRich(q.answer[0] ?? '')"></span>
      </div>
      <div class="self-grade">
        <span>对照参考答案：</span>
        <button class="btn small" @click="emit('self', true)">我答对了</button>
        <button class="btn small ghost" @click="emit('self', false)">我答错了</button>
      </div>
    </section>

    <footer class="q-actions">
      <slot name="actions"></slot>
    </footer>
  </article>
</template>
