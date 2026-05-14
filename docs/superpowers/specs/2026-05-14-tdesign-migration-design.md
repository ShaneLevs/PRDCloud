# Element Plus 迁移到 TDesign 设计方案

## 概述

将 PRD Cloud 前端从 Element Plus 组件库迁移到 TDesign Vue Next，仅替换组件层，不改动任何业务逻辑。

## 依赖变更

| 移除 | 添加 |
|------|------|
| `element-plus` ^2.3.14 | `tdesign-vue-next` |
| `@element-plus/icons-vue` ^2.1.0 | `tdesign-icons-vue-next` |

## 图标映射

TDesign 图标是独立组件（非包裹式），导入方式为 `import { XxxIcon } from 'tdesign-icons-vue-next'`。

| Element Plus 图标 | TDesign 图标组件 | 用途 |
|---|---|---|
| `Collection` | `CollectionIcon` | Home 顶部品牌图标 |
| `FolderOpened` | `FolderOpenIcon` | Home 空状态图标 |
| `ArrowRight` | `ChevronRightIcon` | Home 卡片箭头 |
| `Star` | `StarIcon` | 未收藏星标 |
| `StarFilled` | `StarFilledIcon` | 已收藏星标 |
| `ArrowLeft` | `ChevronLeftIcon` | Detail 返回按钮图标 |
| `ArrowDown` | `ChevronDownIcon` | Detail 图标（已导入未使用） |
| `Document` | `FileIcon` | Detail 需求文档 Tab |
| `Monitor` | `DesktopIcon` | Detail 原型 Tab |
| `Grid` | `ViewModuleIcon` | Detail 并排查看 Tab |
| `Share` | `ShareIcon` | Detail 分享按钮 |
| `Download` | `DownloadIcon` | Detail 下载按钮 |
| `Fold` | `ChevronUpIcon` | MarkdownViewer 收起目录 |
| `Expand` | `ChevronDownIcon` | MarkdownViewer 展开目录 |
| `CopyDocument` | `FileCopyIcon` | MarkdownViewer 复制按钮 |
| `CircleCheck` | `CheckCircleIcon` | MarkdownViewer 复制成功 |

## 组件映射

### 直接替换（Element Plus → TDesign）

| 组件 | 文件 | 映射说明 |
|------|------|----------|
| `el-button` → `t-button` | Detail, MarkdownViewer | `type="text"` → `variant="text"`；`:icon="Xxx"` → `#icon` 插槽或内联图标组件 |
| `el-dialog` → `t-dialog` | Home | `v-model` → `v-model:visible`；`width="800px"` 保持；CSS 类名 `.el-dialog__*` → `.t-dialog__*` |
| `el-empty` → `t-empty` | Detail, PrototypeViewer | `description` 属性相同 |
| `el-tooltip` → `t-tooltip` | MarkdownViewer | `content` 属性相同；`placement` 属性相同 |
| `ElMessage.success/error` → `MessagePlugin.success/error` | Detail, MarkdownViewer | 从 `tdesign-vue-next` 导入 |

### 新增替换（原自定义 HTML → TDesign 组件）

| 原实现 | TDesign 组件 | 文件 | 说明 |
|--------|-------------|------|------|
| 自定义 `<span class="type-tag">` / `<span class="tag">` / `<span class="mini-tag">` | `t-tag` | Home | `.type-tag.project` → `t-tag theme="warning" variant="light"`；`.type-tag.requirement` → `t-tag theme="primary" variant="light"`；`.tag.doc` → `t-tag theme="primary" variant="light"`；`.tag.prototype` → `t-tag theme="success" variant="light"` |
| 自定义面包屑 `<div class="breadcrumb">` | `t-breadcrumb` + `t-breadcrumb-item` | Detail | 替换手写的面包屑 HTML |
| 自定义 Tab `<div class="tab-bar">` + `<button class="tab-btn">` | `t-tabs` + `t-tab-panel` | Detail | 替换手写的 Tab 切换按钮组 |
| 自定义加载骨架 `<div class="skeleton-card">` | `t-skeleton` | Home | 替换手写的 CSS 动画骨架屏 |

## 文件改动清单

### 1. `package.json`
- 移除 `element-plus` 和 `@element-plus/icons-vue`
- 添加 `tdesign-vue-next` 和 `tdesign-icons-vue-next`

### 2. `src/main.js`
- 移除 Element Plus 全局注册和图标循环注册
- 添加 TDesign 全局注册：`import TDesign from 'tdesign-vue-next'` + `app.use(TDesign)`
- 替换 CSS 引入：`import 'tdesign-vue-next/es/style/index.css'`

### 3. `src/views/Home.vue`
- 替换所有 `el-icon` → 直接使用图标组件（如 `<CollectionIcon size="24px" />`）
- 替换 `el-dialog` → `t-dialog`
- 替换 `<span class="type-tag">` → `<t-tag>`
- 替换 `<span class="tag">` → `<t-tag>`
- 替换 `<span class="mini-tag">` → `<t-tag size="small">`
- 替换加载骨架 → `t-skeleton`
- 替换空状态 → `t-empty`
- 更新图标导入：从 `@element-plus/icons-vue` → `tdesign-icons-vue-next`
- 更新 `:deep()` 样式选择器：`.el-*` → `.t-*`

### 4. `src/views/Detail.vue`
- 替换 `el-button` → `t-button`
- 替换 `el-icon` → 直接使用图标组件
- 替换 `el-empty` → `t-empty`
- 替换自定义面包屑 → `t-breadcrumb`
- 替换自定义 Tab → `t-tabs`
- 替换 `ElMessage` → `MessagePlugin`
- 更新图标导入
- 更新 `:deep()` 样式选择器

### 5. `src/components/MarkdownViewer.vue`
- 替换 `el-button` → `t-button`
- 替换 `el-icon` → 直接使用图标组件
- 替换 `el-tooltip` → `t-tooltip`
- 替换 `ElMessage` → `MessagePlugin`
- 更新图标导入

### 6. `src/components/PrototypeViewer.vue`
- 替换 `el-empty` → `t-empty`

## 不改动的部分

- 所有业务逻辑代码
- API 调用和数据处理
- 路由配置
- Mermaid 渲染逻辑
- 拖动分隔线逻辑
- 全屏模式逻辑
- 收藏/快捷方式逻辑
- 自定义布局 CSS（grid、flex 等，与组件无关的部分）
