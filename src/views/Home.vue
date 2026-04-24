<template>
  <div class="home">
    <!-- 简洁顶部栏 -->
    <header class="header">
      <div class="brand">
        <el-icon :size="24"><Collection /></el-icon>
        <span>PRD Cloud</span>
      </div>
      <div v-if="data.projectCount > 0" class="count">
        {{ data.projectCount }} 个项目（含 {{ data.requirementCount }} 个需求）
      </div>
    </header>

    <main class="main">
      <!-- 加载中 -->
      <div v-if="loading" class="loading">
        <div v-for="i in 8" :key="i" class="skeleton-card"></div>
      </div>

      <!-- 空状态 -->
      <div v-else-if="data.items.length === 0" class="empty">
        <el-icon :size="48"><FolderOpened /></el-icon>
        <p>将 P- 或 S- 开头的文件夹放入 data/ 目录即可开始</p>
      </div>

      <!-- 项目列表 -->
      <div v-else>
        <!-- 已标星快捷入口 -->
        <div v-if="starredRequirements.length" class="section">
          <h2 class="section-title">
            <el-icon class="star-icon"><StarFilled /></el-icon>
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
                  <span class="type-tag requirement">需求</span>
                </h3>
                <div class="card-bottom">
                  <div class="tags">
                    <span v-if="req.hasDoc" class="tag doc">文档 {{ req.docList.length }}</span>
                    <span v-if="req.hasPrototype" class="tag prototype">原型 {{ req.prototypeCount || 0 }}</span>
                  </div>
                  <div class="card-actions">
                    <span class="time">{{ formatRelativeTime(req.updateTime) }}</span>
                    <el-icon class="star starred" @click.stop="handleToggleStar(req.name)"><StarFilled /></el-icon>
                  </div>
                </div>
              </div>
              <el-icon class="arrow"><ArrowRight /></el-icon>
            </div>
          </div>
        </div>

        <!-- 全部项目区域 -->
        <div v-if="data.items.length" class="section">
          <h2 class="section-title">全部</h2>
          <div class="grid">
            <template v-for="item in otherItems" :key="item.id">
              <!-- 项目卡片 -->
              <div
                v-if="item.type === 'project'"
                class="card project-card"
                @click="openProjectDialog(item)"
              >
                <div class="card-main">
                  <h3 class="name">
                    {{ stripPrefix(item.name) }}
                    <span class="type-tag project">项目</span>
                  </h3>
                  <div class="card-bottom">
                    <span class="req-count">{{ item.requirementCount }} 个需求</span>
                    <el-icon class="expand-icon"><ArrowRight /></el-icon>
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
                    <span class="type-tag requirement">需求</span>
                  </h3>
                  <div class="card-bottom">
                    <div class="tags">
                      <span v-if="item.hasDoc" class="tag doc">文档 {{ item.docList.length }}</span>
                      <span v-if="item.hasPrototype" class="tag prototype">原型 {{ item.prototypeCount || 0 }}</span>
                    </div>
                    <div class="card-actions">
                      <span class="time">{{ formatRelativeTime(item.updateTime) }}</span>
                      <el-icon
                        class="star"
                        :class="{ starred: stars.includes(item.name) }"
                        @click.stop="handleToggleStar(item.name)"
                      ><StarFilled v-if="stars.includes(item.name)" /><Star v-else /></el-icon>
                    </div>
                  </div>
                </div>
                <el-icon class="arrow"><ArrowRight /></el-icon>
              </div>
            </template>
          </div>
        </div>
      </div>
    </main>

    <!-- 项目需求弹窗 -->
    <el-dialog
      v-model="projectDialogVisible"
      :title="stripPrefix(currentProject?.name)"
      width="800px"
      class="project-dialog"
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
                <span class="mini-tag requirement">需求</span>
              </h4>
            <div class="req-meta">
              <div class="req-tags">
                <span v-if="req.hasDoc" class="mini-tag doc">文档</span>
                <span v-if="req.hasPrototype" class="mini-tag prototype">原型</span>
              </div>
              <div class="req-actions">
                <span class="time">{{ formatRelativeTime(req.updateTime) }}</span>
                <el-icon
                  class="star"
                  :class="{ starred: stars.includes(req.name) }"
                  @click.stop="handleToggleStar(req.name)"
                ><StarFilled v-if="stars.includes(req.name)" /><Star v-else /></el-icon>
              </div>
            </div>
          </div>
          <el-icon class="arrow"><ArrowRight /></el-icon>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import { getRequests } from '../api/requests.js';
import { getStars, toggleStar } from '../api/stars.js';
import { Collection, FolderOpened, ArrowRight, Star, StarFilled } from '@element-plus/icons-vue';

const router = useRouter();
const data = ref({ items: [], projectCount: 0, requirementCount: 0 });
const stars = ref([]);
const loading = ref(true);
const projectDialogVisible = ref(false);
const currentProject = ref(null);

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

// 所有需求（包括项目内的）
const allRequirements = computed(() => {
  const reqs = [];
  for (const item of data.value.items) {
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

// 其他项目/需求（全部显示）
const otherItems = computed(() => {
  return data.value.items;
});

onMounted(async () => {
  try {
    const [result, starList] = await Promise.all([
      getRequests(),
      getStars()
    ]);
    data.value = result;
    stars.value = starList;
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
});

function openProjectDialog(project) {
  currentProject.value = project;
  projectDialogVisible.value = true;
}

function goToDetail(id) {
  let path = `/view/${id}`;
  if (isAdmin.value) {
    path += '?admin=1';
  }
  router.push(path);
}

async function handleToggleStar(name) {
  if (!isAdmin.value) return;
  try {
    const result = await toggleStar(name);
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

.brand :deep(.el-icon) {
  color: #4f46e5;
}

.count {
  font-size: 14px;
  color: #666;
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

.empty :deep(.el-icon) {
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

.type-tag {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: 500;
  flex-shrink: 0;
}

.type-tag.project {
  background: #fef3c7;
  color: #d97706;
}

.type-tag.requirement {
  background: #dbeafe;
  color: #2563eb;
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

.tag {
  font-size: 12px;
  padding: 3px 8px;
  border-radius: 4px;
}

.tag.doc {
  background: #eef2ff;
  color: #4f46e5;
}

.tag.prototype {
  background: #d1fae5;
  color: #059669;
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
.star {
  font-size: 18px;
  color: #ddd;
  cursor: pointer;
  transition: all 0.2s;
}

.star:hover {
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

:deep(.project-dialog .el-dialog__header) {
  padding: 20px 24px 16px;
  border-bottom: 1px solid #f0f0f0;
}

:deep(.project-dialog .el-dialog__title) {
  font-size: 18px;
  font-weight: 600;
}

:deep(.project-dialog .el-dialog__body) {
  padding: 20px 24px;
}

.dialog-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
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

.mini-tag {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 4px;
}

.mini-tag.doc {
  background: #eef2ff;
  color: #4f46e5;
}

.mini-tag.prototype {
  background: #d1fae5;
  color: #059669;
}

.mini-tag.requirement {
  background: #dbeafe;
  color: #2563eb;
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