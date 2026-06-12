const API_BASE = '/api/admin';

/**
 * 列出目录内容
 * @param {string} relativePath - 相对于 data/ 的路径
 */
export async function listFiles(relativePath = '') {
  const res = await fetch(`${API_BASE}/files?path=${encodeURIComponent(relativePath)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '获取文件列表失败');
  }
  return res.json();
}

/**
 * 下载文件
 * @param {string} relativePath - 文件相对路径
 */
export function getDownloadUrl(relativePath) {
  return `${API_BASE}/files/download?path=${encodeURIComponent(relativePath)}`;
}

/**
 * 预览文本文件
 * @param {string} relativePath - 文件相对路径
 */
export async function previewFile(relativePath) {
  const res = await fetch(`${API_BASE}/files/preview?path=${encodeURIComponent(relativePath)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '预览文件失败');
  }
  return res.json();
}

/**
 * 上传文件
 * @param {string} relativePath - 目标目录相对路径
 * @param {File[]} files - 要上传的文件列表
 */
export async function uploadFiles(relativePath, files) {
  const formData = new FormData();
  formData.append('path', relativePath);
  for (const file of files) {
    formData.append('files', file);
  }
  const res = await fetch(`${API_BASE}/files/upload`, {
    method: 'POST',
    body: formData
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '上传失败' }));
    throw new Error(err.error || '上传文件失败');
  }
  return res.json();
}

/**
 * 删除文件或目录
 * @param {string} relativePath - 要删除的路径
 */
export async function deleteFile(relativePath) {
  const res = await fetch(`${API_BASE}/files?path=${encodeURIComponent(relativePath)}`, {
    method: 'DELETE'
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '删除失败');
  }
  return res.json();
}

/**
 * 创建文件夹
 * @param {string} relativePath - 父目录相对路径
 * @param {string} name - 新文件夹名称
 */
export async function createFolder(relativePath, name) {
  const res = await fetch(`${API_BASE}/files/mkdir`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: relativePath, name })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '创建文件夹失败');
  }
  return res.json();
}

/**
 * 新建工作区
 * @param {string} name - 工作区名称
 */
export async function createWorkspace(name) {
  const res = await fetch(`${API_BASE}/workspaces`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '创建工作区失败');
  }
  return res.json();
}

/**
 * 重命名文件或文件夹
 * @param {string} relativePath - 相对于 data/ 的路径
 * @param {string} newName - 新名称
 */
export async function renameFile(relativePath, newName) {
  const res = await fetch(`${API_BASE}/files/rename`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: relativePath, newName })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '重命名失败');
  }
  return res.json();
}

/**
 * 删除工作区（仅限空工作区）
 * @param {string} name - 工作区名称
 */
export async function deleteWorkspace(name) {
  const res = await fetch(`${API_BASE}/workspaces/${encodeURIComponent(name)}`, {
    method: 'DELETE'
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '删除工作区失败');
  }
  return res.json();
}
