<template>
  <div class="preview-page">
    <!-- 顶部栏 -->
    <header class="preview-header">
      <div class="header-left">
        <div class="brand" @click="$router.push('/admin')">
          <img src="/logo.png" alt="Logo" class="logo" />
          <span>PRD Cloud</span>
        </div>
        <span class="page-title">{{ fileName }}</span>
      </div>
      <t-button variant="text" @click="$router.push('/admin')">
        <ChevronLeftIcon size="18px" /> 返回管理
      </t-button>
    </header>

    <!-- 加载中 -->
    <div v-if="loading" class="loading-state">
      <t-loading size="large" text="加载中..." />
    </div>

    <!-- 错误 -->
    <div v-else-if="error" class="error-state">
      <p>{{ error }}</p>
      <t-button theme="primary" @click="$router.push('/admin')">返回管理</t-button>
    </div>

    <!-- Markdown 预览 -->
    <div v-else-if="fileExt === 'md'" class="preview-md">
      <MarkdownViewer :content="content" />
    </div>

    <!-- 纯文本预览 -->
    <div v-else class="preview-text">
      <pre><code>{{ content }}</code></pre>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { MessagePlugin } from 'tdesign-vue-next';
import { ChevronLeftIcon } from 'tdesign-icons-vue-next';
import { previewFile } from '../api/admin.js';
import MarkdownViewer from '../components/MarkdownViewer.vue';

const loading = ref(true);
const error = ref('');
const content = ref('');
const fileName = ref('');
const fileExt = ref('');

onMounted(async () => {
  const path = new URLSearchParams(window.location.search).get('path');
  if (!path) {
    error.value = '缺少文件路径参数';
    loading.value = false;
    return;
  }

  fileName.value = path.split('/').pop() || '预览';

  try {
    const result = await previewFile(path);
    content.value = result.content;
    fileExt.value = result.ext;
    fileName.value = result.name;
    document.title = `${result.name} - 文件预览 - PRD Cloud`;
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.preview-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--td-bg-color-container);
}

.preview-header {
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

.loading-state,
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  gap: 16px;
  color: var(--td-text-color-disabled);
}

.preview-md {
  flex: 1;
  padding: 24px 32px;
  overflow-y: auto;
  max-width: 960px;
  margin: 0 auto;
  width: 100%;
}

.preview-text {
  flex: 1;
  padding: 24px 32px;
  overflow: auto;
}

.preview-text pre {
  margin: 0;
  padding: 0;
  background: transparent;
}

.preview-text code {
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  color: var(--td-text-color-primary);
}
</style>
