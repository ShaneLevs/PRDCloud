# CLAUDE.md

本文件为 Claude Code (claude.ai/code) 提供在本仓库中进行代码开发的指导。

## 项目概述

PRD Cloud 是一个内部文档和原型共享服务。它扫描 `data/` 目录中包含 Markdown 文件（文档）和 HTML 原型的文件夹，然后在具有并排查看功能的 Web 界面中展示它们。

## 技术架构

**技术栈：** Node.js + Express + Vue 3 + Vite + Element Plus

**项目结构：**
- `data/` - 用户内容（包含 `.md` 文件和/或 `原型/` 子文件夹的文件夹）
- `src/` - Vue 3 前端源码
- `routes/` - Express 路由
- `services/` - Express 服务（文件扫描器）
- `dist/` - 构建输出

**核心组件：**
- `src/components/MarkdownViewer.vue` - 渲染 Markdown，支持 Mermaid 图表
- `src/components/PrototypeViewer.vue` - 在 iframe 中嵌入 HTML 原型
- `src/views/Detail.vue` - 可拖曳分隔线的分栏布局
- `services/fileScanner.js` - 读取 `data/` 目录并返回文件夹元数据

## 开发命令

```bash
# 安装依赖
npm install

# 开发（同时运行前端和后端）
npm run dev                    # 前端在 :5173，后端在 :3456

# 生产构建
npm run build                  # 构建到 dist/
npm run lan                    # 构建 + 启动生产服务器（支持局域网访问）
```

**Windows 启动器：**
- 双击 `start.bat` 自动构建（如需要）并启动生产服务器
- 访问地址 `http://localhost:3456` 或局域网 IP

## 数据结构

`data/` 中的每个文件夹代表一个项目：

```
data/
├── Project-A/
│   ├── 需求文档.md           # Markdown 文件显示在文档标签页中
│   ├── 设计说明.md
│   └── 原型/                # "原型" 文件夹存放 HTML 原型
│       ├── index.html
│       └── 流程图.html
└── Project-B/
    └── ...
```

**API 端点：**
- `GET /api/requests` - 列出所有项目及其元数据
- `GET /api/requests/:id` - 获取项目详情（文档内容 + 原型列表）
- `GET /api/requests/prototype/:id/*` - 提供原型静态文件

## 重要实现细节

**Mermaid 渲染：** 在 `src/components/MarkdownViewer.vue` 中，Mermaid 图表通过查找带有 `language-mermaid` 类的代码块并调用 `mermaid.render()` 在客户端渲染。

**原型路径：** 路径中的中文字符通过 `routes/requests.js` 中的 `decodeURIComponent()` 处理。

**分栏视图：** `src/views/Detail.vue` 中的可拖曳分隔线在拖动期间使用 document body 上的鼠标事件监听器，并使用遮罩层防止 iframe 捕获事件。

**文件监听：** 在开发环境中，前端使用 Vite HMR，后端使用 nodemon 自动重启。数据更改需要刷新页面。

**局域网访问：** 服务器绑定到 `0.0.0.0`（在 `server.js` 中设置）。

## 常见任务

**添加新项目：** 在 `data/` 中创建文件夹并添加文件。无需代码更改。

**修改 API 响应：** 编辑 `services/fileScanner.js`（扫描器）或 `routes/requests.js`（端点）。

**添加组件：** 在 `src/components/` 中创建，导入并在视图中使用。

**样式：** 使用 Element Plus + 作用域 CSS。全局样式在组件 `<style>` 代码块中定义。
