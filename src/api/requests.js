const API_BASE = '/api';

export async function getRequests(workspace) {
  const ws = encodeURIComponent(workspace);
  const res = await fetch(`${API_BASE}/${ws}/requests`);
  if (!res.ok) throw new Error('获取需求列表失败');
  return res.json();
}

export async function getRequestDetail(workspace, id) {
  const ws = encodeURIComponent(workspace);
  const encodedId = id.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`${API_BASE}/${ws}/requests/${encodedId}`);
  if (!res.ok) throw new Error('获取需求详情失败');
  return res.json();
}
