<template>
  <div class="markdown-container" :class="{ 'toc-collapsed': !isTocExpanded }">
    <!-- 目录侧边栏 -->
    <aside class="toc-sidebar" v-if="showSidebar" v-show="isTocExpanded" :class="{ 'floating': isSplitMode }">
      <!-- 文档切换器 -->
      <div v-if="docList.length > 1" class="doc-switcher">
        <div class="doc-switcher-title">文档选择</div>
        <t-radio-group v-model="localDocIndex" variant="primary-filled" size="large" class="doc-radio-group">
          <t-radio-button
            v-for="(doc, index) in docList"
            :key="index"
            :value="index"
            :title="doc.name"
            @click="onDocChange(index)"
          >
            {{ doc.name }}
          </t-radio-button>
        </t-radio-group>
      </div>
      <!-- 目录 -->
      <template v-if="toc.length > 0">
        <div class="toc-header">
          <span class="toc-title">目录</span>
          <t-button
            class="toc-toggle-btn"
            variant="text"
            size="small"
            @click="toggleToc"
            title="收起目录"
          >
            <template #icon><ChevronUpIcon /></template>
          </t-button>
        </div>
        <nav class="toc-nav">
          <div
            v-for="item in toc"
            :key="item.id"
            class="toc-item"
            :class="`toc-level-${item.level}`"
            @click="scrollToHeading(item.id)"
          >
            {{ item.text }}
          </div>
        </nav>
      </template>
    </aside>

    <!-- 浮动展开按钮（目录收起时显示） -->
    <div
      v-if="showSidebar && !isTocExpanded"
      class="toc-floating-btn"
      @click="toggleToc"
      title="展开目录"
    >
      <ChevronDownIcon />
    </div>

    <!-- 遮罩层（浮窗模式下显示） -->
    <div
      v-if="isSplitMode && isTocExpanded"
      class="toc-overlay"
      @click="isTocExpanded = false"
    ></div>

    <!-- 内容区域 -->
    <div class="markdown-content-wrapper">
      <!-- 移动端文档切换器（小屏时侧边栏隐藏，需要在内容区顶部提供切换） -->
      <div v-if="docList.length > 1" class="mobile-doc-switcher">
        <t-radio-group v-model="localDocIndex" variant="primary-filled" size="medium" @change="onDocChange">
          <t-radio-button
            v-for="(doc, index) in docList"
            :key="index"
            :value="index"
            :title="doc.name"
          >
            {{ doc.name }}
          </t-radio-button>
        </t-radio-group>
      </div>
      <!-- 复制按钮 -->
      <div class="copy-btn-wrapper" v-if="content">
        <t-tooltip content="思维导图" placement="top">
          <t-button
            class="copy-btn"
            :class="{ 'mindmap-active': isMindmapView }"
            variant="text"
            @click="toggleMindmap"
          >
            <template #icon>
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="5" r="3"/>
                <circle cx="5" cy="19" r="3"/>
                <circle cx="19" cy="19" r="3"/>
                <line x1="12" y1="8" x2="5" y2="16"/>
                <line x1="12" y1="8" x2="19" y2="16"/>
              </svg>
            </template>
          </t-button>
        </t-tooltip>
        <t-tooltip content="复制 MCP 路径" placement="top">
          <t-button
            class="copy-btn"
            variant="text"
            @click="handleCopyPath"
          >
            <template #icon>
              <LinkIcon />
            </template>
          </t-button>
        </t-tooltip>
        <t-tooltip content="复制 Markdown" placement="top">
          <t-button
            class="copy-btn"
            variant="text"
            @click="handleCopy"
          >
            <template #icon>
              <CheckCircleIcon v-if="copied" />
              <FileCopyIcon v-else />
            </template>
          </t-button>
        </t-tooltip>
      </div>
      <!-- Markdown 内容 -->
      <div ref="contentRef" class="markdown-viewer" v-show="!isMindmapView" v-html="renderedContent" @click="handleAnchorClick"></div>
      <!-- 思维导图视图 -->
      <div v-show="isMindmapView" class="mindmap-container">
        <svg ref="mindmapSvgRef" class="mindmap-svg"></svg>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { marked } from 'marked';
import mermaid from 'mermaid';
import { ChevronUpIcon, ChevronDownIcon, FileCopyIcon, CheckCircleIcon, LinkIcon } from 'tdesign-icons-vue-next';
import { MessagePlugin, Tooltip as TTooltip } from 'tdesign-vue-next';
import { Transformer } from 'markmap-lib';
import { Markmap } from 'markmap-view';

const props = defineProps({
  content: {
    type: String,
    default: ''
  },
  docList: {
    type: Array,
    default: () => []
  },
  modelValue: {
    type: Number,
    default: 0
  },
  viewMode: {
    type: String,
    default: 'doc' // 'doc' | 'split' | 'prototype'
  },
  workspace: {
    type: String,
    default: ''
  },
  requestId: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['update:modelValue', 'change']);

const contentRef = ref(null);
const copied = ref(false);

// 思维导图视图
const isMindmapView = ref(false);
const mindmapSvgRef = ref(null);
let markmapInstance = null;
const transformer = new Transformer();
let mermaidObserver = null;

function toggleMindmap() {
  isMindmapView.value = !isMindmapView.value;
  if (isMindmapView.value) {
    nextTick(() => {
      renderMindmap();
    });
  }
}

// 在 DOM 中查找并渲染 mermaid 代码块
let isRenderingMermaid = false;
async function renderMermaidInDom() {
  if (!mindmapSvgRef.value || isRenderingMermaid) return;
  const mermaidBlocks = mindmapSvgRef.value.querySelectorAll('code.language-mermaid');
  if (mermaidBlocks.length === 0) return;

  isRenderingMermaid = true;
  for (const block of mermaidBlocks) {
    const pre = block.closest('pre');
    if (!pre || pre.dataset.mmRendered) continue;

    const graphDefinition = block.textContent;
    const id = `mm-mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const { svg } = await mermaid.render(id, graphDefinition);
      const wrapper = document.createElement('div');
      wrapper.className = 'mermaid-diagram';
      wrapper.innerHTML = svg;
      pre.replaceWith(wrapper);
    } catch (err) {
      console.error('Mindmap mermaid 渲染失败:', err);
      pre.dataset.mmRendered = 'failed';
    }
  }
  isRenderingMermaid = false;
}

function setupMermaidObserver() {
  if (mermaidObserver) {
    mermaidObserver.disconnect();
    mermaidObserver = null;
  }
  if (!mindmapSvgRef.value) return;

  mermaidObserver = new MutationObserver(() => {
    renderMermaidInDom();
  });
  mermaidObserver.observe(mindmapSvgRef.value, {
    childList: true,
    subtree: true,
    characterData: true
  });
}

async function renderMindmap() {
  if (!mindmapSvgRef.value || !props.content) return;
  const { root } = transformer.transform(props.content);

  if (markmapInstance) {
    markmapInstance.setData(root);
    markmapInstance.fit();
  } else {
    markmapInstance = Markmap.create(mindmapSvgRef.value, { autoFit: true }, root);
  }

  // 渲染后处理 DOM 中的 mermaid 块
  await nextTick();
  setTimeout(() => {
    renderMermaidInDom();
    setupMermaidObserver();
  }, 100);
}

// 当内容变化时更新思维导图
watch(() => props.content, () => {
  if (isMindmapView.value && markmapInstance) {
    nextTick(() => {
      renderMindmap();
    });
  }
});

onUnmounted(() => {
  if (mermaidObserver) {
    mermaidObserver.disconnect();
    mermaidObserver = null;
  }
  if (markmapInstance) {
    markmapInstance.destroy();
    markmapInstance = null;
  }
});

// 处理锚点链接点击：复制链接 + 滚动
function handleAnchorClick(e) {
  const link = e.target.closest('.anchor-link');
  if (!link) return;
  e.preventDefault();

  const headingId = link.dataset.headingId;
  if (!headingId) return;

  // 更新 URL hash
  history.replaceState(null, '', `#${headingId}`);

  // 滚动到标题
  scrollToHeading(headingId);

  // 复制链接到剪贴板（保留 doc 参数，去掉 admin 参数）
  const searchParams = new URLSearchParams(window.location.search);
  searchParams.delete('admin');
  searchParams.set('doc', String(props.modelValue));
  const search = searchParams.toString();
  const url = window.location.origin + window.location.pathname + '?' + search + `#${headingId}`;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(() => {
      MessagePlugin.success('链接已复制');
    }).catch(() => {
      fallbackCopyText(url);
    });
  } else {
    fallbackCopyText(url);
  }
}

function fallbackCopyText(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand('copy');
    MessagePlugin.success('链接已复制');
  } catch (e) {
    MessagePlugin.error('复制失败');
  }
  document.body.removeChild(textarea);
}

// 页面加载时检测 hash 并滚动到对应标题
function handleHashScroll() {
  const hash = window.location.hash;
  if (hash) {
    const id = hash.substring(1);
    nextTick(() => {
      setTimeout(() => {
        scrollToHeading(id);
      }, 300);
    });
  }
}

// 复制 markdown 内容
async function handleCopy() {
  const text = props.content;
  if (!text) return;

  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
    } else {
      // fallback for older browsers
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    copied.value = true;
    MessagePlugin.success('已复制到剪贴板');

    // 1秒后恢复图标
    setTimeout(() => {
      copied.value = false;
    }, 1000);
  } catch (e) {
    MessagePlugin.error('复制失败');
  }
}

// 复制 MCP 文件路径
async function handleCopyPath() {
  if (!props.requestId || !props.docList?.length) {
    MessagePlugin.error('无法获取文件路径');
    return;
  }

  const currentDoc = props.docList[props.modelValue];
  if (!currentDoc?.name) {
    MessagePlugin.error('无法获取文件名');
    return;
  }

  // 构建路径：requestId/docName
  const filePath = `${props.requestId}/${currentDoc.name}`;

  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(filePath);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = filePath;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    MessagePlugin.success('MCP 路径已复制');
  } catch (e) {
    MessagePlugin.error('复制失败');
  }
}
const toc = ref([]);
const isTocExpanded = ref(true);
const STORAGE_KEY = 'markdown-viewer-toc-expanded';

// 监听视图模式变化，在并排查看模式下自动收缩目录
const isSplitMode = computed(() => props.viewMode === 'split');

// 当 modelValue 变化时（如 URL 参数同步），自动根据文档名切换思维导图
watch(() => props.modelValue, (newIndex) => {
  autoMindmapForDoc(newIndex);
});

watch(() => props.viewMode, (newMode) => {
  if (newMode === 'split') {
    isTocExpanded.value = false;
  }
}, { immediate: true });

// 本地文档索引
const localDocIndex = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
});

// 是否显示侧边栏（有目录或有多个文档）
const showSidebar = computed(() => {
  return toc.value.length > 0 || props.docList.length > 1;
});

// 从 localStorage 读取用户偏好（仅在非并排模式下）
onMounted(() => {
  // 非并排模式下才读取 localStorage
  if (props.viewMode !== 'split') {
    const savedState = localStorage.getItem(STORAGE_KEY);
    if (savedState !== null) {
      isTocExpanded.value = savedState === 'true';
    }
  }
  // 检测 URL hash 并滚动到对应标题
  handleHashScroll();
  // 初始加载时根据文档名自动切换思维导图
  autoMindmapForDoc(props.modelValue);
});

// 切换目录展开/收起状态
function toggleToc() {
  isTocExpanded.value = !isTocExpanded.value;
  // 仅在非并排模式下保存到 localStorage
  if (props.viewMode !== 'split') {
    localStorage.setItem(STORAGE_KEY, isTocExpanded.value.toString());
  }
}

// 文档切换事件
function onDocChange(index) {
  emit('change', index);
  // 自动根据文档名切换思维导图视图
  autoMindmapForDoc(index);
}

// 根据文档名自动切换思维导图视图
function autoMindmapForDoc(index) {
  const doc = props.docList[index];
  if (doc?.name?.includes('思维导图')) {
    if (!isMindmapView.value) {
      isMindmapView.value = true;
      nextTick(() => {
        renderMindmap();
      });
    }
  } else {
    isMindmapView.value = false;
  }
}

// 配置 marked
marked.setOptions({
  breaks: true,
  gfm: true,
  async: false
});

// 提取标题生成目录
let headingIndex = 0;
function extractToc(content) {
  const headings = [];
  const lines = content.split('\n');
  let inCodeBlock = false;
  headingIndex = 0;

  for (const line of lines) {
    // 跳过代码块内的内容
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    // 匹配标题（支持 h1-h4）
    const match = line.match(/^(#{1,4})\s+(.+)$/);
    if (match) {
      const level = match[1].length;
      const text = match[2].trim();
      const id = `heading-${headingIndex++}`;
      headings.push({ level, text, id });
    }
  }

  return headings;
}

// 为标题添加 id 和锚点链接（支持 h1-h4），并为表格添加滚动容器
function addHeadingIds(html) {
  let idx = 0;
  let result = html.replace(/<h([1-4])>([^<]+)<\/h[1-4]>/g, (match, level, text) => {
    const id = `heading-${idx++}`;
    return `<h${level} id="${id}" class="heading-anchor">${text}<a class="anchor-link" href="#${id}" data-heading-id="${id}" title="复制链接">#</a></h${level}>`;
  });
  // 为表格包裹滚动容器
  result = result.replace(/<table>/g, '<div class="table-scroll"><table>');
  result = result.replace(/<\/table>/g, '</table></div>');
  return result;
}

const renderedContent = computed(() => {
  const html = marked.parse(props.content || '');
  return addHeadingIds(html);
});

// 滚动到指定标题
function scrollToHeading(id) {
  const element = contentRef.value?.querySelector(`#${id}`) || document.getElementById(id);
  if (element) {
    // 滚动容器是 markdown-viewer 自身
    const scrollContainer = contentRef.value;
    if (scrollContainer) {
      const containerRect = scrollContainer.getBoundingClientRect();
      const elementRect = element.getBoundingClientRect();
      const scrollTop = scrollContainer.scrollTop + elementRect.top - containerRect.top - 20;
      scrollContainer.scrollTo({ top: scrollTop, behavior: 'smooth' });
    } else {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    // 并排模式下点击目录项后自动关闭目录
    if (isSplitMode.value) {
      isTocExpanded.value = false;
    }
  }
}

// 渲染 mermaid 图表
watch(() => props.content, async () => {
  // 更新目录
  toc.value = extractToc(props.content || '');

  await nextTick();

  mermaid.initialize({
    startOnLoad: false,
    theme: 'default',
    securityLevel: 'loose'
  });

  // 查找所有 mermaid 代码块并渲染
  const mermaidBlocks = contentRef.value?.querySelectorAll('pre code.language-mermaid');
  if (mermaidBlocks) {
    mermaidBlocks.forEach((block, index) => {
      const graphDefinition = block.textContent;
      const id = `mermaid-${Date.now()}-${index}`;

      mermaid.render(id, graphDefinition).then(({ svg }) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'mermaid-diagram';
        wrapper.innerHTML = svg;
        block.parentElement.replaceWith(wrapper);
      }).catch(err => {
        console.error('Mermaid 渲染失败:', err);
      });
    });
  }
}, { immediate: true });
</script>

<style scoped>
.markdown-container {
  display: flex;
  gap: 20px;
  max-width: 1200px;
  margin: 0 auto;
  height: 100%;
  position: relative;
  transition: gap 0.3s ease;
  width: 100%;
  overflow: hidden;
  overscroll-behavior-x: none;
}

/* 目录收起状态 */
.markdown-container.toc-collapsed {
  gap: 0;
}

.toc-sidebar {
  width: 280px;
  flex-shrink: 0;
  height: 100%;
  overflow-y: auto;
  transition: all 0.3s ease;
  opacity: 1;
  transform: translateX(0);
  margin-right: 0;
}

/* 目录浮窗模式（并排查看时使用） */
.toc-sidebar.floating {
  position: fixed;
  left: 20px;
  top: 100px;
  z-index: 200;
  background: white;
  border-radius: 12px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
  max-height: calc(100vh - 140px);
  height: auto;
  padding: 16px;
  margin-right: 0;
}

/* 目录收起时的隐藏状态 */
.toc-sidebar[v-show="false"] {
  opacity: 0;
  transform: translateX(-20px);
  pointer-events: none;
}

/* 文档切换器样式 */
.doc-switcher {
  padding: 12px;
  border-bottom: 1px solid #e0e0e0;
  margin-bottom: 12px;
}

.doc-switcher-title {
  font-size: 14px;
  font-weight: 600;
  color: #666;
  margin-bottom: 8px;
}

.doc-radio-group {
  display: flex;
  flex-direction: column;
  width: 100%;
}

.doc-radio-group :deep(.t-radio-button) {
  width: 100%;
}

.doc-radio-group :deep(.t-radio-button__label) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.toc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px 12px;
  border-bottom: 1px solid #e0e0e0;
  margin-bottom: 8px;
}

.toc-title {
  font-size: 14px;
  font-weight: 600;
  color: #666;
}

.toc-toggle-btn {
  padding: 4px;
  color: #999;
}

.toc-toggle-btn:hover {
  color: #666;
}

.toc-nav {
  padding: 0 4px;
}

.toc-item {
  padding: 8px 12px;
  font-size: 13px;
  color: #666;
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.2s;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.toc-item:hover {
  background: #f0f0f0;
  color: #4f46e5;
}

.toc-level-1 {
  font-weight: 500;
  color: #333;
}

.toc-level-2 {
  padding-left: 20px;
}

.toc-level-3 {
  padding-left: 32px;
  font-size: 12px;
}

.toc-level-4 {
  padding-left: 44px;
  font-size: 12px;
  color: #888;
}

/* 浮动展开按钮 */
.toc-floating-btn {
  position: fixed;
  left: 20px;
  top: 100px;
  width: 40px;
  height: 40px;
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 100;
  color: #666;
  transition: all 0.3s ease;
  opacity: 0;
  transform: translateX(-20px);
  pointer-events: none;
}

/* 显示浮动按钮时的动画 */
.toc-floating-btn {
  opacity: 1;
  transform: translateX(0);
  pointer-events: auto;
}

.toc-floating-btn:hover {
  background: #4f46e5;
  color: white;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
  transform: scale(1.05);
}

/* 遮罩层（浮窗模式下） */
.toc-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.2);
  z-index: 150;
}

.markdown-viewer {
  flex: 1;
  min-width: 0;
  padding: 32px;
  background: white;
  border-radius: 8px;
  overflow-y: auto;
  overflow-x: hidden;
  box-sizing: border-box;
  word-break: break-word;
  overscroll-behavior-x: none;
  touch-action: pan-y;
}

.markdown-viewer :deep(> *) {
  max-width: 100%;
  box-sizing: border-box;
}

/* 目录收起时内容区域扩展 */
.markdown-container.toc-collapsed .markdown-viewer {
  max-width: 100%;
  margin-left: 0;
}

.markdown-viewer :deep(h1) {
  font-size: 28px;
  font-weight: 600;
  margin: 0 0 24px 0;
  padding-bottom: 16px;
  border-bottom: 1px solid #eee;
  scroll-margin-top: 20px;
  position: relative;
}

.markdown-viewer :deep(h2) {
  font-size: 22px;
  font-weight: 600;
  margin: 32px 0 16px 0;
  scroll-margin-top: 20px;
  position: relative;
}

.markdown-viewer :deep(h3) {
  font-size: 18px;
  font-weight: 600;
  margin: 24px 0 12px 0;
  scroll-margin-top: 20px;
  position: relative;
}

.markdown-viewer :deep(h4) {
  font-size: 16px;
  font-weight: 600;
  margin: 20px 0 10px 0;
  scroll-margin-top: 20px;
  color: #444;
  position: relative;
}

/* 标题锚点链接样式 */
.markdown-viewer :deep(.anchor-link) {
  margin-left: 8px;
  text-decoration: none;
  color: #4f46e5;
  opacity: 0.35;
  transition: opacity 0.2s;
  font-weight: 400;
  font-size: 0.8em;
  cursor: pointer;
  vertical-align: baseline;
}

.markdown-viewer :deep(.heading-anchor:hover .anchor-link) {
  opacity: 1;
}

.markdown-viewer :deep(.anchor-link:hover) {
  text-decoration: none;
  opacity: 1;
}

.markdown-viewer :deep(p) {
  margin: 12px 0;
  line-height: 1.8;
  color: #333;
}

.markdown-viewer :deep(ul),
.markdown-viewer :deep(ol) {
  margin: 12px 0;
  padding-left: 24px;
}

.markdown-viewer :deep(li) {
  margin: 8px 0;
  line-height: 1.6;
}

.markdown-viewer :deep(code) {
  background: #f5f5f5;
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'Monaco', 'Consolas', monospace;
  font-size: 14px;
}

.markdown-viewer :deep(pre) {
  background: #f8f9fa;
  padding: 16px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 16px 0;
  max-width: 100%;
  box-sizing: border-box;
}

.markdown-viewer :deep(pre code) {
  background: none;
  padding: 0;
  white-space: pre;
  word-break: normal;
  display: block;
  min-width: max-content;
}

.markdown-viewer :deep(blockquote) {
  border-left: 4px solid #4f46e5;
  padding-left: 16px;
  margin: 16px 0;
  color: #666;
}

.markdown-viewer :deep(th),
.markdown-viewer :deep(td) {
  border: 1px solid #e0e0e0;
  padding: 12px;
  text-align: left;
  word-break: break-word;
  overflow-wrap: break-word;
}

.markdown-viewer :deep(th) {
  background: #f8f9fa;
  font-weight: 600;
}

.markdown-viewer :deep(.mermaid-diagram) {
  text-align: center;
  margin: 24px 0;
}

.markdown-viewer :deep(.mermaid-diagram svg) {
  max-width: 100%;
}

.markdown-viewer :deep(a) {
  color: #4f46e5;
  text-decoration: none;
}

.markdown-viewer :deep(a:hover) {
  text-decoration: underline;
}

/* 图片自适应 */
.markdown-viewer :deep(img) {
  max-width: 100% !important;
  height: auto !important;
  display: block;
  margin: 16px 0;
}

/* 表格容器 */
.table-scroll {
  overflow-x: auto;
  margin: 16px 0;
  max-width: 100%;
  -webkit-overflow-scrolling: touch;
}

.markdown-viewer :deep(.table-scroll table) {
  width: 100%;
  border-collapse: collapse;
  table-layout: auto;
}

/* 移动端文档切换器（桌面端隐藏） */
.mobile-doc-switcher {
  display: none;
  padding: 12px;
  background: white;
  border-bottom: 1px solid #e8e8e8;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.mobile-doc-switcher :deep(.t-radio-group) {
  flex-wrap: nowrap;
  width: max-content;
}

/* 响应式 */
@media (max-width: 1024px) {
  .toc-sidebar {
    display: none;
  }

  .toc-floating-btn {
    display: none;
  }

  .mobile-doc-switcher {
    display: block;
  }
}

@media (max-width: 768px) {
  .markdown-container {
    gap: 0;
    max-width: 100%;
  }

  .markdown-viewer {
    padding: 16px 12px;
    border-radius: 0;
  }

  .markdown-viewer :deep(h1) {
    font-size: 22px;
    margin: 0 0 16px 0;
    padding-bottom: 12px;
  }

  .markdown-viewer :deep(h2) {
    font-size: 18px;
    margin: 24px 0 12px 0;
  }

  .markdown-viewer :deep(h3) {
    font-size: 16px;
    margin: 20px 0 10px 0;
  }

  .markdown-viewer :deep(p) {
    margin: 10px 0;
    line-height: 1.7;
  }

  .markdown-viewer :deep(pre) {
    padding: 12px;
    font-size: 13px;
  }

  .markdown-viewer :deep(th),
  .markdown-viewer :deep(td) {
    padding: 8px;
    font-size: 13px;
  }
}

/* 内容容器 */
.markdown-content-wrapper {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* 复制按钮 */
.copy-btn-wrapper {
  position: absolute;
  top: 16px;
  right: 16px;
  z-index: 10;
}

.copy-btn {
  background: rgba(255, 255, 255, 0.8);
  border-radius: 6px;
  color: #666;
  padding: 8px;
}

.copy-btn:hover {
  background: rgba(255, 255, 255, 1);
  color: #4f46e5;
}

/* 思维导图激活状态 */
.copy-btn.mindmap-active {
  background: rgba(79, 70, 229, 0.1);
  color: #4f46e5;
}

/* 思维导图容器 */
.mindmap-container {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: white;
  border-radius: 8px;
}

.mindmap-svg {
  width: 100%;
  height: 100%;
  min-height: 500px;
}

/* 思维导图中的 mermaid 图表 */
.mindmap-container :deep(.mermaid-diagram) {
  max-width: 400px;
  overflow: hidden;
}

.mindmap-container :deep(.mermaid-diagram svg) {
  max-width: 100%;
  height: auto;
}
</style>
