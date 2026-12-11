/* ---------- QR engine: encoder + decoder (zero dependency) ---------- */
var QRE = (function () {
  'use strict';

  var ECC_INDEX = { L: 0, M: 1, Q: 2, H: 3 };
  var ECC_BITS = [1, 0, 3, 2];
  var ECC_CODEWORDS_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
  ];
  var NUM_ERROR_CORRECTION_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
  ];

  /* ---------- GF(256) ---------- */
  var GF_EXP = new Uint8Array(512);
  var GF_LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) GF_EXP[j] = GF_EXP[j - 255];
  })();
  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }
  function gfInv(a) {
    return GF_EXP[255 - GF_LOG[a]];
  }

  function getBit(x, i) { return ((x >>> i) & 1) !== 0; }

  function rawDataModules(ver) {
    var result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }
  function numDataCodewords(ver, ecl) {
    return Math.floor(rawDataModules(ver) / 8) -
      ECC_CODEWORDS_PER_BLOCK[ecl][ver] * NUM_ERROR_CORRECTION_BLOCKS[ecl][ver];
  }
  function alignmentPositions(ver) {
    if (ver === 1) return [];
    var numAlign = Math.floor(ver / 7) + 2;
    var step = Math.floor((ver * 8 + numAlign * 3 + 5) / (numAlign * 4 - 4)) * 2;
    var size = ver * 4 + 17;
    var result = [6];
    for (var pos = size - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
    return result;
  }

  /* ---------- QR matrix ---------- */
  function maskHit(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
  }

  function formatBitsValue(ecl, mask) {
    var data = (ECC_BITS[ecl] << 3) | mask;
    var rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }
  function versionBitsValue(ver) {
    var rem = ver;
    for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    return (ver << 12) | rem;
  }

  function buildFunctionPatterns(version) {
    var size = version * 4 + 17;
    var mod = new Uint8Array(size * size);
    var fn = new Uint8Array(size * size);

    function setFn(x, y, dark) {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      mod[y * size + x] = dark ? 1 : 0;
      fn[y * size + x] = 1;
    }

    var i;
    for (i = 0; i < size; i++) {
      setFn(6, i, i % 2 === 0);
      setFn(i, 6, i % 2 === 0);
    }
    function drawFinder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var d = Math.max(Math.abs(dx), Math.abs(dy));
          setFn(cx + dx, cy + dy, d !== 2 && d !== 4);
        }
      }
    }
    drawFinder(3, 3);
    drawFinder(size - 4, 3);
    drawFinder(3, size - 4);

    var pos = alignmentPositions(version);
    for (var a = 0; a < pos.length; a++) {
      for (var b = 0; b < pos.length; b++) {
        if ((a === 0 && b === 0) || (a === 0 && b === pos.length - 1) || (a === pos.length - 1 && b === 0)) continue;
        for (var dy2 = -2; dy2 <= 2; dy2++) {
          for (var dx2 = -2; dx2 <= 2; dx2++) {
            setFn(pos[a] + dx2, pos[b] + dy2, Math.max(Math.abs(dx2), Math.abs(dy2)) !== 1);
          }
        }
      }
    }

    // Reserve format information area (dummy mask 0, values written later).
    var bits0 = formatBitsValue(0, 0);
    for (i = 0; i <= 5; i++) setFn(8, i, getBit(bits0, i));
    setFn(8, 7, getBit(bits0, 6));
    setFn(8, 8, getBit(bits0, 7));
    setFn(7, 8, getBit(bits0, 8));
    for (i = 9; i < 15; i++) setFn(14 - i, 8, getBit(bits0, i));
    for (i = 0; i < 8; i++) setFn(size - 1 - i, 8, getBit(bits0, i));
    for (i = 8; i < 15; i++) setFn(8, size - 15 + i, getBit(bits0, i));
    setFn(8, size - 8, true);

    if (version >= 7) {
      var vbits = versionBitsValue(version);
      for (i = 0; i < 18; i++) {
        var bit = getBit(vbits, i);
        var p = size - 11 + (i % 3);
        var q = Math.floor(i / 3);
        setFn(p, q, bit);
        setFn(q, p, bit);
      }
    }
    return { size: size, mod: mod, fn: fn };
  }

  function drawFormatBits(mod, size, ecl, mask) {
    var bits = formatBitsValue(ecl, mask);
    var i;
    function set(x, y, bit) { mod[y * size + x] = bit ? 1 : 0; }
    for (i = 0; i <= 5; i++) set(8, i, getBit(bits, i));
    set(8, 7, getBit(bits, 6));
    set(8, 8, getBit(bits, 7));
    set(7, 8, getBit(bits, 8));
    for (i = 9; i < 15; i++) set(14 - i, 8, getBit(bits, i));
    for (i = 0; i < 8; i++) set(size - 1 - i, 8, getBit(bits, i));
    for (i = 8; i < 15; i++) set(8, size - 15 + i, getBit(bits, i));
    set(8, size - 8, 1);
  }

  function penaltyScore(mod, size) {
    var score = 0;
    var p1 = '10111010000', p2 = '00001011101';
    function lineHas(line) {
      for (var i = 0; i + 10 < size; i++) {
        var m1 = true, m2 = true;
        for (var k = 0; k < 11; k++) {
          var v = line[i + k];
          if (String.fromCharCode(48 + v) !== p1.charAt(k)) m1 = false;
          if (String.fromCharCode(48 + v) !== p2.charAt(k)) m2 = false;
          if (!m1 && !m2) break;
        }
        if (m1) score += 40;
        if (m2) score += 40;
      }
    }
    for (var y = 0; y < size; y++) {
      var line = new Uint8Array(size);
      var runColor = -1, runLen = 0;
      for (var x = 0; x < size; x++) {
        var c = mod[y * size + x];
        line[x] = c;
        if (c === runColor) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score++;
        } else {
          runColor = c; runLen = 1;
        }
      }
      lineHas(line);
    }
    for (var x2 = 0; x2 < size; x2++) {
      var col = new Uint8Array(size);
      var rc = -1, rl = 0;
      for (var y2 = 0; y2 < size; y2++) {
        var c2 = mod[y2 * size + x2];
        col[y2] = c2;
        if (c2 === rc) {
          rl++;
          if (rl === 5) score += 3;
          else if (rl > 5) score++;
        } else {
          rc = c2; rl = 1;
        }
      }
      lineHas(col);
    }
    for (var yy = 0; yy < size - 1; yy++) {
      for (var xx = 0; xx < size - 1; xx++) {
        var d = mod[yy * size + xx];
        if (d === mod[yy * size + xx + 1] && d === mod[(yy + 1) * size + xx] && d === mod[(yy + 1) * size + xx + 1]) {
          score += 3;
        }
      }
    }
    var dark = 0;
    for (var i2 = 0; i2 < mod.length; i2++) dark += mod[i2];
    var total = size * size;
    score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
    return score;
  }

  function rsDivisor(degree) {
    var result = new Uint8Array(degree);
    result[degree - 1] = 1;
    var root = 1;
    for (var i = 0; i < degree; i++) {
      for (var j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 2);
    }
    return result;
  }
  function rsRemainder(data, divisor) {
    var result = new Uint8Array(divisor.length);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ result[0];
      result.copyWithin(0, 1);
      result[result.length - 1] = 0;
      for (var j = 0; j < result.length; j++) result[j] ^= gfMul(divisor[j], factor);
    }
    return result;
  }
  function addEccAndInterleave(data, version, ecl) {
    var numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecl][version];
    var blockEccLen = ECC_CODEWORDS_PER_BLOCK[ecl][version];
    var rawCodewords = Math.floor(rawDataModules(version) / 8);
    var numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    var shortBlockLen = Math.floor(rawCodewords / numBlocks);
    var blocks = [];
    var divisor = rsDivisor(blockEccLen);
    for (var i = 0, k = 0; i < numBlocks; i++) {
      var datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
      var dat = Array.prototype.slice.call(data, k, k + datLen);
      k += datLen;
      var ecc = Array.prototype.slice.call(rsRemainder(dat, divisor));
      if (i < numShortBlocks) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var result = [];
    for (var i2 = 0; i2 < blocks[0].length; i2++) {
      for (var j2 = 0; j2 < blocks.length; j2++) {
        if (i2 !== shortBlockLen - blockEccLen || j2 >= numShortBlocks) {
          result.push(blocks[j2][i2]);
        }
      }
    }
    return result;
  }

  function utf8Bytes(str) {
    return Array.prototype.slice.call(new TextEncoder().encode(str));
  }

  function encode(text, eccName, opts) {
    var ecl = ECC_INDEX[eccName] || 0;
    if (ECC_INDEX[eccName] === undefined) ecl = 1;
    var bytes = utf8Bytes(text);
    var version = 0, capBits = 0;
    var forcedVersion = opts && opts.version ? Math.max(1, Math.min(40, opts.version)) : 0;
    for (var v = forcedVersion || 1; v <= 40; v++) {
      var ccBits = v <= 9 ? 8 : 16;
      var cap = numDataCodewords(v, ecl) * 8;
      if (4 + ccBits + bytes.length * 8 <= cap) {
        version = v; capBits = cap; break;
      }
      if (forcedVersion) break;
    }
    if (!version) throw new Error('内容过长，超出二维码容量');

    var bits = [];
    function append(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    }
    append(4, 4);
    append(bytes.length, version <= 9 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) append(bytes[i], 8);
    append(0, Math.min(4, capBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    var data = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byte = 0;
      for (var j = 0; j < 8; j++) byte = (byte << 1) | bits[b + j];
      data.push(byte);
    }
    for (var pad = 0xec; data.length < capBits / 8; pad ^= 0xec ^ 0x11) data.push(pad);

    var all = addEccAndInterleave(data, version, ecl);
    var fp = buildFunctionPatterns(version);
    var size = fp.size, mod = fp.mod, fn = fp.fn;

    var idx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var jj = 0; jj < 2; jj++) {
          var x = right - jj;
          var upward = ((right + 1) & 2) === 0;
          var y = upward ? size - 1 - vert : vert;
          if (!fn[y * size + x] && idx < all.length * 8) {
            mod[y * size + x] = (all[idx >>> 3] >>> (7 - (idx & 7))) & 1;
            idx++;
          }
        }
      }
    }

    var bestMask = 0, bestScore = Infinity, bestMod = null;
    var forcedMask = opts && opts.mask !== undefined && opts.mask !== null ? opts.mask : -1;
    for (var mask = 0; mask < 8; mask++) {
      var test = new Uint8Array(mod);
      for (var y2 = 0; y2 < size; y2++) {
        for (var x2 = 0; x2 < size; x2++) {
          if (!fn[y2 * size + x2] && maskHit(mask, x2, y2)) test[y2 * size + x2] ^= 1;
        }
      }
      drawFormatBits(test, size, ecl, mask);
      if (forcedMask >= 0) {
        if (mask === forcedMask) { bestMask = mask; bestMod = test; break; }
        continue;
      }
      var score = penaltyScore(test, size);
      if (score < bestScore) { bestScore = score; bestMask = mask; bestMod = test; }
    }

    return {
      version: version,
      size: size,
      modules: bestMod,
      mask: bestMask,
      ecc: eccName,
      bytes: bytes.length
    };
  }

  /* ---------- image helpers ---------- */
  function otsu(gray) {
    var hist = new Uint32Array(256);
    var i;
    for (i = 0; i < gray.length; i++) hist[gray[i]]++;
    var total = gray.length, sum = 0;
    for (i = 0; i < 256; i++) sum += i * hist[i];
    var sumB = 0, wB = 0, best = -1, threshold = 128;
    for (i = 0; i < 256; i++) {
      wB += hist[i];
      if (!wB) continue;
      var wF = total - wB;
      if (!wF) break;
      sumB += i * hist[i];
      var mB = sumB / wB, mF = (sum - sumB) / wF;
      var between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; threshold = i; }
    }
    var out = new Uint8Array(gray.length);
    for (i = 0; i < gray.length; i++) out[i] = gray[i] <= threshold ? 1 : 0;
    return out;
  }

  function adaptive(gray, w, h) {
    var integral = new Float64Array((w + 1) * (h + 1));
    var x, y;
    for (y = 0; y < h; y++) {
      var rowSum = 0;
      for (x = 0; x < w; x++) {
        rowSum += gray[y * w + x];
        integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + rowSum;
      }
    }
    var radius = Math.max(6, Math.min(24, Math.round(Math.min(w, h) / 32)));
    var out = new Uint8Array(w * h);
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - radius), y1 = Math.min(h - 1, y + radius);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - radius), x1 = Math.min(w - 1, x + radius);
        var area = (x1 - x0 + 1) * (y1 - y0 + 1);
        var sum = integral[(y1 + 1) * (w + 1) + x1 + 1] - integral[y0 * (w + 1) + x1 + 1]
          - integral[(y1 + 1) * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
        out[y * w + x] = gray[y * w + x] * area < sum - area * 6 ? 1 : 0;
      }
    }
    return out;
  }

  function findFinders(bin, w, h) {
    var clusters = [];
    function dark(x, y) { return bin[y * w + x] === 1; }

    function runLengthsAt(x, y, vertical) {
      var max = vertical ? h : w;
      var center = vertical ? y : x;
      var lo = center, hi = center;
      var at = function (i) { return vertical ? dark(x, i) : dark(i, y); };
      if (!at(center)) return null;
      while (lo > 0 && at(lo - 1)) lo--;
      while (hi < max - 1 && at(hi + 1)) hi++;
      var cLen = hi - lo + 1;
      var j = lo - 1, l1 = 0, d2 = 0;
      while (j >= 0 && !at(j)) { l1++; j--; }
      while (j >= 0 && at(j)) { d2++; j--; }
      j = hi + 1;
      var l2 = 0, d3 = 0;
      while (j < max && !at(j)) { l2++; j++; }
      while (j < max && at(j)) { d3++; j++; }
      return { c: cLen, l1: l1, d2: d2, l2: l2, d3: d3, lo: lo, hi: hi };
    }

    function matches(r, unit) {
      if (!r) return false;
      var tol = unit * 0.72;
      return Math.abs(r.c - unit * 3) <= tol * 1.6 &&
        Math.abs(r.d2 - unit) <= tol && Math.abs(r.d3 - unit) <= tol &&
        Math.abs(r.l1 - unit) <= tol && Math.abs(r.l2 - unit) <= tol;
    }

    for (var y = 0; y < h; y++) {
      var x = 0;
      while (x < w) {
        while (x < w && !dark(x, y)) x++;
        if (x >= w) break;
        var start = x;
        while (x < w && dark(x, y)) x++;
        var r1 = x - start;
        var firstLight = x;
        while (x < w && !dark(x, y)) x++;
        var l1 = x - firstLight;
        if (l1 === 0 || l1 > r1 * 5) continue;
        var d2s = x;
        while (x < w && dark(x, y)) x++;
        var r2 = x - d2s;
        if (r2 === 0) { x = firstLight; continue; }
        var l2s = x;
        while (x < w && !dark(x, y)) x++;
        var l2 = x - l2s;
        if (l2 === 0 || l2 > r2 * 3) { x = firstLight; continue; }
        var d3s = x;
        while (x < w && dark(x, y)) x++;
        var r3 = x - d3s;
        if (r3 === 0) { x = firstLight; continue; }
        var unit = (r1 + l1 + r2 + l2 + r3) / 7;
        var ok = Math.abs(r1 - unit) <= unit * 0.7 && Math.abs(l1 - unit) <= unit * 0.7 &&
          Math.abs(r2 - unit * 3) <= unit * 1.5 && Math.abs(l2 - unit) <= unit * 0.7 &&
          Math.abs(r3 - unit) <= unit * 0.7;
        if (!ok) { x = firstLight; continue; }
        var cx = d2s + r2 / 2;
        var vr = runLengthsAt(Math.round(cx), y, true);
        if (!matches(vr, unit)) { x = firstLight; continue; }
        var cy = (vr.lo + vr.hi) / 2;
        var hr = runLengthsAt(Math.round(cx), Math.round(cy), false);
        if (!matches(hr, unit)) { x = firstLight; continue; }
        var fx = (hr.lo + hr.hi) / 2;
        var msize = (hr.c / 3 + vr.c / 3) / 2;
        var merged = null;
        for (var k = 0; k < clusters.length; k++) {
          var cl = clusters[k];
          if (Math.abs(cl.x - fx) <= Math.max(3, cl.size * 2) && Math.abs(cl.y - cy) <= Math.max(3, cl.size * 2)) {
            merged = cl; break;
          }
        }
        if (merged) {
          merged.x = (merged.x * merged.n + fx) / (merged.n + 1);
          merged.y = (merged.y * merged.n + cy) / (merged.n + 1);
          merged.size = (merged.size * merged.n + msize) / (merged.n + 1);
          merged.n++;
        } else {
          clusters.push({ x: fx, y: cy, size: msize, n: 1 });
        }
      }
    }
    clusters.sort(function (a, b) { return b.n - a.n; });
    return clusters.filter(function (c) { return c.n >= 2; });
  }

  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function solveHomography(src, dst) {
    var A = [], i;
    for (i = 0; i < 4; i++) {
      var x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (var col = 0; col < 8; col++) {
      var piv = -1;
      for (var row = col; row < 8; row++) if (Math.abs(A[row][col]) > 1e-9) { piv = row; break; }
      if (piv < 0) return null;
      var tmp = A[col]; A[col] = A[piv]; A[piv] = tmp;
      var pv = A[col][col];
      for (var k = col; k <= 8; k++) A[col][k] /= pv;
      for (var r = 0; r < 8; r++) {
        if (r === col) continue;
        var f = A[r][col];
        if (!f) continue;
        for (var k2 = col; k2 <= 8; k2++) A[r][k2] -= f * A[col][k2];
      }
    }
    var res = A.map(function (r) { return r[8]; });
    return { a: res[0], b: res[1], c: res[2], d: res[3], e: res[4], f: res[5], g: res[6], h: res[7] };
  }
  function mapPoint(t, x, y) {
    var den = t.g * x + t.h * y + 1;
    return { x: (t.a * x + t.b * y + t.c) / den, y: (t.d * x + t.e * y + t.f) / den };
  }
  function affineFromFinders(A, B, C, size) {
    var span = size - 7;
    var ux = (B.x - A.x) / span, uy = (B.y - A.y) / span;
    var vx = (C.x - A.x) / span, vy = (C.y - A.y) / span;
    var ox = A.x - 3.5 * ux - 3.5 * vx;
    var oy = A.y - 3.5 * uy - 3.5 * vy;
    return { a: ux, b: vx, c: ox, d: uy, e: vy, f: oy, g: 0, h: 0 };
  }

  function findAlignment(bin, w, h, expected, radius, unit, ux, uy, vx, vy) {
    var best = null, bestScore = -1, bestDist = Infinity;
    function dark(x, y) { return bin[y * w + x] === 1; }
    var x0 = Math.max(0, Math.round(expected.x - radius));
    var x1 = Math.min(w - 1, Math.round(expected.x + radius));
    var y0 = Math.max(0, Math.round(expected.y - radius));
    var y1 = Math.min(h - 1, Math.round(expected.y + radius));
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        if (!dark(x, y)) continue;
        var lo = x, hi = x;
        while (lo > 0 && dark(lo - 1, y)) lo--;
        while (hi < w - 1 && dark(hi + 1, y)) hi++;
        if (hi - lo + 1 > unit * 2.4) continue;
        var hx = (lo + hi) / 2;
        var ix = Math.round(hx);
        var tlo = y, thi = y;
        while (tlo > 0 && dark(ix, tlo - 1)) tlo--;
        while (thi < h - 1 && dark(ix, thi + 1)) thi++;
        if (thi - tlo + 1 > unit * 2.4) continue;
        var cy = (tlo + thi) / 2;
        var dist = Math.hypot(hx - expected.x, cy - expected.y);
        if (dist > radius) continue;
        var score = 0;
        for (var si = 0; si < 7; si++) {
          var scale = 0.82 + si * 0.06;
          var sc = 0;
          for (var dy = -2; dy <= 2; dy++) {
            for (var dx = -2; dx <= 2; dx++) {
              var px = Math.round(hx + dx * unit * scale * ux + dy * unit * scale * vx);
              var py = Math.round(cy + dx * unit * scale * uy + dy * unit * scale * vy);
              if (px < 0 || py < 0 || px >= w || py >= h) continue;
              var wantDark = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
              if (dark(px, py) === wantDark) sc++;
            }
          }
          if (sc > score) score = sc;
        }
        if (score > bestScore || (score === bestScore && dist < bestDist)) {
          bestScore = score; bestDist = dist; best = { x: hx, y: cy };
        }
      }
    }
    return bestScore >= 22 ? best : null;
  }

  function sampleGrid(bin, w, h, size, t) {
    var mod = new Uint8Array(size * size);
    var offs = [[0, 0], [-0.23, -0.23], [0.23, -0.23], [-0.23, 0.23], [0.23, 0.23]];
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var votes = 0;
        for (var k = 0; k < offs.length; k++) {
          var p = mapPoint(t, x + 0.5 + offs[k][0], y + 0.5 + offs[k][1]);
          var px = Math.round(p.x), py = Math.round(p.y);
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          if (bin[py * w + px]) votes++;
        }
        mod[y * size + x] = votes >= 3 ? 1 : 0;
      }
    }
    return mod;
  }

  function hamming15(a, b) {
    var v = a ^ b, c = 0;
    while (v) { c += v & 1; v >>>= 1; }
    return c;
  }

  function readFormat(mod, size) {
    var coords1 = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
    var v1 = 0, v2 = 0, i;
    for (i = 0; i < 15; i++) {
      if (mod[coords1[i][1] * size + coords1[i][0]]) v1 |= 1 << i;
    }
    for (i = 0; i < 8; i++) {
      if (mod[8 * size + (size - 1 - i)]) v2 |= 1 << i;
    }
    for (i = 8; i < 15; i++) {
      if (mod[(size - 15 + i) * size + 8]) v2 |= 1 << i;
    }
    var best = null, bestD = 99;
    for (var ecl = 0; ecl < 4; ecl++) {
      for (var mask = 0; mask < 8; mask++) {
        var expected = formatBitsValue(ecl, mask);
        var d = Math.min(hamming15(v1, expected), hamming15(v2, expected));
        if (d < bestD) { bestD = d; best = { ecl: ecl, mask: mask }; }
      }
    }
    if (bestD > 3) return null;
    return best;
  }

  function readCodewords(mod, fn, size, mask) {
    var out = [];
    var cur = 0, cnt = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var j = 0; j < 2; j++) {
          var x = right - j;
          var upward = ((right + 1) & 2) === 0;
          var y = upward ? size - 1 - vert : vert;
          if (fn[y * size + x]) continue;
          var bit = mod[y * size + x];
          if (maskHit(mask, x, y)) bit ^= 1;
          cur = (cur << 1) | bit;
          cnt++;
          if (cnt === 8) { out.push(cur); cur = 0; cnt = 0; }
        }
      }
    }
    return out;
  }

  function deinterleave(bytes, version, ecl) {
    var numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecl][version];
    var eccLen = ECC_CODEWORDS_PER_BLOCK[ecl][version];
    var rawCw = Math.floor(rawDataModules(version) / 8);
    var numShort = numBlocks - (rawCw % numBlocks);
    var shortLen = Math.floor(rawCw / numBlocks);
    var shortData = shortLen - eccLen;
    var blocks = [];
    for (var i = 0; i < numBlocks; i++) {
      blocks.push({ data: [], ecc: [], dataLen: shortData + (i < numShort ? 0 : 1) });
    }
    var k = 0;
    for (var col = 0; col <= shortData; col++) {
      for (var b = 0; b < numBlocks; b++) {
        if (col < blocks[b].dataLen) blocks[b].data.push(bytes[k++]);
      }
    }
    for (var e = 0; e < eccLen; e++) {
      for (var b2 = 0; b2 < numBlocks; b2++) blocks[b2].ecc.push(bytes[k++]);
    }
    return blocks;
  }

  function gfSolve(A, n) {
    for (var col = 0; col < n; col++) {
      var piv = -1;
      for (var row = col; row < n; row++) if (A[row][col]) { piv = row; break; }
      if (piv < 0) return null;
      var tmp = A[col]; A[col] = A[piv]; A[piv] = tmp;
      var inv = gfInv(A[col][col]);
      for (var k = col; k <= n; k++) A[col][k] = gfMul(A[col][k], inv);
      for (var r = 0; r < n; r++) {
        if (r === col) continue;
        var f = A[r][col];
        if (!f) continue;
        for (var k2 = col; k2 <= n; k2++) A[r][k2] ^= gfMul(f, A[col][k2]);
      }
    }
    var res = [];
    for (var i = 0; i < n; i++) res.push(A[i][n]);
    return res;
  }

  function correctBlock(data, ecc) {
    var n = data.length + ecc.length;
    var poly = data.concat(ecc);
    var synd = [];
    var i, j;
    var hasErr = false;
    for (i = 0; i < ecc.length; i++) {
      var s = 0;
      for (j = 0; j < n; j++) s = gfMul(s, GF_EXP[i]) ^ poly[j];
      synd.push(s);
      if (s) hasErr = true;
    }
    if (!hasErr) return data;

    var C = [1], B = [1], L = 0, m = 1, b = 1;
    for (var nn = 0; nn < ecc.length; nn++) {
      var d = synd[nn];
      for (i = 1; i <= L; i++) d ^= gfMul(C[i] || 0, synd[nn - i]);
      if (d === 0) {
        m++;
      } else if (2 * L <= nn) {
        var T = C.slice();
        var coef = gfMul(d, gfInv(b));
        for (i = 0; i < B.length; i++) {
          var idx = i + m;
          C[idx] = (C[idx] || 0) ^ gfMul(coef, B[i]);
        }
        L = nn + 1 - L;
        B = T;
        b = d;
        m = 1;
      } else {
        var coef2 = gfMul(d, gfInv(b));
        for (i = 0; i < B.length; i++) {
          var idx2 = i + m;
          C[idx2] = (C[idx2] || 0) ^ gfMul(coef2, B[i]);
        }
        m++;
      }
    }
    while (C.length > 1 && !C[C.length - 1]) C.pop();
    if (C.length - 1 !== L) return null;

    var positions = [];
    for (i = 0; i < n; i++) {
      var p = n - 1 - i;
      var sum = 0;
      for (var k = 0; k < C.length; k++) {
        if (!C[k]) continue;
        var e = ((-p * k) % 255 + 255) % 255;
        sum ^= gfMul(C[k], GF_EXP[e]);
      }
      if (sum === 0) positions.push(i);
    }
    if (positions.length !== L || L === 0) return null;

    var mat = [];
    for (i = 0; i < L; i++) {
      var row = [];
      for (j = 0; j < L; j++) {
        var pj = n - 1 - positions[j];
        row.push(GF_EXP[(pj * i) % 255]);
      }
      row.push(synd[i]);
      mat.push(row);
    }
    var mags = gfSolve(mat, L);
    if (!mags) return null;
    for (i = 0; i < L; i++) poly[positions[i]] ^= mags[i];

    for (i = 0; i < ecc.length; i++) {
      var s2 = 0;
      for (j = 0; j < n; j++) s2 = gfMul(s2, GF_EXP[i]) ^ poly[j];
      if (s2) return null;
    }
    return poly.slice(0, data.length);
  }

  function charCountBits(mode, version) {
    if (version <= 9) return mode === 1 ? 10 : mode === 2 ? 9 : mode === 4 ? 8 : 8;
    if (version <= 26) return mode === 1 ? 12 : mode === 2 ? 11 : mode === 4 ? 16 : 10;
    return mode === 1 ? 14 : mode === 2 ? 13 : mode === 4 ? 16 : 12;
  }

  function decodeBytes(arr, enc) {
    var u8 = new Uint8Array(arr);
    try {
      return new TextDecoder(enc || 'utf-8', { fatal: true }).decode(u8);
    } catch (e) {
      try { return new TextDecoder('utf-8').decode(u8); }
      catch (e2) { return String.fromCharCode.apply(null, arr); }
    }
  }

  function parseSegments(bytes, version) {
    var bits = [];
    for (var i = 0; i < bytes.length; i++) {
      for (var j = 7; j >= 0; j--) bits.push((bytes[i] >>> j) & 1);
    }
    var pos = 0;
    var out = '';
    var enc = 'utf-8';
    function read(n) {
      if (pos + n > bits.length) throw new Error('eof');
      var v = 0;
      for (var k = 0; k < n; k++) v = (v << 1) | bits[pos++];
      return v;
    }
    try {
      while (pos + 4 <= bits.length) {
        var mode = read(4);
        if (mode === 0) break;
        if (mode === 7) {
          var first = read(8), assign;
          if ((first & 0x80) === 0) assign = first & 0x7f;
          else if ((first & 0xc0) === 0x80) assign = ((first & 0x3f) << 8) | read(8);
          else if ((first & 0xe0) === 0xc0) assign = ((first & 0x1f) << 16) | read(16);
          else throw new Error('eci');
          if (assign === 26) enc = 'utf-8';
          else if (assign === 20) enc = 'shift_jis';
          else if (assign === 27 || assign === 28) enc = 'iso-8859-1';
          continue;
        }
        if (mode === 3) { read(16); continue; }
        if (mode === 1) {
          var numCount = read(charCountBits(1, version));
          while (numCount >= 3) { out += ('00' + read(10)).slice(-3); numCount -= 3; }
          if (numCount === 2) out += ('0' + read(7)).slice(-2);
          else if (numCount === 1) out += String(read(4));
        } else if (mode === 2) {
          var alnum = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
          var aCount = read(charCountBits(2, version));
          while (aCount >= 2) {
            var v2 = read(11);
            out += alnum.charAt(Math.floor(v2 / 45)) + alnum.charAt(v2 % 45);
            aCount -= 2;
          }
          if (aCount === 1) out += alnum.charAt(read(6));
        } else if (mode === 4) {
          var bCount = read(charCountBits(4, version));
          if (bCount > 2953) throw new Error('len');
          var arr = [];
          for (var b = 0; b < bCount; b++) arr.push(read(8));
          out += decodeBytes(arr, enc);
        } else if (mode === 8) {
          var kCount = read(charCountBits(8, version));
          if (kCount > 1817) throw new Error('len');
          var sj = [];
          for (var kk = 0; kk < kCount; kk++) {
            var kv = read(13);
            var cv = Math.floor(kv / 192) * 256 + (kv % 192);
            if (cv < 0x1f00) cv += 0x8140; else cv += 0xc140;
            sj.push(cv >> 8, cv & 0xff);
          }
          out += decodeBytes(sj, 'shift_jis');
        } else {
          break;
        }
      }
    } catch (e) {
      if (!out) return null;
    }
    return out;
  }

  function decodeFromBinary(bin, w, h) {
    var clusters = findFinders(bin, w, h);
    if (clusters.length < 3) return null;
    var top = clusters.slice(0, Math.min(clusters.length, 6));
    var combos = [];
    for (var a = 0; a < top.length; a++) {
      for (var b = a + 1; b < top.length; b++) {
        for (var c = b + 1; c < top.length; c++) {
          combos.push([top[a], top[b], top[c]]);
        }
      }
    }
    combos.sort(function (p, q) {
      return (q[0].n + q[1].n + q[2].n) - (p[0].n + p[1].n + p[2].n);
    });
    for (var ci = 0; ci < Math.min(combos.length, 8); ci++) {
      var res = tryDecode(bin, w, h, combos[ci]);
      if (res) return res;
      var swapped = [combos[ci][0], combos[ci][2], combos[ci][1]];
      res = tryDecode(bin, w, h, swapped);
      if (res) return res;
    }
    return null;
  }


  function timingVersion(bin, w, h, A, B, C, m0) {
    var dAB = dist(A, B);
    if (!(dAB > 10)) return null;
    var ux = (B.x - A.x) / dAB, uy = (B.y - A.y) / dAB;
    // Perpendicular pointing toward C.
    var vx = -(uy), vy = ux;
    var acx = C.x - A.x, acy = C.y - A.y;
    if (vx * acx + vy * acy < 0) { vx = -vx; vy = -vy; }
    function dark(x, y) {
      var xi = Math.round(x), yi = Math.round(y);
      if (xi < 0 || yi < 0 || xi >= w || yi >= h) return null;
      var votes = 0;
      for (var oy = -1; oy <= 1; oy++) {
        for (var ox = -1; ox <= 1; ox++) {
          var px = xi + ox, py = yi + oy;
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          votes += bin[py * w + px];
        }
      }
      return votes >= 5;
    }
    var best = null;
    var list = [];
    for (var off = 2.0 * m0; off <= 4.0 * m0; off += 0.12 * m0) {
      var ax = A.x + vx * off, ay = A.y + vy * off;
      var t0 = 2.6 * m0, t1 = dAB - 2.6 * m0;
      if (t1 - t0 < 10) continue;
      var runs = [], run = 1, prev = dark(ax + ux * t0, ay + uy * t0);
      if (prev === null) continue;
      for (var t = t0 + 0.5; t <= t1; t += 0.5) {
        var c = dark(ax + ux * t, ay + uy * t);
        if (c === null) { runs = null; break; }
        if (c === prev) {
          run++;
        } else {
          runs.push(run);
          run = 1;
          prev = c;
        }
      }
      if (!runs || runs.length < 10) continue;
      runs.push(run);
      var mid = runs.slice(1, runs.length - 1);
      var sorted = mid.slice().sort(function (a, b) { return a - b; });
      var med = sorted[Math.floor(sorted.length / 2)];
      if (!(med > 0)) continue;
      var dev = 0;
      for (var i = 0; i < mid.length; i++) dev += Math.abs(mid[i] - med);
      dev = dev / mid.length / med;
      var transitions = runs.length - 1;
      var size = transitions + 13;
      if (size < 21 || size > 177 || (size - 17) % 4 !== 0) continue;
      var score = dev;
      list.push({ size: size, score: score, med: med });
      if (!best || score < best.score) best = { size: size, score: score, med: med };
    }
    if (!best) return null;
    list.sort(function (a, b) { return a.score - b.score; });
    var sizes = [], seen = {};
    for (var li = 0; li < list.length && sizes.length < 4; li++) {
      if (list[li].score > 0.9) break;
      if (seen[list[li].size]) continue;
      seen[list[li].size] = 1;
      sizes.push(list[li]);
    }
    if (!sizes.length) return null;
    return { sizes: sizes, best: sizes[0] };
  }

  function axisModuleSize(bin, w, h, A, B, C) {
    function dark(x, y) {
      var xi = Math.round(x), yi = Math.round(y);
      if (xi < 0 || yi < 0 || xi >= w || yi >= h) return null;
      return bin[yi * w + xi] === 1;
    }
    var ux = B.x - A.x, uy = B.y - A.y;
    var vx = C.x - A.x, vy = C.y - A.y;
    var lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (!(lu > 0) || !(lv > 0)) return 0;
    ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    var guess = (A.size + B.size + C.size) / 3;
    if (!(guess > 0.3)) return 0;
    var samples = [];
    var centers = [A, B, C];
    for (var ci = 0; ci < centers.length; ci++) {
      var c = centers[ci];
      var dirs = [[ux, uy], [-ux, -uy], [vx, vy], [-vx, -vy]];
      for (var di = 0; di < dirs.length; di++) {
        var dx = dirs[di][0], dy = dirs[di][1];
        var prev = dark(c.x, c.y);
        if (prev !== true) continue;
        var transitions = 0, found = 0;
        var maxT = guess * 9;
        for (var t = 0.5; t <= maxT; t += 0.5) {
          var cur = dark(c.x + dx * t, c.y + dy * t);
          if (cur === null) break;
          if (cur !== prev) {
            transitions++;
            prev = cur;
            if (transitions === 3) { found = t / 3.5; break; }
          }
        }
        if (found > 0.3) samples.push(found);
      }
    }
    if (!samples.length) return 0;
    samples.sort(function (a, b) { return a - b; });
    return samples[Math.floor(samples.length / 2)];
  }

  function tryDecode(bin, w, h, trip) {
    var p0 = trip[0], p1 = trip[1], p2 = trip[2];
    var d01 = dist(p0, p1), d02 = dist(p0, p2), d12 = dist(p1, p2);
    var A, B, C;
    // The hypotenuse connects top-right/bottom-left; the remaining point is top-left.
    if (d12 >= d01 && d12 >= d02) { A = p0; B = p1; C = p2; }
    else if (d02 >= d01 && d02 >= d12) { A = p1; B = p0; C = p2; }
    else { A = p2; B = p0; C = p1; }
    var legB = dist(A, B), legC = dist(A, C), hyp = dist(B, C);
    if (Math.abs(legB - legC) > Math.max(legB, legC) * 0.28) return null;
    if (hyp < Math.max(legB, legC) * 1.26 || hyp > Math.max(legB, legC) * 1.62) return null;
    var cross = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
    if (cross < 0) { var sw = B; B = C; C = sw; }

    var dAB = dist(A, B), dAC = dist(A, C);
    var m0 = (A.size + B.size + C.size) / 3;
    var candidates = [];
    function pushSize(sz) {
      if (!(sz >= 21 && sz <= 177) || (sz - 17) % 4 !== 0) return;
      for (var i = 0; i < candidates.length; i++) if (candidates[i] === sz) return;
      candidates.push(sz);
    }
    var timing = timingVersion(bin, w, h, A, B, C, m0);
    if (timing) {
      for (var ti = 0; ti < timing.sizes.length; ti++) pushSize(timing.sizes[ti].size);
    }
    var moduleEst = axisModuleSize(bin, w, h, A, B, C);
    if (!(moduleEst > 0.4)) moduleEst = m0;
    if (moduleEst > 0.4) {
      var estSize = Math.round((dAB + dAC) / 2 / moduleEst) + 7;
      var estV = Math.max(1, Math.min(40, Math.round((estSize - 17) / 4)));
      pushSize(estV * 4 + 17);
    }
    if (candidates.length) {
      var firstV = (candidates[0] - 17) / 4;
      if (firstV > 1) pushSize((firstV - 1) * 4 + 17);
      if (firstV < 40) pushSize((firstV + 1) * 4 + 17);
    }

    for (var ci = 0; ci < candidates.length && ci < 6; ci++) {
      var res = decodeAtSize(bin, w, h, A, B, C, (candidates[ci] - 17) / 4);
      if (res) return res;
    }
    return null;
  }

  function decodeAtSize(bin, w, h, A, B, C, version) {
    var size = version * 4 + 17;
    var ms = ((dist(A, B) + dist(A, C)) / 2) / (size - 7);
    if (!(ms > 0.4)) return null;
    var t;
    if (version >= 2) {
      var aff = affineFromFinders(A, B, C, size);
      var expected = mapPoint(aff, size - 6.5, size - 6.5);
      var dAB = dist(A, B), dAC = dist(A, C);
      var ux = (B.x - A.x) / dAB, uy = (B.y - A.y) / dAB;
      var vx = (C.x - A.x) / dAC, vy = (C.y - A.y) / dAC;
      var align = findAlignment(bin, w, h, expected, Math.max(ms * 9, 10), ms, ux, uy, vx, vy);
      if (align) {
        t = solveHomography(
          [[3.5, 3.5], [size - 3.5, 3.5], [3.5, size - 3.5], [size - 6.5, size - 6.5]],
          [[A.x, A.y], [B.x, B.y], [C.x, C.y], [align.x, align.y]]
        );
      }
    }
    if (!t) t = affineFromFinders(A, B, C, size);

    var mod = sampleGrid(bin, w, h, size, t);
    var fmt = readFormat(mod, size);
    if (!fmt) return null;
    var fp = buildFunctionPatterns(version);
    var codewords = readCodewords(mod, fp.fn, size, fmt.mask);
    var need = Math.floor(rawDataModules(version) / 8);
    if (codewords.length < need) return null;
    codewords = codewords.slice(0, need);
    var blocks = deinterleave(codewords, version, fmt.ecl);
    var data = [];
    for (var i2 = 0; i2 < blocks.length; i2++) {
      var fixed = correctBlock(blocks[i2].data, blocks[i2].ecc);
      if (!fixed) return null;
      for (var j2 = 0; j2 < fixed.length; j2++) data.push(fixed[j2]);
    }
    var text = parseSegments(data, version);
    if (text === null) return null;
    return { text: text, version: version, size: size, ecc: ['L', 'M', 'Q', 'H'][fmt.ecl], mask: fmt.mask };
  }

  function decodeImageData(imageData) {
    var w = imageData.width, h = imageData.height;
    var src = imageData.data;
    var gray = new Uint8Array(w * h);
    for (var i = 0; i < w * h; i++) {
      var o = i * 4;
      gray[i] = (src[o] * 306 + src[o + 1] * 601 + src[o + 2] * 117) >> 10;
    }
    var bin = otsu(gray);
    var res = decodeFromBinary(bin, w, h);
    if (res) return res;
    var inverted = new Uint8Array(bin.length);
    for (var k = 0; k < bin.length; k++) inverted[k] = bin[k] ^ 1;
    res = decodeFromBinary(inverted, w, h);
    if (res) return res;
    bin = adaptive(gray, w, h);
    res = decodeFromBinary(bin, w, h);
    if (res) return res;
    for (var k2 = 0; k2 < bin.length; k2++) bin[k2] ^= 1;
    return decodeFromBinary(bin, w, h);
  }

  return {
    encode: encode,
    decodeImageData: decodeImageData,
  }
})();
