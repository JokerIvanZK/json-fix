/* __CORE_START__ */
'use strict';

/* ---------- 基础工具 ---------- */
function tryStrict(text) {
  try { return { ok: true, value: JSON.parse(text) }; }
  catch (e) { return { ok: false, error: e }; }
}

function posToLineCol(text, pos) {
  pos = Math.max(0, Math.min(pos, text.length));
  let line = 1, lineStart = 0;
  for (let i = 0; i < pos; i++) {
    if (text.charCodeAt(i) === 10) { line++; lineStart = i + 1; }
  }
  return { line: line, col: pos - lineStart + 1, lineStart: lineStart };
}

function countNodes(v) {
  let n = 1;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) n += countNodes(v[i]); }
  else if (v !== null && typeof v === 'object') { for (const k in v) n += countNodes(v[k]); }
  return n;
}

/* ---------- 宽松 JSON 解析器 ----------
   在严格 JSON 的基础上容忍：
   单引号 / 反引号 / 中文引号字符串、字符串内未转义双引号、未闭合字符串、
   无引号键名、尾随逗号、多余逗号、// /* # 注释、全角标点与全角数字、
   Python 元组与 True/False/None、JS undefined/NaN/Infinity/十六进制/下划线数字/BigInt、
   截断片段补全外层 {} 与 null、多个顶层值（合并为数组）、缺失逗号、多余闭合括号等。 */
function lenientParse(src) {
  const fixMap = new Map();
  const fixOrder = [];
  function addFix(name) {
    if (!fixMap.has(name)) { fixMap.set(name, 0); fixOrder.push(name); }
    fixMap.set(name, fixMap.get(name) + 1);
  }
  function fixList() {
    return fixOrder.map(function (name) { return { name: name, count: fixMap.get(name) }; });
  }

  let i = 0;
  const n = src.length;
  const WS = new Set([' ', '\t', '\n', '\r', '\u00a0', '\u3000', '\u000b', '\u000c',
    '\u2000', '\u2001', '\u2002', '\u2003', '\u2004', '\u2005', '\u2006', '\u2007',
    '\u2008', '\u2009', '\u200a', '\u2028', '\u2029']);
  const isWS = function (c) { return WS.has(c); };
  const isHWS = function (c) { return c === ' ' || c === '\t' || c === '\u00a0' || c === '\u3000'; };

  function fail(msg, pos) {
    const e = new Error(msg);
    e.pos = (pos === undefined) ? i : pos;
    throw e;
  }

  function skipTrivia() {
    for (;;) {
      while (i < n && isWS(src[i])) i++;
      if (src[i] === '/' && src[i + 1] === '/') {
        addFix('移除注释');
        i += 2;
        while (i < n && src[i] !== '\n') i++;
        continue;
      }
      if (src[i] === '/' && src[i + 1] === '*') {
        addFix('移除注释');
        i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
        i = Math.min(n, i + 2);
        continue;
      }
      if (src[i] === '#') {
        addFix('移除注释');
        i++;
        while (i < n && src[i] !== '\n') i++;
        continue;
      }
      break;
    }
  }

  const QUOTES = {
    '"': '"', "'": "'", '`': '`',
    '\u201c': '\u201d', '\u201d': '\u201d',
    '\u2018': '\u2019', '\u2019': '\u2019'
  };

  function isRealStringCloser(pos, allowArraySibling) {
    let j = pos + 1;
    let sawHWS = false;
    while (j < n && isHWS(src[j])) { sawHWS = true; j++; }
    if (j >= n) return true;
    const nc = src[j];
    if (nc === ',' || nc === '}' || nc === ']' || nc === ')' || nc === ':' || nc === ';' ||
        nc === '\uff0c' || nc === '\uff5d' || nc === '\uff3d' || nc === '\uff09' || nc === '\uff1a' || nc === '\uff1b') return true;
    if (nc === '/' && (src[j + 1] === '/' || src[j + 1] === '*')) return true;
    if (nc === '#') return true;
    if (nc === '\n' || nc === '\r') {
      let k = j;
      while (k < n && isWS(src[k])) k++;
      if (k >= n) return true;
      const kc = src[k];
      if (kc === '}' || kc === ']' || kc === ')' || kc === ',' || kc === '\uff5d' || kc === '\uff3d' || kc === '\uff0c' ||
          kc === '#' || (kc === '/' && (src[k + 1] === '/' || src[k + 1] === '*'))) return true;
      if (startsKeyAt(k) || startsTopLevelEntryAt(k)) return true;
      if (allowArraySibling && (QUOTES[kc] || kc === '{' || kc === '[' || /[-+0-9.\uff10-\uff19]/.test(kc))) return true;
      return false;
    }
    if (startsKeyAt(j)) return true;
    if (allowArraySibling && sawHWS && (nc === '"' || nc === "'" || nc === '{' || nc === '[')) return true;
    return false;
  }

  function hasLaterRealCloserOnLine(pos, allowArraySibling) {
    let k = pos + 1;
    while (k < n) {
      const ch = src[k];
      if (ch === '\n' || ch === '\r') return false;
      if (ch === '\\') { k += 2; continue; }
      if (ch === '"' && isRealStringCloser(k, allowArraySibling)) return true;
      k++;
    }
    return false;
  }

  function parseString(allowArraySibling) {
    const open = src[i];
    const close = QUOTES[open];
    const isSmart = open === '\u201c' || open === '\u201d' || open === '\u2018' || open === '\u2019';
    if (open !== '"') {
      if (open === "'") addFix('单引号改为双引号');
      else if (open === '`') addFix('反引号改为双引号');
      else addFix('中文引号改为英文引号');
    }
    i++;
    let out = '';
    for (;;) {
      if (i >= n) {
        addFix('字符串到结尾未闭合，已补全引号');
        return out;
      }
      const c = src[i];
      if (c === close) {
        if (open === '"' && !isRealStringCloser(i, allowArraySibling) && hasLaterRealCloserOnLine(i, allowArraySibling)) {
          addFix('转义字符串内未转义的双引号');
          out += '"';
          i++;
          continue;
        }
        i++;
        return out;
      }
      if (isSmart && c === '"') { i++; return out; }
      if (c === '\\') {
        const e = src[i + 1];
        if (e === undefined) {
          addFix('字符串到结尾未闭合，已补全引号');
          i++;
          return out;
        }
        if (e === 'u') {
          const hex = src.substr(i + 2, 4);
          if (/^[0-9a-fA-F]{4}$/.test(hex)) {
            out += String.fromCharCode(parseInt(hex, 16));
            i += 6;
            continue;
          }
          addFix('修正非法的 \\u 转义');
          out += 'u'; i += 2; continue;
        }
        if (e === 'x') {
          const hex = src.substr(i + 2, 2);
          if (/^[0-9a-fA-F]{2}$/.test(hex)) {
            out += String.fromCharCode(parseInt(hex, 16));
            addFix('\\x 转义改为字符');
            i += 4; continue;
          }
          out += 'x'; i += 2; addFix('修正非法的 \\x 转义'); continue;
        }
        const map = { '"': '"', "'": "'", '`': '`', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (Object.prototype.hasOwnProperty.call(map, e)) {
          out += map[e]; i += 2; continue;
        }
        out += '\\' + e;
        i += 2;
        addFix('保留未知转义符');
        continue;
      }
      if (c === '\n' || c === '\r') {
        if (open !== '`') addFix('转义字符串内的换行');
        if (c === '\r' && src[i + 1] === '\n') i++;
        out += '\n'; i++; continue;
      }
      out += c; i++;
    }
  }

  function parseKey() {
    skipTrivia();
    const c = src[i];
    if (c === undefined) fail('缺少键名');
    if (QUOTES[c]) return parseString(false);
    const start = i;
    while (i < n) {
      const ch = src[i];
      if (ch === ':' || ch === '\uff1a' || ch === '=') break;
      if (ch === ',' || ch === '\uff0c' || ch === '}' || ch === '\uff5d' || ch === '\n' || ch === '\r') break;
      i++;
    }
    const key = src.slice(start, i).trim();
    if (!key) fail('缺少键名', start);
    addFix('为键名补全引号');
    return key;
  }

  const LITERALS = [
    ['true', true], ['TRUE', true], ['True', true],
    ['false', false], ['FALSE', false], ['False', false],
    ['null', null], ['NULL', null], ['Null', null], ['nil', null], ['None', null],
    ['undefined', null], ['NaN', null], ['Infinity', null], ['-Infinity', null], ['+Infinity', null]
  ];

  function startsKeyAt(j) {
    const q = src[j];
    if (!QUOTES[q]) return false;
    const close = QUOTES[q];
    const isSmart = q === '\u201c' || q === '\u201d' || q === '\u2018' || q === '\u2019';
    let k = j + 1;
    while (k < n) {
      const ch = src[k];
      if (ch === '\\') { k += 2; continue; }
      if (ch === close || (isSmart && ch === '"')) break;
      if (ch === '\n') return false;
      k++;
    }
    if (k >= n) return false;
    k++;
    while (k < n && isWS(src[k])) k++;
    return src[k] === ':' || src[k] === '\uff1a' || src[k] === '=';
  }

  function startsTopLevelEntryAt(j) {
    if (startsKeyAt(j)) return true;
    const rest = src.slice(j);
    return /^[A-Za-z_$\u4e00-\u9fa5][A-Za-z0-9_$\-.\u4e00-\u9fa5]*\s*[:：](?!\/\/)/.test(rest);
  }

  function isValueBoundary(j) {
    if (j >= n) return true;
    const nc = src[j];
    if (isWS(nc)) return true;
    if (nc === ',' || nc === '}' || nc === ']' || nc === ')' || nc === ';' ||
        nc === '\uff0c' || nc === '\uff5d' || nc === '\uff3d' || nc === '\uff09' || nc === '\uff1b') return true;
    if (nc === '/' && (src[j + 1] === '/' || src[j + 1] === '*')) return true;
    if (nc === '#') return true;
    return false;
  }

  function toAsciiDigits(s) {
    return s.replace(/[\uff10-\uff19]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
    }).replace(/\uff0e/g, '.').replace(/\uff0b/g, '+').replace(/\uff0d/g, '-');
  }

  function parseValue(depth, inArray) {
    if (depth > 250) fail('嵌套层级过深');
    skipTrivia();
    if (i >= n) fail('缺少值，内容意外结束');
    const c = src[i];

    if (c === '{' || c === '\uff5b') return parseObject(depth, false);
    if (c === '[' || c === '\uff3b') return parseArray(depth, ']');
    if (c === '(' || c === '\uff08') return parseArray(depth, ')');
    if (c === ':' || c === '\uff1a') fail('多余的冒号或缺少键名', i);
    if (QUOTES[c]) return parseString(!!inArray);
    if ((c === 'u' || c === 'U' || c === 'b' || c === 'B' || c === 'r' || c === 'R') && QUOTES[src[i + 1]]) {
      addFix('移除 Python 字符串前缀 ' + c);
      i++;
      return parseString(!!inArray);
    }

    for (let k = 0; k < LITERALS.length; k++) {
      const w = LITERALS[k][0], v = LITERALS[k][1];
      if (src.startsWith(w, i) && isValueBoundary(i + w.length)) {
        const norm = String(v);
        if (w !== norm) addFix('修正字面量 ' + w);
        i += w.length;
        return v;
      }
    }

    // 截断的孤立符号 (- / +)
    if ((c === '-' || c === '+' || c === '\uff0d' || c === '\uff0b') && isValueBoundary(i + 1)) {
      let nextNonWs = i + 1;
      while (nextNonWs < n && isHWS(src[nextNonWs])) nextNonWs++;
      const chAfter = src[nextNonWs];
      if (chAfter === undefined || chAfter === ',' || chAfter === '}' || chAfter === ']' || chAfter === ')' ||
          chAfter === '\uff0c' || chAfter === '\uff5d' || chAfter === '\uff3d' || chAfter === '\n' || chAfter === '\r') {
        i++;
        addFix('无效符号补为 null');
        return null;
      }
    }

    // 数字解析（支持全角数字、十六进制、千分位下划线、BigInt n、前导零、截断科学计数法）
    const slice = src.slice(i, Math.min(n, i + 128));
    const asciiSlice = toAsciiDigits(slice);
    const numRe = /^[+-]?(?:0[xX][0-9a-fA-F](?:_?[0-9a-fA-F])*|(?:[0-9](?:_?[0-9])*(?:\.(?:[0-9](?:_?[0-9])*)?)?|\.[0-9](?:_?[0-9])*)(?:[eE][+-]?[0-9]*)?)n?/;
    const nm = numRe.exec(asciiSlice);
    if (nm) {
      const rawTok = slice.slice(0, nm[0].length);
      const tok = nm[0];
      let j = i + tok.length;
      const hadWS = j < n && isWS(src[j]);
      while (j < n && isWS(src[j])) j++;
      const nc = src[j];
      const endsValue = (nc === undefined) || nc === ',' || nc === '}' || nc === ']' || nc === ')' || nc === ';' ||
        nc === '\uff0c' || nc === '\uff5d' || nc === '\uff3d' || nc === '\uff09' || nc === '\uff1b' ||
        nc === '{' || nc === '[' || nc === '(' || nc === '#' ||
        (nc === '/' && (src[j + 1] === '/' || src[j + 1] === '*')) ||
        startsKeyAt(j) ||
        (hadWS && (inArray || startsTopLevelEntryAt(j)));
      if (endsValue) {
        if (/[\uff10-\uff19\uff0e\uff0b\uff0d]/.test(rawTok)) addFix('全角数字改为半角');
        let clean = tok;
        let isBigInt = false;
        if (clean.endsWith('n')) {
          isBigInt = true;
          clean = clean.slice(0, -1);
          addFix('BigInt 字面量转为数字');
        }
        if (clean.indexOf('_') > -1) {
          clean = clean.replace(/_/g, '');
          addFix('移除数字分隔下划线');
        }
        let v;
        if (/^[+-]?0[xX]/.test(clean)) {
          const neg = clean[0] === '-';
          v = parseInt(clean.replace(/^[+-]/, ''), 16) * (neg ? -1 : 1);
          addFix('十六进制数字转为十进制');
        } else {
          if (/[eE][+-]?$/.test(clean)) {
            clean = clean.replace(/[eE][+-]?$/, '');
            addFix('修正截断的科学计数法数字');
          }
          if (/^\+/.test(clean)) {
            clean = clean.slice(1);
            addFix('移除多余的正号');
          }
          if (/^-?\./.test(clean)) {
            clean = clean.replace(/^(-?)\./, '$10.');
            addFix('补全小数点前的 0');
          }
          if (/^-?0\d/.test(clean)) addFix('移除数字前导零');
          if (/\.(?:$|[eE])/.test(clean)) {
            clean = clean.replace(/\.($|[eE])/, '$1');
            addFix('移除多余的小数点');
          }
          v = Number(clean);
        }
        i += tok.length;
        if (!isFinite(v)) {
          addFix('溢出数字转为 null');
          return null;
        }
        if (isBigInt && Math.abs(v) > Number.MAX_SAFE_INTEGER) {
          return clean;
        }
        return v;
      }
    }

    const start = i;
    while (i < n) {
      const ch = src[i];
      if (ch === ',' || ch === '\uff0c' || ch === '}' || ch === '\uff5d' || ch === ']' || ch === '\uff3d' ||
          ch === ')' || ch === '\uff09' || ch === '\n' || ch === '\r') break;
      if (ch === '#' && (i === start || isWS(src[i - 1]))) break;
      if (ch === '/' && (src[i + 1] === '/' || src[i + 1] === '*') && (i === start || isWS(src[i - 1]))) break;
      i++;
    }
    const bare = src.slice(start, i).trim();
    if (!bare) {
      if (/[}\]\)\uff5d\uff3d\uff09,;\uff0c\uff1b]/.test(c)) fail('缺少值：冒号或逗号后面没有内容', start);
      fail('无法识别的值', start);
    }
    if (depth === 0 && (bare.indexOf('{') > -1 || bare.indexOf('[') > -1 || bare.indexOf('\\"') > -1)) {
      fail('顶层非 JSON 文本，尝试片段提取', start);
    }
    addFix('为未加引号的值补上引号');
    return bare;
  }

  function parseObject(depth, implicitOuter) {
    const start = i;
    if (implicitOuter) {
      addFix('补全外层花括号 {}');
    } else {
      const oc = src[i];
      i++;
      if (oc === '\uff5b') addFix('全角花括号改为半角');
    }
    const obj = {};
    for (;;) {
      skipTrivia();
      if (i >= n) {
        if (implicitOuter) return obj;
        if (Object.keys(obj).length > 0) {
          addFix('内容到结尾仍未闭合，补全 }');
          return obj;
        }
        fail('对象未闭合，缺少 }', start);
      }
      const c = src[i];
      if (c === '}' || c === '\uff5d') {
        if (c === '\uff5d') addFix('全角花括号改为半角');
        i++;
        return obj;
      }
      if (c === ',' || c === '\uff0c') { addFix('移除多余的逗号'); i++; continue; }
      if (c === ';' || c === '\uff1b') { addFix('移除多余的分号'); i++; continue; }

      const key = parseKey();
      skipTrivia();
      const cc = src[i];
      let missingColonAndVal = false;
      if (cc === ':') { i++; }
      else if (cc === '\uff1a') { addFix('全角冒号改为半角'); i++; }
      else if (cc === '=') { addFix('等号改为冒号'); i++; }
      else if (i >= n || cc === '}' || cc === '\uff5d') {
        addFix('缺少冒号与值的键补为 null');
        missingColonAndVal = true;
      } else {
        fail('键 "' + key + '" 后缺少冒号');
      }

      let val;
      if (missingColonAndVal) {
        val = null;
      } else {
        skipTrivia();
        const vc = src[i];
        if (i >= n || vc === '}' || vc === '\uff5d' || vc === ',' || vc === '\uff0c') {
          addFix('缺少值的键补为 null');
          val = null;
        } else {
          val = parseValue(depth + 1, false);
        }
      }
      if (Object.prototype.hasOwnProperty.call(obj, key)) addFix('重复键 "' + key + '" 只保留最后一个');
      obj[key] = val;

      skipTrivia();
      const c2 = src[i];
      if (c2 === ',') { i++; continue; }
      if (c2 === '\uff0c' || c2 === ';' || c2 === '\uff1b') { addFix('分隔符改为逗号'); i++; continue; }
      if (c2 === '}' || c2 === '\uff5d') {
        if (c2 === '\uff5d') addFix('全角花括号改为半角');
        i++;
        return obj;
      }
      if (c2 === undefined) {
        if (!implicitOuter) addFix('内容到结尾仍未闭合，补全 }');
        return obj;
      }
      addFix('补全缺失的逗号');
    }
  }

  function parseArray(depth, closeChar) {
    const oc = src[i];
    i++;
    const isTuple = closeChar === ')';
    if (isTuple) addFix('圆括号元组转为数组');
    else if (oc === '\uff3b') addFix('全角方括号改为半角');
    const closeFull = isTuple ? '\uff09' : '\uff3d';
    const arr = [];
    for (;;) {
      skipTrivia();
      if (i >= n) { addFix('内容到结尾仍未闭合，补全 ]'); return arr; }
      const c = src[i];
      if (c === closeChar || c === closeFull) {
        if (!isTuple && c === '\uff3d') addFix('全角方括号改为半角');
        i++;
        return arr;
      }
      if (c === ',' || c === '\uff0c') { addFix('移除多余的逗号'); i++; continue; }
      if (c === ';' || c === '\uff1b') { addFix('移除多余的分号'); i++; continue; }

      arr.push(parseValue(depth + 1, true));

      skipTrivia();
      const c2 = src[i];
      if (c2 === ',') { i++; continue; }
      if (c2 === '\uff0c' || c2 === ';' || c2 === '\uff1b') { addFix('分隔符改为逗号'); i++; continue; }
      if (c2 === closeChar || c2 === closeFull) {
        if (!isTuple && c2 === '\uff3d') addFix('全角方括号改为半角');
        i++;
        return arr;
      }
      if (c2 === undefined) {
        addFix('内容到结尾仍未闭合，补全 ]');
        return arr;
      }
      addFix('补全缺失的逗号');
    }
  }

  function parseDocument() {
    const vals = [];
    for (;;) {
      skipTrivia();
      if (i >= n) break;
      const c = src[i];
      if (c === ';' || c === '\uff1b') { addFix('移除多余的分号'); i++; continue; }
      if (c === ',' || c === '\uff0c') { addFix('移除多余的逗号'); i++; continue; }
      if (vals.length > 0 && typeof vals[0] === 'object' && vals[0] !== null &&
          (c === '}' || c === ']' || c === '\uff5d' || c === '\uff3d')) {
        addFix('移除多余的闭合括号');
        i++;
        continue;
      }
      if (vals.length === 0 && startsTopLevelEntryAt(i)) {
        return parseObject(0, true);
      }
      if (vals.length > 0 && typeof vals[0] === 'object' && vals[0] !== null &&
          c !== '{' && c !== '[' && c !== '\uff5b' && c !== '\uff3b' && !QUOTES[c]) {
        const restTrim = src.slice(i).trim();
        if (restTrim && !/^[-+]?\d/.test(restTrim) && !/^(?:true|false|null)\b/i.test(restTrim)) {
          addFix('忽略末尾的非 JSON 文本');
          break;
        }
      }
      vals.push(parseValue(0, false));
      skipTrivia();
      if (i < n && (src[i] === ';' || src[i] === '\uff1b')) { addFix('移除末尾的分号'); i++; }
      skipTrivia();
      if (i >= n) break;
      if (src[i] === ',' || src[i] === '\uff0c') { addFix('移除顶层多余的逗号'); i++; continue; }
    }
    if (!vals.length) fail('内容为空', 0);
    if (vals.length > 1) addFix('合并 ' + vals.length + ' 个顶层 JSON 为数组');
    return vals.length === 1 ? vals[0] : vals;
  }

  const value = parseDocument();
  return { value: value, fixes: fixList() };
}

/* ---------- 内层被转义的 JSON 字符串（支持多层嵌套转义展开） ---------- */
function expandInner(v) {
  let cur = v;
  let expanded = false;
  for (let depth = 0; depth < 6; depth++) {
    if (typeof cur !== 'string') break;
    const s = cur.trim();
    if (!s) break;
    if (s[0] === '{' || s[0] === '[') {
      const r = tryStrict(s);
      if (r.ok) { cur = r.value; expanded = true; break; }
      try { cur = lenientParse(s).value; expanded = true; break; } catch (e) { break; }
    }
    if (s[0] === '"' && s[s.length - 1] === '"' && s.length >= 2) {
      const r = tryStrict(s);
      if (r.ok && typeof r.value === 'string') { cur = r.value; expanded = true; continue; }
    }
    break;
  }
  return expanded && typeof cur !== 'string' ? cur : null;
}

/* ---------- 日志片段：内嵌的转义 JSON ---------- */
function humanChars(n) {
  if (n >= 1048576) return (n / 1048576).toFixed(1) + 'M 字符';
  if (n >= 1024) return (n / 1024).toFixed(1) + 'K 字符';
  return n + ' 个字符';
}

function scanEscapedBlobEnd(text, start) {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    let ch = text[i];
    if (ch === '\\' && i + 1 < text.length) {
      const e = text[i + 1];
      i++;
      if (e === '"') ch = '"';
      else if (e === '\\') ch = '\\';
      else if (e === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 1, i + 5))) {
        i += 4;
        ch = 'u';
      } else {
        ch = e;
      }
    }
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (ch === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

function unescapeJsonBlob(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== '\\' || i + 1 >= s.length) { out += c; continue; }
    const e = s[i + 1];
    if (e === '"') { out += '"'; i++; }
    else if (e === '\\') { out += '\\'; i++; }
    else if (e === '/') { out += '/'; i++; }
    else { out += c; }
  }
  return out;
}

function extractAllEscapedJson(text) {
  const out = [];
  let from = 0;
  let misses = 0;
  while (from < text.length) {
    const hit = /[\[{]\s*(?=\\)/.exec(text.slice(from));
    if (!hit) break;
    const start = from + hit.index;
    const end = scanEscapedBlobEnd(text, start);
    if (end < 0) {
      if (++misses > 200) break;
      from = start + 1;
      continue;
    }
    const blob = text.slice(start, end);
    if (blob.indexOf('\\"') > -1) {
      out.push({ json: unescapeJsonBlob(blob), start: start, end: end });
    }
    from = end;
  }
  return out;
}

/* ---------- 外壳剥离：Markdown 代码块 / JSONP / JS 赋值与导出 ---------- */
function unwrapEnvelope(text) {
  const t = text.trim();
  // 0. HTTP 响应头 + 空行 + JSON 正文
  const httpRe = /^HTTP\/[\d.]+\s+\d+[^\n]*\r?\n[\s\S]*?\r?\n\r?\n([\s\S]+)$/;
  const hm = httpRe.exec(t);
  if (hm && /^[\[{"']/.test(hm[1].trim())) {
    return { text: hm[1].trim(), label: '提取 HTTP 响应体中的 JSON' };
  }
  // 1. Markdown 代码块 ```json ... ```（兼容未闭合的截断代码块）
  const fenceRe = /```[a-zA-Z0-9_-]*[ \t]*\r?\n([\s\S]*?)```/;
  const fm = fenceRe.exec(t);
  if (fm && fm[1].trim()) {
    return { text: fm[1].trim(), label: '提取 Markdown 代码块中的 JSON' };
  }
  const openFenceRe = /^```[a-zA-Z0-9_-]*[ \t]*\r?\n([\s\S]+)$/;
  const ofm = openFenceRe.exec(t);
  if (ofm && ofm[1].trim()) {
    return { text: ofm[1].trim(), label: '提取未闭合 Markdown 代码块中的 JSON' };
  }
  // 2. JSONP 回调: callback({...});
  const jsonpRe = /^[A-Za-z_$][\w$.]*\s*\(\s*([\s\S]*?)\s*\)\s*;?\s*$/;
  const jm = jsonpRe.exec(t);
  if (jm && /^[\[{]/.test(jm[1].trim())) {
    return { text: jm[1].trim(), label: '去除 JSONP 回调函数包裹' };
  }
  // 3. JS 声明/导出: const x = {...}; / export default {...}; / module.exports = {...};
  const jsRe = /^(?:export\s+default|module\.exports\s*=|(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=|return)\s+([\s\S]*?)\s*;?\s*$/;
  const jsm = jsRe.exec(t);
  if (jsm && /^[\[{"']/.test(jsm[1].trim())) {
    return { text: jsm[1].trim(), label: '去除 JS 变量声明/导出外壳' };
  }
  return null;
}

/* ---------- 日志前缀 ---------- */
function stripTrailingSeparators(seg) {
  const t = seg.replace(/\s+$/, '');
  const m = /[,;，；]+$/.exec(t);
  if (!m) return { text: t, stripped: '' };
  return { text: t.slice(0, m.index).replace(/\s+$/, ''), stripped: m[0] };
}

function parseJsonSegment(seg) {
  const cut = stripTrailingSeparators(seg);
  const r = tryStrict(cut.text);
  return r.ok ? { value: r.value, trailing: cut.stripped } : null;
}

function findPrefixedJson(text, allowNewlineInPrefix) {
  const scanTo = Math.min(text.length, 400);
  let tries = 0;
  for (let i = 0; i < scanTo && tries < 12; i++) {
    const c = text[i];
    if (c !== '{' && c !== '[') continue;
    tries++;
    if (i === 0) continue;
    const prefix = text.slice(0, i);
    if (prefix.length > 200) return null;
    if (!allowNewlineInPrefix && prefix.indexOf('\n') > -1) return null;
    if (/[{}]/.test(prefix)) return null;
    if (/^["'\u201c\u2018][^"'\u201d\u2019\n]*["'\u201d\u2019]\s*[:：]$/.test(prefix.trim())) return null;
    if (tryStrict(prefix).ok) continue;
    const parsed = parseJsonSegment(text.slice(i));
    if (parsed) return { at: i, prefix: prefix.trim(), parsed: parsed };
  }
  return null;
}

function findPrefixedJsonLenient(text) {
  const scanTo = Math.min(text.length, 240);
  let tries = 0;
  for (let i = 1; i < scanTo && tries < 8; i++) {
    const c = text[i];
    if (c !== '{' && c !== '[') continue;
    tries++;
    const prefix = text.slice(0, i);
    if (prefix.indexOf('\n') > -1 || /[{}]/.test(prefix)) return null;
    if (prefix.indexOf('\"') > -1 || text.slice(i, i + 8).indexOf('\"') > -1) continue;
    if (/^["'\u201c\u2018][^"'\u201d\u2019\n]*["'\u201d\u2019]\s*[:：]$/.test(prefix.trim())) return null;
    if (/^[A-Za-z_$\u4e00-\u9fa5][A-Za-z0-9_$-.\u4e00-\u9fa5]*\s*[:：]$/.test(prefix.trim())) return null;
    try {
      const res = lenientParse(text.slice(i));
      if (res.value && typeof res.value === 'object') {
        return { value: res.value, prefix: prefix.trim(), fixes: res.fixes, at: i };
      }
    } catch (_) { /* continue */ }
  }
  return null;
}

function tryParseAfterPrefix(text) {
  const hit = findPrefixedJson(text, false);
  if (!hit) return null;
  return { value: hit.parsed.value, prefix: hit.prefix, trailing: hit.parsed.trailing, at: hit.at };
}

function tryParseLines(text) {
  const lines = text.split('\n');
  if (lines.length < 2) return null;

  const values = [];
  let prefixed = 0, trailing = 0;
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k];
    if (!line.trim()) continue;

    const direct = parseJsonSegment(line);
    if (direct) {
      values.push(direct.value);
      if (direct.trailing) trailing++;
      continue;
    }

    const hit = findPrefixedJson(line, true);
    if (!hit) return null;
    values.push(hit.parsed.value);
    prefixed++;
    if (hit.parsed.trailing) trailing++;
  }
  if (values.length < 2) return null;
  return { values: values, count: values.length, prefixed: prefixed, trailing: trailing };
}

function parseBlob(json) {
  const r = tryStrict(json);
  if (r.ok) return { value: r.value, fixes: [] };
  try {
    const res = lenientParse(json);
    return { value: res.value, fixes: res.fixes };
  } catch (e) {
    return null;
  }
}

function repairLabelForFragment(frag) {
  const outside = (frag.before + frag.after).trim();
  if (frag.dropped === 0) return '还原被多转义的引号 \\"';
  if (/^["'\s]*$/.test(outside)) return '移除首尾多余的引号';
  return '截取其中的转义 JSON（忽略其余 ' + humanChars(outside.length) + '）';
}

/* ---------- 文本级预处理（保留下标映射） ---------- */
function stripZeroWidth(s, map) {
  if (!/[\u200B-\u200D\uFEFF]/.test(s)) return null;
  const out = [], outMap = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\u200B' || ch === '\u200C' || ch === '\u200D' || ch === '\uFEFF') continue;
    out.push(ch);
    outMap.push(map ? map[i] : i);
  }
  return { text: out.join(''), map: outMap };
}

function stripAnsi(s, map) {
  if (s.indexOf('\x1b[') === -1) return null;
  const out = [], outMap = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\x1b' && s[i + 1] === '[') {
      let k = i + 2;
      while (k < s.length && !/[A-Za-z]/.test(s[k])) k++;
      i = k;
      continue;
    }
    out.push(s[i]);
    outMap.push(map ? map[i] : i);
  }
  return { text: out.join(''), map: outMap };
}

function looksStructurallyEscaped(s) {
  const t = s.trim();
  return /^[\[{]\s*\\"/.test(t) || /^["']?[\[{]\s*\\"/.test(t);
}

function unescapeQuotes(s, map) {
  if (s.indexOf('\\"') === -1) return null;
  const out = [], outMap = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '"') {
      out.push('"');
      outMap.push(map ? map[i] : i);
      i++;
      continue;
    }
    out.push(s[i]);
    outMap.push(map ? map[i] : i);
  }
  return { text: out.join(''), map: outMap };
}

/* ---------- 主入口：分析一段文本 ---------- */
function analyze(input) {
  const rawStr = String(input == null ? '' : input);
  const bomOffset = rawStr.startsWith('\uFEFF') ? 1 : 0;
  const text = bomOffset ? rawStr.slice(1) : rawStr;
  if (!text.trim()) {
    return { ok: false, error: { message: '内容为空，请先粘贴 JSON', pos: 0 }, repairs: [] };
  }

  const applied = [];

  const r = tryStrict(text);
  if (r.ok) {
    const exp = expandInner(r.value);
    if (exp !== null) {
      return { ok: true, value: exp, repairs: [{ name: '内层是转义过的 JSON 字符串，已展开', count: 1 }], source: 'strict' };
    }
    return { ok: true, value: r.value, repairs: [], source: 'strict' };
  }

  let cur = text;
  let indexMap = null;

  function passStrict(value) {
    const exp = expandInner(value);
    const repairs = applied.slice();
    if (exp !== null) {
      repairs.push({ name: '内层是转义过的 JSON 字符串，已展开', count: 1 });
      return { ok: true, value: exp, repairs: repairs, source: 'fix' };
    }
    return { ok: true, value: value, repairs: repairs, source: 'fix' };
  }

  let step = stripZeroWidth(cur, indexMap);
  if (step) {
    cur = step.text;
    indexMap = step.map;
    applied.push({ name: '去除零宽字符/BOM', count: 1 });
    const rr = tryStrict(cur);
    if (rr.ok) return passStrict(rr.value);
  }

  step = stripAnsi(cur, indexMap);
  if (step) {
    cur = step.text;
    indexMap = step.map;
    applied.push({ name: '去除终端 ANSI 颜色码', count: 1 });
    const rr = tryStrict(cur);
    if (rr.ok) return passStrict(rr.value);
  }

  const env = unwrapEnvelope(cur);
  if (env) {
    const envStrict = tryStrict(env.text);
    if (envStrict.ok) {
      const repairs = applied.concat([{ name: env.label, count: 1 }]);
      const exp = expandInner(envStrict.value);
      if (exp !== null) {
        repairs.push({ name: '内层是转义过的 JSON 字符串，已展开', count: 1 });
        return { ok: true, value: exp, repairs: repairs, source: 'envelope' };
      }
      return { ok: true, value: envStrict.value, repairs: repairs, source: 'envelope' };
    }
    try {
      const envLenient = lenientParse(env.text);
      const repairs = applied.concat([{ name: env.label, count: 1 }], envLenient.fixes);
      return { ok: true, value: envLenient.value, repairs: repairs, source: 'envelope' };
    } catch (_) { /* 继续走后续管线 */ }
  }

  const prefixed = tryParseAfterPrefix(cur);
  if (prefixed) {
    const repairs = applied.slice();
    const shown = prefixed.prefix.length > 24 ? prefixed.prefix.slice(0, 24) + '…' : prefixed.prefix;
    let note = '忽略行首的日志前缀「' + shown + '」';
    if (prefixed.trailing) note += '，去掉行尾多余的「' + prefixed.trailing + '」';
    repairs.push({ name: note, count: 1 });
    return { ok: true, value: prefixed.value, repairs: repairs, source: 'prefix' };
  }

  const byLines = tryParseLines(cur);
  if (byLines) {
    const repairs = applied.slice();
    let note = '按行解析日志（' + byLines.count + ' 行）';
    if (byLines.prefixed) note += '，已去掉 ' + byLines.prefixed + ' 行的行首前缀';
    if (byLines.trailing) note += '，另有 ' + byLines.trailing + ' 行去掉行尾多余符号';
    repairs.push({ name: note, count: 1 });
    return { ok: true, value: byLines.values, repairs: repairs, source: 'lines' };
  }

  // 仅当结构本身被转义（如 {\"a\":1}）时先做全局 \" 还原，避免破坏普通未闭合/单引号 JSON 中合法的 \"
  if (looksStructurallyEscaped(cur)) {
    step = unescapeQuotes(cur, indexMap);
    if (step) {
      cur = step.text;
      indexMap = step.map;
      applied.push({ name: '还原被多转义的引号 \\"', count: 1 });
      const rr = tryStrict(cur);
      if (rr.ok) return passStrict(rr.value);
    }
  }

  try {
    const res = lenientParse(cur);
    const exp = expandInner(res.value);
    if (exp !== null) {
      return { ok: true, value: exp, repairs: applied.concat(res.fixes, [{ name: '内层是转义过的 JSON 字符串，已展开', count: 1 }]), source: 'lenient' };
    }
    return { ok: true, value: res.value, repairs: applied.concat(res.fixes), source: 'lenient' };
  } catch (e) {
    // 若刚才没做过 unescapeQuotes，补试一次
    if (!looksStructurallyEscaped(cur) && cur.indexOf('\\"') > -1) {
      const u = unescapeQuotes(cur, indexMap);
      if (u) {
        const rr = tryStrict(u.text);
        if (rr.ok) {
          applied.push({ name: '还原被多转义的引号 \\"', count: 1 });
          return passStrict(rr.value);
        }
        try {
          const res2 = lenientParse(u.text);
          return { ok: true, value: res2.value, repairs: applied.concat([{ name: '还原被多转义的引号 \\"', count: 1 }], res2.fixes), source: 'lenient' };
        } catch (_) { /* 继续走日志内嵌转义提取 */ }
      }
    }

    const prefLenient = findPrefixedJsonLenient(cur);
    if (prefLenient) {
      const shown = prefLenient.prefix.length > 24 ? prefLenient.prefix.slice(0, 24) + '…' : prefLenient.prefix;
      const repairs = applied.concat([{ name: '忽略行首的日志前缀「' + shown + '」', count: 1 }], prefLenient.fixes);
      return { ok: true, value: prefLenient.value, repairs: repairs, source: 'prefix' };
    }

    const frags = extractAllEscapedJson(text);
    if (frags.length) {
      const good = [];
      let skipped = 0;
      for (let k = 0; k < frags.length; k++) {
        const p = parseBlob(frags[k].json);
        if (p) good.push({ frag: frags[k], parsed: p });
        else skipped++;
      }
      if (good.length) {
        const bases = applied.filter(function (a) {
          return a.name.indexOf('还原被多转义的引号') === -1;
        });

        if (good.length > 1) {
          const covered = good.reduce(function (acc, g) { return acc + (g.frag.end - g.frag.start); }, 0);
          const rest = text.length - covered;
          let note = '文本里有 ' + good.length + ' 段转义 JSON，已分别解析';
          if (rest > 0) note += '（忽略其余 ' + humanChars(rest) + '）';
          if (skipped) note += '，另有 ' + skipped + ' 段无法解析已跳过';
          bases.push({ name: note, count: 1 });
          return {
            ok: true,
            value: good[0].parsed.value,
            parts: good.map(function (g) { return { value: g.parsed.value, repairs: g.parsed.fixes }; }),
            repairs: bases,
            source: 'multi'
          };
        }

        const f = good[0].frag;
        bases.push({ name: repairLabelForFragment({
          start: f.start,
          end: f.end,
          dropped: text.length - (f.end - f.start),
          before: text.slice(0, f.start),
          after: text.slice(f.end)
        }), count: 1 });
        return { ok: true, value: good[0].parsed.value, repairs: bases.concat(good[0].parsed.fixes), source: 'extract' };
      }
    }

    const strictInfo = r.error ? String(r.error.message || '') : '';
    let pos = (e && typeof e.pos === 'number') ? e.pos : 0;
    if (indexMap) {
      pos = pos >= indexMap.length ? text.length : indexMap[pos];
    }
    pos += bomOffset;
    return {
      ok: false,
      error: {
        message: e && e.message ? e.message : '解析失败',
        pos: pos,
        strict: strictInfo
      },
      repairs: applied,
      text: cur
    };
  }
}

function hasBareSingleQuote(s) {
  let inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (esc) { esc = false; continue; }
    if (c === '\\') { esc = true; continue; }
    if (c === '"') { inStr = !inStr; continue; }
    if (!inStr && c === "'") return true;
  }
  return false;
}

/* ---------- 转义 / 去转义 ---------- */
function unescapeString(s) {
  const t = s.trim();
  if (t.length > 1 && t.startsWith('"') && t.endsWith('"')) {
    try {
      const v = JSON.parse(t);
      if (typeof v === 'string') return v;
    } catch (e) { /* 交给下面的通用处理 */ }
  }
  return s.replace(/\\(u[0-9a-fA-F]{4}|[\s\S])/g, function (m, g) {
    switch (g[0]) {
      case 'n': return '\n';
      case 'r': return '\r';
      case 't': return '\t';
      case 'b': return '\b';
      case 'f': return '\f';
      case 'u': return String.fromCharCode(parseInt(g.slice(1), 16));
      default: return g[0];
    }
  });
}

function escapeString(s) {
  return JSON.stringify(s);
}

/* __CORE_END__ */
