import fs from 'fs/promises';
import path from 'path';
import { getWorkspaceDir } from './fileScanner.js';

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
    const targetPath = validatePath(workspace, args.path || '');
    const workspaceDir = getWorkspaceDir(workspace);

    // 检查目标路径是否存在且为目录
    let stat;
    try {
      stat = await fs.stat(targetPath);
    } catch {
      return {
        content: [{ type: 'text', text: `路径不存在：${args.path || '/'}` }],
        isError: true
      };
    }

    if (!stat.isDirectory()) {
      return {
        content: [{ type: 'text', text: `路径不是目录：${args.path}` }],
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
    const pathInfo = args.path ? `路径: ${args.path}\n\n` : '工作区根目录\n\n';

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
        content: [{ type: 'text', text: '缺少必填参数：path（文件在工作区中的相对路径）' }],
        isError: true
      };
    }

    const resolvedPath = validatePath(workspace, filePath);

    // 检查文件是否存在
    let stat;
    try {
      stat = await fs.stat(resolvedPath);
    } catch {
      return {
        content: [{ type: 'text', text: `文件不存在：${filePath}` }],
        isError: true
      };
    }

    // 检查是否是文件
    if (stat.isDirectory()) {
      return {
        content: [{ type: 'text', text: `路径是目录而非文件：${filePath}。请使用 list_files 工具查看目录内容。` }],
        isError: true
      };
    }

    // 检查文件大小
    if (stat.size > MAX_FILE_SIZE) {
      return {
        content: [{ type: 'text', text: `文件过大：${filePath} (${formatSize(stat.size)})，超过 1MB 限制` }],
        isError: true
      };
    }

    // 检查是否是二进制文件
    const ext = path.extname(filePath).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext)) {
      return {
        content: [{ type: 'text', text: `无法读取二进制文件：${filePath} (${ext} 格式)，仅支持文本文件` }],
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
