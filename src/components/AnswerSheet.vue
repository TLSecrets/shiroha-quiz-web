<script setup lang="ts">
import { computed } from 'vue'
import type { ExamItem } from '../store/exam'

const props = defineProps<{
  items: ExamItem[]
  index: number
  answers: Record<string, { keys: string[]; texts: string[] }>
}>()
const emit = defineEmits<{ (e: 'jump', index: number): void }>()

const cells = computed(() =>
  props.items.map((item, i) => {
    const ans = props.answers[item.question.id]
    const answered = ans
      ? item.question.type === 'blank' || item.question.type === 'short'
        ? ans.texts.some((t) => t.trim())
        : ans.keys.length > 0
      : false
    return { i, no: i + 1, answered, current: i === props.index }
  })
)
</script>

<template>
  <div class="answer-sheet">
    <div class="sheet-title">答题卡 <span>{{ cells.filter((c) => c.answered).length }} / {{ cells.length }}</span></div>
    <div class="sheet-grid">
      <button
        v-for="cell in cells"
        :key="cell.i"
        class="sheet-cell"
        :class="{ answered: cell.answered, current: cell.current }"
        @click="emit('jump', cell.i)"
      >
        {{ cell.no }}
      </button>
    </div>
  </div>
</template>
