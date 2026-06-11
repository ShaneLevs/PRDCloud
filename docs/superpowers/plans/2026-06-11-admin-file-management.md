# Admin File Management - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `/admin` page that lets users browse, delete, download, upload, and preview all files across all workspaces under `data/`.

**Architecture:** New SPA route `/admin` → `Admin.vue` using TDesign components. New Express route group `/api/admin/*` → `routes/admin.js` for file operations. Frontend API module `src/api/admin.js` wraps fetch calls.

**Tech Stack:** Express 4 (multer for upload), Vue 3 + TDesign (t-tree, t-table, t-dialog, t-drawer, t-upload, t-breadcrumb)

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `routes/admin.js` | Create | Express routes: list, download, preview, upload, delete, mkdir |
| `src/views/Admin.vue` | Create | File management SPA page |
| `src/api/admin.js` | Create | Frontend fetch wrappers for admin API |
| `server.js` | Modify | Register `/api/admin` route + multer middleware |
| `src/router/index.js` | Modify | Add `/admin` route |

---

### Task 1: Backend - Admin API Routes

**Files:**
- Create: `routes/admin.js`
- Modify: `server.js:9-10` (add import), `server.js:38-44` (add route mount)

- [ ] **Step 1: Install multer dependency**

```bash
cd D:/PRDCloud && npm install multer
```

Expected: `multer` added to `package.json` dependencies.

- [ ] **Step 2: Create `routes/admin.js` with all endpoints**

```js
import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import iconv from 'iconv-lite';

const router = express.Router();
const DATA_ROOT = path.resolve(process.cwd(), 'data');

// 可预览的文本文件扩展名
const PREVIEWABLE_EXTENSIONS = new Set([
  '.md', '.txt', '.json', '.js', '.ts', '.css', '.html', '.xml',
  '.yaml', '.yml', '.csv', '.log', '.py', '.java', '.c', '.cpp',
  '.h', '.sh', '.bat', '.sql', '.env', '.ini', '.conf', '.vue',
  '.jsx', '.tsx'
]);

const PREVIEW_SIZE_LIMIT = 1 * 1024 * 1024; // 1MB

/**
 * 安全解析路径：确保 resolvedPath 在 DATA_ROOT 内
 */
function safeResolve(relativePath) {
  const resolved = path.resolve(DATA_ROOT, relativePath);
  if (!resolved.startsWith(DATA_ROOT + path.sep) && resolved !== DATA_ROOT) {
    throw new Error('禁止访问：路径越界');
  }
  return resolved;
}

/**
 * 格式化文件大小
 */
function formatSize(bytes) {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return (bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1) + ' ' + units[i];
}

// GET /files - 列出目录内容
router.get('/files', async (req, res) => {
  try {
    const relativePath = req.query.path || '';
    const dirPath = safeResolve(relativePath);

    const stat = await fs.stat(dirPath);
    if (!stat.isDirectory()) {
      return res.status(400).json({ error: '路径不是目录' });
    }

    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const items = [];

    for (const entry of entries) {
      // 跳过隐藏文件/目录
      if (entry.name.startsWith('.')) continue;

      const entryPath = path.join(dirPath, entry.name);
      try {
        const entryStat = await fs.stat(entryPath);
        const item = {
          name: entry.name,
          type: entry.isDirectory() ? 'directory' : 'file',
          size: entry.isDirectory() ? 0 : entryStat.size,
          sizeFormatted: entry.isDirectory() ? '-' : formatSize(entryStat.size),
          updateTime: entryStat.mtime.toISOString()
        };

        if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          item.ext = ext.replace('.', '');
          item.previewable = PREVIEWABLE_EXTENSIONS.has(ext) && entryStat.size <= PREVIEW_SIZE_LIMIT;
        }

        if (entry.isDirectory()) {
          // 计算子项数量（不含隐藏文件）
          try {
            const subEntries = await fs.readdir(entryPath);
            item.children = subEntries.filter(n => !n.startsWith('.')).length;
          } catch {
            item.children = 0;
          }
        }

        items.push(item);
      } catch {
        // 跳过无法访问的文件
      }
    }

    // 排序：目录优先，然后按名称
    items.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN');
    });

    res.json({ path: relativePath, items });
  } catch (error) {
    res.status(error.message.includes('禁止访问') ? 403 : 500).json({ error: error.message });
  }
});

// GET /files/download - 下载文件
router.get('/files/download', async (req, res) => {
  try {
    const relativePath = req.query.path;
    if (!relativePath) {
      return res.status(400).json({ error: '缺少 path 参数' });
    }

    const filePath = safeResolve(relativePath);
    const stat = await fs.stat(filePath);

    if (stat.isDirectory()) {
      return res.status(400).json({ error: '不能下载目录，请下载单个文件' });
    }

    const fileName = path.basename(filePath);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
    res.sendFile(filePath);
  } catch (error) {
    res.status(error.message.includes('禁止访问') ? 403 : 404).json({ error: error.message });
  }
});

// GET /files/preview - 预览文本文件
router.get('/files/preview', async (req, res) => {
  try {
    const relativePath = req.query.path;
    if (!relativePath) {
      return res.status(400).json({ error: '缺少 path 参数' });
    }

    const filePath = safeResolve(relativePath);
    const stat = await fs.stat(filePath);

    if (stat.isDirectory()) {
      return res.status(400).json({ error: '不能预览目录' });
    }

    const ext = path.extname(filePath).toLowerCase();
    if (!PREVIEWABLE_EXTENSIONS.has(ext)) {
      return res.status(400).json({ error: '不支持的文件类型' });
    }

    if (stat.size > PREVIEW_SIZE_LIMIT) {
      return res.status(400).json({ error: '文件过大，超过1MB不支持预览' });
    }

    // 读取文件内容，尝试 UTF-8，失败则用 GBK
    const buffer = await fs.readFile(filePath);
    let content;
    try {
      content = buffer.toString('utf-8');
      // 检测是否有乱码（包含替换字符）
      if (content.includes('�')) {
        throw new Error('UTF-8 decode failed');
      }
    } catch {
      try {
        content = iconv.decode(buffer, 'gbk');
      } catch {
        content = buffer.toString('utf-8');
      }
    }

    res.json({
      path: relativePath,
      content,
      ext: ext.replace('.', ''),
      name: path.basename(filePath),
      size: stat.size
    });
  } catch (error) {
    res.status(error.message.includes('禁止访问') ? 403 : 500).json({ error: error.message });
  }
});

// DELETE /files - 删除文件或目录
router.delete('/files', async (req, res) => {
  try {
    const relativePath = req.query.path;
    if (!relativePath) {
      return res.status(400).json({ error: '缺少 path 参数' });
    }

    const filePath = safeResolve(relativePath);

    // 不允许删除 data 根目录
    if (filePath === DATA_ROOT) {
      return res.status(403).json({ error: '禁止删除根目录' });
    }

    const stat = await fs.stat(filePath);

    if (stat.isDirectory()) {
      await fs.rm(filePath, { recursive: true, force: true });
    } else {
      await fs.unlink(filePath);
    }

    res.json({ success: true, path: relativePath });
  } catch (error) {
    res.status(error.message.includes('禁止访问') ? 403 : 500).json({ error: error.message });
  }
});

// POST /files/mkdir - 创建文件夹
router.post('/files/mkdir', express.json(), async (req, res) => {
  try {
    const { path: relativePath, name } = req.body;
    if (!relativePath || !name) {
      return res.status(400).json({ error: '缺少 path 或 name 参数' });
    }

    // 禁止创建隐藏文件夹
    if (name.startsWith('.')) {
      return res.status(400).json({ error: '禁止创建隐藏文件夹' });
    }

    const dirPath = safeResolve(relativePath);
    const newPath = path.join(dirPath, name);

    // 再次验证新路径安全
    if (!newPath.startsWith(DATA_ROOT + path.sep)) {
      return res.status(403).json({ error: '禁止访问：路径越界' });
    }

    await fs.mkdir(newPath, { recursive: false });
    res.json({ success: true, path: relativePath, name });
  } catch (error) {
    if (error.code === 'EEXIST') {
      return res.status(409).json({ error: '文件夹已存在' });
    }
    res.status(error.message.includes('禁止访问') ? 403 : 500).json({ error: error.message });
  }
});

export default router;
```

Note: Upload endpoint will be added in Task 2 after multer is configured in server.js.

- [ ] **Step 3: Modify `server.js` to register admin routes and multer upload endpoint**

Add import at line 9 (after `import starRoutes`):
```js
import adminRoutes from './routes/admin.js';
```

Add import for multer after the existing imports:
```js
import multer from 'multer';
```

Add route mount after line 44 (after the MCP route block), before the static asset middleware:
```js
// Admin 文件管理路由
app.use('/api/admin', adminRoutes);

// Admin 文件上传端点（需要 multer 中间件）
const upload = multer({
  dest: path.join(__dirname, '.tmp-uploads'),
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB
});
app.post('/api/admin/files/upload', upload.array('files', 20), async (req, res) => {
  try {
    const relativePath = req.body.path || '';
    const targetDir = path.resolve(process.cwd(), 'data', relativePath);

    // 安全检查
    const dataRoot = path.resolve(process.cwd(), 'data');
    if (!targetDir.startsWith(dataRoot + path.sep) && targetDir !== dataRoot) {
      // 清理临时文件
      if (req.files) {
        for (const file of req.files) {
          try { await fs.promises.unlink(file.path); } catch {}
        }
      }
      return res.status(403).json({ error: '禁止访问：路径越界' });
    }

    // 确保目标目录存在
    try {
      const stat = await fs.promises.stat(targetDir);
      if (!stat.isDirectory()) {
        return res.status(400).json({ error: '目标路径不是目录' });
      }
    } catch {
      return res.status(400).json({ error: '目标目录不存在' });
    }

    const results = [];
    for (const file of req.files) {
      const targetPath = path.join(targetDir, file.originalname);
      // 逐个验证目标路径安全
      if (!targetPath.startsWith(dataRoot + path.sep)) {
        try { await fs.promises.unlink(file.path); } catch {}
        continue;
      }
      await fs.promises.rename(file.path, targetPath);
      results.push({ name: file.originalname, size: file.size });
    }

    res.json({ success: true, path: relativePath, files: results });
  } catch (error) {
    // 清理临时文件
    if (req.files) {
      for (const file of req.files) {
        try { await fs.promises.unlink(file.path); } catch {}
      }
    }
    res.status(500).json({ error: error.message });
  }
});
```

Also add `.tmp-uploads` to `.gitignore`.

- [ ] **Step 4: Install iconv-lite for encoding detection**

```bash
cd D:/PRDCloud && npm install iconv-lite
```

- [ ] **Step 5: Test the API manually**

Start the dev server and test with curl:

```bash
cd D:/PRDCloud && npm run dev
```

In another terminal:
```bash
# List root
curl http://localhost:3456/api/admin/files

# List a workspace
curl "http://localhost:3456/api/admin/files?path=%E7%BB%BC%E5%90%88%E5%AE%89%E5%85%A8"

# Preview a markdown file (adjust path to an actual .md file)
curl "http://localhost:3456/api/admin/files/preview?path=%E7%BB%BC%E5%90%88%E5%AE%89%E5%85%A8/P-%E5%AE%89%E5%85%A8%E4%BD%93%E6%A3%80/S-%E6%9F%90%E9%9C%80%E6%B1%82/%E9%9C%80%E6%B1%82%E6%96%87%E6%A1%A3.md"
```

Expected: JSON responses with file listings and preview content.

- [ ] **Step 6: Commit backend**

```bash
cd D:/PRDCloud && git add routes/admin.js server.js package.json package-lock.json .gitignore
git commit -m "feat: add admin file management API endpoints"
```

---

### Task 2: Frontend - Admin API Module

**Files:**
- Create: `src/api/admin.js`

- [ ] **Step 1: Create `src/api/admin.js`**

```js
const API_BASE = '/api/admin';

/**
 * 列出目录内容
 * @param {string} relativePath - 相对于 data/ 的路径
 */
export async function listFiles(relativePath = '') {
  const res = await fetch(`${API_BASE}/files?path=${encodeURIComponent(relativePath)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '获取文件列表失败');
  }
  return res.json();
}

/**
 * 下载文件
 * @param {string} relativePath - 文件相对路径
 */
export function getDownloadUrl(relativePath) {
  return `${API_BASE}/files/download?path=${encodeURIComponent(relativePath)}`;
}

/**
 * 预览文本文件
 * @param {string} relativePath - 文件相对路径
 */
export async function previewFile(relativePath) {
  const res = await fetch(`${API_BASE}/files/preview?path=${encodeURIComponent(relativePath)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '预览文件失败');
  }
  return res.json();
}

/**
 * 上传文件
 * @param {string} relativePath - 目标目录相对路径
 * @param {File[]} files - 要上传的文件列表
 */
export async function uploadFiles(relativePath, files) {
  const formData = new FormData();
  formData.append('path', relativePath);
  for (const file of files) {
    formData.append('files', file);
  }
  const res = await fetch(`${API_BASE}/files/upload`, {
    method: 'POST',
    body: formData
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '上传失败' }));
    throw new Error(err.error || '上传文件失败');
  }
  return res.json();
}

/**
 * 删除文件或目录
 * @param {string} relativePath - 要删除的路径
 */
export async function deleteFile(relativePath) {
  const res = await fetch(`${API_BASE}/files?path=${encodeURIComponent(relativePath)}`, {
    method: 'DELETE'
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '删除失败');
  }
  return res.json();
}

/**
 * 创建文件夹
 * @param {string} relativePath - 父目录相对路径
 * @param {string} name - 新文件夹名称
 */
export async function createFolder(relativePath, name) {
  const res = await fetch(`${API_BASE}/files/mkdir`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: relativePath, name })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '创建文件夹失败');
  }
  return res.json();
}
```

- [ ] **Step 2: Commit frontend API module**

```bash
cd D:/PRDCloud && git add src/api/admin.js
git commit -m "feat: add admin API frontend module"
```

---

### Task 3: Frontend - Add Admin Route

**Files:**
- Modify: `src/router/index.js`

- [ ] **Step 1: Add `/admin` route to router**

Replace the contents of `src/router/index.js` with:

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

- [ ] **Step 2: Commit router change**

```bash
cd D:/PRDCloud && git add src/router/index.js
git commit -m "feat: add /admin route to Vue Router"
```

---

### Task 4: Frontend - Admin.vue Page

**Files:**
- Create: `src/views/Admin.vue`

This is the largest task. The component implements the full file management UI with tree navigation, file table, upload dialog, new folder dialog, delete confirmation, and text preview drawer.

- [ ] **Step 1: Create `src/views/Admin.vue`**

```vue
<template>
  <div class="admin-page">
    <!-- 顶部栏 -->
    <header class="admin-header">
      <div class="header-left">
        <div class="brand" @click="$router.push('/')">
          <img src="/logo.png" alt="Logo" class="logo" />
          <span>PRD Cloud</span>
        </div>
        <span class="page-title">文件管理</span>
      </div>
    </header>

    <!-- 主体 -->
    <div class="admin-body">
      <!-- 左侧文件树 -->
      <aside class="file-tree-panel">
        <div class="tree-header">
          <FolderIcon size="18px" />
          <span>工作区</span>
        </div>
        <t-tree
          :data="treeData"
          :expand-on-click-node="false"
          hover
          transition
          @expand="handleTreeExpand"
          @click="handleTreeNodeClick"
        />
      </aside>

      <!-- 右侧文件列表 -->
      <main class="file-list-panel">
        <!-- 面包屑 -->
        <div class="breadcrumb-bar">
          <t-breadcrumb :max-item-width="200">
            <t-breadcrumb-item @click="navigateTo('')">
              <HomeIcon size="16px" /> 根目录
            </t-breadcrumb-item>
            <t-breadcrumb-item
              v-for="(segment, index) in pathSegments"
              :key="index"
              @click="navigateTo(segment.path)"
            >
              {{ segment.name }}
            </t-breadcrumb-item>
          </t-breadcrumb>
        </div>

        <!-- 操作栏 -->
        <div class="action-bar">
          <t-button theme="primary" @click="showUploadDialog = true">
            <UploadIcon size="16px" /> 上传文件
          </t-button>
          <t-button theme="default" @click="showMkdirDialog = true">
            <FolderAddIcon size="16px" /> 新建文件夹
          </t-button>
        </div>

        <!-- 加载中 -->
        <div v-if="loading" class="loading-state">
          <t-loading size="large" text="加载中..." />
        </div>

        <!-- 空状态 -->
        <div v-else-if="fileList.length === 0" class="empty-state">
          <FolderOpenIcon size="48px" />
          <p>此目录为空</p>
        </div>

        <!-- 文件表格 -->
        <t-table
          v-else
          :data="fileList"
          :columns="columns"
          row-key="name"
          hover
          stripe
          class="file-table"
        />
      </main>
    </div>

    <!-- 删除确认对话框 -->
    <t-dialog
      v-model:visible="showDeleteDialog"
      header="确认删除"
      :body="`确定要删除「${deleteTarget?.name}」吗？${deleteTarget?.type === 'directory' ? '目录下所有文件将一并删除，' : ''}此操作不可恢复。`"
      :confirm-btn="{ content: '删除', theme: 'danger' }"
      @confirm="confirmDelete"
    />

    <!-- 上传对话框 -->
    <t-dialog v-model:visible="showUploadDialog" header="上传文件" :confirm-btn="null" :cancel-btn="null" :width="600">
      <div class="upload-content">
        <p class="upload-target">上传到：{{ currentPath || '根目录' }}</p>
        <t-upload
          v-model="uploadFiles"
          theme="file"
          multiple
          :auto-upload="false"
          :size-limit="{ size: 50, unit: 'MB' }"
          @change="handleUploadChange"
        />
        <t-button
          theme="primary"
          :disabled="uploadFiles.length === 0"
          :loading="uploading"
          @click="doUpload"
          class="upload-btn"
        >
          开始上传
        </t-button>
      </div>
    </t-dialog>

    <!-- 新建文件夹对话框 -->
    <t-dialog
      v-model:visible="showMkdirDialog"
      header="新建文件夹"
      :confirm-btn="{ content: '创建', theme: 'primary', loading: mkdirLoading }"
      @confirm="doMkdir"
    >
      <t-input v-model="newFolderName" placeholder="请输入文件夹名称" clearable />
    </t-dialog>

    <!-- 文本预览抽屉 -->
    <t-drawer
      v-model:visible="showPreviewDrawer"
      :header="previewFile?.name || '文件预览'"
      :size="700"
      placement="right"
      class="preview-drawer"
    >
      <div v-if="previewLoading" class="preview-loading">
        <t-loading size="large" text="加载中..." />
      </div>
      <div v-else-if="previewFile?.ext === 'md'" class="preview-md">
        <MarkdownViewer :content="previewContent" />
      </div>
      <div v-else class="preview-text">
        <pre><code>{{ previewContent }}</code></pre>
      </div>
    </t-drawer>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, shallowRef } from 'vue';
import { MessagePlugin } from 'tdesign-vue-next';
import {
  FolderIcon, FolderOpenIcon, HomeIcon,
  UploadIcon, FolderAddIcon,
  DeleteIcon, DownloadIcon, BrowseIcon
} from 'tdesign-icons-vue-next';
import { listFiles, getDownloadUrl, previewFile, uploadFiles as uploadApi, deleteFile, createFolder } from '../api/admin.js';
import MarkdownViewer from '../components/MarkdownViewer.vue';

// 状态
const loading = ref(false);
const currentPath = ref('');
const fileList = ref([]);
const treeData = ref([]);
const expandedKeys = ref([]);

// 删除
const showDeleteDialog = ref(false);
const deleteTarget = ref(null);

// 上传
const showUploadDialog = ref(false);
const uploadFiles = ref([]);
const uploading = ref(false);

// 新建文件夹
const showMkdirDialog = ref(false);
const newFolderName = ref('');
const mkdirLoading = ref(false);

// 预览
const showPreviewDrawer = ref(false);
const previewLoading = ref(false);
const previewContent = ref('');
const previewFile = ref(null);

// 面包屑
const pathSegments = computed(() => {
  if (!currentPath.value) return [];
  const parts = currentPath.value.split('/');
  return parts.map((name, index) => ({
    name,
    path: parts.slice(0, index + 1).join('/')
  }));
});

// 表格列
const columns = [
  {
    colKey: 'name',
    title: '名称',
    width: '40%',
    cell: (h, { row }) => {
      const icon = row.type === 'directory'
        ? h(FolderIcon, { size: '18px', style: 'margin-right:8px;color:var(--td-warning-color)' })
        : null;
      return h('div', {
        style: 'display:flex;align-items:center;cursor:pointer;',
        onClick: () => {
          if (row.type === 'directory') {
            navigateTo(currentPath.value ? `${currentPath.value}/${row.name}` : row.name);
          }
        }
      }, [icon, h('span', { style: row.type === 'directory' ? 'color:var(--td-brand-color);font-weight:500' : '' }, row.name)]);
    }
  },
  { colKey: 'type', title: '类型', width: '10%', cell: (h, { row }) => row.type === 'directory' ? '目录' : `.${row.ext || '文件'}` },
  { colKey: 'sizeFormatted', title: '大小', width: '12%' },
  {
    colKey: 'updateTime',
    title: '修改时间',
    width: '20%',
    cell: (h, { row }) => new Date(row.updateTime).toLocaleString('zh-CN')
  },
  {
    colKey: 'actions',
    title: '操作',
    width: '18%',
    cell: (h, { row }) => {
      const btns = [];
      if (row.previewable) {
        btns.push(h(BrowseIcon, {
          size: '18px',
          style: 'cursor:pointer;margin-right:12px;color:var(--td-brand-color)',
          onClick: () => openPreview(row)
        }));
      }
      if (row.type === 'file') {
        btns.push(h('a', {
          href: getDownloadUrl(currentPath.value ? `${currentPath.value}/${row.name}` : row.name),
          style: 'margin-right:12px;color:var(--td-success-color)',
          title: '下载'
        }, [h(DownloadIcon, { size: '18px' })]));
      }
      btns.push(h(DeleteIcon, {
        size: '18px',
        style: 'cursor:pointer;color:var(--td-error-color)',
        onClick: () => {
          deleteTarget.value = row;
          showDeleteDialog.value = true;
        }
      }));
      return h('div', { style: 'display:flex;align-items:center' }, btns);
    }
  }
];

// 加载文件列表
async function loadFileList(relativePath = '') {
  loading.value = true;
  try {
    const result = await listFiles(relativePath);
    fileList.value = result.items;
    currentPath.value = relativePath;
  } catch (error) {
    MessagePlugin.error(error.message);
  } finally {
    loading.value = false;
  }
}

// 导航到路径
function navigateTo(relativePath) {
  loadFileList(relativePath);
}

// 初始化工作区树
async function initTree() {
  try {
    const res = await fetch('/api/workspaces');
    const workspaces = await res.json();
    treeData.value = workspaces.map(ws => ({
      value: ws,
      label: ws,
      children: []
    }));
  } catch (error) {
    MessagePlugin.error('获取工作区列表失败');
  }
}

// 树节点展开（懒加载子节点）
async function handleTreeExpand({ node }) {
  if (node.children && node.children.length > 0) return;

  try {
    const result = await listFiles(node.value);
    const dirItems = result.items.filter(i => i.type === 'directory');
    node.children = dirItems.map(item => ({
      value: `${node.value}/${item.name}`,
      label: item.name,
      children: []
    }));
  } catch (error) {
    MessagePlugin.error(error.message);
  }
}

// 树节点点击
function handleTreeNodeClick({ node }) {
  loadFileList(node.value);
}

// 删除确认
async function confirmDelete() {
  if (!deleteTarget.value) return;
  const fullPath = currentPath.value ? `${currentPath.value}/${deleteTarget.value.name}` : deleteTarget.value.name;
  try {
    await deleteFile(fullPath);
    MessagePlugin.success('删除成功');
    loadFileList(currentPath.value);
  } catch (error) {
    MessagePlugin.error(error.message);
  }
  deleteTarget.value = null;
}

// 上传
function handleUploadChange(files) {
  uploadFiles.value = files;
}

async function doUpload() {
  if (uploadFiles.value.length === 0) return;
  uploading.value = true;
  try {
    // 从 t-upload 的文件列表中提取 raw 文件
    const rawFiles = uploadFiles.value.map(f => f.raw).filter(Boolean);
    if (rawFiles.length === 0) {
      MessagePlugin.warning('没有选择文件');
      return;
    }
    await uploadApi(currentPath.value, rawFiles);
    MessagePlugin.success('上传成功');
    showUploadDialog.value = false;
    uploadFiles.value = [];
    loadFileList(currentPath.value);
  } catch (error) {
    MessagePlugin.error(error.message);
  } finally {
    uploading.value = false;
  }
}

// 新建文件夹
async function doMkdir() {
  if (!newFolderName.value.trim()) {
    MessagePlugin.warning('请输入文件夹名称');
    return;
  }
  mkdirLoading.value = true;
  try {
    await createFolder(currentPath.value, newFolderName.value.trim());
    MessagePlugin.success('创建成功');
    showMkdirDialog.value = false;
    newFolderName.value = '';
    loadFileList(currentPath.value);
  } catch (error) {
    MessagePlugin.error(error.message);
  } finally {
    mkdirLoading.value = false;
  }
}

// 预览
async function openPreview(row) {
  const fullPath = currentPath.value ? `${currentPath.value}/${row.name}` : row.name;
  showPreviewDrawer.value = true;
  previewLoading.value = true;
  previewFile.value = row;
  previewContent.value = '';

  try {
    const result = await previewFile(fullPath);
    previewContent.value = result.content;
    previewFile.value = { ...row, ext: result.ext, name: result.name };
  } catch (error) {
    MessagePlugin.error(error.message);
    showPreviewDrawer.value = false;
  } finally {
    previewLoading.value = false;
  }
}

onMounted(() => {
  initTree();
  loadFileList();
});
</script>

<style scoped>
.admin-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--td-bg-color-container);
}

.admin-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  background: var(--td-bg-color-container-hover);
  border-bottom: 1px solid var(--td-border-level-1-color);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-weight: 600;
  font-size: 16px;
  color: var(--td-text-color-primary);
}

.logo {
  width: 28px;
  height: 28px;
}

.page-title {
  font-size: 15px;
  font-weight: 500;
  color: var(--td-brand-color);
  padding-left: 16px;
  border-left: 2px solid var(--td-brand-color);
}

.admin-body {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.file-tree-panel {
  width: 240px;
  min-width: 180px;
  border-right: 1px solid var(--td-border-level-1-color);
  background: var(--td-bg-color-container-hover);
  overflow-y: auto;
}

.tree-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  font-weight: 500;
  color: var(--td-text-color-secondary);
  border-bottom: 1px solid var(--td-border-level-1-color);
}

.file-list-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.breadcrumb-bar {
  padding: 12px 20px;
  border-bottom: 1px solid var(--td-border-level-1-color);
}

.action-bar {
  display: flex;
  gap: 8px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--td-border-level-1-color);
}

.loading-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  color: var(--td-text-color-disabled);
  gap: 12px;
}

.file-table {
  flex: 1;
  overflow: auto;
}

/* 上传对话框 */
.upload-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.upload-target {
  color: var(--td-text-color-secondary);
  font-size: 13px;
}

.upload-btn {
  align-self: flex-end;
  margin-top: 8px;
}

/* 预览抽屉 */
.preview-drawer :deep(.t-drawer__body) {
  padding: 0;
}

.preview-loading {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 200px;
}

.preview-md {
  padding: 16px;
  overflow-y: auto;
  height: 100%;
}

.preview-text {
  padding: 16px;
  overflow: auto;
  height: 100%;
}

.preview-text pre {
  margin: 0;
  padding: 0;
  background: transparent;
}

.preview-text code {
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  color: var(--td-text-color-primary);
}
</style>
```

- [ ] **Step 2: Test the admin page**

```bash
cd D:/PRDCloud && npm run dev
```

Open `http://localhost:5173/admin` in browser. Verify:
- File tree shows workspace list on left
- Clicking a workspace loads its directory contents in the table
- Breadcrumb navigation works
- Delete, download, preview buttons appear correctly
- Upload and new folder dialogs open

- [ ] **Step 3: Commit Admin.vue**

```bash
cd D:/PRDCloud && git add src/views/Admin.vue
git commit -m "feat: add Admin.vue file management page"
```

---

### Task 5: Integration - SPA Fallback for /admin

**Files:**
- Modify: `server.js:97-108` (SPA fallback section)

- [ ] **Step 1: Verify SPA fallback covers /admin**

The existing SPA fallback in `server.js` at line 102 already serves `dist/index.html` for all non-API routes:
```js
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/mcp/')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});
```

Since `/admin` does not start with `/api/` or `/mcp/`, it will be served the SPA entry point. Vue Router will then match the `/admin` route client-side. **No changes needed** — just verify this works.

- [ ] **Step 2: Test production build**

```bash
cd D:/PRDCloud && npm run build && NODE_ENV=production node server.js
```

Open `http://localhost:3456/admin` in browser. Verify the page loads correctly.

- [ ] **Step 3: Commit if any changes were needed**

(Only if modifications were required for the fallback to work.)

```bash
cd D:/PRDCloud && git add -A && git commit -m "fix: ensure /admin route works in production SPA"
```

---

### Task 6: Add navigation link to Admin page

**Files:**
- Modify: `src/views/Home.vue` (add admin link to header)

- [ ] **Step 1: Add admin navigation link in Home.vue header**

Find the `<header class="header">` section in `Home.vue`. Add a link/button in the header-right area:

After the existing header content (the workspace count div), add:

```html
<router-link to="/admin" class="admin-link">
  <SettingIcon size="18px" />
  <span>管理</span>
</router-link>
```

And add the import for `SettingIcon` from `tdesign-icons-vue-next` (add to the existing icon imports in the `<script setup>` block).

Add the CSS:
```css
.admin-link {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--td-text-color-secondary);
  text-decoration: none;
  font-size: 13px;
  padding: 4px 8px;
  border-radius: 4px;
  transition: color 0.2s;
}
.admin-link:hover {
  color: var(--td-brand-color);
}
```

- [ ] **Step 2: Test the navigation link**

```bash
cd D:/PRDCloud && npm run dev
```

Open `http://localhost:5173/`, find the "管理" link in the header, click it to navigate to `/admin`.

- [ ] **Step 3: Commit navigation link**

```bash
cd D:/PRDCloud && git add src/views/Home.vue
git commit -m "feat: add admin page navigation link in header"
```

---

## Self-Review

1. **Spec coverage:**
   - ✅ `/admin` URL → Task 3 (router) + Task 4 (page)
   - ✅ View all workspace files → Task 1 (list API) + Task 4 (tree + table)
   - ✅ Delete files → Task 1 (delete API) + Task 4 (confirm dialog)
   - ✅ Download files → Task 1 (download API) + Task 4 (download button)
   - ✅ Upload files → Task 1 (upload API) + Task 4 (upload dialog)
   - ✅ Create new folders → Task 1 (mkdir API) + Task 4 (mkdir dialog)
   - ✅ Text preview → Task 1 (preview API) + Task 4 (preview drawer)
   - ✅ No authentication → All tasks (no auth middleware added)
   - ✅ Path traversal protection → Task 1 (safeResolve function)

2. **Placeholder scan:** No TBD/TODO/placeholder patterns found.

3. **Type consistency:** API paths, function names, and response shapes are consistent across all tasks.
