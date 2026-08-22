/* =============================================================================
   rlt.js — 名前空間と共通ユーティリティ
   ビルド不要で動くよう、モジュールではなく単一のグローバル名前空間に載せる。
   ========================================================================== */
window.RLT = window.RLT || {};

(function (RLT) {
  'use strict';

  /* ---------------------------------------------------------------------------
     ID / クローン
     ------------------------------------------------------------------------ */
  var idCounter = 0;

  function uid(prefix) {
    idCounter += 1;
    return (prefix || 'id') + '-' +
      Date.now().toString(36).slice(-5) +
      idCounter.toString(36) +
      Math.floor(Math.random() * 1296).toString(36);
  }

  function deepClone(value) {
    if (value === null || typeof value !== 'object') return value;
    if (typeof structuredClone === 'function') {
      try { return structuredClone(value); } catch (e) { /* 後段の実装にフォールバック */ }
    }
    return JSON.parse(JSON.stringify(value));
  }

  /* ---------------------------------------------------------------------------
     数値
     ------------------------------------------------------------------------ */
  function clamp(value, min, max) {
    return value < min ? min : (value > max ? max : value);
  }

  /** 表示・保存用に mm を 0.1mm 単位へ丸める（浮動小数の誤差を残さない） */
  function roundMm(value) {
    return Math.round(value * 10) / 10;
  }

  function round(value, digits) {
    var f = Math.pow(10, digits || 0);
    return Math.round(value * f) / f;
  }

  /** 数値には必ず単位を添える（基本設計 ルール6） */
  function mm(value) {
    return roundMm(value).toFixed(1) + ' mm';
  }

  function numberOrNull(value) {
    var n = parseFloat(value);
    return isFinite(n) ? n : null;
  }

  /* ---------------------------------------------------------------------------
     文字列
     ------------------------------------------------------------------------ */
  /** HTML へ未検証文字列を直接挿入しない（仕様書 25） */
  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** 件数はこちらで数えて文言に入れる（基本設計 ルール2） */
  function counted(count, unit) {
    return count + ' ' + (unit || '件');
  }

  /* ---------------------------------------------------------------------------
     DOM
     ------------------------------------------------------------------------ */
  function el(tag, props, children) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (key) {
        var value = props[key];
        if (value === null || value === undefined || value === false) return;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'html') node.innerHTML = value;
        else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
        else if (key.slice(0, 2) === 'on' && typeof value === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (key === 'dataset') {
          Object.keys(value).forEach(function (d) { node.dataset[d] = value[d]; });
        } else if (value === true) node.setAttribute(key, '');
        else node.setAttribute(key, value);
      });
    }
    append(node, children);
    return node;
  }

  function append(parent, children) {
    if (children === null || children === undefined) return parent;
    if (Array.isArray(children)) {
      children.forEach(function (child) { append(parent, child); });
      return parent;
    }
    if (children instanceof Node) parent.appendChild(children);
    else parent.appendChild(document.createTextNode(String(children)));
    return parent;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  function qs(selector, root) { return (root || document).querySelector(selector); }
  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments, self = this;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { timer = null; fn.apply(self, args); }, wait);
    };
  }

  /** CSS カスタムプロパティを読む（描画側も生の色を書かず、トークンを参照する） */
  function token(name, fallback) {
    var value = getComputedStyle(document.documentElement).getPropertyValue(name);
    value = (value || '').trim();
    return value || fallback || '';
  }

  /* ---------------------------------------------------------------------------
     ファイル
     ------------------------------------------------------------------------ */
  function downloadJson(filename, data) {
    var text = JSON.stringify(data, null, 2);
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function pickFile(accept, onLoad, onError) {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          onLoad(JSON.parse(String(reader.result)), file.name);
        } catch (err) {
          if (onError) onError(err, file.name);
        }
      };
      reader.onerror = function () { if (onError) onError(reader.error, file.name); };
      reader.readAsText(file, 'utf-8');
    });
    input.click();
  }

  /* ---------------------------------------------------------------------------
     ローカル保存（ブラウザ内一時保存。仕様書 19.1）
     ------------------------------------------------------------------------ */
  var storage = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    },
    remove: function (key) {
      try { window.localStorage.removeItem(key); return true; } catch (e) { return false; }
    }
  };

  /* ---------------------------------------------------------------------------
     日時
     ------------------------------------------------------------------------ */
  function nowText() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function dateStamp() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
           p(d.getHours()) + p(d.getMinutes());
  }

  RLT.util = {
    uid: uid, deepClone: deepClone, clamp: clamp, round: round, roundMm: roundMm,
    mm: mm, numberOrNull: numberOrNull, escapeHtml: escapeHtml, counted: counted,
    el: el, append: append, clear: clear, qs: qs, qsa: qsa, debounce: debounce,
    token: token, downloadJson: downloadJson, pickFile: pickFile,
    storage: storage, nowText: nowText, dateStamp: dateStamp
  };
})(window.RLT);
