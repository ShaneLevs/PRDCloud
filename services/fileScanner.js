import fs from 'fs/promises';
import path from 'path';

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
 * 获取单个需求的元数据
 */
async function getRequirementMeta(folderPath, folderName, parentPath = '') {
  const stats = await fs.stat(folderPath);

  // 检查是否有 markdown 文件
  const files = await fs.readdir(folderPath);
  const mdFiles = files.filter(f => f.endsWith('.md'));
  // 排序：包含"需求文档"的排在前面
  mdFiles.sort((a, b) => {
    const aHasXuqiu = a.includes('需求文档');
    const bHasXuqiu = b.includes('需求文档');
    if (aHasXuqiu && !bHasXuqiu) return -1;
    if (!aHasXuqiu && bHasXuqiu) return 1;
    return a.localeCompare(b);
  });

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
    hasDoc: mdFiles.length > 0,
    hasPrototype,
    prototypeCount,
    updateTime: stats.mtime,
    docList: mdFiles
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
 */
function rewriteImagePaths(content, workspace, requestId) {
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

    // 构建 API 路径
    const apiPath = `/api/${workspace}/requests/assets/${requestId}/${filePath}`;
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
    const files = await fs.readdir(folderPath);

    // 读取所有 markdown 文件
    const mdFiles = files.filter(f => f.endsWith('.md'));
    const docList = await Promise.all(
      mdFiles.map(async (filename) => {
        let content = await fs.readFile(
          path.join(folderPath, filename),
          'utf-8'
        );
        // 重写相对路径的图片引用，使其指向 API 静态资源端点
        content = rewriteImagePaths(content, workspace, id);
        return { name: filename, content };
      })
    );

    // 排序：包含"需求文档"的排在前面
    docList.sort((a, b) => {
      const aHasXuqiu = a.name.includes('需求文档');
      const bHasXuqiu = b.name.includes('需求文档');
      if (aHasXuqiu && !bHasXuqiu) return -1;
      if (!aHasXuqiu && bHasXuqiu) return 1;
      return a.name.localeCompare(b.name);
    });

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
