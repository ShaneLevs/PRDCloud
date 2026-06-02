export async function getWorkspaces() {
  const res = await fetch('/api/workspaces');
  if (!res.ok) throw new Error('获取工作区列表失败');
  return res.json();
}
