<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { activeBank, setActiveBank, state, stats } from './store'

const route = useRoute()
const open = ref(false)
const bank = computed(() => activeBank())
const title = computed(() => (route.meta.title as string) ?? 'Shiroha Quiz Web')

const nav = [
  { to: '/', label: '首页', icon: '⌂' },
  { to: '/banks', label: '题库管理', icon: '▤' },
  { to: '/import', label: '导入题库', icon: '⇪' },
  { to: '/library', label: '题库库', icon: '⌸' },
  { to: '/practice', label: '刷题练习', icon: '✎' },
  { to: '/exam', label: '模拟考试', icon: '⏱' },
  { to: '/wrong', label: '错题本', icon: '✗', badge: () => stats.value.wrongCount },
  { to: '/favorites', label: '收藏夹', icon: '★', badge: () => state.favorites.length },
  { to: '/records', label: '学习记录', icon: '☰' },
  { to: '/stats', label: '学习统计', icon: '◔' },
  { to: '/settings', label: '设置与备份', icon: '⚙' }
]

watch(
  () => state.settings.theme,
  (theme) => {
    document.documentElement.dataset.theme = theme
  }
)

watch(
  () => route.fullPath,
  () => {
    open.value = false
  }
)

function changeBank(event: Event) {
  const id = (event.target as HTMLSelectElement).value
  if (id) setActiveBank(id)
}
</script>

<template>
  <div class="app" :class="{ 'nav-open': open }">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">S</div>
        <div class="brand-text">
          <strong>Shiroha Quiz</strong>
          <span>Web 重制版</span>
        </div>
      </div>

      <nav class="nav">
        <RouterLink v-for="item in nav" :key="item.to" :to="item.to" class="nav-item">
          <span class="nav-icon">{{ item.icon }}</span>
          <span class="nav-label">{{ item.label }}</span>
          <span v-if="item.badge && item.badge()" class="nav-badge">{{ item.badge() }}</span>
        </RouterLink>
      </nav>

      <div class="sidebar-foot">
        <div class="foot-note">数据保存在本机浏览器</div>
        <div class="foot-note small">题库 {{ state.banks.length }} 套 · 题目 {{ state.banks.reduce((s, b) => s + b.questions.length, 0) }}</div>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <button class="menu-btn" aria-label="菜单" @click="open = !open">☰</button>
        <div class="topbar-title">
          <span class="crumb">Shiroha Quiz</span>
          <h1>{{ title }}</h1>
        </div>
        <div class="topbar-actions">
          <label class="bank-picker">
            <span>当前题库</span>
            <select :value="bank?.id ?? ''" @change="changeBank">
              <option v-if="!state.banks.length" value="">（暂无题库）</option>
              <option v-for="b in state.banks" :key="b.id" :value="b.id">{{ b.name }}（{{ b.questions.length }}）</option>
            </select>
          </label>
          <RouterLink class="btn primary small" to="/practice">开始刷题</RouterLink>
        </div>
      </header>

      <main class="content">
        <RouterView />
      </main>
    </div>

    <div class="nav-mask" @click="open = false"></div>
  </div>
</template>
