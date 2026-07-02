import fs from 'fs/promises';
import path from 'path';
import { createRequire } from 'module';
import { getWorkspaceDir, resolveRequestPath } from './fileScanner.js';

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
async function resolveMcpPath(workspace, inputPath) {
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
 * 已知的二进制文件扩展名
 */
const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.webp', '.svg',
  '.pdf', '.zip', '.rar', '.7z', '.tar', '.gz',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.mp3', '.mp4', '.avi', '.mov', '.wmv', '.flv',
  '.exe', '.dll', '.bin', '.dat', '.db', '.sqlite'
]);

/**
 * 文件大小限制：1MB
 */
const MAX_FILE_SIZE = 1 * 1024 * 1024;

/**
 * 格式化文件大小
 */
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * 递归扫描目录，构建文件树文本
 * @param {string} dirPath - 目录绝对路径
 * @param {string} workspaceDir - 工作区根目录绝对路径
 * @param {number} indent - 缩进级别
 * @returns {string} 格式化的文件树文本
 */
async function scanDirectory(dirPath, workspaceDir, indent = 0) {
  const prefix = '  '.repeat(indent);
  let result = '';

  let entries;
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return `${prefix}(无法读取目录)\n`;
  }

  // 过滤隐藏文件/目录，排序：目录在前，文件在后
  const visible = entries.filter(e => !e.name.startsWith('.'));
  const dirs = visible.filter(e => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name));
  const files = visible.filter(e => e.isFile()).sort((a, b) => a.name.localeCompare(b.name));

  for (const dir of dirs) {
    const dirFullPath = path.join(dirPath, dir.name);
    result += `${prefix}${dir.name}/\n`;
    result += await scanDirectory(dirFullPath, workspaceDir, indent + 1);
  }

  for (const file of files) {
    let sizeInfo = '';
    try {
      const stat = await fs.stat(path.join(dirPath, file.name));
      sizeInfo = ` (${formatSize(stat.size)})`;
    } catch {
      sizeInfo = ' (未知大小)';
    }
    result += `${prefix}${file.name}${sizeInfo}\n`;
  }

  return result;
}

/**
 * MCP 工具：列出工作区文件
 * @param {string} workspace - 工作区名称
 * @param {{ path?: string }} args - 可选子路径
 * @returns {Promise<{ content: Array<{ type: string, text: string }>, isError?: boolean }>}
 */
export async function listFiles(workspace, args = {}) {
  try {
    const inputPath = args.path || '';
    const { resolvedPath: targetPath, logicalPath } = await resolveMcpPath(workspace, inputPath);
    const workspaceDir = getWorkspaceDir(workspace);

    // 检查目标路径是否存在且为目录
    let stat;
    try {
      stat = await fs.stat(targetPath);
    } catch {
      return {
        content: [{ type: 'text', text: `路径不存在：${logicalPath || '/'}` }],
        isError: true
      };
    }

    if (!stat.isDirectory()) {
      return {
        content: [{ type: 'text', text: `路径不是目录：${logicalPath}` }],
        isError: true
      };
    }

    const output = await scanDirectory(targetPath, workspaceDir);

    if (!output.trim()) {
      return {
        content: [{ type: 'text', text: '目录为空' }]
      };
    }

    // 添加相对路径前缀信息
    const pathInfo = logicalPath
      ? `工作区: ${workspace}\n路径: ${logicalPath}\n\n`
      : `工作区: ${workspace} (根目录)\n\n`;

    return {
      content: [{ type: 'text', text: pathInfo + output }]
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
 * @param {string} workspace - 工作区名称
 * @param {{ path: string }} args - 文件在工作区中的相对路径
 * @returns {Promise<{ content: Array<{ type: string, text: string }>, isError?: boolean }>}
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

    // 检查文件大小
    if (stat.size > MAX_FILE_SIZE) {
      return {
        content: [{ type: 'text', text: `文件过大：${logicalPath} (${formatSize(stat.size)})，超过 1MB 限制` }],
        isError: true
      };
    }

    // 检查是否是二进制文件
    const ext = path.extname(resolvedPath).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext)) {
      return {
        content: [{ type: 'text', text: `无法读取二进制文件：${logicalPath} (${ext} 格式)，仅支持文本文件` }],
        isError: true
      };
    }

    // 读取文件内容
    const content = await fs.readFile(resolvedPath, 'utf-8');

    return {
      content: [{ type: 'text', text: content }]
    };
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
