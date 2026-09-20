import express from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { scanWorkspaces } from '../services/fileScanner.js';
import { listFiles, readFile, downloadRequest, getWorkspaceInitials, DEFAULT_HEAD_LINES, MAX_CHUNK_LINES } from '../services/mcpTools.js';
import { fileHistory, recentChanges } from '../services/fileHistory.js';
import { recordToolCall, getUsageSummary } from '../services/mcpUsage.js';

const router = express.Router();

/**
 * 大文件处理提示：read_file 单次把整份内容送进上下文会撑爆模型上下文，
 * 因此大文件优先引导调用方改用 download_request（整包下载到本地检索），其次才是 offset/limit 分段读
 */
const LARGE_FILE_HINT =
  `\n\n大文件处理：不要一次性通读大文件（可参考 list_files 返回的文件大小）。` +
  `需要一次看多个文件、或文件很大（几 MB 的原型资源、压缩后的 JS/CSS）时，` +
  `优先用 download_request 把整个需求文件夹下载到本地解压，再用本地搜索工具（grep/ripgrep）检索，比逐个 read_file 更省 token。` +
  `只想取某一段时也可以分段读：超过 1MB 的文本文件默认只返回开头 ${DEFAULT_HEAD_LINES} 行，并在首个内容块里说明总行数和接下来怎么读；` +
  `继续读取请传 offset（起始行号，从 1 开始）和 limit（返回行数，单次最多 ${MAX_CHUNK_LINES} 行）。`;

/**
 * list_files 描述中关于文件大小的说明
 */
const FILE_SIZE_HINT =
  `文件名后会以括号标注文件大小（如 "需求文档.md (12.3 KB)"），可用于判断哪些文件需要用 read_file 读取。`;

/**
 * download_request 工具描述（单工作区版与全局版共用主体文案）
 */
const DOWNLOAD_TOOL_DESC =
  `把整个需求文件夹（含原型、图片等所有文件）打包成 zip，返回下载链接，由你下载到本地解压后用本地工具检索。\n` +
  `适用场景：需要同时看多个文件，或单个文件很大（几 MB 的原型资源、压缩后的 JS/CSS）—— 这时候逐个 read_file 既慢又会把上下文塞满，` +
  `下载到本地用 grep/ripgrep 检索更省 token。\n\n` +
  `更新判断：返回结果里带「内容指纹」。请把它记在本地（例如 <本地目录>/.prdcloud-sync.json），` +
  `下次调用时带上 knownFingerprint=<上次的指纹>：指纹一致会直接告诉你「无需重新下载」，不一致就重新下载解压覆盖。\n` +
  `下载链接本身也支持条件请求（ETag / Last-Modified），可用 curl -L -z "<本地已下载的 zip>" -o "<本地 zip>" "<链接>"，` +
  `内容没变时服务端返回 304，不会重复传输。`;

/**
 * 推导服务对外可访问的基地址，用于拼下载链接
 *
 * 优先取 PUBLIC_BASE_URL 环境变量；否则用当前请求的协议 + Host ——
 * MCP 客户端能访问到的地址就是它请求我们时用的地址，所以 Host 最可靠（局域网 IP、localhost 都自动正确）
 */
function resolveBaseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');

  const proto = String(req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http')).split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return `${proto}://${host}`;
}

function createMcpServer(workspace, ctx = { baseUrl: '' }) {
  const initials = getWorkspaceInitials(workspace);
  const server = new McpServer(
    { name: `prd-cloud-${initials}`, version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  server.tool(
    'list_files',
    `[${workspace}] 支持查询「${workspace}」工作空间的文档。返回与前端一致的逻辑文档树（P-项目 → S-需求 → 文档）。` +
    `默认仅列出 Markdown 文档；传 all=true 可列出需求下的所有文件（含「原型」目录下的 HTML 原型、图片、CSS/JS 资源等）。` +
    FILE_SIZE_HINT,
    {
      path: z.string().optional().describe('可选的过滤路径，如 "P-项目名" 或 "P-项目名/S-需求名"，默认为工作区根目录'),
      all: z.boolean().optional().describe('是否列出所有文件（含原型 HTML、图片、资源文件）。默认 false，仅列出 Markdown 文档')
    },
    async (args) => {
      await recordToolCall('list_files');
      return await listFiles(workspace, args);
    }
  );

  server.tool(
    'read_file',
    `[${workspace}] 支持查询「${workspace}」工作空间的文档。读取指定文件的内容，支持 Markdown、HTML（含原型）、CSS、JS 等文本文件；` +
    `图片（png/jpg/jpeg/gif/webp/bmp）会以图片形式返回，可直接查看。` +
    `\n\n文件路径格式：${workspace}/P-项目/S-需求/文件名，第一段「${workspace}」是工作空间名称。` +
    `\n示例：path = "${workspace}/P-安全体检/S-分析报告/分析报告需求文档.md"，path = "${workspace}/P-安全体检/S-分析报告/原型/index.html"` +
    LARGE_FILE_HINT,
    {
      path: z.string().describe(`文件路径，格式：${workspace}/P-项目/S-需求/文件名。第一段「${workspace}」为工作空间名。如 "${workspace}/P-安全体检/S-分析报告/分析报告需求文档.md"。原型文件为 "${workspace}/P-项目/S-需求/原型/文件名.html"。文档引用的图片与文档同目录，路径同理。系统会自动递归搜索实际文件位置。`),
      offset: z.number().int().positive().optional().describe(`起始行号（从 1 开始），用于分段读取大文件。不传则从第 1 行开始`),
      limit: z.number().int().positive().optional().describe(`返回的行数，单次最多 ${MAX_CHUNK_LINES} 行。不传时：文件不超过 1MB 返回全部内容，超过则返回开头 ${DEFAULT_HEAD_LINES} 行`)
    },
    async (args) => {
      await recordToolCall('read_file');
      return await readFile(workspace, args);
    }
  );

  server.tool(
    'download_request',
    `[${workspace}] ${DOWNLOAD_TOOL_DESC}\n\n` +
    `路径格式：P-项目/S-需求 或 S-需求（也可只给 P-项目，打包整个项目）。`,
    {
      path: z.string().describe(`需求路径，格式：${workspace}/P-项目/S-需求 或 ${workspace}/S-需求。如 "${workspace}/P-安全体检/S-分析报告-26-4-1"`),
      knownFingerprint: z.string().optional().describe('上次调用返回的内容指纹。若与当前一致，只提示「无需重新下载」，不会让你白下一遍')
    },
    async (args) => {
      await recordToolCall('download_request');
      return await downloadRequest(workspace, args, ctx.baseUrl);
    }
  );

  server.tool(
    'file_history',
    `[${workspace}] 查询「${workspace}」工作空间内某个文件的变更历史（类似 git log -p）。\n` +
    `返回每次变更的时间，以及当次改动涉及的具体行（服务端算好的行级 diff，不需要读取整个文件内容）。\n\n` +
    `数据来源：文件由产品经理通过 Syncthing 同步到服务器，文件夹启用了「简单文件版本控制」，` +
    `每次文件被同步覆盖或删除时，旧内容会完整归档。因此可以回答「这个文档什么时候被改过、改了哪几行」。\n\n` +
    `注意：版本控制只记录「从其他设备同步过来的变更」，且只覆盖启用版本控制之后的时间段；` +
    `如果返回「没有变更记录」，说明该工作区未启用版本控制，或该文件自启用以来没被覆盖过。`,
    {
      path: z.string().describe(`文件路径，格式：${workspace}/P-项目/S-需求/文件名。如 "${workspace}/P-教育培训/S-主观题+教育培训优化/会议管理需求文档.md"`),
      limit: z.number().int().positive().optional().describe('最多返回最近几次变更，默认 5'),
      context: z.number().int().min(0).optional().describe('每处改动上下各保留几行作为上下文，默认 2'),
      ignoreWhitespace: z.boolean().optional().describe('是否忽略纯空白差异，默认 true。Markdown 表格重新对齐会产生大量无意义的空白改动'),
      diff: z.boolean().optional().describe('是否返回行级差异，默认 true；传 false 只返回变更时间列表')
    },
    async (args) => {
      await recordToolCall('file_history');
      return await fileHistory(workspace, args);
    }
  );

  server.tool(
    'recent_changes',
    `[${workspace}] 列出「${workspace}」工作空间内最近有变更的文件（按时间倒序）。\n` +
    `用于回答「最近哪些文档被改过」这类问题，回答「某个文件具体改了哪几行」请用 file_history。\n` +
    `数据来源同 file_history（Syncthing 文件版本归档）。`,
    {
      days: z.number().positive().optional().describe('查询最近多少天内的变更，默认 7'),
      limit: z.number().int().positive().optional().describe('最多列出多少个文件，默认 50')
    },
    async (args) => {
      await recordToolCall('recent_changes');
      return await recentChanges(workspace, args);
    }
  );

  return server;
}

/**
 * 创建全局 MCP Server 实例（支持所有工作空间）
 */
async function createGlobalMcpServer(ctx = { baseUrl: '' }) {
  const workspaces = await scanWorkspaces();
  const wsList = workspaces.join('、');
  const firstWs = workspaces[0] || '工作空间';

  const server = new McpServer(
    { name: 'prd-cloud', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  server.tool(
    'list_files',
    `支持查询所有工作空间（${wsList}）的文档。返回与前端一致的逻辑文档树（P-项目 → S-需求 → 文档）。` +
    `默认仅列出 Markdown 文档；传 all=true 可列出需求下的所有文件（含「原型」目录下的 HTML 原型、图片、CSS/JS 资源等）。` +
    FILE_SIZE_HINT,
    {
      workspace: z.string().describe(`要查询的工作空间名称。可用工作空间：${wsList}`),
      path: z.string().optional().describe('可选的过滤路径，如 "P-项目名" 或 "P-项目名/S-需求名"'),
      all: z.boolean().optional().describe('是否列出所有文件（含原型 HTML、图片、资源文件）。默认 false，仅列出 Markdown 文档')
    },
    async (args) => {
      await recordToolCall('list_files');
      return await listFiles(args.workspace, { path: args.path, all: args.all });
    }
  );

  server.tool(
    'read_file',
    `支持查询所有工作空间（${wsList}）的文档。读取指定文件的内容，支持 Markdown、HTML（含原型）、CSS、JS 等文本文件；` +
    `图片（png/jpg/jpeg/gif/webp/bmp）会以图片形式返回，可直接查看。` +
    `\n\n文件路径格式：工作空间/P-项目/S-需求/文件名。其中第一段是工作空间名称。` +
    `\n示例：path = "${firstWs}/P-安全体检/S-分析报告/分析报告需求文档.md"，path = "${firstWs}/P-安全体检/S-分析报告/原型/index.html"` +
    `（第一段「${firstWs}」是工作空间名称）` +
    LARGE_FILE_HINT,
    {
      workspace: z.string().optional().describe(`工作空间名称（可选）。如果路径第一段已是工作空间名，可省略。可用工作空间：${wsList}`),
      path: z.string().describe(`文件路径。格式：工作空间/P-项目/S-需求/文件名。第一段为工作空间名，如 "${firstWs}/P-安全体检/S-分析报告/分析报告需求文档.md"。原型文件为 "${firstWs}/P-项目/S-需求/原型/文件名.html"，文档引用的图片与文档同目录。若省略 workspace 参数，系统从 path 第一段自动提取工作空间名。`),
      offset: z.number().int().positive().optional().describe(`起始行号（从 1 开始），用于分段读取大文件。不传则从第 1 行开始`),
      limit: z.number().int().positive().optional().describe(`返回的行数，单次最多 ${MAX_CHUNK_LINES} 行。不传时：文件不超过 1MB 返回全部内容，超过则返回开头 ${DEFAULT_HEAD_LINES} 行`)
    },
    async (args) => {
      await recordToolCall('read_file');
      // 如果 workspace 没传，从 path 第一段提取
      const ws = args.workspace || args.path?.split('/')[0] || '';
      return await readFile(ws, { path: args.path, offset: args.offset, limit: args.limit });
    }
  );

  server.tool(
    'download_request',
    `${DOWNLOAD_TOOL_DESC}\n\n` +
    `路径格式：工作空间/P-项目/S-需求 或 工作空间/S-需求（也可只给 P-项目，打包整个项目）。`,
    {
      workspace: z.string().describe(`工作空间名称。可用工作空间：${wsList}`),
      path: z.string().describe(`需求路径，格式：工作空间/P-项目/S-需求 或 工作空间/S-需求。如 "${firstWs}/P-安全体检/S-分析报告-26-4-1"`),
      knownFingerprint: z.string().optional().describe('上次调用返回的内容指纹。若与当前一致，只提示「无需重新下载」，不会让你白下一遍')
    },
    async (args) => {
      await recordToolCall('download_request');
      return await downloadRequest(args.workspace, args, ctx.baseUrl);
    }
  );

  server.tool(
    'file_history',
    `查询指定文件的变更历史（类似 git log -p），支持工作空间：${wsList}。\n` +
    `返回每次变更的时间，以及当次改动涉及的具体行（服务端算好的行级 diff，不需要读取整个文件内容）。\n\n` +
    `数据来源：文件由产品经理通过 Syncthing 同步到服务器，文件夹启用了「简单文件版本控制」，` +
    `每次文件被同步覆盖或删除时，旧内容会完整归档。因此可以回答「这个文档什么时候被改过、改了哪几行」。\n\n` +
    `注意：版本控制只记录「从其他设备同步过来的变更」，且只覆盖启用版本控制之后的时间段；` +
    `如果返回「没有变更记录」，说明该工作区未启用版本控制，或该文件自启用以来没被覆盖过。`,
    {
      workspace: z.string().optional().describe(`工作空间名称（可选）。如果路径第一段已是工作空间名，可省略。可用工作空间：${wsList}`),
      path: z.string().describe(`文件路径，格式：工作空间/P-项目/S-需求/文件名。第一段为工作空间名，如 "${firstWs}/P-教育培训/S-主观题+教育培训优化/会议管理需求文档.md"`),
      limit: z.number().int().positive().optional().describe('最多返回最近几次变更，默认 5'),
      context: z.number().int().min(0).optional().describe('每处改动上下各保留几行作为上下文，默认 2'),
      ignoreWhitespace: z.boolean().optional().describe('是否忽略纯空白差异，默认 true。Markdown 表格重新对齐会产生大量无意义的空白改动'),
      diff: z.boolean().optional().describe('是否返回行级差异，默认 true；传 false 只返回变更时间列表')
    },
    async (args) => {
      await recordToolCall('file_history');
      const ws = args.workspace || args.path?.split('/')[0] || '';
      return await fileHistory(ws, args);
    }
  );

  server.tool(
    'recent_changes',
    `列出最近有变更的文件（按时间倒序），支持工作空间：${wsList}。\n` +
    `用于回答「最近哪些文档被改过」这类问题，回答「某个文件具体改了哪几行」请用 file_history。\n` +
    `数据来源同 file_history（Syncthing 文件版本归档）。`,
    {
      workspace: z.string().describe(`要查询的工作空间名称。可用工作空间：${wsList}`),
      days: z.number().positive().optional().describe('查询最近多少天内的变更，默认 7'),
      limit: z.number().int().positive().optional().describe('最多列出多少个文件，默认 50')
    },
    async (args) => {
      await recordToolCall('recent_changes');
      return await recentChanges(args.workspace, args);
    }
  );

  return server;
}

/**
 * 会话管理：存储每个 session 的 transport 和 server
 * key: sessionId, value: { transport, server }
 */
const sessions = new Map();

/**
 * 调用量统计查询（供前端 MCP 弹窗展示）
 */
router.get('/usage-stats', async (req, res) => {
  try {
    res.json(await getUsageSummary());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Streamable HTTP 端点
 * 处理所有 MCP 请求（initialize、tools/list、tools/call 等）
 *
 * Streamable HTTP 协议：
 * - POST 请求发送 JSON-RPC 消息
 * - 响应可以是 JSON 或 SSE 流
 * - GET 请求用于服务端推送通知（可选）
 */
router.post('/', async (req, res) => {
  const workspace = req.workspace;   // 单工作区模式有这个值，全局模式没有
  const isGlobal = !workspace;       // 没有 workspace 则为全局模式
  const sessionId = req.headers['mcp-session-id'];

  let transport;
  let server;

  if (sessionId && sessions.has(sessionId)) {
    const session = sessions.get(sessionId);
    transport = session.transport;
    server = session.server;
    // 同一会话可能来自不同 Host（如局域网 IP / localhost），每次请求都刷新下载链接用的基地址
    if (session.ctx) session.ctx.baseUrl = resolveBaseUrl(req);
  } else {
    const ctx = { baseUrl: resolveBaseUrl(req) };

    if (isGlobal) {
      // 全局模式：不需要校验工作区，直接创建
      server = await createGlobalMcpServer(ctx);
    } else {
      // 单工作区模式：校验工作区是否存在
      const workspaces = await scanWorkspaces();
      if (!workspaces.includes(workspace)) {
        return res.status(404).json({
          jsonrpc: '2.0',
          error: { code: -32001, message: `工作区不存在：${workspace}` },
          id: null
        });
      }
      server = createMcpServer(workspace, ctx);
    }

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined
    });
    await server.connect(transport);

    const sid = transport.sessionId;
    if (sid) {
      sessions.set(sid, { transport, server, isGlobal, ctx });
      transport.onclose = () => {
        sessions.delete(sid);
      };
    }
  }

  try {
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('MCP 请求处理失败:', error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: '内部错误' },
        id: null
      });
    }
  }
});

/**
 * GET 端点：用于服务端推送通知（SSE 流）
 * Streamable HTTP 协议的可选部分
 */
router.get('/', async (req, res) => {
  const sessionId = req.headers['mcp-session-id'];
  if (!sessionId || !sessions.has(sessionId)) {
    return res.status(400).send('无效或缺失的 session ID');
  }

  const { transport } = sessions.get(sessionId);
  try {
    await transport.handleRequest(req, res);
  } catch (error) {
    console.error('MCP SSE 处理失败:', error);
    if (!res.headersSent) {
      res.status(500).send('内部错误');
    }
  }
});

/**
 * DELETE 端点：关闭会话
 */
router.delete('/', async (req, res) => {
  const sessionId = req.headers['mcp-session-id'];
  if (!sessionId || !sessions.has(sessionId)) {
    return res.status(400).send('无效或缺失的 session ID');
  }

  const { transport, server } = sessions.get(sessionId);
  try {
    await transport.close();
    await server.close();
    sessions.delete(sessionId);
    res.status(204).send();
  } catch (error) {
    console.error('MCP 会话关闭失败:', error);
    res.status(500).send('内部错误');
  }
});

export default router;
