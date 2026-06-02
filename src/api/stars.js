const API_BASE = '/api';

export async function getStars(workspace) {
  const ws = encodeURIComponent(workspace);
  const res = await fetch(`${API_BASE}/${ws}/stars`);
  if (!res.ok) throw new Error('获取标星列表失败');
  return res.json();
}

export async function toggleStar(workspace, name) {
  const ws = encodeURIComponent(workspace);
  const res = await fetch(`${API_BASE}/${ws}/stars/toggle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
  });
  if (!res.ok) throw new Error('切换标星失败');
  return res.json();
}
