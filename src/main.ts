import { createApp } from 'vue'
import 'katex/dist/katex.min.css'
import './styles.css'
import App from './App.vue'
import { router } from './router'
import { STORAGE_KEY, seedDemoIfEmpty, state, persistNow } from './store'
import { DEMO_BANKS } from './data/demo'

function boot() {
  if (!localStorage.getItem(STORAGE_KEY)) {
    seedDemoIfEmpty(DEMO_BANKS.map((b) => ({ ...b, questions: b.questions.map((q) => ({ ...q })) })))
  }
  const savedTheme = state.settings.theme
  document.documentElement.dataset.theme = savedTheme
  persistNow()
}

boot()

createApp(App).use(router).mount('#app')
