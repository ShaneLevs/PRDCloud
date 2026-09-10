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
          v-if="workspaces.length"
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
      <div v-else-if="!data.items.length" class="empty">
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
                    <t-tag theme="primary" variant="light" size="small">文档 {{ req.docList.length }}</t-tag>
                    <t-tag theme="success" variant="light" size="small">原型 {{ req.prototypeCount || 0 }}</t-tag>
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

        <!-- 分组区域 -->
        <draggable
          v-if="groups.length"
          v-model="groups"
          item-key="name"
          handle=".group-drag-handle"
          :disabled="!isAdmin"
          ghost-class="group-ghost"
          @start="isDraggingGroups = true"
          @end="handleGroupDragEnd"
        >
          <template #item="{ element: group }">
            <div class="section group-section">
              <h2 class="section-title group-title">
                <span v-if="isAdmin" class="group-drag-handle" title="拖拽排序">⠿</span>
                <!-- 分组名：普通模式 -->
                <template v-if="!editingGroupName || editingGroupName !== group.name">
                  {{ group.name }}
                  <span v-if="isAdmin" class="group-edit-icon" @click="startEditGroupName(group)" title="编辑分组名">
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  </span>
                </template>
                <!-- 分组名：编辑模式 -->
                <template v-else>
                  <span class="group-name-edit">
                    <t-input v-model="editingGroupNewName" size="small" class="group-name-input" @keyup.enter="saveGroupName(group)" @keyup.escape="cancelEditGroupName" />
                    <t-button variant="text" size="small" theme="primary" @click="saveGroupName(group)">确认</t-button>
                    <t-button variant="text" size="small" @click="cancelEditGroupName">取消</t-button>
                  </span>
                </template>
                <span class="group-count">{{ getGroupItems(group).length }}</span>
                <span v-if="isAdmin" class="group-actions">
                  <t-popconfirm theme="warning" content="确定解散该分组？成员不会被删除。" @confirm="handleDeleteGroup(group)">
                    <t-button variant="text" size="small" theme="danger">解散分组</t-button>
                  </t-popconfirm>
                </span>
              </h2>
              <div class="divider"></div>
              <div class="grid">
                <template v-for="item in getGroupItems(group)" :key="item.id">
                  <!-- 项目卡片 -->
                  <div
                    v-if="item.type === 'project'"
                    class="card project-card"
                    @click="openProjectDialog(item)"
                  >
                    <div v-if="isAdmin" class="card-top-actions" @click.stop>
                      <t-popconfirm theme="warning" content="确定将该项移出分组？" @confirm="handleRemoveFromGroup(group, item.id)">
                        <CloseIcon class="card-action-icon card-action-remove" title="移出分组" />
                      </t-popconfirm>
                    </div>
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

                  <!-- 需求卡片 -->
                  <div
                    v-else
                    class="card"
                    @click="goToDetail(item.id)"
                  >
                    <div v-if="isAdmin" class="card-top-actions" @click.stop>
                      <t-popconfirm theme="warning" content="确定将该项移出分组？" @confirm="handleRemoveFromGroup(group, item.id)">
                        <CloseIcon class="card-action-icon card-action-remove" title="移出分组" />
                      </t-popconfirm>
                    </div>
                    <div class="card-main">
                      <h3 class="name">
                        {{ stripPrefix(item.name) }}
                        <t-tag theme="primary" size="small">需求</t-tag>
                      </h3>
                      <div class="card-bottom">
                        <div class="tags">
                          <t-tag theme="primary" variant="light" size="small">文档 {{ item.docList.length }}</t-tag>
                          <t-tag theme="success" variant="light" size="small">原型 {{ item.prototypeCount || 0 }}</t-tag>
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
          </template>
        </draggable>

        <!-- 新建分组按钮（管理员） -->
        <div v-if="isAdmin && groups.length" class="section">
          <t-button variant="outline" @click="openCreateGroupDialog">+ 新建分组</t-button>
        </div>

        <!-- 未分组区域 -->
        <div v-if="ungroupedItems.length" class="section">
          <h2 v-if="groups.length" class="section-title">
            未分组
          </h2>
          <div v-if="groups.length" class="divider"></div>
          <div class="grid">
            <template v-for="item in ungroupedItems" :key="item.id">
              <!-- 项目卡片 -->
              <div
                v-if="item.type === 'project'"
                class="card project-card"
                @click="openProjectDialog(item)"
              >
                <div v-if="isAdmin" class="card-top-actions" @click.stop>
                  <AddIcon class="card-action-icon card-action-add" title="加入分组" @click="openAddToGroupDialog(item)" />
                </div>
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

              <!-- 需求卡片 -->
              <div
                v-else
                class="card"
                @click="goToDetail(item.id)"
              >
                <div v-if="isAdmin" class="card-top-actions" @click.stop>
                  <AddIcon class="card-action-icon card-action-add" title="加入分组" @click="openAddToGroupDialog(item)" />
                </div>
                <div class="card-main">
                  <h3 class="name">
                    {{ stripPrefix(item.name) }}
                    <t-tag theme="primary" size="small">需求</t-tag>
                  </h3>
                  <div class="card-bottom">
                    <div class="tags">
                      <t-tag theme="primary" variant="light" size="small">文档 {{ item.docList.length }}</t-tag>
                      <t-tag theme="success" variant="light" size="small">原型 {{ item.prototypeCount || 0 }}</t-tag>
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

        <!-- 管理员新建分组按钮（无分组时） -->
        <div v-if="isAdmin && !groups.length" class="section">
          <t-button variant="outline" @click="openCreateGroupDialog">+ 新建分组</t-button>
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
                <t-tag theme="primary" variant="light" size="small">文档 {{ req.docList.length }}</t-tag>
                <t-tag theme="success" variant="light" size="small">原型 {{ req.prototypeCount || 0 }}</t-tag>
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
      width="620px"
      :footer="false"
    >
      <div class="mcp-content">
        <p class="mcp-desc">
          在 AI 工具中配置以下 MCP 服务地址，即可通过 AI 读取文档内容。
        </p>

        <!-- 调用量统计（所有工作空间合计） -->
        <div class="mcp-section mcp-usage" v-if="mcpUsage">
          <div class="mcp-usage-total">
            <span class="mcp-usage-num">{{ mcpUsage.total }}</span>
            <span class="mcp-usage-label">累计调用次数</span>
          </div>
          <div class="mcp-usage-detail" v-if="mcpUsage.total > 0">
            最近调用：{{ formatRelativeTime(mcpUsage.lastCallAt) }}
            <template v-if="mcpUsage.tools.read_file"> · read_file {{ mcpUsage.tools.read_file }} 次</template>
            <template v-if="mcpUsage.tools.list_files"> · list_files {{ mcpUsage.tools.list_files }} 次</template>
          </div>
          <div class="mcp-usage-detail" v-else>
            尚无调用记录
          </div>
        </div>

        <!-- 全局 MCP：支持所有工作空间 -->
        <div class="mcp-section">
          <h4 class="mcp-section-title">全局（支持所有工作空间）</h4>
          <div class="mcp-code-wrapper">
            <pre class="mcp-code"><code>{{ globalMcpConfig }}</code></pre>
            <t-button
              class="mcp-copy-btn"
              size="small"
              theme="default"
              @click="copyText(globalMcpConfig, 'globalCopied')"
            >
              {{ globalCopied ? '已复制' : '复制' }}
            </t-button>
          </div>
        </div>

        <!-- 单工作空间 MCP -->
        <div class="mcp-section" v-if="currentWorkspace">
          <h4 class="mcp-section-title">单工作空间（{{ currentWorkspace }}）</h4>
          <div class="mcp-code-wrapper">
            <pre class="mcp-code"><code>{{ singleMcpConfig }}</code></pre>
            <t-button
              class="mcp-copy-btn"
              size="small"
              theme="default"
              @click="copyText(singleMcpConfig, 'singleCopied')"
            >
              {{ singleCopied ? '已复制' : '复制' }}
            </t-button>
          </div>
        </div>

        <p class="mcp-note">
          <strong>说明：</strong>全局 MCP 可访问所有工作空间，调用工具时需指定 <code>workspace</code> 参数。单工作空间 MCP 无需指定工作空间。
        </p>
      </div>
    </t-dialog>

    <!-- 分组编辑/新建弹窗 -->
    <t-dialog
      v-model:visible="groupDialogVisible"
      :header="groupDialogTitle"
      width="560px"
      class="group-dialog"
      :footer="false"
    >
      <div class="group-form">
        <div class="group-form-field">
          <label class="group-form-label">分组名称</label>
          <t-input v-model="groupFormName" placeholder="输入分组名称" />
        </div>
        <div v-if="groupFormItems.length" class="group-form-field">
          <label class="group-form-label">分组成员</label>
          <div class="group-member-list">
            <div v-for="(itemId, index) in groupFormItems" :key="itemId" class="group-member-item">
              <span class="group-member-name">{{ getItemName(itemId) }}</span>
              <t-button variant="text" size="small" theme="danger" @click="removeGroupItem(index)">移除</t-button>
            </div>
          </div>
        </div>
        <div class="group-form-actions">
          <t-button theme="primary" @click="handleSaveGroup">保存</t-button>
          <t-button variant="outline" @click="groupDialogVisible = false">取消</t-button>
        </div>
      </div>
    </t-dialog>

    <!-- 加入分组弹窗 -->
    <t-dialog
      v-model:visible="addToGroupDialogVisible"
      header="加入分组"
      width="420px"
      class="add-to-group-dialog"
      :footer="false"
    >
      <div class="add-to-group-content">
        <div v-if="groups.length" class="add-to-group-list">
          <div
            v-for="group in groups"
            :key="group.name"
            class="add-to-group-item"
            @click="handleAddToGroup(group.name)"
          >
            <span class="add-to-group-name">{{ group.name }}</span>
            <span class="add-to-group-count">{{ group.items.length }} 项</span>
          </div>
        </div>
        <div v-else class="add-to-group-empty">暂无分组，请创建新分组</div>
        <div class="divider" style="margin: 12px 0;"></div>
        <div class="add-to-group-new">
          <t-input v-model="newGroupName" placeholder="新建分组名称" />
          <t-button theme="primary" size="small" @click="handleCreateAndAddToGroup">创建并加入</t-button>
        </div>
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
import { getGroups, createGroup, updateGroup, deleteGroup, reorderGroups } from '../api/groups.js';
import { getMcpUsageStats } from '../api/mcp.js';
import { MessagePlugin, Popconfirm } from 'tdesign-vue-next';
import draggable from 'vuedraggable';
import { FolderOpenIcon, ChevronRightIcon, ChevronDownIcon, StarIcon, StarFilledIcon, SettingIcon, InfoCircleIcon, CloseIcon, AddIcon } from 'tdesign-icons-vue-next';

const router = useRouter();
const route = useRoute();
const data = ref({ items: [], projectCount: 0, requirementCount: 0 });
const stars = ref([]);
const groups = ref([]);
const workspaces = ref([]);
const loading = ref(true);
const projectDialogVisible = ref(false);
const currentProject = ref(null);
const mcpDialogVisible = ref(false);

const currentWorkspace = computed(() => decodeURIComponent(route.params.workspace || ''));

const workspaceOptions = computed(() =>
  workspaces.value.map(ws => ({ content: ws.name, value: ws.name }))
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

// 已被分组的 item id 集合
const groupedItemIds = computed(() => {
  const ids = new Set();
  for (const group of groups.value) {
    for (const itemId of group.items) {
      ids.add(itemId);
    }
  }
  return ids;
});

// 未分组的 items
const ungroupedItems = computed(() => {
  return data.value.items.filter(item => !groupedItemIds.value.has(item.id));
});

// 分组管理弹窗状态
const groupDialogVisible = ref(false);
const groupDialogTitle = ref('');
const editingGroup = ref(null); // null = 新建, 非null = 编辑
const groupFormName = ref('');
const groupFormItems = ref([]);

// 加入分组弹窗状态
const addToGroupDialogVisible = ref(false);
const addToGroupTarget = ref(null); // 要加入分组的 item
const newGroupName = ref('');

// 分组排序拖拽状态
const isDraggingGroups = ref(false);

// 分组名内联编辑状态
const editingGroupName = ref(null); // 正在编辑的分组名，null 表示未编辑
const editingGroupNewName = ref('');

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

// === 分组管理 ===

// 打开新建分组弹窗
function openCreateGroupDialog() {
  editingGroup.value = null;
  groupFormName.value = '';
  groupFormItems.value = [];
  groupDialogTitle.value = '新建分组';
  groupDialogVisible.value = true;
}

// 打开编辑分组弹窗
function openEditGroupDialog(group) {
  editingGroup.value = group;
  groupFormName.value = group.name;
  groupFormItems.value = [...group.items];
  groupDialogTitle.value = '编辑分组';
  groupDialogVisible.value = true;
}

// 获取 item 名称用于显示
function getItemName(itemId) {
  const item = data.value.items.find(i => i.id === itemId);
  return item ? stripPrefix(item.name) : itemId;
}

// 移除分组中的成员
function removeGroupItem(index) {
  groupFormItems.value.splice(index, 1);
}

// 保存分组（新建或编辑）
async function handleSaveGroup() {
  const name = groupFormName.value.trim();
  if (!name) {
    MessagePlugin.error('分组名称不能为空');
    return;
  }

  try {
    if (editingGroup.value) {
      // 编辑：更新名称和 items
      const result = await updateGroup(currentWorkspace.value, editingGroup.value.name, {
        newName: name,
        items: groupFormItems.value
      });
      groups.value = result.groups;
      MessagePlugin.success('分组已更新');
    } else {
      // 新建
      const result = await createGroup(currentWorkspace.value, name);
      // 新建后如果有成员，更新 items
      if (groupFormItems.value.length > 0) {
        const updateResult = await updateGroup(currentWorkspace.value, name, {
          items: groupFormItems.value
        });
        groups.value = updateResult.groups;
      } else {
        groups.value = result.groups;
      }
      MessagePlugin.success('分组已创建');
    }
    groupDialogVisible.value = false;
  } catch (error) {
    MessagePlugin.error(error.message);
  }
}

// 删除分组
async function handleDeleteGroup(group) {
  try {
    const result = await deleteGroup(currentWorkspace.value, group.name);
    groups.value = result.groups;
    MessagePlugin.success('分组已解散');
  } catch (error) {
    MessagePlugin.error(error.message);
  }
}

// 开始编辑分组名
function startEditGroupName(group) {
  editingGroupName.value = group.name;
  editingGroupNewName.value = group.name;
}

// 保存分组名
async function saveGroupName(group) {
  const newName = editingGroupNewName.value.trim();
  if (!newName) {
    MessagePlugin.error('分组名称不能为空');
    return;
  }
  if (newName === group.name) {
    editingGroupName.value = null;
    return;
  }
  try {
    const result = await updateGroup(currentWorkspace.value, group.name, { newName });
    groups.value = result.groups;
    editingGroupName.value = null;
    MessagePlugin.success('分组名已更新');
  } catch (error) {
    MessagePlugin.error(error.message);
  }
}

// 取消编辑分组名
function cancelEditGroupName() {
  editingGroupName.value = null;
}

// 将 item 从分组中移除
async function handleRemoveFromGroup(group, itemId) {
  try {
    const newItems = group.items.filter(id => id !== itemId);
    const result = await updateGroup(currentWorkspace.value, group.name, { items: newItems });
    groups.value = result.groups;
    MessagePlugin.success('已移出分组');
  } catch (error) {
    MessagePlugin.error(error.message);
  }
}

// 分组排序变更
async function handleGroupDragEnd() {
  isDraggingGroups.value = false;
  try {
    const orderedNames = groups.value.map(g => g.name);
    const result = await reorderGroups(currentWorkspace.value, orderedNames);
    groups.value = result.groups;
  } catch (error) {
    MessagePlugin.error('排序保存失败');
  }
}

// 打开加入分组弹窗
function openAddToGroupDialog(item) {
  addToGroupTarget.value = item;
  newGroupName.value = '';
  addToGroupDialogVisible.value = true;
}

// 将 item 加入指定分组
async function handleAddToGroup(groupName) {
  if (!addToGroupTarget.value) return;
  const group = groups.value.find(g => g.name === groupName);
  if (!group) return;
  if (group.items.includes(addToGroupTarget.value.id)) {
    MessagePlugin.warning('该项目已在该分组中');
    return;
  }

  try {
    const result = await updateGroup(currentWorkspace.value, groupName, {
      items: [...group.items, addToGroupTarget.value.id]
    });
    groups.value = result.groups;
    addToGroupDialogVisible.value = false;
    MessagePlugin.success(`已加入「${groupName}」`);
  } catch (error) {
    MessagePlugin.error(error.message);
  }
}

// 新建分组并将当前 item 加入
async function handleCreateAndAddToGroup() {
  const name = newGroupName.value.trim();
  if (!name) {
    MessagePlugin.error('分组名称不能为空');
    return;
  }
  try {
    const result = await createGroup(currentWorkspace.value, name);
    groups.value = result.groups;
    // 然后加入
    await handleAddToGroup(name);
    newGroupName.value = '';
  } catch (error) {
    MessagePlugin.error(error.message);
  }
}

// 获取分组中的 items 详情
function getGroupItems(group) {
  return group.items
    .map(id => data.value.items.find(item => item.id === id))
    .filter(Boolean);
}

function switchWorkspace(ws) {
  router.push(`/ws/${encodeURIComponent(ws)}`);
}

async function loadWorkspaceData() {
  if (!currentWorkspace.value) return;
  loading.value = true;
  try {
    const [result, starList, groupList] = await Promise.all([
      getRequests(currentWorkspace.value),
      getStars(currentWorkspace.value),
      getGroups(currentWorkspace.value)
    ]);
    data.value = result;
    stars.value = starList;
    groups.value = groupList;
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
const globalCopied = ref(false);
const singleCopied = ref(false);

// MCP 调用量统计（所有工作空间合计）
const mcpUsage = ref(null);

async function loadMcpUsage() {
  try {
    mcpUsage.value = await getMcpUsageStats();
  } catch (error) {
    console.error('加载 MCP 调用统计失败:', error);
  }
}

watch(mcpDialogVisible, (visible) => {
  if (visible) loadMcpUsage();
});

const globalMcpConfig = computed(() => {
  const origin = window.location.origin;
  const config = {
    'PRD-MCP': {
      type: 'http',
      url: `${origin}/mcp/`
    }
  };
  return JSON.stringify(config, null, 2);
});

const singleMcpConfig = computed(() => {
  const origin = window.location.origin;
  const ws = currentWorkspace.value;
  const found = workspaces.value.find(w => w.name === ws);
  const initials = found?.initials || ws.toUpperCase();
  const config = {
    [`PRD-MCP-${initials}`]: {
      type: 'http',
      url: `${origin}/mcp/${ws}`
    }
  };
  return JSON.stringify(config, null, 2);
});

function copyText(text, stateKey) {
  const copy = () => {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    } else {
      return new Promise((resolve, reject) => {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        try {
          document.execCommand('copy');
          resolve();
        } catch (e) {
          reject(e);
        }
        document.body.removeChild(textarea);
      });
    }
  };

  copy().then(() => {
    if (stateKey === 'globalCopied') globalCopied.value = true;
    else singleCopied.value = true;
    setTimeout(() => {
      if (stateKey === 'globalCopied') globalCopied.value = false;
      else singleCopied.value = false;
    }, 2000);
  }).catch(() => {
    alert('复制失败，请手动复制');
  });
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
  position: relative;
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

.mcp-section {
  margin-bottom: 20px;
}

.mcp-usage {
  padding: 12px 16px;
  background: #f8f9fc;
  border: 1px solid #e8eaf2;
  border-radius: 8px;
}

.mcp-usage-total {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.mcp-usage-num {
  font-size: 24px;
  font-weight: 700;
  color: #4f46e5;
  font-family: 'Cascadia Code', 'Fira Code', 'Consolas', monospace;
}

.mcp-usage-label {
  font-size: 13px;
  color: #666;
}

.mcp-usage-detail {
  font-size: 12px;
  color: #999;
  margin-top: 4px;
}

.mcp-section-title {
  font-size: 14px;
  font-weight: 600;
  color: #333;
  margin: 0 0 8px 0;
  padding: 6px 10px;
  background: #f3f4f6;
  border-radius: 6px;
}

.mcp-code-wrapper {
  position: relative;
  margin-bottom: 4px;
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

/* 分组区域 */
.group-section {
  position: relative;
}

.group-title {
  display: flex;
  align-items: center;
  gap: 6px;
}

.group-drag-handle {
  cursor: grab;
  color: #ccc;
  font-size: 16px;
  line-height: 1;
  user-select: none;
  transition: color 0.2s;
}

.group-drag-handle:hover {
  color: #999;
}

.group-drag-handle:active {
  cursor: grabbing;
}

.group-count {
  font-size: 12px;
  color: #999;
  font-weight: 400;
}

.group-actions {
  margin-left: auto;
  display: flex;
  gap: 4px;
}

.group-ghost {
  opacity: 0.4;
  background: #f0efff;
  border-radius: 12px;
}

/* 卡片右上角操作区 */
.card-top-actions {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 2;
  display: flex;
  gap: 4px;
}

.card-action-icon {
  width: 20px;
  height: 20px;
  cursor: pointer;
  border-radius: 50%;
  padding: 2px;
  transition: all 0.2s;
}

.card-action-remove {
  color: #999;
}

.card-action-remove:hover {
  color: #ef4444;
  background: #fee2e2;
}

.card-action-add {
  color: #4f46e5;
}

.card-action-add:hover {
  color: #4338ca;
  background: #eef2ff;
}

/* 卡片需要 relative 定位以支持右上角绝对定位 */
/* 分组名编辑图标 */
.group-edit-icon {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
  color: #bbb;
  transition: color 0.2s;
  margin-left: 4px;
}

.group-edit-icon:hover {
  color: #4f46e5;
}

.group-edit-icon svg {
  width: 16px;
  height: 16px;
}

/* 分组名内联编辑 */
.group-name-edit {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.group-name-input {
  width: 180px;
}

/* 分组编辑弹窗 */
.group-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.group-form-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.group-form-label {
  font-size: 14px;
  font-weight: 500;
  color: #333;
}

.group-member-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 200px;
  overflow-y: auto;
}

.group-member-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: #f8f9fa;
  border-radius: 6px;
  font-size: 13px;
}

.group-member-name {
  color: #333;
}

.group-form-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  padding-top: 8px;
  border-top: 1px solid #e8e8e8;
}

/* 加入分组弹窗 */
.add-to-group-content {
  display: flex;
  flex-direction: column;
}

.add-to-group-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 200px;
  overflow-y: auto;
}

.add-to-group-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: #f8f9fa;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.add-to-group-item:hover {
  background: #eef2ff;
  border-color: #4f46e5;
}

.add-to-group-name {
  font-size: 14px;
  font-weight: 500;
  color: #333;
}

.add-to-group-count {
  font-size: 12px;
  color: #999;
}

.add-to-group-empty {
  text-align: center;
  color: #999;
  font-size: 13px;
  padding: 12px 0;
}

.add-to-group-new {
  display: flex;
  gap: 8px;
  align-items: center;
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