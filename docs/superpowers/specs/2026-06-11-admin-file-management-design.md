# Admin File Management Page - Design Spec

**Date:** 2026-06-11
**Status:** Approved

## Overview

Add a backend file management page accessible at `/admin` that allows browsing, deleting, downloading, uploading, and previewing all files across all workspaces under the `data/` directory.

## Requirements

1. **URL:** `/admin` — accessible without authentication
2. **File scope:** All files in all workspaces under `data/`, including non-P-/S- prefixed folders
3. **Operations:** View, delete, download, upload files; create new folders
4. **Text preview:** Support common text file formats with inline preview
5. **No authentication required** — consistent with existing `?admin=1` approach

## Architecture

**Approach:** SPA page within the existing Vue 3 application (方案 A)

- New Vue route: `/admin` → `Admin.vue`
- New Express routes: `/api/admin/*` → `routes/admin.js`
- New frontend API module: `src/api/admin.js`

## Backend API

New route file `routes/admin.js`, mounted at `/api/admin` in `server.js`.

### Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/admin/files?path=` | List directory contents (files and subdirectories) |
| GET | `/api/admin/files/download?path=` | Download a single file |
| GET | `/api/admin/files/preview?path=` | Preview text file content |
| POST | `/api/admin/files/upload` | Upload file(s) (multipart/form-data) |
| DELETE | `/api/admin/files?path=` | Delete a file or directory |
| POST | `/api/admin/files/mkdir` | Create a new folder |

### Directory Listing Response

```json
{
  "path": "综合安全/P-安全体检",
  "items": [
    {
      "name": "S-需求A",
      "type": "directory",
      "size": 0,
      "updateTime": "2025-01-01T00:00:00Z",
      "children": 3
    },
    {
      "name": "需求文档.md",
      "type": "file",
      "size": 2048,
      "updateTime": "2025-01-01T00:00:00Z",
      "ext": "md",
      "previewable": true
    }
  ]
}
```

### Security

- All path parameters resolved via `path.resolve()` + prefix check to prevent traversal outside `data/`
- Delete operations restricted to `data/` contents only
- Upload file size limit: 50MB
- Path traversal protection on all endpoints

### Text Preview

- **Supported extensions:** `.md`, `.txt`, `.json`, `.js`, `.ts`, `.css`, `.html`, `.xml`, `.yaml`, `.yml`, `.csv`, `.log`, `.py`, `.java`, `.c`, `.cpp`, `.h`, `.sh`, `.bat`, `.sql`, `.env`, `.ini`, `.conf`, `.vue`, `.jsx`, `.tsx`
- **Encoding:** Try UTF-8 first, fallback to GBK (common on Chinese Windows)
- **Size limit:** Files > 1MB are not previewed; user is prompted to download instead

## Frontend

### Route

```js
{ path: '/admin', name: 'Admin', component: () => import('../views/Admin.vue') }
```

### Page Layout (Admin.vue)

```
┌─────────────────────────────────────────────────┐
│  📁 文件管理          [工作区选择 ▼]            │
├──────────────┬──────────────────────────────────┤
│  文件树       │  面包屑: 综合安全 > P-安全体检   │
│              │                                  │
│  ▶ 综合安全  │  ┌────┬────┬────┬────┬────┐     │
│  ▶ 工作区2   │  │名称│类型│大小│时间│操作│     │
│              │  ├────┼────┼────┼────┼────┤     │
│              │  │... │... │... │... │⬇⌦👁│     │
│              │  └────┴────┴────┴────┴────┘     │
│              │                                  │
│              │  [上传] [新建文件夹]              │
└──────────────┴──────────────────────────────────┘
```

### Components Used

- `t-tree` — File directory tree (lazy-loaded children)
- `t-table` — File list with columns: name, type, size, update time, actions
- `t-dialog` — Confirm delete, upload dialog, new folder dialog
- `t-drawer` — Text preview drawer
- `t-upload` — File upload component
- `t-breadcrumb` — Breadcrumb navigation
- `t-button` / `t-icon` — Action buttons

### File Operations

- **Delete:** Confirmation dialog → DELETE API → refresh list
- **Download:** Direct link to download API endpoint
- **Upload:** Dialog with file selector + target directory (current selection), supports multiple files
- **New folder:** Dialog with folder name input → mkdir API → refresh tree
- **Preview:** Click preview icon → fetch content via preview API → render in drawer
  - `.md` files: Rendered via `MarkdownViewer.vue`
  - Other text: Displayed in `<pre>` with line numbers, monospace font

### File Tree

- Root nodes are workspace directories (from `/api/workspaces`)
- Children loaded on expand (lazy loading)
- Clicking a tree node updates the right-side file list
- Tree auto-refreshes after upload/delete/mkdir operations

## Implementation Details

### Server.js Changes

```js
import adminRoutes from './routes/admin.js';
app.use('/api/admin', adminRoutes);
```

### Router Changes

Add `/admin` route to `src/router/index.js`.

### Error Handling

All API errors return: `{ error: string, code: number }`
Frontend displays errors via `t-message` (MessagePlugin.error).

### Batch Operations

Not included in V1. Users operate on files one at a time.

## Files to Create/Modify

| File | Action | Description |
|------|--------|-------------|
| `routes/admin.js` | Create | Backend API for file operations |
| `src/views/Admin.vue` | Create | Admin file management page |
| `src/api/admin.js` | Create | Frontend API calls for admin endpoints |
| `server.js` | Modify | Register admin routes |
| `src/router/index.js` | Modify | Add /admin route |
