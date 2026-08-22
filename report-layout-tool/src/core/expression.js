/* =============================================================================
   expression.js — 差し込み変数と計算式
   帳票の文字列に {{ … }} を書くと、データ項目・システム変数・四則演算の結果へ
   置き換わる。eval / Function は使わず、自前の構文解析で評価する（仕様書 25）。

   仕様書 10.3 / 11.3 / 24 に従い、次は「意図的に持たせない」:
     - 平均・最大・最小などの配列集計
     - 合否判定や規格値との比較（条件分岐・比較演算子）
     - 回帰、管理限界、外れ値判定などの解析
   これらは外部側で算出して渡す。ここで行うのは表示のための算術だけ。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var MAX_LENGTH = 2000;
  var MAX_DEPTH = 32;

  /* ---------------------------------------------------------------------------
     システム変数（仕様書 8.1 のページ番号、26.4 の出力日時に対応）
     ------------------------------------------------------------------------ */
  var SYSTEM_VARS = [
    { path: 'system.today', label: '今日の日付', hint: '出力した日（2026-08-22）' },
    { path: 'system.now', label: '現在日時', hint: '出力した日時（2026-08-22T16:40）' },
    { path: 'system.year', label: '年', hint: '2026' },
    { path: 'system.month', label: '月', hint: '8' },
    { path: 'system.day', label: '日', hint: '22' },
    { path: 'system.page', label: '現在ページ', hint: '1' },
    { path: 'system.pages', label: '総ページ数', hint: '2' },
    { path: 'system.templateName', label: '帳票名', hint: 'テンプレートの名前' },
    { path: 'system.templateVersion', label: 'テンプレート版', hint: '1.0' },
    { path: 'system.templateId', label: 'テンプレート ID', hint: 'inspection-report-a4' },
    { path: 'system.dataSource', label: 'データ出典', hint: '読み込み中のデータ名' }
  ];

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function systemVars(ctx) {
    var d = new Date();
    var template = (RLT.store && RLT.store.state.template) || {};
    var data = (RLT.store && RLT.store.state.data) || {};
    var iso = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    return {
      today: iso,
      now: iso + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()),
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
      page: (ctx && ctx.pageIndex ? ctx.pageIndex : 0) + 1,
      pages: (ctx && ctx.pageCount) || 1,
      templateName: template.name || '',
      templateVersion: template.templateVersion || '',
      templateId: template.templateId || '',
      dataSource: data.sourceName || ''
    };
  }

  /** 評価に使う文脈をまとめる */
  function context(ctx) {
    return { data: ctx ? ctx.data : null, system: systemVars(ctx) };
  }

  /* ---------------------------------------------------------------------------
     字句解析
     ------------------------------------------------------------------------ */
  var IDENT_START = /[A-Za-z_$぀-ヿ㐀-鿿]/;
  var IDENT_PART = /[A-Za-z0-9_$぀-ヿ㐀-鿿]/;

  function tokenize(src) {
    var tokens = [];
    var i = 0;
    while (i < src.length) {
      var c = src[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i += 1; continue; }

      if (c >= '0' && c <= '9') {
        var start = i;
        while (i < src.length && /[0-9.]/.test(src[i])) i += 1;
        var text = src.slice(start, i);
        if (!/^\d+(\.\d+)?$/.test(text)) throw new Error('数値として読めません: ' + text);
        tokens.push({ type: 'number', value: parseFloat(text) });
        continue;
      }

      if (c === "'" || c === '"') {
        var quote = c;
        i += 1;
        var buf = '';
        while (i < src.length && src[i] !== quote) { buf += src[i]; i += 1; }
        if (i >= src.length) throw new Error('文字列の閉じ ' + quote + ' がありません');
        i += 1;
        tokens.push({ type: 'string', value: buf });
        continue;
      }

      if (IDENT_START.test(c)) {
        var s2 = i;
        while (i < src.length && (IDENT_PART.test(src[i]) || src[i] === '.' ||
               src[i] === '[' || src[i] === ']')) {
          i += 1;
        }
        tokens.push({ type: 'path', value: src.slice(s2, i) });
        continue;
      }

      if ('+-*/%(),'.indexOf(c) >= 0) {
        tokens.push({ type: c });
        i += 1;
        continue;
      }

      if ('<>=!&|?:'.indexOf(c) >= 0) {
        throw new Error('比較や条件分岐は使えません（合否判定は外部側で行う設計です）: ' + c);
      }
      throw new Error('使えない文字です: ' + c);
    }
    return tokens;
  }

  /* ---------------------------------------------------------------------------
     構文解析（再帰下降）
     ------------------------------------------------------------------------ */
  function parse(tokens) {
    var pos = 0;
    var depth = 0;

    function peek() { return tokens[pos]; }
    function next() { return tokens[pos++]; }
    function expect(type) {
      var t = next();
      if (!t || t.type !== type) throw new Error('「' + type + '」が必要です');
      return t;
    }

    function parseExpr() {
      depth += 1;
      if (depth > MAX_DEPTH) throw new Error('式が複雑すぎます');
      var node = parseTerm();
      while (peek() && (peek().type === '+' || peek().type === '-')) {
        var op = next().type;
        node = { kind: 'binary', op: op, left: node, right: parseTerm() };
      }
      depth -= 1;
      return node;
    }

    function parseTerm() {
      var node = parseUnary();
      while (peek() && (peek().type === '*' || peek().type === '/' || peek().type === '%')) {
        var op = next().type;
        node = { kind: 'binary', op: op, left: node, right: parseUnary() };
      }
      return node;
    }

    function parseUnary() {
      if (peek() && (peek().type === '-' || peek().type === '+')) {
        var op = next().type;
        return { kind: 'unary', op: op, operand: parseUnary() };
      }
      return parsePrimary();
    }

    function parsePrimary() {
      var t = next();
      if (!t) throw new Error('式が途中で終わっています');
      if (t.type === 'number') return { kind: 'number', value: t.value };
      if (t.type === 'string') return { kind: 'string', value: t.value };
      if (t.type === '(') {
        var inner = parseExpr();
        expect(')');
        return inner;
      }
      if (t.type === 'path') {
        if (peek() && peek().type === '(') {
          next();
          var args = [];
          if (peek() && peek().type !== ')') {
            args.push(parseExpr());
            while (peek() && peek().type === ',') { next(); args.push(parseExpr()); }
          }
          expect(')');
          return { kind: 'call', name: t.value, args: args };
        }
        return { kind: 'path', path: t.value };
      }
      throw new Error('式として読めません');
    }

    var ast = parseExpr();
    if (pos < tokens.length) throw new Error('式の後ろに余分な文字があります');
    return ast;
  }

  /* ---------------------------------------------------------------------------
     評価
     ------------------------------------------------------------------------ */
  var FUNCTIONS = {
    round: function (args) {
      var digits = args.length > 1 ? Math.round(toNumber(args[1])) : 0;
      var f = Math.pow(10, util.clamp(digits, 0, 10));
      return Math.round(toNumber(args[0]) * f) / f;
    },
    ceil:  function (args) { return Math.ceil(toNumber(args[0])); },
    floor: function (args) { return Math.floor(toNumber(args[0])); },
    abs:   function (args) { return Math.abs(toNumber(args[0])); },
    sqrt:  function (args) {
      var v = toNumber(args[0]);
      if (v < 0) throw new Error('sqrt に負の数は渡せません');
      return Math.sqrt(v);
    },
    /* 引数として並べた値の中から選ぶ。配列の集計ではない（仕様書 10.3） */
    min: function (args) { return Math.min.apply(null, args.map(toNumber)); },
    max: function (args) { return Math.max.apply(null, args.map(toNumber)); },
    number: function (args) { return toNumber(args[0]); },
    text: function (args) { return args[0] === null || args[0] === undefined ? '' : String(args[0]); }
  };

  var FUNCTION_HELP = [
    { name: 'round(値, 桁)', hint: '小数の丸め' },
    { name: 'abs(値)', hint: '絶対値' },
    { name: 'ceil(値) / floor(値)', hint: '切り上げ・切り捨て' },
    { name: 'sqrt(値)', hint: '平方根' },
    { name: 'min(a, b, …) / max(a, b, …)', hint: '並べた値から選ぶ' },
    { name: 'number(値) / text(値)', hint: '数値・文字列への変換' }
  ];

  function toNumber(value) {
    if (typeof value === 'number') return value;
    if (value === null || value === undefined || value === '') {
      throw new Error('値が空のため計算できません');
    }
    var n = parseFloat(String(value));
    if (!isFinite(n)) throw new Error('数値として扱えません: ' + String(value));
    return n;
  }

  function resolvePath(path, ctx) {
    if (path.indexOf('system.') === 0) {
      var key = path.slice(7);
      if (!Object.prototype.hasOwnProperty.call(ctx.system, key)) {
        throw new Error('システム変数がありません: ' + path);
      }
      return ctx.system[key];
    }
    if (ctx.data === null || ctx.data === undefined) {
      throw new Error('データが読み込まれていません: ' + path);
    }
    var hit = RLT.binding.resolve(ctx.data, path);
    if (!hit.found) throw new Error('参照先がありません: ' + path);
    return hit.value;
  }

  function evalNode(node, ctx) {
    switch (node.kind) {
      case 'number': return node.value;
      case 'string': return node.value;
      case 'path': return resolvePath(node.path, ctx);
      case 'unary': {
        var v = toNumber(evalNode(node.operand, ctx));
        return node.op === '-' ? -v : v;
      }
      case 'binary': {
        var a = evalNode(node.left, ctx);
        var b = evalNode(node.right, ctx);
        if (node.op === '+' && (typeof a === 'string' || typeof b === 'string')) {
          return String(a === null || a === undefined ? '' : a) +
                 String(b === null || b === undefined ? '' : b);
        }
        var x = toNumber(a), y = toNumber(b);
        if (node.op === '+') return x + y;
        if (node.op === '-') return x - y;
        if (node.op === '*') return x * y;
        if (node.op === '/') {
          if (y === 0) throw new Error('0 で割ることはできません');
          return x / y;
        }
        if (node.op === '%') {
          if (y === 0) throw new Error('0 で割ることはできません');
          return x % y;
        }
        throw new Error('未対応の演算子: ' + node.op);
      }
      case 'call': {
        var fn = FUNCTIONS[node.name];
        if (!fn) throw new Error('使えない関数です: ' + node.name + '()');
        if (!node.args.length) throw new Error(node.name + '() には引数が必要です');
        return fn(node.args.map(function (arg) { return evalNode(arg, ctx); }));
      }
      default: throw new Error('式を評価できません');
    }
  }

  /**
   * 式を評価する。
   * @returns {{ok: boolean, value: *, error: string}}
   */
  function evaluate(source, ctx) {
    var text = String(source === null || source === undefined ? '' : source).trim();
    if (!text) return { ok: false, value: undefined, error: '式が空です' };
    if (text.length > MAX_LENGTH) return { ok: false, value: undefined, error: '式が長すぎます' };
    try {
      return { ok: true, value: evalNode(parse(tokenize(text)), ctx), error: '' };
    } catch (err) {
      return { ok: false, value: undefined, error: err.message || String(err) };
    }
  }

  /* ---------------------------------------------------------------------------
     文字列への差し込み  例: 「発行日 {{system.today:YYYY年M月D日}}」
     ------------------------------------------------------------------------ */
  var PLACEHOLDER = /\{\{([^{}]*)\}\}/g;

  /** 書式指定（: の後ろ）を解釈する。日付パターンか、0.00 形式の桁数。 */
  function applySpec(value, spec) {
    if (!spec) return value;
    var trimmed = spec.trim();
    if (/YYYY|MM|DD|HH|mm|ss/.test(trimmed)) {
      var formatted = RLT.binding.formatDate(value, trimmed);
      return formatted === null ? value : formatted;
    }
    var m = trimmed.match(/^(#,##)?0(?:\.(0+))?$/);
    if (m) {
      var n = typeof value === 'number' ? value : parseFloat(String(value));
      if (!isFinite(n)) return value;
      var decimals = m[2] ? m[2].length : 0;
      var text = n.toFixed(decimals);
      if (m[1]) {
        var parts = text.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        text = parts.join('.');
      }
      return text;
    }
    return value;
  }

  function splitSpec(source) {
    /* 文字列リテラルの中のコロンは書式指定として扱わない */
    var depth = 0, inQuote = null;
    for (var i = 0; i < source.length; i += 1) {
      var c = source[i];
      if (inQuote) { if (c === inQuote) inQuote = null; continue; }
      if (c === "'" || c === '"') { inQuote = c; continue; }
      if (c === '(') depth += 1;
      if (c === ')') depth -= 1;
      if (c === ':' && depth === 0) {
        return { expr: source.slice(0, i), spec: source.slice(i + 1) };
      }
    }
    return { expr: source, spec: '' };
  }

  function hasPlaceholder(text) {
    PLACEHOLDER.lastIndex = 0;
    return PLACEHOLDER.test(String(text || ''));
  }

  /**
   * {{ … }} を評価して差し込む。
   * @returns {{text: string, errors: Array<{source: string, message: string}>}}
   */
  function interpolate(source, ctx) {
    var errors = [];
    var text = String(source === null || source === undefined ? '' : source)
      .replace(PLACEHOLDER, function (whole, inner) {
        var parts = splitSpec(inner);
        var result = evaluate(parts.expr, ctx);
        if (!result.ok) {
          errors.push({ source: inner.trim(), message: result.error });
          return whole;                    /* 直せるよう、元の記述を残す */
        }
        var value = applySpec(result.value, parts.spec);
        if (value === null || value === undefined) return '';
        return String(value);
      });
    return { text: text, errors: errors };
  }

  RLT.expression = {
    SYSTEM_VARS: SYSTEM_VARS,
    FUNCTION_HELP: FUNCTION_HELP,
    systemVars: systemVars,
    context: context,
    evaluate: evaluate,
    interpolate: interpolate,
    hasPlaceholder: hasPlaceholder,
    applySpec: applySpec
  };
})(window.RLT);
