<template>
  <div class="detail">
    <!-- 顶部导航 -->
    <header class="header" :class="{ 'fullscreen-hidden': isFullscreen }">
      <div class="header-left">
        <el-button
          :icon="ArrowLeft"
          text
          @click="goBack"
          class="back-btn"
        >
          返回
        </el-button>
        <!-- 面包屑导航 -->
        <div class="breadcrumb">
          <span v-if="request?.projectName" class="breadcrumb-item project">{{ stripPrefix(request.projectName) }}</span>
          <span v-if="request?.projectName" class="breadcrumb-separator">/</span>
          <span class="breadcrumb-item">{{ stripPrefix(request?.name) }}</span>
        </div>
      </div>

      <!-- Tab 切换 -->
      <div class="header-center">
        <div class="tab-bar">
          <button
            class="tab-btn"
            :class="{ active: viewMode === 'doc' }"
            @click="viewMode = 'doc'"
          >
            <el-icon><Document /></el-icon>
            <span>需求文档</span>
          </button>

          <button
            class="tab-btn"
            :class="{ active: viewMode === 'split' }"
            @click="viewMode = 'split'"
          >
            <el-icon><Grid /></el-icon>
            <span>并排查看</span>
          </button>

          <button
            class="tab-btn"
            :class="{ active: viewMode === 'prototype' }"
            @click="viewMode = 'prototype'"
          >
            <el-icon><Monitor /></el-icon>
            <span>原型</span>
          </button>
        </div>
      </div>

      <!-- 右侧占位，保持布局平衡 -->
      <div class="header-right">
        <el-button
          :icon="Download"
          text
          @click="handleDownload"
          class="download-btn"
        >
          下载
        </el-button>
        <el-button
          :icon="Share"
          text
          @click="handleShare"
          class="share-btn"
        >
          分享
        </el-button>
      </div>
    </header>

    <!-- 内容区域 -->
    <main class="content" :class="{ 'split-mode': viewMode === 'split' }" ref="contentRef">
      <!-- 文档区域 -->
      <div
        class="doc-panel"
        :class="{ 'hidden': viewMode === 'prototype' }"
        :style="{ width: viewMode === 'split' ? leftPanelWidth + '%' : '100%' }"
      >
        <div class="panel-content">
          <MarkdownViewer
            v-if="currentDoc"
            :content="currentDoc.content"
            :doc-list="request?.docList || []"
            v-model="currentDocIndex"
            :view-mode="viewMode"
          />
          <el-empty v-else description="暂无文档" />
        </div>
      </div>

      <!-- 原型区域 -->
      <div
        class="prototype-panel"
        :class="{ 'hidden': viewMode === 'doc', 'fullscreen': isFullscreen }"
        :style="{ width: viewMode === 'split' ? (100 - leftPanelWidth) + '%' : '100%' }"
      >
        <div v-if="request?.prototypeFiles?.length && viewMode !== 'doc'" class="prototype-wrapper">
          <!-- 原型文件选择器 -->
          <div class="prototype-selector" :class="{ 'fullscreen-hidden': isFullscreen }">
            <div class="proto-tabs">
              <button
                v-for="file in request.prototypeFiles"
                :key="file.path"
                class="proto-tab"
                :class="{ active: currentPrototypePath === file.path }"
                @click="handlePrototypeChange(file.path)"
                :title="file.name"
              >
                {{ file.name }}
              </button>
            </div>
          </div>
          <!-- 原型查看器 -->
          <div class="prototype-content" :class="{ 'fullscreen': isFullscreen }">
            <PrototypeViewer :src="prototypeUrl" />

            <!-- ESC 提示（全屏时短暂显示） -->
            <div v-if="showEscTip" class="esc-tip">
              ESC 退出全屏
            </div>

            <!-- 浮动工具栏 -->
            <div v-if="request?.prototypeFiles?.length" class="floating-toolbar">
              <!-- 全屏按钮 -->
              <button class="toolbar-btn fullscreen-btn" @click="toggleFullscreen">
                <span v-if="!isFullscreen">⛶ 全屏</span>
                <span v-else>✕ 退出全屏</span>
              </button>

              <!-- 原型文件切换标签（全屏时显示，因为顶栏已隐藏） -->
              <div v-if="isFullscreen && request.prototypeFiles.length > 1" class="file-tabs">
                <button
                  v-for="file in request.prototypeFiles"
                  :key="file.path"
                  class="file-tab"
                  :class="{ active: currentPrototypePath === file.path }"
                  @click="handlePrototypeChange(file.path)"
                  :title="file.name"
                >
                  {{ file.name }}
                </button>
              </div>
            </div>
          </div>
        </div>
        <el-empty v-else-if="viewMode !== 'doc'" description="暂无原型" />
      </div>

      <!-- 分割线（并排模式） -->
      <div
        v-if="viewMode === 'split'"
        class="splitter"
        @mousedown="startResize"
        :class="{ 'resizing': isResizing }"
      >
        <div class="splitter-handle"></div>
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, ArrowDown, Document, Monitor, Grid, Share, Download } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { getRequestDetail } from '../api/requests.js';
import MarkdownViewer from '../components/MarkdownViewer.vue';
import PrototypeViewer from '../components/PrototypeViewer.vue';

// 去掉 P- 和 S- 前缀
function stripPrefix(name) {
  if (!name) return name;
  if (name.startsWith('P-') || name.startsWith('S-')) {
    return name.substring(2);
  }
  return name;
}

const route = useRoute();
const router = useRouter();

const request = ref(null);
const loading = ref(true);
const viewMode = ref('split'); // 'doc' | 'prototype' | 'split'
const isFullscreen = ref(false); // 全屏沉浸模式状态
const showEscTip = ref(false);   // ESC 提示显示状态
const currentDocIndex = ref(0);
const currentPrototypePath = ref('');

const isAdmin = computed(() => {
  return new URLSearchParams(window.location.search).get('admin') === '1';
});

// 拖动调整宽度相关
const contentRef = ref(null);
const leftPanelWidth = ref(50); // 默认左侧占 50%
const isResizing = ref(false);

const currentDoc = computed(() => {
  if (!request.value?.docList?.length) return null;
  return request.value.docList[currentDocIndex.value];
});

const currentPrototypeName = computed(() => {
  if (!request.value?.prototypeFiles?.length) return '';
  const current = request.value.prototypeFiles.find(
    f => f.path === currentPrototypePath.value
  );
  return current ? current.name : '';
});

const prototypeUrl = computed(() => {
  if (!currentPrototypePath.value) return '';
  // 路径格式: /api/requests/prototype/P-项目/S-需求/原型/文件.html
  return `/api/requests/prototype/${route.params.path}${currentPrototypePath.value}`;
});

function handlePrototypeChange(path) {
  currentPrototypePath.value = path;
}

// 全屏模式 ESC 提示定时器
let escTipTimeout = null;

// 全屏模式切换
function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value;
  if (isFullscreen.value) {
    // 进入全屏时显示 ESC 提示
    showEscTip.value = true;
    // 清除已存在的定时器，防止快速切换导致的竞态条件
    if (escTipTimeout) clearTimeout(escTipTimeout);
    escTipTimeout = setTimeout(() => {
      showEscTip.value = false;
      escTipTimeout = null;
    }, 2000);
  }
}

// 退出全屏
function exitFullscreen() {
  isFullscreen.value = false;
  showEscTip.value = false;
  if (escTipTimeout) {
    clearTimeout(escTipTimeout);
    escTipTimeout = null;
  }
}

// 键盘事件处理
function handleKeydown(e) {
  if (e.key === 'Escape' && viewMode.value === 'prototype' && isFullscreen.value) {
    exitFullscreen();
  }
}

// 开始拖动调整宽度
function startResize(e) {
  isResizing.value = true;
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';

  const startX = e.clientX;
  const startWidth = leftPanelWidth.value;
  const containerWidth = contentRef.value?.offsetWidth || window.innerWidth;

  function onMouseMove(e) {
    if (!isResizing.value) return;

    const deltaX = e.clientX - startX;
    const deltaPercent = (deltaX / containerWidth) * 100;
    let newWidth = startWidth + deltaPercent;

    // 限制最小和最大宽度（20% - 80%）
    newWidth = Math.max(20, Math.min(80, newWidth));
    leftPanelWidth.value = newWidth;
  }

  function onMouseUp() {
    isResizing.value = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
  }

  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseup', onMouseUp);
}

// 切换 Tab 时自动退出全屏
watch(viewMode, (newMode) => {
  if (newMode !== 'prototype' && isFullscreen.value) {
    exitFullscreen();
  }
});

onMounted(async () => {
  // 添加键盘事件监听
  document.addEventListener('keydown', handleKeydown);

  try {
    // 路由参数可能是 "S-独立需求" 或 "P-项目/S-需求"
    const id = route.params.path;
    request.value = await getRequestDetail(id);

    // 设置默认原型文件（第一个HTML文件）
    if (request.value?.prototypeFiles?.length > 0) {
      currentPrototypePath.value = request.value.prototypeFiles[0].path;
    }

    // 设置默认文档：优先选择名字包含"需求文档"的，否则使用第一个
    if (request.value?.docList?.length > 0) {
      const xuqiuIndex = request.value.docList.findIndex(doc => doc.name.includes('需求文档'));
      currentDocIndex.value = xuqiuIndex >= 0 ? xuqiuIndex : 0;
    }

    // 智能切换：根据内容类型选择默认视图
    const hasDoc = request.value?.hasDoc || request.value?.docList?.length > 0;
    const hasPrototype = request.value?.hasPrototype || request.value?.prototypeFiles?.length > 0;

    if (hasDoc) {
      // 有文档时，默认使用文档视图
      viewMode.value = 'doc';
    } else if (hasPrototype) {
      // 只有原型，使用原型视图
      viewMode.value = 'prototype';
    }
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
});

onUnmounted(() => {
  // 移除键盘事件监听
  document.removeEventListener('keydown', handleKeydown);
  // 清理定时器，防止内存泄漏
  if (escTipTimeout) {
    clearTimeout(escTipTimeout);
    escTipTimeout = null;
  }
});

function goBack() {
  // 返回首页时退出全屏
  if (isFullscreen.value) {
    exitFullscreen();
  }
  let path = '/';
  if (isAdmin.value) {
    path += '?admin=1';
  }
  router.push(path);
}

function handleShare() {
  const url = window.location.origin + window.location.pathname;

  // 尝试使用 clipboard API（需要 HTTPS 或 localhost）
  if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(() => {
      ElMessage.success('链接已复制');
    }).catch(() => {
      fallbackCopy(url);
    });
  } else {
    fallbackCopy(url);
  }
}

function fallbackCopy(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand('copy');
    ElMessage.success('链接已复制');
  } catch (e) {
    ElMessage.error('复制失败');
  }
  document.body.removeChild(textarea);
}

async function handleDownload() {
  try {
    const id = route.params.path;
    const url = `/api/requests/download/${id.split('/').map(encodeURIComponent).join('/')}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('下载失败');
    }

    const blob = await response.blob();
    const displayName = stripPrefix(request.value?.name || '需求');

    // 创建下载链接
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `${displayName}.zip`;
    document.body.appendChild(a);
    a.click();

    // 清理
    document.body.removeChild(a);
    window.URL.revokeObjectURL(downloadUrl);

    ElMessage.success('下载成功');
  } catch (error) {
    console.error(error);
    ElMessage.error('下载失败');
  }
}
</script>

<style scoped>
.detail {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f5f5f5;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  background: white;
  border-bottom: 1px solid #e8e8e8;
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: 1;
  min-width: 0;
}

.back-btn {
  flex-shrink: 0;
}

/* 面包屑样式 */
.breadcrumb {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;
}

.breadcrumb-item {
  font-size: 16px;
  font-weight: 600;
  color: #1a1a1a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.breadcrumb-item.project {
  color: #666;
  font-weight: 400;
}

.breadcrumb-separator {
  color: #ccc;
  font-size: 14px;
}

.header-center {
  flex-shrink: 0;
}

.header-right {
  flex: 1;
  display: flex;
  justify-content: flex-end;
  min-width: 0;
}

.share-btn,
.download-btn {
  flex-shrink: 0;
}

/* Tab 样式 */
.tab-bar {
  display: flex;
  gap: 4px;
  background: #f5f5f5;
  padding: 4px;
  border-radius: 10px;
}

.tab-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border: none;
  background: transparent;
  color: #666;
  font-size: 13px;
  cursor: pointer;
  border-radius: 8px;
  transition: all 0.2s;
  white-space: nowrap;
}

.tab-btn:hover {
  background: rgba(0, 0, 0, 0.05);
  color: #333;
}

.tab-btn.active {
  background: white;
  color: #4f46e5;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08);
}

.tab-btn .el-icon {
  font-size: 14px;
}

.content {
  flex: 1;
  display: flex;
  overflow: hidden;
  position: relative;
}

.doc-panel,
.prototype-panel {
  height: 100%;
  overflow: auto;
  transition: all 0.3s ease;
}

.doc-panel.hidden,
.prototype-panel.hidden {
  display: none;
}

.doc-panel {
  background: #f0f0f0;
  padding: 20px;
  position: relative;
}

.panel-content {
  min-height: 100%;
}

.prototype-panel {
  background: white;
}

.prototype-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.prototype-selector {
  padding: 12px 16px;
  background: #f8f9fa;
  border-bottom: 1px solid #e8e8e8;
  flex-shrink: 0;
}

.proto-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.proto-tab {
  padding: 6px 14px;
  font-size: 13px;
  color: #333;
  background: white;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.proto-tab:hover {
  border-color: #4f46e5;
  color: #4f46e5;
}

.proto-tab.active {
  background: #4f46e5;
  color: white;
  border-color: #4f46e5;
}

.prototype-content {
  flex: 1;
  overflow: hidden;
  position: relative;
}

.splitter {
  width: 8px;
  background: transparent;
  cursor: col-resize;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;
}

.splitter::before {
  content: '';
  position: absolute;
  left: 3px;
  width: 2px;
  height: 100%;
  background: #e0e0e0;
  transition: background 0.2s;
}

.splitter:hover::before,
.splitter.resizing::before {
  background: #4f46e5;
}

.splitter-handle {
  width: 4px;
  height: 40px;
  background: #ccc;
  border-radius: 2px;
  opacity: 0;
  transition: opacity 0.2s, background 0.2s;
}

.splitter:hover .splitter-handle,
.splitter.resizing .splitter-handle {
  opacity: 1;
  background: #4f46e5;
}

/* 拖动时添加遮罩，防止 iframe 捕获鼠标事件 */
.content.resizing::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 100;
  pointer-events: auto;
}

/* 响应式 */
@media (max-width: 768px) {
  .tab-btn span {
    display: none;
  }

  .tab-btn {
    padding: 8px 12px;
  }

  .prototype-selector {
    padding: 8px 12px;
  }
}

/* 全屏模式：隐藏顶栏和选择栏 */
.header.fullscreen-hidden {
  display: none;
}

.prototype-selector.fullscreen-hidden {
  display: none;
}

/* 全屏模式：原型面板占满视口 */
.prototype-panel.fullscreen {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 100vh;
  z-index: 100;
}

.prototype-panel.fullscreen .prototype-wrapper {
  height: 100vh;
}

.prototype-panel.fullscreen .prototype-content {
  height: 100%;
}

/* ESC 提示 */
.esc-tip {
  position: absolute;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(79, 70, 229, 0.9);
  color: white;
  padding: 8px 16px;
  border-radius: 6px;
  font-size: 14px;
  z-index: 110;
  animation: fadeInOut 2s ease;
}

@keyframes fadeInOut {
  0% { opacity: 0; }
  10% { opacity: 1; }
  80% { opacity: 1; }
  100% { opacity: 0; }
}

/* 浮动工具栏 */
.floating-toolbar {
  position: absolute;
  bottom: 16px;
  right: 16px;
  background: rgba(0, 0, 0, 0.7);
  padding: 10px;
  border-radius: 8px;
  display: flex;
  gap: 10px;
  align-items: center;
  z-index: 50;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.toolbar-btn {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  padding: 8px 14px;
  border-radius: 6px;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.2s;
  white-space: nowrap;
}

.toolbar-btn:hover {
  background: rgba(255, 255, 255, 0.3);
}

.fullscreen-btn {
  background: #4f46e5;
}

.fullscreen-btn:hover {
  background: #4338ca;
}

/* 文件切换标签 */
.file-tabs {
  display: flex;
  gap: 6px;
}

.file-tab {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  padding: 6px 12px;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.2s;
  white-space: nowrap;
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-tab:hover {
  background: rgba(255, 255, 255, 0.3);
}

.file-tab.active {
  background: #4f46e5;
}
</style>