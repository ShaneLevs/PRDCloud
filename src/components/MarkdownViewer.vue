<template>
  <div class="markdown-container" :class="{ 'toc-collapsed': !isTocExpanded }">
    <!-- 目录侧边栏 -->
    <aside class="toc-sidebar" v-if="showSidebar" v-show="isTocExpanded" :class="{ 'floating': isSplitMode }">
      <!-- 文档切换器 -->
      <div v-if="docList.length > 1" class="doc-switcher">
        <div class="doc-switcher-title">文档选择</div>
        <div class="doc-tabs">
          <button
            v-for="(doc, index) in docList"
            :key="index"
            class="doc-tab"
            :class="{ active: localDocIndex === index }"
            @click="localDocIndex = index; onDocChange(index)"
            :title="doc.name"
          >
            {{ doc.name }}
          </button>
        </div>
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
      <!-- 复制按钮 -->
      <div class="copy-btn-wrapper" v-if="content">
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
      <div ref="contentRef" class="markdown-viewer" v-html="renderedContent"></div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue';
import { marked } from 'marked';
import mermaid from 'mermaid';
import { ChevronUpIcon, ChevronDownIcon, FileCopyIcon, CheckCircleIcon } from 'tdesign-icons-vue-next';
import { MessagePlugin } from 'tdesign-vue-next';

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
  }
});

const emit = defineEmits(['update:modelValue', 'change']);

const contentRef = ref(null);
const copied = ref(false);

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
const toc = ref([]);
const isTocExpanded = ref(true);
const STORAGE_KEY = 'markdown-viewer-toc-expanded';

// 监听视图模式变化，在并排查看模式下自动收缩目录
const isSplitMode = computed(() => props.viewMode === 'split');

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

// 为标题添加 id（支持 h1-h4）
function addHeadingIds(html) {
  let idx = 0;
  return html.replace(/<h([1-4])>([^<]+)<\/h[1-4]>/g, (match, level, text) => {
    const id = `heading-${idx++}`;
    return `<h${level} id="${id}">${text}</h${level}>`;
  });
}

const renderedContent = computed(() => {
  const html = marked.parse(props.content || '');
  return addHeadingIds(html);
});

// 滚动到指定标题
function scrollToHeading(id) {
  // 使用 contentRef 查找元素，确保在正确的容器内
  const element = contentRef.value?.querySelector(`#${id}`) || document.getElementById(id);
  if (element) {
    // 找到滚动容器（doc-panel）
    const scrollContainer = contentRef.value?.closest('.doc-panel') || document.querySelector('.doc-panel');
    if (scrollContainer) {
      // 计算元素相对于滚动容器的位置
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
  min-height: 100%;
  position: relative;
  transition: gap 0.3s ease;
}

/* 目录收起状态 */
.markdown-container.toc-collapsed {
  gap: 0;
}

.toc-sidebar {
  width: 280px;
  flex-shrink: 0;
  position: sticky;
  top: 20px;
  height: fit-content;
  max-height: calc(100vh - 100px);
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

.doc-tabs {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.doc-tab {
  padding: 8px 12px;
  font-size: 13px;
  color: #333;
  background: transparent;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  cursor: pointer;
  text-align: left;
  transition: all 0.2s;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.doc-tab:hover {
  background: #f0f0f0;
  border-color: #ccc;
}

.doc-tab.active {
  background: #4f46e5;
  color: white;
  border-color: #4f46e5;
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
  padding: 32px;
  background: white;
  border-radius: 8px;
  min-height: 100%;
  transition: all 0.3s ease;
  max-width: 100%;
  overflow-x: hidden;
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
}

.markdown-viewer :deep(h2) {
  font-size: 22px;
  font-weight: 600;
  margin: 32px 0 16px 0;
  scroll-margin-top: 20px;
}

.markdown-viewer :deep(h3) {
  font-size: 18px;
  font-weight: 600;
  margin: 24px 0 12px 0;
  scroll-margin-top: 20px;
}

.markdown-viewer :deep(h4) {
  font-size: 16px;
  font-weight: 600;
  margin: 20px 0 10px 0;
  scroll-margin-top: 20px;
  color: #444;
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
}

.markdown-viewer :deep(pre code) {
  background: none;
  padding: 0;
}

.markdown-viewer :deep(blockquote) {
  border-left: 4px solid #4f46e5;
  padding-left: 16px;
  margin: 16px 0;
  color: #666;
}

.markdown-viewer :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 16px 0;
}

.markdown-viewer :deep(th),
.markdown-viewer :deep(td) {
  border: 1px solid #e0e0e0;
  padding: 12px;
  text-align: left;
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

/* 表格容器支持横向滚动 */
.table-wrapper {
  overflow-x: auto;
  margin: 16px 0;
}

.markdown-viewer :deep(table) {
  width: 100%;
  border-collapse: collapse;
  min-width: 100%;
}

/* 响应式 */
@media (max-width: 1024px) {
  .toc-sidebar {
    display: none;
  }

  .toc-floating-btn {
    display: none;
  }
}

/* 内容容器 */
.markdown-content-wrapper {
  position: relative;
  flex: 1;
  min-height: 100%;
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
</style>
