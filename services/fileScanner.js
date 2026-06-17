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
 * 判断是否是分类文件夹（C- 开头）
 */
function isCategoryFolder(name) {
  return name.startsWith('C-');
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
 * 扫描分类文件夹内的项目和需求
 */
async function scanCategory(categoryName, categoryPath) {
  const entries = await fs.readdir(categoryPath, { withFileTypes: true });
  const folders = entries.filter(e => e.isDirectory() && !e.name.startsWith('.'));

  const items = [];
  let totalRequirements = 0;

  for (const folder of folders) {
    const folderPath = path.join(categoryPath, folder.name);

    if (isProjectFolder(folder.name)) {
      const projectResult = await scanProject(folder.name, folderPath, categoryName);
      if (projectResult.requirements.length > 0) {
        items.push(projectResult);
        totalRequirements += projectResult.requirements.length;
      }
    } else if (isRequirementFolder(folder.name)) {
      const reqMeta = await getRequirementMeta(folderPath, folder.name, categoryName);
      items.push(reqMeta);
      totalRequirements++;
    }
  }

  items.sort((a, b) => new Date(b.updateTime) - new Date(a.updateTime));

  return {
    id: categoryName,
    name: categoryName,
    type: 'category',
    items,
    requirementCount: totalRequirements,
    updateTime: items.length ? items[0].updateTime : new Date().toISOString()
  };
}

/**
 * 扫描所有项目和需求
 */
export async function scanRequests(workspace) {
  try {
    const workspaceDir = getWorkspaceDir(workspace);
    const entries = await fs.readdir(workspaceDir, { withFileTypes: true });
    const folders = entries.filter(e => e.isDirectory() && !e.name.startsWith('.'));

    const categories = []; // C- 分组
    const ungrouped = []; // 未分组的 P-/S-
    let totalRequirements = 0;

    for (const folder of folders) {
      const folderPath = path.join(workspaceDir, folder.name);

      if (isCategoryFolder(folder.name)) {
        // 分类文件夹：扫描内部的 P- 和 S-
        const categoryResult = await scanCategory(folder.name, folderPath);
        categories.push(categoryResult);
        totalRequirements += categoryResult.requirementCount;
      } else if (isProjectFolder(folder.name)) {
        const projectResult = await scanProject(folder.name, folderPath);
        if (projectResult.requirements.length > 0) {
          ungrouped.push(projectResult);
          totalRequirements += projectResult.requirements.length;
        }
      } else if (isRequirementFolder(folder.name)) {
        const reqMeta = await getRequirementMeta(folderPath, folder.name);
        ungrouped.push(reqMeta);
        totalRequirements++;
      }
      // 其他文件夹忽略
    }

    // 未分组按更新时间倒序
    ungrouped.sort((a, b) => new Date(b.updateTime) - new Date(a.updateTime));
    // 分组按更新时间倒序
    categories.sort((a, b) => new Date(b.updateTime) - new Date(a.updateTime));

    const projectCount = categories.reduce((sum, c) => sum + c.items.filter(r => r.type === 'project').length, 0)
      + ungrouped.filter(r => r.type === 'project').length;

    return {
      categories,
      ungrouped,
      projectCount,
      requirementCount: totalRequirements
    };
  } catch (error) {
    console.error('扫描需求失败:', error);
    return { categories: [], ungrouped: [], projectCount: 0, requirementCount: 0 };
  }
}

/**
 * 扫描项目文件夹
 */
async function scanProject(projectName, projectPath, parentCategory = '') {
  const stats = await fs.stat(projectPath);
  const entries = await fs.readdir(projectPath, { withFileTypes: true });
  const reqFolders = entries.filter(e => e.isDirectory() && isRequirementFolder(e.name));

  const requirements = [];
  let latestTime = stats.mtime;

  for (const reqFolder of reqFolders) {
    const reqPath = path.join(projectPath, reqFolder.name);
    try {
      const reqMeta = await getRequirementMeta(reqPath, reqFolder.name, parentCategory ? `${parentCategory}/${projectName}` : projectName);
      requirements.push(reqMeta);

      // 更新项目的最新时间
      if (new Date(reqMeta.updateTime) > new Date(latestTime)) {
        latestTime = reqMeta.updateTime;
      }
    } catch (err) {
      console.error(`扫描需求 ${reqFolder.name} 失败:`, err);
    }
  }

  // 按更新时间倒序
  requirements.sort((a, b) => new Date(b.updateTime) - new Date(a.updateTime));

  return {
    id: parentCategory ? `${parentCategory}/${projectName}` : projectName,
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
 */
export async function getRequestDetail(workspace, id) {
  // id 可能是 "S-独立需求" 或 "P-项目/S-需求"
  const parts = id.split('/');
  const workspaceDir = getWorkspaceDir(workspace);
  let folderPath;

  if (parts.length === 1) {
    // 独立需求
    folderPath = path.join(workspaceDir, parts[0]);
  } else {
    // 项目内的需求
    folderPath = path.join(workspaceDir, ...parts);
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
 * 获取原型文件路径
 */
export function getPrototypeFilePath(workspace, requestId, filePath) {
  // requestId 可能是 "S-独立需求" 或 "P-项目/S-需求"
  const parts = requestId.split('/');
  const workspaceDir = getWorkspaceDir(workspace);

  // 移除前导斜杠和 "/原型/" 前缀
  const normalizedPath = filePath
    .replace(/^\//, '')
    .replace(/^原型[/\\]/, '')
    .split('/')
    .join(path.sep);

  // 构建完整路径
  return path.join(workspaceDir, ...parts, '原型', normalizedPath);
}