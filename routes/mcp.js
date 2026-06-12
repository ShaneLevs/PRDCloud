import express from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { scanWorkspaces } from '../services/fileScanner.js';
import { listFiles, readFile } from '../services/mcpTools.js';

const router = express.Router();

/**
 * 创建绑定到指定工作区的 MCP Server 实例
 * @param {string} workspace - 工作区名称
 * @returns {McpServer}
 */
function createMcpServer(workspace) {
  const server = new McpServer(
    { name: 'prd-cloud', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  // 注册 list_files 工具
  server.tool(
    'list_files',
    '列出工作区中的文件和目录。返回目录树结构，包含文件名、类型和大小。可指定子路径查看特定目录。',
    { path: z.string().optional().describe('可选的子路径，用于查看特定目录下的文件，默认为工作区根目录') },
    async (args) => {
      return await listFiles(workspace, args);
    }
  );

  // 注册 read_file 工具
  server.tool(
    'read_file',
    '读取工作区中指定文件的内容。支持 Markdown、HTML、CSS、JS 等文本文件，不支持二进制文件（图片、PDF、Office 等）。\n\n示例：path = "P-安全体检/S-分析报告-26-4-1/分析报告需求文档.md"',
    { path: z.string().describe('文件在工作区中的相对路径。格式：项目/需求/文件名，如 "P-安全体检/S-分析报告-26-4-1/分析报告需求文档.md"') },
    async (args) => {
      return await readFile(workspace, args);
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
 * Streamable HTTP 端点
 * 处理所有 MCP 请求（initialize、tools/list、tools/call 等）
 *
 * Streamable HTTP 协议：
 * - POST 请求发送 JSON-RPC 消息
 * - 响应可以是 JSON 或 SSE 流
 * - GET 请求用于服务端推送通知（可选）
 */
router.post('/', async (req, res) => {
  const workspace = req.workspace;
  const sessionId = req.headers['mcp-session-id'];

  let transport;
  let server;

  if (sessionId && sessions.has(sessionId)) {
    // 已有会话：复用 transport
    const session = sessions.get(sessionId);
    transport = session.transport;
    server = session.server;
  } else {
    // 新会话：校验工作区，创建 transport 和 server
    const workspaces = await scanWorkspaces();
    if (!workspaces.includes(workspace)) {
      return res.status(404).json({
        jsonrpc: '2.0',
        error: { code: -32001, message: `工作区不存在：${workspace}` },
        id: null
      });
    }

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined  // 无状态模式，简化实现
    });
    server = createMcpServer(workspace);

    // 连接 server 和 transport
    await server.connect(transport);

    // 存储会话
    const sid = transport.sessionId;
    if (sid) {
      sessions.set(sid, { transport, server });
      transport.onclose = () => {
        sessions.delete(sid);
      };
    }
  }

  // 将请求交给 transport 处理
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
