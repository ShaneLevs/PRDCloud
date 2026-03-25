<template>
  <div class="markdown-container" :class="{ 'toc-collapsed': !isTocExpanded }">
    <!-- 目录侧边栏 -->
    <aside class="toc-sidebar" v-if="showSidebar" v-show="isTocExpanded">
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
          <el-button
            class="toc-toggle-btn"
            type="text"
            size="small"
            @click="toggleToc"
            title="收起目录"
          >
            <el-icon><Fold /></el-icon>
          </el-button>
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
      <el-icon><Expand /></el-icon>
    </div>

    <!-- 内容区域 -->
    <div ref="contentRef" class="markdown-viewer" v-html="renderedContent"></div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue';
import { marked } from 'marked';
import mermaid from 'mermaid';
import { Fold, Expand } from '@element-plus/icons-vue';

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
  }
});

const emit = defineEmits(['update:modelValue', 'change']);

const contentRef = ref(null);
const toc = ref([]);
const isTocExpanded = ref(true);
const STORAGE_KEY = 'markdown-viewer-toc-expanded';

// 本地文档索引
const localDocIndex = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
});

// 是否显示侧边栏（有目录或有多个文档）
const showSidebar = computed(() => {
  return toc.value.length > 0 || props.docList.length > 1;
});

// 从 localStorage 读取用户偏好
onMounted(() => {
  const savedState = localStorage.getItem(STORAGE_KEY);
  if (savedState !== null) {
    isTocExpanded.value = savedState === 'true';
  }
});

// 切换目录展开/收起状态
function toggleToc() {
  isTocExpanded.value = !isTocExpanded.value;
  localStorage.setItem(STORAGE_KEY, isTocExpanded.value.toString());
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
function extractToc(content) {
  const headings = [];
  const lines = content.split('\n');
  let inCodeBlock = false;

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
      const id = text.toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-');
      headings.push({ level, text, id });
    }
  }

  return headings;
}

// 为标题添加 id（支持 h1-h4）
function addHeadingIds(html) {
  let idCounter = {};
  return html.replace(/<h([1-4])>([^<]+)<\/h[1-4]>/g, (match, level, text) => {
    let baseId = text.toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-');
    // 处理重复 id
    if (idCounter[baseId]) {
      idCounter[baseId]++;
      baseId = `${baseId}-${idCounter[baseId]}`;
    } else {
      idCounter[baseId] = 1;
    }
    return `<h${level} id="${baseId}">${text}</h${level}>`;
  });
}

const renderedContent = computed(() => {
  const html = marked.parse(props.content || '');
  return addHeadingIds(html);
});

// 滚动到指定标题
function scrollToHeading(id) {
  const element = document.getElementById(id);
  if (element) {
    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  width: 220px;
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

/* 目录收起时的隐藏状态 */
.toc-sidebar[v-show="false"] {
  opacity: 0;
  transform: translateX(-20px);
  margin-right: -220px;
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
</style>
