const API_BASE = '/api';

export async function getRequests() {
  const res = await fetch(`${API_BASE}/requests`);
  if (!res.ok) throw new Error('获取需求列表失败');
  return res.json();
}

export async function getRequestDetail(id) {
  const res = await fetch(`${API_BASE}/requests/${id}`);
  if (!res.ok) throw new Error('获取需求详情失败');
  return res.json();
}
