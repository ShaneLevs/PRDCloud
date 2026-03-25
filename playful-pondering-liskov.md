# 文档与原型分享服务实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 搭建一个内网文档/原型分享服务，支持 Markdown 预览（含 Mermaid）和 HTML 原型展示，可并排查看。

**Architecture:** 前后端分离架构。后端 Express 提供 API 和静态文件服务；前端 Vue3 + Vite 提供界面，marked 渲染 Markdown，mermaid 渲染图表。

**Tech Stack:** Node.js + Express + Vue 3 + Vite + Element Plus + marked + mermaid

---

## 文件结构设计

```
doc-share-service/
├── server/                      # 后端服务
│   ├── index.js                # Express 入口，端口 3000
│   ├── routes/
│   │   └── requests.js         # API 路由：列表、详情、原型文件
│   ├── services/
│   │   └── fileScanner.js      # 文件扫描：读取 data/ 目录结构
│   └── package.json
├── client/                      # 前端 Vue3
│   ├── src/
│   │   ├── views/
│   │   │   ├── Home.vue        # 需求列表页
│   │   │   └── Detail.vue      # 需求详情页（Tab 切换 + 并排）
│   │   ├── components/
│   │   │   ├── MarkdownViewer.vue   # Markdown + Mermaid 渲染
│   │   │   ├── PrototypeViewer.vue  # iframe 原型展示
│   │   │   └── RequestCard.vue      # 需求卡片组件
│   │   ├── router/
│   │   │   └── index.js        # vue-router 配置
│   │   ├── api/
│   │   │   └── requests.js     # 前端 API 调用封装
│   │   ├── App.vue
│   │   └── main.js
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── data/                        # 需求文件存放（gitignore）
│   └── 示例需求/               # 示例用于测试
│       ├── 需求文档.md
│       └── 原型/
│           └── index.html
└── package.json                 # 根目录 scripts
```

---

## 美学设计方向

**风格：精致极简主义（Refined Minimalism）**

- **主色调**：浅灰白背景 (#FAFAFA) + 深色文字 (#1a1a1a) + 靛蓝强调 (#4F46E5)
- **字体**：系统字体栈，追求极致阅读体验
- **布局**：大量留白，清晰的信息层级
- **动效**：微妙的过渡动画，不喧宾夺主
- **组件**：简洁的卡片设计，柔和的阴影

---

## 后端 API 设计

```javascript
// GET /api/requests
// 返回所有需求列表
[
  {
    "id": "文件夹名",
    "name": "文件夹名",
    "hasDoc": true,
    "hasPrototype": true,
    "updateTime": "2024-01-15T10:30:00Z",
    "docList": ["需求文档.md"]
  }
]

// GET /api/requests/:id
// 返回单个需求详情
{
  "id": "文件夹名",
  "name": "文件夹名",
  "docList": [{"name": "需求文档.md", "content": "# markdown内容"}],
  "prototypePath": "/原型/index.html",
  "hasPrototype": true
}

// GET /api/prototype/:id/*
// 代理返回原型文件夹下的静态文件
```

---

## 任务分解

### Task 1: 初始化项目结构

**Files:**
- Create: `package.json` (根目录)
- Create: `server/package.json`
- Create: `client/package.json`
- Create: `.gitignore`

- [ ] **Step 1: 创建根目录 package.json**

```json
{
  "name": "doc-share-service",
  "version": "1.0.0",
  "description": "文档与原型分享服务",
  "scripts": {
    "dev": "concurrently \"npm run server\" \"npm run client\"",
    "server": "cd server && npm run dev",
    "client": "cd client && npm run dev",
    "build": "cd client && npm run build",
    "start": "cd server && npm start"
  },
  "devDependencies": {
    "concurrently": "^8.2.0"
  }
}
```

- [ ] **Step 2: 创建 server/package.json**

```json
{
  "name": "doc-share-server",
  "version": "1.0.0",
  "main": "index.js",
  "scripts": {
    "dev": "nodemon index.js",
    "start": "node index.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "cors": "^2.8.5"
  },
  "devDependencies": {
    "nodemon": "^3.0.1"
  }
}
```

- [ ] **Step 3: 创建 client/package.json**

```json
{
  "name": "doc-share-client",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "vue": "^3.3.4",
    "vue-router": "^4.2.4",
    "element-plus": "^2.3.14",
    "marked": "^9.0.0",
    "mermaid": "^10.6.0",
    "@element-plus/icons-vue": "^2.1.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^4.3.4",
    "vite": "^4.4.9"
  }
}
```

- [ ] **Step 4: 创建 .gitignore**

```
node_modules/
dist/
data/*
!data/.gitkeep
*.log
.DS_Store
```

- [ ] **Step 5: 创建目录结构**

```bash
mkdir -p server/routes server/services client/src/views client/src/components client/src/router client/src/api
```

---

### Task 2: 实现后端文件扫描服务

**Files:**
- Create: `server/services/fileScanner.js`

- [ ] **Step 1: 编写 fileScanner.js**

```javascript
import fs from 'fs/promises';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), '..', 'data');

/**
 * 扫描所有需求文件夹
 */
export async function scanRequests() {
  try {
    const entries = await fs.readdir(DATA_DIR, { withFileTypes: true });
    const folders = entries.filter(e => e.isDirectory());

    const requests = await Promise.all(
      folders.map(async (folder) => {
        const folderPath = path.join(DATA_DIR, folder.name);
        const stats = await fs.stat(folderPath);

        // 检查是否有 markdown 文件
        const files = await fs.readdir(folderPath);
        const mdFiles = files.filter(f => f.endsWith('.md'));

        // 检查是否有原型文件夹
        const prototypePath = path.join(folderPath, '原型');
        let hasPrototype = false;
        try {
          const prototypeStat = await fs.stat(prototypePath);
          hasPrototype = prototypeStat.isDirectory();
        } catch {
          hasPrototype = false;
        }

        return {
          id: folder.name,
          name: folder.name,
          hasDoc: mdFiles.length > 0,
          hasPrototype,
          updateTime: stats.mtime,
          docList: mdFiles
        };
      })
    );

    // 按更新时间倒序
    return requests.sort((a, b) => new Date(b.updateTime) - new Date(a.updateTime));
  } catch (error) {
    console.error('扫描需求失败:', error);
    return [];
  }
}

/**
 * 获取单个需求详情
 */
export async function getRequestDetail(id) {
  const folderPath = path.join(DATA_DIR, id);

  try {
    const files = await fs.readdir(folderPath);

    // 读取所有 markdown 文件
    const mdFiles = files.filter(f => f.endsWith('.md'));
    const docList = await Promise.all(
      mdFiles.map(async (filename) => {
        const content = await fs.readFile(
          path.join(folderPath, filename),
          'utf-8'
        );
        return { name: filename, content };
      })
    );

    // 检查原型
    const prototypePath = path.join(folderPath, '原型');
    let hasPrototype = false;
    let prototypeIndex = null;
    try {
      const prototypeStat = await fs.stat(prototypePath);
      hasPrototype = prototypeStat.isDirectory();

      if (hasPrototype) {
        // 检查 index.html 是否存在
        const indexPath = path.join(prototypePath, 'index.html');
        await fs.access(indexPath);
        prototypeIndex = '/原型/index.html';
      }
    } catch {
      hasPrototype = false;
    }

    return {
      id,
      name: id,
      docList,
      prototypePath: prototypeIndex,
      hasPrototype
    };
  } catch (error) {
    throw new Error(`需求 ${id} 不存在`);
  }
}

/**
 * 获取原型文件路径
 */
export function getPrototypeFilePath(requestId, filePath) {
  return path.join(DATA_DIR, requestId, '原型', filePath);
}
```

---

### Task 3: 实现后端 API 路由

**Files:**
- Create: `server/routes/requests.js`
- Create: `server/index.js`

- [ ] **Step 1: 编写 routes/requests.js**

```javascript
import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { scanRequests, getRequestDetail, getPrototypeFilePath } from '../services/fileScanner.js';

const router = express.Router();

// GET /api/requests - 获取所有需求列表
router.get('/', async (req, res) => {
  try {
    const requests = await scanRequests();
    res.json(requests);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/requests/:id - 获取单个需求详情
router.get('/:id', async (req, res) => {
  try {
    const detail = await getRequestDetail(req.params.id);
    res.json(detail);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

// GET /api/prototype/:id/* - 获取原型文件
router.get('/prototype/:id/*', async (req, res) => {
  try {
    const filePath = req.params[0] || 'index.html';
    const fullPath = getPrototypeFilePath(req.params.id, filePath);

    // 安全检查：确保路径在原型文件夹内
    const resolvedPath = path.resolve(fullPath);
    const prototypeBase = path.resolve(process.cwd(), '..', 'data', req.params.id, '原型');

    if (!resolvedPath.startsWith(prototypeBase)) {
      return res.status(403).json({ error: '禁止访问' });
    }

    const content = await fs.readFile(fullPath);

    // 根据文件扩展名设置 Content-Type
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml'
    };

    res.set('Content-Type', mimeTypes[ext] || 'application/octet-stream');
    res.send(content);
  } catch (error) {
    res.status(404).json({ error: '文件不存在' });
  }
});

export default router;
```

- [ ] **Step 2: 编写 server/index.js**

```javascript
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import requestRoutes from './routes/requests.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// API 路由
app.use('/api/requests', requestRoutes);

// 生产环境：提供静态文件
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '..', 'client', 'dist')));

  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'client', 'dist', 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`服务运行在 http://localhost:${PORT}`);
});
```

---

### Task 4: 初始化前端项目

**Files:**
- Create: `client/index.html`
- Create: `client/vite.config.js`
- Create: `client/src/main.js`
- Create: `client/src/App.vue`

- [ ] **Step 1: 编写 index.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>文档与原型分享</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

- [ ] **Step 2: 编写 vite.config.js**

```javascript
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist'
  }
});
```

- [ ] **Step 3: 编写 main.js**

```javascript
import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';

import App from './App.vue';
import router from './router';

const app = createApp(App);

// 注册所有图标
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component);
}

app.use(ElementPlus);
app.use(router);
app.mount('#app');
```

- [ ] **Step 4: 编写 App.vue**

```vue
<template>
  <div class="app">
    <router-view />
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  background-color: #fafafa;
  color: #1a1a1a;
  line-height: 1.6;
}

.app {
  min-height: 100vh;
}
</style>
```

---

### Task 5: 实现前端路由

**Files:**
- Create: `client/src/router/index.js`

- [ ] **Step 1: 编写 router/index.js**

```javascript
import { createRouter, createWebHistory } from 'vue-router';
import Home from '../views/Home.vue';
import Detail from '../views/Detail.vue';

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home
  },
  {
    path: '/view/:id',
    name: 'Detail',
    component: Detail
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

export default router;
```

---

### Task 6: 实现前端 API 封装

**Files:**
- Create: `client/src/api/requests.js`

- [ ] **Step 1: 编写 api/requests.js**

```javascript
const API_BASE = '/api';

export async function getRequests() {
  const res = await fetch(`${API_BASE}/requests`);
  if (!res.ok) throw new Error('获取需求列表失败');
  return res.json();
}

export async function getRequestDetail(id) {
  const res = await fetch(`${API_BASE}/requests/${id}`);
  if (!res.ok) throw new Error('获取需求详情失败');
  return res.json();
}
```

---

### Task 7: 实现需求列表页（Home.vue）

**Files:**
- Create: `client/src/views/Home.vue`

- [ ] **Step 1: 编写 Home.vue**

```vue
<template>
  <div class="home">
    <header class="header">
      <div class="container">
        <h1 class="title">
          <el-icon><Document /></el-icon>
          需求文档中心
        </h1>
        <p class="subtitle">团队文档与原型共享平台</p>
      </div>
    </header>

    <main class="main">
      <div class="container">
        <div v-if="loading" class="loading">
          <el-skeleton :rows="3" animated />
        </div>

        <div v-else-if="requests.length === 0" class="empty">
          <el-empty description="暂无需求文档" />
          <p class="hint">将需求文件夹放入 data/ 目录即可显示</p>
        </div>

        <div v-else class="request-grid">
          <div
            v-for="req in requests"
            :key="req.id"
            class="request-card"
            @click="goToDetail(req.id)"
          >
            <div class="card-header">
              <h3 class="card-title">{{ req.name }}</h3>
              <span class="update-time">{{ formatTime(req.updateTime) }}</span>
            </div>

            <div class="card-body">
              <div class="tags">
                <el-tag v-if="req.hasDoc" type="primary" size="small">
                  <el-icon><Document /></el-icon>
                  文档
                </el-tag>
                <el-tag v-if="req.hasPrototype" type="success" size="small">
                  <el-icon><Monitor /></el-icon>
                  原型
                </el-tag>
              </div>
              <p class="doc-count" v-if="req.docList.length > 0">
                {{ req.docList.length }} 个文档
              </p>
            </div>

            <div class="card-arrow">
              <el-icon><ArrowRight /></el-icon>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { Document, Monitor, ArrowRight } from '@element-plus/icons-vue';
import { getRequests } from '../api/requests.js';

const router = useRouter();
const requests = ref([]);
const loading = ref(true);

onMounted(async () => {
  try {
    requests.value = await getRequests();
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
});

function goToDetail(id) {
  router.push(`/view/${id}`);
}

function formatTime(time) {
  const date = new Date(time);
  return date.toLocaleDateString('zh-CN');
}
</script>

<style scoped>
.home {
  min-height: 100vh;
  background: linear-gradient(135deg, #fafafa 0%, #f0f0f5 100%);
}

.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
}

.header {
  padding: 60px 0 40px;
  text-align: center;
}

.title {
  font-size: 32px;
  font-weight: 600;
  color: #1a1a1a;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.subtitle {
  font-size: 16px;
  color: #666;
}

.main {
  padding-bottom: 60px;
}

.loading {
  padding: 40px;
}

.empty {
  text-align: center;
  padding: 80px 0;
}

.hint {
  color: #999;
  margin-top: 16px;
}

.request-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 20px;
}

.request-card {
  background: white;
  border-radius: 12px;
  padding: 24px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
  cursor: pointer;
  transition: all 0.3s ease;
  position: relative;
  overflow: hidden;
}

.request-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
}

.request-card::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: #4f46e5;
  opacity: 0;
  transition: opacity 0.3s;
}

.request-card:hover::before {
  opacity: 1;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
}

.card-title {
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
  line-height: 1.4;
  flex: 1;
}

.update-time {
  font-size: 13px;
  color: #999;
  white-space: nowrap;
  margin-left: 12px;
}

.card-body {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.tags {
  display: flex;
  gap: 8px;
}

.tags :deep(.el-tag) {
  display: flex;
  align-items: center;
  gap: 4px;
}

.doc-count {
  font-size: 13px;
  color: #999;
}

.card-arrow {
  position: absolute;
  right: 16px;
  bottom: 16px;
  color: #ccc;
  transition: all 0.3s;
}

.request-card:hover .card-arrow {
  color: #4f46e5;
  transform: translateX(4px);
}
</style>
```

---

### Task 8: 实现 Markdown 渲染组件

**Files:**
- Create: `client/src/components/MarkdownViewer.vue`

- [ ] **Step 1: 编写 MarkdownViewer.vue**

```vue
<template>
  <div ref="contentRef" class="markdown-viewer" v-html="renderedContent"></div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { marked } from 'marked';
import mermaid from 'mermaid';

const props = defineProps({
  content: {
    type: String,
    default: ''
  }
});

const contentRef = ref(null);

// 配置 marked
marked.setOptions({
  breaks: true,
  gfm: true
});

const renderedContent = computed(() => {
  return marked.parse(props.content || '');
});

// 渲染 mermaid 图表
watch(() => props.content, async () => {
  await nextTick();

  mermaid.initialize({
    startOnLoad: false,
    theme: 'default',
    securityLevel: 'loose'
  });

  // 查找所有 mermaid 代码块并渲染
  const mermaidBlocks = contentRef.value?.querySelectorAll('pre code.language-mermaid');
  if (mermaidBlocks) {
    mermaidBlocks.forEach((block, index) => {
      const graphDefinition = block.textContent;
      const id = `mermaid-${Date.now()}-${index}`;

      mermaid.render(id, graphDefinition).then(({ svg }) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'mermaid-diagram';
        wrapper.innerHTML = svg;
        block.parentElement.replaceWith(wrapper);
      }).catch(err => {
        console.error('Mermaid 渲染失败:', err);
      });
    });
  }
}, { immediate: true });
</script>

<style scoped>
.markdown-viewer {
  max-width: 800px;
  margin: 0 auto;
  padding: 32px;
  background: white;
  border-radius: 8px;
  min-height: 100%;
}

.markdown-viewer :deep(h1) {
  font-size: 28px;
  font-weight: 600;
  margin: 0 0 24px 0;
  padding-bottom: 16px;
  border-bottom: 1px solid #eee;
}

.markdown-viewer :deep(h2) {
  font-size: 22px;
  font-weight: 600;
  margin: 32px 0 16px 0;
}

.markdown-viewer :deep(h3) {
  font-size: 18px;
  font-weight: 600;
  margin: 24px 0 12px 0;
}

.markdown-viewer :deep(p) {
  margin: 12px 0;
  line-height: 1.8;
  color: #333;
}

.markdown-viewer :deep(ul),
.markdown-viewer :deep(ol) {
  margin: 12px 0;
  padding-left: 24px;
}

.markdown-viewer :deep(li) {
  margin: 8px 0;
  line-height: 1.6;
}

.markdown-viewer :deep(code) {
  background: #f5f5f5;
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'Monaco', 'Consolas', monospace;
  font-size: 14px;
}

.markdown-viewer :deep(pre) {
  background: #f8f9fa;
  padding: 16px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 16px 0;
}

.markdown-viewer :deep(pre code) {
  background: none;
  padding: 0;
}

.markdown-viewer :deep(blockquote) {
  border-left: 4px solid #4f46e5;
  padding-left: 16px;
  margin: 16px 0;
  color: #666;
}

.markdown-viewer :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 16px 0;
}

.markdown-viewer :deep(th),
.markdown-viewer :deep(td) {
  border: 1px solid #e0e0e0;
  padding: 12px;
  text-align: left;
}

.markdown-viewer :deep(th) {
  background: #f8f9fa;
  font-weight: 600;
}

.markdown-viewer :deep(.mermaid-diagram) {
  text-align: center;
  margin: 24px 0;
}

.markdown-viewer :deep(.mermaid-diagram svg) {
  max-width: 100%;
}

.markdown-viewer :deep(a) {
  color: #4f46e5;
  text-decoration: none;
}

.markdown-viewer :deep(a:hover) {
  text-decoration: underline;
}
</style>
```

---

### Task 9: 实现原型展示组件

**Files:**
- Create: `client/src/components/PrototypeViewer.vue`

- [ ] **Step 1: 编写 PrototypeViewer.vue**

```vue
<template>
  <div class="prototype-viewer">
    <iframe
      v-if="src"
      :src="src"
      frameborder="0"
      class="prototype-frame"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
    ></iframe>
    <div v-else class="no-prototype">
      <el-empty description="暂无原型" />
    </div>
  </div>
</template>

<script setup>
defineProps({
  src: {
    type: String,
    default: ''
  }
});
</script>

<style scoped>
.prototype-viewer {
  width: 100%;
  height: 100%;
  background: #f5f5f5;
}

.prototype-frame {
  width: 100%;
  height: 100%;
  border: none;
  background: white;
}

.no-prototype {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}
</style>
```

---

### Task 10: 实现详情页（Detail.vue）

**Files:**
- Create: `client/src/views/Detail.vue`

- [ ] **Step 1: 编写 Detail.vue**

```vue
<template>
  <div class="detail">
    <!-- 顶部导航 -->
    <header class="header">
      <div class="header-left">
        <el-button
          :icon="ArrowLeft"
          text
          @click="goBack"
          class="back-btn"
        >
          返回
        </el-button>
        <h1 class="title">{{ request?.name }}</h1>
      </div>

      <!-- 文档切换（如果有多个） -->
      <div class="doc-switch" v-if="request?.docList?.length > 1">
        <el-select v-model="currentDocIndex" size="small" style="width: 180px">
          <el-option
            v-for="(doc, index) in request.docList"
            :key="index"
            :label="doc.name"
            :value="index"
          />
        </el-select>
      </div>
    </header>

    <!-- 内容区域 -->
    <main class="content" :class="{ 'split-mode': viewMode === 'split' }">
      <!-- 文档区域 -->
      <div
        class="doc-panel"
        :class="{ 'hidden': viewMode === 'prototype' }"
        :style="{ width: viewMode === 'split' ? '50%' : '100%' }"
      >
        <div class="panel-content">
          <MarkdownViewer
            v-if="currentDoc"
            :content="currentDoc.content"
          />
          <el-empty v-else description="暂无文档" />
        </div>
      </div>

      <!-- 原型区域 -->
      <div
        class="prototype-panel"
        :class="{ 'hidden': viewMode === 'doc' }"
        :style="{ width: viewMode === 'split' ? '50%' : '100%' }"
      >
        <PrototypeViewer
          v-if="request?.prototypePath && viewMode !== 'doc'"
          :src="prototypeUrl"
        />
        <el-empty v-else-if="viewMode !== 'doc'" description="暂无原型" />
      </div>

      <!-- 分割线（并排模式） -->
      <div v-if="viewMode === 'split'" class="splitter"></div>
    </main>

    <!-- 底部 Tab 切换 -->
    <footer class="footer">
      <div class="tab-bar">
        <button
          class="tab-btn"
          :class="{ active: viewMode === 'doc' }"
          @click="viewMode = 'doc'"
        >
          <el-icon><Document /></el-icon>
          <span>需求文档</span>
        </button>

        <button
          class="tab-btn"
          :class="{ active: viewMode === 'split' }"
          @click="viewMode = 'split'"
        >
          <el-icon><Split /></el-icon>
          <span>并排查看</span>
        </button>

        <button
          class="tab-btn"
          :class="{ active: viewMode === 'prototype' }"
          @click="viewMode = 'prototype'"
        >
          <el-icon><Monitor /></el-icon>
          <span>原型</span>
        </button>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, Document, Monitor } from '@element-plus/icons-vue';
import { getRequestDetail } from '../api/requests.js';
import MarkdownViewer from '../components/MarkdownViewer.vue';
import PrototypeViewer from '../components/PrototypeViewer.vue';

// 自定义并排图标组件
const Split = {
  render() {
    return (
      <svg viewBox="0 0 24 24" width="1em" height="1em">
        <rect x="2" y="4" width="8" height="16" rx="1" fill="currentColor"/>
        <rect x="14" y="4" width="8" height="16" rx="1" fill="currentColor"/>
      </svg>
    );
  }
};

const route = useRoute();
const router = useRouter();

const request = ref(null);
const loading = ref(true);
const viewMode = ref('doc'); // 'doc' | 'prototype' | 'split'
const currentDocIndex = ref(0);

const currentDoc = computed(() => {
  if (!request.value?.docList?.length) return null;
  return request.value.docList[currentDocIndex.value];
});

const prototypeUrl = computed(() => {
  if (!request.value?.prototypePath) return '';
  return `/api/requests/prototype/${route.params.id}${request.value.prototypePath}`;
});

onMounted(async () => {
  try {
    request.value = await getRequestDetail(route.params.id);
    // 如果没有文档但有原型，默认显示原型
    if (!request.value.hasDoc && request.value.hasPrototype) {
      viewMode.value = 'prototype';
    }
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
});

function goBack() {
  router.push('/');
}
</script>

<style scoped>
.detail {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f5f5f5;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  background: white;
  border-bottom: 1px solid #e8e8e8;
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.back-btn {
  font-size: 14px;
}

.title {
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
}

.content {
  flex: 1;
  display: flex;
  overflow: hidden;
  position: relative;
}

.doc-panel,
.prototype-panel {
  height: 100%;
  overflow: auto;
  transition: all 0.3s ease;
}

.doc-panel.hidden,
.prototype-panel.hidden {
  display: none;
}

.doc-panel {
  background: #f0f0f0;
  padding: 20px;
}

.panel-content {
  min-height: 100%;
}

.prototype-panel {
  background: white;
}

.splitter {
  width: 4px;
  background: #e0e0e0;
  cursor: col-resize;
}

.footer {
  flex-shrink: 0;
  background: white;
  border-top: 1px solid #e8e8e8;
  padding: 8px;
}

.tab-bar {
  display: flex;
  justify-content: center;
  gap: 8px;
}

.tab-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 24px;
  border: none;
  background: transparent;
  color: #666;
  font-size: 14px;
  cursor: pointer;
  border-radius: 8px;
  transition: all 0.2s;
}

.tab-btn:hover {
  background: #f5f5f5;
  color: #333;
}

.tab-btn.active {
  background: #4f46e5;
  color: white;
}

.tab-btn .el-icon {
  font-size: 16px;
}
</style>
```

---

### Task 11: 创建示例数据

**Files:**
- Create: `data/.gitkeep`
- Create: `data/示例需求/需求文档.md`
- Create: `data/示例需求/原型/index.html`

- [ ] **Step 1: 编写示例需求文档**

```markdown
# 用户管理系统需求

## 1. 项目背景

为了提升用户管理效率，需要开发一套用户管理系统。

## 2. 功能需求

### 2.1 用户登录
- 支持用户名密码登录
- 支持手机验证码登录
- 支持第三方 OAuth 登录

### 2.2 用户管理
- 用户列表展示
- 用户增删改查
- 用户权限管理

## 3. 流程图

\`\`\`mermaid
graph TD
    A[用户访问] --> B{是否登录}
    B -->|是| C[进入系统]
    B -->|否| D[跳转登录页]
    D --> E[输入账号密码]
    E --> F{验证通过?}
    F -->|是| C
    F -->|否| G[提示错误]
    G --> E
\`\`\`

## 4. 页面原型

点击底部"原型"标签查看页面设计。
```

- [ ] **Step 2: 编写示例原型 HTML**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>用户管理系统原型</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .login-box {
            background: white;
            padding: 40px;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            width: 360px;
        }
        h1 {
            text-align: center;
            color: #333;
            margin-bottom: 30px;
        }
        .form-group {
            margin-bottom: 20px;
        }
        label {
            display: block;
            margin-bottom: 8px;
            color: #666;
            font-size: 14px;
        }
        input {
            width: 100%;
            padding: 12px;
            border: 2px solid #e0e0e0;
            border-radius: 8px;
            font-size: 14px;
            transition: border-color 0.3s;
        }
        input:focus {
            outline: none;
            border-color: #667eea;
        }
        button {
            width: 100%;
            padding: 14px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            border: none;
            border-radius: 8px;
            font-size: 16px;
            cursor: pointer;
            transition: transform 0.2s;
        }
        button:hover {
            transform: translateY(-2px);
        }
        .hint {
            text-align: center;
            margin-top: 20px;
            color: #999;
            font-size: 13px;
        }
    </style>
</head>
<body>
    <div class="login-box">
        <h1>用户管理系统</h1>
        <form>
            <div class="form-group">
                <label>用户名</label>
                <input type="text" placeholder="请输入用户名">
            </div>
            <div class="form-group">
                <label>密码</label>
                <input type="password" placeholder="请输入密码">
            </div>
            <button type="submit">登 录</button>
        </form>
        <p class="hint">这是示例原型页面</p>
    </div>
</body>
</html>
```

---

### Task 12: 测试与部署

- [ ] **Step 1: 安装依赖**

```bash
# 根目录
npm install

# 服务端
cd server && npm install

# 客户端
cd ../client && npm install
```

- [ ] **Step 2: 开发模式启动**

```bash
# 根目录，同时启动前后端
npm run dev
```

访问 http://localhost:5173

- [ ] **Step 3: 生产构建**

```bash
# 构建前端
cd client && npm run build

# 生产模式启动后端
cd ../server
NODE_ENV=production npm start
```

- [ ] **Step 4: Windows 部署（pm2）**

```bash
# 全局安装 pm2
npm install -g pm2

# 创建 pm2 配置文件
# ecosystem.config.cjs
module.exports = {
  apps: [{
    name: 'doc-share',
    script: './server/index.js',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    }
  }]
};

# 启动
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

---

## 验证清单

- [ ] 首页正常显示需求卡片列表
- [ ] 点击卡片进入详情页
- [ ] Markdown 渲染正常，Mermaid 图表正确显示
- [ ] Tab 切换：文档 / 原型 / 并排查看
- [ ] 并排模式下左右分栏显示
- [ ] 原型 iframe 正常加载
- [ ] 多个 Markdown 文件可切换
