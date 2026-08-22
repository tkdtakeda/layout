/* =============================================================================
   sampleTemplate.js — 初期表示用の帳票テンプレート（検査成績書 A4縦）
   白紙から始めさせず、完成形を 1 つ見せてから編集させる。
   部品プリセットを組み合わせて作るので、プリセットの使い方の手本にもなる。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;

  function place(presetId, xMm, yMm, options) {
    var preset = RLT.componentPresets.byId(presetId);
    if (!preset) return [];
    var elements = RLT.componentPresets.instantiate(preset, xMm, yMm);
    if (options && options.group === false) {
      elements.forEach(function (element) { element.groupId = null; });
    }
    return elements;
  }

  function build() {
    var template = RLT.model.createTemplate({
      templateId: 'inspection-report-a4',
      templateVersion: '1.0',
      name: '検査成績書 A4縦',
      size: 'A4',
      orientation: 'portrait'
    });

    var elements = [];

    /* --- ヘッダー ---------------------------------------------------------- */
    elements = elements.concat(place('preset-title-header', 10, 12));

    /* --- ロット情報 ／ 測定条件 -------------------------------------------- */
    elements = elements.concat(place('preset-lot-info', 10, 44));
    elements = elements.concat(place('preset-condition', 108, 44));

    /* --- 測定結果（表）／ 板厚分布（グラフ） ------------------------------- */
    elements = elements.concat(place('preset-measure-table', 10, 84, { group: false }));
    elements = elements.concat(place('preset-chart-area', 124, 84, { group: false }));

    /* --- 解析グラフ（外部ツール生成の画像） -------------------------------- */
    elements.push(RLT.model.createElement('text', {
      name: '解析グラフ 見出し', text: '解析グラフ（外部ツール生成）',
      xMm: 10, yMm: 152, widthMm: 110, heightMm: 7,
      style: { fontSizePt: 11, bold: true, color: '#14314a', paddingMm: 0.5 }
    }));
    elements.push(RLT.model.createElement('image', {
      name: '解析グラフ', binding: 'images.analysisGraph.src',
      xMm: 10, yMm: 160, widthMm: 110, heightMm: 62,
      style: { borderWidthMm: 0.2, borderColor: '#d5dde6', paddingMm: 1 },
      image: { fit: 'contain', preserveAspectRatio: true, alt: '解析グラフ' }
    }));

    /* --- 総合判定 ---------------------------------------------------------- */
    elements = elements.concat(place('preset-judgement', 124, 160));

    /* --- 備考 ／ 承認欄 ／ 出典 -------------------------------------------- */
    elements = elements.concat(place('preset-remarks', 10, 228, { group: false }));
    elements = elements.concat(place('preset-approval', 110, 252));
    elements = elements.concat(place('preset-source-note', 10, 278, { group: false }));

    template.pages[0].elements = elements;
    return template;
  }

  RLT.sampleTemplate = {
    build: build,
    /** 保存・読込の動作確認用に、JSON 文字列としても取り出せるようにする */
    toJson: function () { return RLT.model.serializeTemplate(build()); }
  };
})(window.RLT);
