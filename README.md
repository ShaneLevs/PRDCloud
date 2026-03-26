# PRD Cloud

一个内部文档和原型共享服务，用于在 Web 界面中并排查看 Markdown 文档和 HTML 原型。

## 功能特性

- 📄 **Markdown 文档查看** - 支持 Mermaid 图表渲染
- 🖼️ **HTML 原型预览** - 在 iframe 中嵌入原型
- ↔️ **分栏布局** - 可拖曳的分隔线调整左右视图比例
- 📂 **自动扫描** - 自动检测 `data/` 目录中的项目
- 🌐 **局域网访问** - 支持局域网内部署访问

## 技术栈

- **后端：** Node.js + Express
- **前端：** Vue 3 + Vite + Element Plus
- **图表：** Mermaid

## 快速开始

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

- 前端：`http://localhost:5173`
- 后端：`http://localhost:3456`

### 生产部署

```bash
npm run lan
```

或使用 Windows 启动器：

```bash
start.bat
```

访问 `http://localhost:3456` 或局域网 IP。

## 项目结构

```
├── src/             # Vue 前端源码
│   ├── components/  # 组件
│   ├── views/       # 页面
│   ├── router/      # 路由
│   └── api/         # API 接口
├── routes/          # Express 路由
├── services/        # Express 服务
├── data/            # 项目内容（Markdown + HTML 原型）
├── dist/            # 构建输出
├── server.js        # Express 入口
├── vite.config.js   # Vite 配置
└── package.json     # 依赖配置
```

## 添加项目

在 `data/` 目录中创建文件夹，添加 Markdown 文件和/或 `原型/` 子文件夹：

```
data/
└── 我的项目/
    ├── 需求文档.md
    ├── 设计说明.md
    └── 原型/
        ├── index.html
        └── 流程.html
```

刷新页面即可看到新项目。

## 开发指南

详见 [CLAUDE.md](./CLAUDE.md)。

## 许可证

私有项目 - 内部使用
