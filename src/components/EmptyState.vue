<script setup lang="ts">
defineProps<{ title: string; hint?: string; action?: string }>()
const emit = defineEmits<{ (e: 'action'): void }>()
</script>

<template>
  <div class="empty-state">
    <div class="empty-art" aria-hidden="true">
      <svg viewBox="0 0 120 120" width="120" height="120">
        <rect x="18" y="26" width="84" height="70" rx="12" fill="var(--empty-bg)" />
        <rect x="30" y="40" width="42" height="7" rx="3.5" fill="var(--empty-line)" />
        <rect x="30" y="54" width="60" height="7" rx="3.5" fill="var(--empty-line)" />
        <rect x="30" y="68" width="34" height="7" rx="3.5" fill="var(--empty-line)" />
        <circle cx="86" cy="76" r="16" fill="var(--accent)" opacity="0.18" />
        <path d="M80 76l4 4 8-9" stroke="var(--accent)" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </div>
    <h3>{{ title }}</h3>
    <p v-if="hint">{{ hint }}</p>
    <button v-if="action" class="btn primary" @click="emit('action')">{{ action }}</button>
  </div>
</template>
