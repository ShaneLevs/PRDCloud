# CLAUDE.md

本文件为 Claude Code (claude.ai/code) 提供在本仓库中进行代码开发的指导。

## 项目概述

PRD Cloud 是一个内部文档和原型共享服务。它扫描 `data/` 目录中包含 Markdown 文件（文档）和 HTML 原型的文件夹，然后在具有并排查看功能的 Web 界面中展示它们。

## 技术架构

**技术栈：** Node.js + Express + Vue 3 + Vite + TDesign

**项目结构：**
- `data/` - 用户内容（项目和需求文件夹）
- `src/` - Vue 3 前端源码
- `routes/` - Express 路由
- `services/` - Express 服务（文件扫描器）
- `dist/` - 构建输出

**核心组件：**
- `src/views/Home.vue` - 首页，展示项目/需求列表、快捷方式、项目弹窗
- `src/views/Detail.vue` - 详情页，可拖曳分隔线的分栏布局
- `src/components/MarkdownViewer.vue` - 渲染 Markdown，支持 Mermaid 图表
- `src/components/PrototypeViewer.vue` - 在 iframe 中嵌入 HTML 原型
- `services/fileScanner.js` - 扫描 `data/` 目录，识别两层结构

## 开发命令

```bash
npm install          # 安装依赖
npm run dev          # 开发模式（前端 :5173，后端 :3456）
npm run build        # 构建到 dist/
npm run lan          # 构建 + 启动生产服务器（支持局域网访问）
```

**Windows 启动器：** 双击 `start.bat`
**Windows 打包：** 双击 `build.bat`（生产打包请使用此方式）

## 数据结构（两层文件夹结构）

系统只识别特定前缀的文件夹，其他文件夹会被忽略：

```
data/
├── P-项目名称/                    # P- 前缀 = 项目
│   ├── S-需求A/                   # S- 前缀 = 需求
│   │   ├── 需求文档.md
│   │   └── 原型/
│   │       └── index.html
│   └── S-需求B/
│       └── 设计说明.md
├── P-另一个项目/
│   └── S-需求C/
└── S-独立需求/                    # S- 需求也可独立存在于根目录
    └── 需求文档.md
```

**识别规则：**
- `P-xxx` 文件夹 = 项目（可包含多个 S-xxx 需求）
- `S-xxx` 文件夹 = 需求（可独立存在或位于项目内）
- 非 P-/S- 前缀的文件夹会被忽略
- 显示名称时会去除 P-/S- 前缀

**ID 格式：**
- 独立需求：`S-需求名称`
- 项目内需求：`P-项目名称/S-需求名称`（使用斜杠分隔）

## API 端点

```
GET /api/requests                        # 列出所有项目和需求
GET /api/requests/:id                    # 获取需求详情（id 可包含斜杠）
GET /api/requests/prototype/:id/*        # 提供原型静态文件
```

**重要：** 在 `routes/requests.js` 中，`/prototype/*` 路由必须定义在 `/*` 之前，否则通配符路由会先匹配。

## 关键实现细节

**路径编码：**
- 路由使用正则匹配含斜杠路径：`path: '/view/:path(.*)'`
- API 调用时需分段编码：`id.split('/').map(encodeURIComponent).join('/')`
- 服务端使用 `decodeURIComponent()` 解码

**项目卡片交互：**
- 项目卡片点击后打开弹窗显示内部需求列表
- 收藏功能作为"快捷方式"：收藏的项目/需求同时出现在顶部快捷方式和主列表中

**Mermaid 渲染：** 在 `MarkdownViewer.vue` 中查找 `language-mermaid` 代码块并调用 `mermaid.render()`。

**分栏视图：** `Detail.vue` 中拖动分隔线时使用 body 级别的鼠标事件监听器和遮罩层防止 iframe 捕获事件。
