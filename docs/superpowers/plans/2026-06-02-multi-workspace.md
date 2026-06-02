# 多工作区支持 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 PRD Cloud 中支持多工作区，不同业务的数据物理隔离在 `data/` 下的子目录中，通过 URL 路径 `/ws/:workspace/` 区分。

**Architecture:** 在 `data/` 下增加一层工作区目录，fileScanner 所有方法接收 workspace 参数。后端 API 路由加 `/api/:workspace/` 前缀。前端路由改为 `/ws/:workspace/` 和 `/ws/:workspace/view/:path`。顶部栏加工作区下拉选择器。

**Tech Stack:** Node.js + Express + Vue 3 + Vue Router + TDesign

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `services/fileScanner.js` | Modify | 所有方法加 workspace 参数，新增 scanWorkspaces() |
| `routes/requests.js` | Modify | 路由加 workspace 前缀，路径安全检查适配 |
| `routes/stars.js` | Modify | 收藏按工作区隔离，.stars.json 放工作区目录下 |
| `server.js` | Modify | 挂载新路由结构，SPA fallback 和原型中间件适配 |
| `src/router/index.js` | Modify | 新路由 `/ws/:workspace/` |
| `src/api/requests.js` | Modify | API 调用带 workspace |
| `src/api/stars.js` | Modify | stars API 带 workspace |
| `src/api/workspaces.js` | Create | 工作区列表 API |
| `src/views/Home.vue` | Modify | 工作区选择器 + 适配新路由 |
| `src/views/Detail.vue` | Modify | 适配新路由和 API |

---

### Task 1: fileScanner 支持 workspace 参数

**Files:**
- Modify: `services/fileScanner.js`

- [ ] **Step 1: 新增 scanWorkspaces 函数，修改 DATA_DIR 为函数参数**

在 `services/fileScanner.js` 顶部，将 `DATA_DIR` 常量改为获取工作区路径的函数，并新增 `scanWorkspaces`：

```js
const DATA_ROOT = path.resolve(process.cwd(), 'data');

function getWorkspaceDir(workspace) {
  return path.join(DATA_ROOT, workspace);
}

/**
 * 扫描所有工作区
 */
export async function scanWorkspaces() {
  try {
    const entries = await fs.readdir(DATA_ROOT, { withFileTypes: true });
    const workspaces = entries
      .filter(e => e.isDirectory() && !e.name.startsWith('.'))
      .map(e => e.name)
      .sort();
    return workspaces;
  } catch (error) {
    console.error('扫描工作区失败:', error);
    return [];
  }
}
```

- [ ] **Step 2: 修改 scanRequests 接收 workspace 参数**

将 `scanRequests` 签名改为 `scanRequests(workspace)`，内部把 `DATA_DIR` 替换为 `getWorkspaceDir(workspace)`：

```js
export async function scanRequests(workspace) {
  try {
    const dataDir = getWorkspaceDir(workspace);
    const entries = await fs.readdir(dataDir, { withFileTypes: true });
    // ... 其余逻辑不变，只是 DATA_DIR -> dataDir
```

- [ ] **Step 3: 修改 getRequestDetail 接收 workspace 参数**

```js
export async function getRequestDetail(workspace, id) {
  const dataDir = getWorkspaceDir(workspace);
  const parts = id.split('/');
  let folderPath;

  if (parts.length === 1) {
    folderPath = path.join(dataDir, parts[0]);
  } else {
    folderPath = path.join(dataDir, ...parts);
  }
  // ... 其余逻辑不变
```

- [ ] **Step 4: 修改 getPrototypeFilePath 接收 workspace 参数**

```js
export function getPrototypeFilePath(workspace, requestId, filePath) {
  const dataDir = getWorkspaceDir(workspace);
  const parts = requestId.split('/');

  const normalizedPath = filePath
    .replace(/^\//, '')
    .replace(/^原型[/\\]/, '')
    .split('/')
    .join(path.sep);

  return path.join(dataDir, ...parts, '原型', normalizedPath);
}
```

- [ ] **Step 5: 修改 rewriteImagePaths 支持 workspace**

在 `rewriteImagePaths` 中，将 API 路径前缀加上 workspace：

```js
function rewriteImagePaths(content, workspace, requestId) {
  return content.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, src) => {
    if (/^(https?:\/\/|data:)/.test(src)) return match;
    if (src.startsWith('/api/')) return match;

    let cleanSrc = src.replace(/^\.\//, '');

    const titleMatch = cleanSrc.match(/^(\S+)\s+(".*"|'.*')$/);
    let filePath, title = '';
    if (titleMatch) {
      filePath = titleMatch[1];
      title = ' ' + titleMatch[2];
    } else {
      filePath = cleanSrc.split(/\s+/)[0];
    }

    const apiPath = `/api/${workspace}/requests/assets/${requestId}/${filePath}`;
    return `![${alt}](${apiPath}${title})`;
  });
}
```

同时在 `getRequestDetail` 中更新调用：
```js
content = rewriteImagePaths(content, workspace, id);
```

- [ ] **Step 6: 删除旧的 DATA_DIR 常量**

确认文件顶部不再有 `const DATA_DIR = ...`，只有 `DATA_ROOT` 和 `getWorkspaceDir`。

- [ ] **Step 7: Commit**

```bash
git add services/fileScanner.js
git commit -m "feat: add workspace support to fileScanner"
```

---

### Task 2: 后端路由适配 workspace

**Files:**
- Modify: `routes/requests.js`
- Modify: `routes/stars.js`
- Modify: `server.js`

- [ ] **Step 1: 修改 requests.js 路由结构**

将路由从 `/api/requests` 改为 `/api/:workspace/requests`。路由文件内部所有路径去掉前缀的 `/api/requests`，因为挂载时已经带了 workspace 前缀。

路由定义改为：

```js
import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import archiver from 'archiver';
import { scanRequests, getRequestDetail, getPrototypeFilePath } from '../services/fileScanner.js';

function stripPrefix(name) {
  if (!name) return name;
  if (name.startsWith('P-') || name.startsWith('S-')) {
    return name.substring(2);
  }
  return name;
}

const router = express.Router();

// 所有路由通过 req.params.workspace 获取工作区名

// GET / - 获取所有项目和需求列表
router.get('/', async (req, res) => {
  try {
    const workspace = req.workspace;
    const result = await scanRequests(workspace);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /prototype/* - 获取原型文件（必须放在 /* 之前）
router.get('/prototype/*', async (req, res) => {
  try {
    const workspace = req.workspace;
    const fullPath = decodeURIComponent(req.params[0]);

    const prototypeIndex = fullPath.indexOf('/原型/');
    if (prototypeIndex === -1) {
      return res.status(400).json({ error: '无效的原型路径' });
    }

    const requestId = fullPath.substring(0, prototypeIndex);
    const filePath = fullPath.substring(prototypeIndex);

    const resolvedFullPath = getPrototypeFilePath(workspace, requestId, filePath);

    const resolvedPath = path.resolve(resolvedFullPath);
    const parts = requestId.split('/');
    const dataDir = path.resolve(process.cwd(), 'data', workspace);
    const prototypeBase = path.resolve(dataDir, ...parts, '原型');

    if (!resolvedPath.startsWith(prototypeBase)) {
      return res.status(403).json({ error: '禁止访问' });
    }

    try {
      await fs.access(resolvedFullPath);
    } catch {
      return servePrototypeHtml(res, workspace, requestId, prototypeBase);
    }

    await servePrototypeFile(res, workspace, requestId, filePath);
  } catch (error) {
    res.status(404).json({ error: '文件不存在' });
  }
});
```

- [ ] **Step 2: 修改 requests.js 中的辅助函数**

`injectHistoryFix`、`servePrototypeHtml`、`servePrototypeFile` 的 prefix 路径需要包含 workspace：

```js
async function servePrototypeHtml(res, workspace, requestId, prototypeBase) {
  const indexPath = path.join(prototypeBase, 'index.html');
  const content = await fs.readFile(indexPath, 'utf8');
  const prefix = `/api/${workspace}/requests/prototype/${requestId}/原型`;
  res.set('Content-Type', 'text/html');
  res.send(injectHistoryFix(content, prefix, requestId));
}

async function servePrototypeFile(res, workspace, requestId, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  res.set('Content-Type', getMimeType(ext));

  if (ext === '.html') {
    const content = await fs.readFile(resolvedFullPath, 'utf8');
    const prefix = `/api/${workspace}/requests/prototype/${requestId}/原型`;
    res.send(injectHistoryFix(content, prefix, requestId));
  } else {
    const content = await fs.readFile(resolvedFullPath);
    res.send(content);
  }
}
```

注意：`servePrototypeFile` 中需要先获取 `resolvedFullPath`，在调用处传入或重新计算。为简化，将 resolvedFullPath 也作为参数传入：

```js
async function servePrototypeFile(res, resolvedFullPath, workspace, requestId, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  res.set('Content-Type', getMimeType(ext));

  if (ext === '.html') {
    const content = await fs.readFile(resolvedFullPath, 'utf8');
    const prefix = `/api/${workspace}/requests/prototype/${requestId}/原型`;
    res.send(injectHistoryFix(content, prefix, requestId));
  } else {
    const content = await fs.readFile(resolvedFullPath);
    res.send(content);
  }
}
```

调用处对应更新：
```js
await servePrototypeFile(res, resolvedFullPath, workspace, requestId, filePath);
```

- [ ] **Step 3: 修改 assets 和 download 路由**

assets 路由中 data 目录路径需要包含 workspace：

```js
router.get('/assets/*', async (req, res) => {
  try {
    const workspace = req.workspace;
    const fullPath = decodeURIComponent(req.params[0]);
    const parts = fullPath.split('/');

    if (parts.length < 2) {
      return res.status(400).json({ error: '无效的资源路径' });
    }

    const filePath = path.resolve(process.cwd(), 'data', workspace, ...parts);

    const dataDir = path.resolve(process.cwd(), 'data', workspace);
    if (!filePath.startsWith(dataDir + path.sep)) {
      return res.status(403).json({ error: '禁止访问' });
    }
    // ... 其余不变
```

download 路由：

```js
router.get('/download/*', async (req, res) => {
  try {
    const workspace = req.workspace;
    const id = decodeURIComponent(req.params[0]);
    const parts = id.split('/');
    let folderPath;

    if (parts.length === 1) {
      folderPath = path.join(process.cwd(), 'data', workspace, parts[0]);
    } else {
      folderPath = path.join(process.cwd(), 'data', workspace, ...parts);
    }
    // ... 其余不变
```

详情路由（`/*`）需要传 workspace：

```js
router.get('/*', async (req, res) => {
  try {
    const workspace = req.workspace;
    const id = decodeURIComponent(req.params[0]);
    const detail = await getRequestDetail(workspace, id);
    res.json(detail);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});
```

- [ ] **Step 4: 修改 stars.js 支持工作区隔离**

将 `.stars.json` 的路径从 `data/.stars.json` 改为 `data/工作区名/.stars.json`：

```js
import express from 'express';
import fs from 'fs/promises';
import path from 'path';

const router = express.Router();

function getStarsFile(workspace) {
  return path.resolve(process.cwd(), 'data', workspace, '.stars.json');
}

async function readStars(workspace) {
  try {
    const content = await fs.readFile(getStarsFile(workspace), 'utf-8');
    return JSON.parse(content);
  } catch {
    return [];
  }
}

async function writeStars(workspace, stars) {
  await fs.writeFile(getStarsFile(workspace), JSON.stringify(stars, null, 2), 'utf-8');
}

router.get('/', async (req, res) => {
  try {
    const workspace = req.workspace;
    const stars = await readStars(workspace);
    res.json(stars);
  } catch (error) {
    res.status(500).json({ error: '读取标星列表失败' });
  }
});

router.post('/toggle', async (req, res) => {
  try {
    const workspace = req.workspace;
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: '缺少项目名称' });
    }

    const stars = await readStars(workspace);
    const index = stars.indexOf(name);

    let starred;
    if (index === -1) {
      stars.push(name);
      starred = true;
    } else {
      stars.splice(index, 1);
      starred = false;
    }

    await writeStars(workspace, stars);
    res.json({ starred });
  } catch (error) {
    res.status(500).json({ error: '切换标星失败' });
  }
});

export default router;
```

- [ ] **Step 5: 修改 server.js 挂载新路由**

在 server.js 中：
1. 新增 `/api/workspaces` 路由
2. 将 `/api/requests` 和 `/api/stars` 改为 `/api/:workspace/requests` 和 `/api/:workspace/stars`
3. 用中间件将 workspace 参数注入 req.workspace
4. 修改原型中间件适配 workspace

```js
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { networkInterfaces } from 'os';
import { scanWorkspaces } from './services/fileScanner.js';
import requestRoutes from './routes/requests.js';
import starRoutes from './routes/stars.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3456;

app.use(cors());
app.use(express.json());

// 工作区列表 API
app.get('/api/workspaces', async (req, res) => {
  try {
    const workspaces = await scanWorkspaces();
    res.json(workspaces);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 工作区路由：注入 workspace 参数
app.use('/api/:workspace/requests', (req, res, next) => {
  req.workspace = req.params.workspace;
  next();
}, requestRoutes);

app.use('/api/:workspace/stars', (req, res, next) => {
  req.workspace = req.params.workspace;
  next();
}, starRoutes);
```

- [ ] **Step 6: 修改 server.js 原型中间件适配 workspace**

原型中间件中的路径需要包含 workspace。匹配正则也需更新：

```js
app.use((req, res, next) => {
  const reqPath = req.path;
  if (!reqPath.startsWith('/assets/') && !reqPath.startsWith('/tinymce/') && reqPath !== '/logo.png') {
    return next();
  }

  let requestId = null;
  let workspace = null;
  const cookieHeader = req.get('Cookie') || '';
  const protoMatch = cookieHeader.match(/proto_ctx=([^;]+)/);
  if (protoMatch) {
    requestId = decodeURIComponent(protoMatch[1]);
  }
  // 从 cookie 获取 workspace
  const wsMatch = cookieHeader.match(/ws_ctx=([^;]+)/);
  if (wsMatch) {
    workspace = decodeURIComponent(wsMatch[1]);
  }
  if (!requestId) {
    const referer = req.get('Referer');
    if (referer) {
      const decoded = decodeURIComponent(referer);
      const refMatch = decoded.match(/\/api\/([^/]+)\/requests\/prototype\/(.+?)\/原型\//);
      if (refMatch) {
        workspace = refMatch[1];
        requestId = refMatch[2];
      }
    }
  }

  if (!requestId || !workspace) return next();

  const parts = requestId.split('/');
  const protoBase = path.resolve(process.cwd(), 'data', workspace, ...parts, '原型');
  const filePath = path.resolve(protoBase, reqPath.substring(1));

  if (!filePath.startsWith(protoBase + path.sep) && filePath !== protoBase) return next();

  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml'
  };
  res.set('Content-Type', mimeTypes[ext] || 'application/octet-stream');
  res.sendFile(filePath, (err) => {
    if (err) next();
  });
});
```

- [ ] **Step 7: 修改 injectHistoryFix 设置 workspace cookie**

在 `routes/requests.js` 的 `injectHistoryFix` 中，增加设置 `ws_ctx` cookie 的逻辑，以便原型中间件能识别工作区：

```js
function injectHistoryFix(html, prefix, workspace, requestId) {
  const injectScript = `<script>!function(){var P="${prefix}",R="${requestId}",W="${workspace}",ps=history.pushState.bind(history),rs=history.replaceState.bind(history);document.cookie="proto_ctx="+encodeURIComponent(R)+"; path=/; SameSite=Lax";document.cookie="ws_ctx="+encodeURIComponent(W)+"; path=/; SameSite=Lax";history.pushState=function(s,t,u){if(u&&typeof u=="string"&&u.indexOf("://")===-1&&u.startsWith("/")&&!u.startsWith(P))u=P+u;return ps(s,t,u)},history.replaceState=function(s,t,u){if(u&&typeof u=="string"&&u.indexOf("://")===-1&&u.startsWith("/")&&!u.startsWith(P))u=P+u;return rs(s,t,u)};var c=0,iv=setInterval(function(){if(++c>500)return clearInterval(iv);try{var a=document.getElementById("app").__vue_app__;a&&a.config.globalProperties.$router&&(clearInterval(iv),a.config.globalProperties.$router.replace("/"))}catch(e){}},10);window.addEventListener("beforeunload",function(){document.cookie="proto_ctx=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";document.cookie="ws_ctx=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT"})}();</script>`;
  html = html.replace(/(src|href)=(["'])\//g, `$1="${prefix}/`);
  html = html.replace(/<head>/i, `<head>${injectScript}`);
  return html;
}
```

同步更新 `servePrototypeHtml` 和 `servePrototypeFile` 调用处传入 workspace：

```js
html = html.replace(/<head>/i, `<head>${injectScript}`);
  return html;
}
```

- [ ] **Step 8: 更新 SPA fallback 适配新路由**

生产环境的 SPA fallback 需要正确处理 `/ws/` 开头的路径：

```js
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, 'dist')));

  // SPA fallback：排除 API 路径
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}
```

- [ ] **Step 9: Commit**

```bash
git add routes/requests.js routes/stars.js server.js
git commit -m "feat: add workspace routing to backend APIs"
```

---

### Task 3: 前端路由和 API 适配

**Files:**
- Modify: `src/router/index.js`
- Modify: `src/api/requests.js`
- Modify: `src/api/stars.js`
- Create: `src/api/workspaces.js`

- [ ] **Step 1: 修改路由结构**

```js
import { createRouter, createWebHistory } from 'vue-router';
import Home from '../views/Home.vue';
import Detail from '../views/Detail.vue';

const routes = [
  {
    path: '/',
    name: 'Root',
    component: Home,
    beforeEnter: async (to, from, next) => {
      // 重定向到默认工作区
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
```

- [ ] **Step 2: 修改 API 请求模块**

`src/api/requests.js`：

```js
const API_BASE = '/api';

export async function getRequests(workspace) {
  const ws = encodeURIComponent(workspace);
  const res = await fetch(`${API_BASE}/${ws}/requests`);
  if (!res.ok) throw new Error('获取需求列表失败');
  return res.json();
}

export async function getRequestDetail(workspace, id) {
  const ws = encodeURIComponent(workspace);
  const encodedId = id.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`${API_BASE}/${ws}/requests/${encodedId}`);
  if (!res.ok) throw new Error('获取需求详情失败');
  return res.json();
}
```

`src/api/stars.js`：

```js
const API_BASE = '/api';

export async function getStars(workspace) {
  const ws = encodeURIComponent(workspace);
  const res = await fetch(`${API_BASE}/${ws}/stars`);
  if (!res.ok) throw new Error('获取标星列表失败');
  return res.json();
}

export async function toggleStar(workspace, name) {
  const ws = encodeURIComponent(workspace);
  const res = await fetch(`${API_BASE}/${ws}/stars/toggle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
  });
  if (!res.ok) throw new Error('切换标星失败');
  return res.json();
}
```

- [ ] **Step 3: 创建工作区 API 模块**

`src/api/workspaces.js`：

```js
export async function getWorkspaces() {
  const res = await fetch('/api/workspaces');
  if (!res.ok) throw new Error('获取工作区列表失败');
  return res.json();
}
```

- [ ] **Step 4: Commit**

```bash
git add src/router/index.js src/api/requests.js src/api/stars.js src/api/workspaces.js
git commit -m "feat: adapt frontend routing and API for workspace support"
```

---

### Task 4: Home.vue 适配工作区

**Files:**
- Modify: `src/views/Home.vue`

- [ ] **Step 1: 修改 script 部分 - 导入和状态**

```js
import { ref, onMounted, computed } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { getRequests } from '../api/requests.js';
import { getStars, toggleStar } from '../api/stars.js';
import { getWorkspaces } from '../api/workspaces.js';
import { CollectionIcon, FolderOpenIcon, ChevronRightIcon, StarIcon, StarFilledIcon } from 'tdesign-icons-vue-next';

const router = useRouter();
const route = useRoute();
const data = ref({ items: [], projectCount: 0, requirementCount: 0 });
const stars = ref([]);
const loading = ref(true);
const projectDialogVisible = ref(false);
const currentProject = ref(null);
const workspaces = ref([]);
const currentWorkspace = computed(() => decodeURIComponent(route.params.workspace || ''));

const isAdmin = computed(() => {
  return new URLSearchParams(window.location.search).get('admin') === '1';
});
```

- [ ] **Step 2: 修改 onMounted 加载工作区列表**

```js
onMounted(async () => {
  try {
    // 加载工作区列表
    workspaces.value = await getWorkspaces();

    // 如果没有 workspace 参数，重定向到第一个
    if (!currentWorkspace.value && workspaces.value.length > 0) {
      router.replace(`/ws/${encodeURIComponent(workspaces.value[0])}`);
      return;
    }

    if (!currentWorkspace.value) {
      loading.value = false;
      return;
    }

    const [result, starList] = await Promise.all([
      getRequests(currentWorkspace.value),
      getStars(currentWorkspace.value)
    ]);
    data.value = result;
    stars.value = starList;
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
});
```

- [ ] **Step 3: 修改 goToDetail 路径**

```js
function goToDetail(id) {
  let path = `/ws/${encodeURIComponent(currentWorkspace.value)}/view/${id}`;
  if (isAdmin.value) {
    path += '?admin=1';
  }
  router.push(path);
}
```

- [ ] **Step 4: 修改 handleToggleStar 传 workspace**

```js
async function handleToggleStar(name) {
  if (!isAdmin.value) return;
  try {
    const result = await toggleStar(currentWorkspace.value, name);
    if (result.starred) {
      stars.value.push(name);
    } else {
      const index = stars.value.indexOf(name);
      if (index > -1) stars.value.splice(index, 1);
    }
  } catch (error) {
    console.error(error);
  }
}
```

- [ ] **Step 5: 新增工作区切换方法**

```js
function switchWorkspace(ws) {
  router.push(`/ws/${encodeURIComponent(ws)}`);
}
```

- [ ] **Step 6: 修改模板 - 添加工作区选择器**

在 header 的 brand 区域后添加工作区选择器：

```html
<header class="header">
  <div class="header-left">
    <div class="brand">
      <CollectionIcon size="24px" />
      <span>PRD Cloud</span>
    </div>
    <t-select
      v-if="workspaces.length > 1"
      :value="currentWorkspace"
      @change="switchWorkspace"
      class="workspace-select"
      size="medium"
    >
      <t-option
        v-for="ws in workspaces"
        :key="ws"
        :value="ws"
        :label="ws"
      />
    </t-select>
  </div>
  <div v-if="data.projectCount > 0" class="count">
    {{ data.projectCount }} 个项目（含 {{ data.requirementCount }} 个需求）
  </div>
</header>
```

- [ ] **Step 7: 添加工作区选择器样式**

```css
.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.workspace-select {
  width: 160px;
}
```

同时将原有 `.brand` 和 `.count` 相关样式中需要适配的做微调（brand 不再需要 justify-content: space-between，改由 header-left 和 count 分担）：

```css
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 32px;
  background: #fff;
  border-bottom: 1px solid #e8e8e8;
  position: sticky;
  top: 0;
  z-index: 100;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
}

.brand :deep(.t-icon) {
  color: #4f46e5;
}
```

- [ ] **Step 8: Commit**

```bash
git add src/views/Home.vue
git commit -m "feat: add workspace switcher to Home page"
```

---

### Task 5: Detail.vue 适配工作区

**Files:**
- Modify: `src/views/Detail.vue`

- [ ] **Step 1: 修改 prototypeUrl 计算属性**

```js
const prototypeUrl = computed(() => {
  if (!currentPrototypePath.value) return '';
  const ws = encodeURIComponent(currentWorkspace.value);
  return `/api/${ws}/requests/prototype/${route.params.path}${currentPrototypePath.value}`;
});
```

- [ ] **Step 2: 添加 currentWorkspace 计算属性**

```js
const currentWorkspace = computed(() => decodeURIComponent(route.params.workspace || ''));
```

- [ ] **Step 3: 修改 onMounted 中 API 调用**

```js
onMounted(async () => {
  document.addEventListener('keydown', handleKeydown);

  try {
    const id = route.params.path;
    request.value = await getRequestDetail(currentWorkspace.value, id);
    // ... 其余逻辑不变
```

- [ ] **Step 4: 修改 goBack 方法**

```js
function goBack() {
  if (isFullscreen.value) {
    exitFullscreen();
  }
  let path = `/ws/${encodeURIComponent(currentWorkspace.value)}`;
  if (isAdmin.value) {
    path += '?admin=1';
  }
  router.push(path);
}
```

- [ ] **Step 5: 修改 handleDownload 中 API 路径**

```js
async function handleDownload() {
  try {
    const id = route.params.path;
    const ws = encodeURIComponent(currentWorkspace.value);
    const url = `/api/${ws}/requests/download/${id.split('/').map(encodeURIComponent).join('/')}`;
    // ... 其余不变
```

- [ ] **Step 6: Commit**

```bash
git add src/views/Detail.vue
git commit -m "feat: adapt Detail page for workspace routing"
```

---

### Task 6: 端到端验证

**Files:**
- 无代码改动

- [ ] **Step 1: 启动开发服务器**

```bash
cd D:/PRDCloud && npm run dev
```

- [ ] **Step 2: 验证工作区列表**

访问 `http://localhost:3456/`，应重定向到 `/ws/综合安全`。

- [ ] **Step 3: 验证首页加载**

确认 `综合安全` 工作区下的项目列表正常显示。

- [ ] **Step 4: 验证工作区切换器**

如有多个工作区，确认下拉选择器可切换。

- [ ] **Step 5: 验证详情页**

点击任意需求进入详情页，确认文档和原型正常加载。

- [ ] **Step 6: 验证 API 路径**

检查浏览器 Network 面板，确认 API 请求路径格式为 `/api/综合安全/requests`。

- [ ] **Step 7: 修复发现的问题**

如有问题，修复后再次验证。

- [ ] **Step 8: 最终 Commit**

```bash
git add -A
git commit -m "fix: address issues found during e2e verification"
```
