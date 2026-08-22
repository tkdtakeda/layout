/* =============================================================================
   element.js — 帳票部品モデル（仕様書 8・9・10・11）
   描画ライブラリ固有のオブジェクトを持たず、純粋なデータとして保持する。
   将来の入力モード（displayMode / input）を足せる構造にしておく。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;

  /** 重なりモード（仕様書 13） */
  var OVERLAP_MODES = {
    allow:      { label: '許可',   hint: 'レイヤー順に従って重ねられます' },
    warn:       { label: '警告',   hint: '重ねられますが、重複箇所を警告します' },
    deny:       { label: '禁止',   hint: '他の部品と重なる移動・リサイズを止めます' },
    background: { label: '背景',   hint: '常に背面として扱い、重なり判定から外します' }
  };

  /** 部品種別の定義。追加しやすいよう、既定値をここへ集約する。 */
  var TYPES = {
    'text': {
      label: '固定テキスト', icon: 'text', group: 'basic',
      hint: 'タイトル・項目名・注記・単位',
      defaultSize: { widthMm: 50, heightMm: 8 },
      create: function () { return { text: 'テキスト' }; }
    },
    'data-field': {
      label: 'データ欄', icon: 'data-field', group: 'basic',
      hint: '外部データの値を表示する', bindable: 'value',
      defaultSize: { widthMm: 50, heightMm: 8 },
      create: function () {
        return {
          /* 値の取得元。'binding' はデータ項目、'expression' は計算式（仕様書 9.1 の拡張） */
          source: 'binding',
          binding: '',
          expression: '',
          format: { decimals: null, dateFormat: 'YYYY/MM/DD', unit: '', emptyText: '-', prefix: '' }
        };
      }
    },
    'box': {
      label: '枠', icon: 'box', group: 'basic',
      hint: '値・備考・承認欄などの囲み',
      defaultSize: { widthMm: 60, heightMm: 25 },
      create: function () { return {}; },
      styleOverrides: { borderWidthMm: 0.3, borderColor: '#333333' }
    },
    'line': {
      label: '線', icon: 'line', group: 'basic',
      hint: '罫線・区切り線',
      defaultSize: { widthMm: 60, heightMm: 3 },
      create: function () { return { line: { orientation: 'h', thicknessMm: 0.3, color: '#333333', style: 'solid' } }; }
    },
    'table': {
      label: '表', icon: 'table', group: 'data',
      hint: '配列データの一覧表示', bindable: 'array',
      defaultSize: { widthMm: 120, heightMm: 45 },
      create: function () {
        return {
          binding: '',
          table: {
            columns: [],
            headerRepeat: true,
            maxRows: 20,
            rowHeightMm: 7,
            emptyText: 'データがありません',
            showHeader: true,
            /* 罫線 */
            borderWidthMm: 0.2,
            borderColor: '#5b6b7b',
            borderStyle: 'solid',
            radiusMm: 0,
            /* 塗りつぶし */
            headerBackground: '#eff4f9',
            headerColor: '',
            cellBackground: '',
            stripeBackground: '',
            cellPaddingMm: 0.6
          }
        };
      }
    },
    'image': {
      label: '画像', icon: 'image', group: 'data',
      hint: '写真・ロゴ・外部生成グラフ・ヒートマップ', bindable: 'image',
      defaultSize: { widthMm: 80, heightMm: 55 },
      create: function () {
        return { binding: '', image: { fit: 'contain', preserveAspectRatio: true, alt: '', src: '' } };
      }
    },
    'chart': {
      label: 'グラフ', icon: 'chart', group: 'data',
      hint: '配列データの簡易可視化', bindable: 'chart',
      defaultSize: { widthMm: 90, heightMm: 60 },
      create: function () {
        return {
          binding: '',
          chart: {
            kind: 'line', showLegend: true, showGrid: true,
            xLabel: '', yLabel: '', showPoints: true,
            /* 系列ごとの色。空のときはトークンの既定色を使う。
               外部データが series.color を持つ場合はそちらを優先する（仕様書 11.3） */
            seriesColors: [],
            gridColor: '', axisColor: ''
          }
        };
      }
    },
    'page-number': {
      label: 'ページ番号', icon: 'page-number', group: 'basic',
      hint: '現在ページ / 総ページ数',
      defaultSize: { widthMm: 30, heightMm: 6 },
      create: function () { return { pageNumber: { format: '{page} / {pages}' } }; },
      styleOverrides: { align: 'center', fontSizePt: 8 }
    }
  };

  /** 既定の書式。生の値はここだけに置き、部品側は必ずこれを継承する。 */
  function defaultStyle() {
    return {
      fontSizePt: 9,
      fontFamily: 'gothic',
      bold: false,
      italic: false,
      color: '#1d2836',
      background: '',
      align: 'left',
      valign: 'middle',
      borderWidthMm: 0,
      borderColor: '#5b6b7b',
      borderStyle: 'solid',
      radiusMm: 0,
      paddingMm: 1,
      wrap: true,
      ellipsis: false,
      lineHeight: 1.35,
      letterSpacingPt: 0,
      paragraphSpacingMm: 0
    };
  }

  /**
   * 部品を生成する。
   * @param {string} type   TYPES のキー
   * @param {object} [init] xMm / yMm / widthMm / heightMm / name などの上書き
   */
  function createElement(type, init) {
    var def = TYPES[type];
    if (!def) throw new Error('未対応の部品種別: ' + type);
    init = init || {};

    var element = {
      id: util.uid(type),
      type: type,
      name: init.name || def.label,
      xMm: util.roundMm(init.xMm !== undefined ? init.xMm : 10),
      yMm: util.roundMm(init.yMm !== undefined ? init.yMm : 10),
      widthMm: util.roundMm(init.widthMm !== undefined ? init.widthMm : def.defaultSize.widthMm),
      heightMm: util.roundMm(init.heightMm !== undefined ? init.heightMm : def.defaultSize.heightMm),
      locked: false,
      hidden: false,
      groupId: null,
      overlap: type === 'box' ? 'background' : 'allow',
      /* 将来の入力モード拡張用（仕様書 23）。初期実装では display 固定。 */
      displayMode: 'display',
      style: Object.assign(defaultStyle(), def.styleOverrides || {}, init.style || {})
    };

    Object.assign(element, def.create());
    /* 種別固有の初期値を呼び出し側が上書きできるようにする */
    ['text', 'binding', 'source', 'expression', 'format', 'table', 'image', 'chart',
     'line', 'pageNumber', 'overlap', 'locked', 'hidden', 'groupId'].forEach(function (key) {
      if (init[key] !== undefined) {
        if (element[key] && typeof element[key] === 'object' && !Array.isArray(element[key]) &&
            typeof init[key] === 'object' && !Array.isArray(init[key])) {
          element[key] = Object.assign({}, element[key], init[key]);
        } else {
          element[key] = util.deepClone(init[key]);
        }
      }
    });

    return element;
  }

  /** 読込時に欠けている項目を既定値で補い、以降の描画を安全にする */
  function normalizeElement(raw) {
    if (!raw || !TYPES[raw.type]) return null;
    var base = createElement(raw.type, {});
    var element = Object.assign(base, raw);
    element.id = raw.id || base.id;
    element.style = Object.assign(defaultStyle(), TYPES[raw.type].styleOverrides || {}, raw.style || {});
    ['xMm', 'yMm', 'widthMm', 'heightMm'].forEach(function (key) {
      var n = util.numberOrNull(element[key]);
      element[key] = util.roundMm(n === null ? base[key] : n);
    });
    element.widthMm = Math.max(MIN_SIZE_MM, element.widthMm);
    element.heightMm = Math.max(MIN_SIZE_MM, element.heightMm);
    if (!OVERLAP_MODES[element.overlap]) element.overlap = 'allow';
    if (raw.table) element.table = Object.assign(base.table || {}, raw.table);
    if (raw.chart) element.chart = Object.assign(base.chart || {}, raw.chart);
    if (raw.image) element.image = Object.assign(base.image || {}, raw.image);
    if (raw.line) element.line = Object.assign(base.line || {}, raw.line);
    if (raw.format) element.format = Object.assign(base.format || {}, raw.format);
    return element;
  }

  var MIN_SIZE_MM = 2;

  /** 選択枠や影を含む見た目の境界と、干渉判定に使う配置境界を分離する（仕様書 13） */
  function layoutBounds(element) {
    return {
      x: element.xMm, y: element.yMm,
      w: element.widthMm, h: element.heightMm,
      right: element.xMm + element.widthMm,
      bottom: element.yMm + element.heightMm
    };
  }

  function typeLabel(type) {
    return (TYPES[type] || {}).label || type;
  }

  function typeIcon(type) {
    return (TYPES[type] || {}).icon || 'box';
  }

  function isBindable(element) {
    return !!(TYPES[element.type] || {}).bindable;
  }

  function bindingKind(element) {
    return (TYPES[element.type] || {}).bindable || null;
  }

  RLT.model = RLT.model || {};
  RLT.model.TYPES = TYPES;
  RLT.model.OVERLAP_MODES = OVERLAP_MODES;
  RLT.model.MIN_SIZE_MM = MIN_SIZE_MM;
  RLT.model.defaultStyle = defaultStyle;
  RLT.model.createElement = createElement;
  RLT.model.normalizeElement = normalizeElement;
  RLT.model.layoutBounds = layoutBounds;
  RLT.model.typeLabel = typeLabel;
  RLT.model.typeIcon = typeIcon;
  RLT.model.isBindable = isBindable;
  RLT.model.bindingKind = bindingKind;
})(window.RLT);
