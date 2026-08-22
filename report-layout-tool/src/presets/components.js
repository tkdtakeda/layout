/* =============================================================================
   components.js — 部品プリセット（仕様書 15.2）
   複数部品の相対位置・サイズ・書式・データ割り当てをまとめて保存する。
   帳票へ配置した時点で独立コピーになり、元プリセットの変更は波及しない（15.4）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var USER_KEY = 'rlt.componentPresets.v1';

  /* 相対座標（左上を 0,0 とする mm）で定義する */
  function label(text, x, y, w, h, extra) {
    return Object.assign({
      type: 'text', text: text, xMm: x, yMm: y, widthMm: w, heightMm: h,
      style: { fontSizePt: 8, color: '#47566a', paddingMm: 0.5, valign: 'middle' }
    }, extra || {});
  }

  function field(binding, x, y, w, h, extra) {
    return Object.assign({
      type: 'data-field', binding: binding, xMm: x, yMm: y, widthMm: w, heightMm: h,
      style: { fontSizePt: 9, paddingMm: 0.5, valign: 'middle' }
    }, extra || {});
  }

  function frame(x, y, w, h, extra) {
    return Object.assign({
      type: 'box', xMm: x, yMm: y, widthMm: w, heightMm: h, overlap: 'background',
      style: { borderWidthMm: 0.3, borderColor: '#5b6b7b' }
    }, extra || {});
  }

  var BUILT_IN = [
    {
      id: 'preset-lot-info', name: 'ロット情報枠', note: '枠＋項目名 4 行＋データ欄 4 行',
      widthMm: 92, heightMm: 34,
      elements: [
        frame(0, 0, 92, 34, { name: 'ロット情報枠' }),
        label('ロット No.', 3, 3, 22, 6),
        label('材質', 3, 10, 22, 6),
        label('供給元', 3, 17, 22, 6),
        label('受入日', 3, 24, 22, 6),
        field('data.lot.lotNo', 27, 3, 62, 6, { name: 'ロットNo.', style: { fontSizePt: 9, bold: true, paddingMm: 0.5 } }),
        field('data.lot.material', 27, 10, 62, 6, { name: '材質' }),
        field('data.lot.supplier', 27, 17, 62, 6, { name: '供給元' }),
        field('data.lot.receivedAt', 27, 24, 62, 6, { name: '受入日', format: { dateFormat: 'YYYY/MM/DD' } })
      ]
    },
    {
      id: 'preset-dimension', name: '材質・設計寸法枠', note: '設計値と実測値を並べる',
      widthMm: 92, heightMm: 26,
      elements: [
        frame(0, 0, 92, 26, { name: '寸法枠' }),
        label('材質', 3, 3, 22, 6),
        label('設計寸法', 3, 10, 22, 6),
        label('実測寸法', 3, 17, 22, 6),
        field('data.lot.material', 27, 3, 62, 6, { name: '材質' }),
        field('data.dimensions.nominalThickness', 27, 10, 40, 6,
          { name: '設計寸法', format: { decimals: 2, unit: 'mm' } }),
        field('data.dimensions.tolerance', 69, 10, 20, 6,
          { name: '公差', format: { prefix: '公差 ' }, style: { fontSizePt: 8, color: '#47566a', paddingMm: 0.5 } }),
        field('data.dimensions.measuredThickness', 27, 17, 40, 6,
          { name: '実測寸法', format: { decimals: 2, unit: 'mm' }, style: { fontSizePt: 9, bold: true, paddingMm: 0.5 } })
      ]
    },
    {
      id: 'preset-condition', name: '測定条件欄', note: '装置・温度・湿度・検査員',
      widthMm: 92, heightMm: 34,
      elements: [
        frame(0, 0, 92, 34, { name: '測定条件枠' }),
        label('測定装置', 3, 3, 22, 6),
        label('温度', 3, 10, 22, 6),
        label('湿度', 3, 17, 22, 6),
        label('検査員', 3, 24, 22, 6),
        field('data.condition.device', 27, 3, 62, 6, { name: '測定装置' }),
        field('data.condition.temperatureC', 27, 10, 62, 6,
          { name: '温度', format: { decimals: 1, unit: '℃' } }),
        field('data.condition.humidityPct', 27, 17, 62, 6,
          { name: '湿度', format: { decimals: 0, unit: '%RH' } }),
        field('data.condition.inspector', 27, 24, 62, 6, { name: '検査員' })
      ]
    },
    {
      id: 'preset-measure-table', name: '測定値一覧表', note: '見出し＋表（列定義つき）',
      widthMm: 110, heightMm: 62,
      elements: [
        Object.assign(label('測定結果', 0, 0, 60, 7), {
          name: '測定結果 見出し',
          style: { fontSizePt: 11, bold: true, color: '#14314a', paddingMm: 0.5, valign: 'middle' }
        }),
        {
          type: 'table', name: '測定値一覧', binding: 'tables.measurements',
          xMm: 0, yMm: 8, widthMm: 110, heightMm: 54,
          style: { fontSizePt: 8, paddingMm: 0 },
          table: {
            columns: [
              { key: 'position', label: '測定位置', widthMm: 30, align: 'left' },
              { key: 'nominal', label: '設計値', widthMm: 26, align: 'right', decimals: 2, unit: 'mm' },
              { key: 'measured', label: '実測値', widthMm: 26, align: 'right', decimals: 2, unit: 'mm' },
              { key: 'status', label: '判定', widthMm: 28, align: 'center' }
            ],
            showHeader: true, headerRepeat: true, maxRows: 12, rowHeightMm: 6.5,
            emptyText: '測定データがありません'
          }
        }
      ]
    },
    {
      id: 'preset-chart-area', name: 'グラフ表示欄', note: '見出し＋簡易グラフ',
      widthMm: 76, heightMm: 62,
      elements: [
        Object.assign(label('板厚分布', 0, 0, 60, 7), {
          name: 'グラフ 見出し',
          style: { fontSizePt: 11, bold: true, color: '#14314a', paddingMm: 0.5, valign: 'middle' }
        }),
        {
          type: 'chart', name: '板厚グラフ', binding: 'charts.thickness',
          xMm: 0, yMm: 8, widthMm: 76, heightMm: 54,
          style: { borderWidthMm: 0.2, borderColor: '#d5dde6', paddingMm: 1 },
          chart: { kind: 'line', showLegend: true, showGrid: true, yLabel: '', showPoints: true }
        }
      ]
    },
    {
      id: 'preset-judgement', name: '総合判定欄', note: '判定値＋根拠（規則ID・版・日時）',
      widthMm: 76, heightMm: 46,
      elements: [
        frame(0, 0, 76, 46, { name: '総合判定枠', style: { borderWidthMm: 0.5, borderColor: '#1d2836' } }),
        Object.assign(label('総合判定', 0, 2, 76, 6), {
          name: '総合判定 見出し',
          style: { fontSizePt: 9, bold: true, align: 'center', color: '#47566a', paddingMm: 0.5 }
        }),
        field('data.judgement.status', 3, 9, 70, 14, {
          name: '判定結果',
          style: { fontSizePt: 20, bold: true, align: 'center', valign: 'middle', paddingMm: 0.5 }
        }),
        field('data.judgement.message', 3, 24, 70, 6, {
          name: '判定メッセージ',
          style: { fontSizePt: 9, align: 'center', paddingMm: 0.5 }
        }),
        /* 判定結果には根拠を併記する（基本設計 ルール6） */
        field('data.judgement.ruleId', 3, 31, 70, 4, {
          name: '判定規則 ID', format: { prefix: '判定規則 ' },
          style: { fontSizePt: 6, align: 'center', color: '#667586', paddingMm: 0.3 }
        }),
        field('data.judgement.ruleVersion', 3, 35, 70, 4, {
          name: '判定規則 版', format: { prefix: '規則版 ' },
          style: { fontSizePt: 6, align: 'center', color: '#667586', paddingMm: 0.3 }
        }),
        field('data.judgement.judgedAt', 3, 39, 70, 4, {
          name: '判定日時', format: { prefix: '判定日時 ', dateFormat: 'YYYY/MM/DD HH:mm' },
          style: { fontSizePt: 6, align: 'center', color: '#667586', paddingMm: 0.3 }
        })
      ]
    },
    {
      id: 'preset-remarks', name: '備考欄', note: '枠＋見出し＋折り返し表示',
      widthMm: 190, heightMm: 20,
      elements: [
        frame(0, 0, 190, 20, { name: '備考枠' }),
        Object.assign(label('備考', 3, 1.5, 20, 5), {
          style: { fontSizePt: 8, bold: true, color: '#47566a', paddingMm: 0.5 }
        }),
        field('data.remarks', 3, 7, 184, 11, {
          name: '備考',
          style: { fontSizePt: 8, valign: 'top', paddingMm: 0.5, lineHeight: 1.5 }
        })
      ]
    },
    {
      id: 'preset-approval', name: '作成・確認・承認欄', note: '押印欄 3 列',
      widthMm: 90, heightMm: 22,
      elements: [
        frame(0, 0, 30, 22, { name: '作成欄' }),
        frame(30, 0, 30, 22, { name: '確認欄' }),
        frame(60, 0, 30, 22, { name: '承認欄' }),
        Object.assign(label('作成', 0, 0.5, 30, 5), { style: { fontSizePt: 7, align: 'center', color: '#47566a', paddingMm: 0.3 } }),
        Object.assign(label('確認', 30, 0.5, 30, 5), { style: { fontSizePt: 7, align: 'center', color: '#47566a', paddingMm: 0.3 } }),
        Object.assign(label('承認', 60, 0.5, 30, 5), { style: { fontSizePt: 7, align: 'center', color: '#47566a', paddingMm: 0.3 } })
      ]
    },
    {
      id: 'preset-title-header', name: 'タイトルヘッダー', note: 'タイトル＋帳票番号＋発行日＋区切り線',
      widthMm: 190, heightMm: 28,
      elements: [
        {
          type: 'text', name: '帳票タイトル', text: '検査成績書',
          xMm: 0, yMm: 0, widthMm: 190, heightMm: 12,
          style: { fontSizePt: 18, bold: true, align: 'center', valign: 'middle', color: '#14314a' }
        },
        field('data.header.reportNo', 130, 14, 60, 5, {
          name: '帳票番号', format: { prefix: '帳票番号 ' },
          style: { fontSizePt: 8, align: 'right', paddingMm: 0.3 }
        }),
        field('data.header.issuedAt', 130, 19, 60, 5, {
          name: '発行日', format: { prefix: '発行日 ', dateFormat: 'YYYY/MM/DD' },
          style: { fontSizePt: 8, align: 'right', paddingMm: 0.3 }
        }),
        {
          type: 'line', name: 'ヘッダー区切り線',
          xMm: 0, yMm: 26, widthMm: 190, heightMm: 2,
          line: { orientation: 'h', thicknessMm: 0.4, color: '#2c608e', style: 'solid' }
        }
      ]
    },
    {
      id: 'preset-diff', name: '差分欄（計算式）', note: '実測値 − 設計値 を計算して表示',
      widthMm: 92, heightMm: 20,
      elements: [
        frame(0, 0, 92, 20, { name: '差分枠' }),
        label('設計値との差', 3, 2, 40, 6),
        Object.assign(field('', 3, 9, 86, 8, {
          name: '差分（計算式）',
          format: { decimals: 2, unit: 'mm', emptyText: '-' },
          style: { fontSizePt: 12, bold: true, align: 'center', paddingMm: 0.5 }
        }), {
          source: 'expression',
          expression: 'data.dimensions.measuredThickness - data.dimensions.nominalThickness'
        })
      ]
    },
    {
      id: 'preset-issued-note', name: '出力日表記（差し込み変数）', note: '出力日・ページ番号を文中へ差し込む',
      widthMm: 190, heightMm: 6,
      elements: [
        {
          type: 'text', name: '出力日表記',
          text: '出力日 {{system.today:YYYY年M月D日}} ／ {{system.page}} / {{system.pages}} ページ ／ ' +
                '帳票 {{system.templateName}}（版 {{system.templateVersion}}）',
          xMm: 0, yMm: 0, widthMm: 190, heightMm: 6,
          style: { fontSizePt: 7, color: '#667586', align: 'right', paddingMm: 0.3 }
        }
      ]
    },
    {
      id: 'preset-source-note', name: 'データ出典表記', note: '出どころ・取得日時・テンプレート版',
      widthMm: 190, heightMm: 9,
      elements: [
        field('meta.source', 0, 0, 95, 4.5, {
          name: 'データ出典', format: { prefix: 'データ出典 ' },
          style: { fontSizePt: 6, color: '#667586', paddingMm: 0.3 }
        }),
        field('meta.fetchedAt', 0, 4.5, 95, 4.5, {
          name: 'データ取得日時', format: { prefix: 'データ取得 ', dateFormat: 'YYYY/MM/DD HH:mm' },
          style: { fontSizePt: 6, color: '#667586', paddingMm: 0.3 }
        }),
        {
          type: 'page-number', name: 'ページ番号',
          xMm: 95, yMm: 0, widthMm: 95, heightMm: 9,
          pageNumber: { format: '{page} / {pages} ページ' },
          style: { fontSizePt: 7, align: 'right', color: '#667586', paddingMm: 0.3 }
        }
      ]
    }
  ];

  /* ---------------------------------------------------------------------------
     配置：必ず新しい ID の独立コピーにする（仕様書 15.4）
     ------------------------------------------------------------------------ */
  function instantiate(preset, xMm, yMm) {
    var groupId = util.uid('group');
    return preset.elements.map(function (spec) {
      var element = RLT.model.createElement(spec.type, Object.assign({}, spec, {
        xMm: util.roundMm(xMm + spec.xMm),
        yMm: util.roundMm(yMm + spec.yMm)
      }));
      element.name = spec.name || element.name;
      element.groupId = groupId;
      return element;
    });
  }

  /** 選択中の部品からプリセットを作る（相対位置へ正規化する） */
  function createFromElements(name, elements) {
    var box = RLT.geometry.unionBounds(elements);
    return {
      id: util.uid('preset'),
      name: name,
      note: '登録した部品 ' + elements.length + ' 個 ／ ' +
            util.roundMm(box.w) + '×' + util.roundMm(box.h) + ' mm',
      widthMm: util.roundMm(box.w),
      heightMm: util.roundMm(box.h),
      userDefined: true,
      elements: util.deepClone(elements).map(function (element) {
        element.xMm = util.roundMm(element.xMm - box.x);
        element.yMm = util.roundMm(element.yMm - box.y);
        delete element.id;
        delete element.groupId;
        return element;
      })
    };
  }

  function loadUserPresets() {
    var list = util.storage.get(USER_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function saveUserPresets(list) { util.storage.set(USER_KEY, list); }

  function addUserPreset(preset) {
    var list = loadUserPresets();
    list.push(preset);
    saveUserPresets(list);
    return list;
  }

  function removeUserPreset(id) {
    var list = loadUserPresets().filter(function (p) { return p.id !== id; });
    saveUserPresets(list);
    return list;
  }

  RLT.componentPresets = {
    builtIn: BUILT_IN,
    instantiate: instantiate,
    createFromElements: createFromElements,
    loadUserPresets: loadUserPresets,
    addUserPreset: addUserPreset,
    removeUserPreset: removeUserPreset,
    all: function () { return BUILT_IN.concat(loadUserPresets()); },
    byId: function (id) {
      var found = null;
      RLT.componentPresets.all().forEach(function (p) { if (p.id === id) found = p; });
      return found;
    }
  };
})(window.RLT);
