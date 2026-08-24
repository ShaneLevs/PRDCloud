<template>
  <div class="prototype-viewer">
    <iframe
      v-if="src"
      :src="src"
      :key="src + ':' + reloadKey"
      frameborder="0"
      class="prototype-frame"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
      @load="emit('loaded')"
    ></iframe>
    <div v-else class="no-prototype">
      <t-empty description="暂无原型" />
    </div>
  </div>
</template>

<script setup>
import { onUnmounted } from 'vue';

defineProps({
  src: {
    type: String,
    default: ''
  },
  reloadKey: {
    type: Number,
    default: 0
  }
});

const emit = defineEmits(['loaded']);

onUnmounted(() => {
  document.cookie = 'proto_ctx=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});
</script>

<style scoped>
.prototype-viewer {
  width: 100%;
  height: 100%;
  background: #f5f5f5;
}

.prototype-frame {
  width: 100%;
  height: 100%;
  border: none;
  background: white;
}

.no-prototype {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}
</style>
