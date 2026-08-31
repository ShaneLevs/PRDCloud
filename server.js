import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { networkInterfaces } from 'os';
import { scanWorkspaces } from './services/fileScanner.js';
import requestRoutes from './routes/requests.js';
import starRoutes from './routes/stars.js';
import mcpRoutes from './routes/mcp.js';
import { getWorkspaceInitials } from './services/mcpTools.js';
import adminRoutes from './routes/admin.js';
import groupRoutes from './routes/groups.js';
import multer from 'multer';
import iconv from 'iconv-lite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3456;

app.use(cors());
app.use(express.json());

// 工作区列表 API
app.get('/api/workspaces', async (req, res) => {
  try {
    const names = await scanWorkspaces();
    const workspaces = names.map(name => ({
      name,
      initials: getWorkspaceInitials(name)
    }));
    res.json(workspaces);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 工作区路由：注入 workspace 参数
app.use('/api/:workspace/requests', (req, res, next) => {
  req.workspace = req.params.workspace;
  next();
}, requestRoutes);

app.use('/api/:workspace/stars', (req, res, next) => {
  req.workspace = req.params.workspace;
  next();
}, starRoutes);

app.use('/api/:workspace/groups', (req, res, next) => {
  req.workspace = req.params.workspace;
  next();
}, groupRoutes);

// MCP 全局路由（支持所有工作空间，URL 不带工作空间名）
// 必须在 /mcp/:workspace 之前注册，否则 /mcp 会被 :workspace 捕获
app.use('/mcp/', mcpRoutes);

// MCP 路由：注入 workspace 参数（单工作空间模式）
app.use('/mcp/:workspace', (req, res, next) => {
  req.workspace = req.params.workspace;
  next();
}, mcpRoutes);

// Admin 文件管理路由
app.use('/api/admin', adminRoutes);

// Admin 文件上传端点
const upload = multer({
  dest: path.join(__dirname, '.tmp-uploads'),
  limits: { fileSize: 50 * 1024 * 1024 }
});
app.post('/api/admin/files/upload', upload.array('files', 20), async (req, res) => {
  try {
    const relativePath = req.body.path || '';
    const targetDir = path.resolve(process.cwd(), 'data', relativePath);
    const dataRoot = path.resolve(process.cwd(), 'data');
    if (!targetDir.startsWith(dataRoot + path.sep) && targetDir !== dataRoot) {
      if (req.files) { for (const file of req.files) { try { await fs.promises.unlink(file.path); } catch {} } }
      return res.status(403).json({ error: '禁止访问：路径越界' });
    }
    try {
      const stat = await fs.promises.stat(targetDir);
      if (!stat.isDirectory()) return res.status(400).json({ error: '目标路径不是目录' });
    } catch {
      return res.status(400).json({ error: '目标目录不存在' });
    }
    const results = [];
    for (const file of req.files) {
      // multer 默认用 latin1 编码文件名，尝试 UTF-8 和 GBK 解码
      const rawBytes = Buffer.from(file.originalname, 'latin1');
      let originalName;
      const utf8Name = rawBytes.toString('utf8');
      if (utf8Name.includes('�')) {
        // UTF-8 解码失败，尝试 GBK
        originalName = iconv.decode(rawBytes, 'gbk');
      } else {
        originalName = utf8Name;
      }
      const targetPath = path.join(targetDir, originalName);
      if (!targetPath.startsWith(dataRoot + path.sep)) { try { await fs.promises.unlink(file.path); } catch {} continue; }
      // copy + delete instead of rename (avoids EXDEV cross-device error in Docker)
      await fs.promises.copyFile(file.path, targetPath);
      await fs.promises.unlink(file.path);
      results.push({ name: originalName, size: file.size });
    }
    res.json({ success: true, path: relativePath, files: results });
  } catch (error) {
    if (req.files) { for (const file of req.files) { try { await fs.promises.unlink(file.path); } catch {} } }
    res.status(500).json({ error: error.message });
  }
});

// 中间件：拦截原型中 Vite/Vue SPA 的动态资源请求
app.use((req, res, next) => {
  const reqPath = req.path;
  if (!reqPath.startsWith('/assets/') && !reqPath.startsWith('/tinymce/') && reqPath !== '/logo.png') {
    return next();
  }

  let requestId = null;
  let workspace = null;
  const cookieHeader = req.get('Cookie') || '';
  const protoMatch = cookieHeader.match(/proto_ctx=([^;]+)/);
  if (protoMatch) {
    requestId = decodeURIComponent(protoMatch[1]);
  }
  const wsMatch = cookieHeader.match(/ws_ctx=([^;]+)/);
  if (wsMatch) {
    workspace = decodeURIComponent(wsMatch[1]);
  }
  if (!requestId) {
    const referer = req.get('Referer');
    if (referer) {
      const decoded = decodeURIComponent(referer);
      const refMatch = decoded.match(/\/api\/([^/]+)\/requests\/prototype\/(.+?)\/原型\//);
      if (refMatch) {
        workspace = refMatch[1];
        requestId = refMatch[2];
      }
    }
  }

  if (!requestId || !workspace) return next();

  const parts = requestId.split('/');
  const protoBase = path.resolve(process.cwd(), 'data', workspace, ...parts, '原型');
  const filePath = path.resolve(protoBase, reqPath.substring(1));

  if (!filePath.startsWith(protoBase + path.sep) && filePath !== protoBase) return next();

  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml'
  };
  res.set('Content-Type', mimeTypes[ext] || 'application/octet-stream');
  res.sendFile(filePath, (err) => {
    if (err) next();
  });
});

// 生产环境：提供静态文件（检测 dist 目录或 NODE_ENV）
const isProduction = process.env.NODE_ENV === 'production' || fs.existsSync(path.join(__dirname, 'dist', 'index.html'));
if (isProduction) {
  app.use(express.static(path.join(__dirname, 'dist')));

  // SPA fallback：排除 API 和 MCP 路径
  app.get('/*splat', (req, res) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/mcp/')) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

// 获取局域网 IP 地址
function getLocalIP() {
  const nets = networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

app.listen(PORT, '0.0.0.0', () => {
  const localIP = getLocalIP();
  console.log(`Server running at:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  console.log(`  Network: http://${localIP}:${PORT}`);
});
