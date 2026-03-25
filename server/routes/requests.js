import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { scanRequests, getRequestDetail, getPrototypeFilePath } from '../services/fileScanner.js';

const router = express.Router();

// GET /api/requests - 获取所有需求列表
router.get('/', async (req, res) => {
  try {
    const requests = await scanRequests();
    res.json(requests);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/requests/:id - 获取单个需求详情
router.get('/:id', async (req, res) => {
  try {
    const id = decodeURIComponent(req.params.id);
    const detail = await getRequestDetail(id);
    res.json(detail);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

// GET /api/prototype/:id/* - 获取原型文件
router.get('/prototype/:id/*', async (req, res) => {
  try {
    const filePath = decodeURIComponent(req.params[0] || 'index.html');
    const id = decodeURIComponent(req.params.id);
    const fullPath = getPrototypeFilePath(id, filePath);

    // 安全检查：确保路径在原型文件夹内
    const resolvedPath = path.resolve(fullPath);
    const prototypeBase = path.resolve(process.cwd(), '..', 'data', id, '原型');

    if (!resolvedPath.startsWith(prototypeBase)) {
      return res.status(403).json({ error: '禁止访问' });
    }

    const content = await fs.readFile(fullPath);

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

export default router;
