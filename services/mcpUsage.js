import fs from 'fs/promises';
import path from 'path';

// 统计文件路径：data/.mcp-usage.json
// 调用量按工具名合计所有工作空间，不区分来源
function getUsageFile() {
  return path.resolve(process.cwd(), 'data', '.mcp-usage.json');
}

let writeQueue = Promise.resolve();

async function readUsage() {
  try {
    const content = await fs.readFile(getUsageFile(), 'utf-8');
    return JSON.parse(content);
  } catch {
    return {};
  }
}

async function writeUsage(usage) {
  await fs.writeFile(getUsageFile(), JSON.stringify(usage, null, 2), 'utf-8');
}

/**
 * 累计一次工具调用
 * MCP 工具可能被并发调用，写操作串行化避免互相覆盖
 * @param {string} toolName - 工具名，如 list_files / read_file
 */
export function recordToolCall(toolName) {
  if (!toolName) return;
  writeQueue = writeQueue.then(async () => {
    const usage = await readUsage();
    usage[toolName] = (usage[toolName] || 0) + 1;
    usage._total = (usage._total || 0) + 1;
    usage._lastCallAt = new Date().toISOString();
    try {
      await writeUsage(usage);
    } catch (error) {
      console.error('写入 MCP 调用统计失败:', error.message);
    }
  }).catch(() => {});
  return writeQueue;
}

/**
 * 读取调用量统计
 * @returns {Promise<{total: number, tools: Object<string, number>, lastCallAt: string|null}>}
 */
export async function getUsageSummary() {
  const usage = await readUsage();
  const tools = {};
  let total = 0;
  let lastCallAt = null;
  for (const [key, value] of Object.entries(usage)) {
    if (key === '_total') { total = value; continue; }
    if (key === '_lastCallAt') { lastCallAt = value; continue; }
    if (typeof value === 'number') tools[key] = value;
  }
  return { total, tools, lastCallAt };
}
