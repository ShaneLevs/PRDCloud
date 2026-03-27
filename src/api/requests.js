const API_BASE = '/api';

export async function getRequests() {
  const res = await fetch(`${API_BASE}/requests`);
  if (!res.ok) throw new Error('获取需求列表失败');
  return res.json();
}

export async function getRequestDetail(id) {
  // 编码路径中的斜杠
  const encodedId = id.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`${API_BASE}/requests/${encodedId}`);
  if (!res.ok) throw new Error('获取需求详情失败');
  return res.json();
}