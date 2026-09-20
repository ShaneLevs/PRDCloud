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

**所有业务接口都按工作区划分**（工作区 = `data/` 下的一级目录，如 `theo`、`zyc`、`综合安全`）：

```
GET  /api/workspaces                         # 列出所有工作区 [{name, initials}]
GET  /api/:workspace/requests                # 列出该工作区的项目和需求
GET  /api/:workspace/requests/*splat         # 获取需求详情（id 可包含斜杠，需分段编码）
GET  /api/:workspace/requests/prototype/*    # 提供原型静态文件
GET  /api/:workspace/requests/assets/*       # 提供原型引用的图片等静态资源
GET  /api/:workspace/requests/download/*     # 下载需求打包文件
GET  /api/:workspace/stars                   # 收藏（快捷方式）
GET  /api/:workspace/groups                  # 分组
POST /mcp/                                   # MCP（全局，支持所有工作区）
POST /mcp/:workspace                         # MCP（单工作区）
GET  /mcp/usage-stats                        # MCP 调用量统计
```

**注意：** 不存在 `/api/requests` 这类不带工作区的接口，路由前缀是 `/api/:workspace/...`。

**重要：** 在 `routes/requests.js` 中，`/prototype/*` 路由必须定义在 `/*` 之前，否则通配符路由会先匹配。

## MCP 服务

**实现：** `routes/mcp.js` 注册工具，`services/mcpTools.js`（读文件）/ `services/fileHistory.js`（变更历史）实现逻辑。

**提供的工具：**

| 工具 | 作用 | 数据来源 |
| --- | --- | --- |
| `list_files` | 列出 P-项目/S-需求 逻辑文档树，每个文件附大小 | 文件系统 |
| `read_file` | 读取文档、原型 HTML、图片（图片按 base64 返回）；文本文件上限 1MB，超过提示改用 `download_request` | 文件系统 |
| `download_request` | 返回整个需求文件夹的 zip 下载链接 + 内容指纹，agent 自行下载解压后本地检索 | 文件系统 |
| `file_history` | 查询某文件的变更历史，返回行级 diff（类似 `git log -p`） | Syncthing 归档 |
| `recent_changes` | 列出最近 N 天内变更过的文件 | Syncthing 归档 |

新增工具时需要同步三处：单工作区版（`createMcpServer`）、全局版（`createGlobalMcpServer`），以及调用量统计（`Home.vue` 中按工具名动态渲染，无需改前端）。

**`download_request` 的更新机制（重点）：** 返回的「内容指纹」由需求文件夹内所有文件的相对路径 + 大小 + mtime 哈希而成（`fileScanner.js` 的 `getFolderFingerprint`，只读元数据不读内容）。调用方把指纹存在本地，**每次开始处理某需求前**先带 `knownFingerprint` 调一次 —— 一致则只回「已最新」，不一致才提示重新下载；这条工作流写在两个版本的工具描述（`DOWNLOAD_TOOL_DESC`）里，是"定期更新"唯一的抓手（服务端无法主动通知，只能靠调用方按描述自查）。同一指纹同时用作打包接口的 `ETag`，并配 `Last-Modified`，因此 `curl -z` / `If-None-Match` 条件下载也能拿到 304，不会重复传输（见 `routes/requests.js` 的 `/download/*splat`）。

**下载链接的地址来源：** `routes/mcp.js` 的 `resolveBaseUrl(req)` 优先读 `PUBLIC_BASE_URL` 环境变量，否则取当前请求的 `Host` —— agent 能连到我们的地址，就是它请求时用的地址，局域网 IP / localhost 都自动正确。

## Syncthing 文件版本（变更历史）

**背景：** `data/` 下的工作区由产品经理通过 Syncthing 同步到服务器。服务器上的三个文件夹（`theo`/`zyc`/`综合安全`）类型为 `receiveonly`，并启用了**简单文件版本控制**；文件被同步覆盖或删除时，Syncthing 把旧内容**完整归档**（整份副本，不是增量补丁）。

**落盘规则（`services/fileHistory.js` 依赖这套约定）：**

```
P-项目/S-需求/文档.md
  → <工作区>/.stversions/P-项目/S-需求/文档~20260918-172807.md
```

- 归档目录：工作区**根目录**下的 `.stversions/`（Docker 部署下即 `/app/data/<工作区>/.stversions`，已随 `-v data:/app/data` 挂载，容器内可直接读）
- 目录结构**镜像**原目录，时间戳插在**扩展名之前**：`原名~YYYYMMDD-HHMMSS.扩展名`
- 归档文件的 **mtime = 该版本内容最后写入的时刻**；**文件名时间戳 = 该版本被下一次修改覆盖的时刻**。两者含义不同，做变更时间线时不能混用

**时区：** 文件名里的时间戳由 Syncthing 按**宿主机本地时间**写入，不含时区信息；而容器一般跑在 UTC（宿主机是 CST，差 8 小时）。`fileHistory.js` 因此用固定的 `TZ_OFFSET_MINUTES`（默认 +08:00，可用环境变量 `HISTORY_TZ_OFFSET_MINUTES` 覆盖）统一解析时间戳和格式化输出，**不要**改成依赖运行环境的本地时区，否则同一条记录里会出现两种时间基准。

**两个必须知道的限制：**
- 版本控制只归档**从其他设备同步过来的变更**，服务器本地改动不会归档
- 只记录**启用之后**的变更，之前的历史无法追溯

**扫描器兼容：** `.stversions` 里会出现 `P-项目/S-需求` 同名目录，`services/fileScanner.js` 中每处目录遍历都用 `entry.name.startsWith('.')` 跳过点开头的目录，新增扫描逻辑时必须保留这个过滤，否则首页会扫出重复项目。

## 跨平台兼容性

**开发环境：Windows，部署环境：Linux 服务器。** 所有代码必须同时兼容两个平台。

**路径处理：**
- 始终使用 `path.join()` / `path.resolve()`，禁止硬编码 `\` 或 `/`
- 路径检查使用 `path.sep`：`resolved.startsWith(DATA_ROOT + path.sep)`
- 前端路由/API 中的逻辑路径统一使用 `/` 分隔

**文件系统差异：**
- Linux 文件系统区分大小写，Windows 不区分 — 文件名引用需保持一致的大小写
- `fs.rename()` 在 Docker 跨设备场景会报 `EXDEV` 错误，跨分区移动文件请用 `copyFile + unlink`
- `multer` 在 Linux 上解析中文文件名默认用 UTF-8，Windows 上可能用 latin1 — 上传文件需显式处理编码

**API 响应类型校验：**
- 后端 API 返回对象数组（如 `[{name, initials}]`）时，前端使用前确认字段名和类型
- 若将整个对象当作字符串使用，JS 会静默转换为 `"[object Object]"`，导致路径错误而不报类型异常
- **典型 bug：** `Admin.vue` 中 `initTree()` 曾将 `ws` 对象直接赋给 tree node 的 `value`，导致 `fs.stat('/app/data/[object Object]')`

**路径编码：**
- 路由使用正则匹配含斜杠路径：`path: '/view/:path(.*)'`
- API 调用时需分段编码：`id.split('/').map(encodeURIComponent).join('/')`
- 服务端使用 `decodeURIComponent()` 解码

**项目卡片交互：**
- 项目卡片点击后打开弹窗显示内部需求列表
- 收藏功能作为"快捷方式"：收藏的项目/需求同时出现在顶部快捷方式和主列表中

**Mermaid 渲染：** 在 `MarkdownViewer.vue` 中查找 `language-mermaid` 代码块并调用 `mermaid.render()`。

**分栏视图：** `Detail.vue` 中拖动分隔线时使用 body 级别的鼠标事件监听器和遮罩层防止 iframe 捕获事件。
