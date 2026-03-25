# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

PRD Cloud is an internal document and prototype sharing service. It scans the `data/` directory for folders containing Markdown files (docs) and HTML prototypes, then presents them in a web interface with side-by-side viewing capabilities.

## Architecture

**Stack:** Node.js + Express + Vue 3 + Vite + Element Plus

**Structure:**
- `data/` - User content (folders with `.md` files and/or `原型/` subfolder containing `.html` files)
- `server/` - Express API (port 3000)
- `client/` - Vue 3 SPA (port 5173 in dev, or served as static files in production)

**Key Components:**
- `MarkdownViewer.vue` - Renders Markdown with Mermaid diagram support
- `PrototypeViewer.vue` - Embeds HTML prototypes in iframe
- `Detail.vue` - Split-view layout with draggable divider
- `fileScanner.js` - Reads `data/` directory and returns folder metadata

## Development Commands

```bash
# Install dependencies (run in all three directories)
npm install                    # Root (has concurrently for running both)
cd server && npm install      # Express server
cd client && npm install      # Vue frontend

# Development (runs both client and server)
npm run dev                    # Client on :5173, server on :3000

# Production build
npm run build                  # Builds client to client/dist
npm run lan                    # Build + start production server (LAN accessible)

# Individual services
npm run server                 # Just the Express API
npm run client                 # Just the Vite dev server
```

**Windows Launcher:**
- Double-click `start.bat` to auto-build (if needed) and start production server
- Access at `http://localhost:3000` or LAN IP

## Data Structure

Each folder in `data/` represents a project:

```
data/
├── Project-A/
│   ├── 需求文档.md           # Markdown files shown in document tab
│   ├── 设计说明.md
│   └── 原型/                # "原型" folder with HTML prototypes
│       ├── index.html
│       └── 流程图.html
└── Project-B/
    └── ...
```

**API Endpoints:**
- `GET /api/requests` - List all projects with metadata
- `GET /api/requests/:id` - Get project details (docs content + prototype list)
- `GET /api/requests/prototype/:id/*` - Serve prototype static files

## Important Implementation Details

**Mermaid Rendering:** In `MarkdownViewer.vue`, mermaid diagrams are rendered client-side by finding code blocks with `language-mermaid` class and calling `mermaid.render()`.

**Prototype Paths:** Chinese characters in paths are handled via `decodeURIComponent()` in `server/routes/requests.js`.

**Split View:** The draggable divider in `Detail.vue` uses mouse event listeners on document body during drag, with an overlay to prevent iframe from capturing events.

**File Watching:** In development, server uses nodemon; client uses Vite HMR. Data changes require a page refresh (no hot reload for file system).

**LAN Access:** Server binds to `0.0.0.0` (set in `server/index.js`). Use `npm run lan` or `start.bat` for LAN deployment.

## Common Tasks

**Add new project:** Create folder in `data/` and add files. No code changes needed.

**Modify API response:** Edit `server/services/fileScanner.js` (scanner) or `server/routes/requests.js` (endpoints).

**Add component:** Create in `client/src/components/`, import and use in views.

**Styling:** Uses Element Plus + scoped CSS. Global styles in component `<style>` blocks.
