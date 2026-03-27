import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { scanRequests, getRequestDetail, getPrototypeFilePath } from '../services/fileScanner.js';

const router = express.Router();

// GET /api/requests - 获取所有项目和需求列表
router.get('/', async (req, res) => {
  try {
    const result = await scanRequests();
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/requests/prototype/* - 获取原型文件（必须放在 /* 之前）
router.get('/prototype/*', async (req, res) => {
  try {
    const fullPath = decodeURIComponent(req.params[0]);

    // 路径格式: P-项目/S-需求/原型/文件.html 或 S-需求/原型/文件.html
    // 找到 /原型/ 的位置来分割
    const prototypeIndex = fullPath.indexOf('/原型/');
    if (prototypeIndex === -1) {
      return res.status(400).json({ error: '无效的原型路径' });
    }

    const requestId = fullPath.substring(0, prototypeIndex);
    const filePath = fullPath.substring(prototypeIndex);

    const resolvedFullPath = getPrototypeFilePath(requestId, filePath);

    // 安全检查：确保路径在原型文件夹内
    const resolvedPath = path.resolve(resolvedFullPath);
    const parts = requestId.split('/');
    const prototypeBase = path.resolve(process.cwd(), 'data', ...parts, '原型');

    if (!resolvedPath.startsWith(prototypeBase)) {
      return res.status(403).json({ error: '禁止访问' });
    }

    const content = await fs.readFile(resolvedFullPath);

    // 根据文件扩展名设置 Content-Type
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml'
    };

    res.set('Content-Type', mimeTypes[ext] || 'application/octet-stream');
    res.send(content);
  } catch (error) {
    res.status(404).json({ error: '文件不存在' });
  }
});

// GET /api/requests/* - 获取单个需求详情（支持 P-xxx/S-xxx 格式）
router.get('/*', async (req, res) => {
  try {
    // 使用 * 通配符捕获整个路径
    const id = decodeURIComponent(req.params[0]);
    const detail = await getRequestDetail(id);
    res.json(detail);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

export default router;