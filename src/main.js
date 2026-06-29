import { createApp } from 'vue';

// 先加载 chat/web-components 的默认样式，再用 theme.css 覆盖品牌色
import '@tdesign-vue-next/chat/es/style/index.css';
import 'tdesign-web-components/lib/style/index.css';
import './styles/theme.css';

import App from './App.vue';
import router from './router';

const app = createApp(App);

app.use(router);
app.mount('#app');
