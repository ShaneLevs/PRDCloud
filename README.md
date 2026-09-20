# PRD Cloud

一个内部文档和原型共享服务，用于在 Web 界面中并排查看 Markdown 文档和 HTML 原型。

## 功能特性

- 📄 **Markdown 文档查看** - 支持 Mermaid 图表渲染
- 🖼️ **HTML 原型预览** - 在 iframe 中嵌入原型
- ↔️ **分栏布局** - 可拖曳的分隔线调整左右视图比例
- 📂 **自动扫描** - 自动检测 `data/` 目录中的项目和需求
- ⭐ **收藏快捷方式** - 收藏项目或需求，置顶显示
- 🔧 **管理后台** - 文件管理、工作区创建/删除、重命名、上传等
- 🤖 **MCP 支持** - 提供 Model Context Protocol 接口供 AI 工具调用
- 🌐 **局域网访问** - 支持局域网内部署访问

## 技术栈

- **后端：** Node.js + Express
- **前端：** Vue 3 + Vite + TDesign Vue Next
- **图表：** Mermaid
- **协议：** MCP (Model Context Protocol)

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

## 数据结构（两层文件夹）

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
- `P-xxx` 文件夹 = 项目（可包含多个 `S-xxx` 需求）
- `S-xxx` 文件夹 = 需求（可独立存在或位于项目内）
- 非 `P-`/`S-` 前缀的文件夹会被忽略
- 显示名称时会去除前缀

## 项目结构

```
├── src/                 # Vue 前端源码
│   ├── views/           # 页面 (Home, Detail, Admin, PathError)
│   ├── components/      # 组件 (MarkdownViewer, PrototypeViewer)
│   ├── router/          # 路由
│   └── api/             # API 接口
├── routes/              # Express 路由
│   ├── requests.js      # 项目/需求数据接口
│   ├── stars.js          # 收藏接口
│   ├── admin.js         # 管理后台接口
│   └── mcp.js           # MCP 协议接口
├── services/            # 业务服务
│   ├── fileScanner.js   # 文件扫描器
│   └── mcpTools.js      # MCP 工具实现
├── data/                # 项目内容（Markdown + HTML 原型）
├── dist/                # 构建输出
├── server.js            # Express 入口
└── vite.config.js       # Vite 配置
```

## API 端点

```
# 工作区
GET  /api/workspaces                             # 列出所有工作区

# 项目和需求（需替换 :workspace 为工作区名称）
GET  /api/:workspace/requests                    # 列出工作区内所有项目和需求
GET  /api/:workspace/requests/:id                # 获取需求详情（id 可含斜杠）
GET  /api/:workspace/requests/prototype/:id/*    # 提供原型静态文件

# 收藏
GET  /api/:workspace/stars                       # 获取收藏列表
POST /api/:workspace/stars                       # 添加/取消收藏

# MCP 协议
POST /mcp/                                       # 全局 MCP 接口（所有工作空间，调用工具需指定 workspace）
POST /mcp/:workspace                             # 单工作空间 MCP 接口（无需指定 workspace）
GET  /mcp/usage-stats                            # MCP 调用量统计

# 管理后台
GET  /api/admin/files                            # 文件列表
POST /api/admin/files/upload                     # 上传文件
POST /api/admin/workspaces                       # 创建工作区
DELETE /api/admin/workspaces/:id                 # 删除工作区
```

**MCP 工具：**

- `list_files(workspace, path?, all?)` — 列出工作空间的逻辑文档树（P-项目 → S-需求 → 文档）。默认仅列 Markdown 文档，`all=true` 时列出需求下的所有文件（含 `原型/` 目录、图片、CSS/JS 资源）。每个文件名后括号内标注文件大小，便于判断是否需要读取。
- `read_file(workspace, path, offset?, limit?)` — 读取文件内容。支持 Markdown、HTML（含原型）、CSS/JS 等文本文件；图片（png/jpg/jpeg/gif/webp/bmp）以 base64 图片内容返回，上限 5MB。文本文件不超过 1MB 时整份返回；超过则返回开头 500 行并说明总行数，可用 `offset`（起始行号）/`limit`（行数，最多 5000）按行分段读取。
- `download_request(workspace, path, knownFingerprint?)` — 返回整个需求文件夹的 zip 下载链接和「内容指纹」，供 agent 下载到本地解压后用本地工具检索（文件多、文件大时比逐个 `read_file` 省 token）。带上上次的指纹调用，内容没变会直接回「已最新」；下载链接支持 `ETag`/`Last-Modified` 条件请求，`curl -z` 拿 304 不重复传输。
- `file_history(workspace, path, limit?, context?, ignoreWhitespace?, diff?)` — 查询某个文件的变更历史（类似 `git log -p`），返回每次变更的时间与行级 diff。数据来自 Syncthing 文件版本归档。
- `recent_changes(workspace, days?, limit?)` — 列出最近 N 天内变更过的文件（按时间倒序）。

路径格式为 `工作空间/P-项目/S-需求/文件`，原型文件为 `工作空间/P-项目/S-需求/原型/文件名.html`，文档引用的图片与文档同目录。文档页面和原型页面均有「复制 MCP 路径」按钮可直接复制路径。

## 部署

### 方式一：本地直接运行

```bash
npm run build        # 构建前端到 dist/
set NODE_ENV=production && node server.js
```

或使用一键脚本：

```bash
build.bat            # 安装依赖 + 构建前端
deploy.bat           # Docker 打包 + 部署到远程服务器
```

默认监听 `0.0.0.0:3456`，可通过 `PORT` 环境变量修改端口。

### 方式二：Docker 部署

项目提供多阶段 `Dockerfile`，自动完成前端构建和生产镜像打包：

```bash
# 构建镜像
docker build -t prdcloud .

# 运行容器
docker run -d --name prdcloud --restart unless-stopped \
  -p 3456:3456 \
  -v /opt/prdcloud/data:/app/data \
  prdcloud
```

- `-v /opt/prdcloud/data:/app/data` 将服务器目录挂载到容器内 `data/`，文档持久化存储在宿主机
- 容器内使用 `node:20-alpine`，镜像体积小
- 生产环境自动启用静态文件服务和 SPA fallback

### 方式三：一键远程部署（deploy.py）

`deploy.bat` 会调用 `deploy.py`，自动完成以下流程：

1. 本地构建 Docker 镜像
2. 导出并压缩镜像为 `.tar.gz`
3. 通过 SSH 上传到目标服务器
4. 导入镜像并重启容器

部署前需在 `deploy.py` 中配置服务器信息：

```python
SERVER_IP   = "192.168.x.x"   # 服务器 IP
SERVER_PORT = 22               # SSH 端口
SERVER_USER = "root"           # SSH 用户名
SERVER_PASS = "your-password"  # SSH 密码
SERVER_PATH = "/opt/prdcloud"  # 远程部署目录
```

运行：

```bash
deploy.bat
```

部署完成后访问 `http://<服务器IP>:3456`。

### 数据目录

无论哪种部署方式，`data/` 目录存放所有项目文档和原型。

- 服务器上对应路径：`/opt/prdcloud/data/`
- Docker 容器内路径：`/app/data/`
- 通过 `-v /opt/prdcloud/data:/app/data` 挂载，容器重建不丢失数据
- 文件夹遵循 `P-项目/S-需求` 命名规范（详见上方数据结构说明）

管理文档时直接操作服务器的 `/opt/prdcloud/data/` 目录即可，刷新页面自动生效。

## 开发指南

详见 [CLAUDE.md](./CLAUDE.md)。

## 许可证

私有项目 - 内部使用
