const API_BASE = '/api';

export async function getStars() {
  const res = await fetch(`${API_BASE}/stars`);
  if (!res.ok) throw new Error('获取标星列表失败');
  return res.json();
}

export async function toggleStar(name) {
  const res = await fetch(`${API_BASE}/stars/toggle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
  });
  if (!res.ok) throw new Error('切换标星失败');
  return res.json();
}