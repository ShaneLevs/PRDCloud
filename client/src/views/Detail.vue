<template>
  <div class="detail">
    <!-- 顶部导航 -->
    <header class="header">
      <div class="header-left">
        <el-button
          :icon="ArrowLeft"
          text
          @click="goBack"
          class="back-btn"
        >
          返回
        </el-button>
        <h1 class="title">{{ request?.name }}</h1>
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
          />
          <el-empty v-else description="暂无文档" />
        </div>
      </div>

      <!-- 原型区域 -->
      <div
        class="prototype-panel"
        :class="{ 'hidden': viewMode === 'doc' }"
        :style="{ width: viewMode === 'split' ? (100 - leftPanelWidth) + '%' : '100%' }"
      >
        <div v-if="request?.prototypeFiles?.length && viewMode !== 'doc'" class="prototype-wrapper">
          <!-- 原型文件选择器 -->
          <div class="prototype-selector">
            <el-dropdown trigger="click" @command="handlePrototypeChange">
              <el-button type="primary" size="small">
                <el-icon><Document /></el-icon>
                <span class="selector-text">{{ currentPrototypeName }}</span>
                <el-icon class="el-icon--right"><ArrowDown /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item
                    v-for="file in request.prototypeFiles"
                    :key="file.path"
                    :command="file.path"
                    :class="{ 'is-active': currentPrototypePath === file.path }"
                  >
                    {{ file.name }}
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
          <!-- 原型查看器 -->
          <div class="prototype-content">
            <PrototypeViewer :src="prototypeUrl" />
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
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, ArrowDown, Document, Monitor, Grid } from '@element-plus/icons-vue';
import { getRequestDetail } from '../api/requests.js';
import MarkdownViewer from '../components/MarkdownViewer.vue';
import PrototypeViewer from '../components/PrototypeViewer.vue';

const route = useRoute();
const router = useRouter();

const request = ref(null);
const loading = ref(true);
const viewMode = ref('split'); // 'doc' | 'prototype' | 'split'
const currentDocIndex = ref(0);
const currentPrototypePath = ref('');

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
  return `/api/requests/prototype/${route.params.id}${currentPrototypePath.value}`;
});

function handlePrototypeChange(path) {
  currentPrototypePath.value = path;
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

onMounted(async () => {
  try {
    request.value = await getRequestDetail(route.params.id);

    // 设置默认原型文件（第一个HTML文件）
    if (request.value?.prototypeFiles?.length > 0) {
      currentPrototypePath.value = request.value.prototypeFiles[0].path;
    }

    // 智能切换：根据内容类型选择默认视图
    const hasDoc = request.value?.hasDoc || request.value?.docList?.length > 0;
    const hasPrototype = request.value?.hasPrototype || request.value?.prototypeFiles?.length > 0;

    if (hasDoc && hasPrototype) {
      // 两者都有，使用并排视图（默认）
      viewMode.value = 'split';
    } else if (hasDoc) {
      // 只有文档，使用文档视图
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

function goBack() {
  router.push('/');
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

.title {
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.prototype-selector .selector-text {
  margin-left: 6px;
  margin-right: 4px;
}

.prototype-content {
  flex: 1;
  overflow: hidden;
  position: relative;
}

/* 下拉菜单激活项样式 */
:deep(.el-dropdown-menu__item.is-active) {
  color: #4f46e5;
  background-color: #f0f0ff;
  font-weight: 500;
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
</style>
