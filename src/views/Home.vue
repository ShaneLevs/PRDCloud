<template>
  <div class="home">
    <!-- 简洁顶部栏 -->
    <header class="header">
      <div class="header-left">
        <div class="brand">
          <img src="/logo.png" alt="Logo" class="logo" />
          <span>PRD Cloud</span>
        </div>
        <t-dropdown
          v-if="isAdmin && workspaces.length"
          :options="workspaceOptions"
          @click="handleWorkspaceClick"
        >
          <span class="workspace-trigger">
            {{ currentWorkspace }}
            <ChevronDownIcon size="16px" />
          </span>
        </t-dropdown>
        <span class="mcp-trigger" @click="mcpDialogVisible = true">
          <InfoCircleIcon size="18px" />
          <span>MCP</span>
        </span>
      </div>
      <div class="header-right">
        <div v-if="data.projectCount > 0" class="count">
          {{ data.projectCount }} 个项目（含 {{ data.requirementCount }} 个需求）
        </div>
        <router-link v-if="isAdmin" to="/admin" class="admin-link">
          <SettingIcon size="18px" />
          <span>管理</span>
        </router-link>
      </div>
    </header>

    <main class="main">
      <!-- 加载中 -->
      <div v-if="loading" class="loading">
        <t-skeleton v-for="i in 8" :key="i" theme="paragraph" animation="gradient" class="skeleton-card" />
      </div>

      <!-- 空状态 -->
      <div v-else-if="!data.categories.length && !data.ungrouped.length" class="empty">
        <FolderOpenIcon size="48px" />
        <p>将 P- 或 S- 开头的文件夹放入 data/ 目录即可开始</p>
      </div>

      <!-- 项目列表 -->
      <div v-else>
        <!-- 已标星快捷入口 -->
        <div v-if="starredRequirements.length" class="section">
          <h2 class="section-title">
            <StarFilledIcon class="star-icon" />
            快捷方式
          </h2>
          <div class="grid">
            <div
              v-for="req in starredRequirements"
              :key="req.id"
              class="card"
              @click="goToDetail(req.id)"
            >
              <div class="card-main">
                <h3 class="name">
                  {{ stripPrefix(req.name) }}
                  <t-tag theme="primary" size="small">需求</t-tag>
                </h3>
                <div class="card-bottom">
                  <div class="tags">
                    <t-tag v-if="req.hasDoc" theme="primary" variant="light" size="small">文档 {{ req.docList.length }}</t-tag>
                    <t-tag v-if="req.hasPrototype" theme="success" variant="light" size="small">原型 {{ req.prototypeCount || 0 }}</t-tag>
                  </div>
                  <div class="card-actions">
                    <span class="time">{{ formatRelativeTime(req.updateTime) }}</span>
                    <span class="star-action" @click.stop="handleToggleStar(req.name)">
                      <StarFilledIcon class="star starred" />
                    </span>
                  </div>
                </div>
              </div>
              <ChevronRightIcon class="arrow" />
            </div>
          </div>
        </div>
        <div v-if="starredRequirements.length" class="divider"></div>

        <!-- 未分组项目区域（最前面，不显示标题） -->
        <div v-if="data.ungrouped.length" class="section">
          <div class="grid">
            <template v-for="item in data.ungrouped" :key="item.id">
              <!-- 项目卡片 -->
              <div
                v-if="item.type === 'project'"
                class="card project-card"
                @click="openProjectDialog(item)"
              >
                <div class="card-main">
                  <h3 class="name">
                    {{ stripPrefix(item.name) }}
                    <t-tag theme="warning" variant="light" size="small">项目</t-tag>
                  </h3>
                  <div class="card-bottom">
                    <span class="req-count">{{ item.requirementCount }} 个需求</span>
                    <ChevronRightIcon class="expand-icon" />
                  </div>
                </div>
              </div>

              <!-- 独立需求卡片 -->
              <div
                v-else
                class="card"
                @click="goToDetail(item.id)"
              >
                <div class="card-main">
                  <h3 class="name">
                    {{ stripPrefix(item.name) }}
                    <t-tag theme="primary" size="small">需求</t-tag>
                  </h3>
                  <div class="card-bottom">
                    <div class="tags">
                      <t-tag v-if="item.hasDoc" theme="primary" variant="light" size="small">文档 {{ item.docList.length }}</t-tag>
                      <t-tag v-if="item.hasPrototype" theme="success" variant="light" size="small">原型 {{ item.prototypeCount || 0 }}</t-tag>
                    </div>
                    <div class="card-actions">
                      <span class="time">{{ formatRelativeTime(item.updateTime) }}</span>
                      <span class="star-action" @click.stop="handleToggleStar(item.name)">
                        <StarFilledIcon
                          v-if="stars.includes(item.name)"
                          class="star starred"
                        />
                        <StarIcon
                          v-else
                          class="star"
                        />
                      </span>
                    </div>
                  </div>
                </div>
                <ChevronRightIcon class="arrow" />
              </div>
            </template>
          </div>
        </div>

        <!-- 分类分组 -->
        <div v-for="category in data.categories" :key="category.id" class="section">
          <h2 class="section-title">
            {{ stripCategoryPrefix(category.name) }}
          </h2>
          <div class="divider"></div>
          <div class="grid">
            <template v-for="item in category.items" :key="item.id">
              <!-- 项目卡片 -->
              <div
                v-if="item.type === 'project'"
                class="card project-card"
                @click="openProjectDialog(item)"
              >
                <div class="card-main">
                  <h3 class="name">
                    {{ stripPrefix(item.name) }}
                    <t-tag theme="warning" variant="light" size="small">项目</t-tag>
                  </h3>
                  <div class="card-bottom">
                    <span class="req-count">{{ item.requirementCount }} 个需求</span>
                    <ChevronRightIcon class="expand-icon" />
                  </div>
                </div>
              </div>

              <!-- 独立需求卡片 -->
              <div
                v-else
                class="card"
                @click="goToDetail(item.id)"
              >
                <div class="card-main">
                  <h3 class="name">
                    {{ stripPrefix(item.name) }}
                    <t-tag theme="primary" size="small">需求</t-tag>
                  </h3>
                  <div class="card-bottom">
                    <div class="tags">
                      <t-tag v-if="item.hasDoc" theme="primary" variant="light" size="small">文档 {{ item.docList.length }}</t-tag>
                      <t-tag v-if="item.hasPrototype" theme="success" variant="light" size="small">原型 {{ item.prototypeCount || 0 }}</t-tag>
                    </div>
                    <div class="card-actions">
                      <span class="time">{{ formatRelativeTime(item.updateTime) }}</span>
                      <span class="star-action" @click.stop="handleToggleStar(item.name)">
                        <StarFilledIcon
                          v-if="stars.includes(item.name)"
                          class="star starred"
                        />
                        <StarIcon
                          v-else
                          class="star"
                        />
                      </span>
                    </div>
                  </div>
                </div>
                <ChevronRightIcon class="arrow" />
              </div>
            </template>
          </div>
        </div>
      </div>
    </main>

    <!-- 项目需求弹窗 -->
    <t-dialog
      v-model:visible="projectDialogVisible"
      :header="stripPrefix(currentProject?.name)"
      width="75%"
      class="project-dialog"
      :footer="false"
    >
      <div class="dialog-grid">
        <div
          v-for="req in currentProject?.requirements || []"
          :key="req.id"
          class="req-card"
          @click="goToDetail(req.id)"
        >
          <div class="req-card-main">
            <h4 class="req-name">
                {{ stripPrefix(req.name) }}
                <t-tag theme="primary" size="small">需求</t-tag>
              </h4>
            <div class="req-meta">
              <div class="req-tags">
                <t-tag v-if="req.hasDoc" theme="primary" variant="light" size="small">文档 {{ req.docList.length }}</t-tag>
                <t-tag v-if="req.hasPrototype" theme="success" variant="light" size="small">原型 {{ req.prototypeCount || 0 }}</t-tag>
              </div>
              <div class="req-actions">
                <span class="time">{{ formatRelativeTime(req.updateTime) }}</span>
                <span class="star-action" @click.stop="handleToggleStar(req.name)">
                  <StarFilledIcon
                    v-if="stars.includes(req.name)"
                    class="star starred"
                  />
                  <StarIcon
                    v-else
                    class="star"
                  />
                </span>
              </div>
            </div>
          </div>
          <ChevronRightIcon class="arrow" />
        </div>
      </div>
    </t-dialog>
    <!-- MCP 配置弹窗 -->
    <t-dialog
      v-model:visible="mcpDialogVisible"
      header="MCP 配置"
      width="560px"
      :footer="false"
    >
      <div class="mcp-content">
        <p class="mcp-desc">
          在 AI 工具中配置以下 MCP 服务地址，即可通过 AI 读取当前工作区的文档内容。
        </p>
        <div class="mcp-code-wrapper">
          <pre class="mcp-code"><code>{{ mcpConfigJson }}</code></pre>
          <t-button
            class="mcp-copy-btn"
            size="small"
            theme="default"
            @click="copyMcpConfig"
          >
            {{ copied ? '已复制' : '复制' }}
          </t-button>
        </div>
        <p class="mcp-note">
          <strong>说明：</strong>URL 会自动适配当前服务器地址和工作区（{{ currentWorkspace }}）。
        </p>
      </div>
    </t-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted, computed, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { getRequests } from '../api/requests.js';
import { getStars, toggleStar } from '../api/stars.js';
import { getWorkspaces } from '../api/workspaces.js';
import { FolderOpenIcon, ChevronRightIcon, ChevronDownIcon, StarIcon, StarFilledIcon, SettingIcon, InfoCircleIcon } from 'tdesign-icons-vue-next';

const router = useRouter();
const route = useRoute();
const data = ref({ categories: [], ungrouped: [], projectCount: 0, requirementCount: 0 });
const stars = ref([]);
const workspaces = ref([]);
const loading = ref(true);
const projectDialogVisible = ref(false);
const currentProject = ref(null);
const mcpDialogVisible = ref(false);
const copied = ref(false);

const currentWorkspace = computed(() => decodeURIComponent(route.params.workspace || ''));

const workspaceOptions = computed(() =>
  workspaces.value.map(ws => ({ content: ws, value: ws }))
);

function handleWorkspaceClick(data) {
  if (data.value !== currentWorkspace.value) {
    switchWorkspace(data.value);
  }
}

const isAdmin = computed(() => {
  return new URLSearchParams(window.location.search).get('admin') === '1';
});

// 去掉 P- 和 S- 前缀
function stripPrefix(name) {
  if (!name) return name;
  if (name.startsWith('P-') || name.startsWith('S-')) {
    return name.substring(2);
  }
  return name;
}

// 去掉 C- 前缀
function stripCategoryPrefix(name) {
  if (!name) return name;
  if (name.startsWith('C-')) {
    return name.substring(2);
  }
  return name;
}

// 所有需求（包括项目内的、分类内的）
const allRequirements = computed(() => {
  const reqs = [];
  for (const category of data.value.categories) {
    for (const item of category.items) {
      if (item.type === 'project') {
        reqs.push(...item.requirements);
      } else {
        reqs.push(item);
      }
    }
  }
  for (const item of data.value.ungrouped) {
    if (item.type === 'project') {
      reqs.push(...item.requirements);
    } else {
      reqs.push(item);
    }
  }
  return reqs;
});

// 已标星需求
const starredRequirements = computed(() => {
  return allRequirements.value.filter(req => stars.value.includes(req.name));
});

onMounted(async () => {
  try {
    workspaces.value = await getWorkspaces();

    if (currentWorkspace.value) {
      await loadWorkspaceData();
    } else {
      loading.value = false;
    }
  } catch (error) {
    console.error(error);
    loading.value = false;
  }
});

function openProjectDialog(project) {
  currentProject.value = project;
  projectDialogVisible.value = true;
}

function goToDetail(id) {
  let path = `/ws/${encodeURIComponent(currentWorkspace.value)}/view/${id}`;
  if (isAdmin.value) {
    path += '?admin=1';
  }
  router.push(path);
}

async function handleToggleStar(name) {
  if (!isAdmin.value) return;
  try {
    const result = await toggleStar(currentWorkspace.value, name);
    if (result.starred) {
      stars.value.push(name);
    } else {
      const index = stars.value.indexOf(name);
      if (index > -1) stars.value.splice(index, 1);
    }
  } catch (error) {
    console.error(error);
  }
}

function switchWorkspace(ws) {
  router.push(`/ws/${encodeURIComponent(ws)}`);
}

async function loadWorkspaceData() {
  if (!currentWorkspace.value) return;
  loading.value = true;
  try {
    const [result, starList] = await Promise.all([
      getRequests(currentWorkspace.value),
      getStars(currentWorkspace.value)
    ]);
    data.value = result;
    stars.value = starList;
    projectDialogVisible.value = false;
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
}

// 切换工作区时重新加载数据
watch(currentWorkspace, () => {
  loadWorkspaceData();
});

function formatRelativeTime(time) {
  const diff = Date.now() - new Date(time);
  const min = Math.floor(diff / 60000);
  const hour = Math.floor(min / 60);
  const day = Math.floor(hour / 24);

  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  if (hour < 24) return `${hour} 小时前`;
  if (day < 30) return `${day} 天前`;
  return new Date(time).toLocaleDateString('zh-CN');
}

// MCP 配置
const mcpConfigJson = computed(() => {
  const origin = window.location.origin;
  const ws = currentWorkspace.value;
  const config = {
    'PRD-MCP': {
      type: 'http',
      url: `${origin}/mcp/${ws}`
    }
  };
  return JSON.stringify(config, null, 2);
});

function copyMcpConfig() {
  const text = mcpConfigJson.value;
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => {
      copied.value = true;
      setTimeout(() => { copied.value = false; }, 2000);
    }).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand('copy');
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 2000);
  } catch {
    alert('复制失败，请手动复制');
  }
  document.body.removeChild(textarea);
}
</script>

<style scoped>
.home {
  min-height: 100vh;
  background: #f8f9fa;
}

/* 顶部栏 */
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 32px;
  background: #fff;
  border-bottom: 1px solid #e8e8e8;
  position: sticky;
  top: 0;
  z-index: 100;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
}

.logo {
  width: 28px;
  height: 28px;
  object-fit: contain;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.workspace-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  font-size: 14px;
  color: #4f46e5;
  background: #f0efff;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  user-select: none;
}

.workspace-trigger:hover {
  background: #e4e2ff;
}

.count {
  font-size: 14px;
  color: #666;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.admin-link {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--td-text-color-secondary);
  text-decoration: none;
  font-size: 13px;
  padding: 4px 8px;
  border-radius: 4px;
  transition: color 0.2s;
}
.admin-link:hover {
  color: var(--td-brand-color);
}

/* 主内容 */
.main {
  padding: 24px 32px;
  max-width: 1400px;
  margin: 0 auto;
}

/* 加载骨架 */
.loading {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.skeleton-card {
  height: 100px;
  background: #fff;
  border-radius: 12px;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
}

/* 空状态 */
.empty {
  text-align: center;
  padding: 120px 20px;
  color: #999;
}

.empty :deep(.t-icon) {
  margin-bottom: 16px;
}

.empty p {
  font-size: 14px;
}

/* 区域 */
.section {
  margin-bottom: 32px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: #666;
  margin: 0 0 16px 0;
  display: flex;
  align-items: center;
  gap: 6px;
}

.divider {
  height: 1px;
  background: #e8e8e8;
  margin-bottom: 16px;
}

.star-icon {
  color: #f59e0b;
}

/* 网格布局 */
.grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

/* 卡片样式 */
.card {
  background: #fff;
  border-radius: 12px;
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  border: 1px solid #e8e8e8;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  transition: all 0.2s ease;
  min-height: 100px;
}

.card:hover {
  border-color: #4f46e5;
  box-shadow: 0 4px 16px rgba(79, 70, 229, 0.15);
}

.card-main {
  flex: 1;
  min-width: 0;
}

.name {
  font-size: 15px;
  font-weight: 600;
  color: #1a1a1a;
  margin: 0 0 12px 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 8px;
}

.card-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.time {
  font-size: 12px;
  color: #999;
}

.tags {
  display: flex;
  gap: 6px;
}

.arrow {
  color: #ccc;
  font-size: 16px;
  transition: all 0.2s;
  flex-shrink: 0;
}

.card:hover .arrow {
  color: #4f46e5;
  transform: translateX(2px);
}

/* 标星图标 */
.star-action {
  display: inline-flex;
  cursor: pointer;
  padding: 2px;
}

.star {
  font-size: 18px;
  color: #ddd;
  cursor: pointer;
  transition: all 0.2s;
}

.star:hover,
.star-action:hover .star {
  color: #f59e0b;
}

.star.starred {
  color: #f59e0b;
}

/* 项目卡片 */
.project-card {
  background: #fff;
  border: 1px dashed #d0d0d0;
}

.project-card:hover {
  border-color: #4f46e5;
  border-style: solid;
}

.project-card .req-count {
  color: #666;
  font-size: 13px;
}

.project-card .expand-icon {
  color: #999;
}

/* 弹窗样式 */
:deep(.project-dialog) {
  border-radius: 12px;
}

:deep(.project-dialog .t-dialog__header) {
  padding: 20px 24px 16px;
  border-bottom: 1px solid #f0f0f0;
}

:deep(.project-dialog .t-dialog__header-content) {
  font-size: 18px;
  font-weight: 600;
}

:deep(.project-dialog .t-dialog__body) {
  padding: 20px 24px;
}

.dialog-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

/* 需求卡片 */
.req-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px;
  background: #fff;
  border-radius: 8px;
  cursor: pointer;
  border: 1px solid #e8e8e8;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  transition: all 0.2s;
}

.req-card:hover {
  background: #f8f9fa;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.req-card-main {
  flex: 1;
  min-width: 0;
}

.req-name {
  font-size: 15px;
  font-weight: 500;
  color: #333;
  margin: 0 0 8px 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.req-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.req-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.req-tags {
  display: flex;
  gap: 6px;
}

/* MCP 提示按钮 */
.mcp-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  font-size: 13px;
  color: #666;
  background: #f5f5f5;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  user-select: none;
}

.mcp-trigger:hover {
  color: #4f46e5;
  background: #eef2ff;
}

/* MCP 弹窗内容 */
.mcp-content {
  padding: 4px 0;
}

.mcp-desc {
  font-size: 14px;
  color: #666;
  margin: 0 0 16px 0;
  line-height: 1.6;
}

.mcp-code-wrapper {
  position: relative;
  margin-bottom: 16px;
}

.mcp-code {
  background: #1e1e2e;
  color: #cdd6f4;
  padding: 16px;
  border-radius: 8px;
  overflow-x: auto;
  font-size: 13px;
  line-height: 1.6;
  margin: 0;
}

.mcp-code code {
  font-family: 'Cascadia Code', 'Fira Code', 'Consolas', monospace;
}

.mcp-copy-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  opacity: 0.8;
}

.mcp-copy-btn:hover {
  opacity: 1;
}

.mcp-note {
  font-size: 13px;
  color: #999;
  margin: 0;
  line-height: 1.6;
}

.mcp-note strong {
  color: #666;
}

/* 响应式 */
@media (max-width: 1200px) {
  .grid {
    grid-template-columns: repeat(3, 1fr);
  }
  .dialog-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 600px) {
  .header {
    padding: 16px 20px;
  }

  .main {
    padding: 16px 20px;
  }

  .grid {
    grid-template-columns: 1fr;
  }
}
</style>