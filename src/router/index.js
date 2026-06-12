import { createRouter, createWebHistory } from 'vue-router';
import Home from '../views/Home.vue';
import Detail from '../views/Detail.vue';
import PathError from '../views/PathError.vue';

const routes = [
  {
    path: '/',
    name: 'Root',
    component: PathError
  },
  {
    path: '/ws',
    name: 'WorkspaceEmpty',
    component: PathError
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
