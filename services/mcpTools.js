import fs from 'fs/promises';
import path from 'path';
import { createRequire } from 'module';
import { getWorkspaceDir, resolveRequestPath, scanRequests, scanDocsRecursive, getFolderFingerprint } from './fileScanner.js';

const require = createRequire(import.meta.url);
const { default: pinyin } = require('pinyin');

/**
 * 获取工作空间名称的拼音首字母缩写
 * - 纯英文名称：直接返回大写形式
 * - 中文名称：每个汉字取拼音首字母大写
 * - 混合名称：中文部分取拼音首字母，英文部分保持大写
 * @param {string} name - 工作空间名称
 * @returns {string} 首字母缩写
 */
export function getWorkspaceInitials(name) {
  if (!name) return 'UNKNOWN';

  try {
    const result = pinyin(name, { style: pinyin.STYLE_FIRST_LETTER });
    return result.map(item => item[0].toUpperCase()).join('');
  } catch {
    // fallback: 英文/数字直接取首字母
    let initials = '';
    for (const char of name) {
      if (/[a-zA-Z]/.test(char)) initials += char.toUpperCase();
      else if (/[0-9]/.test(char)) initials += char;
    }
    return initials || 'UNKNOWN';
  }
}

/**
 * 校验路径安全性，防止路径穿越
 * @param {string} workspace - 工作区名称
 * @param {string} inputPath - 用户输入的相对路径
 * @returns {string} 安全的绝对路径
 */
function validatePath(workspace, inputPath) {
  const workspaceDir = getWorkspaceDir(workspace);
  const resolved = path.resolve(workspaceDir, inputPath || '.');
  if (!resolved.startsWith(workspaceDir + path.sep) && resolved !== workspaceDir) {
    throw new Error(`路径不合法：${inputPath} 超出工作区范围`);
  }
  return resolved;
}

/**
 * 解析 MCP 输入的路径（支持 P-/S- 逻辑路径的递归查找）
 *
 * 当输入路径以 P- 或 S- 开头时，表示这是一个逻辑引用路径（如 "P-项目/S-需求/文档.md"），
 * 需要通过递归搜索来定位实际文件位置。
 * 其他路径（如浏览工作区原始目录结构）直接使用 validatePath 解析。
 *
 * @param {string} workspace - 工作区名称
 * @param {string} inputPath - 用户输入的路径
 * @returns {Promise<{ resolvedPath: string, logicalPath: string }>}
 */
export async function resolveMcpPath(workspace, inputPath) {
  if (!inputPath) {
    return { resolvedPath: validatePath(workspace, ''), logicalPath: '' };
  }

  let normalized = inputPath.replace(/\\/g, '/').replace(/^\/+/, '');
  let parts = normalized.split('/');

  // 如果第一个部分是工作空间名称，去掉它
  // 格式：workspace/P-项目/S-需求/文档.md → 去掉 workspace 后继续解析
  if (parts[0] === workspace) {
    parts = parts.slice(1);
    normalized = parts.join('/');
    if (!normalized) {
      return { resolvedPath: validatePath(workspace, ''), logicalPath: '' };
    }
  }

  // 检查是否是可递归解析的逻辑路径（以 P- 或 S- 开头）
  const firstPart = parts[0];
  if (!firstPart.startsWith('P-') && !firstPart.startsWith('S-')) {
    // 非 P-/S- 路径：使用直接路径解析
    return { resolvedPath: validatePath(workspace, normalized), logicalPath: normalized };
  }

  // 尝试提取 requestId 和剩余文件路径
  // 格式：P-项目/S-需求/子路径/文件.md → requestId=P-项目/S-需求, remainder=子路径/文件.md
  // 格式：S-需求/子路径/文件.md → requestId=S-需求, remainder=子路径/文件.md
  // 格式：P-项目 → requestId=P-项目 (这是项目根目录)
  // 格式：S-需求 → requestId=S-需求 (这是需求根目录)

  let requestId;
  let remainder;

  if (firstPart.startsWith('P-')) {
    // P- 开头：找下一个 S- 部分作为 requestId 的结束
    const sIdx = parts.slice(1).findIndex(p => p.startsWith('S-'));
    if (sIdx === -1) {
      // 只有 P-项目，没有 S-需求：整个路径是项目根，用直接解析作为 fallback
      return { resolvedPath: validatePath(workspace, normalized), logicalPath: normalized };
    }
    const realSIdx = sIdx + 1; // 调整索引（因为 slice(1) 偏移了）
    requestId = parts.slice(0, realSIdx + 1).join('/'); // P-xxx/S-xxx
    remainder = parts.slice(realSIdx + 1).join('/');
  } else {
    // S- 开头：独立的 S- 需求
    requestId = firstPart;
    remainder = parts.slice(1).join('/');
  }

  try {
    const reqFolderPath = await resolveRequestPath(workspace, requestId);
    const resolvedPath = remainder
      ? path.join(reqFolderPath, ...remainder.split('/'))
      : reqFolderPath;

    // 安全检查
    const workspaceDir = getWorkspaceDir(workspace);
    if (!resolvedPath.startsWith(workspaceDir + path.sep) && resolvedPath !== workspaceDir) {
      throw new Error(`路径不合法：${inputPath} 超出工作区范围`);
    }

    // 返回时带上 workspace 前缀的 logical path（与 UI 复制格式保持一致）
    return { resolvedPath, logicalPath: `${workspace}/${normalized}` };
  } catch {
    // 递归查找失败，尝试直接路径解析作为 fallback
    try {
      return { resolvedPath: validatePath(workspace, normalized), logicalPath: normalized };
    } catch (e2) {
      throw new Error(`无法找到路径：${inputPath}`);
    }
  }
}

/**
 * 已知的二进制文件扩展名（图片单独处理，见 IMAGE_MIME_TYPES）
 */
const BINARY_EXTENSIONS = new Set([
  '.ico',
  '.pdf', '.zip', '.rar', '.7z', '.tar', '.gz',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.mp3', '.mp4', '.avi', '.mov', '.wmv', '.flv',
  '.exe', '.dll', '.bin', '.dat', '.db', '.sqlite'
]);

/**
 * 可读取的图片扩展名 → MIME 类型
 * 读取时以 base64 图片内容块返回，供支持视觉的模型直接查看
 */
const IMAGE_MIME_TYPES = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.webp', 'image/webp'],
  ['.bmp', 'image/bmp']
]);

/**
 * 不限量返回整份内容的阈值：文件不超过这个大小且调用方没传 offset/limit 时，整份返回
 * （超过则返回开头一段 + 分段读取提示，不再直接拒绝）
 */
const MAX_FULL_FILE_SIZE = 1 * 1024 * 1024;

/**
 * 单次返回的最大字节数（防止一行的压缩产物撑爆一次响应）
 */
const MAX_CHUNK_BYTES = 512 * 1024;

/**
 * 大文件默认返回的行数，以及单次可请求的最大行数
 * （工具描述里会引用这两个值，保持导出一致）
 */
export const DEFAULT_HEAD_LINES = 500;
export const MAX_CHUNK_LINES = 5000;

/**
 * 文本文件绝对上限：超过则拒绝（按行分段需要把文件读进内存，避免超大文件打爆服务）
 */
const MAX_TEXT_FILE_SIZE = 50 * 1024 * 1024;

/**
 * 图片文件大小限制：5MB（base64 编码后约 6.7MB）
 */
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

/**
 * 格式化文件大小
 */
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * 树的缩进单位
 */
const TREE_INDENT = '    ';

/**
 * 文件大小的显示后缀（如 " (12.3 KB)"）；stat 失败时返回空串，不影响列表输出
 * @param {string} reqPath - 需求文件夹的绝对路径
 * @param {string} relPath - 文件相对需求文件夹的路径
 * @returns {Promise<string>}
 */
async function fileSizeSuffix(reqPath, relPath) {
  try {
    const stat = await fs.stat(path.join(reqPath, relPath));
    return ` (${formatSize(stat.size)})`;
  } catch {
    return '';
  }
}

/**
 * 递归渲染文档树为缩进文本行（文件夹带 / 后缀，文件带大小，与文件一起缩进排列）
 * @param {Array} tree - scanDocsRecursive 返回的树节点数组
 * @param {string} reqPath - 该需求文件夹的绝对路径（用于计算文件大小）
 * @param {string} baseIndent - 当前层级的缩进
 * @returns {Promise<string>}
 */
async function renderDocTreeLines(tree, reqPath, baseIndent) {
  let out = '';
  for (const node of tree) {
    if (node.type === 'folder') {
      out += `${baseIndent}${node.name}/\n`;
      out += await renderDocTreeLines(node.children, reqPath, baseIndent + TREE_INDENT);
    } else {
      out += `${baseIndent}${node.name}${await fileSizeSuffix(reqPath, node.path)}\n`;
    }
  }
  return out;
}

/**
 * 构建逻辑文档树（与前端一致的 P-项目/S-需求/文档分类/MD文档 结构）
 * @param {string} workspace - 工作区名称
 * @param {string|undefined} filterPath - 可选的过滤路径
 * @param {boolean} includeAll - true 时列出所有文件（含原型、图片、资源），false 时仅列出 Markdown 文档
 * @returns {Promise<string>} 格式化的文档树文本
 */
async function buildLogicalTree(workspace, filterPath, includeAll = false) {
  const { items } = await scanRequests(workspace);
  if (!items.length) return '目录为空';

  // 需求文件夹绝对路径缓存（resolveRequestPath 内部是递归查找，成本较高）
  const reqPathCache = new Map();
  async function getReqPath(reqId) {
    if (!reqPathCache.has(reqId)) {
      reqPathCache.set(reqId, await resolveRequestPath(workspace, reqId));
    }
    return reqPathCache.get(reqId);
  }

  // 全量模式下需求文件夹的实际文件树需要单独扫描（scanRequests 返回的 docTree 仅含 .md）
  const allTreeCache = new Map();
  async function getAllTree(reqId) {
    if (!allTreeCache.has(reqId)) {
      allTreeCache.set(reqId, await scanDocsRecursive(await getReqPath(reqId), '', true));
    }
    return allTreeCache.get(reqId);
  }

  // 需求是否要在树里展示：全量模式看是否有任意文件，文档模式看是否有 Markdown
  async function shouldShow(req) {
    if (!includeAll) return req.hasDoc;
    const tree = await getAllTree(req.id);
    return tree.length > 0;
  }

  async function getTree(req) {
    return includeAll ? await getAllTree(req.id) : (req.docTree || []);
  }

  // 渲染某个需求的文档树（文件后附大小）
  async function renderReqTree(req, baseIndent) {
    return await renderDocTreeLines(await getTree(req), await getReqPath(req.id), baseIndent);
  }

  let filterProject = null;   // P-xxx
  let filterReq = null;       // S-xxx

  // 解析过滤路径：支持 "P-xxx", "P-xxx/S-xxx" 两种粒度
  if (filterPath) {
    const normalized = filterPath.replace(/\\/g, '/').replace(/^\/+/, '');
    const parts = normalized.split('/').filter(Boolean);
    // 跳过工作空间名
    const first = parts[0];
    if (first === workspace) {
      parts.shift();
    }
    if (parts.length >= 1 && parts[0].startsWith('P-')) {
      filterProject = parts[0];
    } else if (parts.length >= 1 && parts[0].startsWith('S-')) {
      filterReq = parts[0];
    }
    if (parts.length >= 2 && parts[1] && parts[1].startsWith('S-')) {
      filterReq = parts[1];
    }
  }

  let result = `${workspace}\n`;

  for (const item of items) {
    if (item.type === 'project') {
      // 如果指定了 filterReq 且它在项目内，显示该项目
      // 如果指定了 filterProject，只显示该项目
      if (filterProject && item.id !== filterProject) {
        // 检查 filterReq 是否在这个项目内
        if (!filterReq || !item.requirements.some(r => r.id.endsWith(filterReq))) {
          continue;
        }
      }
      if (filterReq && !filterProject && !item.requirements.some(r => r.id.endsWith(filterReq))) {
        continue;
      }

      result += `${TREE_INDENT}${item.name}\n`;
      for (const req of item.requirements) {
        if (filterReq && !req.id.endsWith(filterReq)) continue;
        if (!await shouldShow(req)) continue; // 文档模式只显示有文档的需求，全量模式显示有任意文件的需求
        result += `${TREE_INDENT}${TREE_INDENT}${req.name}\n`;
        result += await renderReqTree(req, TREE_INDENT + TREE_INDENT + TREE_INDENT);
      }
    } else if (item.type === 'requirement') {
      // 独立需求
      if (filterProject) continue; // 过滤项目时不显示独立需求
      if (filterReq && item.id !== filterReq) continue;
      if (!await shouldShow(item)) continue;
      result += `${TREE_INDENT}${item.name}\n`;
      result += await renderReqTree(item, TREE_INDENT + TREE_INDENT);
    }
  }

  return result;
}

/**
 * MCP 工具：列出工作区文件结构
 * 返回与前端一致的 P-项目/S-需求 逻辑树；默认仅列 Markdown 文档，
 * all=true 时列出需求下的所有文件（含原型 HTML、图片、CSS/JS 资源等）
 * @param {string} workspace - 工作区名称
 * @param {{ path?: string, all?: boolean }} args - 可选过滤路径、是否列出全部文件
 * @returns {Promise<{ content: Array<{ type: string, text: string }>, isError?: boolean }>}
 */
export async function listFiles(workspace, args = {}) {
  try {
    const filterPath = args.path || '';
    const output = await buildLogicalTree(workspace, filterPath, !!args.all);

    if (!output.trim()) {
      return {
        content: [{ type: 'text', text: '目录为空' }]
      };
    }

    return {
      content: [{ type: 'text', text: output }]
    };
  } catch (error) {
    return {
      content: [{ type: 'text', text: `列出文件失败：${error.message}` }],
      isError: true
    };
  }
}

/**
 * MCP 工具：读取文件内容
 * 支持 Markdown、HTML 原型、CSS/JS 等文本文件；图片以 base64 内容块返回。
 * 文本文件超过 MAX_FULL_FILE_SIZE 时不再拒绝，而是返回开头若干行并给出分段读取（offset/limit）提示
 * @param {string} workspace - 工作区名称
 * @param {{ path: string, offset?: number, limit?: number }} args - 文件路径，可选起始行号与行数
 * @returns {Promise<{ content: Array<{ type: string, text?: string, data?: string, mimeType?: string }>, isError?: boolean }>}
 */
export async function readFile(workspace, args = {}) {
  try {
    const filePath = args.path;
    if (!filePath) {
      return {
        content: [{ type: 'text', text: '缺少必填参数：path（文件路径，格式：工作空间/P-项目/S-需求/文件名）' }],
        isError: true
      };
    }

    const { resolvedPath, logicalPath } = await resolveMcpPath(workspace, filePath);

    // 检查文件是否存在
    let stat;
    try {
      stat = await fs.stat(resolvedPath);
    } catch {
      return {
        content: [{ type: 'text', text: `文件不存在：${logicalPath}` }],
        isError: true
      };
    }

    // 检查是否是文件
    if (stat.isDirectory()) {
      return {
        content: [{ type: 'text', text: `路径是目录而非文件：${logicalPath}。请使用 list_files 工具查看目录内容。` }],
        isError: true
      };
    }

    const ext = path.extname(resolvedPath).toLowerCase();

    // 图片：以 base64 内容块返回，供支持视觉的模型直接查看
    const mimeType = IMAGE_MIME_TYPES.get(ext);
    if (mimeType) {
      if (stat.size > MAX_IMAGE_SIZE) {
        return {
          content: [{ type: 'text', text: `图片过大：${logicalPath} (${formatSize(stat.size)})，超过 ${formatSize(MAX_IMAGE_SIZE)} 限制` }],
          isError: true
        };
      }
      const buffer = await fs.readFile(resolvedPath);
      return {
        content: [
          { type: 'text', text: `图片：${logicalPath}（${formatSize(stat.size)}，${mimeType}）` },
          { type: 'image', data: buffer.toString('base64'), mimeType }
        ]
      };
    }

    // 检查是否是二进制文件
    if (BINARY_EXTENSIONS.has(ext)) {
      return {
        content: [{ type: 'text', text: `无法读取二进制文件：${logicalPath} (${ext} 格式)，仅支持文本文件和图片` }],
        isError: true
      };
    }

    if (stat.size > MAX_TEXT_FILE_SIZE) {
      return {
        content: [{ type: 'text', text: `文件过大：${logicalPath} (${formatSize(stat.size)})，超过 ${formatSize(MAX_TEXT_FILE_SIZE)} 上限，无法读取` }],
        isError: true
      };
    }

    const content = await fs.readFile(resolvedPath, 'utf-8');

    // 未指定范围且文件不大：整份返回
    const rangeRequested = Number.isInteger(args.offset) || Number.isInteger(args.limit);
    if (!rangeRequested && stat.size <= MAX_FULL_FILE_SIZE) {
      return {
        content: [{ type: 'text', text: content }]
      };
    }

    return readFileRange(content, logicalPath, stat.size, args);
  } catch (error) {
    // 处理编码错误（可能是不在二进制扩展名列表中的二进制文件）
    if (error.code === 'ERR_INVALID_UTF8') {
      return {
        content: [{ type: 'text', text: `文件编码异常，可能不是文本文件：${args.path}` }],
        isError: true
      };
    }
    return {
      content: [{ type: 'text', text: `读取文件失败：${error.message}` }],
      isError: true
    };
  }
}

/**
 * 从输入路径截取「需求」级别的逻辑 id
 * 支持 P-项目/S-需求、S-需求、P-项目 三种粒度；更深的子路径会被丢弃（打包接口只支持到需求根目录）
 * @param {string} workspace - 工作区名称
 * @param {string} inputPath - 调用方传入的路径
 * @returns {string} 逻辑 id
 */
export function toRequestId(workspace, inputPath) {
  let parts = String(inputPath || '').replace(/\\/g, '/').replace(/^\/+/, '').split('/').filter(Boolean);
  if (parts[0] === workspace) parts = parts.slice(1);
  if (!parts.length) return '';

  if (parts[0].startsWith('P-')) {
    const sIdx = parts.slice(1).findIndex(p => p.startsWith('S-'));
    // 没找到 S- 子需求时，按项目整体处理（打包整个项目）
    return sIdx === -1 ? parts[0] : parts.slice(0, sIdx + 2).join('/');
  }
  return parts[0];
}

/**
 * 拼接需求打包下载链接
 * @param {string} baseUrl - 形如 http://192.168.50.74:3456
 * @param {string} workspace - 工作区名称
 * @param {string} requestId - 逻辑 id（如 P-项目/S-需求）
 * @returns {string} 下载 URL（路径分段已编码，可直接 curl）
 */
export function buildDownloadUrl(baseUrl, workspace, requestId) {
  const encodedId = requestId.split('/').map(encodeURIComponent).join('/');
  return `${baseUrl}/api/${encodeURIComponent(workspace)}/requests/download/${encodedId}`;
}

/**
 * MCP 工具：返回整个需求文件夹的 zip 下载链接（agent 自行下载解压后本地检索）
 *
 * 设计意图：需求里文件多、或单个文件很大时，逐个 read_file 会把上下文塞满；
 * 改为让 agent 把整个文件夹拉到本地，用本地搜索工具处理。
 * 通过内容指纹（fingerprint）判断本地副本是否需要更新 —— 调用时带上上次的指纹即可。
 *
 * @param {string} workspace - 工作区名称
 * @param {{ path: string, knownFingerprint?: string }} args - 需求路径、上次拿到的指纹
 * @param {string} baseUrl - 服务对外地址（从请求头推导，用于拼下载链接）
 * @returns {Promise<{ content: Array<{ type: string, text: string }>, isError?: boolean }>}
 */
export async function downloadRequest(workspace, args = {}, baseUrl = '') {
  try {
    const inputPath = args.path;
    if (!inputPath) {
      return {
        content: [{ type: 'text', text: '缺少必填参数：path（需求路径，格式：P-项目/S-需求 或 S-需求）' }],
        isError: true
      };
    }

    const requestId = toRequestId(workspace, inputPath);
    if (!requestId) {
      return {
        content: [{ type: 'text', text: `无法识别需求路径：${inputPath}` }],
        isError: true
      };
    }

    let folderPath;
    try {
      folderPath = await resolveRequestPath(workspace, requestId);
    } catch {
      return {
        content: [{ type: 'text', text: `需求不存在：${requestId}。请用 list_files 确认路径。` }],
        isError: true
      };
    }

    const stat = await fs.stat(folderPath);
    if (!stat.isDirectory()) {
      return {
        content: [{ type: 'text', text: `路径不是文件夹：${requestId}。单个文件请用 read_file。` }],
        isError: true
      };
    }

    const info = await getFolderFingerprint(folderPath);
    const displayName = requestId.split('/').pop();
    const url = buildDownloadUrl(baseUrl, workspace, requestId);
    const summary =
      `需求：${workspace}/${requestId}\n` +
      `内容指纹：${info.fingerprint}（共 ${info.fileCount} 个文件 / ${formatSize(info.totalBytes)}，` +
      `最后修改 ${info.latestMtime ? formatDateTime(info.latestMtime) : '未知'}）`;

    // 指纹一致：明确告诉调用方不用再下载
    if (args.knownFingerprint && args.knownFingerprint === info.fingerprint) {
      return {
        content: [{
          type: 'text',
          text: `${summary}\n\n本地副本已是最新（指纹与 knownFingerprint 一致），无需重新下载，直接在你本地已解压的目录里检索即可。\n` +
            `如果本地文件缺失或损坏，仍可重新下载：${url}`
        }]
      };
    }

    const changed = args.knownFingerprint
      ? `本地副本已过期（knownFingerprint=${args.knownFingerprint}，当前为 ${info.fingerprint}），请重新下载并解压覆盖。`
      : '（未提供 knownFingerprint，无法判断本地副本是否最新）';

    return {
      content: [{
        type: 'text',
        text: `${summary}\n\n${changed}\n\n` +
          `下载链接（GET 直接返回 zip，解压后根目录即需求文件夹）：\n${url}\n\n` +
          `建议用法：\n` +
          `1. 下载并解压（<本地目录> 换成你自己的工作目录）：\n` +
          `   curl -L -o "${displayName}.zip" "${url}" && unzip -o "${displayName}.zip" -d "<本地目录>"\n` +
          `   （macOS/Linux 用 unzip；Windows PowerShell 用 Expand-Archive -Path "${displayName}.zip" -DestinationPath "<本地目录>" -Force）\n` +
          `2. 在解压出的目录里用本地工具（grep/ripgrep、读文件）检索，不要再逐个调用 read_file，省 token 也更快。\n` +
          `3. 记下指纹 ${info.fingerprint}（例如写进 <本地目录>/.prdcloud-sync.json）。\n` +
          `4. 之后需要更新时：再次调用本工具并带上 knownFingerprint=${info.fingerprint} —— 内容没变会直接告诉你「已最新」，不会让你白下一遍。\n` +
          `   也可以让服务端做条件下载：curl -L -z "<本地已下载的 zip>" -o "${displayName}.zip" "${url}"（服务端支持 ETag/Last-Modified，内容未变返回 304，不重复传输）。`
      }]
    };
  } catch (error) {
    return {
      content: [{ type: 'text', text: `获取下载链接失败：${error.message}` }],
      isError: true
    };
  }
}

/**
 * 格式化时间（与工具输出里的时间基准保持一致：服务器本地时间）
 */
function formatDateTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * 按行切分文本内容，返回「说明 + 内容」两个内容块
 *
 * offset 为起始行号（1 起），limit 为返回行数（默认 DEFAULT_HEAD_LINES）;
 * 单行过长导致超过 MAX_CHUNK_BYTES 时按字节截断（压缩后的 JS/CSS 常见）
 *
 * @param {string} content - 文件全文
 * @param {string} logicalPath - 逻辑路径（用于提示文案）
 * @param {number} totalBytes - 文件字节数
 * @param {{ offset?: number, limit?: number }} args
 * @returns {{ content: Array<{ type: string, text: string }>, isError?: boolean }}
 */
function readFileRange(content, logicalPath, totalBytes, args) {
  const lines = content.split(/\r?\n/);
  // 文件以换行结尾时，split 会多出一个空串，不计入行数
  const totalLines = lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;

  const offset = Number.isInteger(args.offset) && args.offset > 0 ? args.offset : 1;
  const limit = Number.isInteger(args.limit) && args.limit > 0
    ? Math.min(args.limit, MAX_CHUNK_LINES)
    : DEFAULT_HEAD_LINES;

  if (offset > totalLines) {
    return {
      content: [{ type: 'text', text: `起始行超出文件末尾：${logicalPath} 共 ${totalLines} 行，请求从第 ${offset} 行开始` }],
      isError: true
    };
  }

  const start = offset - 1;
  const end = Math.min(start + limit, totalLines);
  let chunk = lines.slice(start, end).join('\n');
  let byteTruncated = false;

  if (Buffer.byteLength(chunk, 'utf-8') > MAX_CHUNK_BYTES) {
    // 截断处可能落在多字节字符中间，去掉末尾残缺字符
    chunk = Buffer.from(chunk, 'utf-8').subarray(0, MAX_CHUNK_BYTES).toString('utf-8').replace(/\uFFFD+$/, '');
    byteTruncated = true;
  }

  if (offset === 1 && end >= totalLines && !byteTruncated) {
    return { content: [{ type: 'text', text: chunk }] };
  }

  const rangeText = byteTruncated
    ? `本次返回第 ${offset}-${end} 行，但内容因单行过长被截断到 ${formatSize(MAX_CHUNK_BYTES)}（压缩后的 JS/CSS 常见，按行分页对这类文件无效）`
    : `本次返回第 ${offset}-${end} 行`;
  const nextHint = end < totalLines
    ? `继续读取请传 offset=${end + 1}（单次最多 ${MAX_CHUNK_LINES} 行）`
    : (byteTruncated ? '这已是最后一行，剩余内容无法通过本工具获取' : '已到文件末尾');

  // 内容被字节截断时拿不到完整文件，落盘 + 本地检索的引导在这类文件上没有意义
  const tailHint = byteTruncated
    ? ''
    : '如果需要在同一份文件上反复查找，建议先把内容保存到本地临时文件，再用本地搜索查看需要的片段（本地落盘与检索由调用方 agent 自己完成）。';

  return {
    content: [
      {
        type: 'text',
        text: `[大文件，仅返回部分内容] ${logicalPath}：共 ${totalLines} 行 / ${formatSize(totalBytes)}，${rangeText}。${nextHint}。${tailHint}`
      },
      { type: 'text', text: chunk }
    ]
  };
}
