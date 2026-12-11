/* ---------- 二维码工具 UI ---------- */
var QR_STYLES = [
  { id: 'auto', name: '跟随界面', hint: '流体渐变', auto: true, module: 'soft', eyeFrame: 'rounded', eyeBall: 'rounded' },
  { id: 'ink', name: '纸墨', hint: '经典方块', fg: '#1c1917', bg: '#fdfcf7', module: 'square', eyeFrame: 'square', eyeBall: 'square' },
  { id: 'indigo', name: '靛蓝', hint: '圆点渐变', fg: '#1d4ed8', bg: '#f8fbff', module: 'dot', eyeFrame: 'rounded', eyeBall: 'dot', gradient: ['#1e3a8a', '#1d4ed8', '#0891b2'] },
  { id: 'forest', name: '松绿', hint: '叶形模块', fg: '#065f46', bg: '#ecfdf5', module: 'classy', eyeFrame: 'classy', eyeBall: 'classy', gradient: ['#064e3b', '#047857', '#059669'] },
  { id: 'vermilion', name: '朱砂', hint: '横纹胶囊', fg: '#9f1239', bg: '#fff1f2', module: 'barH', eyeFrame: 'rounded', eyeBall: 'dot', gradient: ['#881337', '#be123c', '#ea580c'] },
  { id: 'night', name: '夜幕', hint: '菱形星夜', fg: '#f8fafc', bg: '#0b1220', module: 'diamond', eyeFrame: 'extraRounded', eyeBall: 'dot', gradient: ['#f8fafc', '#c7d2fe', '#818cf8'] }
];
var QR_STYLE_MAP = Object.create(null);
QR_STYLES.forEach(function (st) { QR_STYLE_MAP[st.id] = st; });
var qrState = { ecc: 'M', theme: 'auto', text: '', matrix: null, scanText: '', scanUrl: '', ready: false };
var qrEls = {};
var qrRenderTimer = 0;
var qrCam = {
  active: false, stream: null, timer: 0, startTimer: 0, token: 0, detector: null, canvas: null,
  devices: [], deviceIndex: -1, lastFallback: 0, restoreEl: null
};

var qrColorProbe = null;
function qrOpaque(color, backdrop) {
  if (!qrColorProbe) {
    qrColorProbe = document.createElement('canvas');
    qrColorProbe.width = 1;
    qrColorProbe.height = 1;
  }
  var ctx = qrColorProbe.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, 1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  var d = ctx.getImageData(0, 0, 1, 1).data;
  return 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
}

function autoQrColors() {
  var cs = getComputedStyle(document.documentElement);
  var pageBg = cs.getPropertyValue('--bg').trim() || '#ffffff';
  var fg = cs.getPropertyValue('--fg').trim() || '#1c1917';
  var bg = cs.getPropertyValue('--surface').trim() || '#fdfcf7';
  bg = qrOpaque(bg, pageBg);
  fg = qrOpaque(fg, bg);
  return { fg: fg, bg: bg };
}

function qrThemeColors() {
  var preset = QR_STYLE_MAP[qrState.theme];
  if (preset && preset.fg && preset.bg) return { fg: preset.fg, bg: preset.bg };
  return autoQrColors();
}

function qrAutoGradient(bg) {
  var cs = getComputedStyle(document.documentElement);
  var a = cs.getPropertyValue('--accent').trim() || '#2456a6';
  var b = cs.getPropertyValue('--accent-2').trim() || '#1b4588';
  return [qrOpaque(a, bg), qrOpaque(b, bg)];
}

function qrFillStyle(ctx, dim, colors, style) {
  var stops = style && style.gradient;
  if (style && style.auto) stops = qrAutoGradient(colors.bg);
  if (!stops || !stops.length) return colors.fg;
  if (stops.length === 1) return stops[0];
  var g;
  if (style.gradientType === 'radial') {
    g = ctx.createRadialGradient(dim * 0.5, dim * 0.42, dim * 0.02, dim * 0.5, dim * 0.5, dim * 0.72);
  } else {
    var angle = (style.gradientAngle == null ? 45 : style.gradientAngle) * Math.PI / 180;
    var cx = dim / 2, cy = dim / 2, half = dim / 2;
    var dx = Math.cos(angle) * half, dy = Math.sin(angle) * half;
    g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  }
  for (var i = 0; i < stops.length; i++) {
    g.addColorStop(i / (stops.length - 1), stops[i]);
  }
  return g;
}

function qrThemeStyle() {
  return QR_STYLE_MAP[qrState.theme] || QR_STYLE_MAP.auto;
}

function initQrUi() {
  var els = {
    split: document.getElementById('qrSplit'),
    text: document.getElementById('qrText'),
    meta: document.getElementById('qrMeta'),
    info: document.getElementById('qrInfo'),
    ecc: document.getElementById('qrEccSwitch'),
    styles: document.getElementById('qrStyles'),
    stage: document.getElementById('qrStage'),
    card: document.getElementById('qrCard'),
    canvas: document.getElementById('qrCanvas'),
    emptyHint: document.getElementById('qrEmptyHint'),
    scan: document.getElementById('qrScan'),
    scanMeta: document.getElementById('qrScanMeta'),
    scanText: document.getElementById('qrScanText'),
    scanThumb: document.getElementById('qrScanThumb'),
    scanBtn: document.getElementById('qrScanBtn'),
    cameraBtn: document.getElementById('qrCameraBtn'),
    camOverlay: document.getElementById('qrCamOverlay'),
    camPanel: document.querySelector('#qrCamOverlay .qr-cam-panel'),
    camVideo: document.getElementById('qrCamVideo'),
    camStatus: document.getElementById('qrCamStatus'),
    camClose: document.getElementById('qrCamClose'),
    camSwitch: document.getElementById('qrCamSwitch'),
    camError: document.getElementById('qrCamError'),
    camErrorText: document.getElementById('qrCamErrorText'),
    camRetry: document.getElementById('qrCamRetry'),
    camPick: document.getElementById('qrCamPick'),
    file: document.getElementById('qrFile'),
    download: document.getElementById('qrDownloadBtn'),
    copy: document.getElementById('qrCopyImgBtn'),
    clear: document.getElementById('qrClearBtn'),
    use: document.getElementById('qrScanUse'),
    copyText: document.getElementById('qrScanCopy'),
    closeScan: document.getElementById('qrScanClose')
  };
  if (!els.split || !els.text || !els.canvas) return;
  qrEls = els;

  var savedTheme = storeGet('jsonfix.qrt');
  if (savedTheme && QR_STYLE_MAP[savedTheme]) qrState.theme = savedTheme;
  var savedEcc = storeGet('jsonfix.qre');
  if (savedEcc && 'LMQH'.indexOf(savedEcc) >= 0) qrState.ecc = savedEcc;

  buildStylePicker();
  syncStyleBtns();
  els.styles.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.qr-style') : null;
    if (!btn) return;
    qrState.theme = btn.getAttribute('data-id');
    storeSet('jsonfix.qrt', qrState.theme);
    syncStyleBtns();
    renderQr();
  });

  applySwitchPick(els.ecc, qrState.ecc);
  initSwitch(els.ecc, function (value) {
    qrState.ecc = value;
    applySwitchPick(els.ecc, value);
    storeSet('jsonfix.qre', value);
    renderQr();
  });

  els.text.addEventListener('input', scheduleQrRender);
  els.clear.addEventListener('click', function () {
    els.text.value = '';
    renderQr();
    els.text.focus();
  });
  els.download.addEventListener('click', downloadQr);
  els.copy.addEventListener('click', copyQrImage);
  els.scanBtn.addEventListener('click', function () { els.file.click(); });
  if (els.cameraBtn) els.cameraBtn.addEventListener('click', openCamera);
  if (els.camClose) els.camClose.addEventListener('click', function () { closeCamera(); });
  if (els.camSwitch) els.camSwitch.addEventListener('click', switchCamera);
  if (els.camRetry) els.camRetry.addEventListener('click', retryCamera);
  if (els.camPick) els.camPick.addEventListener('click', function () {
    closeCamera();
    els.file.click();
  });
  if (els.camOverlay) {
    els.camOverlay.addEventListener('click', function (e) {
      if (e.target === els.camOverlay) closeCamera();
    });
    els.camOverlay.addEventListener('keydown', trapCameraFocus);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && qrCam.active) closeCamera(false);
  });
  window.addEventListener('pagehide', function () {
    if (qrCam.active) closeCamera(false);
  });
  els.file.addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (file) scanFile(file);
    e.target.value = '';
  });
  els.use.addEventListener('click', useScanText);
  els.copyText.addEventListener('click', function () {
    if (qrState.scanText) copyText(qrState.scanText, '识别结果已复制');
  });
  els.closeScan.addEventListener('click', closeScan);

  function hasFiles(e) {
    return !!(e.dataTransfer && e.dataTransfer.types &&
      Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0);
  }
  els.stage.addEventListener('dragover', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    els.stage.setAttribute('data-drop', 'true');
  });
  els.stage.addEventListener('dragleave', function (e) {
    if (!els.stage.contains(e.relatedTarget)) els.stage.removeAttribute('data-drop');
  });
  els.split.addEventListener('dragover', function (e) {
    if (hasFiles(e)) e.preventDefault();
  });
  els.split.addEventListener('drop', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    els.stage.removeAttribute('data-drop');
    var file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) scanFile(file);
  });

  document.addEventListener('paste', function (e) {
    if (els.split.hidden) return;
    var items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (var i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf('image/') === 0) {
        var file = items[i].getAsFile();
        if (file) { e.preventDefault(); scanFile(file); break; }
      }
    }
  });

  window.addEventListener('resize', fitQrPreview);
  if (window.ResizeObserver) {
    try { new ResizeObserver(function () { fitQrPreview(); }).observe(els.stage); } catch (_) { /* ignore */ }
  }

  qrState.ready = true;
  renderQr();
  renderStyleThumbs();
}

function scheduleQrRender() {
  clearTimeout(qrRenderTimer);
  qrRenderTimer = setTimeout(renderQr, 110);
}

function setQrActions(on) {
  if (qrEls.download) qrEls.download.disabled = !on;
  if (qrEls.copy) qrEls.copy.disabled = !on;
}

function renderQr() {
  if (!qrState.ready || !qrEls.text) return;
  var text = qrEls.text.value;
  qrState.text = text;
  var bytes = new TextEncoder().encode(text).length;
  qrEls.meta.textContent = text.length + ' 字符 · ' + bytes + ' 字节';

  if (!text) {
    qrState.matrix = null;
    qrEls.card.hidden = true;
    qrEls.stage.setAttribute('data-empty', 'true');
    qrEls.info.textContent = '等待输入';
    if (qrEls.emptyHint) qrEls.emptyHint.textContent = '输入内容生成二维码';
    setQrActions(false);
    return;
  }
  try {
    var m = QRE.encode(text, qrState.ecc);
    qrState.matrix = m;
    qrEls.card.hidden = false;
    drawQr(m);
    qrEls.stage.setAttribute('data-empty', 'false');
    qrEls.info.textContent = '版本 ' + m.version + ' · ' + m.size + '×' + m.size;
    setQrActions(true);
  } catch (err) {
    qrState.matrix = null;
    qrEls.card.hidden = true;
    qrEls.stage.setAttribute('data-empty', 'true');
    qrEls.info.textContent = '内容过长';
    if (qrEls.emptyHint) qrEls.emptyHint.textContent = '内容超出二维码容量';
    setQrActions(false);
  }
}

var QR_CHECK_SVG = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.3 6.3l2.3 2.3 5-5.4"/></svg>';

function buildStylePicker() {
  if (!qrEls.styles) return;
  var html = '';
  for (var i = 0; i < QR_STYLES.length; i++) {
    var st = QR_STYLES[i];
    html += '<button class="qr-style" type="button" data-id="' + st.id + '" aria-pressed="false"' +
      ' aria-label="二维码样式：' + st.name + '（' + st.hint + '）"' +
      ' data-tip="' + st.name + ' · ' + st.hint + '">' +
      '<canvas width="132" height="132" aria-hidden="true"></canvas>' +
      '<span class="qr-style-check" aria-hidden="true">' + QR_CHECK_SVG + '</span>' +
      '</button>';
  }
  qrEls.styles.innerHTML = html;
}

function syncStyleBtns() {
  if (!qrEls.styles) return;
  var btns = qrEls.styles.querySelectorAll('.qr-style');
  for (var i = 0; i < btns.length; i++) {
    btns[i].setAttribute('aria-pressed', String(btns[i].getAttribute('data-id') === qrState.theme));
  }
}

var qrStyleSample = null;
function getQrStyleSample() {
  if (!qrStyleSample) {
    try { qrStyleSample = QRE.encode('QR-STYLE-SAMPLE', 'M'); }
    catch (_) { qrStyleSample = null; }
  }
  return qrStyleSample;
}

function renderStyleThumbs() {
  if (!qrEls.styles) return;
  var sample = getQrStyleSample();
  if (!sample) return;
  var autoColors = autoQrColors();
  var btns = qrEls.styles.querySelectorAll('.qr-style');
  for (var i = 0; i < btns.length; i++) {
    var st = QR_STYLE_MAP[btns[i].getAttribute('data-id')];
    if (!st) continue;
    var colors = (st.fg && st.bg) ? { fg: st.fg, bg: st.bg } : autoColors;
    var canvas = btns[i].querySelector('canvas');
    if (canvas) paintQrMatrix(canvas, sample, 132, colors, st);
  }
}

function drawQr(m) {
  var colors = qrThemeColors();
  var style = qrThemeStyle();
  paintQrMatrix(qrEls.canvas, m, 1600, colors, style);
  fitQrPreview();
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function roundRectCorners(ctx, x, y, w, h, rTL, rTR, rBR, rBL) {
  var max = Math.min(w, h) / 2;
  rTL = Math.max(0, Math.min(rTL, max));
  rTR = Math.max(0, Math.min(rTR, max));
  rBR = Math.max(0, Math.min(rBR, max));
  rBL = Math.max(0, Math.min(rBL, max));
  ctx.beginPath();
  ctx.moveTo(x + rTL, y);
  ctx.lineTo(x + w - rTR, y);
  if (rTR) ctx.arcTo(x + w, y, x + w, y + rTR, rTR);
  ctx.lineTo(x + w, y + h - rBR);
  if (rBR) ctx.arcTo(x + w, y + h, x + w - rBR, y + h, rBR);
  ctx.lineTo(x + rBL, y + h);
  if (rBL) ctx.arcTo(x, y + h, x, y + h - rBL, rBL);
  ctx.lineTo(x, y + rTL);
  if (rTL) ctx.arcTo(x, y, x + rTL, y, rTL);
  ctx.closePath();
}

function qrDarkCell(m, x, y) {
  if (x < 0 || y < 0 || x >= m.size || y >= m.size) return false;
  if (isFinderCell(x, y, m.size)) return true;
  return !!m.modules[y * m.size + x];
}

function qrNeighborMask(m, x, y) {
  var mask = 0;
  if (qrDarkCell(m, x, y - 1)) mask |= 1;
  if (qrDarkCell(m, x + 1, y)) mask |= 2;
  if (qrDarkCell(m, x, y + 1)) mask |= 4;
  if (qrDarkCell(m, x - 1, y)) mask |= 8;
  return mask;
}

function drawQrModule(ctx, x, y, s, style, fill, mask) {
  ctx.fillStyle = fill;
  if (style === 'dot') {
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s / 2, s * 0.43, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (style === 'soft') {
    var n = mask || 0;
    var r = s * 0.5;
    roundRectCorners(
      ctx, x, y, s, s,
      (n & 1) || (n & 8) ? 0 : r,
      (n & 1) || (n & 2) ? 0 : r,
      (n & 4) || (n & 2) ? 0 : r,
      (n & 4) || (n & 8) ? 0 : r
    );
    ctx.fill();
    return;
  }
  if (style === 'classy') {
    roundRectCorners(ctx, x, y, s, s, s * 0.46, 0, s * 0.46, 0);
    ctx.fill();
    return;
  }
  if (style === 'classyRounded') {
    roundRectCorners(ctx, x, y, s, s, s * 0.5, s * 0.14, s * 0.5, s * 0.14);
    ctx.fill();
    return;
  }
  if (style === 'extraRounded') {
    roundRectPath(ctx, x, y, s, s, s * 0.48);
    ctx.fill();
    return;
  }
  if (style === 'rounded') {
    roundRectPath(ctx, x + s * 0.04, y + s * 0.04, s * 0.92, s * 0.92, s * 0.22);
    ctx.fill();
    return;
  }
  if (style === 'barV') {
    roundRectPath(ctx, x + s * 0.19, y + s * 0.03, s * 0.62, s * 0.94, s * 0.31);
    ctx.fill();
    return;
  }
  if (style === 'barH') {
    roundRectPath(ctx, x + s * 0.03, y + s * 0.19, s * 0.94, s * 0.62, s * 0.31);
    ctx.fill();
    return;
  }
  if (style === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(x + s / 2, y + s * 0.03);
    ctx.lineTo(x + s * 0.97, y + s / 2);
    ctx.lineTo(x + s / 2, y + s * 0.97);
    ctx.lineTo(x + s * 0.03, y + s / 2);
    ctx.closePath();
    ctx.fill();
    return;
  }
  ctx.fillRect(x, y, s, s);
}

function qrEyeShapePath(ctx, x, y, size, shape) {
  if (shape === 'classy') {
    roundRectCorners(ctx, x, y, size, size, size * 0.37, 0, size * 0.37, 0);
    return;
  }
  if (shape === 'extraRounded') {
    roundRectPath(ctx, x, y, size, size, size * 0.34);
    return;
  }
  if (shape === 'rounded') {
    roundRectPath(ctx, x, y, size, size, size * 0.22);
    return;
  }
  ctx.beginPath();
  ctx.rect(x, y, size, size);
}

function drawQrEye(ctx, ox, oy, unit, frame, ball, fill, bg) {
  var size = unit * 7;
  var cx = ox + size / 2, cy = oy + size / 2;
  ctx.fillStyle = fill;
  qrEyeShapePath(ctx, ox, oy, size, frame);
  ctx.fill();
  ctx.fillStyle = bg;
  qrEyeShapePath(ctx, ox + unit, oy + unit, unit * 5, frame);
  ctx.fill();
  ctx.fillStyle = fill;
  if (ball === 'dot') {
    ctx.beginPath();
    ctx.arc(cx, cy, unit * 1.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (ball === 'classy') {
    roundRectCorners(ctx, ox + unit * 2, oy + unit * 2, unit * 3, unit * 3, unit * 1.5, 0, unit * 1.5, 0);
    ctx.fill();
    return;
  }
  if (ball === 'rounded') {
    roundRectPath(ctx, ox + unit * 2, oy + unit * 2, unit * 3, unit * 3, unit * 0.95);
    ctx.fill();
    return;
  }
  ctx.fillRect(ox + unit * 2, oy + unit * 2, unit * 3, unit * 3);
}

function isFinderCell(x, y, size) {
  return (x < 7 && y < 7) ||
    (x >= size - 7 && y < 7) ||
    (x < 7 && y >= size - 7);
}

function paintQrMatrix(canvas, m, targetPx, colors, style) {
  var quiet = 4;
  var total = m.size + quiet * 2;
  var px = Math.max(1, Math.floor(targetPx / total));
  var dim = total * px;
  canvas.width = dim;
  canvas.height = dim;
  var ctx = canvas.getContext('2d');
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, dim, dim);
  var module = (style && style.module) || 'square';
  var frame = (style && style.eyeFrame) || 'square';
  var ball = (style && style.eyeBall) || 'square';
  if (style && !style.eyeFrame && style.eye) {
    if (style.eye === 'circle') { frame = 'rounded'; ball = 'dot'; }
    else if (style.eye === 'rounded') { frame = 'rounded'; ball = 'rounded'; }
    else { frame = 'square'; ball = 'square'; }
  }
  var fill = qrFillStyle(ctx, dim, colors, style);
  for (var y = 0; y < m.size; y++) {
    for (var x = 0; x < m.size; x++) {
      if (!m.modules[y * m.size + x]) continue;
      if (isFinderCell(x, y, m.size)) continue;
      var mask = module === 'soft' ? qrNeighborMask(m, x, y) : 0;
      drawQrModule(ctx, (x + quiet) * px, (y + quiet) * px, px, module, fill, mask);
    }
  }
  var q = quiet * px;
  var far = (quiet + m.size - 7) * px;
  drawQrEye(ctx, q, q, px, frame, ball, fill, colors.bg);
  drawQrEye(ctx, far, q, px, frame, ball, fill, colors.bg);
  drawQrEye(ctx, q, far, px, frame, ball, fill, colors.bg);
  return dim;
}

function fitQrPreview() {
  if (!qrState.ready || !qrEls.stage || !qrEls.canvas) return;
  var rect = qrEls.stage.getBoundingClientRect();
  var cs = getComputedStyle(qrEls.stage);
  var availW = rect.width - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
  var availH = rect.height - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
  var side = Math.max(72, Math.floor(Math.min(availW, availH) - 22));
  qrEls.canvas.style.width = side + 'px';
  qrEls.canvas.style.height = side + 'px';
}

function downloadQr() {
  if (!qrState.matrix || !qrEls.canvas) return;
  qrEls.canvas.toBlob(function (blob) {
    if (!blob) return;
    saveBlob(blob, 'qr-' + Date.now() + '.png');
    toast('已下载二维码');
  }, 'image/png');
}

function copyQrImage() {
  if (!qrState.matrix || !qrEls.canvas) return;
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    toast('当前浏览器不支持复制图片，请使用下载');
    return;
  }
  qrEls.canvas.toBlob(function (blob) {
    if (!blob) return;
    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () {
      toast('已复制二维码图片');
    }).catch(function () {
      toast('复制失败，请使用下载');
    });
  }, 'image/png');
}

/* ---------- 扫码识别 ---------- */
function setScanBusy(busy) {
  if (!qrEls.scanBtn) return;
  qrEls.scanBtn.disabled = busy;
  var label = qrEls.scanBtn.querySelector('.btn-text');
  if (label) label.textContent = busy ? '识别中' : '识别';
}

function scanFile(file) {
  if (!file || !/^image\//.test(file.type || '')) {
    toast('请选择图片文件');
    return;
  }
  var url = URL.createObjectURL(file);
  var img = new Image();
  img.onload = function () { scanImage(img, url); };
  img.onerror = function () {
    URL.revokeObjectURL(url);
    toast('图片读取失败');
  };
  img.src = url;
}

async function scanImage(img, url) {
  setScanBusy(true);
  try {
    await new Promise(function (r) { setTimeout(r, 30); });
    var maxSide = 2000;
    var scale = Math.min(1, maxSide / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    var w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    var h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);

    var text = null;
    if ('BarcodeDetector' in window) {
      try {
        var det = new BarcodeDetector({ formats: ['qr_code'] });
        var codes = await det.detect(canvas);
        if (codes && codes.length) text = codes[0].rawValue;
      } catch (_) { /* fall through to built-in decoder */ }
    }
    if (!text) {
      var data = ctx.getImageData(0, 0, w, h);
      var res = QRE.decodeImageData(data);
      if (res) text = res.text;
    }
    if (text) {
      showScanResult(text, url);
    } else {
      URL.revokeObjectURL(url);
      toast('未识别到二维码');
    }
  } catch (e) {
    URL.revokeObjectURL(url);
    toast('识别失败，请换一张图片');
  } finally {
    setScanBusy(false);
  }
}

function cameraFrameCanvas(video, maxSide, fresh) {
  var vw = video.videoWidth || 0, vh = video.videoHeight || 0;
  if (!vw || !vh) return null;
  maxSide = maxSide || 800;
  var scale = Math.min(1, maxSide / Math.max(vw, vh));
  var w = Math.max(1, Math.round(vw * scale));
  var h = Math.max(1, Math.round(vh * scale));
  var canvas = fresh ? document.createElement('canvas') : (qrCam.canvas || (qrCam.canvas = document.createElement('canvas')));
  canvas.width = w;
  canvas.height = h;
  var ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, w, h);
  return { canvas: canvas, ctx: ctx };
}

function cameraErrorMessage(err) {
  var name = (err && err.name) || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    if (location.protocol === 'file:') {
      return '摄像头需要 HTTPS 或 localhost 环境；请通过本地服务器或线上地址打开。';
    }
    return '摄像头权限被拒绝。请在浏览器设置中允许访问摄像头后重试。';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return '没有找到可用的摄像头。';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return '摄像头被其他应用占用，请关闭后重试。';
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return '当前摄像头不支持所需参数。';
  }
  if (name === 'SecurityError' || !window.isSecureContext) {
    return '摄像头需要 HTTPS 或 localhost 环境。';
  }
  return '摄像头启动失败，请重试。';
}

function cameraError(message) {
  qrCam.token++;
  stopCameraStream();
  if (qrEls.camStatus) qrEls.camStatus.textContent = '无法使用摄像头';
  if (qrEls.camErrorText) qrEls.camErrorText.textContent = message;
  if (qrEls.camError) qrEls.camError.hidden = false;
  if (qrEls.camSwitch) qrEls.camSwitch.hidden = true;
}

async function refreshCameraDevices() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  try {
    var list = await navigator.mediaDevices.enumerateDevices();
    qrCam.devices = list.filter(function (d) { return d.kind === 'videoinput'; });
    var track = qrCam.stream && qrCam.stream.getVideoTracks()[0];
    var currentId = track && track.getSettings ? track.getSettings().deviceId : '';
    qrCam.deviceIndex = Math.max(0, qrCam.devices.findIndex(function (d) { return d.deviceId === currentId; }));
    if (qrEls.camSwitch) qrEls.camSwitch.hidden = qrCam.devices.length < 2;
  } catch (_) {
    qrCam.devices = [];
    if (qrEls.camSwitch) qrEls.camSwitch.hidden = true;
  }
}

async function startCameraStream(deviceId) {
  var token = ++qrCam.token;
  stopCameraStream();
  if (qrEls.camError) qrEls.camError.hidden = true;
  if (qrEls.camStatus) qrEls.camStatus.textContent = '正在启动…';
  if (qrEls.camSwitch) qrEls.camSwitch.hidden = true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraError('当前浏览器不支持摄像头。');
    return;
  }
  if (!window.isSecureContext) {
    cameraError('摄像头需要 HTTPS 或 localhost 环境。');
    return;
  }
  var video = deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 1280 } } : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } };
  qrCam.startTimer = setTimeout(function () {
    if (token === qrCam.token && qrCam.active && !qrCam.stream) {
      cameraError('摄像头启动超时。请检查浏览器权限，或改用 HTTPS / localhost 打开。');
    }
  }, 12000);
  try {
    var stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: video });
    if (qrCam.startTimer) {
      clearTimeout(qrCam.startTimer);
      qrCam.startTimer = 0;
    }
    if (token !== qrCam.token || !qrCam.active) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      return;
    }
    qrCam.stream = stream;
    var el = qrEls.camVideo;
    if (!el) return;
    el.srcObject = stream;
    try { await el.play(); } catch (_) { /* autoplay may be blocked; the frame loop will retry */ }
    if (qrEls.camStatus) qrEls.camStatus.textContent = '对准二维码';
    qrCam.detector = null;
    if ('BarcodeDetector' in window) {
      try { qrCam.detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (_) { qrCam.detector = null; }
    }
    scheduleCameraScan(80);
    refreshCameraDevices();
  } catch (err) {
    if (token === qrCam.token && qrCam.active) cameraError(cameraErrorMessage(err));
  }
}

function stopCameraStream() {
  if (qrCam.timer) {
    clearTimeout(qrCam.timer);
    qrCam.timer = 0;
  }
  if (qrCam.startTimer) {
    clearTimeout(qrCam.startTimer);
    qrCam.startTimer = 0;
  }
  if (qrCam.stream) {
    qrCam.stream.getTracks().forEach(function (t) { t.stop(); });
    qrCam.stream = null;
  }
  if (qrEls.camVideo) {
    try { qrEls.camVideo.pause(); } catch (_) { /* ignore */ }
    qrEls.camVideo.srcObject = null;
  }
}

function openCamera() {
  if (!qrEls.camOverlay || qrCam.active) return;
  qrCam.active = true;
  qrCam.token++;
  qrCam.restoreEl = document.activeElement;
  qrCam.devices = [];
  qrCam.deviceIndex = -1;
  qrCam.lastFallback = 0;
  setThemeBallHidden(true);
  qrEls.camOverlay.removeAttribute('inert');
  qrEls.camOverlay.setAttribute('aria-hidden', 'false');
  qrEls.camOverlay.setAttribute('data-open', 'true');
  if (qrEls.camError) qrEls.camError.hidden = true;
  if (qrEls.camSwitch) qrEls.camSwitch.hidden = true;
  startCameraStream();
  setTimeout(function () {
    if (qrCam.active && qrEls.camClose) qrEls.camClose.focus();
  }, 40);
}

function closeCamera(restoreFocus, keepBallHidden) {
  var wasActive = qrCam.active;
  qrCam.active = false;
  qrCam.token++;
  stopCameraStream();
  var restore = qrCam.restoreEl;
  qrCam.restoreEl = null;
  var split = document.getElementById('qrSplit');
  var canRestore = wasActive && restoreFocus !== false && restore && restore.isConnected && (!split || !split.hidden);
  if (canRestore) {
    try { restore.focus(); } catch (_) { /* ignore */ }
  } else if (qrEls.camOverlay && qrEls.camOverlay.contains(document.activeElement)) {
    try { document.activeElement.blur(); } catch (_) { /* ignore */ }
  }
  if (qrEls.camOverlay) {
    qrEls.camOverlay.setAttribute('data-open', 'false');
    qrEls.camOverlay.setAttribute('aria-hidden', 'true');
    qrEls.camOverlay.setAttribute('inert', '');
  }
  if (qrEls.camStatus) qrEls.camStatus.textContent = '正在启动…';
  if (qrEls.camError) qrEls.camError.hidden = true;
  if (!keepBallHidden && (!qrEls.scan || qrEls.scan.hidden)) setThemeBallHidden(false);
}

function switchCamera() {
  if (!qrCam.active || qrCam.devices.length < 2) return;
  qrCam.deviceIndex = (qrCam.deviceIndex + 1) % qrCam.devices.length;
  startCameraStream(qrCam.devices[qrCam.deviceIndex].deviceId);
}

function retryCamera() {
  if (!qrCam.active) return;
  if (qrEls.camError) qrEls.camError.hidden = true;
  startCameraStream();
}

function scheduleCameraScan(delay) {
  if (!qrCam.active) return;
  if (qrCam.timer) clearTimeout(qrCam.timer);
  qrCam.timer = setTimeout(cameraScanTick, delay == null ? 200 : delay);
}

async function cameraScanTick() {
  qrCam.timer = 0;
  if (!qrCam.active) return;
  var video = qrEls.camVideo;
  if (!video || video.readyState < 2 || !video.videoWidth) {
    scheduleCameraScan(180);
    return;
  }
  var text = null;
  if (qrCam.detector) {
    try {
      var codes = await qrCam.detector.detect(video);
      if (codes && codes.length && codes[0].rawValue) text = codes[0].rawValue;
    } catch (_) {
      qrCam.detector = null;
    }
  }
  var now = Date.now();
  if (!text && (!qrCam.detector || now - qrCam.lastFallback > 500)) {
    qrCam.lastFallback = now;
    var frame = cameraFrameCanvas(video, 800);
    if (frame) {
      try {
        var res = QRE.decodeImageData(frame.ctx.getImageData(0, 0, frame.canvas.width, frame.canvas.height));
        if (res) text = res.text;
      } catch (_) { /* keep scanning */ }
    }
  }
  if (!qrCam.active) return;
  if (text) {
    finishCameraScan(text);
    return;
  }
  scheduleCameraScan(200);
}

function finishCameraScan(text) {
  var video = qrEls.camVideo;
  var snap = video && video.videoWidth ? cameraFrameCanvas(video, 1000, true) : null;
  var canvas = snap && snap.canvas;
  closeCamera(false, true);
  if (navigator.vibrate) {
    try { navigator.vibrate(35); } catch (_) { /* ignore */ }
  }
  function done(url) {
    showScanResult(text, url || '');
    if (qrEls.use) qrEls.use.focus();
  }
  if (canvas && canvas.toBlob) {
    canvas.toBlob(function (blob) {
      done(blob ? URL.createObjectURL(blob) : '');
    }, 'image/jpeg', 0.86);
  } else {
    done('');
  }
}

function trapCameraFocus(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeCamera();
    return;
  }
  if (e.key !== 'Tab' || !qrEls.camOverlay) return;
  var nodes = qrEls.camOverlay.querySelectorAll('button:not([disabled]), [href], input:not([disabled])');
  var list = [];
  for (var i = 0; i < nodes.length; i++) {
    if (nodes[i].offsetParent !== null) list.push(nodes[i]);
  }
  if (!list.length) return;
  var first = list[0], last = list[list.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function setThemeBallHidden(hidden) {
  var ball = document.getElementById('themeBall');
  if (ball) ball.classList.toggle('is-hidden', !!hidden);
}

function showScanResult(text, url) {
  if (qrState.scanUrl) URL.revokeObjectURL(qrState.scanUrl);
  setThemeBallHidden(true);
  qrState.scanUrl = url;
  qrState.scanText = text;
  if (url) {
    qrEls.scanThumb.src = url;
    qrEls.scanThumb.hidden = false;
  } else {
    qrEls.scanThumb.removeAttribute('src');
    qrEls.scanThumb.hidden = true;
  }
  qrEls.scanText.textContent = text;
  qrEls.scanMeta.textContent = text.length + ' 字符';
  qrEls.scan.hidden = false;
  requestAnimationFrame(fitQrPreview);
}

function closeScan() {
  if (qrState.scanUrl) URL.revokeObjectURL(qrState.scanUrl);
  qrState.scanUrl = '';
  qrState.scanText = '';
  setThemeBallHidden(false);
  if (qrEls.scan) qrEls.scan.hidden = true;
  if (qrEls.scanThumb) qrEls.scanThumb.removeAttribute('src');
  if (qrEls.scanText) qrEls.scanText.textContent = '';
  requestAnimationFrame(fitQrPreview);
}

function useScanText() {
  if (!qrState.scanText) return;
  qrEls.text.value = qrState.scanText;
  closeScan();
  renderQr();
  toast('已填入内容');
  qrEls.text.focus();
}

function onAppThemeChange() {
  if (!qrState.ready) return;
  if (qrState.theme === 'auto' && qrState.text) renderQr();
  renderStyleThumbs();
}
