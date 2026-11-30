import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'
import BanksView from './views/BanksView.vue'
import ImportView from './views/ImportView.vue'
import LibraryView from './views/LibraryView.vue'
import PracticeView from './views/PracticeView.vue'
import ExamView from './views/ExamView.vue'
import WrongbookView from './views/WrongbookView.vue'
import FavoritesView from './views/FavoritesView.vue'
import RecordsView from './views/RecordsView.vue'
import StatsView from './views/StatsView.vue'
import SettingsView from './views/SettingsView.vue'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView, meta: { title: '首页' } },
    { path: '/banks', name: 'banks', component: BanksView, meta: { title: '题库管理' } },
    { path: '/import', name: 'import', component: ImportView, meta: { title: '导入题库' } },
    { path: '/library', name: 'library', component: LibraryView, meta: { title: '题库库' } },
    { path: '/practice', name: 'practice', component: PracticeView, meta: { title: '刷题练习' } },
    { path: '/exam', name: 'exam', component: ExamView, meta: { title: '模拟考试' } },
    { path: '/wrong', name: 'wrong', component: WrongbookView, meta: { title: '错题本' } },
    { path: '/favorites', name: 'favorites', component: FavoritesView, meta: { title: '收藏夹' } },
    { path: '/records', name: 'records', component: RecordsView, meta: { title: '学习记录' } },
    { path: '/stats', name: 'stats', component: StatsView, meta: { title: '学习统计' } },
    { path: '/settings', name: 'settings', component: SettingsView, meta: { title: '设置与备份' } }
  ],
  scrollBehavior: () => ({ top: 0 })
})
