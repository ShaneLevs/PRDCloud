import express from 'express';
import fs from 'fs/promises';
import fsStat from 'fs';  // 用于 statSync
import path from 'path';
import { ZipArchive } from 'archiver';
import { scanRequests, getRequestDetail, getPrototypeFilePath, resolveRequestPath, getAssetFilePath, getFolderFingerprint } from '../services/fileScanner.js';
import { prdBridgeSource } from '../services/prdBridgeSource.js';

// 去除 P- 和 S- 前缀
function stripPrefix(name) {
  if (!name) return name;
  if (name.startsWith('P-') || name.startsWith('S-')) {
    return name.substring(2);
  }
  return name;
}

const router = express.Router();

// GET / - 获取所有项目和需求列表
router.get('/', async (req, res) => {
  try {
    const workspace = req.workspace;
    const result = await scanRequests(workspace);
    res.set('Cache-Control', 'no-cache');
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /prototype/* - 获取原型文件（必须放在 /* 之前）
router.get('/prototype/*splat', async (req, res) => {
  try {
    const workspace = req.workspace;
    const fullPath = decodeURIComponent(req.params.splat.join('/'));

    // 路径格式: P-项目/S-需求/原型/文件.html 或 S-需求/原型/文件.html
    const prototypeIndex = fullPath.indexOf('/原型/');
    if (prototypeIndex === -1) {
      return res.status(400).json({ error: '无效的原型路径' });
    }

    const requestId = fullPath.substring(0, prototypeIndex);
    const filePath = fullPath.substring(prototypeIndex);

    const resolvedFullPath = await getPrototypeFilePath(workspace, requestId, filePath);
    const reqFolderPath = await resolveRequestPath(workspace, requestId);
    const prototypeBase = path.join(reqFolderPath, '原型');
    const resolvedPath = path.resolve(resolvedFullPath);

    // 安全检查：确保路径在原型文件夹内
    if (!resolvedPath.startsWith(path.resolve(prototypeBase) + path.sep) && resolvedPath !== path.resolve(prototypeBase)) {
      return res.status(403).json({ error: '禁止访问' });
    }

    // 检查文件是否存在
    try {
      await fs.access(resolvedFullPath);
    } catch {
      // 文件不存在 -> SPA fallback：返回 index.html
      return servePrototypeHtml(res, workspace, requestId, prototypeBase);
    }

    await servePrototypeFile(res, resolvedFullPath, workspace, requestId, filePath);
  } catch (error) {
    res.status(404).json({ error: error.message || '文件不存在' });
  }
});

function getMimeType(ext) {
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
  return mimeTypes[ext] || 'application/octet-stream';
}

function injectHistoryFix(html, prefix, workspace, requestId) {
  const injectScript = `<script>!function(){var P="${prefix}",R="${requestId}",W="${workspace}",ps=history.pushState.bind(history),rs=history.replaceState.bind(history);document.cookie="proto_ctx="+encodeURIComponent(R)+"; path=/; SameSite=Lax";document.cookie="ws_ctx="+encodeURIComponent(W)+"; path=/; SameSite=Lax";history.pushState=function(s,t,u){if(u&&typeof u=="string"&&u.indexOf("://")===-1&&u.startsWith("/")&&!u.startsWith(P))u=P+u;return ps(s,t,u)},history.replaceState=function(s,t,u){if(u&&typeof u=="string"&&u.indexOf("://")===-1&&u.startsWith("/")&&!u.startsWith(P))u=P+u;return rs(s,t,u)};var c=0,iv=setInterval(function(){if(++c>500)return clearInterval(iv);try{var a=document.getElementById("app").__vue_app__;a&&a.config.globalProperties.$router&&(clearInterval(iv),a.config.globalProperties.$router.replace("/"))}catch(e){}},10);window.addEventListener("beforeunload",function(){document.cookie="proto_ctx=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";document.cookie="ws_ctx=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT"})}();</script>`;
  html = html.replace(/(src|href)=(["'])\//g, `$1="${prefix}/`);
  html = html.replace(/<head>/i, `<head>${injectScript}${prdBridgeSource}`);
  return html;
}

async function servePrototypeHtml(res, workspace, requestId, prototypeBase) {
  const indexPath = path.join(prototypeBase, 'index.html');
  const content = await fs.readFile(indexPath, 'utf8');
  const prefix = `/api/${workspace}/requests/prototype/${requestId}/原型`;
  res.set('Content-Type', 'text/html');
  // 禁止浏览器缓存，保证刷新按钮能取到最新内容（ETag 仍会 304 复用）
  res.set('Cache-Control', 'no-cache');
  res.send(injectHistoryFix(content, prefix, workspace, requestId));
}

async function servePrototypeFile(res, resolvedFullPath, workspace, requestId, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  res.set('Content-Type', getMimeType(ext));
  // 禁止浏览器缓存，保证刷新按钮能取到最新内容（ETag 仍会 304 复用）
  res.set('Cache-Control', 'no-cache');

  if (ext === '.html') {
    const content = await fs.readFile(resolvedFullPath, 'utf8');
    const prefix = `/api/${workspace}/requests/prototype/${requestId}/原型`;
    res.send(injectHistoryFix(content, prefix, workspace, requestId));
  } else {
    const content = await fs.readFile(resolvedFullPath);
    res.send(content);
  }
}

// GET /assets/* - 获取需求文件夹中的静态资源（图片等）
router.get('/assets/*splat', async (req, res) => {
  try {
    const workspace = req.workspace;
    const fullPath = decodeURIComponent(req.params.splat.join('/'));
    // fullPath 格式: P-项目/S-需求/图片.png 或 S-需求/图片.png
    const parts = fullPath.split('/');

    if (parts.length < 2) {
      return res.status(400).json({ error: '无效的资源路径' });
    }

    // 分离 requestId 和资源文件名
    // 对于 "S-xxx/file.png"，requestId = "S-xxx", asset = "file.png"
    // 对于 "P-xxx/S-xxx/file.png"，requestId = "P-xxx/S-xxx", asset = "file.png"
    // 对于嵌套子目录 "子目录/P-xxx/S-xxx/file.png"，需要找到 S-xxx 的位置
    let requestId, assetPath;

    // 从后往前找 S- 或 P- 开头的位置来确定 requestId 的分界
    // 一般规则：最后一个 S-xxx 前面的部分 + 最后一个 S-xxx = requestId
    let lastSIdx = -1;
    for (let i = parts.length - 2; i >= 0; i--) {
      if (parts[i].startsWith('S-')) {
        lastSIdx = i;
        break;
      }
    }
    if (lastSIdx === -1) {
      return res.status(400).json({ error: '无法解析资源路径中的需求ID' });
    }

    requestId = parts.slice(0, lastSIdx + 1).join('/');
    assetPath = parts.slice(lastSIdx + 1).join('/');

    const filePath = await getAssetFilePath(workspace, requestId, assetPath);

    // 安全检查：确保路径在 data 目录内
    const dataDir = path.resolve(process.cwd(), 'data', workspace);
    if (!path.resolve(filePath).startsWith(dataDir + path.sep)) {
      return res.status(403).json({ error: '禁止访问' });
    }

    // 检查文件是否存在
    try {
      await fs.access(filePath);
    } catch {
      return res.status(404).json({ error: '文件不存在' });
    }

    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.webp': 'image/webp',
      '.bmp': 'image/bmp',
      '.ico': 'image/x-icon'
    };
    res.set('Content-Type', mimeTypes[ext] || 'application/octet-stream');
    res.set('Cache-Control', 'no-cache');
    res.sendFile(filePath);
  } catch (error) {
    res.status(404).json({ error: error.message || '文件不存在' });
  }
});

// GET /download/* - 下载需求为 zip
router.get('/download/*splat', async (req, res) => {
  try {
    const workspace = req.workspace;
    const id = decodeURIComponent(req.params.splat.join('/'));

    // 使用 resolveRequestPath 递归查找需求文件夹
    const folderPath = await resolveRequestPath(workspace, id);

    // 检查文件夹是否存在
    const stat = await fs.stat(folderPath);
    if (!stat.isDirectory()) {
      return res.status(404).json({ error: '需求不存在' });
    }

    // 内容指纹作为 ETag：MCP 工具返回同一指纹，agent 可以用它判断本地副本是否需要更新
    const archiveInfo = await getFolderFingerprint(folderPath);
    const etag = `"${archiveInfo.fingerprint}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    if (archiveInfo.latestMtime) {
      // Last-Modified 让 curl -z / If-Modified-Since 也能做条件下载
      res.setHeader('Last-Modified', archiveInfo.latestMtime.toUTCString());
    }

    // 内容未变：不重复传输，直接 304
    // 支持两种条件请求：If-None-Match（ETag）和 If-Modified-Since（curl -z 用的就是后者）
    let notModified = req.headers['if-none-match'] === etag;
    if (!notModified && req.headers['if-modified-since'] && archiveInfo.latestMtime) {
      const since = Date.parse(req.headers['if-modified-since']);
      // HTTP 时间只精确到秒，比较时把文件时间向下取整到秒
      if (!Number.isNaN(since) && Math.floor(archiveInfo.latestMtime.getTime() / 1000) * 1000 <= since) {
        notModified = true;
      }
    }
    if (notModified) {
      return res.status(304).end();
    }

    // 设置响应头
    const displayName = stripPrefix(id.split('/').pop());
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(displayName)}.zip"`);

    // 创建 archiver 实例（archiver 8：ESM 具名导出，zip 用 ZipArchive 类）
    const archive = new ZipArchive({
      zlib: { level: 9 } // 最高压缩级别
    });

    // 处理错误
    archive.on('error', (err) => {
      console.error('打包失败:', err);
      res.status(500).json({ error: '打包失败' });
    });

    // 将 archive 输出流连接到响应
    archive.pipe(res);

    // 递归添加文件夹内容，使用 displayName 作为根目录名
    archive.directory(folderPath, displayName);

    // 完成打包
    archive.finalize();
  } catch (error) {
    console.error('下载失败:', error);
    res.status(404).json({ error: error.message });
  }
});

// GET /* - 获取单个需求详情（支持 P-xxx/S-xxx 格式）
router.get('/*splat', async (req, res) => {
  try {
    const workspace = req.workspace;
    // 使用 * 通配符捕获整个路径
    const id = decodeURIComponent(req.params.splat.join('/'));
    const detail = await getRequestDetail(workspace, id);
    res.set('Cache-Control', 'no-cache');
    res.json(detail);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

export default router;
