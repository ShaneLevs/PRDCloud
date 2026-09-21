<template>
  <div class="detail">
    <!-- 顶部导航 -->
    <header class="header" :class="{ 'fullscreen-hidden': isFullscreen }">
      <div class="header-left">
        <t-button
          variant="text"
          @click="goBack"
          class="back-btn"
        >
          <template #icon><ChevronLeftIcon /></template>
          返回
        </t-button>
        <!-- 面包屑导航 -->
        <t-breadcrumb v-if="request?.projectName" separator="/">
          <t-breadcrumb-item>{{ stripPrefix(request.projectName) }}</t-breadcrumb-item>
          <t-breadcrumb-item>{{ stripPrefix(request?.name) }}</t-breadcrumb-item>
        </t-breadcrumb>
        <span v-else class="breadcrumb-single">{{ stripPrefix(request?.name) }}</span>
      </div>

      <!-- 视图模式切换 -->
      <div class="header-center">
        <t-radio-group v-model="viewMode" variant="primary-filled" size="medium">
          <t-radio-button value="doc">
            <FileIcon /> 需求文档
          </t-radio-button>
          <t-radio-button value="split">
            <ViewModuleIcon /> 并排查看
          </t-radio-button>
          <t-radio-button value="prototype">
            <DesktopIcon /> 原型
          </t-radio-button>
        </t-radio-group>
      </div>

      <!-- 右侧占位，保持布局平衡 -->
      <div class="header-right">
        <t-button variant="text" @click="handleDownload" class="download-btn">
          <template #icon><DownloadIcon /></template>
          下载
        </t-button>
        <t-button variant="text" @click="handleShare" class="share-btn">
          <template #icon><ShareIcon /></template>
          分享
        </t-button>
      </div>
    </header>

    <!-- 内容区域 -->
    <main class="content" :class="{ 'split-mode': viewMode === 'split', 'resizing': isResizing }" ref="contentRef">
      <!-- 文档区域 -->
      <div
        ref="docPanelRef"
        class="doc-panel"
        :class="{ 'hidden': viewMode === 'prototype' }"
        :style="{ width: viewMode === 'split' ? leftPanelWidth + '%' : '100%' }"
      >
        <div class="panel-content">
          <MarkdownViewer
            v-if="currentDoc"
            ref="mdViewerRef"
            :content="currentDoc.content"
            :doc-list="request?.docList || []"
            :doc-tree="request?.docTree || []"
            :prototype-files="request?.prototypeFiles || []"
            v-model="currentDocIndex"
            :view-mode="viewMode"
            :workspace="currentWorkspace"
            :request-id="requestId"
            @jump-to-prototype="handleJumpToPrototype"
            @refresh="refreshDocs"
          />
          <t-empty v-else description="暂无文档" />
        </div>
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

      <!-- 原型区域 -->
      <div
        ref="prototypePanelRef"
        class="prototype-panel"
        :class="{ 'hidden': viewMode === 'doc', 'fullscreen': isFullscreen }"
        :style="{ width: viewMode === 'split' ? (100 - leftPanelWidth) + '%' : '100%' }"
      >
        <div v-if="request?.prototypeFiles?.length && viewMode !== 'doc'" class="prototype-wrapper">
          <!-- 原型文件选择器 -->
          <div class="prototype-selector" :class="{ 'fullscreen-hidden': isFullscreen }">
            <t-radio-group v-model="currentPrototypePath" variant="primary-filled" size="medium" @change="handlePrototypeChange">
              <t-radio-button
                v-for="file in request.prototypeFiles"
                :key="file.path"
                :value="file.path"
                :title="file.name"
              >
                {{ file.name }}
              </t-radio-button>
            </t-radio-group>
            <!-- 刷新原型按钮 -->
            <TTooltip content="刷新原型" placement="top">
              <t-button class="refresh-proto" variant="outline" size="small" @click="refreshPrototype">
                <template #icon><RefreshIcon /></template>
              </t-button>
            </TTooltip>
            <!-- 全屏按钮 -->
            <TTooltip content="全屏预览" placement="top">
              <t-button class="fullscreen-toggle" variant="outline" size="small" @click="toggleFullscreen">
                ⛶
              </t-button>
            </TTooltip>
            <!-- 复制原型链接按钮 -->
            <TTooltip content="复制原型全屏链接" placement="top">
              <t-button class="copy-proto-link" variant="outline" size="small" @click="handleCopyProtoLink">
                <template #icon><LinkIcon /></template>
              </t-button>
            </TTooltip>
            <!-- 复制原型 MCP 路径按钮 -->
            <TTooltip content="复制 MCP 路径" placement="top">
              <t-button class="copy-proto-path" variant="outline" size="small" @click="handleCopyProtoPath">
                <template #icon><FileCopyIcon /></template>
              </t-button>
            </TTooltip>
          </div>
          <!-- 原型查看器 -->
          <div class="prototype-content" :class="{ 'fullscreen': isFullscreen }">
            <PrototypeViewer :src="prototypeUrl" :reload-key="prototypeRefreshKey" @loaded="prdLink.markReady()" />
          </div>
        </div>
        <t-empty v-else-if="viewMode !== 'doc'" description="暂无原型" />
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronLeftIcon, FileIcon, DesktopIcon, ViewModuleIcon, ShareIcon, DownloadIcon, LinkIcon, RefreshIcon, FileCopyIcon } from 'tdesign-icons-vue-next';
import { MessagePlugin, Tooltip as TTooltip } from 'tdesign-vue-next';
import { getRequestDetail } from '../api/requests.js';
import { createPrdLink } from '../lib/prdLink.js';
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

// 原型侧标注可能写成百分号编码（data-prd-doc="%E9%9C%80...md#a"），比较前统一解码
function decodeUrlPart(str) {
  if (!str) return '';
  try {
    return decodeURIComponent(str);
  } catch (e) {
    return str; // 非法编码串原样返回
  }
}

const route = useRoute();
const router = useRouter();

const request = ref(null);
const loading = ref(true);
const viewMode = ref('split'); // 'doc' | 'prototype' | 'split'
const isFullscreen = ref(false); // 全屏沉浸模式状态
const currentDocIndex = ref(0);
const mdViewerRef = ref(null);
const currentPrototypePath = ref('');
const prototypeRefreshKey = ref(0); // 刷新原型时自增，驱动 iframe 重建
const viewModeInitialized = ref(false); // 防止初始化时 watcher 覆盖 URL

const currentWorkspace = computed(() => decodeURIComponent(route.params.workspace || ''));
const requestId = computed(() => route.params.path || '');

const isAdmin = computed(() => {
  return new URLSearchParams(window.location.search).get('admin') === '1';
});

// 拖动调整宽度相关
const contentRef = ref(null);
const docPanelRef = ref(null);
const prototypePanelRef = ref(null);
let scrollTimer = null;
const leftPanelWidth = ref(Number(localStorage.getItem('splitPanelWidth')) || 50); // 从浏览器存储恢复，默认左侧占 50%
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
  const ws = encodeURIComponent(currentWorkspace.value);
  return `/api/${ws}/requests/prototype/${route.params.path}${currentPrototypePath.value}`;
});

function handlePrototypeChange(path) {
  currentPrototypePath.value = path;
}

// 刷新原型：自增 reloadKey 重建 iframe，强制重新加载原型文件
function refreshPrototype() {
  prototypeRefreshKey.value += 1;
}

// 刷新文档：重新拉取需求详情，更新 Markdown 内容（保留当前选中的文档）
// silent=true（定时自动刷新）时成功/失败都不弹提示，避免每小时打扰阅读
async function refreshDocs(silent = false) {
  try {
    const detail = await getRequestDetail(currentWorkspace.value, route.params.path);
    const oldIndex = currentDocIndex.value;
    request.value = detail;
    if (detail?.docList?.length) {
      currentDocIndex.value = Math.min(oldIndex, detail.docList.length - 1);
    }
    if (!silent) MessagePlugin.success('文档已刷新');
  } catch (error) {
    console.error(error);
    if (!silent) MessagePlugin.error('文档刷新失败');
  }
}

// ============================================================
// 定时自动刷新：详情页常驻不关的人很多，PM 更新内容后无感知。
// 每 1 小时静默刷新当前可见的面板（并排模式两边都刷），
// 复用手动刷新逻辑；自动刷新失败仅记 console，不弹提示。
// ============================================================
const AUTO_REFRESH_INTERVAL_MS = 60 * 60 * 1000;
let autoRefreshTimer = null;

function autoRefreshVisiblePanels() {
  // 文档面板可见（doc / split）→ 刷新文档
  if (viewMode.value !== 'prototype') refreshDocs(true);
  // 原型面板可见且有原型（prototype / split）→ 自增 reloadKey 重建 iframe 取最新内容
  if (viewMode.value !== 'doc' && request.value?.prototypeFiles?.length) refreshPrototype();
}

// ============================================================
// 文档 ↔ 原型 双向联动
// ============================================================

/**
 * 文档 → 原型：点击文档中的联动链接时触发。
 * 自动切到并排视图；若目标文件与当前文件不同则切换原型文件。
 * iframe 未就绪时 prdLink.highlight 会自动排队，待 loaded 后刷出。
 */
function handleJumpToPrototype({ file, target }) {
  if (viewMode.value === 'doc') viewMode.value = 'split';
  if (currentPrototypePath.value !== file) currentPrototypePath.value = file;
  prdLink.highlight(target);
}

/**
 * 原型 → 文档：桥脚本点击标注元素后发来的请求。
 * 按文件名在 docList 中定位目标文档，自动切换文档并通过 locateLink 定位闪烁。
 */
function handleGotoDoc(docName, anchor) {
  const target = decodeUrlPart(String(docName).split('/').pop());
  const idx = request.value?.docList?.findIndex(d =>
    decodeUrlPart(d.name) === target || decodeUrlPart(String(d.path || '').split('/').pop()) === target
  );
  if (idx === -1) return MessagePlugin.error(`文档不存在：${docName}`);
  if (viewMode.value === 'prototype') viewMode.value = 'split';
  currentDocIndex.value = idx;
  // 文档切换后 ChatMarkdown 在 shadow DOM 异步渲染，需要重试定位
  retryLocate(anchor, currentPrototypeName.value);
}

/**
 * 因为 locateLink 需等待新文档在 shadow DOM 中渲染完成，这里轮询重试；
 * 命中即停，超时（约 1.5s）则提示错误。
 */
function retryLocate(anchor, protoFile, attempts = 10, leading = true) {
  // 首次定位延迟 ~250ms：文档切换后 ChatMarkdown 需要重新渲染，
  // 立即查询会命中切换前的旧树，导致滚动位置错误
  if (leading) {
    setTimeout(() => retryLocate(anchor, protoFile, attempts, false), 250);
    return;
  }
  if (mdViewerRef.value?.locateLink(anchor, protoFile)) return;
  if (attempts <= 0) return MessagePlugin.warning(`文档中未找到对应链接：${anchor}`);
  setTimeout(() => retryLocate(anchor, protoFile, attempts - 1, false), 150);
}

// 与 iframe 内注入的桥脚本通信（建立于模块作用域，模板可直接引用）
const prdLink = createPrdLink(
  () => prototypePanelRef.value?.querySelector('iframe'),
  (msg) => {
    if (msg?.type === 'prd.goto-doc') handleGotoDoc(msg.doc, msg.anchor);
    else if (msg?.type === 'prd.not-found') MessagePlugin.warning(`原型中未找到标注：${msg.target}`);
    else if (msg?.type === 'prd.ready') prdLink.markReady();
  }
);

// 全屏模式切换
function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value;
}

// 退出全屏
function exitFullscreen() {
  isFullscreen.value = false;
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
    localStorage.setItem('splitPanelWidth', String(Math.round(leftPanelWidth.value)));
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
  }

  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseup', onMouseUp);
}

// 页签标题跟随需求名称，离开页面时恢复默认
watch(() => request.value?.name, (name) => {
  document.title = name ? stripPrefix(name) : '文档与原型分享';
});

// 切换 Tab 时自动退出全屏
watch(viewMode, (newMode) => {
  if (newMode !== 'prototype' && isFullscreen.value) {
    exitFullscreen();
  }
  // 初始化完成后才同步视图模式到 URL
  if (viewModeInitialized.value) {
    const query = { ...route.query, view: newMode };
    router.replace({ query });
  }
});

// 文档切换时同步 URL query 参数（不影响历史记录）
watch(currentDocIndex, (newIndex) => {
  const query = { ...route.query, doc: String(newIndex) };
  router.replace({ query });
});

onMounted(async () => {
  // 添加键盘事件监听
  document.addEventListener('keydown', handleKeydown);
  // 定时自动刷新（详情页常驻场景，见 autoRefreshVisiblePanels 注释）
  autoRefreshTimer = setInterval(autoRefreshVisiblePanels, AUTO_REFRESH_INTERVAL_MS);

  try {
    // 路由参数可能是 "S-独立需求" 或 "P-项目/S-需求"
    const id = route.params.path;
    request.value = await getRequestDetail(currentWorkspace.value, id);

    // 设置默认原型文件（第一个HTML文件）
    if (request.value?.prototypeFiles?.length > 0) {
      currentPrototypePath.value = request.value.prototypeFiles[0].path;
    }

    // 设置默认文档：优先从 URL 读取 ?doc=N，其次选择名字包含"需求文档"的，否则使用第一个
    if (request.value?.docList?.length > 0) {
      const docParam = parseInt(route.query.doc, 10);
      if (!isNaN(docParam) && docParam >= 0 && docParam < request.value.docList.length) {
        currentDocIndex.value = docParam;
      } else {
        const xuqiuIndex = request.value.docList.findIndex(doc => doc.name.includes('需求文档'));
        currentDocIndex.value = xuqiuIndex >= 0 ? xuqiuIndex : 0;
      }
    }

    // 智能切换：根据内容类型选择默认视图
    const hasDoc = request.value?.hasDoc || request.value?.docList?.length > 0;
    const hasPrototype = request.value?.hasPrototype || request.value?.prototypeFiles?.length > 0;

    // 读取 URL 参数，支持直接打开原型全屏链接
    const urlView = route.query.view;
    const urlProto = route.query.proto;
    const urlFullscreen = route.query.fullscreen === '1';

    if (urlView && ['doc', 'split', 'prototype'].includes(urlView)) {
      // URL 指定了有效的视图模式，优先使用
      viewMode.value = urlView;
      if (urlView === 'prototype' || urlView === 'split') {
        // 选择指定的原型文件
        if (urlProto && request.value.prototypeFiles?.some(f => f.path === urlProto)) {
          currentPrototypePath.value = urlProto;
        }
        // 自动全屏（仅原型模式）
        if (urlFullscreen && urlView === 'prototype') {
          isFullscreen.value = true;
        }
      }
    } else {
      // 无 URL 指定，智能选择默认视图
      if (hasDoc) {
        viewMode.value = 'doc';
      } else if (hasPrototype) {
        viewMode.value = 'prototype';
      }
    }

    // 初始化完成，后续 viewMode 变更同步到 URL
    viewModeInitialized.value = true;
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
  // 滚动条显示/隐藏
  addScrollListeners();
});

onUnmounted(() => {
  // 解绑联动消息监听，避免路由切换后残留
  prdLink.dispose?.();
  // 移除键盘事件监听
  document.removeEventListener('keydown', handleKeydown);
  // 停掉定时自动刷新
  clearInterval(autoRefreshTimer);
  removeScrollListeners();
  // 离开需求页后恢复默认页签标题
  document.title = '文档与原型分享';
});

const SCROLL_CLASS = 'is-scrolling';
const SCROLL_TIMEOUT = 1000;

function onScroll(el) {
  if (!el) return;
  el.classList.add(SCROLL_CLASS);
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    el.classList.remove(SCROLL_CLASS);
  }, SCROLL_TIMEOUT);
}

function addScrollListeners() {
  const elements = [prototypePanelRef.value].filter(Boolean);
  elements.forEach(el => {
    el.addEventListener('scroll', () => onScroll(el), { passive: true });
  });
}

function removeScrollListeners() {
  clearTimeout(scrollTimer);
}

function goBack() {
  // 返回首页时退出全屏
  if (isFullscreen.value) {
    exitFullscreen();
  }
  let path = `/ws/${encodeURIComponent(currentWorkspace.value)}`;
  if (isAdmin.value) {
    path += '?admin=1';
  }
  router.push(path);
}

function handleShare() {
  const basePath = encodeURI(window.location.pathname);
  const params = new URLSearchParams();

  // 添加当前视图状态
  if (viewMode.value !== 'split') {
    params.set('view', viewMode.value);
  }
  if (currentDocIndex.value > 0 && request.value?.docList?.length > 1) {
    params.set('doc', String(currentDocIndex.value));
  }
  if (currentPrototypePath.value && viewMode.value !== 'doc') {
    params.set('proto', currentPrototypePath.value);
  }
  if (isFullscreen.value) {
    params.set('fullscreen', '1');
  }

  const queryString = params.toString();
  const url = window.location.origin + basePath + (queryString ? '?' + queryString : '');

  // 尝试使用 clipboard API（需要 HTTPS 或 localhost）
  if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(() => {
      MessagePlugin.success('链接已复制');
    }).catch(() => {
      fallbackCopy(url);
    });
  } else {
    fallbackCopy(url);
  }
}

// 复制原型全屏链接
function handleCopyProtoLink() {
  const basePath = encodeURI(window.location.pathname);
  const params = new URLSearchParams();
  params.set('view', 'prototype');
  if (currentPrototypePath.value) {
    params.set('proto', currentPrototypePath.value);
  }
  params.set('fullscreen', '1');
  const url = window.location.origin + basePath + '?' + params.toString();

  if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(() => {
      MessagePlugin.success('原型全屏链接已复制');
    }).catch(() => {
      fallbackCopy(url);
    });
  } else {
    fallbackCopy(url);
  }
}

// 复制原型文件的 MCP 路径（供 AI 工具的 read_file 直接使用）
function handleCopyProtoPath() {
  if (!currentPrototypePath.value) {
    MessagePlugin.error('无法获取原型路径');
    return;
  }

  const filePath = `${currentWorkspace.value}/${route.params.path}${currentPrototypePath.value}`;

  if (navigator.clipboard) {
    navigator.clipboard.writeText(filePath).then(() => {
      MessagePlugin.success('MCP 路径已复制');
    }).catch(() => {
      fallbackCopy(filePath, 'MCP 路径已复制');
    });
  } else {
    fallbackCopy(filePath, 'MCP 路径已复制');
  }
}

function fallbackCopy(text, successMessage = '链接已复制') {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand('copy');
    MessagePlugin.success(successMessage);
  } catch (e) {
    MessagePlugin.error('复制失败');
  }
  document.body.removeChild(textarea);
}

async function handleDownload() {
  try {
    const id = route.params.path;
    const ws = encodeURIComponent(currentWorkspace.value);
    const url = `/api/${ws}/requests/download/${id.split('/').map(encodeURIComponent).join('/')}`;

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

    MessagePlugin.success('下载成功');
  } catch (error) {
    console.error(error);
    MessagePlugin.error('下载失败');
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
.breadcrumb-single {
  font-size: 16px;
  font-weight: 600;
  color: #1a1a1a;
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

.content {
  flex: 1;
  display: flex;
  overflow: hidden;
  position: relative;
}

.doc-panel,
.prototype-panel {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  transition: width 0.3s ease;
  scrollbar-width: none;
}

.doc-panel:hover,
.prototype-panel:hover,
.doc-panel.is-scrolling,
.prototype-panel.is-scrolling {
  scrollbar-width: thin;
  scrollbar-color: rgba(0, 0, 0, 0.15) transparent;
}

.doc-panel::-webkit-scrollbar,
.prototype-panel::-webkit-scrollbar {
  width: 6px;
}

.doc-panel::-webkit-scrollbar-track,
.prototype-panel::-webkit-scrollbar-track {
  background: transparent;
}

.doc-panel::-webkit-scrollbar-thumb,
.prototype-panel::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: 3px;
}

.doc-panel:hover::-webkit-scrollbar-thumb,
.prototype-panel:hover::-webkit-scrollbar-thumb,
.doc-panel.is-scrolling::-webkit-scrollbar-thumb,
.prototype-panel.is-scrolling::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.15);
}

.doc-panel:hover::-webkit-scrollbar-thumb:hover,
.prototype-panel:hover::-webkit-scrollbar-thumb:hover,
.doc-panel.is-scrolling::-webkit-scrollbar-thumb:hover,
.prototype-panel.is-scrolling::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 0, 0, 0.3);
}

/* 拖拽时禁用过渡动画 */
.content.resizing .doc-panel,
.content.resizing .prototype-panel {
  transition: none !important;
}

.doc-panel.hidden,
.prototype-panel.hidden {
  display: none;
}

.doc-panel {
  background: #f0f0f0;
  padding: 20px;
  position: relative;
  overflow: hidden;
  overscroll-behavior-x: none;
}

.panel-content {
  height: 100%;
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
  display: flex;
  align-items: center;
  gap: 8px;
}

.prototype-content {
  flex: 1;
  overflow: hidden;
  position: relative;
}

.splitter {
  width: 12px;
  background: #f0f0f0;
  cursor: col-resize;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;
  flex-shrink: 0;
  border-left: 1px solid #e8e8e8;
  border-right: 1px solid #e8e8e8;
}

.splitter::before {
  content: '';
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  width: 4px;
  height: 100%;
  background: #d4d4d4;
  transition: background 0.2s;
}

.splitter:hover::before,
.splitter.resizing::before {
  background: #4f46e5;
}

.splitter-handle {
  width: 4px;
  height: 48px;
  background: #999;
  border-radius: 2px;
  opacity: 0.6;
  transition: opacity 0.2s, background 0.2s, height 0.2s;
  position: relative;
  z-index: 1;
}

.splitter:hover .splitter-handle,
.splitter.resizing .splitter-handle {
  opacity: 1;
  background: #4f46e5;
  height: 60px;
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
  .header {
    padding: 8px 12px;
    gap: 8px;
  }

  .header-left {
    gap: 8px;
  }

  .breadcrumb-single {
    font-size: 14px;
  }

  .header-right {
    gap: 4px;
  }

  .doc-panel {
    padding: 8px;
    overflow: hidden;
  }

  .prototype-selector {
    padding: 8px 12px;
  }
  .fullscreen-toggle {
    display: none;
  }
  .copy-proto-link {
    display: none;
  }
  .copy-proto-path {
    display: none;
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

/* 全屏按钮 */
</style>