# 原型全屏沉浸预览功能实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在原型预览页面添加浮动工具栏，支持全屏沉浸模式，隐藏顶栏和原型选择栏

**Architecture:** 在 Detail.vue 中添加全屏状态管理和浮动工具栏，通过 CSS 条件类控制 UI 元素的显示/隐藏

**Tech Stack:** Vue 3 + Element Plus + CSS

---

## 文件结构

```
src/views/Detail.vue          # 主要改动：添加全屏状态、工具栏、样式
src/components/PrototypeToolbar.vue  # 新建：浮动工具栏组件（可选，也可内联实现）
```

**决策：** 工具栏直接在 Detail.vue 内联实现，避免创建额外组件文件，保持代码集中。

---

### Task 1: 添加全屏状态变量和核心函数

**Files:**
- Modify: `src/views/Detail.vue`

- [ ] **Step 1: 添加 isFullscreen 状态变量**

在 `<script setup>` 部分，在 `viewMode` 定义后添加：

```js
const isFullscreen = ref(false); // 全屏沉浸模式状态
const showEscTip = ref(false);   // ESC 提示显示状态
```

- [ ] **Step 2: 添加全屏切换函数**

在 `handlePrototypeChange` 函数后添加：

```js
// 全屏模式切换
function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value;
  if (isFullscreen.value) {
    // 进入全屏时显示 ESC 提示
    showEscTip.value = true;
    setTimeout(() => {
      showEscTip.value = false;
    }, 2000);
  }
}

// 退出全屏
function exitFullscreen() {
  isFullscreen.value = false;
  showEscTip.value = false;
}
```

- [ ] **Step 3: 添加 watch 监听 viewMode 变化，自动退出全屏**

在 `onMounted` 之前添加：

```js
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';

// 切换 Tab 时自动退出全屏
watch(viewMode, (newMode) => {
  if (newMode !== 'prototype' && isFullscreen.value) {
    exitFullscreen();
  }
});
```

- [ ] **Step 4: 修改 goBack 函数，退出全屏**

修改 `goBack` 函数：

```js
function goBack() {
  // 返回首页时退出全屏
  if (isFullscreen.value) {
    exitFullscreen();
  }
  let path = '/';
  if (isAdmin.value) {
    path += '?admin=1';
  }
  router.push(path);
}
```

- [ ] **Step 5: 运行开发服务器验证代码无语法错误**

Run: `npm run dev`
Expected: 无编译错误，页面正常加载

---

### Task 2: 添加键盘事件监听（ESC 退出全屏）

**Files:**
- Modify: `src/views/Detail.vue`

- [ ] **Step 1: 添加键盘事件处理函数**

在 `exitFullscreen` 函数后添加：

```js
// 键盘事件处理
function handleKeydown(e) {
  if (e.key === 'Escape' && viewMode.value === 'prototype' && isFullscreen.value) {
    exitFullscreen();
  }
}
```

- [ ] **Step 2: 在 onMounted 中添加事件监听**

修改 `onMounted`，添加键盘监听：

```js
onMounted(async () => {
  // 添加键盘事件监听
  document.addEventListener('keydown', handleKeydown);

  try {
    // ... 原有代码保持不变
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
});
```

- [ ] **Step 3: 添加 onUnmounted 清理事件监听**

在 `onMounted` 后添加：

```js
onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown);
});
```

- [ ] **Step 4: 运行验证无错误**

Run: `npm run dev`
Expected: 无编译错误

---

### Task 3: 添加浮动工具栏到模板

**Files:**
- Modify: `src/views/Detail.vue`

- [ ] **Step 1: 在 prototype-content 区域内添加浮动工具栏**

找到 `<div class="prototype-content">` 部分，在 `<PrototypeViewer>` 后添加工具栏：

```html
<!-- 原型查看器 -->
<div class="prototype-content" :class="{ 'fullscreen': isFullscreen }">
  <PrototypeViewer :src="prototypeUrl" />
  
  <!-- ESC 提示（全屏时短暂显示） -->
  <div v-if="showEscTip" class="esc-tip">
    ESC 退出全屏
  </div>
  
  <!-- 浮动工具栏 -->
  <div v-if="request?.prototypeFiles?.length" class="floating-toolbar">
    <!-- 全屏按钮 -->
    <button class="toolbar-btn fullscreen-btn" @click="toggleFullscreen">
      <span v-if="!isFullscreen">⛶ 全屏</span>
      <span v-else>✕ 退出全屏</span>
    </button>
    
    <!-- 原型文件切换标签（非全屏时显示） -->
    <div v-if="!isFullscreen && request.prototypeFiles.length > 1" class="file-tabs">
      <button
        v-for="file in request.prototypeFiles"
        :key="file.path"
        class="file-tab"
        :class="{ active: currentPrototypePath === file.path }"
        @click="handlePrototypeChange(file.path)"
        :title="file.name"
      >
        {{ file.name }}
      </button>
    </div>
  </div>
</div>
```

- [ ] **Step 2: 为 header 和 prototype-selector 添加全屏隐藏条件**

修改 `.header` 的 class：

```html
<header class="header" :class="{ 'fullscreen-hidden': isFullscreen }">
```

修改 `.prototype-selector` 的 class：

```html
<div class="prototype-selector" :class="{ 'fullscreen-hidden': isFullscreen }">
```

修改 `.prototype-panel` 的 class：

```html
<div
  class="prototype-panel"
  :class="{ 'hidden': viewMode === 'doc', 'fullscreen': isFullscreen }"
  :style="{ width: viewMode === 'split' ? (100 - leftPanelWidth) + '%' : '100%' }"
>
```

- [ ] **Step 3: 运行验证模板无错误**

Run: `npm run dev`
Expected: 页面正常渲染，无 Vue 模板错误

---

### Task 4: 添加 CSS 样式

**Files:**
- Modify: `src/views/Detail.vue`

- [ ] **Step 1: 添加全屏隐藏样式**

在 `<style scoped>` 末尾添加：

```css
/* 全屏模式：隐藏顶栏和选择栏 */
.header.fullscreen-hidden {
  display: none;
}

.prototype-selector.fullscreen-hidden {
  display: none;
}

/* 全屏模式：原型面板占满视口 */
.prototype-panel.fullscreen {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 100vh;
  z-index: 100;
}

.prototype-panel.fullscreen .prototype-wrapper {
  height: 100vh;
}

.prototype-panel.fullscreen .prototype-content {
  height: 100%;
}
```

- [ ] **Step 2: 添加 ESC 提示样式**

```css
/* ESC 提示 */
.esc-tip {
  position: absolute;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(79, 70, 229, 0.9);
  color: white;
  padding: 8px 16px;
  border-radius: 6px;
  font-size: 14px;
  z-index: 110;
  animation: fadeInOut 2s ease;
}

@keyframes fadeInOut {
  0% { opacity: 0; }
  10% { opacity: 1; }
  80% { opacity: 1; }
  100% { opacity: 0; }
}
```

- [ ] **Step 3: 添加浮动工具栏样式**

```css
/* 浮动工具栏 */
.floating-toolbar {
  position: absolute;
  bottom: 16px;
  right: 16px;
  background: rgba(0, 0, 0, 0.7);
  padding: 10px;
  border-radius: 8px;
  display: flex;
  gap: 10px;
  align-items: center;
  z-index: 50;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.toolbar-btn {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  padding: 8px 14px;
  border-radius: 6px;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.2s;
  white-space: nowrap;
}

.toolbar-btn:hover {
  background: rgba(255, 255, 255, 0.3);
}

.fullscreen-btn {
  background: #4f46e5;
}

.fullscreen-btn:hover {
  background: #4338ca;
}

/* 文件切换标签 */
.file-tabs {
  display: flex;
  gap: 6px;
}

.file-tab {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  padding: 6px 12px;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.2s;
  white-space: nowrap;
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-tab:hover {
  background: rgba(255, 255, 255, 0.3);
}

.file-tab.active {
  background: #4f46e5;
}
```

- [ ] **Step 4: 添加 prototype-content 样式**

修改 `.prototype-content` 样式，添加 `position: relative`：

```css
.prototype-content {
  flex: 1;
  overflow: hidden;
  position: relative;
}
```

- [ ] **Step 5: 运行验证样式正确**

Run: `npm run dev`
Expected: 工具栏正确显示在原型区域右下角

---

### Task 5: 功能测试

**Files:**
- None (manual testing)

- [ ] **Step 1: 测试进入全屏**

操作：打开一个有原型的需求，切换到「原型」Tab，点击工具栏的「全屏」按钮
Expected：
- 顶栏和原型选择栏消失
- 原型 iframe 占满整个视口
- 顶部显示「ESC 退出全屏」提示（2秒后消失）
- 右下角显示「✕ 退出全屏」按钮

- [ ] **Step 2: 测试点击退出全屏**

操作：点击右下角「✕ 退出全屏」按钮
Expected：顶栏和原型选择栏恢复显示，返回正常模式

- [ ] **Step 3: 测试 ESC 键退出全屏**

操作：进入全屏，按 ESC 键
Expected：退出全屏，恢复正常模式

- [ ] **Step 4: 测试切换 Tab 自动退出全屏**

操作：进入全屏，点击「需求文档」或「并排查看」Tab
Expected：自动退出全屏，显示对应视图

- [ ] **Step 5: 测试返回首页自动退出全屏**

操作：进入全屏，点击「返回」按钮
Expected：自动退出全屏，返回首页

- [ ] **Step 6: 测试多原型文件切换**

操作：打开有多个原型文件的需求，切换到「原型」Tab
Expected：
- 工具栏显示「全屏」按钮 + 所有原型文件标签
- 当前选中的文件标签高亮
- 点击其他文件标签可切换原型

- [ ] **Step 7: 测试单原型文件表现**

操作：打开只有一个原型文件的需求
Expected：工具栏只显示「全屏」按钮，不显示文件标签

- [ ] **Step 8: 测试无原型文件时工具栏不显示**

操作：打开没有原型文件的需求，切换到「原型」Tab
Expected：不显示浮动工具栏

---

### Task 6: 提交代码

**Files:**
- Modify: `src/views/Detail.vue`

- [ ] **Step 1: 提交功能代码**

```bash
git add src/views/Detail.vue
git commit -m "feat: add fullscreen immersion mode for prototype preview

- Add floating toolbar with fullscreen button and file tabs
- Support ESC key to exit fullscreen
- Auto exit fullscreen when switching tabs or going back
- Show temporary ESC tip when entering fullscreen

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

- [ ] **Step 2: 确认提交成功**

Run: `git log -1 --oneline`
Expected: 显示新的提交记录

---

## 自检清单

**Spec coverage:**
- ✅ 浮动工具栏（Task 3-4）
- ✅ 全屏按钮进入/退出（Task 1, 3）
- ✅ ESC 键退出（Task 2）
- ✅ 隐藏顶栏和选择栏（Task 3-4）
- ✅ ESC 提示显示（Task 3-4）
- ✅ 切换 Tab 自动退出（Task 1）
- ✅ 返回首页自动退出（Task 1）
- ✅ 多文件切换标签（Task 3）
- ✅ 单文件不显示标签（Task 3）
- ✅ 无文件不显示工具栏（Task 3）

**Placeholder scan:** 无 TBD/TODO

**Type consistency:** `isFullscreen`, `toggleFullscreen`, `exitFullscreen` 在所有任务中命名一致