# Element Plus → TDesign 迁移实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 PRD Cloud 前端从 Element Plus 组件库迁移到 TDesign Vue Next，仅替换组件层，不改动业务逻辑。

**Architecture:** 全局注册 TDesign 替换 Element Plus，逐文件替换组件标签、图标导入和 API 调用。图标从包裹式 `<el-icon><Xxx /></el-icon>` 改为内联式 `<XxxIcon />`。

**Tech Stack:** Vue 3, TDesign Vue Next, tdesign-icons-vue-next

---

## 文件变更总览

| 文件 | 操作 |
|------|------|
| `package.json` | 修改：替换依赖 |
| `src/main.js` | 修改：替换全局注册 |
| `src/views/Home.vue` | 修改：替换组件、图标、CSS |
| `src/views/Detail.vue` | 修改：替换组件、图标、API、CSS |
| `src/components/MarkdownViewer.vue` | 修改：替换组件、图标、API |
| `src/components/PrototypeViewer.vue` | 修改：替换 el-empty |

---

### Task 1: 更新依赖和入口文件

**Files:**
- Modify: `package.json`
- Modify: `src/main.js`

- [ ] **Step 1: 更新 package.json 依赖**

替换 Element Plus 依赖为 TDesign：

```json
{
  "dependencies": {
    "vue": "^3.3.4",
    "vue-router": "^4.2.4",
    "tdesign-vue-next": "^1.12.0",
    "tdesign-icons-vue-next": "^0.3.0",
    "marked": "^9.0.0",
    "mermaid": "^10.6.0",
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "archiver": "^7.0.1"
  }
}
```

- [ ] **Step 2: 替换 src/main.js 全局注册**

将整个文件替换为：

```javascript
import { createApp } from 'vue';
import TDesign from 'tdesign-vue-next';
import 'tdesign-vue-next/es/style/index.css';

import App from './App.vue';
import router from './router';

const app = createApp(App);

app.use(TDesign);
app.use(router);
app.mount('#app');
```

- [ ] **Step 3: 安装依赖并验证构建**

Run: `npm install && npm run build`
Expected: 构建成功（视图文件此时会编译报错，这是正常的，后续 Task 会修复）

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json src/main.js
git commit -m "chore: replace Element Plus with TDesign in dependencies and main.js"
```

---

### Task 2: 迁移 Home.vue

**Files:**
- Modify: `src/views/Home.vue`

- [ ] **Step 1: 替换 script 中的图标导入**

将第 165 行：
```javascript
import { Collection, FolderOpened, ArrowRight, Star, StarFilled } from '@element-plus/icons-vue';
```
替换为：
```javascript
import { CollectionIcon, FolderOpenIcon, ChevronRightIcon, StarIcon, StarFilledIcon } from 'tdesign-icons-vue-next';
```

- [ ] **Step 2: 替换品牌图标（第 6 行）**

将：
```html
<el-icon :size="24"><Collection /></el-icon>
```
替换为：
```html
<CollectionIcon size="24px" />
```

- [ ] **Step 3: 替换空状态图标（第 22 行）**

将：
```html
<el-icon :size="48"><FolderOpened /></el-icon>
```
替换为：
```html
<FolderOpenIcon size="48px" />
```

- [ ] **Step 4: 替换快捷方式区域的图标（第 31、53、57 行）**

第 31 行，将：
```html
<el-icon class="star-icon"><StarFilled /></el-icon>
```
替换为：
```html
<StarFilledIcon class="star-icon" />
```

第 53 行，将：
```html
<el-icon class="star starred" @click.stop="handleToggleStar(req.name)"><StarFilled /></el-icon>
```
替换为：
```html
<StarFilledIcon class="star starred" @click.stop="handleToggleStar(req.name)" />
```

第 57 行，将：
```html
<el-icon class="arrow"><ArrowRight /></el-icon>
```
替换为：
```html
<ChevronRightIcon class="arrow" />
```

- [ ] **Step 5: 替换全部项目区域的图标（第 80、103-107、111 行）**

第 80 行，将：
```html
<el-icon class="expand-icon"><ArrowRight /></el-icon>
```
替换为：
```html
<ChevronRightIcon class="expand-icon" />
```

第 103-107 行，将：
```html
<el-icon
  class="star"
  :class="{ starred: stars.includes(item.name) }"
  @click.stop="handleToggleStar(item.name)"
><StarFilled v-if="stars.includes(item.name)" /><Star v-else /></el-icon>
```
替换为：
```html
<StarFilledIcon
  v-if="stars.includes(item.name)"
  class="star starred"
  @click.stop="handleToggleStar(item.name)"
/>
<StarIcon
  v-else
  class="star"
  @click.stop="handleToggleStar(item.name)"
/>
```

第 111 行，将：
```html
<el-icon class="arrow"><ArrowRight /></el-icon>
```
替换为：
```html
<ChevronRightIcon class="arrow" />
```

- [ ] **Step 6: 替换弹窗中的图标（第 145-149、153 行）**

第 145-149 行，将：
```html
<el-icon
  class="star"
  :class="{ starred: stars.includes(req.name) }"
  @click.stop="handleToggleStar(req.name)"
><StarFilled v-if="stars.includes(req.name)" /><Star v-else /></el-icon>
```
替换为：
```html
<StarFilledIcon
  v-if="stars.includes(req.name)"
  class="star starred"
  @click.stop="handleToggleStar(req.name)"
/>
<StarIcon
  v-else
  class="star"
  @click.stop="handleToggleStar(req.name)"
/>
```

第 153 行，将：
```html
<el-icon class="arrow"><ArrowRight /></el-icon>
```
替换为：
```html
<ChevronRightIcon class="arrow" />
```

- [ ] **Step 7: 替换自定义标签为 t-tag 组件**

第 44 行，将：
```html
<span class="type-tag requirement">需求</span>
```
替换为：
```html
<t-tag theme="primary" variant="light" size="small">需求</t-tag>
```

第 76 行，将：
```html
<span class="type-tag project">项目</span>
```
替换为：
```html
<t-tag theme="warning" variant="light" size="small">项目</t-tag>
```

第 94 行，将：
```html
<span class="type-tag requirement">需求</span>
```
替换为：
```html
<t-tag theme="primary" variant="light" size="small">需求</t-tag>
```

第 48 行，将：
```html
<span v-if="req.hasDoc" class="tag doc">文档 {{ req.docList.length }}</span>
```
替换为：
```html
<t-tag v-if="req.hasDoc" theme="primary" variant="light" size="small">文档 {{ req.docList.length }}</t-tag>
```

第 49 行，将：
```html
<span v-if="req.hasPrototype" class="tag prototype">原型 {{ req.prototypeCount || 0 }}</span>
```
替换为：
```html
<t-tag v-if="req.hasPrototype" theme="success" variant="light" size="small">原型 {{ req.prototypeCount || 0 }}</t-tag>
```

第 98 行，将：
```html
<span v-if="item.hasDoc" class="tag doc">文档 {{ item.docList.length }}</span>
```
替换为：
```html
<t-tag v-if="item.hasDoc" theme="primary" variant="light" size="small">文档 {{ item.docList.length }}</t-tag>
```

第 99 行，将：
```html
<span v-if="item.hasPrototype" class="tag prototype">原型 {{ item.prototypeCount || 0 }}</span>
```
替换为：
```html
<t-tag v-if="item.hasPrototype" theme="success" variant="light" size="small">原型 {{ item.prototypeCount || 0 }}</t-tag>
```

弹窗内的 mini-tag（第 136、140、141 行）：

第 136 行，将：
```html
<span class="mini-tag requirement">需求</span>
```
替换为：
```html
<t-tag theme="primary" variant="light" size="small">需求</t-tag>
```

第 140 行，将：
```html
<span v-if="req.hasDoc" class="mini-tag doc">文档</span>
```
替换为：
```html
<t-tag v-if="req.hasDoc" theme="primary" variant="light" size="small">文档</t-tag>
```

第 141 行，将：
```html
<span v-if="req.hasPrototype" class="mini-tag prototype">原型</span>
```
替换为：
```html
<t-tag v-if="req.hasPrototype" theme="success" variant="light" size="small">原型</t-tag>
```

- [ ] **Step 8: 替换 el-dialog 为 t-dialog**

将第 120-156 行的：
```html
<el-dialog
  v-model="projectDialogVisible"
  :title="stripPrefix(currentProject?.name)"
  width="800px"
  class="project-dialog"
>
```
替换为：
```html
<t-dialog
  v-model:visible="projectDialogVisible"
  :header="stripPrefix(currentProject?.name)"
  width="800px"
  class="project-dialog"
  :footer="false"
>
```

将第 156 行的 `</el-dialog>` 替换为 `</t-dialog>`。

- [ ] **Step 9: 替换加载骨架为 t-skeleton**

将第 17 行的：
```html
<div v-for="i in 8" :key="i" class="skeleton-card"></div>
```
替换为：
```html
<t-skeleton v-for="i in 8" :key="i" theme="paragraph" animation="gradient" class="skeleton-card" />
```

- [ ] **Step 10: 更新 CSS 样式**

替换第 295-297 行的 `.brand :deep(.el-icon)` 为：
```css
.brand :deep(.t-icon) {
  color: #4f46e5;
}
```

删除第 337-339 行的 `.empty :deep(.el-icon)` 规则，替换为：
```css
.empty :deep(.t-icon) {
  margin-bottom: 16px;
}
```

删除第 409-425 行的 `.type-tag` 相关 CSS（`.type-tag`、`.type-tag.project`、`.type-tag.requirement`），因为已用 t-tag 替代。

删除第 449-463 行的 `.tag` 相关 CSS（`.tag`、`.tag.doc`、`.tag.prototype`），因为已用 t-tag 替代。

删除第 589-608 行的 `.mini-tag` 相关 CSS（`.mini-tag`、`.mini-tag.doc`、`.mini-tag.prototype`、`.mini-tag.requirement`），因为已用 t-tag 替代。

替换第 514-530 行的弹窗深度样式：
```css
:deep(.project-dialog) {
  border-radius: 12px;
}

:deep(.project-dialog .t-dialog__header) {
  padding: 20px 24px 16px;
  border-bottom: 1px solid #f0f0f0;
}

:deep(.project-dialog .t-dialog__header-content) {
  font-size: 18px;
  font-weight: 600;
}

:deep(.project-dialog .t-dialog__body) {
  padding: 20px 24px;
}
```

- [ ] **Step 11: 验证构建**

Run: `npm run build`
Expected: 构建成功，无编译错误

- [ ] **Step 12: Commit**

```bash
git add src/views/Home.vue
git commit -m "feat: migrate Home.vue from Element Plus to TDesign"
```

---

### Task 3: 迁移 Detail.vue

**Files:**
- Modify: `src/views/Detail.vue`

- [ ] **Step 1: 替换 script 中的图标和 API 导入**

将第 150 行：
```javascript
import { ArrowLeft, ArrowDown, Document, Monitor, Grid, Share, Download } from '@element-plus/icons-vue';
```
替换为：
```javascript
import { ChevronLeftIcon, FileIcon, DesktopIcon, ViewModuleIcon, ShareIcon, DownloadIcon } from 'tdesign-icons-vue-next';
```

将第 151 行：
```javascript
import { ElMessage } from 'element-plus';
```
替换为：
```javascript
import { MessagePlugin } from 'tdesign-vue-next';
```

- [ ] **Step 2: 替换所有 ElMessage 调用**

在 `handleShare` 函数（第 344-357 行）和 `fallbackCopy` 函数（第 359-373 行）和 `handleDownload` 函数（第 375-405 行）中：

将所有 `ElMessage.success(` 替换为 `MessagePlugin.success(`
将所有 `ElMessage.error(` 替换为 `MessagePlugin.error(`

具体位置：
- 第 350 行：`ElMessage.success` → `MessagePlugin.success`
- 第 368 行：`ElMessage.success` → `MessagePlugin.success`
- 第 370 行：`ElMessage.error` → `MessagePlugin.error`
- 第 400 行：`ElMessage.success` → `MessagePlugin.success`
- 第 403 行：`ElMessage.error` → `MessagePlugin.error`

- [ ] **Step 3: 替换返回按钮**

将第 6-13 行：
```html
<el-button
  :icon="ArrowLeft"
  text
  @click="goBack"
  class="back-btn"
>
  返回
</el-button>
```
替换为：
```html
<t-button
  variant="text"
  @click="goBack"
  class="back-btn"
>
  <template #icon><ChevronLeftIcon /></template>
  返回
</t-button>
```

- [ ] **Step 4: 替换自定义 Tab 栏为 t-tabs**

将第 23-51 行的自定义 tab-bar：
```html
<div class="header-center">
  <div class="tab-bar">
    <button class="tab-btn" :class="{ active: viewMode === 'doc' }" @click="viewMode = 'doc'">
      <el-icon><Document /></el-icon>
      <span>需求文档</span>
    </button>
    <button class="tab-btn" :class="{ active: viewMode === 'split' }" @click="viewMode = 'split'">
      <el-icon><Grid /></el-icon>
      <span>并排查看</span>
    </button>
    <button class="tab-btn" :class="{ active: viewMode === 'prototype' }" @click="viewMode = 'prototype'">
      <el-icon><Monitor /></el-icon>
      <span>原型</span>
    </button>
  </div>
</div>
```
替换为：
```html
<div class="header-center">
  <t-tabs v-model="viewMode" theme="card" size="medium">
    <t-tab-panel value="doc" :label="docTabLabel" />
    <t-tab-panel value="split" :label="splitTabLabel" />
    <t-tab-panel value="prototype" :label="protoTabLabel" />
  </t-tabs>
</div>
```

在 `<script setup>` 中添加（在 `const viewMode = ref('split');` 之后）：
```javascript
import { FileIcon, ViewModuleIcon, DesktopIcon } from 'tdesign-icons-vue-next';
// 注意：图标已在 Step 1 导入，此处不需要重复导入
```

以及标签渲染函数（在 script setup 区域内）：
```javascript
const docTabLabel = () => h('span', { style: 'display:flex;align-items:center;gap:6px' }, [h(FileIcon), '需求文档']);
const splitTabLabel = () => h('span', { style: 'display:flex;align-items:center;gap:6px' }, [h(ViewModuleIcon), '并排查看']);
const protoTabLabel = () => h('span', { style: 'display:flex;align-items:center;gap:6px' }, [h(DesktopIcon), '原型']);
```

并在 import 区域添加 `h`：
```javascript
import { ref, computed, onMounted, onUnmounted, watch, h } from 'vue';
```

- [ ] **Step 5: 替换自定义面包屑为 t-breadcrumb**

将第 14-19 行：
```html
<div class="breadcrumb">
  <span v-if="request?.projectName" class="breadcrumb-item project">{{ stripPrefix(request.projectName) }}</span>
  <span v-if="request?.projectName" class="breadcrumb-separator">/</span>
  <span class="breadcrumb-item">{{ stripPrefix(request?.name) }}</span>
</div>
```
替换为：
```html
<t-breadcrumb v-if="request?.projectName" separator="/">
  <t-breadcrumb-item>{{ stripPrefix(request.projectName) }}</t-breadcrumb-item>
  <t-breadcrumb-item>{{ stripPrefix(request?.name) }}</t-breadcrumb-item>
</t-breadcrumb>
<span v-else class="breadcrumb-single">{{ stripPrefix(request?.name) }}</span>
```

- [ ] **Step 6: 替换下载和分享按钮**

将第 56-63 行：
```html
<el-button
  :icon="Download"
  text
  @click="handleDownload"
  class="download-btn"
>
  下载
</el-button>
```
替换为：
```html
<t-button
  variant="text"
  @click="handleDownload"
  class="download-btn"
>
  <template #icon><DownloadIcon /></template>
  下载
</t-button>
```

将第 64-71 行：
```html
<el-button
  :icon="Share"
  text
  @click="handleShare"
  class="share-btn"
>
  分享
</el-button>
```
替换为：
```html
<t-button
  variant="text"
  @click="handleShare"
  class="share-btn"
>
  <template #icon><ShareIcon /></template>
  分享
</t-button>
```

- [ ] **Step 7: 替换 el-empty 为 t-empty**

将第 91 行：
```html
<el-empty v-else description="暂无文档" />
```
替换为：
```html
<t-empty v-else description="暂无文档" />
```

将第 131 行：
```html
<el-empty v-else-if="viewMode !== 'doc'" description="暂无原型" />
```
替换为：
```html
<t-empty v-else-if="viewMode !== 'doc'" description="暂无原型" />
```

- [ ] **Step 8: 更新 CSS**

删除第 481-518 行的旧 `.tab-bar`、`.tab-btn` 相关 CSS，因为已用 t-tabs 替代。

将第 438-463 行的面包屑 CSS 替换为：
```css
/* 面包屑样式 */
.breadcrumb-single {
  font-size: 16px;
  font-weight: 600;
  color: #1a1a1a;
}
```

- [ ] **Step 9: 验证构建**

Run: `npm run build`
Expected: 构建成功

- [ ] **Step 10: Commit**

```bash
git add src/views/Detail.vue
git commit -m "feat: migrate Detail.vue from Element Plus to TDesign"
```

---

### Task 4: 迁移 MarkdownViewer.vue

**Files:**
- Modify: `src/components/MarkdownViewer.vue`

- [ ] **Step 1: 替换 script 中的图标和 API 导入**

将第 88 行：
```javascript
import { Fold, Expand, CopyDocument, CircleCheck } from '@element-plus/icons-vue';
```
替换为：
```javascript
import { ChevronUpIcon, ChevronDownIcon, FileCopyIcon, CheckCircleIcon } from 'tdesign-icons-vue-next';
```

将第 89 行：
```javascript
import { ElMessage } from 'element-plus';
```
替换为：
```javascript
import { MessagePlugin } from 'tdesign-vue-next';
```

- [ ] **Step 2: 替换 ElMessage 调用**

将第 136 行 `ElMessage.success` 替换为 `MessagePlugin.success`
将第 143 行 `ElMessage.error` 替换为 `MessagePlugin.error`

- [ ] **Step 3: 替换目录收起按钮**

将第 25-33 行：
```html
<el-button
  class="toc-toggle-btn"
  type="text"
  size="small"
  @click="toggleToc"
  title="收起目录"
>
  <el-icon><Fold /></el-icon>
</el-button>
```
替换为：
```html
<t-button
  class="toc-toggle-btn"
  variant="text"
  size="small"
  @click="toggleToc"
  title="收起目录"
>
  <template #icon><ChevronUpIcon /></template>
</t-button>
```

- [ ] **Step 4: 替换浮动展开按钮图标**

将第 56 行：
```html
<el-icon><Expand /></el-icon>
```
替换为：
```html
<ChevronDownIcon />
```

- [ ] **Step 5: 替换复制按钮区域**

将第 70-77 行：
```html
<el-tooltip content="复制 Markdown" placement="top">
  <el-button
    class="copy-btn"
    :icon="copied ? CircleCheck : CopyDocument"
    text
    @click="handleCopy"
  />
</el-tooltip>
```
替换为：
```html
<t-tooltip content="复制 Markdown" placement="top">
  <t-button
    class="copy-btn"
    variant="text"
    @click="handleCopy"
  >
    <template #icon>
      <CheckCircleIcon v-if="copied" />
      <FileCopyIcon v-else />
    </template>
  </t-button>
</t-tooltip>
```

- [ ] **Step 6: 验证构建**

Run: `npm run build`
Expected: 构建成功

- [ ] **Step 7: Commit**

```bash
git add src/components/MarkdownViewer.vue
git commit -m "feat: migrate MarkdownViewer.vue from Element Plus to TDesign"
```

---

### Task 5: 迁移 PrototypeViewer.vue

**Files:**
- Modify: `src/components/PrototypeViewer.vue`

- [ ] **Step 1: 替换 el-empty**

将第 12 行：
```html
<el-empty description="暂无原型" />
```
替换为：
```html
<t-empty description="暂无原型" />
```

此文件无需修改 script，因为 TDesign 已在 main.js 全局注册。

- [ ] **Step 2: 验证构建**

Run: `npm run build`
Expected: 构建成功，无编译错误

- [ ] **Step 3: Commit**

```bash
git add src/components/PrototypeViewer.vue
git commit -m "feat: migrate PrototypeViewer.vue from Element Plus to TDesign"
```

---

### Task 6: 最终验证

- [ ] **Step 1: 完整构建验证**

Run: `npm run build`
Expected: 构建成功，无警告

- [ ] **Step 2: 开发服务器验证**

Run: `npm run dev`
Expected: 前端启动成功，访问页面无控制台错误

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "chore: complete Element Plus to TDesign migration"
```
