export async function getMcpUsageStats() {
  const res = await fetch('/mcp/usage-stats');
  if (!res.ok) throw new Error('获取 MCP 调用统计失败');
  return res.json();
}
