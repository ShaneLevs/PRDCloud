<template>
  <div class="admin-page">
    <!-- 顶部栏 -->
    <header class="admin-header">
      <div class="header-left">
        <div
          class="brand"
          role="button"
          tabindex="0"
          title="返回第一个工作区"
          @click="goToFirstWorkspace"
          @keydown.enter="goToFirstWorkspace"
        >
          <img src="/logo.png" alt="Logo" class="logo" />
          <span>PRD Cloud</span>
        </div>
        <span class="page-title">文件管理</span>
      </div>
    </header>

    <!-- 主体 -->
    <div class="admin-body">
      <!-- 左侧文件树 -->
      <aside class="file-tree-panel">
        <div class="tree-header">
          <FolderIcon size="18px" />
          <span>工作区</span>
          <t-button variant="text" size="small" @click="showCreateWsDialog = true" class="tree-add-btn">
            <AddIcon size="16px" />
          </t-button>
        </div>
        <t-tree
          :data="treeData"
          :expand-on-click-node="false"
          hover
          transition
          @expand="handleTreeExpand"
          @click="handleTreeNodeClick"
        >
          <template #label="{ node }">
            <div class="tree-node-label">
              <span>{{ node.label }}</span>
              <t-button
                v-if="node.level === 1 && (!node.children || node.children.length === 0)"
                variant="text"
                size="small"
                theme="danger"
                class="tree-delete-btn"
                @click.stop="confirmDeleteWorkspace(node)"
              >
                <DeleteIcon size="14px" />
              </t-button>
            </div>
          </template>
        </t-tree>
      </aside>

      <!-- 右侧文件列表 -->
      <main class="file-list-panel">
        <!-- 面包屑 -->
        <div class="breadcrumb-bar">
          <t-breadcrumb :max-item-width="200">
            <t-breadcrumb-item @click="navigateTo('')">
              <HomeIcon size="16px" /> 根目录
            </t-breadcrumb-item>
            <t-breadcrumb-item
              v-for="(segment, index) in pathSegments"
              :key="index"
              @click="navigateTo(segment.path)"
            >
              {{ segment.name }}
            </t-breadcrumb-item>
          </t-breadcrumb>
        </div>

        <!-- 操作栏 -->
        <div class="action-bar">
          <t-button theme="primary" @click="showUploadDialog = true">
            <template #icon><UploadIcon size="16px" /></template>
            上传文件
          </t-button>
          <t-button theme="default" @click="showMkdirDialog = true">
            <template #icon><FolderAddIcon size="16px" /></template>
            新建文件夹
          </t-button>
        </div>

        <!-- 加载中 -->
        <div v-if="loading" class="loading-state">
          <t-loading size="large" text="加载中..." />
        </div>

        <!-- 空状态 -->
        <div v-else-if="fileList.length === 0" class="empty-state">
          <FolderOpenIcon size="48px" />
          <p>此目录为空</p>
        </div>

        <!-- 文件表格 -->
        <t-table
          v-else
          :data="fileList"
          :columns="columns"
          row-key="name"
          hover
          stripe
          class="file-table"
        />
      </main>
    </div>

    <!-- 上传对话框 -->
    <t-dialog v-model:visible="showUploadDialog" header="上传文件" :confirm-btn="null" :cancel-btn="null" :width="600">
      <div class="upload-content">
        <p class="upload-target">上传到：{{ currentPath || '根目录' }}</p>
        <t-upload
          v-model="uploadFileList"
          theme="file"
          multiple
          :auto-upload="false"
          :size-limit="{ size: 50, unit: 'MB' }"
          @change="handleUploadChange"
        />
        <t-button
          theme="primary"
          :disabled="uploadFileList.length === 0"
          :loading="uploading"
          @click="doUpload"
          class="upload-btn"
        >
          开始上传
        </t-button>
      </div>
    </t-dialog>

    <!-- 新建文件夹对话框 -->
    <t-dialog
      v-model:visible="showMkdirDialog"
      header="新建文件夹"
      :confirm-btn="{ content: '创建', theme: 'primary', loading: mkdirLoading }"
      @confirm="doMkdir"
    >
      <t-input v-model="newFolderName" placeholder="请输入文件夹名称" clearable />
    </t-dialog>

    <!-- 新建工作区对话框 -->
    <t-dialog
      v-model:visible="showCreateWsDialog"
      header="新建工作区"
      :confirm-btn="{ content: '创建', theme: 'primary', loading: createWsLoading }"
      @confirm="doCreateWorkspace"
    >
      <t-input v-model="newWsName" placeholder="请输入工作区名称" clearable />
    </t-dialog>

    <!-- 删除工作区确认对话框 -->
    <t-dialog
      v-model:visible="showDeleteWsDialog"
      header="删除工作区"
      :body="deleteWsTarget ? `确定要删除空工作区「${deleteWsTarget.label}」吗？此操作不可恢复。` : ''"
      :confirm-btn="{ content: '删除', theme: 'danger' }"
      @confirm="doDeleteWorkspace"
    />

    <!-- 重命名对话框 -->
    <t-dialog
      v-model:visible="showRenameDialog"
      header="重命名"
      :confirm-btn="{ content: '确定', theme: 'primary', loading: renameLoading }"
      @confirm="doRename"
    >
      <t-input v-model="renameNewName" placeholder="请输入新名称" clearable />
    </t-dialog>

    <!-- 删除文件夹对话框 -->
    <t-dialog
      v-model:visible="showDeleteDialog"
      header="删除文件夹"
      :confirm-btn="{ content: '确认删除', theme: 'danger', disabled: deleteConfirmName !== deleteTarget?.name, loading: deleteLoading }"
      @confirm="doDeleteFolder"
      @close="deleteConfirmName = ''"
    >
      <div class="delete-confirm-content">
        <p class="delete-warning">
          <t-icon name="error-circle" size="18px" style="color: var(--td-error-color); vertical-align: middle; margin-right: 4px;" />
          此文件夹包含 <strong>{{ deleteTarget?.children || 0 }}</strong> 个项目，删除后将<strong>无法恢复</strong>。
        </p>
        <p class="delete-hint">
          请输入文件夹名称 <strong>「{{ deleteTarget?.name }}」</strong> 以确认删除：
        </p>
        <t-input v-model="deleteConfirmName" placeholder="请输入文件夹名称" />
      </div>
    </t-dialog>

  </div>
</template>

<script setup>
import { ref, computed, onMounted, h } from 'vue';
import { useRouter } from 'vue-router';
import { MessagePlugin, Popconfirm } from 'tdesign-vue-next';
import {
  FolderIcon, FolderOpenIcon, HomeIcon,
  UploadIcon, FolderAddIcon, AddIcon,
  DeleteIcon, DownloadIcon, BrowseIcon, EditIcon
} from 'tdesign-icons-vue-next';
import { listFiles, getDownloadUrl, previewFile as previewFileApi, uploadFiles as uploadApi, deleteFile, createFolder, createWorkspace, deleteWorkspace, renameFile } from '../api/admin.js';
import { getWorkspaces } from '../api/workspaces.js';

const router = useRouter();

// 状态
const loading = ref(false);
const currentPath = ref('');
const fileList = ref([]);
const treeData = ref([]);
const activeWorkspace = ref('');

// 上传
const showUploadDialog = ref(false);
const uploadFileList = ref([]);
const uploading = ref(false);

// 新建文件夹
const showMkdirDialog = ref(false);
const newFolderName = ref('');
const mkdirLoading = ref(false);

// 新建工作区
const showCreateWsDialog = ref(false);
const newWsName = ref('');
const createWsLoading = ref(false);

// 删除工作区
const showDeleteWsDialog = ref(false);
const deleteWsTarget = ref(null);

// 重命名
const showRenameDialog = ref(false);
const renameTarget = ref(null);
const renameNewName = ref('');
const renameLoading = ref(false);

// 删除文件夹（非空目录）
const showDeleteDialog = ref(false);
const deleteTarget = ref(null);
const deleteConfirmName = ref('');
const deleteLoading = ref(false);

// 面包屑
const pathSegments = computed(() => {
  if (!currentPath.value) return [];
  const parts = currentPath.value.split('/');
  return parts.map((name, index) => ({
    name,
    path: parts.slice(0, index + 1).join('/')
  }));
});

// 表格列
const columns = [
  {
    colKey: 'name',
    title: '名称',
    width: '40%',
    cell: (hFunc, { row }) => {
      const icon = row.type === 'directory'
        ? hFunc(FolderIcon, { size: '18px', style: { marginRight: '8px', color: 'var(--td-warning-color)' } })
        : null;
      return hFunc('div', {
        style: { display: 'flex', alignItems: 'center', cursor: 'pointer' },
        onClick: () => {
          if (row.type === 'directory') {
            navigateTo(currentPath.value ? `${currentPath.value}/${row.name}` : row.name);
          }
        }
      }, [icon, hFunc('span', { style: row.type === 'directory' ? { color: 'var(--td-brand-color)', fontWeight: '500' } : {} }, row.name)]);
    }
  },
  { colKey: 'type', title: '类型', width: '10%', cell: (hFunc, { row }) => row.type === 'directory' ? '目录' : `.${row.ext || '文件'}` },
  { colKey: 'sizeFormatted', title: '大小', width: '12%' },
  {
    colKey: 'updateTime',
    title: '修改时间',
    width: '20%',
    cell: (hFunc, { row }) => new Date(row.updateTime).toLocaleString('zh-CN')
  },
  {
    colKey: 'actions',
    title: '操作',
    width: '18%',
    cell: (hFunc, { row }) => {
      const btns = [];
      if (row.previewable) {
        btns.push(hFunc(BrowseIcon, {
          size: '18px',
          style: { cursor: 'pointer', marginRight: '12px', color: 'var(--td-brand-color)' },
          onClick: () => openPreview(row)
        }));
      }
      if (row.type === 'file') {
        btns.push(hFunc('a', {
          href: getDownloadUrl(currentPath.value ? `${currentPath.value}/${row.name}` : row.name),
          style: { marginRight: '12px', color: 'var(--td-success-color)' },
          title: '下载'
        }, [hFunc(DownloadIcon, { size: '18px' })]));
      }
      btns.push(hFunc(EditIcon, {
        size: '18px',
        style: { cursor: 'pointer', marginRight: '12px', color: 'var(--td-brand-color)' },
        title: '重命名',
        onClick: () => openRename(row)
      }));
      if (row.type === 'directory' && row.children > 0) {
        // 非空目录：打开确认弹窗，需输入文件夹名称
        btns.push(hFunc(DeleteIcon, {
          size: '18px',
          style: { cursor: 'pointer', color: 'var(--td-error-color)' },
          onClick: () => openDeleteDialog(row)
        }));
      } else {
        // 文件或空目录：Popconfirm 直接确认
        btns.push(hFunc(Popconfirm, {
          content: row.type === 'directory' ? '确定要删除此空文件夹吗？' : '确定要删除此文件吗？',
          confirmBtn: { content: '删除', theme: 'danger' },
          onConfirm: () => doDelete(row)
        }, {
          default: () => hFunc(DeleteIcon, {
            size: '18px',
            style: { cursor: 'pointer', color: 'var(--td-error-color)' }
          })
        }));
      }
      return hFunc('div', { style: { display: 'flex', alignItems: 'center' } }, btns);
    }
  }
];

// 加载文件列表
async function loadFileList(relativePath = '') {
  loading.value = true;
  try {
    const result = await listFiles(relativePath);
    fileList.value = result.items;
    currentPath.value = relativePath;
  } catch (error) {
    MessagePlugin.error(error.message);
  } finally {
    loading.value = false;
  }
}

// 导航到路径
function navigateTo(relativePath) {
  loadFileList(relativePath);
}

// 点击左上角 Logo / PRD Cloud，回到第一个工作区
async function goToFirstWorkspace() {
  let firstWs = treeData.value[0] && treeData.value[0].value;
  if (!firstWs) {
    // 左侧工作区树尚未加载完成时，兜底重新获取
    try {
      const workspaces = await getWorkspaces();
      firstWs = workspaces[0] && workspaces[0].name;
    } catch (error) {
      MessagePlugin.error('获取工作区列表失败');
      return;
    }
  }
  if (!firstWs) {
    MessagePlugin.warning('暂无工作区');
    return;
  }
  router.push('/ws/' + encodeURIComponent(firstWs));
}

// 初始化工作区树
async function initTree() {
  try {
    const workspaces = await getWorkspaces();
    treeData.value = workspaces.map(ws => ({
      value: ws.name,
      label: ws.name
    }));
  } catch (error) {
    MessagePlugin.error('获取工作区列表失败');
  }
}

// 树节点展开（懒加载子节点）
async function handleTreeExpand({ node }) {
  const dirs = await listFiles(node.value);
  const dirItems = dirs.items.filter(i => i.type === 'directory');
  if (dirItems.length > 0) {
    node.data.children = dirItems.map(item => ({
      value: `${node.value}/${item.name}`,
      label: item.name
    }));
  } else {
    node.data.children = [];
  }
}

// 树节点点击
function handleTreeNodeClick({ node }) {
  activeWorkspace.value = node.value.split('/')[0] || node.value;
  loadFileList(node.value);
}

// 删除文件
async function doDelete(row) {
  const fullPath = currentPath.value ? `${currentPath.value}/${row.name}` : row.name;
  try {
    await deleteFile(fullPath);
    MessagePlugin.success('删除成功');
    loadFileList(currentPath.value);
  } catch (error) {
    MessagePlugin.error(error.message);
  }
}

// 重命名
function openRename(row) {
  renameTarget.value = row;
  renameNewName.value = row.name;
  showRenameDialog.value = true;
}

async function doRename() {
  const newName = renameNewName.value.trim();
  if (!newName) {
    MessagePlugin.warning('请输入新名称');
    return;
  }
  if (newName === renameTarget.value.name) {
    showRenameDialog.value = false;
    return;
  }
  renameLoading.value = true;
  try {
    const fullPath = currentPath.value ? `${currentPath.value}/${renameTarget.value.name}` : renameTarget.value.name;
    await renameFile(fullPath, newName);
    MessagePlugin.success('重命名成功');
    showRenameDialog.value = false;
    loadFileList(currentPath.value);
  } catch (error) {
    MessagePlugin.error(error.message);
  } finally {
    renameLoading.value = false;
  }
}

// 删除文件夹（非空目录）
function openDeleteDialog(row) {
  deleteTarget.value = row;
  deleteConfirmName.value = '';
  showDeleteDialog.value = true;
}

async function doDeleteFolder() {
  if (deleteConfirmName.value !== deleteTarget.value?.name) {
    MessagePlugin.warning('请输入正确的文件夹名称');
    return;
  }
  deleteLoading.value = true;
  try {
    const fullPath = currentPath.value ? `${currentPath.value}/${deleteTarget.value.name}` : deleteTarget.value.name;
    await deleteFile(fullPath);
    MessagePlugin.success('删除成功');
    showDeleteDialog.value = false;
    deleteConfirmName.value = '';
    loadFileList(currentPath.value);
  } catch (error) {
    MessagePlugin.error(error.message);
  } finally {
    deleteLoading.value = false;
  }
}

// 上传
function handleUploadChange(files) {
  uploadFileList.value = files;
}

async function doUpload() {
  if (uploadFileList.value.length === 0) return;
  uploading.value = true;
  try {
    const rawFiles = uploadFileList.value.map(f => f.raw).filter(Boolean);
    if (rawFiles.length === 0) {
      MessagePlugin.warning('没有选择文件');
      return;
    }
    await uploadApi(currentPath.value, rawFiles);
    MessagePlugin.success('上传成功');
    showUploadDialog.value = false;
    uploadFileList.value = [];
    loadFileList(currentPath.value);
  } catch (error) {
    MessagePlugin.error(error.message);
  } finally {
    uploading.value = false;
  }
}

// 新建文件夹
async function doMkdir() {
  if (!newFolderName.value.trim()) {
    MessagePlugin.warning('请输入文件夹名称');
    return;
  }
  mkdirLoading.value = true;
  try {
    await createFolder(currentPath.value, newFolderName.value.trim());
    MessagePlugin.success('创建成功');
    showMkdirDialog.value = false;
    newFolderName.value = '';
    loadFileList(currentPath.value);
  } catch (error) {
    MessagePlugin.error(error.message);
  } finally {
    mkdirLoading.value = false;
  }
}

// 新建工作区
async function doCreateWorkspace() {
  if (!newWsName.value.trim()) {
    MessagePlugin.warning('请输入工作区名称');
    return;
  }
  createWsLoading.value = true;
  try {
    await createWorkspace(newWsName.value.trim());
    MessagePlugin.success('工作区创建成功');
    showCreateWsDialog.value = false;
    newWsName.value = '';
    initTree();
  } catch (error) {
    MessagePlugin.error(error.message);
  } finally {
    createWsLoading.value = false;
  }
}

// 确认删除工作区
function confirmDeleteWorkspace(node) {
  deleteWsTarget.value = node;
  showDeleteWsDialog.value = true;
}

// 删除工作区
async function doDeleteWorkspace() {
  if (!deleteWsTarget.value) return;
  try {
    await deleteWorkspace(deleteWsTarget.value.value);
    MessagePlugin.success('工作区已删除');
    // 如果当前浏览的是被删除的工作区，回到根目录
    if (currentPath.value && currentPath.value.startsWith(deleteWsTarget.value.value)) {
      currentPath.value = '';
      fileList.value = [];
    }
    initTree();
  } catch (error) {
    MessagePlugin.error(error.message);
  }
  deleteWsTarget.value = null;
}

// 预览
function openPreview(row) {
  const fullPath = currentPath.value ? `${currentPath.value}/${row.name}` : row.name;
  const url = `/admin/preview?path=${encodeURIComponent(fullPath)}`;
  window.open(url, '_blank');
}

onMounted(async () => {
  await initTree();
  // 自动选中第一个工作区
  if (treeData.value.length > 0) {
    const firstWs = treeData.value[0];
    activeWorkspace.value = firstWs.value;
    loadFileList(firstWs.value);
  }
});
</script>

<style scoped>
.admin-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--td-bg-color-container);
}

.admin-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  background: var(--td-bg-color-container-hover);
  border-bottom: 1px solid var(--td-border-level-1-color);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-weight: 600;
  font-size: 16px;
  color: var(--td-text-color-primary);
  transition: opacity 0.2s;
}

.brand:hover {
  opacity: 0.75;
}

.brand:focus-visible {
  outline: 2px solid var(--td-brand-color);
  outline-offset: 2px;
  border-radius: 4px;
}

.logo {
  width: 28px;
  height: 28px;
}

.page-title {
  font-size: 15px;
  font-weight: 500;
  color: var(--td-brand-color);
  padding-left: 16px;
  border-left: 2px solid var(--td-brand-color);
}

.admin-body {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.file-tree-panel {
  width: 240px;
  min-width: 180px;
  border-right: 1px solid var(--td-border-level-1-color);
  background: var(--td-bg-color-container-hover);
  overflow-y: auto;
}

.tree-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  font-weight: 500;
  color: var(--td-text-color-secondary);
  border-bottom: 1px solid var(--td-border-level-1-color);
}

.tree-add-btn {
  margin-left: auto;
}

.tree-node-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}

.tree-delete-btn {
  opacity: 0;
  transition: opacity 0.2s;
}

.tree-node-label:hover .tree-delete-btn {
  opacity: 1;
}

.file-list-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.breadcrumb-bar {
  padding: 12px 20px;
  border-bottom: 1px solid var(--td-border-level-1-color);
}

.action-bar {
  display: flex;
  gap: 8px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--td-border-level-1-color);
}

.loading-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  color: var(--td-text-color-disabled);
  gap: 12px;
}

.file-table {
  flex: 1;
  overflow: auto;
}

.upload-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.upload-target {
  color: var(--td-text-color-secondary);
  font-size: 13px;
}

.upload-btn {
  align-self: flex-end;
  margin-top: 8px;
}

.delete-confirm-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.delete-warning {
  color: var(--td-text-color-primary);
  font-size: 14px;
  line-height: 1.6;
}

.delete-hint {
  color: var(--td-text-color-secondary);
  font-size: 13px;
}
</style>
