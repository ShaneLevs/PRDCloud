# 需求下载与 Markdown 复制功能实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在需求详情页添加下载 zip 功能和 Markdown 复制按钮。

**Architecture:** 后端新增下载 API 使用 archiver 流式打包；前端在 Detail.vue 添加下载按钮，在 MarkdownViewer.vue 添加右上角复制按钮。

**Tech Stack:** Vue 3, Express, Element Plus, archiver

---

## 文件结构

| 文件 | 操作 | 负责内容 |
|------|------|----------|
| `package.json` | Modify | 添加 archiver 依赖 |
| `routes/requests.js` | Modify | 新增下载 API |
| `src/views/Detail.vue` | Modify | 添加下载按钮和 handleDownload 函数 |
| `src/components/MarkdownViewer.vue` | Modify | 添加复制按钮和交互逻辑 |

---

### Task 1: 安装 archiver 依赖

**Files:**
- Modify: `package.json`

- [ ] **Step 1: 添加 archiver 到 dependencies**

在 `package.json` 的 `dependencies` 中添加 `"archiver": "^7.0.1"`：

```json
"dependencies": {
  "vue": "^3.3.4",
  "vue-router": "^4.2.4",
  "element-plus": "^2.3.14",
  "marked": "^9.0.0",
  "mermaid": "^10.6.0",
  "@element-plus/icons-vue": "^2.1.0",
  "express": "^4.18.2",
  "cors": "^2.8.5",
  "archiver": "^7.0.1"
}
```

- [ ] **Step 2: 运行 npm install**

Run: `cd D:/PRDCloud && npm install`
Expected: archiver 包安装成功，无错误

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add archiver dependency for zip download feature"
```

---

### Task 2: 后端下载 API

**Files:**
- Modify: `routes/requests.js`

- [ ] **Step 1: 导入 archiver 和 fileScanner**

在 `routes/requests.js` 文件顶部添加导入：

```javascript
import express from 'express';
import fs from 'fs/promises';
import fsStat from 'fs';  // 新增：用于 statSync
import path from 'path';
import archiver from 'archiver';  // 新增
import { scanRequests, getRequestDetail, getPrototypeFilePath } from '../services/fileScanner.js';
```

- [ ] **Step 2: 添加 stripPrefix 辅助函数**

在导入语句后添加去除前缀的辅助函数：

```javascript
// 去除 P- 和 S- 前缀
function stripPrefix(name) {
  if (!name) return name;
  if (name.startsWith('P-') || name.startsWith('S-')) {
    return name.substring(2);
  }
  return name;
}
```

- [ ] **Step 3: 添加下载 API 路由**

在 `/prototype/*` 路由之后、`/*` 通配路由之前添加下载路由：

```javascript
// GET /api/requests/download/:id - 下载需求为 zip
router.get('/download/*', async (req, res) => {
  try {
    const id = decodeURIComponent(req.params[0]);
    const parts = id.split('/');
    let folderPath;

    if (parts.length === 1) {
      // 独立需求
      folderPath = path.join(process.cwd(), 'data', parts[0]);
    } else {
      // 项目内的需求
      folderPath = path.join(process.cwd(), 'data', ...parts);
    }

    // 检查文件夹是否存在
    const stat = await fs.stat(folderPath);
    if (!stat.isDirectory()) {
      return res.status(404).json({ error: '需求不存在' });
    }

    // 设置响应头
    const displayName = stripPrefix(parts[parts.length - 1]);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(displayName)}.zip"`);

    // 创建 archiver 实例
    const archive = archiver('zip', {
      zlib: { level: 9 } // 最高压缩级别
    });

    // 处理错误
    archive.on('error', (err) => {
      console.error('打包失败:', err);
      res.status(500).json({ error: '打包失败' });
    });

    // 将 archive 输出流连接到响应
    archive.pipe(res);

    // 递归添加文件夹内容，使用 displayName 作为根目录名
    archive.directory(folderPath, displayName);

    // 完成打包
    archive.finalize();
  } catch (error) {
    console.error('下载失败:', error);
    res.status(404).json({ error: error.message });
  }
});
```

**路由位置说明：** 该路由必须在第 67 行的 `router.get('/*', ...)` 之前定义，否则通配符路由会先匹配。

- [ ] **Step 4: Commit**

```bash
git add routes/requests.js
git commit -m "feat: add download API for zipping requirement folder"
```

---

### Task 3: 前端下载按钮

**Files:**
- Modify: `src/views/Detail.vue`

- [ ] **Step 1: 导入 Download 图标**

修改第 133 行的图标导入，添加 Download：

```javascript
import { ArrowLeft, ArrowDown, Document, Monitor, Grid, Share, Download } from '@element-plus/icons-vue';
```

- [ ] **Step 2: 添加下载按钮**

在第 54-64 行的 `header-right` 区域，在分享按钮前添加下载按钮：

```vue
<!-- 右侧占位，保持布局平衡 -->
<div class="header-right">
  <el-button
    :icon="Download"
    text
    @click="handleDownload"
    class="download-btn"
  >
    下载
  </el-button>
  <el-button
    :icon="Share"
    text
    @click="handleShare"
    class="share-btn"
  >
    分享
  </el-button>
</div>
```

- [ ] **Step 3: 添加 handleDownload 函数**

在 `fallbackCopy` 函数之后（约第 295 行）添加 handleDownload 函数：

```javascript
async function handleDownload() {
  try {
    const id = route.params.path;
    const url = `/api/requests/download/${id.split('/').map(encodeURIComponent).join('/')}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('下载失败');
    }

    const blob = await response.blob();
    const displayName = stripPrefix(request.value?.name || '需求');

    // 创建下载链接
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `${displayName}.zip`;
    document.body.appendChild(a);
    a.click();

    // 清理
    document.body.removeChild(a);
    window.URL.revokeObjectURL(downloadUrl);

    ElMessage.success('下载成功');
  } catch (error) {
    console.error(error);
    ElMessage.error('下载失败');
  }
}
```

- [ ] **Step 4: Commit**

```bash
git add src/views/Detail.vue
git commit -m "feat: add download button in Detail view"
```

---

### Task 4: Markdown 复制按钮

**Files:**
- Modify: `src/components/MarkdownViewer.vue`

- [ ] **Step 1: 导入图标**

修改第 75 行的图标导入，添加 CopyDocument 和 CircleCheck：

```javascript
import { Fold, Expand, CopyDocument, CircleCheck } from '@element-plus/icons-vue';
```

- [ ] **Step 2: 添加复制按钮模板**

将第 66-67 行的 `.markdown-viewer` div 结构修改为：

```vue
<!-- 内容区域 -->
<div class="markdown-content-wrapper">
  <!-- 复制按钮 -->
  <div class="copy-btn-wrapper" v-if="content">
    <el-tooltip content="复制 Markdown" placement="top">
      <el-button
        class="copy-btn"
        :icon="copied ? CircleCheck : CopyDocument"
        text
        @click="handleCopy"
      />
    </el-tooltip>
  </div>
  <div ref="contentRef" class="markdown-viewer" v-html="renderedContent"></div>
</div>
```

- [ ] **Step 3: 添加复制相关状态和函数**

在 `<script setup>` 中，在 `contentRef` 定义后（约第 98 行后）添加：

```javascript
const copied = ref(false);

// 复制 markdown 内容
async function handleCopy() {
  const text = props.content;
  if (!text) return;

  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
    } else {
      // fallback
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    copied.value = true;
    ElMessage.success('已复制到剪贴板');

    // 1秒后恢复
    setTimeout(() => {
      copied.value = false;
    }, 1000);
  } catch (e) {
    ElMessage.error('复制失败');
  }
}
```

- [ ] **Step 4: 导入 ElMessage**

在第 72 行的 Vue 导入语句中，确保 ElMessage 已导入（如果没有则添加）：

```javascript
import { ref, computed, watch, nextTick, onMounted } from 'vue';
import { marked } from 'marked';
import mermaid from 'mermaid';
import { Fold, Expand, CopyDocument, CircleCheck } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
```

- [ ] **Step 5: 添加复制按钮样式**

在 `<style scoped>` 区域末尾（约第 622 行前）添加：

```css
/* 内容容器 */
.markdown-content-wrapper {
  position: relative;
  flex: 1;
  min-height: 100%;
}

/* 复制按钮 */
.copy-btn-wrapper {
  position: absolute;
  top: 16px;
  right: 16px;
  z-index: 10;
}

.copy-btn {
  background: rgba(255, 255, 255, 0.8);
  border-radius: 6px;
  color: #666;
  padding: 8px;
}

.copy-btn:hover {
  background: rgba(255, 255, 255, 1);
  color: #4f46e5;
}

/* 让 markdown-viewer 继承原有样式 */
.markdown-content-wrapper .markdown-viewer {
  padding: 32px;
  background: white;
  border-radius: 8px;
  min-height: 100%;
  max-width: 100%;
  overflow-x: hidden;
  box-sizing: border-box;
}
```

- [ ] **Step 6: Commit**

```bash
git add src/components/MarkdownViewer.vue
git commit -m "feat: add copy button in MarkdownViewer"
```

---

### Task 5: 验证功能

- [ ] **Step 1: 启动开发服务器**

Run: `cd D:/PRDCloud && npm run dev`
Expected: 前端运行在 http://localhost:5173，后端运行在 http://localhost:3456

- [ ] **Step 2: 手动测试下载功能**

1. 打开一个需求详情页
2. 点击下载按钮
3. 验证 zip 文件下载成功，文件名去除前缀
4. 解压验证目录结构保持完整

- [ ] **Step 3: 手动测试复制功能**

1. 打开一个有 Markdown 文档的需求详情页
2. 点击右上角复制按钮
3. 验证按钮图标变为勾号，Toast 提示"已复制到剪贴板"
4. 粘贴验证内容为 markdown 原文

---

## 完成标志

- 下载 API 正常工作，返回 zip 流
- 下载按钮触发浏览器下载，文件名正确
- zip 包保持原有目录结构
- 复制按钮正确复制 markdown 原文
- 复制成功后按钮短暂变化 + Toast 提示