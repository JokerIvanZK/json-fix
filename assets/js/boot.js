/* ---------- 快捷键 ---------- */
document.addEventListener('keydown', function (e) {
  if (e.isComposing || e.keyCode === 229) return;
  if (document.getElementById('split').hidden) return;
  const meta = e.metaKey || e.ctrlKey;
  if (meta && e.key === 'Enter') {
    e.preventDefault();
    clearTimeout(autoTimer);
    run();
  } else if (meta && e.shiftKey && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault();
    document.getElementById('clearBtn').click();
  }
});

/* ---------- 初始化 ---------- */
(function init() {
  pixelToggleCtrl = initPixelToggle();
  initThemeWheel();
  const savedStyle = storeGet('jsonfix.style') || DEFAULT_STYLE;
  applyStyle(savedStyle, true);

  const savedTheme = storeGet('jsonfix.theme') ||
    (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(savedTheme, true);

  const faviconEl = document.getElementById('favicon');
  const logoEl = document.getElementById('brandLogo');
  if (faviconEl && !FAVICON_JSON) FAVICON_JSON = faviconEl.getAttribute('href') || '';
  if (logoEl && !LOGO_JSON) LOGO_JSON = logoEl.innerHTML || '';
  initQrUi();
  initToolMenu();
  applyTool(storeGet('jsonfix.tool') || 'json', true);

  const savedIndent = storeGet('jsonfix.indent');
  if (savedIndent === '2' || savedIndent === '4' || savedIndent === 'tab') {
    state.indent = savedIndent === 'tab' ? 'tab' : Number(savedIndent);
  }

  initSplitter();
  syncTabs();
  updateGutter();
  renderEmpty();
})();
