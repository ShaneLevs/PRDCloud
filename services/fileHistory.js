import fs from 'fs/promises';
import path from 'path';
import { getWorkspaceDir } from './fileScanner.js';
import { resolveMcpPath } from './mcpTools.js';

/**
 * Syncthing 文件版本（变更历史）查询
 *
 * 背景：data/ 下的工作区由产品经理通过 Syncthing 同步到服务器，文件夹类型为
 * receiveonly 并启用「简单文件版本控制」。每当文件被同步覆盖或删除，Syncthing
 * 会把旧内容完整归档到工作区根目录的 .stversions/ 下：
 *
 *   P-项目/S-需求/文档.md  →  .stversions/P-项目/S-需求/文档~20260918-172807.md
 *
 * 目录结构与原目录一致（镜像），时间戳插在扩展名之前。归档是整份文件副本而非
 * 增量补丁，因此可以在服务端两两做行级 diff，只把变更的行返回给模型。
 *
 * 两个时间含义不同（已用线上数据验证）：
 * - 文件名里的时间戳 = 该版本被替换（归档）的时刻
 * - 归档文件的 mtime  = 该版本内容最后写入的时刻
 *
 * 注意：版本控制只对「从其他设备同步过来的变更」生效，服务器本地改动不会归档；
 * 且只记录启用之后的变更，之前的历史无法追溯。
 */

const STVERSIONS_DIR = '.stversions';

/**
 * 时区处理
 *
 * 归档文件名里的时间戳由 Syncthing 按「宿主机本地时间」写入，不含时区信息；
 * 而文件的 mtime 是绝对时刻。容器一般跑在 UTC（与宿主机 CST 差 8 小时），
 * 若按运行环境的本地时区解析和显示，同一份变更记录里会混进两种时间基准，
 * 前后相差 8 小时。因此解析时间戳和格式化输出都固定用同一个时区。
 *
 * 默认 +08:00（北京时间），可用环境变量 HISTORY_TZ_OFFSET_MINUTES 覆盖。
 */
const TZ_OFFSET_MINUTES = Number.isFinite(Number(process.env.HISTORY_TZ_OFFSET_MINUTES))
  ? Number(process.env.HISTORY_TZ_OFFSET_MINUTES)
  : 480;
const TZ_OFFSET_MS = TZ_OFFSET_MINUTES * 60 * 1000;

/** 归档文件名形如 文档~20260918-172807.md（时间戳插在扩展名之前） */
const VERSION_NAME_RE = /^(.*)~([^~.]+)(\.[^.]*)?$/;
const VERSION_TAG_RE = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/;

/** 服务端 diff 的规模上限：超过则退化为「只报行数」，避免大文件把内存打满 */
const MAX_DIFF_CELLS = 4_000_000;

/** 单次响应最多输出的 diff 行数 */
const MAX_OUTPUT_LINES = 500;

/** 文本文件大小上限，超过则不做行级 diff */
const MAX_TEXT_SIZE = 2 * 1024 * 1024;

/**
 * 解析归档文件名，拆出原始文件名与归档时间
 * @param {string} filename - 归档文件名（不含目录）
 * @returns {{ originalName: string, versionTime: Date } | null} 不是版本文件时返回 null
 */
function parseVersionName(filename) {
  const match = VERSION_NAME_RE.exec(filename);
  if (!match) return null;

  const [, prefix, tag, ext = ''] = match;
  const timeMatch = VERSION_TAG_RE.exec(tag);
  if (!timeMatch) return null; // 形如 a~b.md 的普通文件名，不是归档版本

  const [, y, mo, d, h, mi, s] = timeMatch;
  const versionTime = new Date(
    Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)) - TZ_OFFSET_MS
  );
  if (Number.isNaN(versionTime.getTime())) return null;

  return { originalName: prefix + ext, versionTime };
}

/**
 * 归档目录的绝对路径（工作区根目录下的 .stversions）
 */
function getVersionsDir(workspace) {
  return path.join(getWorkspaceDir(workspace), STVERSIONS_DIR);
}

/**
 * 列出某个文件在 .stversions 中的全部历史版本
 * @param {string} workspace - 工作区名称
 * @param {string} relPath - 文件在工作区内的相对路径（/ 分隔）
 * @returns {Promise<Array<{ filePath: string, versionTime: Date, modTime: Date, size: number }>>}
 *          按归档时间升序；目录不存在时返回空数组
 */
async function listVersions(workspace, relPath) {
  const parts = relPath.split('/').filter(Boolean);
  if (!parts.length) return [];

  const targetName = parts[parts.length - 1];
  const versionDir = path.join(getVersionsDir(workspace), ...parts.slice(0, -1));

  let entries;
  try {
    entries = await fs.readdir(versionDir, { withFileTypes: true });
  } catch {
    return []; // .stversions 不存在（未启用版本控制）或该目录下无历史
  }

  const versions = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;

    const parsed = parseVersionName(entry.name);
    let versionTime;
    if (parsed) {
      if (parsed.originalName !== targetName) continue;
      versionTime = parsed.versionTime;
    } else {
      // 未打时间戳的归档（回收站式版本控制会保留原名），用 mtime 当版本时间
      if (entry.name !== targetName) continue;
      versionTime = null;
    }

    const filePath = path.join(versionDir, entry.name);
    let stat;
    try {
      stat = await fs.stat(filePath);
    } catch {
      continue;
    }

    versions.push({
      filePath,
      versionTime: versionTime ?? stat.mtime,
      modTime: stat.mtime,
      size: stat.size
    });
  }

  versions.sort((a, b) => a.versionTime - b.versionTime);
  return versions;
}

/**
 * 行级 diff：先裁掉公共前后缀，剩余部分做 LCS
 * @param {string[]} oldLines
 * @param {string[]} newLines
 * @param {boolean} ignoreWhitespace - 是否把「仅空白不同」的行视为相同
 * @returns {Array<{type: 'equal'|'del'|'ins', text: string}> | null} 无法计算（规模超限）时返回 null
 */
function diffLines(oldLines, newLines, ignoreWhitespace) {
  const norm = ignoreWhitespace
    ? (s) => s.replace(/\s+/g, '')
    : (s) => s;

  let start = 0;
  const maxStart = Math.min(oldLines.length, newLines.length);
  while (start < maxStart && norm(oldLines[start]) === norm(newLines[start])) start++;

  let end = 0;
  const maxEnd = Math.min(oldLines.length - start, newLines.length - start);
  while (end < maxEnd && norm(oldLines[oldLines.length - 1 - end]) === norm(newLines[newLines.length - 1 - end])) end++;

  const a = oldLines.slice(start, oldLines.length - end);
  const b = newLines.slice(start, newLines.length - end);

  // LCS 动态规划表
  if ((a.length + 1) * (b.length + 1) > MAX_DIFF_CELLS) return null;

  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * width + j] = norm(a[i]) === norm(b[j])
        ? table[(i + 1) * width + (j + 1)] + 1
        : Math.max(table[(i + 1) * width + j], table[i * width + (j + 1)]);
    }
  }

  const ops = [];
  for (let i = 0; i < start; i++) ops.push({ type: 'equal', text: oldLines[i] });

  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (norm(a[i]) === norm(b[j])) {
      ops.push({ type: 'equal', text: a[i] });
      i++;
      j++;
    } else if (table[(i + 1) * width + j] >= table[i * width + (j + 1)]) {
      ops.push({ type: 'del', text: a[i] });
      i++;
    } else {
      ops.push({ type: 'ins', text: b[j] });
      j++;
    }
  }
  while (i < a.length) ops.push({ type: 'del', text: a[i++] });
  while (j < b.length) ops.push({ type: 'ins', text: b[j++] });

  for (let k = oldLines.length - end; k < oldLines.length; k++) {
    ops.push({ type: 'equal', text: oldLines[k] });
  }

  return ops;
}

/**
 * 把操作序列折叠成带上下文的 hunk（相邻 hunk 自动合并）
 * @returns {Array<{ oldStart: number, oldCount: number, newStart: number, newCount: number, lines: string[] }>}
 */
function buildHunks(ops, context) {
  const changed = ops.map(op => op.type !== 'equal');

  // 标出需要输出的行：变更行 + 前后各 context 行
  const keep = new Array(ops.length).fill(false);
  for (let i = 0; i < ops.length; i++) {
    if (!changed[i]) continue;
    for (let k = Math.max(0, i - context); k <= Math.min(ops.length - 1, i + context); k++) {
      keep[k] = true;
    }
  }

  const hunks = [];
  let i = 0;
  while (i < ops.length) {
    if (!keep[i]) { i++; continue; }

    let end = i;
    while (end < ops.length && keep[end]) end++;

    const slice = ops.slice(i, end);
    let oldStart = 1;
    for (let k = 0; k < i; k++) if (ops[k].type !== 'ins') oldStart++;
    let newStart = 1;
    for (let k = 0; k < i; k++) if (ops[k].type !== 'del') newStart++;

    const oldCount = slice.filter(op => op.type !== 'ins').length;
    const newCount = slice.filter(op => op.type !== 'del').length;

    hunks.push({
      oldStart, oldCount, newStart, newCount,
      lines: slice.map(op => `${op.type === 'equal' ? ' ' : op.type === 'del' ? '-' : '+'}${op.text}`)
    });

    i = end;
  }

  return hunks;
}

/** 统计增删行数 */
function countChanges(ops) {
  let added = 0;
  let removed = 0;
  for (const op of ops) {
    if (op.type === 'ins') added++;
    else if (op.type === 'del') removed++;
  }
  return { added, removed };
}

/** 格式化时间为 YYYY-MM-DD HH:mm:ss（固定按 TZ_OFFSET_MINUTES 时区显示） */
function formatTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const t = new Date(date.getTime() + TZ_OFFSET_MS);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())} ` +
    `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}`;
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** 二进制文件按扩展名判断，不做行级 diff */
const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico',
  '.pdf', '.zip', '.rar', '.7z', '.tar', '.gz',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.mp3', '.mp4', '.avi', '.mov', '.wmv', '.flv',
  '.exe', '.dll', '.bin', '.dat', '.db', '.sqlite'
]);

/**
 * 读取文本内容并按行拆分；非文本/超限返回 null
 */
async function readLines(filePath) {
  if (BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase())) return null;

  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch {
    return null;
  }
  if (stat.size > MAX_TEXT_SIZE) return null;

  let content;
  try {
    content = await fs.readFile(filePath, 'utf-8');
  } catch {
    return null;
  }

  return content.split(/\r?\n/);
}

/**
 * 构建某个文件的完整修订序列（归档版本 + 当前工作副本），由旧到新
 * 工作副本不存在说明文件已被删除或改名，此时补一个「已删除」的伪修订，
 * 让「文件被删除」本身也作为一次变更出现在时间线里
 */
async function buildRevisions(workspace, relPath) {
  const versions = await listVersions(workspace, relPath);
  const workingPath = path.join(getWorkspaceDir(workspace), ...relPath.split('/').filter(Boolean));

  let working = null;
  try {
    const stat = await fs.stat(workingPath);
    if (stat.isFile()) {
      working = {
        filePath: workingPath,
        versionTime: stat.mtime,
        modTime: stat.mtime,
        size: stat.size,
        isWorking: true
      };
    }
  } catch {
    // 工作副本不存在：文件已被删除（或改名），此时归档就是全部历史
  }

  const revisions = [...versions];
  if (working) {
    revisions.push(working);
  } else if (versions.length) {
    const last = versions[versions.length - 1];
    revisions.push({
      filePath: null,
      versionTime: last.versionTime,
      modTime: last.versionTime,
      size: 0,
      isDeleted: true
    });
  }

  return { revisions, archivedCount: versions.length, working };
}

/**
 * 输出单个文件在两次修订之间的行级差异
 */
async function renderChange(oldRev, newRev, options, out) {
  const { context, ignoreWhitespace } = options;

  const oldLines = await readLines(oldRev.filePath);

  // 文件被删除：没有新内容可比，但「被删掉」这件事本身要出现在时间线里
  if (newRev.isDeleted) {
    out.push(`── 变更 · ${formatTime(newRev.versionTime)} · 文件被删除或改名`);
    out.push(`   删除前内容：${formatSize(oldRev.size)}` +
      (oldLines ? `，${oldLines.length} 行` : '（非文本文件）'));
    out.push('   归档中仍保留删除前的内容，可用 read_file 读取：' +
      `${oldRev.filePath ? path.basename(oldRev.filePath) : ''}`);
    out.push('');
    return;
  }

  const newLines = await readLines(newRev.filePath);

  // 变更发生时刻 = 新版本内容的写入时间。
  // 归档文件的 versionTime 是它「被下一次修改覆盖」的时刻，属于下一次变更，不能当成本次变更的时间。
  const newWhen = formatTime(newRev.modTime);
  const oldNote = `上一版本写于 ${formatTime(oldRev.modTime)}` +
    (newRev.isWorking ? '，本次修改后即为当前文件' : '，其后被本次修改覆盖');

  if (!oldLines || !newLines) {
    out.push(`── 变更 · 新版本写于 ${newWhen} · 无法比较行级差异`);
    out.push(`   ${oldNote}`);
    out.push(`   非文本文件或超过 ${formatSize(MAX_TEXT_SIZE)}，体积变化：` +
      `${formatSize(oldRev.size)} → ${formatSize(newRev.size)}`);
    out.push('');
    return;
  }

  const ops = diffLines(oldLines, newLines, ignoreWhitespace);
  if (!ops) {
    out.push(`── 变更 · 新版本写于 ${newWhen} · 规模过大，仅报行数`);
    out.push(`   ${oldNote}`);
    out.push(`   行数变化：${oldLines.length} → ${newLines.length} 行`);
    out.push('');
    return;
  }

  const { added, removed } = countChanges(ops);

  // 忽略空白后没有差异，说明这次改动只是格式调整（Markdown 表格重新对齐很常见）
  if (added === 0 && removed === 0 && ignoreWhitespace &&
      oldLines.join('\n') !== newLines.join('\n')) {
    out.push(`── 变更 · 新版本写于 ${newWhen} · 仅格式变化（已忽略空白差异）`);
    out.push(`   ${oldNote}`);
    out.push('   正文内容没有变化，改动只涉及空白/对齐。');
    out.push('');
    return;
  }

  out.push(`── 变更 · 新版本写于 ${newWhen} · +${added} / -${removed} 行`);
  out.push(`   ${oldNote}`);

  const hunks = buildHunks(ops, context);
  let emitted = 0;
  for (const hunk of hunks) {
    if (emitted >= MAX_OUTPUT_LINES) break;
    out.push(`@@ -${hunk.oldStart},${hunk.oldCount} +${hunk.newStart},${hunk.newCount} @@`);
    for (const line of hunk.lines) {
      if (emitted >= MAX_OUTPUT_LINES) break;
      out.push(line);
      emitted++;
    }
  }
  if (emitted >= MAX_OUTPUT_LINES) {
    out.push(`… 输出已截断（本次变更较大，仅显示前 ${MAX_OUTPUT_LINES} 行差异）`);
  }
  out.push('');
}

/**
 * MCP 工具：查询指定文件的变更历史
 * @param {string} workspace - 工作区名称
 * @param {{ path: string, limit?: number, context?: number, ignoreWhitespace?: boolean, diff?: boolean }} args
 */
export async function fileHistory(workspace, args = {}) {
  try {
    const inputPath = args.path;
    if (!inputPath) {
      return {
        content: [{ type: 'text', text: '缺少必填参数：path（文件路径，格式：工作空间/P-项目/S-需求/文件名）' }],
        isError: true
      };
    }

    const limit = Number.isInteger(args.limit) && args.limit > 0 ? args.limit : 5;
    const context = Number.isInteger(args.context) && args.context >= 0 ? args.context : 2;
    const ignoreWhitespace = args.ignoreWhitespace !== false;
    const wantDiff = args.diff !== false;

    // 解析路径。文件可能已被删除，此时按字面路径回退到 .stversions 镜像目录查找
    let relPath;
    try {
      const resolved = await resolveMcpPath(workspace, inputPath);
      relPath = path.relative(getWorkspaceDir(workspace), resolved.resolvedPath).split(path.sep).join('/');
    } catch {
      const literal = inputPath.replace(/\\/g, '/').replace(/^\/+/, '');
      const parts = literal.split('/').filter(Boolean);
      if (parts[0] === workspace) parts.shift();
      relPath = parts.join('/');
    }

    if (!relPath) {
      return {
        content: [{ type: 'text', text: `无法解析路径：${inputPath}` }],
        isError: true
      };
    }

    // 文件已被删除时 relPath 来自用户输入的字面路径，必须挡掉 .. 之类的穿越段，
    // 否则 .stversions 的路径拼接会逃出工作区（resolveMcpPath 分支已做过校验）
    if (relPath.split('/').filter(Boolean).includes('..')) {
      return {
        content: [{ type: 'text', text: `路径不合法：${inputPath} 超出工作区范围` }],
        isError: true
      };
    }

    const { revisions, archivedCount, working } = await buildRevisions(workspace, relPath);

    const label = `${workspace}/${relPath}`;

    if (revisions.length === 0) {
      let hint = '请用 list_files 确认路径。';
      try {
        await fs.stat(getVersionsDir(workspace));
      } catch {
        hint = `该工作区下没有 .stversions 目录，可能尚未启用 Syncthing 文件版本控制（` +
          `在 Syncthing 的文件夹设置里选择「简单文件版本控制」即可开启）。`;
      }
      return {
        content: [{
          type: 'text',
          text: `未找到文件：${label}\n` +
            `工作副本和 .stversions 归档中都不存在该文件。${hint}`
        }],
        isError: true
      };
    }

    if (archivedCount === 0) {
      return {
        content: [{
          type: 'text',
          text: `文件：${label}\n` +
            `没有变更记录。\n\n` +
            `可能原因：\n` +
            `1. 该工作区未启用 Syncthing 文件版本控制；\n` +
            `2. 自启用版本控制以来，这个文件还没有被覆盖或删除过；\n` +
            `3. 变更是在服务器本地改的（版本控制只归档从其他设备同步过来的变更）。`
        }]
      };
    }

    // 变更事件 = 相邻两个修订之间的差异（由旧到新）
    const changes = [];
    for (let i = 1; i < revisions.length; i++) {
      changes.push({ oldRev: revisions[i - 1], newRev: revisions[i] });
    }

    const totalChanges = changes.length;
    const shown = changes.slice(-limit);

    const out = [];
    out.push(`文件：${label}`);
    out.push(`修订数：${revisions.length}（归档 ${archivedCount} 个版本` +
      `${working ? ' + 当前工作副本' : '，文件已被删除'}）`);
    out.push(`共 ${totalChanges} 次变更` +
      (shown.length < totalChanges ? `，以下显示最近 ${shown.length} 次` : '') +
      `（由旧到新）`);
    out.push('');

    if (!wantDiff) {
      for (const { newRev } of shown) {
        out.push(`· ${formatTime(newRev.modTime)} · ${newRev.isDeleted ? '文件被删除' : '内容更新'}`);
      }
      return { content: [{ type: 'text', text: out.join('\n') }] };
    }

    for (const { oldRev, newRev } of shown) {
      await renderChange(oldRev, newRev, { context, ignoreWhitespace }, out);
    }

    return {
      content: [{ type: 'text', text: out.join('\n').replace(/\n+$/, '') }]
    };
  } catch (error) {
    return {
      content: [{ type: 'text', text: `查询变更历史失败：${error.message}` }],
      isError: true
    };
  }
}

/**
 * MCP 工具：列出工作区内最近有变更的文件
 * 用于回答「哪些文档最近被改过」这类问题
 */
export async function recentChanges(workspace, args = {}) {
  try {
    const days = Number.isFinite(args.days) && args.days > 0 ? args.days : 7;
    const limit = Number.isInteger(args.limit) && args.limit > 0 ? args.limit : 50;

    const versionsDir = getVersionsDir(workspace);
    let files;
    try {
      files = await fs.readdir(versionsDir, { recursive: true, withFileTypes: true });
    } catch {
      return {
        content: [{
          type: 'text',
          text: `工作区「${workspace}」没有变更记录。\n\n` +
            `可能原因：该工作区未启用 Syncthing 文件版本控制，或自启用以来还没有文件被覆盖/删除过。`
        }]
      };
    }

    // 按原始文件路径聚合归档版本
    const byFile = new Map();
    for (const entry of files) {
      if (!entry.isFile()) continue;

      // readdir 递归模式下 parentPath 为所在目录
      const dir = entry.parentPath || entry.path;
      const parsed = parseVersionName(entry.name);
      const relDir = path.relative(versionsDir, dir);
      let originalName = entry.name;
      let versionTime = null;

      if (parsed) {
        originalName = parsed.originalName;
        versionTime = parsed.versionTime;
      }

      const relPath = path.join(relDir, originalName).split(path.sep).join('/');
      const absPath = path.join(dir, entry.name);

      let stat;
      try {
        stat = await fs.stat(absPath);
      } catch {
        continue;
      }

      const record = byFile.get(relPath) || { relPath, versions: 0, lastArchivedAt: null, size: stat.size };
      record.versions++;
      if (!versionTime) versionTime = stat.mtime;
      if (!record.lastArchivedAt || versionTime > record.lastArchivedAt) {
        record.lastArchivedAt = versionTime;
      }
      byFile.set(relPath, record);
    }

    if (!byFile.size) {
      return {
        content: [{ type: 'text', text: `工作区「${workspace}」暂无历史版本记录。` }]
      };
    }

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const rows = [];

    for (const record of byFile.values()) {
      const workingPath = path.join(getWorkspaceDir(workspace), ...record.relPath.split('/'));
      let exists = false;
      let lastChange = record.lastArchivedAt;

      try {
        const stat = await fs.stat(workingPath);
        exists = stat.isFile();
        // 取两者较晚的一个：新内容的写入时间，或旧内容被归档的时刻。
        // 用较晚的那个可以避免「文档刚被同步覆盖，但新内容 mtime 偏早」时漏报。
        if (exists && stat.mtime > lastChange) lastChange = stat.mtime;
      } catch {
        exists = false;
      }

      if (lastChange < since) continue;
      rows.push({ ...record, exists, lastChange });
    }

    if (!rows.length) {
      return {
        content: [{
          type: 'text',
          text: `工作区「${workspace}」最近 ${days} 天内没有文件变更记录。\n` +
            `（共 ${byFile.size} 个文件有历史版本，可用 file_history 查询单个文件的具体改动）`
        }]
      };
    }

    rows.sort((a, b) => b.lastChange - a.lastChange);
    const shown = rows.slice(0, limit);

    const out = [];
    out.push(`工作区「${workspace}」最近 ${days} 天内有变更的文件：` +
      `${rows.length} 个${shown.length < rows.length ? `（显示前 ${shown.length} 个）` : ''}`);
    out.push('');

    for (const row of shown) {
      const status = row.exists ? '' : '（已删除）';
      out.push(`· ${formatTime(row.lastChange)} · 归档 ${row.versions} 个版本 · ${row.relPath}${status}`);
    }

    out.push('');
    out.push('用 file_history 查询某个文件「改了哪几行」。');

    return { content: [{ type: 'text', text: out.join('\n') }] };
  } catch (error) {
    return {
      content: [{ type: 'text', text: `查询最近变更失败：${error.message}` }],
      isError: true
    };
  }
}
