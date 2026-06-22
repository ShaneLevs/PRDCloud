const API_BASE = '/api';

export async function getGroups(workspace) {
  const ws = encodeURIComponent(workspace);
  const res = await fetch(`${API_BASE}/${ws}/groups`);
  if (!res.ok) throw new Error('获取分组列表失败');
  return res.json();
}

export async function createGroup(workspace, name) {
  const ws = encodeURIComponent(workspace);
  const res = await fetch(`${API_BASE}/${ws}/groups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || '创建分组失败');
  }
  return res.json();
}

export async function updateGroup(workspace, name, data) {
  const ws = encodeURIComponent(workspace);
  const groupName = encodeURIComponent(name);
  const res = await fetch(`${API_BASE}/${ws}/groups/${groupName}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || '更新分组失败');
  }
  return res.json();
}

export async function deleteGroup(workspace, name) {
  const ws = encodeURIComponent(workspace);
  const groupName = encodeURIComponent(name);
  const res = await fetch(`${API_BASE}/${ws}/groups/${groupName}`, {
    method: 'DELETE'
  });
  if (!res.ok) throw new Error('删除分组失败');
  return res.json();
}

export async function reorderGroups(workspace, orderedNames) {
  const ws = encodeURIComponent(workspace);
  const res = await fetch(`${API_BASE}/${ws}/groups/reorder`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderedNames })
  });
  if (!res.ok) throw new Error('排序失败');
  return res.json();
}
