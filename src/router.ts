import { createRouter, createWebHashHistory } from 'vue-router';
import { ui } from '@/lib/state';

const routes = [
  { path: '/', name: 'home', component: () => import('./views/HomeView.vue') },
  { path: '/bank', name: 'bank', component: () => import('./views/BankView.vue') },
  { path: '/practice', name: 'practice', component: () => import('./views/PracticeView.vue') },
  { path: '/builder', name: 'builder', component: () => import('./views/BuilderView.vue') },
  { path: '/saved', name: 'saved', component: () => import('./views/SavedView.vue') },
  { path: '/insights', name: 'insights', component: () => import('./views/InsightsView.vue') },
  { path: '/create', name: 'create', component: () => import('./views/CreateView.vue') },
  { path: '/account', name: 'account', component: () => import('./views/AccountView.vue') },
  { path: '/dashboard', name: 'dashboard', component: () => import('./views/DashboardView.vue') },
  { path: '/questions', name: 'questions', component: () => import('./views/QuestionsView.vue') },
  { path: '/answers', name: 'answers', component: () => import('./views/AnswersView.vue') },
  { path: '/lessons', name: 'lessons', component: () => import('./views/LessonsView.vue') },
  { path: '/lessons/new', name: 'lesson-new', component: () => import('./views/LessonEditorView.vue') },
  { path: '/lessons/:id', name: 'lesson-edit', component: () => import('./views/LessonEditorView.vue') },
  { path: '/tools', name: 'tools', component: () => import('./views/ToolsView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

export const ROUTES = routes.map(r => r.name as string).filter(Boolean);

export const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

router.afterEach(to => {
  ui.route = String(to.name || 'home');
  ui.sidebarOpen = false;
});

export function go(name: string): void {
  void router.push({ name });
}
