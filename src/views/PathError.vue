<template>
  <div class="error-page">
    <div class="error-card">
      <div class="error-icon">📂</div>
      <h2>暂无内容</h2>
      <p>请通过正确的路径访问工作空间</p>
    </div>
  </div>
</template>

<script setup>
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
</style>
