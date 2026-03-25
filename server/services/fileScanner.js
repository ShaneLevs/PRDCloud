import fs from 'fs/promises';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), '..', 'data');

/**
 * 扫描所有需求文件夹
 */
export async function scanRequests() {
  try {
    const entries = await fs.readdir(DATA_DIR, { withFileTypes: true });
    const folders = entries.filter(e => e.isDirectory() && !e.name.startsWith('.'));

    const requests = await Promise.all(
      folders.map(async (folder) => {
        const folderPath = path.join(DATA_DIR, folder.name);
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

        return {
          id: folder.name,
          name: folder.name,
          hasDoc: mdFiles.length > 0,
          hasPrototype,
          prototypeCount,
          updateTime: stats.mtime,
          docList: mdFiles
        };
      })
    );

    // 按更新时间倒序
    return requests.sort((a, b) => new Date(b.updateTime) - new Date(a.updateTime));
  } catch (error) {
    console.error('扫描需求失败:', error);
    return [];
  }
}

/**
 * 获取单个需求详情
 */
export async function getRequestDetail(id) {
  const folderPath = path.join(DATA_DIR, id);

  try {
    const files = await fs.readdir(folderPath);

    // 读取所有 markdown 文件
    const mdFiles = files.filter(f => f.endsWith('.md'));
    const docList = await Promise.all(
      mdFiles.map(async (filename) => {
        const content = await fs.readFile(
          path.join(folderPath, filename),
          'utf-8'
        );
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

        // 按文件名排序，确保顺序一致
        prototypeFiles.sort((a, b) => a.name.localeCompare(b.name));
      }
    } catch {
      hasPrototype = false;
    }

    return {
      id,
      name: id,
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
export function getPrototypeFilePath(requestId, filePath) {
  // 移除前导斜杠和 "/原型/" 前缀（因为后面会再次加入原型目录）
  const normalizedPath = filePath
    .replace(/^\//, '')
    .replace(/^原型[/\\]/, '')
    .split('/')
    .join(path.sep);
  return path.join(DATA_DIR, requestId, '原型', normalizedPath);
}
