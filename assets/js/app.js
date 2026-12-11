/* ================= UI & LeiBox Motion Engines ================= */
'use strict';

const editor      = document.getElementById('editor');
const gutter      = document.getElementById('gutter');
const inMeta      = document.getElementById('inMeta');
const out         = document.getElementById('out');
const paneOut     = document.getElementById('paneOut');
const bannerEl    = document.getElementById('banner');
const partsBar    = document.getElementById('partsBar');
const viewSwitch  = document.getElementById('viewSwitch');
const fmtSwitch   = document.getElementById('fmtSwitch');
const toastEl     = document.getElementById('toast');
const fluidTipEl  = document.getElementById('fluidTip');
const splitEl     = document.getElementById('split');
const splitter    = document.getElementById('splitter');
const applyBtn    = document.getElementById('applyBtn');
const copyBtn     = document.getElementById('copyBtn');
const downloadBtn = document.getElementById('downloadBtn');
const indentSwitch = document.getElementById('indentSwitch');
const themeBall = document.getElementById('themeBall');
const themeWheelOverlay = document.getElementById('themeWheelOverlay');
const spHud       = document.getElementById('spHud');
const treeTools   = document.getElementById('treeTools');
const expandBtn   = document.getElementById('expandBtn');
const collapseBtn = document.getElementById('collapseBtn');

const state = {
  mode: 'text',
  minify: false,
  indent: 2,
  last: null
};

/* ---------- 安全存储 ---------- */
function storeGet(key) {
  try { return localStorage.getItem(key); } catch (_) { return null; }
}
function storeSet(key, val) {
  try { localStorage.setItem(key, val); } catch (_) { /* ignore */ }
}

/* ---------- SVG 图标工厂 ---------- */
function svgIcon(pathHtml, viewBox) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', viewBox || '0 0 16 16');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = pathHtml;
  return s;
}

const ICONS = {
  check: '<path d="M3.2 8.4l3.1 3.1 6.5-6.8"/>',
  close: '<path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6"/>',
  alert: '<path d="M8 4.2v4.6"/><circle cx="8" cy="11.6" r=".65" fill="currentColor" stroke="none"/>',
  chevDown: '<path d="M4.2 6.2L8 10l3.8-3.8"/>',
  chevRight: '<path d="M6.2 4.2L10 8l-3.8 3.8"/>',
  chevLeft: '<path d="M9.8 4.2L6 8l3.8 3.8"/>',
  copy: '<rect x="5.5" y="5.5" width="7.5" height="8.5" rx="1.5"/><path d="M3.5 10.5H3a1.5 1.5 0 0 1-1.5-1.5V3A1.5 1.5 0 0 1 3 1.5h6A1.5 1.5 0 0 1 10.5 3v.5"/>',
  braces: '<path d="M9.5 4.8C7.6 4.8 6.8 5.8 6.8 7.6v2.1c0 1.2-.6 2.1-1.8 2.3 1.2.2 1.8 1.1 1.8 2.3v2.1c0 1.8.8 2.8 2.7 2.8"/><path d="M14.5 4.8c1.9 0 2.7 1 2.7 2.8v2.1c0 1.2.6 2.1 1.8 2.3-1.2.2-1.8 1.1-1.8 2.3v2.1c0 1.8-.8 2.8-2.7 2.8"/>'
};

/* ---------- 通用工具 ---------- */
function el(tag, cls, text) {
  const d = document.createElement(tag);
  if (cls) d.className = cls;
  if (text !== undefined) d.textContent = text;
  return d;
}
function escHtml(v) {
  return String(v).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
}
function indentValue() {
  return state.indent === 'tab' ? '\t' : state.indent;
}
function pathToString(path) {
  let s = '$';
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    if (typeof p === 'number') s += '[' + p + ']';
    else if (/^[A-Za-z_$][\w$]*$/.test(p)) s += '.' + p;
    else s += '[' + JSON.stringify(p) + ']';
  }
  return s;
}
function saveBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
}

async function copyText(t, label) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(t);
    } else {
      throw new Error('fallback');
    }
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = t;
    ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) { /* ignore */ }
    ta.remove();
  }
  toast(label || '已复制');
}

function flashCopyButton() {
  const ico = copyBtn.querySelector('.copy-ico');
  const lbl = copyBtn.querySelector('.copy-label');
  clearTimeout(flashCopyButton._t);
  copyBtn.classList.add('copied');
  if (ico) ico.innerHTML = ICONS.check;
  if (lbl) lbl.textContent = '已复制';
  flashCopyButton._t = setTimeout(function () {
    copyBtn.classList.remove('copied');
    if (ico) ico.innerHTML = ICONS.copy;
    if (lbl) lbl.textContent = '复制';
  }, 1400);
}

function flareBeam(kind) {
  paneOut.dataset.beam = kind || '';
  paneOut.classList.add('beam-flare');
  clearTimeout(flareBeam._t);
  flareBeam._t = setTimeout(function () {
    paneOut.classList.remove('beam-flare');
  }, 1600);
}

/* ---------- LeiBox: Fluid Capsule Tooltip ---------- */
(function initFluidTooltip() {
  let activeEl = null;
  let hideTimer = 0;

  function place(target) {
    const text = target.getAttribute('data-tip');
    if (!text) return;
    fluidTipEl.textContent = text;
    const rect = target.getBoundingClientRect();
    const tipW = fluidTipEl.offsetWidth || 120;
    const tipH = fluidTipEl.offsetHeight || 26;
    const vw = window.innerWidth;
    let x = rect.left + rect.width / 2 - tipW / 2;
    x = Math.max(10, Math.min(vw - tipW - 10, x));
    let y = rect.bottom + 8;
    if (y + tipH > window.innerHeight - 10) {
      y = Math.max(8, rect.top - tipH - 8);
    }
    fluidTipEl.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(1)';
    fluidTipEl.classList.add('show');
    fluidTipEl.setAttribute('aria-hidden', 'false');
  }

  function hide() {
    activeEl = null;
    fluidTipEl.classList.remove('show');
    fluidTipEl.setAttribute('aria-hidden', 'true');
  }

  document.addEventListener('pointerover', function (e) {
    if (e.pointerType === 'touch') return;
    const target = e.target.closest('[data-tip]');
    if (!target || target === activeEl) return;
    clearTimeout(hideTimer);
    activeEl = target;
    place(target);
  });

  document.addEventListener('pointerout', function (e) {
    if (!activeEl) return;
    const related = e.relatedTarget;
    if (related && activeEl.contains(related)) return;
    if (related && related.closest && related.closest('[data-tip]')) return;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 90);
  });

  document.addEventListener('focusin', function (e) {
    const target = e.target.closest && e.target.closest('[data-tip]');
    if (!target) return;
    if (target.matches && !target.matches(':focus-visible')) return;
    clearTimeout(hideTimer);
    activeEl = target;
    place(target);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide);
  window.addEventListener('scroll', hide, true);
})();

/* ---------- LeiBox: Pixel Day–Night Toggle (Official WebGL2 Glass + Canvas 2D Fallback) ---------- */
/* 源自 LeiBox pixel-toggle（https://leibox.pantoria.cn/docs/animations/pixel-toggle · 设计参考 Zsolt Kacso） */
let pixelToggleCtrl = null;
function initPixelToggle() {
  const control = document.getElementById('themeBtn');
  const canvas = document.getElementById('themeCanvas');
  if (!control || !canvas) return { setTheme: function () {} };

  const TRACK_WIDTH = 520, TRACK_HEIGHT = 272, KNOB_SIZE = 240;
  const INSET = 16, TRAVEL = 248, RADIUS = 69, TURN = Math.PI * 2;
  const BTN_W = 62, BTN_H = 32, STAGE_W = 86, STAGE_H = 56;
  const SWITCH_SCALE = BTN_W / TRACK_WIDTH;
  const DAY_ANGLE = 0.5;
  const SLIDE_STIFFNESS = 224, SLIDE_DAMPING = 15.5;
  const SHAPE_STIFFNESS = 420, SHAPE_DAMPING = 24;

  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const mix = (a, b, f) => a + (b - a) * f;
  const wrap = (v, p) => (v % p + p) % p;
  const blend = (a, b, t) => a.map((c, idx) => Math.round(mix(c, b[idx], t)));
  const rgba = (c, a = 1) => 'rgba(' + c.join(',') + ',' + a + ')';
  const restAngle = (c) => c ? DAY_ANGLE : 0;
  const smooth = (p) => p * p * (3 - 2 * p);
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);
  const moonLight = [111, 134, 255];
  const sunLight = [255, 168, 46];

  const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => Boolean(reduceMotion && reduceMotion.matches);

  function makeMoon() {
    const pixels = [];
    for (let row = -8; row <= 8; row++) {
      for (let col = -8; col <= 8; col++) {
        if (Math.hypot(col, row) > 6.6) continue;
        const cut = Math.hypot(col - 3.3, row + 2.4);
        if (cut > 5.4) pixels.push([col, row, 1]);
        else if ((col + row) % 2 === 0) pixels.push([col, row, 0.15]);
      }
    }
    return pixels.concat([[7, -7, 1], [6, -7, 0.45], [8, -7, 0.45], [7, -8, 0.45], [7, -6, 0.45]]);
  }
  function makeSun() {
    const pixels = [];
    for (let row = -3; row <= 3; row++) {
      for (let col = -3; col <= 3; col++) {
        if (Math.hypot(col, row) <= 3.7) pixels.push([col, row, 1]);
      }
    }
    for (let ray = 0; ray < 8; ray++) {
      const ang = ray * Math.PI / 4;
      const dists = ray % 2 ? [5.9, 7.2] : [5.6, 6.6, 7.6];
      dists.forEach((d) => {
        pixels.push([Math.round(Math.cos(ang) * d), Math.round(Math.sin(ang) * d), 1]);
      });
    }
    return pixels;
  }

  const glyphs = [{ pixels: makeMoon(), size: 6.85 }, { pixels: makeSun(), size: 6.85 }];
  const particleCount = Math.max(glyphs[0].pixels.length, glyphs[1].pixels.length) + 20;

  function createPixelParticles() {
    let glyph = 0;
    const dots = Array.from({ length: particleCount }, () => {
      const a = Math.random() * TURN;
      const dist = Math.sqrt(Math.random()) * 74;
      return {
        scatterX: Math.cos(a) * dist,
        scatterY: Math.sin(a) * dist * 0.85,
        x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0,
        opacity: 0, targetOpacity: 0, phase: Math.random() * TURN
      };
    });
    function assign(index, immediate) {
      glyph = index;
      const { pixels, size } = glyphs[index];
      const targets = pixels.slice();
      for (let i = targets.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = targets[i]; targets[i] = targets[j]; targets[j] = tmp;
      }
      dots.forEach((dot, i) => {
        const target = targets[i];
        dot.tx = target ? target[0] * size : dot.scatterX;
        dot.ty = target ? target[1] * size : dot.scatterY;
        dot.targetOpacity = target ? target[2] : 0;
        if (immediate) {
          dot.x = dot.tx; dot.y = dot.ty;
          dot.opacity = dot.targetOpacity; dot.vx = dot.vy = 0;
        }
      });
    }
    function burst(strength) {
      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i];
        const a = Math.random() * TURN;
        const spd = (60 + Math.random() * 200) * strength;
        dot.vx += Math.cos(a) * spd;
        dot.vy += Math.sin(a) * spd;
      }
    }
    function advance(themeVal, agitationVal, ptr, center, dt) {
      const nextGlyph = themeVal > 0.5 ? 1 : 0;
      if (nextGlyph !== glyph) assign(nextGlyph, false);
      const scatter = Math.max(agitationVal, clamp(1 - Math.abs(2 * themeVal - 1) * 1.6));
      let moving = false;
      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i];
        dot.phase += dt * 2;
        const tx = mix(dot.tx, dot.scatterX, scatter) + Math.sin(dot.phase) * scatter * 6;
        const ty = mix(dot.ty, dot.scatterY, scatter) + Math.cos(dot.phase * 0.82) * scatter * 6;
        dot.vx += ((tx - dot.x) * 340 - dot.vx * 27) * dt;
        dot.vy += ((ty - dot.y) * 340 - dot.vy * 27) * dt;
        if (ptr) {
          const dx = dot.x - (ptr.x - center.x), dy = dot.y - (ptr.y - center.y);
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && dist < 49) {
            const force = (1 - Math.pow(dist / 49, 2)) * 2800 * dt / dist;
            dot.vx += dx * force;
            dot.vy += dy * force;
          }
        }
        dot.x += dot.vx * dt;
        dot.y += dot.vy * dt;
        const op = Math.max(dot.targetOpacity * (1 - scatter * 0.25), scatter * 0.55);
        dot.opacity = mix(dot.opacity, op, Math.min(1, dt * (op > dot.opacity ? 9 : 12)));
        if (!moving) {
          moving = Math.abs(tx - dot.x) + Math.abs(ty - dot.y) > 0.15 ||
            Math.abs(dot.vx) + Math.abs(dot.vy) > 0.8 ||
            Math.abs(op - dot.opacity) > 5e-3;
        }
      }
      return { scatter, moving };
    }
    function draw(ctx2d, center, themeVal, scatter, isMask) {
      const size = glyphs[glyph].size;
      const col = isMask ? [255, 255, 255] : blend([255, 245, 233], [37, 34, 31], themeVal);
      if (!isMask) ctx2d.shadowColor = '#fff0d9';
      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i];
        if (dot.opacity < 0.02) continue;
        const spd = clamp(Math.hypot(dot.vx, dot.vy) / 420);
        const h = size * 0.82 * (1 - spd * 0.35) * (1 - scatter * 0.35);
        if (!isMask) ctx2d.shadowBlur = dot.targetOpacity > 0.9 ? Math.max(0, (1 - 2 * themeVal) * 4) : 0;
        ctx2d.fillStyle = rgba(col, dot.opacity * (1 - spd * 0.2));
        ctx2d.fillRect(center.x + dot.x - h / 2, center.y + dot.y - h / 2, h, h);
      }
    }
    return { assign, advance, draw, burst };
  }

  /* ---- WebGL2 Glass Shader Renderer (Transparent-Edge Adapted) ---- */
  const vertexShader = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;
  const fragmentShader = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 resolution, sceneSize, trackHalf, knobCenter, knobHalf;
uniform float switchScale, theme, angle, impulse;
uniform sampler2D glyph;

float roundedDistance(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}
vec2 roundedNormal(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  vec2 n = max(q, 0.0);
  if (n.x + n.y < 0.001) n = q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  return normalize(n) * sign(p);
}
float ledDistance(vec2 p, float radius) {
  vec2 q = p - knobCenter;
  float offset = atan(q.y, q.x) - angle;
  float around = abs(atan(sin(offset), cos(offset)));
  float beyondTip = max(0.0, around - 0.92) * 122.0;
  float across = roundedDistance(q, knobHalf, radius) - 7.8;
  return length(vec2(beyondTip, across)) - 1.8;
}
vec3 illuminate(vec3 base, vec3 hue, float light) {
  vec3 add = base + hue * light;
  vec3 tint = mix(base, hue + 0.035, 1.0 - exp(-light * 1.18));
  return mix(add, tint, theme);
}
float maskSample(vec2 relative) {
  return texture(glyph, relative / 256.0 + 0.5).a;
}
float frostedMask(vec2 p, float haze) {
  float soft = (maskSample(p + vec2(4.0, 0.0)) + maskSample(p - vec2(4.0, 0.0))
              + maskSample(p + vec2(0.0, 4.0)) + maskSample(p - vec2(0.0, 4.0))) * 0.25;
  return mix(maskSample(p), soft, haze);
}
void main() {
  vec2 uv = vec2(gl_FragCoord.x, resolution.y - gl_FragCoord.y) / resolution;
  vec2 p = (uv - 0.5) * sceneSize / switchScale + trackHalf;
  vec2 onTrack = p - trackHalf;
  vec2 onKnob = p - knobCenter;
  float radius = min(69.0, min(knobHalf.x, knobHalf.y) - 1.0);
  vec3 hue = mix(vec3(0.435, 0.525, 1.0), vec3(1.0, 0.659, 0.180), theme);
  float strength = 1.0 + 0.38 * impulse;
  float led = ledDistance(p, radius);
  float distanceToLight = max(led, 0.0);
  float spill = (0.43 * exp(-distanceToLight / 21.0) + 0.33 * exp(-distanceToLight / 85.0)) * strength;
  float track = roundedDistance(onTrack, trackHalf, 86.0);

  // Soft transparent shadow + subtle ambient LED spill outside track (fades to 0 at canvas edges)
  float edgeFade = smoothstep(0.0, 0.14, uv.x) * smoothstep(1.0, 0.86, uv.x)
                 * smoothstep(0.0, 0.20, uv.y) * smoothstep(1.0, 0.80, uv.y);
  float shadow = 1.0 - smoothstep(-8.0, 42.0, roundedDistance(onTrack - vec2(0.0, 14.0), trackHalf, 86.0));
  float shadowAlpha = shadow * mix(0.42, 0.16, theme) * edgeFade;
  float outerGlow = clamp(max(0.0, spill - 0.045) * mix(0.55, 0.36, theme), 0.0, 0.6) * edgeFade;
  vec3 outPremul = hue * outerGlow;
  float outAlpha = clamp(shadowAlpha + outerGlow * 0.85, 0.0, 1.0);

  vec3 surface = vec3(0.0);
  float trAlpha = 1.0 - smoothstep(-1.4, 1.4, track);
  if (trAlpha > 0.001) {
    float floorY = onTrack.y / trackHalf.y;
    float trackWall = smoothstep(-19.0, 0.0, roundedDistance(onTrack - vec2(0.0, 8.0), trackHalf, 86.0));
    vec3 floorColor = vec3(mix(0.045, 0.895, theme) + floorY * mix(0.010, 0.006, theme) - trackWall * mix(0.025, 0.11, theme));
    floorColor = illuminate(floorColor, hue, spill * 0.56);
    float knobShadow = 1.0 - smoothstep(-8.0, 25.0, roundedDistance(onKnob - vec2(0.0, 11.0), knobHalf, radius));
    floorColor *= 1.0 - knobShadow * mix(0.52, 0.14, theme);
    float rim = 1.0 - smoothstep(0.0, 2.2, abs(track + 1.0));
    floorColor += rim * mix(0.08 + floorY * 0.03, -0.06 + floorY * 0.08, theme);
    surface = floorColor;

    float knob = roundedDistance(onKnob, knobHalf, radius);
    if (knob < 2.0) {
      float depth = max(-knob, 0.0);
      vec2 normal = roundedNormal(onKnob, knobHalf, radius);
      float bevel = pow(1.0 - clamp(depth / 31.0, 0.0, 1.0), 2.6);
      vec2 throughGlass = onKnob * 0.945 - normal * bevel * 47.0;
      vec2 fringe = normal * bevel * 3.8 + onKnob * 0.004;
      float haze = 0.06 + 0.74 * bevel;
      vec3 pixels = vec3(frostedMask(throughGlass - fringe, haze),
                         frostedMask(throughGlass, haze),
                         frostedMask(throughGlass + fringe, haze));
      float height = onKnob.y / knobHalf.y * 0.5 + 0.5;
      vec3 glass = mix(vec3(0.17 - height * 0.065), vec3(0.96 - height * 0.015), theme);
      vec3 ink = mix(vec3(1.0, 0.956, 0.906), vec3(0.145, 0.134, 0.123), theme);
      glass = mix(glass, ink, pixels);
      glass += vec3(1.0, 0.80, 0.58) * frostedMask(throughGlass, 1.0) * 0.13 * (1.0 - theme);
      float internal = (exp(-distanceToLight / 28.0) * 0.79 + exp(-distanceToLight / 73.0) * 0.22) * strength;
      float bevelLight = exp(-depth / 2.8) * exp(-distanceToLight / 47.0);
      glass = illuminate(glass, hue, internal * mix(1.25, 1.08, theme) + bevelLight * mix(0.94, 0.62, theme));
      float topRefl = max(0.0, dot(normal, normalize(vec2(-0.35, -1.0))));
      glass += topRefl * topRefl * exp(-depth / 1.55) * mix(0.48, 0.66, theme);
      glass += topRefl * bevel * mix(0.06, 0.12, theme);
      glass -= max(0.0, -normal.y) * bevel * mix(0.035, 0.016, theme);
      surface = mix(surface, glass, 1.0 - smoothstep(-1.4, 1.4, knob));
    }

    float nearLed = exp(-distanceToLight / 5.5) * 0.36;
    surface = illuminate(surface, hue, nearLed * strength);
    surface = mix(surface, mix(hue, vec3(1.0), mix(0.68, 0.4, theme)), 1.0 - smoothstep(-1.4, 1.4, led));
    surface = clamp(surface, 0.0, 1.0);
  }

  vec3 finalPremul = mix(outPremul, surface, trAlpha);
  float finalAlpha = mix(outAlpha, 1.0, trAlpha);
  color = vec4(finalPremul, finalAlpha);
}`;

  function compileShader(gl, kind, src) {
    const sh = gl.createShader(kind);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return sh;
    gl.deleteShader(sh);
    return null;
  }

  const dpr = Math.min(window.devicePixelRatio || 2, 3);
  function createGlassRenderer() {
    const mask = document.createElement('canvas');
    mask.width = mask.height = 256;
    const mctx = mask.getContext('2d');
    const gl = mctx && canvas.getContext('webgl2', {
      alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true
    });
    if (!gl) return null;
    const vs = compileShader(gl, gl.VERTEX_SHADER, vertexShader);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShader);
    const prog = gl.createProgram();
    if (prog && vs && fs) {
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
    }
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    if (!prog || !gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (prog) gl.deleteProgram(prog);
      return null;
    }
    const tex = gl.createTexture();
    if (!tex) { gl.deleteProgram(prog); return null; }

    const names = ['resolution', 'sceneSize', 'trackHalf', 'knobCenter', 'knobHalf', 'switchScale', 'theme', 'angle', 'impulse', 'glyph'];
    const u = {};
    names.forEach((n) => { u[n] = gl.getUniformLocation(prog, n); });
    canvas.width = Math.round(STAGE_W * dpr);
    canvas.height = Math.round(STAGE_H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(prog);
    gl.uniform2f(u.resolution, canvas.width, canvas.height);
    gl.uniform2f(u.sceneSize, STAGE_W, STAGE_H);
    gl.uniform2f(u.trackHalf, TRACK_WIDTH / 2, TRACK_HEIGHT / 2);
    gl.uniform1f(u.switchScale, SWITCH_SCALE);
    gl.uniform1i(u.glyph, 0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    return {
      draw(box, themeVal, phaseVal, impulseVal, dotsObj, scatter) {
        mctx.clearRect(0, 0, 256, 256);
        dotsObj.draw(mctx, { x: 128, y: 128 }, themeVal, scatter, true);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, mask);
        gl.uniform2f(u.knobCenter, box.x + box.width / 2, box.y + box.height / 2);
        gl.uniform2f(u.knobHalf, box.width / 2, box.height / 2);
        gl.uniform1f(u.theme, themeVal);
        gl.uniform1f(u.angle, Math.PI / 2 - (phaseVal % 1) * TURN);
        gl.uniform1f(u.impulse, impulseVal);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  }

  /* ---- Canvas 2D Fallback Renderer ---- */
  function createFallbackRenderer() {
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return { draw: function () {} };
    canvas.width = Math.round(STAGE_W * dpr);
    canvas.height = Math.round(STAGE_H * dpr);
    const ox = (STAGE_W - BTN_W) / 2;
    const oy = (STAGE_H - BTN_H) / 2;
    return {
      draw(box, themeVal, phaseVal, transit, dotsObj, scatter) {
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx2d.clearRect(0, 0, STAGE_W, STAGE_H);
        ctx2d.save();
        ctx2d.translate(ox, oy);
        ctx2d.scale(SWITCH_SCALE, SWITCH_SCALE);

        // Track
        const trackPath = new Path2D();
        if (trackPath.roundRect) trackPath.roundRect(0, 0, TRACK_WIDTH, TRACK_HEIGHT, 86);
        else trackPath.rect(0, 0, TRACK_WIDTH, TRACK_HEIGHT);
        const tg = ctx2d.createLinearGradient(0, 0, 0, TRACK_HEIGHT);
        tg.addColorStop(0, rgba(blend([9, 9, 10], [222, 222, 221], themeVal)));
        tg.addColorStop(1, rgba(blend([13, 13, 14], [235, 235, 234], themeVal)));
        ctx2d.fillStyle = tg;
        ctx2d.fill(trackPath);

        // Orbiting LED arc
        const wash = blend(moonLight, sunLight, themeVal);
        const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
        const ledAng = Math.PI / 2 - (phaseVal % 1) * TURN;
        ctx2d.save();
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, Math.min(box.width, box.height) / 2 + 12, ledAng - 0.9, ledAng + 0.9);
        ctx2d.strokeStyle = rgba(wash, 0.85);
        ctx2d.lineWidth = 14;
        ctx2d.lineCap = 'round';
        ctx2d.stroke();
        ctx2d.restore();

        // Knob
        const knobPath = new Path2D();
        if (knobPath.roundRect) knobPath.roundRect(box.x, box.y, box.width, box.height, RADIUS);
        else knobPath.rect(box.x, box.y, box.width, box.height);
        const kg = ctx2d.createLinearGradient(0, box.y, 0, box.y + box.height);
        kg.addColorStop(0, rgba(blend([72, 74, 84], [255, 255, 255], themeVal), 0.94));
        kg.addColorStop(1, rgba(blend([34, 36, 44], [238, 237, 233], themeVal), 0.92));
        ctx2d.fillStyle = kg;
        ctx2d.fill(knobPath);

        ctx2d.save();
        ctx2d.clip(knobPath);
        dotsObj.draw(ctx2d, { x: cx, y: cy }, themeVal, scatter, false);
        ctx2d.restore();

        ctx2d.restore();
      }
    };
  }

  let renderer = createGlassRenderer() || createFallbackRenderer();
  canvas.addEventListener('webglcontextlost', function (ev) {
    ev.preventDefault();
    renderer = createFallbackRenderer();
    render();
  });

  function knobGeometry(position, stretch, press) {
    const overshoot = Math.max(-position, position - 1, 0);
    const impact = Math.min(0.16, overshoot * 1.12);
    const squeeze = 1 - press * 0.055;
    const width = KNOB_SIZE * clamp((1 + stretch - impact) * squeeze, 0.82, 1.19);
    const height = KNOB_SIZE * clamp((1 - stretch * 0.45 + impact * 0.42) * squeeze, 0.85, 1.08);
    const center = INSET + KNOB_SIZE / 2 + clamp(position) * TRAVEL;
    const x = position > 1 ? TRACK_WIDTH - INSET - width
      : position < 0 ? INSET
      : clamp(center - width / 2, INSET, TRACK_WIDTH - INSET - width);
    return { x, y: (TRACK_HEIGHT - height) / 2, width, height };
  }

  const particles = createPixelParticles();
  let checked = true; // true = Day (light), false = Night (dark)
  let position = 1, theme = 1, phase = restAngle(true);
  let speed = 0, stretch = 0, stretchSpeed = 0, press = 0, agitation = 0;
  let colorMove, lightMove, drag, pointer;
  let frame = 0, lastTime = 0, audio = null, suppressClick = false;

  function render(box, scatter, transit) {
    renderer.draw(box || knobGeometry(position, stretch, press), clamp(theme), phase, transit || 0, particles, scatter || 0);
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }
  function snap() {
    stop();
    position = theme = Number(checked);
    phase = restAngle(checked);
    speed = stretch = stretchSpeed = press = agitation = 0;
    colorMove = lightMove = undefined;
    particles.assign(position, true);
    render();
  }
  function requestFrame() {
    if (!frame && !document.hidden && !reduced()) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    frame = 0;
    const dt = lastTime ? clamp((now - lastTime) / 1000, 1e-3, 0.033) : 1 / 60;
    lastTime = now;
    const substep = dt / 4;
    let transit = 0;
    if (drag && drag.active) {
      const posTheme = 1 / (1 + Math.exp(-(position - 0.5) / 0.07));
      theme = mix(theme, posTheme, 1 - Math.exp(-dt * 14));
      phase = mix(phase, drag.base + clamp(position) * DAY_ANGLE, 1 - Math.exp(-dt * 18));
      speed *= Math.exp(-dt * 16);
      transit = 0.5;
    } else {
      if (colorMove) {
        const p = clamp((now - colorMove.start) / colorMove.duration);
        theme = mix(colorMove.from, Number(checked), smooth(p));
        if (p === 1) colorMove = undefined;
      }
      if (lightMove) {
        const p = clamp((now - lightMove.start) / lightMove.duration);
        phase = mix(lightMove.from, lightMove.to, easeOut(p));
        transit = Math.min(1, p * 8) * Math.pow(1 - p, 2.2);
        if (p === 1) lightMove = undefined;
      }
      for (let i = 0; i < 4; i++) {
        speed += ((Number(checked) - position) * SLIDE_STIFFNESS - speed * SLIDE_DAMPING) * substep;
        position += speed * substep;
      }
      if (Math.abs(position - Number(checked)) < 1e-4 && Math.abs(speed) < 1e-3) {
        position = Number(checked);
        speed = 0;
      }
    }

    const stretchGoal = Math.min(0.18, Math.abs(speed) * 0.024);
    for (let i = 0; i < 4; i++) {
      stretchSpeed += ((stretchGoal - stretch) * SHAPE_STIFFNESS - stretchSpeed * SHAPE_DAMPING) * substep;
      stretch += stretchSpeed * substep;
    }
    if (!stretchGoal && Math.abs(stretch) < 1e-4 && Math.abs(stretchSpeed) < 1e-3) stretch = stretchSpeed = 0;

    const pressTarget = drag ? 1 : 0;
    press = mix(press, pressTarget, 1 - Math.exp(-dt * (drag ? 30 : 21)));
    if (Math.abs(press - pressTarget) < 1e-3) press = pressTarget;
    agitation = Math.max(drag && !drag.active ? 0.3 : 0, agitation - dt * 7);

    const box = knobGeometry(position, stretch, press);
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const livePtr = pointer && now - pointer.at < 160 ? pointer : undefined;
    const res = particles.advance(clamp(theme), agitation, livePtr, center, dt);
    render(box, res.scatter, transit);

    if (res.moving || agitation || position !== Number(checked) || stretch || press !== pressTarget || colorMove || lightMove || (drag && drag.active)) {
      requestFrame();
    } else {
      lastTime = 0;
    }
  }

  function playClick() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!audio) audio = new AC();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      const start = audio.currentTime;
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(checked ? 1500 : 900, start);
      tone.frequency.exponentialRampToValueAtTime(checked ? 2300 : 480, start + 0.06);
      volume.gain.setValueAtTime(1e-4, start);
      volume.gain.exponentialRampToValueAtTime(0.08, start + 5e-3);
      volume.gain.exponentialRampToValueAtTime(1e-4, start + 0.09);
      tone.connect(volume).connect(audio.destination);
      tone.onended = function () { tone.disconnect(); volume.disconnect(); };
      tone.start(start);
      tone.stop(start + 0.1);
    } catch (_) { /* ignore */ }
  }

  function change(next, trigger, trusted) {
    const changed = next !== checked;
    checked = next;
    control.setAttribute('aria-checked', String(checked));
    if (reduced() || document.hidden || trigger === 'instant') {
      snap();
    } else {
      const now = performance.now();
      const clicking = trigger === 'click';
      const rest = restAngle(checked);
      const finalPhase = clicking ? Math.ceil(phase + 0.1 - rest) + rest : Math.round(phase - rest) + rest;
      colorMove = { from: theme, start: now, duration: clicking ? (checked ? 100 : 70) : 140 };
      lightMove = { from: phase, to: finalPhase, start: now + (clicking ? 10 : 0), duration: clicking ? 900 : 700 };
      if (clicking) {
        press = Math.max(press, 0.65);
        agitation = 0.8;
        particles.burst(1.1);
      }
      requestFrame();
    }
    if (changed && trigger !== 'update' && trigger !== 'instant' && trigger !== 'cancel') {
      if (trusted) playClick();
      applyTheme(checked ? 'light' : 'dark', false, true);
    }
  }

  function point(e) {
    const rect = control.getBoundingClientRect();
    const scale = rect.width / TRACK_WIDTH;
    return { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale };
  }

  control.addEventListener('pointerdown', function (e) {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    const local = point(e);
    drag = {
      id: e.pointerId,
      startX: local.x,
      startPosition: position,
      x: local.x,
      at: performance.now(),
      velocity: 0,
      active: false,
      base: 0
    };
    suppressClick = false;
    try { control.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    if (!reduced()) {
      agitation = 0.3;
      particles.burst(0.35);
      requestFrame();
    }
  });

  control.addEventListener('pointermove', function (e) {
    if (drag && e.pointerId !== drag.id) return;
    const local = point(e);
    pointer = e.pointerType === 'touch' && !drag ? undefined : { x: local.x, y: local.y, at: performance.now() };
    if (drag) {
      const delta = local.x - drag.startX;
      const threshold = e.pointerType === 'touch' ? 28 : 14;
      if (!drag.active && Math.abs(delta) > threshold) {
        drag.active = true;
        drag.base = Math.round(phase - position * DAY_ANGLE);
        control.dataset.dragging = '';
        colorMove = lightMove = undefined;
      }
      if (drag.active) {
        const raw = drag.startPosition + delta / TRAVEL;
        const next = raw < 0 ? -Math.pow(-raw, 0.6) * 0.05 : raw > 1 ? 1 + Math.pow(raw - 1, 0.6) * 0.05 : raw;
        const now = performance.now();
        const elapsed = Math.max(1, now - drag.at);
        drag.velocity = mix(drag.velocity, (local.x - drag.x) / elapsed, 0.5);
        speed = mix(speed, (next - position) * 1000 / elapsed, 0.5);
        drag.x = local.x;
        drag.at = now;
        position = next;
        agitation = Math.max(agitation, clamp(Math.abs(drag.velocity) * 1.6) * 0.9);
        if (reduced()) {
          theme = Number(next >= 0.5);
          phase = drag.base + clamp(next) * DAY_ANGLE;
          particles.assign(theme, true);
          render();
        }
      }
    }
    requestFrame();
  });

  control.addEventListener('pointerleave', function () {
    pointer = undefined;
    requestFrame();
  });

  function finishDrag(e) {
    if (!drag || (e && typeof e.pointerId === 'number' && e.pointerId !== drag.id)) return;
    const completed = e && e.type === 'pointerup';
    const d = drag;
    drag = undefined;
    if (!e || e.pointerType === 'touch' || !completed) pointer = undefined;
    delete control.dataset.dragging;
    if (!d.active) return;
    suppressClick = true;
    const fling = performance.now() - d.at <= 120 && Math.abs(d.velocity) > 0.6;
    const next = completed ? (fling ? d.velocity > 0 : position >= 0.5) : checked;
    change(next, completed ? 'drag' : 'cancel', Boolean(e && e.isTrusted));
  }

  control.addEventListener('pointerup', finishDrag);
  control.addEventListener('pointercancel', finishDrag);
  control.addEventListener('lostpointercapture', finishDrag);
  window.addEventListener('blur', function () { finishDrag(null); });

  control.addEventListener('click', function (e) {
    if (e.detail && suppressClick) return;
    change(!checked, 'click', e.isTrusted);
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) return;
    drag = pointer = undefined;
    delete control.dataset.dragging;
    snap();
  });

  return {
    setTheme: function (themeName, instant) {
      const nextChecked = themeName !== 'dark';
      if (instant) {
        checked = nextChecked;
        control.setAttribute('aria-checked', String(checked));
        snap();
      } else if (nextChecked !== checked) {
        change(nextChecked, 'update', false);
      }
    }
  };
}

/* ---------- 行号与输入统计 ---------- */
let gutterErrLine = 0;
function updateGutter(force) {
  const v = editor.value;
  let lines = v.length ? 1 : 0;
  for (let i = 0; i < v.length; i++) if (v.charCodeAt(i) === 10) lines++;
  const displayLines = Math.max(1, lines);
  inMeta.textContent = (lines ? lines : 0) + ' 行 · ' + v.length + ' 字符';
  const stamp = displayLines + ':' + gutterErrLine;
  if (force || gutter.dataset.stamp !== stamp) {
    let html = '';
    for (let i = 1; i <= displayLines; i++) {
      html += (i === gutterErrLine) ? '<div class="err">' + i + '</div>' : '<div>' + i + '</div>';
    }
    gutter.innerHTML = html;
    gutter.dataset.stamp = stamp;
  }
  gutter.scrollTop = editor.scrollTop;
  scheduleEditorWrapHeights();
}
editor.addEventListener('scroll', function () { gutter.scrollTop = editor.scrollTop; });

/* ---------- 软换行：行号高度跟随视觉折行（只精确测量疑似超宽的行） ---------- */
let wrapMeterEl = null;
let wrapCharCtx = null;
let wrapMeasureFrame = 0;

function getWrapMeter() {
  if (!wrapMeterEl) {
    wrapMeterEl = document.createElement('div');
    wrapMeterEl.className = 'wrap-meter';
    wrapMeterEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(wrapMeterEl);
  }
  return wrapMeterEl;
}

function isWideCode(cp) {
  return (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1faff) ||
    (cp >= 0x20000 && cp <= 0x3fffd);
}

function estimateLineCols(line, tabSize) {
  let cols = 0;
  for (const ch of line) {
    if (ch === '\t') cols += tabSize - (cols % tabSize);
    else cols += isWideCode(ch.codePointAt(0)) ? 2 : 1;
  }
  return cols;
}

function measureCharWidth(cs) {
  if (!wrapCharCtx) {
    const canvas = document.createElement('canvas');
    wrapCharCtx = canvas.getContext('2d');
  }
  wrapCharCtx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
  return wrapCharCtx.measureText('0').width || 7.8;
}

function updateEditorWrapHeights() {
  if (!editor || !gutter || !gutter.children.length) return;
  if (editor.offsetParent === null) return;
  const cs = getComputedStyle(editor);
  const contentWidth = Math.max(40,
    editor.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
  const lineHeight = parseFloat(cs.lineHeight) || 22;
  const tabSize = parseInt(cs.tabSize, 10) || 2;
  const charWidth = measureCharWidth(cs) || 7.8;
  const lines = editor.value.split('\n');
  const nodes = gutter.children;
  const heights = new Array(lines.length);

  const meter = getWrapMeter();
  meter.style.width = contentWidth + 'px';
  meter.style.fontFamily = cs.fontFamily;
  meter.style.fontSize = cs.fontSize;
  meter.style.fontWeight = cs.fontWeight;
  meter.style.fontStyle = cs.fontStyle;
  meter.style.lineHeight = cs.lineHeight;
  meter.style.letterSpacing = cs.letterSpacing;
  meter.style.wordSpacing = cs.wordSpacing;
  meter.style.tabSize = String(tabSize);
  meter.textContent = '';

  const pending = [];
  const frag = document.createDocumentFragment();
  const fitWidth = contentWidth * 0.97;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) { heights[i] = lineHeight; continue; }
    if (estimateLineCols(line, tabSize) * charWidth <= fitWidth) {
      heights[i] = lineHeight;
      continue;
    }
    const div = document.createElement('div');
    div.textContent = line;
    frag.appendChild(div);
    pending.push([i, div]);
  }
  if (pending.length) {
    meter.appendChild(frag);
    void meter.offsetHeight;
    for (let i = 0; i < pending.length; i++) {
      heights[pending[i][0]] = Math.max(lineHeight, Math.round(pending[i][1].offsetHeight));
    }
    meter.textContent = '';
  }

  for (let i = 0; i < nodes.length; i++) {
    const h = heights[i] || lineHeight;
    if (nodes[i].style.height !== h + 'px') nodes[i].style.height = h + 'px';
  }
  gutter.scrollTop = editor.scrollTop;
}

function scheduleEditorWrapHeights() {
  if (wrapMeasureFrame) return;
  wrapMeasureFrame = requestAnimationFrame(function () {
    wrapMeasureFrame = 0;
    updateEditorWrapHeights();
  });
}

if (typeof ResizeObserver !== 'undefined') {
  try {
    new ResizeObserver(scheduleEditorWrapHeights).observe(editor);
  } catch (_) { /* ignore */ }
}
window.addEventListener('resize', scheduleEditorWrapHeights);

let autoTimer = null;
editor.addEventListener('input', function () {
  updateGutter();
  clearTimeout(autoTimer);
  if (editor.value.length > 1500000) {
    toast('内容较大，已暂停自动解析');
    return;
  }
  autoTimer = setTimeout(function () { run(); }, 240);
});

/* ---------- 渲染：树形 ---------- */
function keySpan(key, path, isIdx) {
  const sp = el('span', isIdx ? 'idx' : 'k', isIdx ? String(key) : JSON.stringify(key));
  const pathStr = pathToString(path);
  sp.title = '点击复制路径 ' + pathStr;
  sp.tabIndex = 0;
  sp.setAttribute('role', 'button');
  sp.setAttribute('aria-label', '复制路径 ' + pathStr);
  function onCopy(ev) {
    ev.stopPropagation();
    copyText(pathStr, '已复制路径 ' + pathStr);
  }
  sp.addEventListener('click', onCopy);
  sp.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onCopy(ev); }
  });
  return sp;
}

function valueSpan(v) {
  let cls, txt;
  if (v === null) { cls = 'nl'; txt = 'null'; }
  else if (typeof v === 'string') { cls = 's'; txt = JSON.stringify(v); }
  else if (typeof v === 'number') { cls = 'n'; txt = String(v); }
  else if (typeof v === 'boolean') { cls = 'b'; txt = String(v); }
  else { cls = 'nl'; txt = String(v); }

  let disp = txt;
  if (disp.length > 260) disp = disp.slice(0, 260) + '…';
  const sp = el('span', cls, disp);
  sp.title = '点击复制值' + (txt.length > 260 ? '（完整内容）' : '');
  sp.tabIndex = 0;
  sp.setAttribute('role', 'button');
  function onCopy(ev) {
    ev.stopPropagation();
    const payload = typeof v === 'string' ? v : JSON.stringify(v);
    copyText(payload, '已复制值');
  }
  sp.addEventListener('click', onCopy);
  sp.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onCopy(ev); }
  });
  return sp;
}

function renderNode(value, key, depth, isLast, path) {
  const isArr = Array.isArray(value);
  const isObj = value !== null && typeof value === 'object' && !isArr;
  const indent = depth * 18;

  if (!isArr && !isObj) {
    const line = el('div', 'ln');
    line.style.paddingLeft = (indent + 24) + 'px';
    if (key !== null) {
      line.appendChild(keySpan(key, path, typeof key === 'number'));
      line.appendChild(el('span', 'punc', ': '));
    }
    line.appendChild(valueSpan(value));
    if (!isLast) line.appendChild(el('span', 'punc', ','));
    return line;
  }

  const nd = el('div', 'nd');
  nd.dataset.d = depth;

  const head = el('div', 'ln collapsible');
  head.style.paddingLeft = (indent + 6) + 'px';
  const caret = el('span', 'caret');
  caret.appendChild(svgIcon(ICONS.chevDown));
  caret.tabIndex = 0;
  caret.setAttribute('role', 'button');
  caret.setAttribute('aria-label', '折叠或展开节点');
  caret.setAttribute('aria-expanded', 'true');
  head.appendChild(caret);

  if (key !== null) {
    head.appendChild(keySpan(key, path, typeof key === 'number'));
    head.appendChild(el('span', 'punc', ': '));
  }
  head.appendChild(el('span', 'punc', isArr ? '[' : '{'));

  const entries = isArr ? value.length : Object.keys(value).length;
  head.appendChild(el('span', 'summary', entries + (isArr ? ' 项' : ' 字段')));
  head.appendChild(el('span', 'punc collapse-close', isArr ? ']' : '}'));
  if (!isLast) head.appendChild(el('span', 'punc comma-inline', ','));

  function toggle() {
    const collapsed = nd.classList.toggle('collapsed');
    caret.setAttribute('aria-expanded', String(!collapsed));
  }

  caret.addEventListener('click', function (ev) {
    ev.stopPropagation();
    toggle();
  });
  caret.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      ev.stopPropagation();
      toggle();
    }
  });
  head.addEventListener('click', function (ev) {
    if (ev.target.closest('.k, .idx, .caret')) return;
    if (window.getSelection && window.getSelection().toString()) return;
    toggle();
  });

  const ch = el('div', 'ch');
  if (isArr) {
    for (let idx = 0; idx < value.length; idx++) {
      ch.appendChild(renderNode(value[idx], idx, depth + 1, idx === value.length - 1, path.concat([idx])));
    }
  } else {
    const keys = Object.keys(value);
    for (let idx = 0; idx < keys.length; idx++) {
      const k = keys[idx];
      ch.appendChild(renderNode(value[k], k, depth + 1, idx === keys.length - 1, path.concat([k])));
    }
  }

  const close = el('div', 'ln close');
  close.style.paddingLeft = (indent + 24) + 'px';
  close.appendChild(el('span', 'punc', isArr ? ']' : '}'));
  if (!isLast) close.appendChild(el('span', 'punc', ','));

  nd.appendChild(head);
  nd.appendChild(ch);
  nd.appendChild(close);
  return nd;
}

function renderTree(value) {
  const wrap = el('div', 'tree');
  wrap.appendChild(renderNode(value, null, 0, true, []));
  return wrap;
}

/* ---------- 渲染：文本 ---------- */
function highlightLine(s) {
  const escaped = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return escaped.replace(
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
    function (m, str, colon, lit, num) {
      if (str !== undefined) {
        if (colon) {
          return '<span class="tok-k">' + str + '</span><span class="punc">' + colon + '</span>';
        }
        return '<span class="tok-s">' + str + '</span>';
      }
      if (lit !== undefined) {
        return '<span class="' + (lit === 'null' ? 'tok-null' : 'tok-bool') + '">' + lit + '</span>';
      }
      if (num !== undefined) return '<span class="tok-num">' + num + '</span>';
      return m;
    }
  );
}

function renderTextView(text) {
  const wrap = el('div', 'textview');
  const lines = text.split('\n');
  const frag = document.createDocumentFragment();
  for (let i = 0; i < lines.length; i++) {
    const row = el('div', 'trow');
    const ln = el('span', 'tln', String(i + 1));
    const code = el('span', 'tcode');
    code.innerHTML = highlightLine(lines[i]);
    row.appendChild(ln);
    row.appendChild(code);
    frag.appendChild(row);
  }
  wrap.appendChild(frag);
  return wrap;
}

/* ---------- 渲染：空状态 / 错误 ---------- */
function renderEmpty(msg) {
  out.textContent = '';
  partsBar.hidden = true;
  bannerEl.textContent = '';
  paneOut.dataset.beam = '';
  setResultButtonsDisabled(true);

  const wrap = el('div', 'empty');
  const art = el('div', 'empty-art');
  art.appendChild(svgIcon(ICONS.braces, '0 0 24 24'));
  wrap.appendChild(art);
  wrap.appendChild(el('p', 'empty-title', msg || '在左侧粘贴 JSON'));
  out.appendChild(wrap);
}

function renderError(res, raw) {
  partsBar.hidden = true;
  bannerEl.textContent = '';
  out.textContent = '';

  const err = res.error || { message: '解析失败', pos: 0 };
  const pos = Math.max(0, Math.min(err.pos || 0, raw.length));
  const loc = posToLineCol(raw, pos);
  const nl = raw.indexOf('\n', loc.lineStart);
  const lineEnd = nl === -1 ? raw.length : nl;
  const lineText = raw.slice(loc.lineStart, lineEnd);

  const from = Math.max(0, loc.col - 1 - 34);
  const windowLen = 90;
  const head3 = from > 0 ? '…' : '';
  const tail3 = (from + windowLen < lineText.length) ? '…' : '';
  const slice = lineText.slice(from, from + windowLen);
  const hitLocal = Math.max(0, Math.min(slice.length, loc.col - 1 - from));

  const beforeRaw = head3 + slice.slice(0, hitLocal);
  const hitCh = slice[hitLocal] || ' ';
  const afterRaw = slice.slice(hitLocal + 1) + tail3;

  const beforeDisp = beforeRaw.replace(/\t/g, '  ');
  const hitDisp = hitCh === '\t' ? '  ' : hitCh;
  const afterDisp = afterRaw.replace(/\t/g, '  ');

  const wrap = el('div', 'err-wrap');
  const card = el('div', 'err-card');
  card.setAttribute('role', 'alert');

  const head = el('div', 'err-head');
  const badge = el('span', 'x');
  badge.appendChild(svgIcon(ICONS.alert));
  head.appendChild(badge);
  head.appendChild(document.createTextNode('解析失败'));
  card.appendChild(head);

  card.appendChild(el('div', 'err-msg', err.message));
  card.appendChild(el('div', 'err-loc', '第 ' + loc.line + ' 行，第 ' + loc.col + ' 列 · 字符位置 ' + pos));

  const pre = el('pre', 'err-snippet');
  pre.innerHTML =
    escHtml(beforeDisp) +
    '<span class="hit">' + escHtml(hitDisp) + '</span>' +
    escHtml(afterDisp) + '\n' +
    '<span class="caret-pad" aria-hidden="true">' + escHtml(beforeDisp) + '</span>' +
    '<span class="caret-line">^</span>';
  card.appendChild(pre);

  gutterErrLine = loc.line;
  updateGutter(true);

  const tips = [];
  if (raw.indexOf('\\"') > -1) tips.push('文本里出现 \\" ，可能是整段被多转义了一层，可点左侧的「去转义」。');
  if (hasBareSingleQuote(raw)) tips.push('检测到单引号，JSON 只接受双引号，自动修复会尝试转换。');
  if (/,\s*[}\]]/.test(raw)) tips.push('检测到尾随逗号（例如 [1,2,]），请检查附近是否还有语法错误。');
  if (/\/\/|\/\*/.test(raw)) tips.push('检测到注释内容，请检查注释是否未正确闭合。');
  if (/[“”‘’]/.test(raw)) tips.push('检测到中文引号，请检查是否成对闭合。');
  if (!tips.length) tips.push('检查是否有未闭合的引号或括号，或键值之间缺少冒号 / 逗号。');

  const ul = el('ul', 'err-tips');
  tips.forEach(function (t) {
    const li = el('li');
    const ico = svgIcon(ICONS.chevRight);
    ico.classList.add('tip-ico');
    li.appendChild(ico);
    li.appendChild(el('span', '', t));
    ul.appendChild(li);
  });
  card.appendChild(ul);

  if (res.repairs && res.repairs.length) {
    const done = el('ul', 'err-tips');
    const li = el('li');
    const ico = svgIcon(ICONS.chevRight);
    ico.classList.add('tip-ico');
    li.appendChild(ico);
    li.appendChild(el('span', '', '已尝试修复：' + res.repairs.map(function (r) {
      return r.name + (r.count > 1 ? ' ×' + r.count : '');
    }).join(' · ')));
    done.appendChild(li);
    card.appendChild(done);
  }

  const actions = el('div', 'err-actions');
  const locate = el('button', 'btn sm', '定位到错误行');
  locate.addEventListener('click', function () {
    const lh = parseFloat(getComputedStyle(editor).lineHeight) || 22;
    editor.focus();
    editor.setSelectionRange(pos, Math.min(pos + 1, editor.value.length));
    updateEditorWrapHeights();
    let top = 0;
    for (let i = 0; i < loc.line - 1 && i < gutter.children.length; i++) {
      top += gutter.children[i].offsetHeight;
    }
    editor.scrollTop = Math.max(0, top - 3 * lh);
    updateGutter();
    scheduleEditorWrapHeights();
    toast('已定位到第 ' + loc.line + ' 行');
  });
  actions.appendChild(locate);
  card.appendChild(actions);

  wrap.appendChild(card);
  out.appendChild(wrap);
  flareBeam('err');
}

/* ---------- 渲染：修复提示条（带胶囊徽章） ---------- */
function renderBanner(repairs) {
  bannerEl.textContent = '';
  if (!repairs || !repairs.length) return;

  const total = repairs.reduce(function (a, r) { return a + (r.count || 1); }, 0);
  const b = el('div', 'banner ok');
  const ico = el('span', 'b-ico');
  ico.appendChild(svgIcon(ICONS.check));
  b.appendChild(ico);

  const main = el('div', 'b-main');
  main.appendChild(el('div', 'b-title', '已自动修复 ' + total + ' 处 · ' + repairs.length + ' 类问题'));
  const pills = el('div', 'repair-pills');
  repairs.forEach(function (r) {
    const pill = el('span', 'repair-pill');
    pill.appendChild(document.createTextNode(r.name));
    if (r.count > 1) {
      pill.appendChild(el('span', 'rp-cnt', '×' + r.count));
    }
    pills.appendChild(pill);
  });
  main.appendChild(pills);
  b.appendChild(main);

  const act = el('div', 'b-act');
  const apply = el('button', 'btn sm', '应用到左侧');
  apply.addEventListener('click', applyToLeft);
  act.appendChild(apply);
  const close = el('button', 'btn ghost sm icon-only');
  close.setAttribute('aria-label', '关闭修复提示');
  close.setAttribute('data-tip', '关闭提示');
  close.appendChild(svgIcon(ICONS.close));
  close.addEventListener('click', function () { bannerEl.textContent = ''; });
  act.appendChild(close);
  b.appendChild(act);

  bannerEl.appendChild(b);
}

/* ---------- 结果分段与输出 ---------- */
function activePart() {
  if (!state.last) return null;
  const n = state.last.parts.length;
  return state.last.parts[Math.min(state.last.active, n - 1)];
}

function partText(part) {
  if (part.text == null) {
    part.text = state.minify
      ? JSON.stringify(part.value)
      : JSON.stringify(part.value, null, indentValue());
  }
  return part.text;
}

function currentRepairs() {
  if (!state.last) return [];
  return (state.last.repairs || []).concat(activePart().repairs || []);
}

function renderPartsBar() {
  partsBar.textContent = '';
  const parts = state.last ? state.last.parts : null;
  if (!parts || parts.length < 2) { partsBar.hidden = true; return; }
  partsBar.hidden = false;
  partsBar.appendChild(el('span', 'parts-label', '拆分片段'));

  if (parts.length <= 12) {
    const box = el('div', 'parts-tabs');
    parts.forEach(function (part, idx) {
      const btn = el('button', idx === state.last.active ? 'active' : '', String(idx + 1));
      btn.setAttribute('data-tip', '查看第 ' + (idx + 1) + ' 段');
      btn.setAttribute('aria-pressed', String(idx === state.last.active));
      btn.addEventListener('click', function () { selectPart(idx); });
      box.appendChild(btn);
    });
    partsBar.appendChild(box);
    partsBar.appendChild(el('span', 'parts-count', '共 ' + parts.length + ' 段'));
    return;
  }

  const selWrap = el('span', 'parts-select-wrap');
  const sel = el('select', 'parts-select');
  sel.setAttribute('aria-label', '选择拆分片段');
  parts.forEach(function (part, idx) {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = '第 ' + (idx + 1) + ' 段';
    sel.appendChild(opt);
  });
  sel.value = String(state.last.active);
  sel.addEventListener('change', function () { selectPart(Number(sel.value)); });
  selWrap.appendChild(sel);
  const chev = svgIcon(ICONS.chevDown);
  chev.classList.add('sel-chev');
  selWrap.appendChild(chev);
  partsBar.appendChild(selWrap);

  const prev = el('button', 'btn ghost sm icon-only');
  const next = el('button', 'btn ghost sm icon-only');
  prev.appendChild(svgIcon(ICONS.chevLeft));
  next.appendChild(svgIcon(ICONS.chevRight));
  prev.setAttribute('aria-label', '上一段');
  next.setAttribute('aria-label', '下一段');
  prev.setAttribute('data-tip', '上一段');
  next.setAttribute('data-tip', '下一段');
  prev.disabled = state.last.active === 0;
  next.disabled = state.last.active === parts.length - 1;
  prev.addEventListener('click', function () { selectPart(Math.max(0, state.last.active - 1)); });
  next.addEventListener('click', function () { selectPart(Math.min(parts.length - 1, state.last.active + 1)); });
  partsBar.appendChild(prev);
  partsBar.appendChild(next);
  partsBar.appendChild(el('span', 'parts-count', '共 ' + parts.length + ' 段'));
}

function tooBigForTree() {
  return !!state.last && countNodes(activePart().value) > 8000;
}

function selectPart(idx) {
  if (!state.last || idx === state.last.active) return;
  state.last.active = idx;
  if (state.mode === 'tree' && tooBigForTree()) {
    state.mode = 'text';
    syncTabs();
    toast('当前片段节点较多，已自动切回文本视图');
  }
  renderPartsBar();
  renderOutput();
  renderBanner(currentRepairs());
}

function setResultButtonsDisabled(disabled) {
  ['applyBtn', 'copyBtn', 'downloadBtn'].forEach(function (id) {
    document.getElementById(id).disabled = disabled;
  });
}

function renderOutput() {
  out.textContent = '';
  if (!state.last) { renderEmpty(); return; }
  const part = activePart();
  const txt = partText(part);
  out.appendChild(state.mode === 'tree' ? renderTree(part.value) : renderTextView(txt));
  setResultButtonsDisabled(false);
}

/* ---------- 主流程 ---------- */
function run(opts) {
  opts = opts || {};
  if (typeof opts.minify === 'boolean') state.minify = opts.minify;
  const raw = editor.value;
  gutterErrLine = 0;
  if (!raw.trim()) {
    state.last = null;
    renderEmpty();
    syncTabs();
    updateGutter(true);
    return;
  }

  const res = analyze(raw);

  if (!res.ok) {
    state.last = null;
    setResultButtonsDisabled(true);
    renderError(res, raw);
    syncTabs();
    return;
  }

  const rawParts = (res.parts && res.parts.length)
    ? res.parts
    : [{ value: res.value, repairs: [] }];
  state.last = {
    parts: rawParts.map(function (part) {
      return { value: part.value, text: null, repairs: part.repairs || [] };
    }),
    active: 0,
    repairs: res.repairs || []
  };

  const nodes = countNodes(activePart().value);
  if (nodes > 8000 && state.mode === 'tree') {
    state.mode = 'text';
    toast('内容较大（' + nodes + ' 个节点），已切换为文本视图');
  }

  renderPartsBar();
  renderOutput();
  renderBanner(currentRepairs());
  syncTabs();
  updateGutter(true);
  flareBeam(currentRepairs().length ? 'ok' : '');
}

function applyToLeft() {
  if (!state.last) { toast('还没有可应用的结果'); return; }
  clearTimeout(autoTimer);
  editor.value = partText(activePart());
  gutterErrLine = 0;
  updateGutter(true);
  run();
  toast('已应用到左侧');
}

/* ---------- 光学分段拖动开关 ---------- */
function applySwitchPick(sw, value) {
  const opts = Array.prototype.slice.call(sw.querySelectorAll('.switch-opt'));
  const idx = opts.findIndex(function (o) { return o.dataset.pick === value; });
  if (idx < 0) return;
  sw.dataset.at = String(idx);
  opts.forEach(function (o, i) { o.setAttribute('aria-pressed', String(i === idx)); });
}

function initSwitch(sw, onChange) {
  const opts = Array.prototype.slice.call(sw.querySelectorAll('.switch-opt'));
  const thumb = sw.querySelector('.switch-thumb');
  const values = opts.map(function (o) { return o.dataset.pick; });
  const count = Math.max(2, values.length);
  const seg = function () { return Math.max(1, (sw.clientWidth - 5) / count); };
  const offsetOf = function (v) {
    const idx = values.indexOf(v);
    return (idx < 0 ? 0 : idx) * seg();
  };
  const current = function () { return values[Number(sw.dataset.at || 0)] || values[0]; };
  let drag = null;

  opts.forEach(function (o) {
    o.addEventListener('click', function () {
      if (sw.dataset.dragged === '1') return;
      onChange(o.dataset.pick);
    });
  });

  sw.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || drag) return;
    drag = { id: e.pointerId, x: e.clientX, from: current(), moved: false };
  });

  sw.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const threshold = e.pointerType === 'touch' ? 8 : 3;
    if (!drag.moved) {
      if (Math.abs(dx) < threshold) return;
      drag.moved = true;
      sw.dataset.dragging = '1';
      try { sw.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    }
    const maxPos = seg() * (count - 1);
    const pos = Math.max(0, Math.min(maxPos, offsetOf(drag.from) + dx));
    thumb.style.transform = 'translate3d(' + pos.toFixed(1) + 'px,0,0) scaleX(1.03)';
  });

  function finish(e, cancelled) {
    if (!drag || (e && typeof e.pointerId === 'number' && e.pointerId !== drag.id)) return;
    const d = drag;
    drag = null;
    if (sw.hasPointerCapture && sw.hasPointerCapture(d.id)) {
      try { sw.releasePointerCapture(d.id); } catch (_) { /* ignore */ }
    }
    if (!d.moved || cancelled) {
      sw.removeAttribute('data-dragging');
      thumb.style.transform = '';
      return;
    }

    const s = seg();
    const maxPos = s * (count - 1);
    const pos = Math.max(0, Math.min(maxPos, offsetOf(d.from) + (e ? e.clientX - d.x : 0)));
    const targetIdx = Math.max(0, Math.min(count - 1, Math.round(pos / s)));
    const target = values[targetIdx];

    sw.dataset.dragged = '1';
    setTimeout(function () { delete sw.dataset.dragged; }, 0);
    onChange(target);
    sw.removeAttribute('data-dragging');
    requestAnimationFrame(function () {
      thumb.style.transform = '';
    });
  }

  sw.addEventListener('pointerup', function (e) { finish(e, false); });
  sw.addEventListener('pointercancel', function (e) { finish(e, true); });
  sw.addEventListener('lostpointercapture', function (e) { finish(e, true); });
  window.addEventListener('pointerup', function (e) { finish(e, false); });
  window.addEventListener('blur', function () { finish(null, true); });
}

function syncTabs() {
  applySwitchPick(viewSwitch, state.mode);
  applySwitchPick(fmtSwitch, state.minify ? 'min' : 'pretty');
  applySwitchPick(indentSwitch, state.indent === 'tab' ? 'tab' : String(state.indent));
  treeTools.style.display = state.mode === 'tree' ? '' : 'none';
}

/* ---------- 事件绑定 ---------- */
initSwitch(fmtSwitch, function (value) {
  const nextMin = value === 'min';
  if (state.minify === nextMin) return;
  state.minify = nextMin;
  if (state.last) {
    state.last.parts.forEach(function (part) { part.text = null; });
    renderOutput();
    if (state.mode === 'tree') {
      toast(nextMin ? '已切换为压缩输出（复制/下载生效）' : '已切换为格式化输出');
    }
  }
  syncTabs();
});

initSwitch(viewSwitch, function (value) {
  if (value === 'tree' && tooBigForTree()) {
    toast('内容较大，已用文本视图展示；可复制或下载后查看');
    return;
  }
  if (state.mode === value) return;
  state.mode = value;
  syncTabs();
  if (state.last) renderOutput(); else renderEmpty();
});

applyBtn.addEventListener('click', applyToLeft);

copyBtn.addEventListener('click', function () {
  if (!state.last) return;
  copyText(partText(activePart()), '已复制结果');
  flashCopyButton();
});

downloadBtn.addEventListener('click', function () {
  if (!state.last) return;
  const d = new Date();
  const pad = function (x) { return String(x).padStart(2, '0'); };
  const suffix = state.last.parts.length > 1 ? '-p' + (state.last.active + 1) : '';
  const name = 'json-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
    '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + suffix + '.json';
  saveBlob(new Blob([partText(activePart())], { type: 'application/json;charset=utf-8' }), name);
  toast('已下载 ' + name);
});


expandBtn.addEventListener('click', function () {
  out.querySelectorAll('.nd.collapsed').forEach(function (nd) {
    nd.classList.remove('collapsed');
    const c = nd.querySelector(':scope > .ln > .caret');
    if (c) c.setAttribute('aria-expanded', 'true');
  });
});

collapseBtn.addEventListener('click', function () {
  out.querySelectorAll('.nd').forEach(function (nd) {
    if (Number(nd.dataset.d) > 0) {
      nd.classList.add('collapsed');
      const c = nd.querySelector(':scope > .ln > .caret');
      if (c) c.setAttribute('aria-expanded', 'false');
    }
  });
});

initSwitch(indentSwitch, function (v) {
  const next = v === 'tab' ? 'tab' : Number(v);
  if (state.indent === next && !state.minify) return;
  state.indent = next;
  storeSet('jsonfix.indent', String(state.indent));
  if (state.last) {
    state.minify = false;
    state.last.parts.forEach(function (part) { part.text = null; });
    renderOutput();
  }
  syncTabs();
});

/* ---------- 输入框转义操作 ---------- */
function selectionOrAll() {
  const s = editor.selectionStart, e = editor.selectionEnd;
  if (typeof s === 'number' && e > s) return { text: editor.value.slice(s, e), s: s, e: e, partial: true };
  return { text: editor.value, s: 0, e: editor.value.length, partial: false };
}
function replaceTarget(t) {
  const r = selectionOrAll();
  if (r.partial) {
    editor.value = editor.value.slice(0, r.s) + t + editor.value.slice(r.e);
    editor.setSelectionRange(r.s, r.s + t.length);
  } else {
    editor.value = t;
  }
  updateGutter();
}
document.getElementById('unescapeBtn').addEventListener('click', function () {
  if (!editor.value) { toast('输入框为空'); return; }
  clearTimeout(autoTimer);
  const sel = selectionOrAll();
  replaceTarget(unescapeString(sel.text));
  run();
  toast('已去转义');
});
document.getElementById('escapeBtn').addEventListener('click', function () {
  if (!editor.value) { toast('输入框为空'); return; }
  clearTimeout(autoTimer);
  const sel = selectionOrAll();
  replaceTarget(escapeString(sel.text));
  toast('已转义为 JSON 字符串');
});

document.getElementById('clearBtn').addEventListener('click', function () {
  clearTimeout(autoTimer);
  editor.value = '';
  state.last = null;
  gutterErrLine = 0;
  updateGutter(true);
  setResultButtonsDisabled(true);
  bannerEl.textContent = '';
  renderEmpty();
  syncTabs();
  editor.focus();
});

/* ---------- 主题与风格（支持 View Transitions 圆形转场波纹） ---------- */
const DEFAULT_STYLE = 'liquid';
const THEME_LIST = [
  { id: 'pixel',     name: '像素街机', en: '8-BIT PIXEL',    sub: '8px 像素方格 · 阶梯硬边与复古卡带按键', swatch: '#c92424' },
  { id: 'cyberpunk', name: '赛博朋克', en: 'CYBERPUNK 2077', sub: '45° 装甲斜切 · 警戒条纹与夜之城霓虹', swatch: '#ff2a85' },
  { id: 'monolith',  name: '黑曜极简', en: 'MONOLITH NOIR',  sub: '极简黑白明度 · 顶光细线镜面画廊', swatch: '#18181b' },
  { id: 'leica',     name: '徕卡德系', en: 'LEICA STUDIO',   sub: '阳极钛铝机身 · 毫米标尺与经典红点', swatch: '#d42020' },
  { id: 'liquid',    name: '液态玻璃', en: 'LIQUID GLASS',   sub: '流动极光折射 · 悬浮胶囊与 36px 晶体毛玻璃', swatch: '#2563eb' },
  { id: 'acid',      name: '电竞酸性', en: 'ESPORTS ACID',   sub: '酸伏特绿撞色 · 微点阵与战术准星', swatch: '#84cc16' }
];
const THEME_MAP = Object.create(null);
THEME_LIST.forEach(function (t) { THEME_MAP[t.id] = t; });
const LEGACY_STYLE_MAP = {
  te: 'leica', swiss: 'monolith', optical: 'liquid',
  atelier: 'liquid', clay: 'liquid', y2k: 'liquid',
  archive: 'pixel', folio: 'pixel', mac: 'pixel', matcha: 'pixel', editorial: 'pixel',
  chrome: 'cyberpunk', amber: 'cyberpunk', cyber: 'acid'
};

function runCircularViewTransition(originPt, duration, doSet) {
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || typeof document.startViewTransition !== 'function') {
    doSet();
    return;
  }
  const cx = originPt ? originPt.x : window.innerWidth / 2;
  const cy = originPt ? originPt.y : window.innerHeight / 2;
  const maxR = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));
  try {
    const vt = document.startViewTransition(doSet);
    vt.ready.then(function () {
      document.documentElement.animate(
        { clipPath: ['circle(0px at ' + cx + 'px ' + cy + 'px)', 'circle(' + maxR.toFixed(1) + 'px at ' + cx + 'px ' + cy + 'px)'] },
        { duration: duration, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(function () {});
  } catch (_) {
    doSet();
  }
}

// 让浏览器 UI 配色（移动端地址栏 / 状态栏）跟随当前主题
function syncThemeColor() {
  const meta = document.getElementById('themeColorMeta');
  if (!meta) return;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (bg) meta.setAttribute('content', bg);
}

function applyTheme(t, instant, fromToggle) {
  const doSet = function () {
    document.documentElement.setAttribute('data-theme', t);
    const btn = document.getElementById('themeBtn');
    if (btn) btn.setAttribute('aria-checked', t !== 'dark' ? 'true' : 'false');
    storeSet('jsonfix.theme', t);
    syncThemeColor();
    onAppThemeChange();
  };
  if (instant) {
    doSet();
  } else {
    const btn = document.getElementById('themeBtn');
    const rect = btn ? btn.getBoundingClientRect() : null;
    const pt = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: window.innerWidth - 40, y: 28 };
    runCircularViewTransition(pt, 480, doSet);
  }
  if (pixelToggleCtrl && !fromToggle) pixelToggleCtrl.setTheme(t, !!instant);
}

function normalizeStyle(st) {
  if (THEME_MAP[st]) return st;
  if (LEGACY_STYLE_MAP[st]) return LEGACY_STYLE_MAP[st];
  return DEFAULT_STYLE;
}

function syncWheelSelection(valid) {
  const meta = THEME_MAP[valid];
  if (themeBall && meta) {
    themeBall.setAttribute('aria-label', '切换界面主题，当前：' + meta.name);
    themeBall.setAttribute('data-tip', '切换界面主题 · 当前 ' + meta.name);
  }
  if (!themeWheelOverlay) return;
  themeWheelOverlay.querySelectorAll('.rm-action').forEach(function (btn) {
    const active = btn.getAttribute('data-style-pick') === valid;
    btn.setAttribute('data-selected', active ? 'true' : 'false');
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

function applyStyle(st, instant, originPt) {
  const valid = normalizeStyle(st);
  const meta = THEME_MAP[valid];
  const doSet = function () {
    document.documentElement.setAttribute('data-style', valid);
    syncWheelSelection(valid);
    storeSet('jsonfix.style', valid);
    syncThemeColor();
    window.dispatchEvent(new Event('resize'));
    onAppThemeChange();
  };
  if (instant) doSet();
  else runCircularViewTransition(originPt, 500, doSet);
  if (!instant && meta) toast('已切换主题：' + meta.name);
}

/* ---------- LeiBox soft-action-wheel: 柔光环形主题轮盘物理引擎 ----------
   完整移植自 LeiBox SoftActionWheelEngine.js（3 子步弹簧求解器、顺时针错峰向心收拢、
   关闭时六项同步向外散开并高斯模糊至 24px、+ → × 45° 弹簧旋转与完整键盘无障碍） */
function initThemeWheel() {
  const overlay = themeWheelOverlay;
  const shell = document.getElementById('themeWheelShell');
  const stage = document.getElementById('themeWheelStage');
  const menu = document.getElementById('themeWheelMenu');
  const toggle = document.getElementById('themeWheelToggle');
  const plus = document.getElementById('themeWheelPlus');
  const statusEl = document.getElementById('themeWheelStatus');
  const wcSwatch = document.getElementById('wcSwatch');
  const wcTitle = document.getElementById('wcTitle');
  const wcSub = document.getElementById('wcSub');
  if (!overlay || !shell || !stage || !menu || !toggle || !plus) return null;

  const buttons = Array.prototype.slice.call(menu.querySelectorAll('.rm-action'));
  const media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const motion = { from: 450, openStiffness: 204.0625, openDamping: 15.5, closeStiffness: 820, closeDamping: 57, openGap: 0.015, closeGap: 0, fadeOut: 0.15 };
  const states = buttons.map(function () {
    return { position: 0, velocity: 0, opacity: 0, blur: 24, fromOpacity: 0, fromBlur: 24, elapsed: 0, delay: 0 };
  });
  const rotation = { position: 0, velocity: 0 };
  let opened = false, frame = 0, last = 0, focusIndex = -1;

  const clamp = function (n) { return Math.min(1, Math.max(0, n)); };
  const smooth = function (n) { const t = clamp(n); return t * t * (3 - 2 * t); };

  function setCaption(id) {
    const m = THEME_MAP[id] || THEME_MAP[normalizeStyle(document.documentElement.getAttribute('data-style'))];
    if (!m) return;
    if (wcSwatch) wcSwatch.style.background = m.swatch;
    if (wcTitle) wcTitle.textContent = m.name + ' · ' + m.en;
    if (wcSub) wcSub.textContent = m.sub;
  }

  function resize() {
    const rect = shell.getBoundingClientRect();
    const s = Math.max(0.24, Math.min(rect.width / 960, rect.height / 960));
    stage.style.setProperty('--rm-scale', s.toFixed(4));
  }

  function focusAction(index) {
    buttons.forEach(function (b, idx) { b.tabIndex = idx === index ? 0 : -1; });
    buttons[index].focus();
    setCaption(buttons[index].getAttribute('data-style-pick'));
  }

  function draw() {
    states.forEach(function (st, i) {
      const angle = (-90 + i * 60) * Math.PI / 180;
      const radius = motion.from - (motion.from - 224) * st.position;
      const button = buttons[i];
      button.style.transform = 'translate(' + (Math.cos(angle) * radius).toFixed(2) + 'px,' + (Math.sin(angle) * radius).toFixed(2) + 'px)';
      button.style.opacity = st.opacity.toFixed(4);
      button.style.filter = st.blur > 0.05 ? 'blur(' + st.blur.toFixed(2) + 'px)' : 'none';
      button.style.visibility = st.opacity > 0.001 ? 'visible' : 'hidden';
      const locked = !opened || st.opacity < 0.92;
      button.inert = locked;
      button.style.pointerEvents = locked ? 'none' : 'auto';
      button.dataset.radius = radius.toFixed(2);
      button.dataset.reveal = st.opacity.toFixed(3);
    });
    plus.style.transform = 'rotate(' + (rotation.position * 45).toFixed(2) + 'deg)';
    plus.style.opacity = (1 - 0.4 * clamp(rotation.position)).toFixed(4);
    overlay.dataset.open = String(opened);
    if (focusIndex >= 0 && !buttons[focusIndex].inert) {
      const idx = focusIndex;
      focusIndex = -1;
      focusAction(idx);
    }
  }

  function spring(st, target, dt, stiffness, damping) {
    st.velocity += ((target - st.position) * stiffness - st.velocity * damping) * dt;
    st.position += st.velocity * dt;
    if (Math.abs(st.position - target) < 0.0001 && Math.abs(st.velocity) < 0.002) {
      st.position = target;
      st.velocity = 0;
    }
    return st.position !== target || st.velocity !== 0;
  }

  function finishCloseIfSettled() {
    if (!opened && overlay.dataset.moving === 'false') {
      overlay.dataset.active = 'false';
      overlay.setAttribute('aria-hidden', 'true');
    }
  }

  function settle() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    states.forEach(function (st) {
      st.position = Number(opened);
      st.velocity = 0;
      st.opacity = Number(opened);
      st.blur = opened ? 0 : 24;
      st.delay = 0;
      st.elapsed = 1;
    });
    rotation.position = Number(opened);
    rotation.velocity = 0;
    draw();
    overlay.dataset.moving = 'false';
    finishCloseIfSettled();
  }

  function tick(time) {
    frame = 0;
    if (media.matches) { settle(); return; }
    const dt = Math.min(0.032, (time - (last || time - 16)) / 1000);
    last = time;
    let moving = false;
    states.forEach(function (st) {
      st.elapsed += dt;
      const elapsed = st.elapsed - st.delay;
      if (elapsed < 0) { moving = true; return; }
      const activeDt = Math.min(dt, elapsed);
      for (let k = 0; k < 3; k++) {
        moving = spring(st, Number(opened), activeDt / 3,
          opened ? motion.openStiffness : motion.closeStiffness,
          opened ? motion.openDamping : motion.closeDamping) || moving;
      }
      st.opacity = st.fromOpacity + (Number(opened) - st.fromOpacity) * smooth(elapsed / (opened ? 0.1 : motion.fadeOut));
      st.blur = st.fromBlur + ((opened ? 0 : 24) - st.fromBlur) * smooth(elapsed / (opened ? 0.15 : 0.13));
      if (elapsed < Math.max(opened ? 0.1 : motion.fadeOut, opened ? 0.15 : 0.13)) moving = true;
    });
    for (let k = 0; k < 3; k++) {
      moving = spring(rotation, Number(opened), dt / 3,
        opened ? motion.openStiffness : motion.closeStiffness,
        opened ? motion.openDamping : motion.closeDamping) || moving;
    }
    draw();
    overlay.dataset.moving = String(moving);
    if (moving) frame = requestAnimationFrame(tick);
    else { last = 0; finishCloseIfSettled(); }
  }

  function wake() {
    if (media.matches) { settle(); return; }
    overlay.dataset.moving = 'true';
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function setOpen(value, focusIdx) {
    const fIdx = focusIdx === undefined ? -1 : focusIdx;
    const restoreBall = !value && themeBall && overlay.contains(document.activeElement);
    if (value) {
      overlay.dataset.active = 'true';
      overlay.setAttribute('aria-hidden', 'false');
      resize();
      setCaption(normalizeStyle(document.documentElement.getAttribute('data-style')));
    }
    if (value !== opened) {
      const interrupted = overlay.dataset.moving === 'true';
      opened = value;
      states.forEach(function (st, i) {
        st.delay = interrupted ? 0 : (opened ? i * motion.openGap : (5 - i) * motion.closeGap);
        st.elapsed = 0;
        st.fromOpacity = st.opacity;
        st.fromBlur = st.blur;
      });
    }
    focusIndex = value ? fIdx : -1;
    if (themeBall) themeBall.setAttribute('aria-expanded', String(value));
    toggle.setAttribute('aria-expanded', String(value));
    toggle.setAttribute('aria-label', value ? '关闭主题轮盘' : '展开主题轮盘');
    menu.inert = !value;
    buttons.forEach(function (b, i) { b.tabIndex = value && i === 0 ? 0 : -1; });
    draw();
    wake();
    if (restoreBall) themeBall.focus();
  }

  if (themeBall) {
    themeBall.addEventListener('click', function () {
      if (opened) { setOpen(false); return; }
      const current = normalizeStyle(document.documentElement.getAttribute('data-style'));
      let idx = -1;
      for (let i = 0; i < buttons.length; i++) {
        if (buttons[i].getAttribute('data-style-pick') === current) { idx = i; break; }
      }
      setOpen(true, idx >= 0 ? idx : 0);
    });
  }
  toggle.addEventListener('click', function () { setOpen(false); });
  toggle.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && opened) { e.preventDefault(); setOpen(false); }
  });

  buttons.forEach(function (button, i) {
    const id = button.getAttribute('data-style-pick');
    button.addEventListener('pointerenter', function () { setCaption(id); });
    button.addEventListener('focus', function () { setCaption(id); });
    button.addEventListener('click', function () {
      const rect = button.getBoundingClientRect();
      const pt = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      applyStyle(id, false, pt);
      if (statusEl) statusEl.textContent = '已选择主题：' + (THEME_MAP[id] ? THEME_MAP[id].name : id);
      setOpen(false);
    });
    button.addEventListener('keydown', function (e) {
      let next = i;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % 6;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i + 5) % 6;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = 5;
      else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); return; }
      else return;
      e.preventDefault();
      focusIndex = next;
      draw();
    });
  });

  overlay.addEventListener('pointerdown', function (e) {
    if (!opened) return;
    if (!toggle.contains(e.target) && !buttons.some(function (b) { return b.contains(e.target); })) {
      setOpen(false);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (opened && e.key === 'Escape') { e.preventDefault(); setOpen(false); }
  });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(shell);
  }
  window.addEventListener('resize', resize);
  resize();
  draw();
  return { setOpen: setOpen };
}

/* 液态玻璃模式：鼠标追踪晶体焦散边缘高光 (Spotlight Rim) */
(function initSpotlightRim() {
  const panes = Array.prototype.slice.call(document.querySelectorAll('.pane'));
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    const st = document.documentElement.getAttribute('data-style');
    if (st !== 'liquid') return;
    for (let i = 0; i < panes.length; i++) {
      const r = panes[i].getBoundingClientRect();
      panes[i].style.setProperty('--mx', (e.clientX - r.left).toFixed(1) + 'px');
      panes[i].style.setProperty('--my', (e.clientY - r.top).toFixed(1) + 'px');
    }
  }, { passive: true });
})();

/* ---------- 双向弹性分栏（LeiBox elastic-panel-resize，桌面左右 / 手机上下） ---------- */
function initSplitter() {
  const ink = splitter.querySelector('.sp-ink');
  const outline = splitter.querySelector('.sp-outline');
  const CFG = {
    h: { min: 22, max: 78, initial: 42, key: 'jsonfix.left', cssVar: '--left' },
    v: { min: 20, max: 76, initial: 38, key: 'jsonfix.top',  cssVar: '--top' }
  };
  const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  const pctMap = { h: CFG.h.initial, v: CFG.v.initial };
  const savedH = Number(storeGet(CFG.h.key));
  if (isFinite(savedH) && savedH >= CFG.h.min && savedH <= CFG.h.max) pctMap.h = savedH;
  const savedV = Number(storeGet(CFG.v.key));
  if (isFinite(savedV) && savedV >= CFG.v.min && savedV <= CFG.v.max) pctMap.v = savedV;

  let vertical = false;
  let axisSize = 1;
  let padStart = 16;
  let pos = 0;
  let bend = 0, bendT = 0;
  let shift = 0, shiftT = 0;
  let reveal = 0, stroke = 0, len = 68;
  let drag = null, raf = 0, last = 0, hideTimer = 0;
  let hovered = false, focused = false, visible = false;

  const mode = function () { return vertical ? 'v' : 'h'; };
  const cfg = function () { return CFG[mode()]; };
  const getPct = function () { return pctMap[mode()]; };
  const setPct = function (v) { pctMap[mode()] = v; };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const legal = function (px) {
    const c = cfg();
    return clamp(px, axisSize * c.min / 100, axisSize * c.max / 100);
  };
  const rubber = function (px) {
    const b = legal(px);
    const excess = px - b;
    return b + Math.sign(excess) * 16 * (1 - Math.exp(-Math.abs(excess) / 36));
  };

  function measure() {
    const cs = getComputedStyle(splitEl);
    vertical = cs.flexDirection === 'column';
    const rect = splitEl.getBoundingClientRect();
    if (vertical) {
      padStart = parseFloat(cs.paddingTop) || 8;
      const padEnd = parseFloat(cs.paddingBottom) || 8;
      axisSize = Math.max(1, rect.height - padStart - padEnd);
    } else {
      padStart = parseFloat(cs.paddingLeft) || 16;
      const padEnd = parseFloat(cs.paddingRight) || 16;
      axisSize = Math.max(1, rect.width - padStart - padEnd);
    }
    const c = cfg();
    pos = axisSize * getPct() / 100;
    splitter.setAttribute('aria-orientation', vertical ? 'horizontal' : 'vertical');
    splitter.setAttribute('aria-label', vertical ? '调整上下输入与输出区域高度' : '调整左右面板宽度');
    splitter.setAttribute('data-tip', vertical ? '拖动调整上下高度 · 双击复位' : '拖动调整左右宽度 · 双击复位');
    splitter.setAttribute('aria-valuemin', String(c.min));
    splitter.setAttribute('aria-valuemax', String(c.max));
  }

  function paint() {
    const c = cfg();
    const displayPct = clamp(pos / axisSize * 100, c.min - 6, c.max + 6);
    splitEl.style.setProperty(c.cssVar, displayPct.toFixed(2) + '%');
    const x = 40 + shift;
    const half = len / 2;
    const d = 'M' + x.toFixed(2) + ' ' + (80 - half).toFixed(2) +
      ' Q' + (x + bend * 2).toFixed(2) + ' 80 ' +
      x.toFixed(2) + ' ' + (80 + half).toFixed(2);
    ink.setAttribute('d', d);
    outline.setAttribute('d', d);
    ink.style.strokeWidth = stroke.toFixed(2);
    outline.style.strokeWidth = Math.max(0, stroke + 3.5 * reveal).toFixed(2);
    splitter.style.setProperty('--sp-reveal', reveal.toFixed(3));
    const rounded = Math.round(getPct());
    splitter.setAttribute('aria-valuenow', String(rounded));
    if (spHud) spHud.textContent = rounded + ' : ' + (100 - rounded);
  }

  function settle() {
    const revealT = (visible || !!drag) ? 1 : 0;
    const strokeT = revealT ? (drag ? 3.2 : 3.8) : 0;
    const lenT = 68 + (drag ? 24 : 0);
    reveal = revealT;
    stroke = strokeT;
    len = lenT;
    bend = bendT = 0;
    shift = shiftT = 0;
    if (!drag) pos = axisSize * getPct() / 100;
    paint();
  }

  function tick(now) {
    raf = 0;
    const dt = Math.min((now - last) / 1000 || 1 / 60, 1 / 30);
    last = now;
    const k = 1 - Math.exp(-16 * dt);
    const revealT = (visible || !!drag) ? 1 : 0;
    const strokeT = revealT ? (drag ? 3.2 : 3.8) : 0;
    const lenT = 68 + (drag ? 24 : 0);

    if (!drag) {
      const target = axisSize * getPct() / 100;
      pos += (target - pos) * k;
      if (Math.abs(target - pos) < 0.15) pos = target;
    }
    bend += (bendT - bend) * k;
    shift += (shiftT - shift) * k;
    reveal += (revealT - reveal) * k;
    stroke += (strokeT - stroke) * k;
    len += (lenT - len) * k;
    paint();

    const moving = Math.abs(axisSize * getPct() / 100 - pos) > 0.15 ||
      Math.abs(bendT - bend) > 0.01 || Math.abs(shiftT - shift) > 0.01 ||
      Math.abs(revealT - reveal) > 0.004 || Math.abs(strokeT - stroke) > 0.01 ||
      Math.abs(lenT - len) > 0.05;
    if (moving || drag) raf = requestAnimationFrame(tick);
  }

  function wake() {
    if (reduceMotion && reduceMotion.matches) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      settle();
      return;
    }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  function showHandle() {
    clearTimeout(hideTimer);
    visible = true;
    wake();
  }
  function hideLater() {
    clearTimeout(hideTimer);
    if (hovered || focused || drag) return;
    hideTimer = setTimeout(function () { visible = false; wake(); }, 320);
  }

  splitter.addEventListener('pointerenter', function (e) {
    if (e.pointerType === 'touch') return;
    hovered = true; showHandle();
  });
  splitter.addEventListener('pointerleave', function () { hovered = false; hideLater(); });
  splitter.addEventListener('focus', function () { focused = true; showHandle(); });
  splitter.addEventListener('blur', function () { focused = false; hideLater(); });

  function pointerCoord(e) {
    const rect = splitEl.getBoundingClientRect();
    return vertical ? (e.clientY - rect.top - padStart) : (e.clientX - rect.left - padStart);
  }

  splitter.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || drag) return;
    e.preventDefault();
    measure();
    const coord = pointerCoord(e);
    drag = {
      id: e.pointerId,
      offset: coord - pos,
      raw: pos,
      coord: coord,
      t: performance.now(),
      startPct: getPct()
    };
    try { splitter.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    document.body.classList.add(vertical ? 'resizing-v' : 'resizing');
    showHandle();
  });

  window.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    const coord = pointerCoord(e);
    const raw = coord - drag.offset;
    const now = performance.now();
    const speed = clamp((coord - drag.coord) / Math.max((now - drag.t) / 1000, 0.008), -2200, 2200);
    const dir = clamp(speed / 60, -1, 1);
    const bounded = legal(raw);
    const excess = raw - bounded;
    const pull = clamp(Math.abs(excess) / 80, 0, 1);
    const c = cfg();

    drag.coord = coord; drag.t = now; drag.raw = raw;
    bendT = dir * 4.5 * (1 - pull);
    shiftT = dir * 9 * (1 - pull) + Math.sign(excess) * 6 * pull;

    pos = rubber(raw);
    setPct(clamp(bounded / axisSize * 100, c.min, c.max));
    paint();
    wake();
  });

  function release(cancel) {
    if (!drag) return;
    const d = drag;
    const c = cfg();
    drag = null;
    bendT = 0;
    shiftT = 0;
    setPct(cancel ? clamp(d.startPct, c.min, c.max) : clamp(legal(d.raw) / axisSize * 100, c.min, c.max));
    if (splitter.hasPointerCapture && splitter.hasPointerCapture(d.id)) {
      try { splitter.releasePointerCapture(d.id); } catch (_) { /* ignore */ }
    }
    document.body.classList.remove('resizing', 'resizing-v');
    storeSet(c.key, getPct().toFixed(2));
    wake();
    hideLater();
  }

  window.addEventListener('pointerup', function (e) { if (drag && e.pointerId === drag.id) release(false); });
  window.addEventListener('pointercancel', function (e) { if (drag && e.pointerId === drag.id) release(true); });
  splitter.addEventListener('lostpointercapture', function (e) { if (drag && e.pointerId === drag.id) release(false); });
  window.addEventListener('blur', function () { if (drag) release(true); });

  splitter.addEventListener('dblclick', function () {
    const c = cfg();
    setPct(c.initial);
    storeSet(c.key, c.initial.toFixed(2));
    showHandle();
    hideLater();
  });

  splitter.addEventListener('keydown', function (e) {
    const c = cfg();
    const step = e.shiftKey ? 6 : 2;
    let next = null;
    if ((!vertical && e.key === 'ArrowLeft') || (vertical && e.key === 'ArrowUp')) next = getPct() - step;
    else if ((!vertical && e.key === 'ArrowRight') || (vertical && e.key === 'ArrowDown')) next = getPct() + step;
    else if (e.key === 'Home') next = c.min;
    else if (e.key === 'End') next = c.max;
    else if (e.key === 'Escape') {
      if (drag) { e.preventDefault(); release(true); }
      return;
    } else return;
    e.preventDefault();
    setPct(clamp(next, c.min, c.max));
    storeSet(c.key, getPct().toFixed(2));
    showHandle();
  });

  window.addEventListener('resize', function () {
    measure();
    paint();
  });

  measure();
  paint();
}
