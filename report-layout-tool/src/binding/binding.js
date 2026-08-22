/* =============================================================================
   binding.js — データ割り当て（仕様書 9・16）
   帳票側は値を判定して色を決めない。表示指定が外部データにある場合のみ反映する。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;

  /* ---------------------------------------------------------------------------
     パス解決  例: data.lot.lotNo / tables.measurements[0].value
     ------------------------------------------------------------------------ */
  function parsePath(path) {
    if (!path) return [];
    var keys = [];
    String(path).split('.').forEach(function (chunk) {
      if (!chunk) return;
      var re = /([^[\]]+)|\[(\d+)\]/g;
      var m;
      while ((m = re.exec(chunk)) !== null) {
        keys.push(m[1] !== undefined ? m[1] : parseInt(m[2], 10));
      }
    });
    return keys;
  }

  /**
   * @returns {{found: boolean, value: *}} found=false は「参照先が存在しない」
   */
  function resolve(root, path) {
    if (!path) return { found: false, value: undefined };
    if (root === null || root === undefined) return { found: false, value: undefined };
    var keys = parsePath(path);
    var current = root;
    for (var i = 0; i < keys.length; i += 1) {
      if (current === null || current === undefined) return { found: false, value: undefined };
      if (typeof current !== 'object') return { found: false, value: undefined };
      var key = keys[i];
      if (Array.isArray(current)) {
        if (typeof key !== 'number' || key < 0 || key >= current.length) {
          return { found: false, value: undefined };
        }
      } else if (!Object.prototype.hasOwnProperty.call(current, key)) {
        return { found: false, value: undefined };
      }
      current = current[key];
    }
    return { found: true, value: current };
  }

  /* ---------------------------------------------------------------------------
     割り当て状態（アイコン＋文字＋色で表示するための素）
     ------------------------------------------------------------------------ */
  var STATES = {
    unbound: { label: '未割り当て', icon: 'warning', tone: 'warn',
               reason: 'データ項目がまだ割り当てられていません' },
    missing: { label: '参照先が見つかりません', icon: 'error', tone: 'danger',
               reason: '読み込み中のデータに、このパスがありません' },
    nodata:  { label: 'データ未読込', icon: 'info', tone: 'muted',
               reason: 'サンプルデータまたは実データを読み込むと値が表示されます' },
    empty:   { label: '値が空です', icon: 'info', tone: 'muted',
               reason: '参照先はありますが、値が空です' },
    bound:   { label: '割り当て済み', icon: 'check-circle', tone: 'ok',
               reason: '' },
    expression: { label: '計算式', icon: 'sliders', tone: 'info',
               reason: '式の計算結果を表示します（データ項目の割り当ては使いません）' }
  };

  function bindingState(element, dataRoot) {
    if (!RLT.model.isBindable(element)) return null;
    /* 計算式モードは、データ項目の割り当てを持たないのが正しい状態 */
    if (element.source === 'expression') return 'expression';
    if (!element.binding) return 'unbound';
    if (dataRoot === null || dataRoot === undefined) return 'nodata';
    var hit = resolve(dataRoot, element.binding);
    if (!hit.found) return 'missing';
    if (hit.value === null || hit.value === '' ||
        (Array.isArray(hit.value) && hit.value.length === 0)) return 'empty';
    return 'bound';
  }

  /* ---------------------------------------------------------------------------
     表示書式（仕様書 9.2）
     ------------------------------------------------------------------------ */
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function formatDate(value, pattern) {
    var d = value instanceof Date ? value : new Date(String(value));
    if (isNaN(d.getTime())) return null;
    var map = {
      YYYY: String(d.getFullYear()),
      MM: pad2(d.getMonth() + 1),
      M: String(d.getMonth() + 1),
      DD: pad2(d.getDate()),
      D: String(d.getDate()),
      HH: pad2(d.getHours()),
      mm: pad2(d.getMinutes()),
      ss: pad2(d.getSeconds())
    };
    return String(pattern || 'YYYY/MM/DD').replace(/YYYY|MM|DD|HH|mm|ss|M|D/g, function (t) {
      return map[t];
    });
  }

  var ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2})?/;

  /**
   * データフィールドの表示文字列を作る。
   * @returns {{text: string, isEmpty: boolean}}
   */
  function formatValue(value, format) {
    format = format || {};
    var emptyText = format.emptyText === undefined ? '-' : format.emptyText;

    if (value === null || value === undefined || value === '') {
      return { text: emptyText, isEmpty: true };
    }
    if (typeof value === 'boolean') {
      return { text: value ? 'はい' : 'いいえ', isEmpty: false };
    }

    var text;
    if (typeof value === 'number') {
      text = (format.decimals === null || format.decimals === undefined)
        ? String(value)
        : value.toFixed(format.decimals);
    } else if (typeof value === 'object') {
      text = Array.isArray(value) ? '（配列 ' + value.length + ' 件）' : '（オブジェクト）';
    } else {
      text = String(value);
      if (format.dateFormat && ISO_DATE.test(text)) {
        var formatted = formatDate(text, format.dateFormat);
        if (formatted) text = formatted;
      } else if (format.decimals !== null && format.decimals !== undefined) {
        var n = parseFloat(text);
        if (isFinite(n)) text = n.toFixed(format.decimals);
      }
    }

    /* 数値には必ず単位を付ける（基本設計 ルール6） */
    if (format.prefix) text = format.prefix + text;
    if (format.unit) text = text + ' ' + format.unit;
    return { text: text, isEmpty: false };
  }

  /* ---------------------------------------------------------------------------
     データ項目ツリー（仕様書 16.3）
     ------------------------------------------------------------------------ */
  function valueKind(value) {
    if (value === null || value === undefined) return 'null';
    if (Array.isArray(value)) return 'array';
    if (typeof value === 'object') return 'object';
    if (typeof value === 'number') return 'number';
    if (typeof value === 'boolean') return 'boolean';
    if (typeof value === 'string' && /^data:image\//.test(value)) return 'image';
    return 'string';
  }

  var KIND_LABEL = {
    array: '配列', object: '階層', number: '数値', boolean: '真偽',
    string: '文字', image: '画像', null: '空'
  };

  function previewText(value) {
    var kind = valueKind(value);
    if (kind === 'array') return value.length + ' 件';
    if (kind === 'object') return Object.keys(value).length + ' 項目';
    if (kind === 'image') return '画像データ';
    if (kind === 'null') return '（空）';
    var text = String(value);
    return text.length > 28 ? text.slice(0, 27) + '…' : text;
  }

  /**
   * データを木構造へ展開する。配列は「先頭要素の形」を代表として見せる。
   * @returns {Array} ノード配列 {path, key, kind, value, children}
   */
  function buildTree(root) {
    if (root === null || root === undefined || typeof root !== 'object') return [];
    return Object.keys(root).map(function (key) {
      return buildNode(key, root[key], key);
    });
  }

  function buildNode(key, value, path) {
    var kind = valueKind(value);
    var node = { key: String(key), path: path, kind: kind, value: value, children: [] };
    if (kind === 'object') {
      node.children = Object.keys(value).map(function (k) {
        return buildNode(k, value[k], path + '.' + k);
      });
    } else if (kind === 'array' && value.length && typeof value[0] === 'object' && value[0] !== null) {
      /* 配列は表・グラフの割り当て先そのものなので、代表要素の列だけ見せる */
      node.children = Object.keys(value[0]).map(function (k) {
        return buildNode(k, value[0][k], path + '[0].' + k);
      });
      node.sampleRow = value[0];
    }
    return node;
  }

  /** 配列データから表の列定義を推定する（仕様書 10.2 の初期値づくり） */
  function inferColumns(rows, widthMm) {
    if (!Array.isArray(rows) || !rows.length || typeof rows[0] !== 'object' || rows[0] === null) {
      return [];
    }
    var keys = Object.keys(rows[0]);
    var each = keys.length ? util.roundMm((widthMm || 120) / keys.length) : 0;
    return keys.map(function (key) {
      var sample = rows[0][key];
      return {
        key: key,
        label: key,
        widthMm: each,
        align: typeof sample === 'number' ? 'right' : 'left'
      };
    });
  }

  /** グラフ用データの形を検査する（仕様書 11） */
  function normalizeChartData(value) {
    if (!value || typeof value !== 'object') return null;
    if (Array.isArray(value)) return null;
    var labels = Array.isArray(value.labels) ? value.labels : null;
    var series = Array.isArray(value.series) ? value.series.filter(function (s) {
      return s && Array.isArray(s.values);
    }) : null;
    if (!series || !series.length) return null;
    return {
      labels: labels || series[0].values.map(function (_, i) { return String(i + 1); }),
      series: series,
      refLines: Array.isArray(value.refLines) ? value.refLines : [],
      unit: value.unit || ''
    };
  }

  RLT.binding = {
    parsePath: parsePath,
    resolve: resolve,
    STATES: STATES,
    bindingState: bindingState,
    formatValue: formatValue,
    formatDate: formatDate,
    valueKind: valueKind,
    KIND_LABEL: KIND_LABEL,
    previewText: previewText,
    buildTree: buildTree,
    inferColumns: inferColumns,
    normalizeChartData: normalizeChartData
  };
})(window.RLT);
