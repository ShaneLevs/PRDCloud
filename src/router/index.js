import { createRouter, createWebHistory } from 'vue-router';
import Home from '../views/Home.vue';
import Detail from '../views/Detail.vue';

const routes = [
  {
    path: '/',
    name: 'Root',
    component: Home,
    beforeEnter: async (to, from, next) => {
      try {
        const res = await fetch('/api/workspaces');
        const workspaces = await res.json();
        if (workspaces.length > 0) {
          return next(`/ws/${encodeURIComponent(workspaces[0])}`);
        }
      } catch {}
      next();
    }
  },
  {
    path: '/admin',
    name: 'Admin',
    component: () => import('../views/Admin.vue')
  },
  {
    path: '/admin/preview',
    name: 'AdminPreview',
    component: () => import('../views/AdminPreview.vue')
  },
  {
    path: '/ws/:workspace',
    name: 'Home',
    component: Home
  },
  {
    path: '/ws/:workspace/view/:path(.*)',
    name: 'Detail',
    component: Detail
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

export default router;
