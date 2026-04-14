---
name: Download and Copy Features
description: 需求下载为 zip + Markdown 复制按钮功能设计
type: project
---

# 需求下载与 Markdown 复制功能设计

日期：2026-04-14

## 功能一：下载需求为 zip

### 前端改动（Detail.vue）

在 `header-right` 区域的分享按钮旁边添加下载按钮：

```vue
<el-button
  :icon="Download"
  text
  @click="handleDownload"
  class="download-btn"
>
  下载
</el-button>
```

新增 `handleDownload` 函数：
- 调用 `/api/requests/download/:id` API
- 使用 `responseType: 'blob'` 获取二进制数据
- 创建 Blob 并触发浏览器下载
- 文件名去除 P-/S- 前缀（与面包屑显示一致）

### 后端改动

新增下载 API：

```
GET /api/requests/download/:id
```

**实现细节**：
- 使用 `archiver` 库递归打包需求文件夹所有内容
- 保持原有目录结构（包括 `原型/` 文件夹及其资源）
- 流式返回 zip，无需临时文件
- 返回 `Content-Type: application/zip`
- 设置 `Content-Disposition` 头，文件名去除前缀

**路由顺序**：
放在 `/prototype/*` 之后、`/*` 通配路由之前。

**错误处理**：
- 需求不存在时返回 404
- 打包失败时返回 500

### zip 包内部结构

保持完整结构，例如：
```
登录优化/
├── 需求文档.md
├── 设计说明.md
└── 原型/
    ├── index.html
    ├── styles.css
    └── images/
        └── logo.png
```

## 功能二：Markdown 复制按钮

### 改动位置

直接修改 `MarkdownViewer.vue`。

### 按钮样式

在 `.markdown-viewer` div 内添加固定位置的复制按钮：
- 仅显示图标（使用 `CopyDocument` 图标）
- 位置：右上角，padding 16px
- 悬停显示 tooltip "复制 Markdown"
- 样式：半透明背景，悬停时加深

### 交互反馈

- 复制成功：图标短暂变为勾号，1秒后恢复原样
- 同时显示 `ElMessage.success('已复制到剪贴板')`
- 复制失败：显示 `ElMessage.error('复制失败')`

### 实现要点

- 复制内容为 `props.content`（当前 markdown 原始内容）
- 使用 `navigator.clipboard.writeText()` API
- 兼容不支持 clipboard API 的浏览器，使用 fallback textarea 方案

## 依赖

- 新增后端依赖：`archiver`（约 50KB）
- 前端图标：`Download`、`CopyDocument`、`CircleCheck`（element-plus icons-vue）