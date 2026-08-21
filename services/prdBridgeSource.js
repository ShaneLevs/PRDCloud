// 文档 ↔ 原型双向联动 —— 桥脚本源码
// 该脚本由 server 注入到每个原型 HTML 的 <head> 中，原型文件零改动即可获得联动能力。
//
// 约定：
//   - 文档侧链接：  [文字](原型文件.html#标识符)
//   - 原型侧标注：  <el data-prd-doc="需求文档.md#标识符">
//   - 弹窗触发按钮：<btn data-prd-open="标识符">
//   两边标识符必须完全一致。
//
// 协议（postMessage，前缀 'prd.'）：
//   父→子： prd.highlight {target} / prd.clear
//   子→父： prd.ready / prd.goto-doc {doc,anchor} / prd.not-found {target}
//
// 注意：此文件以模板字符串导出，脚本内部严禁出现反引号 ` 或 ${ 序列，
// 否则会破坏外层模板字符串。脚本使用 ES5 IIFE 写法，兼容老旧原型环境。

export const prdBridgeSource = `<script>
(function(){
  if (window.__prdBridgeLoaded) { return; }
  window.__prdBridgeLoaded = true;

  var PREFIX = 'prd.';
  function post(type, payload) {
    try {
      var msg = { type: PREFIX + type };
      if (payload) {
        for (var k in payload) { if (Object.prototype.hasOwnProperty.call(payload, k)) { msg[k] = payload[k]; } }
      }
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(msg, '*');
      }
    } catch (e) { /* ignore */ }
  }

  // ---------- 样式 ----------
  var styleInjected = false;
  function injectStyle() {
    if (styleInjected) { return; }
    styleInjected = true;
    var css = '' +
      '.prd-flash{animation:prd-flash-pulse 1.6s ease 2 !important;box-shadow:0 0 0 4px rgba(79,70,229,.35) !important;outline:3px solid rgba(79,70,229,.7) !important;outline-offset:2px !important;}' +
      '@keyframes prd-flash-pulse{0%,100%{box-shadow:0 0 0 0 rgba(79,70,229,0)!important;outline:3px solid rgba(79,70,229,1)!important;}50%{box-shadow:0 0 0 10px rgba(79,70,229,0)!important;outline:3px solid rgba(79,70,229,.35)!important;}}' +
      '.prd-hover-frame{outline:2px dashed #4f46e5 !important;outline-offset:3px !important;box-shadow:0 0 0 4px rgba(79,70,229,.25) !important;}';
    var style = document.createElement('style');
    style.setAttribute('data-prd-bridge', '1');
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---------- 查找 / 可见性 ----------
  function findByIdentifier(id) {
    var list;
    try { list = document.querySelectorAll('[data-prd-doc]'); }
    catch (e) { return null; }
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      var val = el.getAttribute('data-prd-doc') || '';
      var idx = val.indexOf('#');
      var ident = idx >= 0 ? val.substring(idx + 1) : val;
      if (ident === id) { return el; }
    }
    return null;
  }

  function isVisible(el) {
    if (!el) { return false; }
    try {
      if (!el.getClientRects || el.getClientRects().length === 0) { return false; }
      var st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') { return false; }
      return true;
    } catch (e) { return false; }
  }

  // ---------- 高亮 ----------
  var flashTimer = null;
  var pollTimer = null;
  var retryTimer = null;
  var flashEl = null;

  function clearFlash() {
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    if (flashEl && flashEl.classList) {
      try { flashEl.classList.remove('prd-flash'); } catch (e) {}
      flashEl = null;
    }
  }

  function doFlash(el) {
    if (!el) { return; }
    clearFlash();
    flashEl = el;
    try { el.classList.add('prd-flash'); } catch (e) {}
    try {
      if (el.scrollIntoView) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    } catch (e) {
      if (el.scrollIntoView) { el.scrollIntoView(); }
    }
    flashTimer = setTimeout(function(){ try { el.classList.remove('prd-flash'); } catch(e){} if (flashEl === el) { flashEl = null; } }, 2500);
  }

  function flash(id) {
    clearFlash();

    var el = findByIdentifier(id);
    if (el && isVisible(el)) { doFlash(el); return; }

    // 弹窗场景：默认隐藏 / 未渲染，尝试点击 data-prd-open 触发按钮
    var btn;
    try { btn = document.querySelector('[data-prd-open="' + id + '"]'); } catch (e) { btn = null; }

    if (btn) {
      try {
        var evt = new MouseEvent('click', { bubbles: true, cancelable: true });
        btn.dispatchEvent(evt);
      } catch (e) { /* ignore */ }

      var tries = 0;
      pollTimer = setInterval(function(){
        tries++;
        var target = findByIdentifier(id);
        if (target && isVisible(target)) {
          clearInterval(pollTimer); pollTimer = null;
          doFlash(target);
        } else if (tries >= 20) {
          clearInterval(pollTimer); pollTimer = null;
          post('not-found', { target: id });
        }
      }, 100);
      return;
    }

    // 兼容 SPA / 异步渲染：200ms 重试，最多 15 次
    var retries = 0;
    (function tryAgain(){
      var target = findByIdentifier(id);
      if (target && isVisible(target)) { doFlash(target); return; }
      if (retries >= 15) { post('not-found', { target: id }); return; }
      retries++;
      retryTimer = setTimeout(tryAgain, 200);
    })();
  }

  // ---------- 消息监听（父→子） ----------
  window.addEventListener('message', function(e){
    var data = e.data;
    if (!data || typeof data !== 'object') { return; }
    var type = data.type;
    if (typeof type !== 'string') { return; }
    if (type.indexOf(PREFIX) !== 0) { return; }
    var name = type.substring(PREFIX.length);
    if (name === 'highlight') { flash(data.target); }
    else if (name === 'clear') { clearFlash(); }
  });

  // ---------- 点击委托（原型→文档，仅显式 <a data-prd-doc> 链接） ----------
  function findAncestorByAttr(node) {
    var n = node;
    while (n && n !== document) {
      if (n.getAttribute && n.hasAttribute && n.hasAttribute('data-prd-doc')) { return n; }
      n = n.parentNode;
    }
    return null;
  }

  document.addEventListener('click', function(e){
    var t = e.target;
    var prdEl = null;
    try {
      if (t.closest) {
        prdEl = t.closest('[data-prd-doc]');
      }
    } catch (err) {}
    if (!prdEl) { prdEl = findAncestorByAttr(t.nodeType === 1 ? t : t.parentNode); }
    if (!prdEl) { return; }

    // 仅显式 <a data-prd-doc> 链接支持“点击直接跳文档”；
    // 普通标注元素点击不拦截、不跳转（保留自身功能），跳转入口是悬停徽章（§5.5）。
    var elName = prdEl.tagName ? prdEl.tagName.toLowerCase() : '';
    if (elName !== 'a') { return; }

    // 显式 <a data-prd-doc> 链接：阻止默认跳转，改为跳文档
    try { e.preventDefault(); } catch (err) {}

    var val = prdEl.getAttribute('data-prd-doc') || '';
    var idx = val.indexOf('#');
    if (idx <= 0) { return; } // 必须有 doc#anchor 结构
    var doc = val.substring(0, idx);
    var anchor = val.substring(idx + 1);
    post('goto-doc', { doc: doc, anchor: anchor });
  });

  // ---------- 悬停徽章 + 外框（仅嵌入宿主时启用） ----------
  var isEmbedded = false;
  try { if (window.parent && window.parent !== window) { isEmbedded = true; } } catch (e) { isEmbedded = false; }

  var badge = null;
  var hideBadgeTimer = null;
  var currentHoverEl = null;

  function ensureBadge() {
    if (badge) { return badge; }
    badge = document.createElement('div');
    badge.className = 'prd-badge';
    badge.textContent = '\uD83D\uDCC4 查看文档';
    badge.style.cssText = 'position:fixed;z-index:999999;display:none;background:#1f2937;color:#fff;padding:6px 12px;' +
      'border-radius:999px;font-size:12px;line-height:1.4;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;' +
      'border:1px solid rgba(255,255,255,.18);box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;pointer-events:auto;white-space:nowrap;' +
      'user-select:none;-webkit-user-select:none;';
    badge.addEventListener('click', function(e){
      try { e.stopPropagation(); } catch (err) {}
      if (currentHoverEl) {
        var val = currentHoverEl.getAttribute('data-prd-doc') || '';
        var idx = val.indexOf('#');
        if (idx > 0) {
          post('goto-doc', { doc: val.substring(0, idx), anchor: val.substring(idx + 1) });
        }
      }
      hideBadgeSoon();
    });
    badge.addEventListener('mouseenter', function(){
      if (hideBadgeTimer) { clearTimeout(hideBadgeTimer); hideBadgeTimer = null; }
    });
    badge.addEventListener('mouseleave', function(){
      hideBadgeSoon();
    });
    document.body.appendChild(badge);
    return badge;
  }

  function hideBadgeNow() {
    if (hideBadgeTimer) { clearTimeout(hideBadgeTimer); hideBadgeTimer = null; }
    if (badge) { badge.style.display = 'none'; }
    if (currentHoverEl && currentHoverEl.classList) {
      try { currentHoverEl.classList.remove('prd-hover-frame'); } catch (e) {}
    }
    currentHoverEl = null;
  }

  function hideBadgeSoon() {
    if (hideBadgeTimer) { clearTimeout(hideBadgeTimer); }
    hideBadgeTimer = setTimeout(hideBadgeNow, 150);
  }

  function showBadgeFor(el) {
    if (!el) { return; }
    if (hideBadgeTimer) { clearTimeout(hideBadgeTimer); hideBadgeTimer = null; }
    if (currentHoverEl !== el && currentHoverEl && currentHoverEl.classList) {
      try { currentHoverEl.classList.remove('prd-hover-frame'); } catch (e) {}
    }
    currentHoverEl = el;
    try { el.classList.add('prd-hover-frame'); } catch (e) {}

    var rect, vw, vh;
    try {
      rect = el.getBoundingClientRect();
      vw = window.innerWidth || document.documentElement.clientWidth;
      vh = window.innerHeight || document.documentElement.clientHeight;
    } catch (e) { return; }

    var b = ensureBadge();
    b.style.display = 'block';
    // 待测宽高后定位
    var pad = 8;
    var bw = b.offsetWidth || 110;
    var bh = b.offsetHeight || 28;

    // 徽章放在方框正上方，与方框左边缘对齐
    var left = rect.left;
    var top = rect.top - bh - pad;
    // 上方空间不足（元素贴视口顶部 / 铺满视口的弹窗遮罩等）
    // → 徽章放进元素内部顶部、贴元素上边缘，避免被推到视口底部
    if (top < 0) { top = rect.top + pad; }
    // 最终视口钳制
    if (left + bw > vw) { left = vw - bw - pad; }
    if (top + bh > vh) { top = vh - bh - pad; }
    if (left < 0) { left = 0; }
    if (top < 0) { top = 0; }
    b.style.left = left + 'px';
    b.style.top = top + 'px';
  }

  if (isEmbedded) {
    document.addEventListener('mouseover', function(e){
      var t = e.target;
      var el = null;
      try {
        if (t.closest) { el = t.closest('[data-prd-doc]'); }
      } catch (err) {}
      if (!el) { el = findAncestorByAttr(t.nodeType === 1 ? t : t.parentNode); }
      if (el) { showBadgeFor(el); }
    });
    document.addEventListener('mouseout', function(e){
      if (!currentHoverEl) { return; }
      var t = e.target;
      if (!t || t.nodeType !== 1) { return; }
      if (badge && badge.contains(t)) { return; }
      // 鼠标移到标注元素内部子节点：不隐藏（relatedTarget 仍在元素内）
      var rel = e.relatedTarget;
      if (rel && rel.nodeType === 1 && currentHoverEl.contains(rel)) { return; }
      // 从元素移出（含移到徽章）：150ms 延迟隐藏，徽章 mouseenter 会取消
      hideBadgeSoon();
    });
    window.addEventListener('scroll', function(){ hideBadgeNow(); }, true);
    // 监听徽章滚出/元素移动，保持跟随
    window.setInterval(function(){
      if (badge && currentHoverEl && badge.style.display !== 'none') {
        showBadgeFor(currentHoverEl);
      }
    }, 300);
  }

  // ---------- 初始化：location.hash / ?prd= 自动定位高亮 ----------
  function getPrdFromUrl() {
    var hash = '';
    try { hash = window.location.hash; } catch (e) {}
    if (hash && hash.length > 1) {
      var v = hash.substring(1);
      // 跳过 '#/xxx' 形式的 hash 路由
      if (v.charAt(0) === '/') { v = ''; }
      else { v = decodeURIComponent(v); }
      return v;
    }
    var q = '';
    try { q = window.location.search; } catch (e) {}
    if (q) {
      var m = q.match(/(?:^|[?&])prd=([^&]*)/);
      if (m && m[1]) { return decodeURIComponent(m[1]); }
    }
    return '';
  }

  var initPrd = getPrdFromUrl();
  injectStyle();
  if (initPrd) {
    setTimeout(function(){ flash(initPrd); }, 300);
  }
  // 握手通知父页面桥已就绪
  post('ready');
})();
</script>`;
