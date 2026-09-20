import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

const DATA_ROOT = path.resolve(process.cwd(), 'data');

export function getWorkspaceDir(workspace) {
  return path.join(DATA_ROOT, workspace);
}

/**
 * 扫描所有工作区
 */
export async function scanWorkspaces() {
  try {
    const entries = await fs.readdir(DATA_ROOT, { withFileTypes: true });
    const workspaces = entries
      .filter(e => e.isDirectory() && !e.name.startsWith('.'))
      .map(e => e.name)
      .sort();
    return workspaces;
  } catch (error) {
    console.error('扫描工作区失败:', error);
    return [];
  }
}

/**
 * 判断是否是项目文件夹（P- 开头）
 */
function isProjectFolder(name) {
  return name.startsWith('P-');
}

/**
 * 判断是否是需求文件夹（S- 开头）
 */
function isRequirementFolder(name) {
  return name.startsWith('S-');
}

/**
 * 递归查找指定名称的文件夹（P-xxx 或 S-xxx）
 * 遍历所有子目录，返回第一个匹配项的绝对路径
 * @param {string} rootDir - 搜索根目录
 * @param {string} folderName - 要查找的文件夹名称（精确匹配）
 * @returns {Promise<string|null>}
 */
async function findFolderByName(rootDir, folderName) {
  async function search(dirPath) {
    let entries;
    try {
      entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch {
      return null;
    }

    // 先检查当前层是否有匹配的目录名
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      if (entry.name === folderName) {
        return path.join(dirPath, entry.name);
      }
    }

    // 再递归进入非 P-/S- 的子目录继续查找
    // （不进入 P-/S- 目录，因为它们已是独立实体）
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      if (isProjectFolder(entry.name) || isRequirementFolder(entry.name)) continue;
      const found = await search(path.join(dirPath, entry.name));
      if (found) return found;
    }

    return null;
  }

  return search(rootDir);
}

/**
 * 文档项排序规则：包含“需求文档”的排在前面，其余按名称排序
 * 文件夹和文件共用同一套排序逻辑
 */
function compareDocItems(a, b) {
  const aHasXuqiu = a.name.includes('需求文档');
  const bHasXuqiu = b.name.includes('需求文档');
  if (aHasXuqiu && !bHasXuqiu) return -1;
  if (!aHasXuqiu && bHasXuqiu) return 1;
  return a.name.localeCompare(b.name);
}

/**
 * 递归扫描需求文件夹下的文档（.md），构建层级树
 * 子文件夹作为文档分类，与文件一起排序
 * 跳过“原型”文件夹和隐藏文件/夹
 * @param {string} folderPath - 扫描的绝对路径
 * @param {string} basePath - 相对于需求根目录的路径前缀
 * @param {boolean} includeAll - true 时扫描所有文件（含“原型”目录、图片等），false 时仅扫描 .md
 * @returns {Promise<Array>} 树节点：{ type:'folder', name, path, children } | { type:'file', name, path }
 */
export async function scanDocsRecursive(folderPath, basePath = '', includeAll = false) {
  let entries;
  try {
    entries = await fs.readdir(folderPath, { withFileTypes: true });
  } catch {
    return [];
  }

  const items = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const relPath = basePath ? `${basePath}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      // 跳过原型文件夹（原型单独处理）；includeAll 时保留，便于 MCP 读取原型
      if (!includeAll && entry.name === '原型') continue;
      const children = await scanDocsRecursive(path.join(folderPath, entry.name), relPath, includeAll);
      if (children.length > 0) {
        items.push({ type: 'folder', name: entry.name, path: relPath, children });
      }
    } else if (entry.isFile() && (includeAll || entry.name.endsWith('.md'))) {
      items.push({ type: 'file', name: entry.name, path: relPath });
    }
  }

  items.sort(compareDocItems);
  return items;
}

/**
 * 递归收集文件夹内的文件（相对路径 + 大小 + mtime）
 * 跳过点开头的目录/文件（如 .stversions、.tmp-uploads）
 */
async function collectFilesForFingerprint(dirPath, basePath, acc) {
  let entries;
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const relPath = basePath ? `${basePath}/${entry.name}` : entry.name;
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      await collectFilesForFingerprint(fullPath, relPath, acc);
    } else if (entry.isFile()) {
      try {
        const stat = await fs.stat(fullPath);
        acc.push({ relPath, size: stat.size, mtimeMs: stat.mtimeMs });
      } catch {
        // 单个文件 stat 失败不影响整体指纹
      }
    }
  }
}

/**
 * 计算文件夹的内容指纹
 *
 * 用于判断 agent 本地副本是否需要重新下载：取所有文件（相对路径 + 大小 + mtime）排序后哈希。
 * 只读文件系统元数据、不读内容，因此对大文件夹也很快。
 * 同一个指纹同时用作打包下载接口的 ETag（`routes/requests.js`）。
 *
 * @param {string} folderPath - 文件夹绝对路径
 * @returns {Promise<{ fingerprint: string, fileCount: number, totalBytes: number, latestMtime: Date|null }>}
 */
export async function getFolderFingerprint(folderPath) {
  const files = [];
  await collectFilesForFingerprint(folderPath, '', files);
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));

  const hash = crypto.createHash('sha1');
  let totalBytes = 0;
  let latestMtime = 0;

  for (const file of files) {
    hash.update(`${file.relPath}|${file.size}|${file.mtimeMs}\n`);
    totalBytes += file.size;
    if (file.mtimeMs > latestMtime) latestMtime = file.mtimeMs;
  }

  return {
    fingerprint: hash.digest('hex').slice(0, 16),
    fileCount: files.length,
    totalBytes,
    latestMtime: latestMtime ? new Date(latestMtime) : null
  };
}

/**
 * 将文档树扁平化为文件路径列表（深度优先，与树的显示顺序一致）
 */
function flattenDocTree(tree) {
  const result = [];
  for (const node of tree) {
    if (node.type === 'file') {
      result.push(node.path);
    } else if (node.type === 'folder') {
      result.push(...flattenDocTree(node.children));
    }
  }
  return result;
}

/**
 * 获取单个需求的元数据
 */
async function getRequirementMeta(folderPath, folderName, parentPath = '') {
  const stats = await fs.stat(folderPath);

  // 递归扫描 markdown 文件（含子文件夹分类），构建层级树
  const docTree = await scanDocsRecursive(folderPath);
  // 扁平化为路径列表（用于计数和兼容）
  const docList = flattenDocTree(docTree);

  // 检查是否有原型文件夹
  const prototypePath = path.join(folderPath, '原型');
  let hasPrototype = false;
  let prototypeCount = 0;
  try {
    const prototypeStat = await fs.stat(prototypePath);
    hasPrototype = prototypeStat.isDirectory();

    if (hasPrototype) {
      const prototypeFilesList = await fs.readdir(prototypePath);
      prototypeCount = prototypeFilesList.filter(f => f.endsWith('.html')).length;
    }
  } catch {
    hasPrototype = false;
    prototypeCount = 0;
  }

  const id = parentPath ? `${parentPath}/${folderName}` : folderName;

  return {
    id,
    name: folderName,
    type: 'requirement',
    hasDoc: docList.length > 0,
    hasPrototype,
    prototypeCount,
    updateTime: stats.mtime,
    docList,
    docTree
  };
}

/**
 * 递归扫描目录，收集所有 P- 项目和 S- 需求
 * @param {string} dirPath - 当前扫描的目录
 * @param {string|null} parentProjectName - 如果当前在某个 P- 项目内，则为项目名
 * @returns {Promise<{ projects: Array, standaloneReqs: Array }>}
 */
async function scanDirRecursive(dirPath, parentProjectName = null) {
  const projects = [];
  const standaloneReqs = [];
  const seenNames = new Set(); // 防止重复名称

  let entries;
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return { projects, standaloneReqs };
  }

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;

    const fullPath = path.join(dirPath, entry.name);

    if (isProjectFolder(entry.name)) {
      // P- 项目：递归扫描其内部查找 S- 需求
      if (seenNames.has(entry.name)) continue;
      seenNames.add(entry.name);

      const projectResult = await scanProject(entry.name, fullPath);
      if (projectResult.requirements.length > 0) {
        projects.push(projectResult);
      }
    } else if (isRequirementFolder(entry.name)) {
      // S- 需求
      if (seenNames.has(entry.name)) continue;
      seenNames.add(entry.name);

      try {
        const reqMeta = await getRequirementMeta(fullPath, entry.name, parentProjectName);
        if (parentProjectName) {
          // 在项目内部的 S- 需求将通过 scanProject 收集，这里仅处理独立需求
          // 但为了完整性也收集（不会重复，因为项目内部的由 scanProject 处理）
        } else {
          standaloneReqs.push(reqMeta);
        }
      } catch (err) {
        console.error(`扫描需求 ${entry.name} 失败:`, err);
      }
    } else {
      // 普通目录：递归扫描其内部
      const nested = await scanDirRecursive(fullPath, parentProjectName);

      // 普通目录内的 P- 项目
      projects.push(...nested.projects);

      // 普通目录内的独立 S- 需求
      standaloneReqs.push(...nested.standaloneReqs);
    }
  }

  return { projects, standaloneReqs };
}

/**
 * 扫描所有项目和需求
 */
export async function scanRequests(workspace) {
  try {
    const workspaceDir = getWorkspaceDir(workspace);
    const { projects, standaloneReqs } = await scanDirRecursive(workspaceDir, null);

    // 合并所有项
    const items = [...projects, ...standaloneReqs];
    items.sort((a, b) => new Date(b.updateTime) - new Date(a.updateTime));

    const projectCount = projects.length;
    const totalRequirements = projects.reduce((sum, p) => sum + p.requirements.length, 0) + standaloneReqs.length;

    return {
      items,
      projectCount,
      requirementCount: totalRequirements
    };
  } catch (error) {
    console.error('扫描需求失败:', error);
    return { items: [], projectCount: 0, requirementCount: 0 };
  }
}

/**
 * 递归扫描项目文件夹，查找所有 S- 需求（支持嵌套子目录）
 */
async function scanProject(projectName, projectPath) {
  const requirements = [];
  let latestTime = (await fs.stat(projectPath)).mtime;
  const seenReqNames = new Set();

  async function search(dirPath) {
    let entries;
    try {
      entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;

      const fullPath = path.join(dirPath, entry.name);

      if (isRequirementFolder(entry.name)) {
        if (seenReqNames.has(entry.name)) continue;
        seenReqNames.add(entry.name);

        try {
          const reqMeta = await getRequirementMeta(fullPath, entry.name, projectName);
          requirements.push(reqMeta);

          if (new Date(reqMeta.updateTime) > new Date(latestTime)) {
            latestTime = reqMeta.updateTime;
          }
        } catch (err) {
          console.error(`扫描需求 ${entry.name} 失败:`, err);
        }
      } else if (!isProjectFolder(entry.name)) {
        // 项目内嵌套的普通子目录：递归进入
        await search(fullPath);
      }
      // 项目内嵌套的 P- 目录忽略（P- 是顶级项目标识）
    }
  }

  await search(projectPath);

  // 按更新时间倒序
  requirements.sort((a, b) => new Date(b.updateTime) - new Date(a.updateTime));

  return {
    id: projectName,
    name: projectName,
    type: 'project',
    requirementCount: requirements.length,
    requirements,
    updateTime: latestTime
  };
}

/**
 * 重写 Markdown 中的相对图片路径
 * 将 ![alt](相对路径) 转换为 ![alt](/api/requests/assets/需求ID/相对路径)
 * @param {string} docDir - 文档所在子目录（相对于需求根目录），根目录文档为空字符串
 */
function rewriteImagePaths(content, workspace, requestId, docDir = '') {
  // 匹配 Markdown 图片语法: ![alt](src) 或 ![alt](src "title")
  return content.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, src) => {
    // 跳过绝对 URL（http/https）和 data URI
    if (/^(https?:\/\/|data:)/.test(src)) return match;
    // 跳过已经是 API 资源路径的
    if (src.startsWith('/api/')) return match;

    // 处理相对路径：去掉开头的 ./
    let cleanSrc = src.replace(/^\.\//, '');

    // 分离路径和可能的 title 部分 (如 "image.png"hover text"")
    const titleMatch = cleanSrc.match(/^(\S+)\s+(".*"|'.*')$/);
    let filePath, title = '';
    if (titleMatch) {
      filePath = titleMatch[1];
      title = ' ' + titleMatch[2];
    } else {
      filePath = cleanSrc.split(/\s+/)[0];
    }

    // 子文件夹中的文档，其相对图片路径需加上所在目录前缀
    const fullPath = docDir ? `${docDir}/${filePath}` : filePath;

    // 构建 API 路径
    const apiPath = `/api/${workspace}/requests/assets/${requestId}/${fullPath}`;
    return `![${alt}](${apiPath}${title})`;
  });
}

/**
 * 获取单个需求详情
 * 通过递归搜索文件系统中的 P-/S- 文件夹来定位
 */
export async function getRequestDetail(workspace, id) {
  // id 可能是 "S-独立需求" 或 "P-项目/S-需求"
  const parts = id.split('/');
  const workspaceDir = getWorkspaceDir(workspace);
  let folderPath;

  if (parts.length === 1) {
    // 独立需求：递归查找 S-xxx 文件夹
    folderPath = await findFolderByName(workspaceDir, parts[0]);
  } else if (parts.length === 2) {
    // 项目内的需求：先找 P-xxx 文件夹，再在其内部找 S-xxx
    const projectPath = await findFolderByName(workspaceDir, parts[0]);
    if (projectPath) {
      folderPath = await findFolderByName(projectPath, parts[1]);
    }
  } else {
    // 多级路径：最后一个部分是 S-需求名，倒数第二个是 P-项目名
    const projectName = parts[parts.length - 2];
    const reqName = parts[parts.length - 1];
    const projectPath = await findFolderByName(workspaceDir, projectName);
    if (projectPath) {
      folderPath = await findFolderByName(projectPath, reqName);
    }
  }

  if (!folderPath) {
    throw new Error(`需求 ${id} 不存在`);
  }

  try {
    // 递归扫描文档树（含子文件夹分类）
    const docTree = await scanDocsRecursive(folderPath);

    // 深度优先遍历树，读取每个文档内容，构建扁平 docList 并为文件节点标记 docIndex
    const docList = [];
    async function readDocs(nodes) {
      for (const node of nodes) {
        if (node.type === 'file') {
          const absPath = path.join(folderPath, node.path.split('/').join(path.sep));
          let content = await fs.readFile(absPath, 'utf-8');
          // 文档所在子目录（用于重写相对图片路径）
          const docDir = node.path.includes('/') ? node.path.slice(0, node.path.lastIndexOf('/')) : '';
          content = rewriteImagePaths(content, workspace, id, docDir);
          node.docIndex = docList.length;
          docList.push({ name: node.name, content, path: node.path });
        } else if (node.type === 'folder') {
          await readDocs(node.children);
        }
      }
    }
    await readDocs(docTree);

    // 检查原型
    const prototypePath = path.join(folderPath, '原型');
    let hasPrototype = false;
    let prototypeFiles = [];
    try {
      const prototypeStat = await fs.stat(prototypePath);
      hasPrototype = prototypeStat.isDirectory();

      if (hasPrototype) {
        // 扫描所有HTML文件
        const prototypeFilesList = await fs.readdir(prototypePath);
        const htmlFiles = prototypeFilesList.filter(f => f.endsWith('.html'));

        // 构建文件列表，包含文件名和路径
        prototypeFiles = htmlFiles.map(filename => ({
          name: filename,
          path: `/原型/${filename}`
        }));

        // 按文件名排序：index.html 固定第一，包含 index 的排前面，其他按字母排序
        prototypeFiles.sort((a, b) => {
          // 1. index.html 固定排第一
          if (a.name === 'index.html') return -1;
          if (b.name === 'index.html') return 1;

          // 2. 包含 index 的排前面（多个时按字母排序）
          const aHasIndex = a.name.includes('index');
          const bHasIndex = b.name.includes('index');
          if (aHasIndex && !bHasIndex) return -1;
          if (!aHasIndex && bHasIndex) return 1;

          // 3. 其他按名称排序
          return a.name.localeCompare(b.name);
        });
      }
    } catch {
      hasPrototype = false;
    }

    // 解析名称
    const name = parts[parts.length - 1];
    const projectName = parts.length > 1 ? parts[0] : null;

    return {
      id,
      name,
      projectName,
      docList,
      docTree,
      prototypeFiles,
      hasPrototype
    };
  } catch (error) {
    throw new Error(`需求 ${id} 不存在`);
  }
}

/**
 * 通过 ID 解析需求文件夹的绝对路径
 * @param {string} workspace - 工作区名称
 * @param {string} requestId - 需求 ID（如 "S-xxx" 或 "P-xxx/S-xxx"）
 * @returns {Promise<string>} 需求文件夹的绝对路径
 */
export async function resolveRequestPath(workspace, requestId) {
  const parts = requestId.split('/');
  const workspaceDir = getWorkspaceDir(workspace);

  if (parts.length === 1) {
    // 独立需求
    const found = await findFolderByName(workspaceDir, parts[0]);
    if (!found) throw new Error(`需求 ${requestId} 不存在`);
    return found;
  }

  // 项目内的需求：先找项目文件夹，再在其内部找需求
  const projectName = parts[0];
  const reqName = parts[parts.length - 1];

  const projectPath = await findFolderByName(workspaceDir, projectName);
  if (!projectPath) throw new Error(`项目 ${projectName} 不存在`);

  const reqPath = await findFolderByName(projectPath, reqName);
  if (!reqPath) throw new Error(`需求 ${requestId} 不存在`);

  return reqPath;
}

/**
 * 获取原型文件路径
 * 通过递归搜索定位 P-/S- 文件夹
 * @param {string} workspace - 工作区名称
 * @param {string} requestId - 需求 ID
 * @param {string} filePath - 原型文件相对路径（如 /原型/index.html）
 * @returns {Promise<string>} 原型文件的绝对路径
 */
export async function getPrototypeFilePath(workspace, requestId, filePath) {
  const reqFolderPath = await resolveRequestPath(workspace, requestId);

  // 移除前导斜杠和 "/原型/" 前缀
  const normalizedPath = filePath
    .replace(/^\//, '')
    .replace(/^原型[/\\]/, '')
    .split('/')
    .join(path.sep);

  return path.join(reqFolderPath, '原型', normalizedPath);
}

/**
 * 通过 ID 获取需求文件夹中静态资源文件的绝对路径
 * @param {string} workspace - 工作区名称
 * @param {string} requestId - 需求 ID（如 "S-xxx" 或 "P-xxx/S-xxx"）
 * @param {string} assetPath - 资源相对路径（如 图片.png）
 * @returns {Promise<string>} 资源文件的绝对路径
 */
export async function getAssetFilePath(workspace, requestId, assetPath) {
  const reqFolderPath = await resolveRequestPath(workspace, requestId);
  return path.join(reqFolderPath, assetPath.split('/').join(path.sep));
}
