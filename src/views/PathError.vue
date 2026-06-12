<template>
  <div class="error-page">
    <div class="error-card">
      <div class="error-icon">⚠️</div>
      <h2>路径不正确</h2>
      <p>请通过正确的路径访问工作空间，例如：</p>
      <code>{{ origin }}/ws/工作空间名称</code>
      <p class="hint">当前可用的工作空间：</p>
      <div v-if="workspaces.length" class="workspace-list">
        <router-link
          v-for="ws in workspaces"
          :key="ws"
          :to="`/ws/${encodeURIComponent(ws)}`"
          class="workspace-link"
        >
          {{ ws }}
        </router-link>
      </div>
      <p v-else class="no-ws">暂无可用工作空间</p>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { getWorkspaces } from '../api/workspaces';

const workspaces = ref([]);
const origin = ref(window.location.origin);

onMounted(async () => {
  try {
    workspaces.value = await getWorkspaces();
  } catch {}
});
</script>

<style scoped>
.error-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: #f5f5f5;
}

.error-card {
  background: #fff;
  border-radius: 12px;
  padding: 48px;
  text-align: center;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
  max-width: 500px;
}

.error-icon {
  font-size: 48px;
  margin-bottom: 16px;
}

h2 {
  margin: 0 0 12px;
  font-size: 24px;
  color: #333;
}

p {
  margin: 8px 0;
  color: #666;
  font-size: 14px;
}

code {
  display: inline-block;
  background: #f0f0f0;
  padding: 8px 16px;
  border-radius: 6px;
  font-size: 14px;
  color: #e15c5c;
  margin: 12px 0;
  font-family: monospace;
}

.hint {
  margin-top: 24px;
  font-weight: 500;
  color: #333;
}

.workspace-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  margin-top: 16px;
}

.workspace-link {
  display: inline-block;
  padding: 8px 16px;
  background: #1a6dff;
  color: #fff;
  border-radius: 6px;
  text-decoration: none;
  font-size: 14px;
  transition: background 0.2s;
}

.workspace-link:hover {
  background: #0052d9;
}

.no-ws {
  color: #999;
  font-style: italic;
}
</style>
