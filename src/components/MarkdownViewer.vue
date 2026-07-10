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
    <vue-easy-lightbox
      :visible="visibleRef"
      :imgs="imgsRef"
      :index="indexRef"
      :zoom-scale="0.15"
      :max-zoom="5"
      @hide="onImgHide"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { ChatMarkdown } from '@tdesign-vue-next/chat';
import { ChevronDownIcon, FileCopyIcon, CheckCircleIcon, LinkIcon } from 'tdesign-icons-vue-next';
import { MessagePlugin } from 'tdesign-vue-next';
import { Transformer } from 'markmap-lib';
import { Markmap } from 'markmap-view';
import VueEasyLightbox, { useEasyLightbox } from 'vue-easy-lightbox';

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
const tocSidebarRef = ref(null);
let scrollTimer = null;

/**
 * 自定义代码块渲染器
 * 使用 highlight.js 进行语法高亮，提供复制按钮、语言标签
 */
function customCodeBlockRenderer(code, sign, cherry, lang) {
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
    <div class="hljs-code-block" style="margin:16px 0;border-radius:8px;overflow:hidden;border:1px solid #e1e4e8;font-family:'MapleMono CN','SF Mono',Monaco,'Cascadia Code',Consolas,'Courier New',monospace;font-size:13px;">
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

// ============================================================
// Mermaid 图表缩放与拖拽状态（模块级，跨多次渲染共享）
// ============================================================
const mermaidStates = new WeakMap();   // wrapper → { zoomLevel, panX, panY, showingCode, savedFigure }
let mermaidDragState = null;           // 当前正在拖拽的 block 信息
let mermaidGlobalListenersSetup = false;

/**
 * 从 markdown 源码中提取所有 mermaid 代码块内容
 * 用于"查看源码"功能——按顺序与渲染后的 SVG 一一对应
 */
function extractMermaidCodes(markdown) {
  const codes = [];
  const regex = /```mermaid\s*\n([\s\S]*?)```/g;
  let match;
  while ((match = regex.exec(markdown)) !== null) {
    codes.push(match[1].trim());
  }
  return codes;
}

/** HTML 转义，用于在 pre 中安全显示源码 */
function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ── 全局拖拽监听（document 级别，参考 Detail.vue 的分隔线拖拽）──
function setupMermaidGlobalListeners() {
  if (mermaidGlobalListenersSetup) return;
  mermaidGlobalListenersSetup = true;

  document.addEventListener('mousemove', (e) => {
    if (!mermaidDragState) return;
    const { wrapper, body, startX, startY, startPanX, startPanY } = mermaidDragState;
    const s = mermaidStates.get(wrapper);
    if (!s) { mermaidDragState = null; return; }

    s.panX = startPanX + (e.clientX - startX);
    s.panY = startPanY + (e.clientY - startY);

    const svgEl = body.querySelector('svg');
    if (svgEl) {
      svgEl.style.transform = `translate(${s.panX}px, ${s.panY}px) scale(${s.zoomLevel})`;
    }
  });

  document.addEventListener('mouseup', () => {
    if (!mermaidDragState) return;
    const { wrapper, body } = mermaidDragState;
    const s = mermaidStates.get(wrapper);
    body.style.cursor = '';
    if (s) {
      const svgEl = body.querySelector('svg');
      if (svgEl) svgEl.style.cursor = s.zoomLevel === 1 ? '' : 'grab';
    }
    mermaidDragState = null;
  });
}

/**
 * 为 Mermaid 图表添加 hover 边框、右上角缩放控件、缩放内查看 + 鼠标拖拽平移
 */
function wrapMermaidDiagrams() {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) return;

  const cherryRoot = tchat.shadowRoot.querySelector('.cherry');
  if (!cherryRoot) return;

  // 确保 Shadow DOM 中有 mermaid 样式（:deep() 可能无法穿透 Shadow DOM）
  if (!tchat.shadowRoot.querySelector('#mermaid-block-styles')) {
    const style = document.createElement('style');
    style.id = 'mermaid-block-styles';
    style.textContent = `
      .mermaid-block{margin:16px 0;border:2px solid transparent;border-radius:8px;position:relative;transition:border-color .25s ease}
      .mermaid-block:hover{border-color:#4f46e5}
      .mermaid-block.mermaid-zoomed{border-color:#4f46e5}
      .mermaid-block-body{background:#fff;overflow:hidden;padding:16px;text-align:center;border-radius:6px;min-height:60px}
      .mermaid-block-body svg{max-width:100%;transition:transform .15s ease;user-select:none}
      .mermaid-block-body.mermaid-zoomed{user-select:none}
      .mermaid-block-body.mermaid-zoomed svg{transition:none;max-width:none}
      .mermaid-zoom-controls{display:flex;align-items:center;gap:4px;position:absolute;top:8px;right:8px;z-index:10;background:rgba(255,255,255,.95);border-radius:6px;padding:3px 4px;box-shadow:0 2px 8px rgba(0,0,0,.1);opacity:0;pointer-events:none;transition:opacity .2s ease}
      .mermaid-block:hover .mermaid-zoom-controls,.mermaid-block.mermaid-zoomed .mermaid-zoom-controls,.mermaid-block.code-view .mermaid-zoom-controls{opacity:1;pointer-events:auto}
      .mermaid-zoom-btn{background:0 0;border:1px solid #d0d7de;border-radius:4px;width:28px;height:28px;font-size:15px;color:#57606a;cursor:pointer;font-family:inherit;line-height:1;display:flex;align-items:center;justify-content:center;transition:all .15s ease;padding:0}
      .mermaid-zoom-btn:hover{color:#4f46e5;border-color:#4f46e5;background:#f0edff}
      .mermaid-zoom-btn:active{transform:scale(.9)}
      .mermaid-zoom-btn.active{color:#4f46e5;border-color:#4f46e5;background:#f0edff}
      .mermaid-zoom-btn[data-action="toggle-code"]{width:auto;min-width:32px;padding:0 6px;font-size:12px;font-weight:700;letter-spacing:-1px}
      .mermaid-code-view{background:#f6f8fa;border:1px solid #e1e4e8;border-radius:6px;padding:16px;text-align:left;overflow:auto;max-height:500px}
      .mermaid-code-view pre{margin:0;white-space:pre-wrap;word-wrap:break-word;font-family:'MapleMono CN','SF Mono',Monaco,'Cascadia Code',Consolas,'Courier New',monospace;font-size:13px;line-height:1.6;color:#24292f}
      .mermaid-block.code-view .mermaid-block-body{overflow:auto}
    `;
    tchat.shadowRoot.appendChild(style);
  }

  // 查找 mermaid SVG（aria-roledescription 属性或位于 figure[data-type="mermaid"] 内）
  const svgs = cherryRoot.querySelectorAll([
    'svg[aria-roledescription]',
    'figure[data-type="mermaid"] svg',
  ].join(','));

  // 提取 markdown 源码中的 mermaid 代码块（与 DOM 中 SVG 的出现顺序一致）
  const mermaidCodes = extractMermaidCodes(props.content);
  let codeIndex = 0;

  svgs.forEach(svg => {
    // 跳过已处理的
    if (svg.closest('.mermaid-block')) return;

    // 找到需要包装的容器元素
    // cherry-markdown 的 mermaid 插件将 SVG 放在 <figure data-type="mermaid"> 内
    // 也可能直接放在 <pre> 或 .hljs-code-block 内
    let container = svg.closest('figure[data-type="mermaid"]');
    if (!container) {
      // 回退：查找 PRE 或 hljs-code-block 容器
      container = svg.parentElement;
      while (container && container !== cherryRoot) {
        if (container.tagName === 'PRE' || container.classList.contains('hljs-code-block')) break;
        container = container.parentElement;
      }
    }
    if (!container || container === cherryRoot) {
      // 若无合适容器，直接用 SVG 的父元素
      container = svg.parentElement;
    }
    if (!container || container === cherryRoot) return;

    // ── 创建 DOM 结构 ──────────────────────────────────────
    // .mermaid-block
    //   .mermaid-block-body (viewport, overflow:hidden)
    //     <原有 container + svg>
    //   .mermaid-zoom-controls (overlay, 右上角)
    //     button + / button − / button ↺

    const wrapper = document.createElement('div');
    wrapper.className = 'mermaid-block';

    const body = document.createElement('div');
    body.className = 'mermaid-block-body';

    const controls = document.createElement('div');
    controls.className = 'mermaid-zoom-controls';
    controls.innerHTML = `
      <button class="mermaid-zoom-btn" data-action="zoom-in" title="放大">+</button>
      <button class="mermaid-zoom-btn" data-action="zoom-out" title="缩小">−</button>
      <button class="mermaid-zoom-btn" data-action="zoom-reset" title="复原">↺</button>
      <button class="mermaid-zoom-btn" data-action="toggle-code" title="查看源码">&lt;&gt;</button>
    `;

    wrapper.appendChild(body);
    wrapper.appendChild(controls);

    // 将 wrapper 插入到 container 原来的位置
    container.parentElement.insertBefore(wrapper, container);
    // 再将 container 移入 wrapper 的 body 中
    body.appendChild(container);

    // ── 初始化状态 ─────────────────────────────────────────
    const rawCode = mermaidCodes[codeIndex] || '';
    codeIndex++;
    wrapper.dataset.mermaidCode = rawCode;

    const state = { zoomLevel: 1, panX: 0, panY: 0, showingCode: false, savedFigure: null };
    mermaidStates.set(wrapper, state);

    function applyTransform() {
      const s = mermaidStates.get(wrapper);
      if (!s || s.showingCode) return;
      const svgEl = body.querySelector('svg');
      if (!svgEl) return;

      const isDefault = s.zoomLevel === 1 && s.panX === 0 && s.panY === 0;

      if (isDefault) {
        svgEl.style.transform = '';
        svgEl.style.transformOrigin = '';
        svgEl.style.cursor = '';
        body.classList.remove('mermaid-zoomed');
        wrapper.classList.remove('mermaid-zoomed');
      } else {
        svgEl.style.transform = `translate(${s.panX}px, ${s.panY}px) scale(${s.zoomLevel})`;
        svgEl.style.transformOrigin = '0 0';
        svgEl.style.cursor = 'grab';
        body.classList.add('mermaid-zoomed');
        wrapper.classList.add('mermaid-zoomed');
      }
    }

    // ── 缩放按钮 + 源码切换 ─────────────────────────────────
    controls.querySelectorAll('.mermaid-zoom-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const s = mermaidStates.get(wrapper);
        if (!s) return;

        const action = btn.dataset.action;
        if (action === 'zoom-in') {
          if (s.showingCode) return;
          s.zoomLevel = Math.min(s.zoomLevel + 0.25, 5);
        } else if (action === 'zoom-out') {
          if (s.showingCode) return;
          s.zoomLevel = Math.max(s.zoomLevel - 0.25, 0.25);
        } else if (action === 'zoom-reset') {
          s.showingCode = false;
          s.zoomLevel = 1;
          s.panX = 0;
          s.panY = 0;
          // 如果之前在源码视图，恢复图表
          if (s.savedFigure && !body.contains(s.savedFigure)) {
            body.innerHTML = '';
            body.appendChild(s.savedFigure);
            s.savedFigure = null;
          }
          // 移除源码视图样式
          wrapper.classList.remove('code-view');
          body.classList.remove('code-view');
          // 更新按钮状态
          const codeBtn = controls.querySelector('[data-action="toggle-code"]');
          if (codeBtn) codeBtn.classList.remove('active');
        } else if (action === 'toggle-code') {
          if (s.showingCode) {
            // 切换回图表视图
            if (s.savedFigure) {
              body.innerHTML = '';
              body.appendChild(s.savedFigure);
              s.savedFigure = null;
            }
            body.classList.remove('code-view');
            wrapper.classList.remove('code-view');
            s.showingCode = false;
            btn.classList.remove('active');
            // 恢复缩放变换
            applyTransform();
          } else {
            // 切换到源码视图
            const code = wrapper.dataset.mermaidCode || '';
            if (!code) return;
            // 保存当前的 figure 元素
            const figure = body.querySelector('figure[data-type="mermaid"]') || body.firstElementChild;
            if (figure) s.savedFigure = figure;
            // 创建源码视图
            body.innerHTML = '';
            const codeBlock = document.createElement('div');
            codeBlock.className = 'mermaid-code-view';
            codeBlock.innerHTML = `<pre><code>${escapeHtml(code)}</code></pre>`;
            body.appendChild(codeBlock);
            body.classList.add('code-view');
            wrapper.classList.remove('mermaid-zoomed');
            wrapper.classList.add('code-view');
            s.showingCode = true;
            btn.classList.add('active');
          }
        }
        applyTransform();
      });
    });

    // ── 滚轮缩放（Ctrl + 滚轮）─────────────────────────────
    body.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return; // 普通滚轮留给页面滚动
      e.preventDefault();

      const s = mermaidStates.get(wrapper);
      if (!s) return;

      const rect = body.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // 缩放前，光标指向的 SVG 坐标点
      const svgX = (mouseX - s.panX) / s.zoomLevel;
      const svgY = (mouseY - s.panY) / s.zoomLevel;

      // 调整缩放级别
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      s.zoomLevel = Math.max(0.25, Math.min(5, s.zoomLevel + delta));

      // 保持光标下的点在缩放后仍在同一位置
      s.panX = mouseX - svgX * s.zoomLevel;
      s.panY = mouseY - svgY * s.zoomLevel;

      applyTransform();
    }, { passive: false });

    // ── 鼠标拖拽平移（仅在缩放后生效）──────────────────────
    body.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return; // 仅左键
      const s = mermaidStates.get(wrapper);
      if (!s || s.zoomLevel === 1) return;

      mermaidDragState = {
        wrapper,
        body,
        startX: e.clientX,
        startY: e.clientY,
        startPanX: s.panX,
        startPanY: s.panY,
      };

      body.style.cursor = 'grabbing';
      const svgEl = body.querySelector('svg');
      if (svgEl) svgEl.style.cursor = 'grabbing';
      e.preventDefault();
    });
  });
}

// ── Mermaid DOM 观察器：监听 Shadow DOM 中异步渲染的 mermaid SVG ──
let mermaidWatchTimer = null;
let mermaidWatchObserver = null;

function startMermaidWatcher() {
  stopMermaidWatcher();

  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) {
    mermaidWatchTimer = setTimeout(startMermaidWatcher, 300);
    return;
  }

  // 先处理已渲染完成的
  wrapMermaidDiagrams();
  bindImageClickHandlers();

  // 监听 Shadow DOM 变化（使用 requestAnimationFrame 避免中间态）
  mermaidWatchObserver = new MutationObserver(() => {
    cancelAnimationFrame(mermaidWatchTimer);
    mermaidWatchTimer = requestAnimationFrame(() => {
      wrapMermaidDiagrams();
      bindImageClickHandlers();
    });
  });

  // 观察 shadowRoot 而非 cherryRoot：
  // shadowRoot 在内容更新后依然存在，cherryRoot 可能被重建
  mermaidWatchObserver.observe(tchat.shadowRoot, {
    childList: true,
    subtree: true,
  });
}

function stopMermaidWatcher() {
  cancelAnimationFrame(mermaidWatchTimer);
  clearTimeout(mermaidWatchTimer);
  mermaidWatchTimer = null;
  if (mermaidWatchObserver) {
    mermaidWatchObserver.disconnect();
    mermaidWatchObserver = null;
  }
}

// ── 图片灯箱（vue-easy-lightbox）─────────────────────────────
const {
  visibleRef,
  imgsRef,
  indexRef,
  show: showImgViewer,
  onHide: onImgHide
} = useEasyLightbox({
  imgs: [],
  initIndex: 0
});

/**
 * 为 Shadow DOM 中的图片绑定点击事件，打开灯箱查看器
 * 同时限制图片最大宽度为 50%
 */
function bindImageClickHandlers() {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) return;

  const cherryRoot = tchat.shadowRoot.querySelector('.cherry');
  if (!cherryRoot) return;

  // 注入图片样式到 Shadow DOM
  // 注意：TDesign ChatMarkdown 的 adoptedStyleSheets 中有 .t-chat__text__markdown img { max-width: 100% }
  // 该规则特异度 (0,2,1) 高于 .cherry img (0,1,1)，需要用 !important 覆盖
  if (!tchat.shadowRoot.querySelector('#img-zoom-styles')) {
    const style = document.createElement('style');
    style.id = 'img-zoom-styles';
    style.textContent = `
      .cherry img{max-width:50% !important;cursor:zoom-in;height:auto}
      .cherry img:hover{opacity:.85}
    `;
    tchat.shadowRoot.appendChild(style);
  }

  // 收集所有已绑定过的图片
  const bound = new Set(tchat.shadowRoot.querySelectorAll('img[data-zoom-bound]'));

  // 查找所有未绑定的图片
  const imgs = cherryRoot.querySelectorAll('img');
  imgs.forEach(img => {
    if (img.dataset.zoomBound) return;
    img.dataset.zoomBound = '1';

    img.addEventListener('click', () => {
      // 收集当前 shadow DOM 中所有图片的 src
      const allImgs = cherryRoot.querySelectorAll('img');
      const srcList = [];
      let clickedIndex = 0;

      allImgs.forEach((el, i) => {
        const src = el.src || el.getAttribute('src');
        if (src && !src.startsWith('data:')) {
          if (el === img) clickedIndex = srcList.length;
          srcList.push({ src, alt: el.alt || '', title: el.alt || el.title || '' });
        }
      });

      if (srcList.length > 0) {
        imgsRef.value = srcList;
        showImgViewer(clickedIndex);
      }
    });
  });
}

const copied = ref(false);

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
  stopMermaidWatcher();
  if (mermaidObserver) {
    mermaidObserver.disconnect();
    mermaidObserver = null;
  }
  if (markmapInstance) {
    markmapInstance.destroy();
    markmapInstance = null;
  }
  removeScrollListeners();
});

// 获取 shadow DOM 中的 cherry-markdown 根元素
function getCherryRoot() {
  const tchat = contentRef.value?.querySelector('t-chat-md-content');
  if (!tchat?.shadowRoot) return null;
  return tchat.shadowRoot.querySelector('.cherry');
}

// 点击目录中 # 号，复制标题链接
function copyHeadingLink(id) {
  const searchParams = new URLSearchParams(window.location.search);
  searchParams.delete('admin');
  searchParams.set('doc', String(props.modelValue));
  const search = searchParams.toString();
  const url = window.location.origin + window.location.pathname + '?' + search + `#${id}`;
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
      // 等待 web component 渲染完成
      setTimeout(() => {
        scrollToHeading(id);
      }, 800);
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

  const filePath = `${props.workspace}/${props.requestId}/${currentDoc.name}`;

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

watch(() => props.viewMode, (newMode) => {
  if (newMode === 'split') {
    isTocExpanded.value = false;
  }
}, { immediate: true });

const localDocIndex = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
});

const showSidebar = computed(() => {
  return toc.value.length > 0 || props.docList.length > 1;
});

onMounted(() => {
  if (props.viewMode !== 'split') {
    const savedState = localStorage.getItem(STORAGE_KEY);
    if (savedState !== null) {
      isTocExpanded.value = savedState === 'true';
    }
  }
  setupMermaidGlobalListeners();
  handleHashScroll();
  autoMindmapForDoc(props.modelValue);
  // 启动 mermaid 观察器（内部自动重试直到 Shadow DOM 就绪）
  startMermaidWatcher();
  // 延迟等待 web component 渲染完成后提取目录和绑定复制按钮
  setTimeout(() => {
    toc.value = extractTocFromDOM();
    bindCopyButtons();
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
watch(() => props.content, () => {
  nextTick(() => {
    clearTimeout(tocTimer);
    tocTimer = setTimeout(() => {
      toc.value = extractTocFromDOM();
      bindCopyButtons();
      // startMermaidWatcher 已在 onMounted 中设置，
      // Observer 监听 shadowRoot，内容更新后自动重新包装
    }, 300);
  });
}, { immediate: true });

// 滚动到指定标题
function scrollToHeading(id) {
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
      scrollContainer.scrollTo({ top: scrollTop, behavior: 'smooth' });
    } else {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (isSplitMode.value) {
      isTocExpanded.value = false;
    }
  }
}
</script>

<style scoped>
.markdown-container {
  display: flex;
  gap: 20px;
  max-width: 1400px;
  margin: 0 auto;
  height: 100%;
  position: relative;
  transition: gap 0.3s ease;
  width: 100%;
  overflow: hidden;
  overscroll-behavior-x: none;
}

.markdown-container.toc-collapsed {
  gap: 0;
}

.toc-sidebar {
  width: 280px;
  flex-shrink: 0;
  height: 100%;
  overflow-y: overlay;
  transition: all 0.3s ease;
  opacity: 1;
  transform: translateX(0);
  margin-right: 0;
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
  transition: background 0.3s;
}

.toc-sidebar:hover::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.15);
}

.toc-sidebar:hover::-webkit-scrollbar-thumb:hover {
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
  overflow-y: overlay;
  overflow-x: hidden;
  box-sizing: border-box;
  word-break: break-word;
  overscroll-behavior-x: none;
  touch-action: pan-y;
}

.markdown-viewer::-webkit-scrollbar {
  width: 6px;
}

.markdown-viewer::-webkit-scrollbar-track {
  background: transparent;
}

.markdown-viewer::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: 3px;
  transition: background 0.3s;
}

.markdown-viewer:hover::-webkit-scrollbar-thumb,
.markdown-viewer.is-scrolling::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.15);
}

.markdown-viewer:hover::-webkit-scrollbar-thumb:hover,
.markdown-viewer.is-scrolling::-webkit-scrollbar-thumb:hover {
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
  font-family: 'MapleMono CN', 'Monaco', 'Consolas', 'Fira Code', monospace;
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

/* Mermaid 图表包装器 — hover 显示边框 + 右上角缩放控件 */
.chat-markdown-content :deep(.mermaid-block) {
  margin: 16px 0;
  border: 2px solid transparent;
  border-radius: 8px;
  position: relative;
  transition: border-color 0.25s ease;
}

.chat-markdown-content :deep(.mermaid-block:hover) {
  border-color: #4f46e5;
}

/* 缩放状态下始终显示边框 */
.chat-markdown-content :deep(.mermaid-block.mermaid-zoomed) {
  border-color: #4f46e5;
}

/* 图表主体（视口，缩放时裁剪溢出内容） */
.chat-markdown-content :deep(.mermaid-block-body) {
  background: #fff;
  overflow: hidden;
  padding: 16px;
  text-align: center;
  border-radius: 6px;
  min-height: 60px;
}

/* 默认 SVG 样式 */
.chat-markdown-content :deep(.mermaid-block-body svg) {
  max-width: 100%;
  transition: transform 0.15s ease;
  user-select: none;
}

/* 缩放容器内的元素禁止选中（防止拖拽时选中文字） */
.chat-markdown-content :deep(.mermaid-block-body.mermaid-zoomed) {
  user-select: none;
}

.chat-markdown-content :deep(.mermaid-block-body.mermaid-zoomed svg) {
  transition: none;
  max-width: none;
}

/* 右上角缩放控件 — 默认隐藏，hover 或缩放后显示 */
.chat-markdown-content :deep(.mermaid-zoom-controls) {
  display: flex;
  align-items: center;
  gap: 4px;
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 10;
  background: rgba(255, 255, 255, 0.95);
  border-radius: 6px;
  padding: 3px 4px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.chat-markdown-content :deep(.mermaid-block:hover .mermaid-zoom-controls),
.chat-markdown-content :deep(.mermaid-block.mermaid-zoomed .mermaid-zoom-controls) {
  opacity: 1;
  pointer-events: auto;
}

.chat-markdown-content :deep(.mermaid-zoom-btn) {
  background: none;
  border: 1px solid #d0d7de;
  border-radius: 4px;
  width: 28px;
  height: 28px;
  font-size: 15px;
  color: #57606a;
  cursor: pointer;
  font-family: inherit;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  padding: 0;
}

.chat-markdown-content :deep(.mermaid-zoom-btn:hover) {
  color: #4f46e5;
  border-color: #4f46e5;
  background: #f0edff;
}

.chat-markdown-content :deep(.mermaid-zoom-btn:active) {
  transform: scale(0.9);
}

/* 源码查看按钮激活态 */
.chat-markdown-content :deep(.mermaid-zoom-btn.active) {
  color: #4f46e5;
  border-color: #4f46e5;
  background: #f0edff;
}

/* 源码查看按钮加宽，避免文字被裁剪 */
.chat-markdown-content :deep(.mermaid-zoom-btn[data-action="toggle-code"]) {
  width: auto;
  min-width: 32px;
  padding: 0 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: -1px;
}

/* 源码视图 */
.chat-markdown-content :deep(.mermaid-code-view) {
  background: #f6f8fa;
  border: 1px solid #e1e4e8;
  border-radius: 6px;
  padding: 16px;
  text-align: left;
  overflow: auto;
  max-height: 500px;
}

.chat-markdown-content :deep(.mermaid-code-view pre) {
  margin: 0;
  white-space: pre-wrap;
  word-wrap: break-word;
  font-family: 'MapleMono CN', 'SF Mono', Monaco, 'Cascadia Code', Consolas, 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  color: #24292f;
}

/* 源码视图下 hover 也显示边框和控件 */
.chat-markdown-content :deep(.mermaid-block.code-view) {
  border-color: #4f46e5;
}

.chat-markdown-content :deep(.mermaid-block.code-view .mermaid-zoom-controls) {
  opacity: 1;
  pointer-events: auto;
}

.chat-markdown-content :deep(.mermaid-block.code-view .mermaid-block-body) {
  overflow: auto;
}

/* 链接 */
.chat-markdown-content :deep(a:not(.anchor)) {
  color: #4f46e5;
  text-decoration: none;
}

.chat-markdown-content :deep(a:not(.anchor):hover) {
  text-decoration: underline;
}

/* 图片自适应 + 最大宽度 50% */
.chat-markdown-content :deep(img) {
  max-width: 50% !important;
  height: auto !important;
  display: block;
  margin: 16px 0;
  cursor: zoom-in;
  transition: opacity 0.2s ease;
}

.chat-markdown-content :deep(img:hover) {
  opacity: 0.85;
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
