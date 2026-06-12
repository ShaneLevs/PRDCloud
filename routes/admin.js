import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import iconv from 'iconv-lite';

const router = express.Router();
const DATA_ROOT = path.resolve(process.cwd(), 'data');

// 可预览的文本文件扩展名
const PREVIEWABLE_EXTENSIONS = new Set([
  '.md', '.txt', '.json', '.js', '.ts', '.css', '.html', '.xml',
  '.yaml', '.yml', '.csv', '.log', '.py', '.java', '.c', '.cpp',
  '.h', '.sh', '.bat', '.sql', '.env', '.ini', '.conf', '.vue',
  '.jsx', '.tsx'
]);

const PREVIEW_SIZE_LIMIT = 1 * 1024 * 1024; // 1MB

function safeResolve(relativePath) {
  const resolved = path.resolve(DATA_ROOT, relativePath);
  if (!resolved.startsWith(DATA_ROOT + path.sep) && resolved !== DATA_ROOT) {
    throw new Error('禁止访问：路径越界');
  }
  return resolved;
}

function formatSize(bytes) {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return (bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1) + ' ' + units[i];
}

// GET /files - 列出目录内容
router.get('/files', async (req, res) => {
  try {
    const relativePath = req.query.path || '';
    const dirPath = safeResolve(relativePath);
    const stat = await fs.stat(dirPath);
    if (!stat.isDirectory()) {
      return res.status(400).json({ error: '路径不是目录' });
    }
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const items = [];
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const entryPath = path.join(dirPath, entry.name);
      try {
        const entryStat = await fs.stat(entryPath);
        const item = {
          name: entry.name,
          type: entry.isDirectory() ? 'directory' : 'file',
          size: entry.isDirectory() ? 0 : entryStat.size,
          sizeFormatted: entry.isDirectory() ? '-' : formatSize(entryStat.size),
          updateTime: entryStat.mtime.toISOString()
        };
        if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          item.ext = ext.replace('.', '');
          item.previewable = PREVIEWABLE_EXTENSIONS.has(ext) && entryStat.size <= PREVIEW_SIZE_LIMIT;
        }
        if (entry.isDirectory()) {
          try {
            const subEntries = await fs.readdir(entryPath);
            item.children = subEntries.filter(n => !n.startsWith('.')).length;
          } catch {
            item.children = 0;
          }
        }
        items.push(item);
      } catch {}
    }
    items.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN');
    });
    res.json({ path: relativePath, items });
  } catch (error) {
    res.status(error.message.includes('禁止访问') ? 403 : 500).json({ error: error.message });
  }
});

// GET /files/download - 下载文件
router.get('/files/download', async (req, res) => {
  try {
    const relativePath = req.query.path;
    if (!relativePath) return res.status(400).json({ error: '缺少 path 参数' });
    const filePath = safeResolve(relativePath);
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) return res.status(400).json({ error: '不能下载目录，请下载单个文件' });
    const fileName = path.basename(filePath);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
    res.sendFile(filePath);
  } catch (error) {
    res.status(error.message.includes('禁止访问') ? 403 : 404).json({ error: error.message });
  }
});

// GET /files/preview - 预览文本文件
router.get('/files/preview', async (req, res) => {
  try {
    const relativePath = req.query.path;
    if (!relativePath) return res.status(400).json({ error: '缺少 path 参数' });
    const filePath = safeResolve(relativePath);
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) return res.status(400).json({ error: '不能预览目录' });
    const ext = path.extname(filePath).toLowerCase();
    if (!PREVIEWABLE_EXTENSIONS.has(ext)) return res.status(400).json({ error: '不支持的文件类型' });
    if (stat.size > PREVIEW_SIZE_LIMIT) return res.status(400).json({ error: '文件过大，超过1MB不支持预览' });
    const buffer = await fs.readFile(filePath);
    let content;
    try {
      content = buffer.toString('utf-8');
      if (content.includes('�')) throw new Error('UTF-8 decode failed');
    } catch {
      try { content = iconv.decode(buffer, 'gbk'); } catch { content = buffer.toString('utf-8'); }
    }
    res.json({ path: relativePath, content, ext: ext.replace('.', ''), name: path.basename(filePath), size: stat.size });
  } catch (error) {
    res.status(error.message.includes('禁止访问') ? 403 : 500).json({ error: error.message });
  }
});

// DELETE /files - 删除文件或目录
router.delete('/files', async (req, res) => {
  try {
    const relativePath = req.query.path;
    if (!relativePath) return res.status(400).json({ error: '缺少 path 参数' });
    const filePath = safeResolve(relativePath);
    if (filePath === DATA_ROOT) return res.status(403).json({ error: '禁止删除根目录' });
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      const entries = await fs.readdir(filePath);
      const visible = entries.filter(n => !n.startsWith('.'));
      if (visible.length > 0) {
        return res.status(400).json({ error: '文件夹不为空，无法删除。请先删除内部的文件和子文件夹。' });
      }
      await fs.rm(filePath, { recursive: true, force: true });
    } else {
      await fs.unlink(filePath);
    }
    res.json({ success: true, path: relativePath });
  } catch (error) {
    res.status(error.message.includes('禁止访问') ? 403 : 500).json({ error: error.message });
  }
});

// POST /workspaces - 新建工作区
router.post('/workspaces', express.json(), async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: '缺少 name 参数' });
    if (name.startsWith('.')) return res.status(400).json({ error: '禁止创建隐藏文件夹' });
    const newPath = path.join(DATA_ROOT, name);
    if (!newPath.startsWith(DATA_ROOT + path.sep)) return res.status(403).json({ error: '禁止访问：路径越界' });
    await fs.mkdir(newPath, { recursive: false });
    res.json({ success: true, name });
  } catch (error) {
    if (error.code === 'EEXIST') return res.status(409).json({ error: '工作区已存在' });
    res.status(500).json({ error: error.message });
  }
});

// DELETE /workspaces/:name - 删除空工作区
router.delete('/workspaces/:name', async (req, res) => {
  try {
    const name = req.params.name;
    const wsPath = path.join(DATA_ROOT, name);
    if (!wsPath.startsWith(DATA_ROOT + path.sep)) return res.status(403).json({ error: '禁止访问：路径越界' });
    const stat = await fs.stat(wsPath);
    if (!stat.isDirectory()) return res.status(400).json({ error: '不是工作区目录' });
    const entries = await fs.readdir(wsPath);
    const visible = entries.filter(n => !n.startsWith('.'));
    if (visible.length > 0) return res.status(400).json({ error: '工作区不为空，无法删除' });
    await fs.rm(wsPath, { recursive: true, force: true });
    res.json({ success: true, name });
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ error: '工作区不存在' });
    res.status(500).json({ error: error.message });
  }
});

// POST /files/rename - 重命名文件或文件夹
router.post('/files/rename', express.json(), async (req, res) => {
  try {
    const { path: relativePath, newName } = req.body;
    if (!relativePath || !newName) return res.status(400).json({ error: '缺少 path 或 newName 参数' });
    if (newName.includes('/') || newName.includes('\\') || newName.startsWith('.')) {
      return res.status(400).json({ error: '名称不合法' });
    }
    const oldPath = safeResolve(relativePath);
    const parentDir = path.dirname(oldPath);
    const newPath = path.join(parentDir, newName);
    if (!newPath.startsWith(DATA_ROOT + path.sep)) return res.status(403).json({ error: '禁止访问：路径越界' });
    await fs.access(oldPath);
    try {
      await fs.access(newPath);
      return res.status(409).json({ error: '同名文件或文件夹已存在' });
    } catch {}
    await fs.rename(oldPath, newPath);
    res.json({ success: true, oldName: path.basename(relativePath), newName });
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ error: '文件或文件夹不存在' });
    res.status(error.message.includes('禁止访问') ? 403 : 500).json({ error: error.message });
  }
});

// POST /files/mkdir - 创建文件夹
router.post('/files/mkdir', express.json(), async (req, res) => {
  try {
    const { path: relativePath, name } = req.body;
    if (!relativePath || !name) return res.status(400).json({ error: '缺少 path 或 name 参数' });
    if (name.startsWith('.')) return res.status(400).json({ error: '禁止创建隐藏文件夹' });
    const dirPath = safeResolve(relativePath);
    const newPath = path.join(dirPath, name);
    if (!newPath.startsWith(DATA_ROOT + path.sep)) return res.status(403).json({ error: '禁止访问：路径越界' });
    await fs.mkdir(newPath, { recursive: false });
    res.json({ success: true, path: relativePath, name });
  } catch (error) {
    if (error.code === 'EEXIST') return res.status(409).json({ error: '文件夹已存在' });
    res.status(error.message.includes('禁止访问') ? 403 : 500).json({ error: error.message });
  }
});

export default router;
