# 多工作区支持设计

## 背景

PRD Cloud 当前所有业务数据放在 `data/` 根目录下，不同业务的 P-/S- 文件夹混在一起。需要支持多工作区，让不同业务的数据物理隔离，同时部署在同一个服务实例中。

## 设计决策

- **访问方式**：URL 路径隔离（`/ws/:workspace/`），可直接分享链接
- **权限控制**：无，所有工作区对所有人可见，仅数据物理隔离
- **命名规则**：工作区文件夹自由命名，不需要前缀
- **工作区切换**：顶部栏左侧下拉选择器

## 数据目录结构

```
data/
├── 综合安全/              # 工作区（自由命名，非 . 开头）
│   ├── P-安全体检/
│   ├── P-安全巡检/
│   └── P-教育培训/
├── 云平台/
│   ├── P-武进云平台/
│   └── P-院事通/
└── 知识中台/
    └── P-知识中台/
```

- `data/` 下非 `.` 开头的子文件夹都视为工作区
- 工作区内保持现有 P-/S- 两层结构不变
- 现有 `data/` 下的 P-/S- 文件夹迁移到 `data/综合安全/` 下
- 收藏数据 `.stars.json` 按工作区独立存放

## API 设计

新增工作区列表接口，现有接口加上工作区前缀：

```
GET /api/workspaces                          # 列出所有工作区
GET /api/:workspace/requests                 # 工作区内的项目/需求列表
GET /api/:workspace/requests/:id             # 需求详情
GET /api/:workspace/requests/prototype/*     # 原型文件
GET /api/:workspace/requests/assets/*        # 静态资源
GET /api/:workspace/requests/download/*      # 下载 zip
```

### fileScanner 改动

- `scanRequests(workspace)` — 接收 workspace 参数，从 `data/工作区名/` 开始扫描
- `getRequestDetail(workspace, id)` — 接收 workspace 参数
- `getPrototypeFilePath(workspace, requestId, filePath)` — 接收 workspace 参数
- `scanWorkspaces()` — 新增，扫描 `data/` 下一级子文件夹，返回工作区列表

### 收藏隔离

- `.stars.json` 放在工作区目录下（`data/工作区名/.stars.json`）
- stars API 加上 workspace 参数

## 前端路由

```
/                         → 重定向到默认工作区（第一个）
/ws/:workspace/           → 首页（项目/需求列表）
/ws/:workspace/view/:path → 详情页
```

## 前端交互

- **工作区选择器**：顶部栏左侧，下拉列表显示所有工作区，当前高亮
- **URL 联动**：切换工作区 = 跳转到新工作区首页
- **收藏隔离**：每个工作区独立收藏列表
- **空工作区**：显示对应空状态提示

## 需要改动的文件

### 后端
- `services/fileScanner.js` — 所有方法加 workspace 参数，新增 scanWorkspaces()
- `routes/requests.js` — 路由加 workspace 前缀，安全检查路径调整
- `server.js` — 挂载新路由结构
- `routes/stars.js` — 收藏按工作区隔离

### 前端
- `src/router/index.js` — 新路由结构
- `src/api/requests.js` — API 调用带 workspace
- `src/api/stars.js` — stars API 带 workspace
- `src/views/Home.vue` — 工作区选择器 + 适配新路由
- `src/views/Detail.vue` — 适配新路由和 API
