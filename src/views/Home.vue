<template>
  <div class="home">
    <!-- 简洁顶部栏 -->
    <header class="header">
      <div class="brand">
        <el-icon :size="24"><Collection /></el-icon>
        <span>PRD Cloud</span>
      </div>
      <div v-if="requests.length" class="count">{{ requests.length }} 个项目</div>
    </header>

    <main class="main">
      <!-- 加载中 -->
      <div v-if="loading" class="loading">
        <div v-for="i in 6" :key="i" class="skeleton-card"></div>
      </div>

      <!-- 空状态 -->
      <div v-else-if="requests.length === 0" class="empty">
        <el-icon :size="48"><FolderOpened /></el-icon>
        <p>将文件夹放入 data/ 目录即可开始</p>
      </div>

      <!-- 项目列表 -->
      <div v-else>
        <!-- 已标星区域 -->
        <div v-if="starredRequests.length" class="section">
          <h2 class="section-title">⭐ 已标星</h2>
          <div class="grid">
            <div
              v-for="req in starredRequests"
              :key="req.id"
              class="card"
              @click="goToDetail(req.id)"
            >
              <div class="card-top">
                <h3 class="name">{{ req.name }}</h3>
                <div class="card-top-right">
                  <el-icon
                    class="star-icon starred"
                    @click.stop="handleToggleStar(req.name)"
                  ><StarFilled /></el-icon>
                  <span class="time" :title="formatAbsoluteTime(req.updateTime)">
                    {{ formatRelativeTime(req.updateTime) }}
                  </span>
                </div>
              </div>
              <div class="card-bottom">
                <div class="tags">
                  <span v-if="req.hasDoc" class="tag doc">
                    <el-icon><Document /></el-icon>
                    {{ req.docList.length }}
                  </span>
                  <span v-if="req.hasPrototype" class="tag prototype">
                    <el-icon><Monitor /></el-icon>
                    {{ req.prototypeCount || 0 }}
                  </span>
                </div>
                <el-icon class="arrow"><ArrowRight /></el-icon>
              </div>
            </div>
          </div>
        </div>

        <!-- 其他项目区域 -->
        <div v-if="otherRequests.length" class="section">
          <div class="grid">
            <div
              v-for="req in otherRequests"
              :key="req.id"
              class="card"
              @click="goToDetail(req.id)"
            >
              <div class="card-top">
                <h3 class="name">{{ req.name }}</h3>
                <div class="card-top-right">
                  <el-icon
                    class="star-icon"
                    @click.stop="handleToggleStar(req.name)"
                  ><Star /></el-icon>
                  <span class="time" :title="formatAbsoluteTime(req.updateTime)">
                    {{ formatRelativeTime(req.updateTime) }}
                  </span>
                </div>
              </div>
              <div class="card-bottom">
                <div class="tags">
                  <span v-if="req.hasDoc" class="tag doc">
                    <el-icon><Document /></el-icon>
                    {{ req.docList.length }}
                  </span>
                  <span v-if="req.hasPrototype" class="tag prototype">
                    <el-icon><Monitor /></el-icon>
                    {{ req.prototypeCount || 0 }}
                  </span>
                </div>
                <el-icon class="arrow"><ArrowRight /></el-icon>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import { getRequests } from '../api/requests.js';
import { getStars, toggleStar } from '../api/stars.js';
import { Collection, FolderOpened, Document, Monitor, ArrowRight, Star, StarFilled } from '@element-plus/icons-vue';

const router = useRouter();
const requests = ref([]);
const stars = ref([]);
const loading = ref(true);

// 已标星项目
const starredRequests = computed(() => {
  return requests.value.filter(req => stars.value.includes(req.name));
});

// 未标星项目
const otherRequests = computed(() => {
  return requests.value.filter(req => !stars.value.includes(req.name));
});

onMounted(async () => {
  try {
    const [reqs, starList] = await Promise.all([
      getRequests(),
      getStars()
    ]);
    requests.value = reqs;
    stars.value = starList;
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
});

function goToDetail(id) {
  router.push(`/view/${id}`);
}

async function handleToggleStar(name) {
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

function formatAbsoluteTime(time) {
  return new Date(time).toLocaleString('zh-CN');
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
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.skeleton-card {
  height: 120px;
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

/* 项目网格 */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

/* 区域 */
.section {
  margin-bottom: 32px;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: #1a1a1a;
  margin: 0 0 16px 0;
}

/* 项目卡片 */
.card {
  background: #fff;
  border-radius: 12px;
  padding: 20px;
  cursor: pointer;
  border: 1px solid #e8e8e8;
  transition: all 0.2s ease;
}

.card:hover {
  border-color: #4f46e5;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.1);
}

.card-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
}

.card-top-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.star-icon {
  font-size: 18px;
  color: #ccc;
  cursor: pointer;
  transition: all 0.2s;
}

.star-icon:hover {
  color: #f59e0b;
  transform: scale(1.1);
}

.star-icon.starred {
  color: #f59e0b;
}

.name {
  font-size: 16px;
  font-weight: 600;
  color: #1a1a1a;
  margin: 0;
  line-height: 1.4;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.time {
  font-size: 12px;
  color: #999;
  white-space: nowrap;
  flex-shrink: 0;
}

.card-bottom {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.tags {
  display: flex;
  gap: 8px;
}

.tag {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
}

.tag.doc {
  background: #eef2ff;
  color: #4f46e5;
}

.tag.prototype {
  background: #d1fae5;
  color: #059669;
}

.tag :deep(.el-icon) {
  font-size: 14px;
}

.arrow {
  color: #ccc;
  font-size: 16px;
  transition: all 0.2s;
}

.card:hover .arrow {
  color: #4f46e5;
  transform: translateX(4px);
}

/* 响应式 */
@media (max-width: 768px) {
  .header {
    padding: 16px 20px;
  }

  .main {
    padding: 16px 20px;
  }

  .grid,
  .loading {
    grid-template-columns: 1fr;
  }
}
</style>
