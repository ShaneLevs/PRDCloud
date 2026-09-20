<template>
  <div class="markdown-container" :class="{ 'toc-collapsed': !isTocExpanded }">
    <!-- 目录侧边栏 -->
    <aside ref="tocSidebarRef" class="toc-sidebar" v-if="showSidebar" v-show="isTocExpanded" :class="{ 'floating': isSplitMode }">
      <!-- 目录标题（带收起按钮） -->
      <div class="toc-header">
        <span class="toc-title">目录</span>
        <t-button
          class="toc-collapse-btn"
          variant="text"
          size="small"
          @click="toggleToc"
        >
          收起
        </t-button>
      </div>
      <!-- 文档切换器（层级树形列表） -->
      <div v-if="docList.length > 1" class="doc-switcher">
        <div class="doc-switcher-title">文档选择</div>
        <div class="doc-tree">
          <div
            v-for="row in treeRows"
            :key="row.path"
            class="doc-tree-row"
            :class="[
              'doc-tree-' + row.kind,
              { 'is-active': row.kind === 'file' && row.docIndex === localDocIndex }
            ]"
            :style="{ paddingLeft: (10 + row.depth * 16) + 'px' }"
            :title="row.name"
            @click="row.kind === 'folder' ? toggleFolder(row.path) : selectDoc(row.docIndex)"
          >
            <template v-if="row.kind === 'folder'">
              <ChevronRightIcon class="doc-tree-arrow" :class="{ 'is-expanded': row.expanded }" />
              <FolderFilledIcon class="doc-tree-icon doc-tree-icon-folder" />
              <span class="doc-tree-name">{{ row.name }}</span>
            </template>
            <template v-else>
              <FileMarkdownIcon class="doc-tree-icon doc-tree-icon-file" />
              <span class="doc-tree-name">{{ row.name }}</span>
            </template>
          </div>
        </div>
      </div>
      <!-- 目录导航 -->
      <template v-if="toc.length > 0">
        <nav class="toc-nav">
          <div
            v-for="item in toc"
            :key="item.id"
            class="toc-item"
            :class="`toc-level-${item.level}`"
          >
            <span class="toc-item-text" @click="scrollToHeading(item.id)">{{ item.text }}</span>
            <span class="toc-item-anchor" @click.stop="copyHeadingLink(item.id)" title="复制链接">#</span>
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
        <t-tooltip content="刷新文档" placement="top">
          <t-button
            class="copy-btn"
            variant="text"
            @click="emit('refresh')"
          >
            <template #icon>
              <RefreshIcon />
            </template>
          </t-button>
        </t-tooltip>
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
      <!-- Markdown 内容 - 使用 TDesign ChatMarkdown 组件 -->
      <div ref="contentRef" class="markdown-viewer" v-show="!isMindmapView">
        <ChatMarkdown
          v-if="content"
          :key="modelValue"
          :content="content"
          :options="cherryOptions"
          class="chat-markdown-content"
        />
        <div v-else class="empty-content">暂无内容</div>
      </div>
      <!-- 思维导图视图 -->
      <div v-show="isMindmapView" class="mindmap-container">
        <svg ref="mindmapSvgRef" class="mindmap-svg"></svg>
      </div>
    </div>

    <!-- 图片灯箱 -->
    <Teleport to="body">
      <div
        v-if="lightboxVisible"
        class="image-lightbox-overlay"
        @click="closeLightbox"
      >
        <div class="image-lightbox-close" @click="closeLightbox">✕</div>
        <img :src="lightboxSrc" class="image-lightbox-img" @click.stop />
      </div>
    </Teleport>

    <!-- Mermaid 图表放大查看弹窗 -->
    <Teleport to="body">
      <div
        v-if="mermaidViewerVisible"
        class="mermaid-viewer-overlay"
        @click.self="closeMermaidViewer"
      >
        <div class="mermaid-viewer-toolbar">
          <span class="mermaid-viewer-title">Mermaid 图表</span>
          <div class="mermaid-viewer-actions">
            <button class="mermaid-viewer-btn" @click="resetMermaidViewer" title="重置">↺</button>
            <button class="mermaid-viewer-btn" @click="closeMermaidViewer" title="关闭">✕</button>
          </div>
        </div>
        <div
          ref="mermaidViewerContainerRef"
          class="mermaid-viewer-canvas"
          @wheel.prevent="onMermaidWheel"
          @mousedown.left="onMermaidDragStart"
        >
          <div
            class="mermaid-viewer-content"
            :style="mermaidViewerTransformStyle"
            v-html="mermaidViewerSvg"
          ></div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted, createVNode, render } from 'vue';
import { ChatMarkdown } from '@tdesign-vue-next/chat';
import { ChevronDownIcon, ChevronRightIcon, FileCopyIcon, CheckCircleIcon, LinkIcon, FolderFilledIcon, FileMarkdownIcon, JumpIcon, RefreshIcon } from 'tdesign-icons-vue-next';
import { MessagePlugin } from 'tdesign-vue-next';
import { Transformer } from 'markmap-lib';
import { Markmap } from 'markmap-view';

// ============================================================
// Mermaid 插件注册
// ============================================================
import mermaidPlugin from 'cherry-markdown/dist/addons/cherry-code-block-mermaid-plugin.esm.js';

if (window.Cherry?.config?.defaults && mermaidPlugin?.install) {
  mermaidPlugin.install(window.Cherry.config.defaults, {
    mermaid: window.mermaid,
    mermaidAPI: window.mermaid,
    mermaidCanvasAppendDom: document.body
  });
}

// ============================================================
// highlight.js — 自定义代码块语法高亮
// ============================================================
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

hljs.registerLanguage('bash', bash);
hljs.registerLanguage('css', css);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('json', json);
hljs.registerLanguage('python', python);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('yaml', yaml);

const props = defineProps({
  content: {
    type: String,
    default: ''
  },
  docList: {
    type: Array,
    default: () => []
  },
  docTree: {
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
  },
  prototypeFiles: {
    type: Array,
    default: () => []
  }
});

const emit = defineEmits(['update:modelValue', 'change', 'jumpToPrototype', 'refresh']);

const contentRef = ref(null);
const tocSidebarRef = ref(null);
let scrollTimer = null;

/**
 * 自定义代码块渲染器
 * 使用 highlight.js 进行语法高亮，提供复制按钮、语言标签
 */
/** HTML 转义（把源码安全放进 <code>） */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** HTML 代码块 → 直接渲染预览（自动为预览视图），高度自适应，可切换源码 */
function htmlPreviewRenderer(code, sign) {
  const blockId = `hp-${sign.slice(0, 8)}`;
  return `
    <div class="prd-html-preview" data-block="${blockId}" style="margin:16px 0;border:1px solid #e1e4e8;border-radius:8px;overflow:hidden;">
      <div class="prd-html-preview-bar" style="display:flex;justify-content:space-between;align-items:center;padding:8px 16px;background:#f6f8fa;border-bottom:1px solid #e1e4e8;">
        <span style="font-weight:600;font-size:12px;color:#57606a;">HTML 预览</span>
        <button class="prd-html-toggle" data-block="${blockId}" style="background:none;border:1px solid #d0d7de;border-radius:6px;padding:2px 10px;font-size:12px;color:#57606a;cursor:pointer;font-family:inherit;">查看源码</button>
      </div>
      <div class="prd-html-preview-body" data-block="${blockId}" style="background:#fff;"></div>
      <pre class="prd-html-source" data-block="${blockId}" style="display:none;margin:0;padding:16px;overflow:auto;background:#fff;max-height:320px;"><code style="font-family:'Consolas','Monaco','Menlo',monospace;font-size:13px;color:#24292f;white-space:pre-wrap;word-break:break-word;">${escapeHtml(code)}</code></pre>
    </div>`;
}

function customCodeBlockRenderer(code, sign, cherry, lang) {
  // HTML 代码块：直接渲染预览（自动为预览视图），高度自适应
  if (lang === 'html') {
    return htmlPreviewRenderer(code, sign);
  }

  // 高亮代码
  let highlighted = '';
  try {
    if (lang && hljs.getLanguage(lang)) {
      highlighted = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } else {
      highlighted = hljs.highlightAuto(code).value;
    }
  } catch (e) {
    highlighted = code
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  const blockId = `cb-${sign.slice(0, 8)}`;
  const langLabel = lang || 'text';

  return `
    <div class="hljs-code-block" style="margin:16px 0;border-radius:8px;overflow:hidden;border:1px solid #e1e4e8;font-family:'Consolas','Monaco','Menlo','Courier New',monospace;font-size:13px;">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 16px;background:#f6f8fa;border-bottom:1px solid #e1e4e8;">
        <span style="font-weight:600;font-size:12px;color:#57606a;letter-spacing:0.5px;">${langLabel.toUpperCase()}</span>
        <button class="hljs-copy-btn" style="background:none;border:1px solid #d0d7de;border-radius:6px;padding:2px 10px;font-size:12px;color:#57606a;cursor:pointer;font-family:inherit;line-height:1.6;">复制</button>
      </div>
      <pre style="margin:0;background:#fff;overflow-x:auto;white-space:pre-wrap;word-wrap:break-word;"><code id="${blockId}" class="hljs language-${langLabel}" style="display:block;padding:16px;color:#24292f;background:#fff;line-height:1.6;tab-size:4;white-space:pre-wrap;word-break:break-word;">${highlighted}</code></pre>
      <style>
        .hljs{color:#24292f;background:#fff}
        .hljs-comment,.hljs-quote{color:#6a737d;font-style:italic}
        .hljs-keyword,.hljs-selector-tag,.hljs-addition{color:#d73a49}
        .hljs-number,.hljs-string,.hljs-meta .hljs-meta-string,.hljs-literal,.hljs-doctag,.hljs-regexp{color:#005cc5}
        .hljs-title,.hljs-section,.hljs-name,.hljs-selector-id,.hljs-selector-class{color:#6f42c1}
        .hljs-attribute,.hljs-attr,.hljs-variable,.hljs-template-variable,.hljs-class .hljs-title,.hljs-type{color:#e36209}
        .hljs-symbol,.hljs-bullet,.hljs-link,.hljs-subst,.hljs-meta{color:#6f42c1}
        .hljs-deletion{color:#d73a49}
        .hljs-built_in,.hljs-params{color:#6f42c1}
        .hljs-string{color:#032f62}
        .hljs-emphasis{font-style:italic}
        .hljs-strong{font-weight:bold}
      </style>
    </div>
  `;
}

/**
 * 为自定义代码块绑定复制按钮事件
 * ChatMarkdown 使用 Shadow DOM，需要直接在 shadowRoot 上监听
 */
function bindCopyButtons() {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) return;

  // 兼容 clipboard 不可用时的 textarea fallback
  const copyText = (text) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); return true; }
    catch (e) { return false; }
    finally { document.body.removeChild(ta); }
  };

  const buttons = tchat.shadowRoot.querySelectorAll('.hljs-copy-btn');
  buttons.forEach(btn => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      const wrapper = btn.closest('.hljs-code-block');
      const codeEl = wrapper?.querySelector('code');
      const codeText = codeEl?.textContent || '';

      const showSuccess = () => {
        btn.textContent = '已复制';
        btn.style.color = '#2da44e';
        setTimeout(() => {
          btn.textContent = '复制';
          btn.style.color = '#57606a';
        }, 2000);
      };

      if (navigator.clipboard) {
        navigator.clipboard.writeText(codeText).then(showSuccess).catch(() => {
          copyText(codeText);
          showSuccess();
        });
      } else {
        copyText(codeText);
        showSuccess();
      }
    });
  });
}

/**
 * 为 Mermaid 图表添加包装器和“放大查看”按钮
 * 同时移除插件强制添加的 max-width:100%，让宽图以自然尺寸渲染
 */
function wrapMermaidDiagrams() {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) return;

  const cherryRoot = tchat.shadowRoot.querySelector('.cherry');
  if (!cherryRoot) return;

  // 向 Shadow DOM 注入 mermaid 相关样式（确保样式能穿透 shadow boundary）
  if (!tchat.shadowRoot.getElementById('mermaid-viewer-styles')) {
    const styleEl = document.createElement('style');
    styleEl.id = 'mermaid-viewer-styles';
    styleEl.textContent = `
      .mermaid-block {
        margin: 16px 0;
        border: 1px solid #e1e4e8;
        border-radius: 8px;
        position: relative;
      }
      .mermaid-block-body {
        background: #fff;
        overflow: auto;
        padding: 16px;
        text-align: center;
      }
      .mermaid-block-body svg {
        max-width: 100%;
        height: auto;
      }
      .mermaid-expand-btn {
        position: absolute;
        top: 12px;
        right: 12px;
        width: 36px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #fff;
        border: none;
        border-radius: 50%;
        padding: 0;
        margin: 0;
        cursor: pointer;
        color: #666;
        box-shadow: 0 2px 8px rgba(0,0,0,0.12), 0 1px 3px rgba(0,0,0,0.08);
        transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
        opacity: 0;
        transform: scale(0.8);
        z-index: 5;
        appearance: none;
        -webkit-appearance: none;
        outline: none;
        line-height: 0;
        font-size: 0;
      }
      .mermaid-block:hover .mermaid-expand-btn {
        opacity: 1;
        transform: scale(1);
      }
      .mermaid-expand-btn:hover {
        color: #fff;
        background: #4f46e5;
        box-shadow: 0 4px 14px rgba(79,70,229,0.4);
        transform: scale(1.1);
      }
      .mermaid-expand-btn:active {
        transform: scale(0.95);
      }
    `;
    tchat.shadowRoot.appendChild(styleEl);
  }

  // Mermaid 渲染后的 SVG 带有 aria-roledescription 属性
  const svgs = cherryRoot.querySelectorAll('svg[aria-roledescription]');

  svgs.forEach(svg => {
    // 跳过已处理的
    if (svg.closest('.mermaid-block')) return;

    let container = svg.parentElement;
    if (!container || container === cherryRoot) return;
    if (container.tagName !== 'FIGURE') {
      const parent = container;
      if (parent === cherryRoot) return;
      container = parent;
    }

    const originalParent = container.parentElement;
    if (!originalParent) return;

    // 创建 mermaid-block 包装器（无 header，简洁样式）
    const wrapper = document.createElement('div');
    wrapper.className = 'mermaid-block';

    // 内容主体
    const body = document.createElement('div');
    body.className = 'mermaid-block-body';

    // 放大查看浮动按钮
    const expandBtn = document.createElement('button');
    expandBtn.className = 'mermaid-expand-btn';
    expandBtn.title = '放大查看';
    expandBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"></path><path d="M21 8V5a2 2 0 0 0-2-2h-3"></path><path d="M3 16v3a2 2 0 0 0 2 2h3"></path><path d="M16 21h3a2 2 0 0 0 2-2v-3"></path></svg>`;

    wrapper.appendChild(body);
    wrapper.appendChild(expandBtn);
    originalParent.replaceChild(wrapper, container);
    body.appendChild(container);

    // SVG 适配容器宽度，不触发横向滚动，放大查看时看原图
    const svgEl = body.querySelector('svg[aria-roledescription]');
    if (svgEl) {
      svgEl.style.maxWidth = '100%';
      svgEl.style.height = 'auto';
    }

    // 点击放大查看
    expandBtn.addEventListener('click', () => {
      const svgClone = body.querySelector('svg[aria-roledescription]');
      if (svgClone) {
        openMermaidViewer(svgClone.outerHTML);
      }
    });
  });
}

const copied = ref(false);

// 图片灯箱
const lightboxVisible = ref(false);
const lightboxSrc = ref('');

function openLightbox(src) {
  lightboxSrc.value = src;
  lightboxVisible.value = true;
}

function closeLightbox() {
  lightboxVisible.value = false;
  lightboxSrc.value = '';
}

/**
 * 为 Shadow DOM 中的图片绑定点击放大事件
 */
function setupImageLightbox() {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) return;

  const imgs = tchat.shadowRoot.querySelectorAll('img');
  imgs.forEach(img => {
    if (img.dataset.lightboxBound) return;
    img.dataset.lightboxBound = '1';
    img.style.cursor = 'pointer';
    img.addEventListener('click', () => {
      openLightbox(img.src);
    });
  });
}

/**
 * href 里的非 ASCII 字符（中文文件名、空格等）会被 cherry-markdown 百分号编码：
 * `[首页](首页.html#a)` 渲染成 href="%E9%A6%96%E9%A1%B5.html#a"。
 * 直接与磁盘文件名比较必然不命中，故两侧统一解码后再比。
 */
function decodeUrlPart(str) {
  if (!str) return '';
  try {
    return decodeURIComponent(str);
  } catch (e) {
    return str; // 非法编码串（含裸 % 等）原样返回
  }
}

/**
 * 解析文档内可能的“原型联动链接”（href 形如 “原型文件名.html#标识符”）。
 * 仅当 path basename 命中当前需求的 prototypeFiles 时才视为联动链接，
 * 否则返回 null，保持普通链接行为。
 */
function parsePrdLink(href, prototypeFiles) {
  if (!href || href.indexOf('#') === -1) return null;
  const hashIdx = href.indexOf('#');
  const hrefPath = href.slice(0, hashIdx);
  const fragment = href.slice(hashIdx + 1);
  const base = decodeUrlPart(hrefPath.split('/').pop()); // basename（解码后）

  const hit = (prototypeFiles || []).find(f => {
    const name = decodeUrlPart(f?.name || '');
    const fpath = decodeUrlPart(f?.path || '');
    return name === base || fpath.endsWith('/' + base);
  });
  if (!hit) return null;

  let target;
  try {
    target = decodeURIComponent(fragment);
  } catch (e) {
    target = fragment;
  }
  return { file: hit.path || hit.name, target };
}

/**
 * 向 ChatMarkdown shadow DOM 注入文档侧样式（shadow root 无法被 scoped :deep 穿透）。
 * 包括：标题高亮/原型联动链接样式、图片尺寸约束。
 * shadowRoot 在切换文档时会重建，因此每次内容变化需重新注入。
 */
function injectPrdDocStyle() {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) return;
  if (tchat.shadowRoot.getElementById('prd-doc-styles')) return;
  const styleEl = document.createElement('style');
  styleEl.id = 'prd-doc-styles';
  styleEl.textContent = `
    .prd-doc-flash { animation: prd-doc-flash 1.5s ease 2; border-radius: 3px; }
    @keyframes prd-doc-flash {
      0%, 100% { background: transparent; }
      50% { background: rgba(79,70,229,.25); }
    }
    a.prd-doc-flash { outline: 1px solid rgba(79,70,229,.6) !important; outline-offset: 2px; }

    /* 原型联动链接：tag / 按钮样式（圆角矩形 + TDesign 跳转图标） */
    a.prd-link {
      display: inline-flex;
      align-items: center;
      padding: 1px 12px !important;
      border-radius: 6px;
      background: #2e59a7;
      color: #fff !important;
      font-size: .92em;
      line-height: 1.8;
      white-space: nowrap;
      vertical-align: baseline;
      text-decoration: none !important;
      transition: background .2s;
    }
    a.prd-link:hover {
      background: #275091;
      text-decoration: none !important;
    }
    a.prd-link svg {
      width: 1em;
      height: 1em;
      margin-right: 4px;
      flex-shrink: 0;
    }

    /* 图片尺寸约束：
       1) 未手动指定尺寸：最大宽度 50%（超出自动缩放）、最小宽度 200px
          （容器内容区更窄时用 min(200px, 100%) 兜底为 100%，避免横向溢出）
       2) 手动指定尺寸（cherry =WxH / {width=..} 语法会输出 width/height 属性，
          或 <img style="width:.."> 内联样式）：按指定尺寸展示，仅兜底 100% 容器宽防横向溢出 */
    .t-chat__text__markdown img:not([width]):not([style*="width"]),
    .cherry img:not([width]):not([style*="width"]) {
      max-width: 50% !important;
      min-width: min(200px, 100%) !important;
      width: auto !important;
      height: auto !important;
      margin: 16px 0;
      cursor: pointer;
      border-radius: 4px;
      transition: transform 0.2s ease;
    }
    .t-chat__text__markdown img[width],
    .cherry img[width],
    .t-chat__text__markdown img[style*="width"],
    .cherry img[style*="width"] {
      max-width: 100% !important;
      margin: 16px 0;
      cursor: pointer;
      border-radius: 4px;
    }
    .t-chat__text__markdown img:hover,
    .cherry img:hover {
      transform: scale(1.02);
    }
  `;
  tchat.shadowRoot.appendChild(styleEl);
}

/**
 * 给 shadow DOM 中的联动链接加 .prd-link 类（tag/按钮样式），样式统一。
 * 指向原型中不存在文件的链接同样渲染为 tag，但记录缺失标记（点击时提示）。
 */
let prdLinkIconSvg = '';

/** 渲染一次 TDesign 跳转图标，取内联 SVG（插入 shadow DOM 内的链接中使用） */
function getPrdLinkIconSvg() {
  if (prdLinkIconSvg) return prdLinkIconSvg;
  try {
    const container = document.createElement('div');
    render(createVNode(JumpIcon), container);
    prdLinkIconSvg = container.innerHTML;
  } catch (e) {
    prdLinkIconSvg = '';
  }
  return prdLinkIconSvg;
}

function markPrdLinks() {
  const cherryRoot = getCherryRoot();
  if (!cherryRoot) return;
  injectPrdDocStyle();
  const files = props.prototypeFiles || [];
  const iconSvg = getPrdLinkIconSvg();
  cherryRoot.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href') || '';
    const fidx = href.indexOf('#');
    if (fidx <= 0) return; // 无 # 或内部锚点（#标题）不处理
    const base = decodeUrlPart(href.slice(0, fidx).split('/').pop());
    if (!base.toLowerCase().endsWith('.html')) return; // 非原型链接
    // 统一渲染为联动 tag 样式（含跳转图标）
    a.classList.add('prd-link');
    if (iconSvg && !a.querySelector('svg')) {
      a.insertAdjacentHTML('afterbegin', iconSvg);
    }
    // 指向不存在的原型文件：仅记录缺失标记，点击时提示
    const hit = files.some(f =>
      decodeUrlPart(f.name) === base || decodeUrlPart(f.path || '').endsWith('/' + base)
    );
    if (!hit) {
      a.dataset.prdMissing = '1';
      a.title = `未找到原型文件：${base}`;
    } else if (a.dataset.prdMissing) {
      // 原型文件后来才出现在列表里（首次渲染时 prototypeFiles 尚未到达）：撤销缺失标记
      delete a.dataset.prdMissing;
      if ((a.getAttribute('title') || '').startsWith('未找到原型文件：')) a.removeAttribute('title');
    }
  });
}

/**
 * 在 ChatMarkdown shadow DOM 上做点击委托，拦截原型联动链接。
 * shadowRoot 在切换文档时会重建（web component 重新挂载），故每次内容变化都需重新绑定；
 * 用 __prdBound 标记防止对同一 shadowRoot 重复绑定。
 */
function bindPrdLinks() {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) return;
  if (tchat.shadowRoot.__prdBound) return;
  tchat.shadowRoot.__prdBound = true;

  injectPrdDocStyle();
  markPrdLinks();

  tchat.shadowRoot.addEventListener('click', (e) => {
    const path = (typeof e.composedPath === 'function' && e.composedPath()) || [];
    const link = path.find(n => n?.tagName === 'A' && typeof n.getAttribute === 'function' && n.getAttribute('href'));
    if (!link) return;
    const parsed = parsePrdLink(link.getAttribute('href'), props.prototypeFiles);
    if (parsed) {
      e.preventDefault();
      emit('jumpToPrototype', parsed);
      return;
    }
    // 指向不存在原型文件的链接：样式统一，但点击时提示（避免跳 404）
    if (link.dataset?.prdMissing) {
      e.preventDefault();
      const name = decodeUrlPart(link.getAttribute('href').split('#')[0].split('/').pop());
      MessagePlugin.warning(`未找到原型文件：${name}`);
    }
  });
}

/** 注入预览 iframe 内部的自动高度脚本（观察自身尺寸变化，向父页面上报高度） */
const PRD_HTML_HEIGHT_SCRIPT = [
  '(function(){',
  'function send(){var h=0;try{h=document.documentElement.scrollHeight||document.body.scrollHeight||0;}catch(e){}',
  'try{if(h>0)parent.postMessage({type:"prd-html-height",height:h},"*");}catch(e){}}',
  'send();',
  'if(typeof ResizeObserver!=="undefined"){try{new ResizeObserver(send).observe(document.documentElement);}catch(e){}}',
  'var n=0,t=setInterval(function(){send();if(++n>=20)clearInterval(t);},400);',
  '})();'
].join('\n');

/** 已创建的 HTML 预览 iframe（shadow DOM 内 document 查询不到，需手动跟踪） */
const htmlPreviewFrames = new Set();

/** 父页面接收 iframe 上报的高度并应用（自适应高度） */
function onPrdHtmlHeightMessage(e) {
  const d = e.data;
  if (!d || d.type !== 'prd-html-height' || typeof d.height !== 'number' || d.height <= 0) return;
  htmlPreviewFrames.forEach((iframe) => {
    try {
      if (iframe.isConnected && iframe.contentWindow === e.source) {
        iframe.style.height = d.height + 'px';
      }
    } catch (err) { /* 忽略 */ }
  });
}

/** 为 HTML 代码块的预览容器创建自适应 iframe + 源码切换 */
function setupHtmlPreviews() {
  const cherryRoot = getCherryRoot();
  if (!cherryRoot) return;
  cherryRoot.querySelectorAll('.prd-html-preview').forEach((block) => {
    if (block.dataset.bound) return;
    block.dataset.bound = '1';

    const body = block.querySelector('.prd-html-preview-body');
    const srcCode = block.querySelector('.prd-html-source code');
    const code = srcCode?.textContent || '';

    const iframe = document.createElement('iframe');
    // 与 PrototypeViewer 一致：内部 PRD 内容可信，需同源以注入自适应高度脚本
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    iframe.setAttribute('data-prd-html', '1');
    htmlPreviewFrames.add(iframe);
    iframe.style.cssText = 'width:100%;border:none;display:block;background:#fff;';
    body.appendChild(iframe);
    iframe.srcdoc = code;

    iframe.addEventListener('load', () => {
      try {
        const doc = iframe.contentDocument;
        // 片段类 HTML 默认 body margin 8px，仅在无作者样式时归零
        try {
          if (doc?.defaultView?.getComputedStyle(doc.body)?.margin === '8px') {
            const st = doc.createElement('style');
            st.textContent = 'body{margin:0;}';
            doc.head.appendChild(st);
          }
        } catch (e) { /* 忽略 */ }
        const s = doc.createElement('script');
        s.textContent = PRD_HTML_HEIGHT_SCRIPT;
        (doc.body || doc.documentElement).appendChild(s);
      } catch (e) { /* 忽略 */ }
    });

    // 源码 / 预览切换
    const srcEl = block.querySelector('.prd-html-source');
    const toggle = block.querySelector('.prd-html-toggle');
    toggle?.addEventListener('click', () => {
      const showSource = srcEl.style.display === 'none' || srcEl.style.display === '';
      body.style.display = showSource ? 'none' : 'block';
      srcEl.style.display = showSource ? 'block' : 'none';
      toggle.textContent = showSource ? '返回预览' : '查看源码';
    });
  });
}

// ============================================================
// Mermaid 图表放大查看器（支持滚轮缩放 + 拖动平移）
// ============================================================
const mermaidViewerVisible = ref(false);
const mermaidViewerSvg = ref('');
const mermaidViewerContainerRef = ref(null);
const mermaidViewerState = ref({ scale: 1, x: 0, y: 0 });
let mermaidDragState = null;

const mermaidViewerTransformStyle = computed(() => {
  const { scale, x, y } = mermaidViewerState.value;
  return {
    transform: `translate(${x}px, ${y}px) scale(${scale})`,
    transformOrigin: 'center center'
  };
});

function openMermaidViewer(svgHtml) {
  mermaidViewerSvg.value = svgHtml;
  mermaidViewerState.value = { scale: 1, x: 0, y: 0 };
  mermaidViewerVisible.value = true;
}

function closeMermaidViewer() {
  mermaidViewerVisible.value = false;
  mermaidViewerSvg.value = '';
  mermaidDragState = null;
}

function resetMermaidViewer() {
  mermaidViewerState.value = { scale: 1, x: 0, y: 0 };
}

function onMermaidWheel(e) {
  const delta = e.deltaY > 0 ? -0.1 : 0.1;
  const s = mermaidViewerState.value;
  const newScale = Math.min(Math.max(s.scale + delta, 0.2), 8);
  mermaidViewerState.value = { ...s, scale: newScale };
}

function onMermaidDragStart(e) {
  e.preventDefault();
  mermaidDragState = {
    startX: e.clientX,
    startY: e.clientY,
    origX: mermaidViewerState.value.x,
    origY: mermaidViewerState.value.y
  };
  document.addEventListener('mousemove', onMermaidDragMove);
  document.addEventListener('mouseup', onMermaidDragEnd);
}

function onMermaidDragMove(e) {
  if (!mermaidDragState) return;
  const dx = e.clientX - mermaidDragState.startX;
  const dy = e.clientY - mermaidDragState.startY;
  mermaidViewerState.value = {
    ...mermaidViewerState.value,
    x: mermaidDragState.origX + dx,
    y: mermaidDragState.origY + dy
  };
}

function onMermaidDragEnd() {
  mermaidDragState = null;
  document.removeEventListener('mousemove', onMermaidDragMove);
  document.removeEventListener('mouseup', onMermaidDragEnd);
}

// cherry-markdown 配置
const cherryOptions = computed(() => ({
  engine: {
    syntax: {
      header: {
        anchorStyle: 'none'
      },
      mathBlock: {
        engine: 'katex'
      },
      inlineMath: {
        engine: 'katex'
      },
      codeBlock: {
        expandCode: false,        // 不折叠
        copyCode: false,          // 使用自定义复制按钮
        customRenderer: {
          all: {
            render: customCodeBlockRenderer
          }
        }
      }
    }
  },
  themeSettings: {
    codeBlockTheme: 'one-light'
  }
}));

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

// 在 DOM 中查找并渲染 mermaid 代码块（思维导图视图使用）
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
      const { svg } = await window.mermaid.render(id, graphDefinition);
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

  await nextTick();
  setTimeout(() => {
    renderMermaidInDom();
    setupMermaidObserver();
  }, 100);
}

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
  if (contentMermaidObserver) {
    contentMermaidObserver.disconnect();
    contentMermaidObserver = null;
  }
  if (markmapInstance) {
    markmapInstance.destroy();
    markmapInstance = null;
  }
  // 清理 mermaid 查看器拖动事件
  document.removeEventListener('mousemove', onMermaidDragMove);
  document.removeEventListener('mouseup', onMermaidDragEnd);
  // 清理标题跳转的布局纠正观察器
  if (hashSettleObserver) {
    hashSettleObserver.disconnect();
    hashSettleObserver = null;
  }
  clearTimeout(hashSettleTimer);
  // 清理联动定位的布局纠正观察器
  if (prdSettleObserver) {
    prdSettleObserver.disconnect();
    prdSettleObserver = null;
  }
  clearTimeout(prdSettleTimer);
  // HTML 预览 iframe 高度上报监听
  window.removeEventListener('message', onPrdHtmlHeightMessage);
  removeScrollListeners();
});

// 获取 shadow DOM 中的 cherry-markdown 根元素
function getCherryRoot() {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) return null;
  return tchat.shadowRoot.querySelector('.cherry');
}

/**
 * 清理 shadow DOM 中手动插入的 mermaid-block 包装器
 * 切换文档时调用，防止旧文档的 Mermaid 图表残留在新文档预览中
 */
function cleanupMermaidBlocks() {
  const cherryRoot = getCherryRoot();
  if (!cherryRoot) return;
  const blocks = cherryRoot.querySelectorAll('.mermaid-block');
  blocks.forEach(block => block.remove());
}

// 点击目录中 # 号，复制标题链接
function copyHeadingLink(id) {
  const searchParams = new URLSearchParams(window.location.search);
  searchParams.delete('admin');
  searchParams.set('doc', String(props.modelValue));
  const search = searchParams.toString();
  const url = window.location.origin + encodeURI(window.location.pathname) + '?' + search + `#${id}`;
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
let hashSettleObserver = null;
let hashSettleTimer = null;

function handleHashScroll() {
  const hash = window.location.hash;
  if (!hash) return;
  const id = hash.substring(1);

  nextTick(() => {
    // 等待 web component 渲染完成
    setTimeout(() => {
      scrollToHeading(id);
      settleScrollToHeading(id);
    }, 800);
  });
}

/**
 * 首次滚动后，目标标题上方的内容（图片、Mermaid SVG、字体等）仍可能
 * 异步加载并改变布局高度，把标题"顶"离已滚动到的位置。这就是在开缩放
 * 或非标准分辨率的（通常渲染更慢的）机器上跳转"差一些"的原因。
 *
 * 这里在一段时间窗口内监听正文内容的尺寸变化，一旦布局改变就立即把视图
 * 重新对齐到目标标题，从而与屏幕缩放 / 分辨率 / 渲染速度完全无关。
 */
function settleScrollToHeading(id) {
  // 清理上一次的纠正逻辑，避免叠加
  if (hashSettleObserver) {
    hashSettleObserver.disconnect();
    hashSettleObserver = null;
  }
  clearTimeout(hashSettleTimer);

  const cherryRoot = getCherryRoot();
  if (!cherryRoot || typeof ResizeObserver === 'undefined') return;

  let skipFirst = true;
  hashSettleObserver = new ResizeObserver(() => {
    // observe() 时会先触发一次当前尺寸的回调，跳过它以免打断首次平滑滚动
    if (skipFirst) {
      skipFirst = false;
      return;
    }
    // 布局变化后立即对齐（不使用平滑动画，避免来回抖动）
    scrollToHeading(id, 'auto');
  });
  hashSettleObserver.observe(cherryRoot);

  // 限定纠正窗口，布局稳定后停止，避免长期占用观察器
  hashSettleTimer = setTimeout(() => {
    if (hashSettleObserver) {
      hashSettleObserver.disconnect();
      hashSettleObserver = null;
    }
  }, 2500);
}

// 复制 markdown 内容
async function handleCopy() {
  const text = props.content;
  if (!text) return;

  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
    } else {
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

  const filePath = `${props.workspace}/${props.requestId}/${currentDoc.path || currentDoc.name}`;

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

const isSplitMode = computed(() => props.viewMode === 'split');

// 当 modelValue 变化时，自动根据文档名切换思维导图
watch(() => props.modelValue, (newIndex) => {
  autoMindmapForDoc(newIndex);
});

// 并排模式下目录改为浮窗，默认收起避免遮挡；切回文档模式时自动展开
watch(() => props.viewMode, (newMode) => {
  if (newMode === 'split') {
    isTocExpanded.value = false;
  } else if (newMode === 'doc') {
    isTocExpanded.value = true;
  }
}, { immediate: true });

const localDocIndex = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
});

const showSidebar = computed(() => {
  return toc.value.length > 0 || props.docList.length > 1;
});

// ============================================================
// 文档层级树（文件夹分类 + 文件，可折叠）
// ============================================================
const expandedFolders = ref(new Set());

// 默认展开所有文件夹
watch(() => props.docTree, () => {
  const all = new Set();
  const collect = (nodes) => {
    for (const n of nodes || []) {
      if (n.type === 'folder') {
        all.add(n.path);
        collect(n.children);
      }
    }
  };
  collect(props.docTree);
  expandedFolders.value = all;
}, { immediate: true, deep: true });

// 将树扁平化为可见行（根据折叠状态），文件夹和文件一起排列
const treeRows = computed(() => {
  const rows = [];
  // 后端未返回 docTree 时，从扁平 docList 兑底构建
  const tree = (props.docTree && props.docTree.length)
    ? props.docTree
    : props.docList.map((d, i) => ({ type: 'file', name: d.name, path: d.path || d.name, docIndex: i }));

  const walk = (nodes, depth) => {
    for (const node of nodes) {
      if (node.type === 'folder') {
        const expanded = expandedFolders.value.has(node.path);
        rows.push({ kind: 'folder', name: node.name, path: node.path, depth, expanded });
        if (expanded) walk(node.children || [], depth + 1);
      } else {
        rows.push({ kind: 'file', name: node.name, path: node.path, depth, docIndex: node.docIndex });
      }
    }
  };
  walk(tree, 0);
  return rows;
});

function toggleFolder(path) {
  const next = new Set(expandedFolders.value);
  if (next.has(path)) next.delete(path);
  else next.add(path);
  expandedFolders.value = next;
}

function selectDoc(docIndex) {
  if (docIndex === undefined || docIndex === null) return;
  localDocIndex.value = docIndex;
  onDocChange(docIndex);
}

onMounted(() => {
  if (props.viewMode !== 'split') {
    const savedState = localStorage.getItem(STORAGE_KEY);
    if (savedState !== null) {
      isTocExpanded.value = savedState === 'true';
    }
  }
  handleHashScroll();
  autoMindmapForDoc(props.modelValue);
  // HTML 预览 iframe 高度上报监听
  window.addEventListener('message', onPrdHtmlHeightMessage);
  // 延迟等待 web component 渲染完成
  setTimeout(() => {
    toc.value = extractTocFromDOM();
    bindCopyButtons();
    wrapMermaidDiagrams();
    setupImageLightbox();
    bindPrdLinks();
    markPrdLinks();
    setupHtmlPreviews();
    setupContentMermaidObserver();
  }, 600);
  // 滚动条显示/隐藏
  addScrollListeners();
});

function toggleToc() {
  isTocExpanded.value = !isTocExpanded.value;
  if (props.viewMode !== 'split') {
    localStorage.setItem(STORAGE_KEY, isTocExpanded.value.toString());
  }
}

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
  const elements = [contentRef.value, tocSidebarRef.value].filter(Boolean);
  elements.forEach(el => {
    el.addEventListener('scroll', () => onScroll(el), { passive: true });
  });
}

function removeScrollListeners() {
  clearTimeout(scrollTimer);
}

function onDocChange(index) {
  emit('change', index);
  autoMindmapForDoc(index);
}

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

// 从 ChatMarkdown shadow DOM 中提取标题，生成目录
function extractTocFromDOM() {
  const cherryRoot = getCherryRoot();
  if (!cherryRoot) return [];

  const headings = cherryRoot.querySelectorAll('h1, h2, h3, h4');
  const items = [];

  headings.forEach((heading) => {
    const level = parseInt(heading.tagName.charAt(1), 10);
    const id = heading.id || '';
    const text = heading.textContent.trim();

    if (text && id) {
      items.push({ level, text, id });
    }
  });

  return items;
}

// 监听 content 变化，从渲染后的 shadow DOM 提取目录
let tocTimer = null;
let contentMermaidObserver = null;
// 声明必须在下方 immediate watch 之前：watch 回调首次执行时就会读写这两个变量，
// 否则会命中 TDZ（开发模式报 "Cannot access before initialization"，组件渲染中断）
let prdSettleObserver = null;
let prdSettleTimer = null;

/**
 * 设置 MutationObserver 监听 cherry root 中新出现的 mermaid SVG
 * mermaid 插件是异步渲染的，SVG 可能在初始延迟后才插入 DOM
 */
function setupContentMermaidObserver() {
  if (contentMermaidObserver) {
    contentMermaidObserver.disconnect();
    contentMermaidObserver = null;
  }
  const cherryRoot = getCherryRoot();
  if (!cherryRoot) return;

  let debounceTimer = null;
  contentMermaidObserver = new MutationObserver(() => {
    // 防抖：等待 DOM 稳定后再处理
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      wrapMermaidDiagrams();
      // 长文档 / 异步渲染时，部分链接可能延迟插入 DOM，这里兜底重新打标
      markPrdLinks();
      setupHtmlPreviews();
    }, 200);
  });
  contentMermaidObserver.observe(cherryRoot, {
    childList: true,
    subtree: true
  });
}

watch(() => props.content, () => {
  // 切换文档时立即断开旧 observer 并清理残留的 mermaid-block，
  // 防止旧文档的 Mermaid 图表出现在新文档预览顶部
  if (prdSettleObserver) {
    prdSettleObserver.disconnect();
    prdSettleObserver = null;
  }
  clearTimeout(prdSettleTimer);
  if (contentMermaidObserver) {
    contentMermaidObserver.disconnect();
    contentMermaidObserver = null;
  }
  cleanupMermaidBlocks();

  nextTick(() => {
    // ChatMarkdown 是 web component，需要等待其内部渲染完成
    clearTimeout(tocTimer);
    tocTimer = setTimeout(() => {
      toc.value = extractTocFromDOM();
      bindCopyButtons();
      setupImageLightbox();
      wrapMermaidDiagrams();
      bindPrdLinks();
      markPrdLinks();
      setupHtmlPreviews();
      setupContentMermaidObserver();
    }, 300);
  });
}, { immediate: true });

// 滚动到指定标题（behavior 默认平滑；布局纠正时使用 'auto' 立即对齐）
function scrollToHeading(id, behavior = 'smooth') {
  const cherryRoot = getCherryRoot();
  // 先在 shadow DOM 中查找
  let element = cherryRoot?.querySelector(`#${CSS.escape(id)}`);
  if (!element) {
    // 回退：在 contentRef 内查找
    element = contentRef.value?.querySelector(`#${CSS.escape(id)}`);
  }

  if (element) {
    const scrollContainer = contentRef.value;
    if (scrollContainer) {
      const containerRect = scrollContainer.getBoundingClientRect();
      const elementRect = element.getBoundingClientRect();
      const scrollTop = scrollContainer.scrollTop + elementRect.top - containerRect.top - 20;
      scrollContainer.scrollTo({ top: scrollTop, behavior });
    } else {
      element.scrollIntoView({ behavior, block: 'start' });
    }
    if (isSplitMode.value) {
      isTocExpanded.value = false;
    }
  }
}

/**
 * 反向定位：在 Shadow DOM 中查找 fragment 与 anchor 相等的联动链接，滚动并闪烁。
 * 第一轮优先命中与 protoFile 同文件的链接（仅当传入 protoFile 时）；
 * 第二轮放宽到任意文件的命中链接。找到返回 true，否则返回 false。
 */
function locateLink(anchor, protoFile) {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  const cherryRoot = getCherryRoot();
  if (!cherryRoot) return false;

  injectPrdDocStyle();
  markPrdLinks();

  const links = cherryRoot.querySelectorAll('a[href]');
  const wantedProtoBase = protoFile ? decodeUrlPart(String(protoFile).split('/').pop()) : '';
  const wantedFrag = decodeUrlPart(anchor);
  const candidates = [];

  links.forEach((link) => {
    const href = link.getAttribute('href') || '';
    const fidx = href.indexOf('#');
    if (fidx === -1) return;
    let frag;
    try {
      frag = decodeURIComponent(href.slice(fidx + 1));
    } catch (e) {
      frag = href.slice(fidx + 1);
    }
    if (frag !== wantedFrag) return;
    const base = decodeUrlPart(href.slice(0, fidx).split('/').pop());
    candidates.push({ link, base });
  });

  // 第一轮：优先同文件；第二轮：放宽任意
  let target = wantedProtoBase
    ? candidates.find(c => c.base === wantedProtoBase)
    : null;
  if (!target) target = candidates[0];
  if (!target) return false;

  const el = target.link;
  // 防陈旧树：链接必须属于当前渲染的 chat 元素（文档切换的过渡期可能短暂命中旧树）
  try {
    const host = el.getRootNode ? el.getRootNode().host : null;
    if (host && tchat && host !== tchat) return false;
  } catch (e) { /* 忽略，继续滚动 */ }

  centerPrdLink(el, 'smooth');
  settlePrdScroll(el);

  el.classList.add('prd-doc-flash');
  setTimeout(() => el.classList.remove('prd-doc-flash'), 2000);
  return true;
}

/** 联动定位：把目标链接滚动到查看器垂直居中 */
function centerPrdLink(el, behavior = 'smooth') {
  const scrollContainer = contentRef.value;
  if (!scrollContainer) return;
  try {
    const containerRect = scrollContainer.getBoundingClientRect();
    const elementRect = el.getBoundingClientRect();
    const scrollTop = scrollContainer.scrollTop + elementRect.top - containerRect.top - (containerRect.height - elementRect.height) / 2;
    scrollContainer.scrollTo({ top: Math.max(0, scrollTop), behavior });
  } catch (e) { /* 忽略滚动异常 */ }
}

/**
 * 滚动后目标链接上方的内容（图片、Mermaid 等）可能异步加载并改变布局高度，
 * 在一段时间窗口内监听布局变化并重新居中，保证最终停留在目标位置。
 */
function settlePrdScroll(el) {
  if (prdSettleObserver) { prdSettleObserver.disconnect(); prdSettleObserver = null; }
  clearTimeout(prdSettleTimer);

  const cherryRoot = getCherryRoot();
  if (!cherryRoot || typeof ResizeObserver === 'undefined') return;

  let skipFirst = true;
  prdSettleObserver = new ResizeObserver(() => {
    if (skipFirst) { skipFirst = false; return; }
    centerPrdLink(el, 'auto');
  });
  prdSettleObserver.observe(cherryRoot);

  prdSettleTimer = setTimeout(() => {
    if (prdSettleObserver) { prdSettleObserver.disconnect(); prdSettleObserver = null; }
  }, 2500);
}

defineExpose({ locateLink });
</script>

<style scoped>
.markdown-container {
  display: flex;
  gap: 20px;
  max-width: 1200px;
  margin: 0 auto;
  height: 100%;
  position: relative;
  transition: gap 0.3s ease, max-width 0.3s ease;
  width: 100%;
  overflow: hidden;
  overscroll-behavior-x: none;
}

/* TOC 打开时增加预览区域宽度 */
.markdown-container:not(.toc-collapsed) {
  max-width: 1600px;
}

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
  scrollbar-width: none;
}

.toc-sidebar:hover,
.toc-sidebar.is-scrolling {
  scrollbar-width: thin;
  scrollbar-color: rgba(0, 0, 0, 0.15) transparent;
}

.toc-sidebar::-webkit-scrollbar {
  width: 6px;
}

.toc-sidebar::-webkit-scrollbar-track {
  background: transparent;
}

.toc-sidebar::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: 3px;
}

.toc-sidebar:hover::-webkit-scrollbar-thumb,
.toc-sidebar.is-scrolling::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.15);
}

.toc-sidebar:hover::-webkit-scrollbar-thumb:hover,
.toc-sidebar.is-scrolling::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 0, 0, 0.3);
}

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

.toc-sidebar[v-show="false"] {
  opacity: 0;
  transform: translateX(-20px);
  pointer-events: none;
}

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

/* 文档层级树 */
.doc-tree {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.doc-tree-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
  color: #555;
  transition: background 0.15s ease, color 0.15s ease;
  user-select: none;
  min-width: 0;
}

.doc-tree-row:hover {
  background: #f0f0f0;
}

.doc-tree-row.is-active {
  background: #ede9fe;
  color: #4f46e5;
  font-weight: 600;
}

.doc-tree-row.is-active .doc-tree-icon-file {
  color: #4f46e5;
}

.doc-tree-arrow {
  flex-shrink: 0;
  font-size: 14px;
  color: #999;
  transition: transform 0.2s ease;
}

.doc-tree-arrow.is-expanded {
  transform: rotate(90deg);
}

.doc-tree-icon {
  flex-shrink: 0;
  font-size: 15px;
}

.doc-tree-icon-folder {
  color: #f59e0b;
}

.doc-tree-icon-file {
  color: #3b82f6;
}

.doc-tree-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.4;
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

.toc-toggle-btn,
.toc-collapse-btn {
  color: #999;
  font-size: 13px;
  padding: 2px 8px;
}

.toc-toggle-btn:hover,
.toc-collapse-btn:hover {
  color: #4f46e5;
}

.toc-nav {
  padding: 0 4px;
}

.toc-item {
  padding: 8px 12px;
  font-size: 13px;
  color: #666;
  border-radius: 6px;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.toc-item:hover {
  background: #f0f0f0;
}

.toc-item-text {
  flex: 1;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.4;
}

.toc-item-text:hover {
  color: #4f46e5;
}

.toc-item-anchor {
  flex-shrink: 0;
  color: #4f46e5;
  opacity: 0;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  padding: 0 4px;
  transition: opacity 0.2s;
  line-height: 1.4;
}

.toc-item:hover .toc-item-anchor {
  opacity: 0.6;
}

.toc-item-anchor:hover {
  opacity: 1 !important;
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
  scrollbar-width: thin;
  scrollbar-color: rgba(0, 0, 0, 0.15) transparent;
}

.markdown-viewer:hover,
.markdown-viewer.is-scrolling {
  scrollbar-color: rgba(0, 0, 0, 0.25) transparent;
}

.markdown-viewer::-webkit-scrollbar {
  width: 6px;
}

.markdown-viewer::-webkit-scrollbar-track {
  background: transparent;
}

.markdown-viewer::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.15);
  border-radius: 3px;
}

.markdown-viewer::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 0, 0, 0.3);
}

.markdown-container.toc-collapsed .markdown-viewer {
  max-width: 100%;
  margin-left: 0;
}

.empty-content {
  text-align: center;
  color: #999;
  padding: 40px;
  font-size: 14px;
}

/* ===================== ChatMarkdown 内容样式 ===================== */

/* 代码块主题 */
.chat-markdown-content :deep(pre) {
  border-radius: 8px;
  margin: 16px 0;
  max-width: 100%;
  box-sizing: border-box;
}

.chat-markdown-content :deep(code) {
  font-family: 'Consolas', 'Monaco', 'Menlo', 'Courier New', monospace;
  font-size: 14px;
}

/* 行内代码 */
.chat-markdown-content :deep(p code),
.chat-markdown-content :deep(li code) {
  background: #f5f5f5;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 0.9em;
}

/* 表格 */
.chat-markdown-content :deep(table) {
  border-collapse: collapse;
  margin: 16px 0;
  width: 100%;
  max-width: 100%;
}

.chat-markdown-content :deep(th),
.chat-markdown-content :deep(td) {
  border: 1px solid #e0e0e0;
  padding: 12px;
  text-align: left;
  word-break: break-word;
}

.chat-markdown-content :deep(th) {
  background: #f8f9fa;
  font-weight: 600;
}

/* 标题样式 */
.chat-markdown-content :deep(h1) {
  font-size: 28px;
  font-weight: 600;
  margin: 0 0 24px 0;
  padding-bottom: 16px;
  border-bottom: 1px solid #eee;
  scroll-margin-top: 20px;
}

.chat-markdown-content :deep(h2) {
  font-size: 22px;
  font-weight: 600;
  margin: 32px 0 16px 0;
  scroll-margin-top: 20px;
}

.chat-markdown-content :deep(h3) {
  font-size: 18px;
  font-weight: 600;
  margin: 24px 0 12px 0;
  scroll-margin-top: 20px;
}

.chat-markdown-content :deep(h4) {
  font-size: 16px;
  font-weight: 600;
  margin: 20px 0 10px 0;
  scroll-margin-top: 20px;
  color: #444;
}

/* 段落和列表 */
.chat-markdown-content :deep(p) {
  margin: 12px 0;
  line-height: 1.8;
  color: #333;
}

.chat-markdown-content :deep(ul),
.chat-markdown-content :deep(ol) {
  margin: 12px 0;
  padding-left: 24px;
}

.chat-markdown-content :deep(li) {
  margin: 8px 0;
  line-height: 1.6;
}

/* 引用 */
.chat-markdown-content :deep(blockquote) {
  border-left: 4px solid #4f46e5;
  padding-left: 16px;
  margin: 16px 0;
  color: #666;
}

/* mermaid 图表 */
.chat-markdown-content :deep(.mermaid-diagram) {
  text-align: center;
  margin: 24px 0;
}

.chat-markdown-content :deep(.mermaid-diagram svg) {
  max-width: 100%;
}

/* Mermaid 图表包装器 */
.chat-markdown-content :deep(.mermaid-block) {
  margin: 16px 0;
  border: 1px solid #e1e4e8;
  border-radius: 8px;
  position: relative;
  overflow: hidden;
}

.chat-markdown-content :deep(.mermaid-block-body) {
  background: #fff;
  overflow: auto;
  padding: 16px;
  text-align: center;
}

.chat-markdown-content :deep(.mermaid-block-body svg) {
  max-width: 100%;
  height: auto;
}

.chat-markdown-content :deep(.mermaid-expand-btn) {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fff;
  border: none;
  border-radius: 50%;
  padding: 0;
  cursor: pointer;
  color: #666;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.08);
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  opacity: 0;
  transform: scale(0.8);
  z-index: 5;
  appearance: none;
  -webkit-appearance: none;
  outline: none;
}

.chat-markdown-content :deep(.mermaid-block:hover .mermaid-expand-btn) {
  opacity: 1;
  transform: scale(1);
}

.chat-markdown-content :deep(.mermaid-expand-btn:hover) {
  color: #fff;
  background: #4f46e5;
  box-shadow: 0 4px 14px rgba(79, 70, 229, 0.4);
  transform: scale(1.1);
}

.chat-markdown-content :deep(.mermaid-expand-btn:active) {
  transform: scale(0.95);
}

/* 链接 */
.chat-markdown-content :deep(a:not(.anchor)) {
  color: #4f46e5;
  text-decoration: none;
}

.chat-markdown-content :deep(a:not(.anchor):hover) {
  text-decoration: underline;
}

/* 图片尺寸约束：最大 50% 宽度（超出自动缩放）、最小 200px + 点击放大；
   手动指定尺寸（width/height 属性或 style 内联宽度）时按指定尺寸展示。
   shadow DOM 内的图片由 injectPrdDocStyle 注入的样式生效，此处仅兜底 */
.chat-markdown-content :deep(img:not([width]):not([style*="width"])) {
  max-width: 50% !important;
  min-width: min(200px, 100%) !important;
  height: auto !important;
  display: block;
  margin: 16px 0;
  cursor: pointer;
  border-radius: 4px;
  transition: transform 0.2s ease;
}

.chat-markdown-content :deep(img[width]) {
  max-width: 100% !important;
}

.chat-markdown-content :deep(img:hover) {
  transform: scale(1.02);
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

/* ===================== 图片灯箱 ===================== */

.image-lightbox-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.85);
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  animation: lightbox-fade-in 0.2s ease;
}

@keyframes lightbox-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.image-lightbox-close {
  position: absolute;
  top: 20px;
  right: 30px;
  color: #fff;
  font-size: 32px;
  cursor: pointer;
  z-index: 1;
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  transition: background 0.2s;
}

.image-lightbox-close:hover {
  background: rgba(255, 255, 255, 0.25);
}

.image-lightbox-img {
  max-width: 90vw;
  max-height: 90vh;
  object-fit: contain;
  border-radius: 4px;
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.5);
  cursor: default;
}

/* ===================== Mermaid 图表放大查看器 ===================== */

.mermaid-viewer-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.85);
  z-index: 9999;
  display: flex;
  flex-direction: column;
  animation: lightbox-fade-in 0.2s ease;
}

.mermaid-viewer-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  background: rgba(30, 30, 30, 0.95);
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  flex-shrink: 0;
}

.mermaid-viewer-title {
  font-size: 14px;
  font-weight: 500;
  color: #e0e0e0;
}

.mermaid-viewer-actions {
  display: flex;
  gap: 8px;
}

.mermaid-viewer-btn {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  border-radius: 6px;
  color: #ccc;
  font-size: 16px;
  cursor: pointer;
  transition: all 0.2s;
}

.mermaid-viewer-btn:hover {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.mermaid-viewer-canvas {
  flex: 1;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  user-select: none;
}

.mermaid-viewer-canvas:active {
  cursor: grabbing;
}

.mermaid-viewer-content {
  transition: transform 0.05s ease-out;
}

.mermaid-viewer-content :deep(svg) {
  max-width: none !important;
  height: auto;
  background: white;
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.3);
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

/* 响应式 */
@media (max-width: 1024px) {
  .toc-sidebar {
    display: none;
  }

  .toc-floating-btn {
    display: none;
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

  .chat-markdown-content :deep(h1) {
    font-size: 22px;
    margin: 0 0 16px 0;
    padding-bottom: 12px;
  }

  .chat-markdown-content :deep(h2) {
    font-size: 18px;
    margin: 24px 0 12px 0;
  }

  .chat-markdown-content :deep(h3) {
    font-size: 16px;
    margin: 20px 0 10px 0;
  }

  .chat-markdown-content :deep(p) {
    margin: 10px 0;
    line-height: 1.7;
  }

  .chat-markdown-content :deep(pre) {
    padding: 12px;
    font-size: 13px;
  }

  .chat-markdown-content :deep(th),
  .chat-markdown-content :deep(td) {
    padding: 8px;
    font-size: 13px;
  }
}
</style>
