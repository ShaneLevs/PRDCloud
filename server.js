import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { networkInterfaces } from 'os';
import requestRoutes from './routes/requests.js';
import starRoutes from './routes/stars.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3456;

app.use(cors());
app.use(express.json());

// 中间件：拦截原型中 Vite/Vue SPA 的动态资源请求
// JS 内部使用根路径加载 chunk，需根据 Cookie 或 Referer 判断属于哪个原型
app.use((req, res, next) => {
  const reqPath = req.path;
  if (!reqPath.startsWith('/assets/') && !reqPath.startsWith('/tinymce/') && reqPath !== '/logo.png') {
    return next();
  }

  let requestId = null;
  // 优先从 Cookie 获取（router.replace 后 Referer 会丢失）
  const cookieHeader = req.get('Cookie') || '';
  const protoMatch = cookieHeader.match(/proto_ctx=([^;]+)/);
  if (protoMatch) {
    requestId = decodeURIComponent(protoMatch[1]);
  }
  // 否则从 Referer 获取
  if (!requestId) {
    const referer = req.get('Referer');
    if (referer) {
      const decoded = decodeURIComponent(referer);
      const refMatch = decoded.match(/\/api\/requests\/prototype\/(.+?)\/原型\//);
      if (refMatch) requestId = refMatch[1];
    }
  }

  if (!requestId) return next();

  const parts = requestId.split('/');
  const protoBase = path.resolve(process.cwd(), 'data', ...parts, '原型');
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

// API 路由
app.use('/api/requests', requestRoutes);
app.use('/api/stars', starRoutes);

// 生产环境：提供静态文件
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, 'dist')));

  app.get('*', (req, res) => {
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
