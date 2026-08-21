// 文档 ↔ 原型 双向联动：父页面侧通信桥（src/lib/prdLink.js）
// 负责与 iframe 内注入的桥脚本通过 postMessage 通信；
// 支持 iframe 未加载完成时的命令排队，ready 后自动重放。

/**
 * createPrdLink
 * @param {() => (HTMLIFrameElement | null)} getFrame 获取当前原型 iframe 元素
 * @param {(msg: object) => void} onMessage 收到底层消息（已校验来源与类型前缀）后的回调
 * @returns {{ highlight(target: string): void, clear(): void, markReady(): void }}
 */
export function createPrdLink(getFrame, onMessage) {
  /** 已确认就绪的 iframe 引用（markReady 时记录） */
  let readyFrame = null;
  /** 待发送的命令队列 */
  let queue = [];

  /**
   * 发送消息；iframe 未就绪或已重建时入队，等待 markReady 刷出
   */
  function send(msg) {
    const frame = getFrame();
    const ready = readyFrame && frame && frame.contentWindow === readyFrame.contentWindow;
    if (!ready) {
      queue.push(msg);
      return;
    }
    try {
      frame.contentWindow.postMessage(msg, '*');
    } catch (e) {
      // 销毁中的 iframe 可能抛错，忽略
    }
  }

  /**
   * 标记当前 iframe 已就绪，并将排队命令一次性发出
   * 由 iframe 的 loaded 事件以及桥脚本回发的 prd.ready 消息触发
   */
  function markReady() {
    readyFrame = getFrame();
    if (!readyFrame) return;
    const pending = queue.slice();
    queue = [];
    pending.forEach((msg) => {
      try {
        readyFrame.contentWindow.postMessage(msg, '*');
      } catch (e) {
        // 忽略异常，不影响后续
      }
    });
  }

  /** 高亮原型中标识符为 target 的元素 */
  function highlight(target) {
    send({ type: 'prd.highlight', target });
  }

  /** 清除当前原型高亮 */
  function clear() {
    send({ type: 'prd.clear' });
  }

  // 收消息：仅信任来自当前 iframe、且类型带 prd. 前缀的消息
  function onWindowMessage(e) {
    const frame = getFrame();
    if (!frame || !frame.contentWindow) return;
    if (e.source !== frame.contentWindow) return;
    if (!e.data || typeof e.data.type !== 'string' || !e.data.type.startsWith('prd.')) return;
    onMessage(e.data);
  }
  window.addEventListener('message', onWindowMessage);

  return {
    highlight,
    clear,
    markReady,
    /** 组件卸载时解绑消息监听，避免路由切换后残留监听器 */
    dispose() {
      window.removeEventListener('message', onWindowMessage);
    }
  };
}
