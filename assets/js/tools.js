/* ================= Tools: 工具注册表与顶栏切换菜单 =================
   新增一个功能时：
   1. 在 index.html 里放一个工具容器（例如 <main class="workspace" id="xxxSplit" hidden>…</main>）；
   2. 新建 assets/js/xxx.js 实现该功能，并在 index.html 里按顺序引入；
   3. 在下面的 TOOLS 里加一条 { id, name, short, desc, mount, title, brand, favicon, appleIcon, logo, icon }；
   菜单会自动生成，切换时标题、favicon、apple-touch-icon、左上角品牌与工具显示会一起更新。 */

var FAVICON_JSON = document.getElementById('favicon') ? document.getElementById('favicon').getAttribute('href') : '';
var LOGO_JSON = document.getElementById('brandLogo') ? document.getElementById('brandLogo').innerHTML : '';
var FAVICON_QR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%230f766e'/%3E%3Cg fill='none' stroke='%23ffffff' stroke-width='2.4'%3E%3Crect x='6.5' y='6.5' width='6.5' height='6.5' rx='1'/%3E%3Crect x='19' y='6.5' width='6.5' height='6.5' rx='1'/%3E%3Crect x='6.5' y='19' width='6.5' height='6.5' rx='1'/%3E%3C/g%3E%3Cg fill='%23ffffff'%3E%3Crect x='19' y='19' width='3' height='3' rx='.6'/%3E%3Crect x='22.5' y='22.5' width='3' height='3' rx='.6'/%3E%3C/g%3E%3C/svg%3E";
var APPLE_JSON = 'apple-touch-icon.png';
var APPLE_QR = 'apple-touch-icon-qr.png';
var LOGO_QR = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
  '<rect x="2.6" y="2.6" width="5.6" height="5.6" rx="1.2"/>' +
  '<rect x="11.8" y="2.6" width="5.6" height="5.6" rx="1.2"/>' +
  '<rect x="2.6" y="11.8" width="5.6" height="5.6" rx="1.2"/>' +
  '<path d="M11.8 11.8h2.4v2.4h-2.4zM15.4 15.4h2v2h-2z"/>' +
  '</svg>';

var TOOL_ICONS = {
  json: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6 2.5H5c-1 0-1.5.6-1.5 1.6v2.1c0 .8-.4 1.3-1.1 1.5.7.2 1.1.7 1.1 1.5v2.1c0 1 .5 1.6 1.5 1.6h1"/>' +
    '<path d="M10 2.5h1c1 0 1.5.6 1.5 1.6v2.1c0 .8.4 1.3 1.1 1.5-.7.2-1.1.7-1.1 1.5v2.1c0 1-.5 1.6-1.5 1.6h-1"/>' +
    '</svg>',
  qr: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="2" y="2" width="4.6" height="4.6" rx="1"/>' +
    '<rect x="9.4" y="2" width="4.6" height="4.6" rx="1"/>' +
    '<rect x="2" y="9.4" width="4.6" height="4.6" rx="1"/>' +
    '<path d="M9.4 9.4h2v2h-2zM12 12h2v2h-2z"/>' +
    '</svg>',
  fallback: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="2.2" y="2.2" width="4.8" height="4.8" rx="1"/>' +
    '<rect x="9" y="2.2" width="4.8" height="4.8" rx="1"/>' +
    '<rect x="2.2" y="9" width="4.8" height="4.8" rx="1"/>' +
    '<rect x="9" y="9" width="4.8" height="4.8" rx="1"/>' +
    '</svg>',
  check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M3.2 8.4l3.1 3.1 6.5-7"/>' +
    '</svg>'
};

var TOOLS = [
  {
    id: 'json',
    name: 'JSON',
    short: 'JSON',
    desc: '修复、格式化与树形查看',
    mount: 'split',
    title: 'JSON',
    brand: 'JSON',
    favicon: FAVICON_JSON,
    appleIcon: APPLE_JSON,
    logo: LOGO_JSON,
    icon: TOOL_ICONS.json
  },
  {
    id: 'qr',
    name: '二维码',
    short: '二维码',
    desc: '生成、下载、图片与摄像头识别',
    mount: 'qrSplit',
    title: '二维码',
    brand: '二维码',
    favicon: FAVICON_QR,
    appleIcon: APPLE_QR,
    logo: LOGO_QR,
    icon: TOOL_ICONS.qr,
    onShow: function () {
      if (typeof fitQrPreview === 'function') requestAnimationFrame(fitQrPreview);
    },
    onHide: function () {
      if (typeof closeCamera === 'function') closeCamera(false);
      if (typeof closeScan === 'function') closeScan();
    }
  }
];

var toolPickerEl = null;
var toolTriggerEl = null;
var toolMenuEl = null;
var toolTriggerIconEl = null;
var toolTriggerNameEl = null;
var toolMenuTimer = 0;
var toolMenuOpen = false;
var currentTool = null;

function findTool(id) {
  for (var i = 0; i < TOOLS.length; i++) {
    if (TOOLS[i].id === id) return TOOLS[i];
  }
  return null;
}

function toolIcon(tool) {
  return tool.icon || TOOL_ICONS[tool.id] || TOOL_ICONS.fallback;
}

function renderToolMenu() {
  if (!toolMenuEl) return;
  var html = '';
  for (var i = 0; i < TOOLS.length; i++) {
    var t = TOOLS[i];
    var active = currentTool && currentTool.id === t.id;
    html += '<button class="tool-item" type="button" role="menuitemradio" tabindex="-1"' +
      ' data-tool="' + t.id + '" aria-checked="' + (active ? 'true' : 'false') + '"' +
      ' aria-label="' + (t.name + (t.desc ? '：' + t.desc : '')) + '">' +
      '<span class="ti-ico" aria-hidden="true">' + toolIcon(t) + '</span>' +
      '<span class="ti-copy"><span class="ti-name">' + t.name + '</span>' +
      (t.desc ? '<span class="ti-desc">' + t.desc + '</span>' : '') + '</span>' +
      '<span class="ti-check" aria-hidden="true">' + TOOL_ICONS.check + '</span>' +
      '</button>';
  }
  toolMenuEl.innerHTML = html;
}

function syncToolUi() {
  if (!currentTool) return;
  if (toolTriggerIconEl) toolTriggerIconEl.innerHTML = toolIcon(currentTool);
  if (toolTriggerNameEl) toolTriggerNameEl.textContent = currentTool.short || currentTool.name;
  if (toolTriggerEl) {
    toolTriggerEl.setAttribute('aria-label', '切换工具，当前：' + currentTool.name);
    toolTriggerEl.setAttribute('data-tip', '切换工具 · 当前 ' + currentTool.name);
  }
  if (toolMenuEl) {
    var items = toolMenuEl.querySelectorAll('.tool-item');
    for (var i = 0; i < items.length; i++) {
      items[i].setAttribute('aria-checked', items[i].getAttribute('data-tool') === currentTool.id ? 'true' : 'false');
    }
  }
}

function applyTool(id, silent) {
  var tool = findTool(id) || TOOLS[0];
  if (!tool) return;
  var prev = currentTool;
  currentTool = tool;

  document.documentElement.setAttribute('data-tool', tool.id);
  document.title = tool.title || tool.name;
  var fav = document.getElementById('favicon');
  if (fav) fav.setAttribute('href', tool.favicon || FAVICON_JSON);
  var apple = document.getElementById('appleTouchIcon');
  if (apple) apple.setAttribute('href', tool.appleIcon || APPLE_JSON);
  var logo = document.getElementById('brandLogo');
  if (logo) logo.innerHTML = tool.logo || LOGO_JSON;
  var brand = document.getElementById('brandTitle');
  if (brand) brand.textContent = tool.brand || tool.name;

  for (var i = 0; i < TOOLS.length; i++) {
    var mount = document.getElementById(TOOLS[i].mount);
    if (mount) mount.hidden = TOOLS[i].id !== tool.id;
  }

  storeSet('jsonfix.tool', tool.id);
  syncToolUi();
  window.dispatchEvent(new Event('resize'));
  if (prev && prev !== tool && typeof prev.onHide === 'function') {
    try { prev.onHide(); } catch (_) { /* ignore */ }
  }
  if (typeof tool.onShow === 'function') {
    try { tool.onShow(); } catch (_) { /* ignore */ }
  }
  if (!silent && toolMenuOpen) closeToolMenu(true);
}

function registerTool(tool) {
  if (!tool || !tool.id) return;
  var existing = findTool(tool.id);
  if (existing) {
    for (var k in tool) {
      if (Object.prototype.hasOwnProperty.call(tool, k)) existing[k] = tool[k];
    }
  } else {
    TOOLS.push(tool);
  }
  renderToolMenu();
  if (currentTool && currentTool.id === tool.id) {
    currentTool = existing || tool;
    syncToolUi();
  }
  if (toolMenuOpen) {
    var active = toolMenuEl.querySelector('.tool-item[aria-checked="true"]');
    if (active) active.focus();
  }
}

function openToolMenu() {
  if (!toolMenuEl || !toolTriggerEl || toolMenuOpen) return;
  clearTimeout(toolMenuTimer);
  toolMenuEl.hidden = false;
  renderToolMenu();
  toolMenuOpen = true;
  toolTriggerEl.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(function () {
    if (!toolMenuOpen) return;
    toolMenuEl.setAttribute('data-open', 'true');
    var active = toolMenuEl.querySelector('.tool-item[aria-checked="true"]') ||
      toolMenuEl.querySelector('.tool-item');
    if (active) active.focus();
  });
}

function closeToolMenu(restoreFocus) {
  if (!toolMenuEl || !toolTriggerEl) return;
  var wasOpen = toolMenuOpen;
  toolMenuOpen = false;
  toolMenuEl.setAttribute('data-open', 'false');
  toolTriggerEl.setAttribute('aria-expanded', 'false');
  if (restoreFocus && wasOpen && toolMenuEl.contains(document.activeElement)) {
    toolTriggerEl.focus();
  }
  clearTimeout(toolMenuTimer);
  toolMenuTimer = setTimeout(function () {
    if (!toolMenuOpen) toolMenuEl.hidden = true;
  }, 180);
}

function moveToolFocus(step) {
  if (!toolMenuEl) return;
  var items = Array.prototype.slice.call(toolMenuEl.querySelectorAll('.tool-item'));
  if (!items.length) return;
  var idx = items.indexOf(document.activeElement);
  if (idx < 0) idx = 0;
  var next = (idx + step + items.length) % items.length;
  items[next].focus();
}

function initToolMenu() {
  toolPickerEl = document.getElementById('toolPicker');
  toolTriggerEl = document.getElementById('toolTrigger');
  toolMenuEl = document.getElementById('toolMenu');
  toolTriggerIconEl = document.getElementById('toolTriggerIcon');
  toolTriggerNameEl = document.getElementById('toolTriggerName');
  if (!toolPickerEl || !toolTriggerEl || !toolMenuEl) return;

  renderToolMenu();
  syncToolUi();

  toolTriggerEl.addEventListener('click', function () {
    if (toolMenuOpen) closeToolMenu(true);
    else openToolMenu();
  });

  toolTriggerEl.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openToolMenu();
    } else if (e.key === 'Escape' && toolMenuOpen) {
      e.preventDefault();
      closeToolMenu(true);
    }
  });

  toolMenuEl.addEventListener('click', function (e) {
    var item = e.target.closest ? e.target.closest('.tool-item') : null;
    if (!item) return;
    applyTool(item.getAttribute('data-tool'));
    if (toolTriggerEl) toolTriggerEl.focus();
  });

  toolMenuEl.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveToolFocus(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveToolFocus(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      var items = toolMenuEl.querySelectorAll('.tool-item');
      if (items.length) items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      var items2 = toolMenuEl.querySelectorAll('.tool-item');
      if (items2.length) items2[items2.length - 1].focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeToolMenu(true);
    } else if (e.key === 'Tab') {
      closeToolMenu(false);
    }
  });

  document.addEventListener('pointerdown', function (e) {
    if (toolMenuOpen && !toolPickerEl.contains(e.target)) closeToolMenu(false);
  });
  window.addEventListener('blur', function () {
    if (toolMenuOpen) closeToolMenu(false);
  });
  window.addEventListener('resize', function () {
    if (toolMenuOpen) closeToolMenu(false);
  });
}

window.Toolkit = {
  register: registerTool,
  apply: applyTool,
  list: function () { return TOOLS.slice(); },
  current: function () { return currentTool ? currentTool.id : null; }
};
