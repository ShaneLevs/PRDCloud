import express from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { scanWorkspaces } from '../services/fileScanner.js';
import { listFiles, readFile, getWorkspaceInitials } from '../services/mcpTools.js';
import { recordToolCall, getUsageSummary } from '../services/mcpUsage.js';

const router = express.Router();

function createMcpServer(workspace) {
  const initials = getWorkspaceInitials(workspace);
  const server = new McpServer(
    { name: `prd-cloud-${initials}`, version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  server.tool(
    'list_files',
    `[${workspace}] 支持查询「${workspace}」工作空间的文档。返回与前端一致的逻辑文档树（P-项目 → S-需求 → 文档）。` +
    `默认仅列出 Markdown 文档；传 all=true 可列出需求下的所有文件（含「原型」目录下的 HTML 原型、图片、CSS/JS 资源等）。`,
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
    `图片（png/jpg/jpeg/gif/webp/bmp）会以图片形式返回，可直接查看。\n\n` +
    `文件路径格式：工作空间/${workspace}/P-项目/S-需求/文件名。` +
    `其中第一段「${workspace}」是工作空间名称。\n` +
    `示例：path = "${workspace}/P-安全体检/S-分析报告/分析报告需求文档.md"，path = "${workspace}/P-安全体检/S-分析报告/原型/index.html"`,
    { path: z.string().describe(`文件路径，格式：${workspace}/P-项目/S-需求/文件名。第一段「${workspace}」为工作空间名。如 "${workspace}/P-安全体检/S-分析报告/分析报告需求文档.md"。原型文件为 "${workspace}/P-项目/S-需求/原型/文件名.html"。文档引用的图片与文档同目录，路径同理。系统会自动递归搜索实际文件位置。`) },
    async (args) => {
      await recordToolCall('read_file');
      return await readFile(workspace, args);
    }
  );

  return server;
}

/**
 * 创建全局 MCP Server 实例（支持所有工作空间）
 */
async function createGlobalMcpServer() {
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
    `默认仅列出 Markdown 文档；传 all=true 可列出需求下的所有文件（含「原型」目录下的 HTML 原型、图片、CSS/JS 资源等）。`,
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
    `图片（png/jpg/jpeg/gif/webp/bmp）会以图片形式返回，可直接查看。\n\n` +
    `文件路径格式：工作空间/P-项目/S-需求/文件名。其中第一段是工作空间名称。\n` +
    `示例：path = "${firstWs}/P-安全体检/S-分析报告/分析报告需求文档.md"，path = "${firstWs}/P-安全体检/S-分析报告/原型/index.html"\n` +
    `（第一段「${firstWs}」是工作空间名称）`,
    {
      workspace: z.string().optional().describe(`工作空间名称（可选）。如果路径第一段已是工作空间名，可省略。可用工作空间：${wsList}`),
      path: z.string().describe(`文件路径。格式：工作空间/P-项目/S-需求/文件名。第一段为工作空间名，如 "${firstWs}/P-安全体检/S-分析报告/分析报告需求文档.md"。原型文件为 "${firstWs}/P-项目/S-需求/原型/文件名.html"，文档引用的图片与文档同目录。若省略 workspace 参数，系统从 path 第一段自动提取工作空间名。`)
    },
    async (args) => {
      await recordToolCall('read_file');
      // 如果 workspace 没传，从 path 第一段提取
      const ws = args.workspace || args.path?.split('/')[0] || '';
      return await readFile(ws, { path: args.path });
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
  } else {
    if (isGlobal) {
      // 全局模式：不需要校验工作区，直接创建
      server = await createGlobalMcpServer();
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
      server = createMcpServer(workspace);
    }

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined
    });
    await server.connect(transport);

    const sid = transport.sessionId;
    if (sid) {
      sessions.set(sid, { transport, server, isGlobal });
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
