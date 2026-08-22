/* =============================================================================
   paper.js — 用紙仕様（仕様書 7）
   位置とサイズはすべて mm で保持する。画面表示倍率は内部寸法へ影響させない。
   ========================================================================== */
(function (RLT) {
  'use strict';

  /** 縦向き時の寸法（mm） */
  var SIZES = {
    A4:     { label: 'A4',     widthMm: 210,   heightMm: 297 },
    A3:     { label: 'A3',     widthMm: 297,   heightMm: 420 },
    B5:     { label: 'B5(JIS)', widthMm: 182,  heightMm: 257 },
    Letter: { label: 'Letter', widthMm: 215.9, heightMm: 279.4 },
    custom: { label: '任意サイズ', widthMm: 210, heightMm: 297 }
  };

  var ORIENTATIONS = {
    portrait:  { label: '縦' },
    landscape: { label: '横' }
  };

  function createPaper(size, orientation) {
    var base = SIZES[size] || SIZES.A4;
    var paper = {
      size: size || 'A4',
      orientation: orientation || 'portrait',
      widthMm: base.widthMm,
      heightMm: base.heightMm,
      marginMm: { top: 10, right: 10, bottom: 10, left: 10 }
    };
    applySize(paper, paper.size, paper.orientation);
    return paper;
  }

  /**
   * 用紙種別・向きから widthMm / heightMm を決める。
   * 任意サイズのときは現在の値を保持する。
   */
  function applySize(paper, size, orientation) {
    paper.size = size;
    paper.orientation = orientation;
    if (size === 'custom') return paper;
    var base = SIZES[size] || SIZES.A4;
    var w = base.widthMm, h = base.heightMm;
    if (orientation === 'landscape') { paper.widthMm = h; paper.heightMm = w; }
    else { paper.widthMm = w; paper.heightMm = h; }
    return paper;
  }

  /** 印刷可能領域（余白の内側）を mm で返す */
  function printableArea(paper) {
    var m = paper.marginMm || { top: 0, right: 0, bottom: 0, left: 0 };
    return {
      xMm: m.left,
      yMm: m.top,
      widthMm: Math.max(0, paper.widthMm - m.left - m.right),
      heightMm: Math.max(0, paper.heightMm - m.top - m.bottom)
    };
  }

  function describe(paper) {
    var o = ORIENTATIONS[paper.orientation] || ORIENTATIONS.portrait;
    var label = (SIZES[paper.size] || SIZES.A4).label;
    if (paper.size === 'custom') {
      return '任意サイズ ' + RLT.util.roundMm(paper.widthMm) + '×' +
             RLT.util.roundMm(paper.heightMm) + ' mm';
    }
    return label + ' ' + o.label;
  }

  RLT.paper = {
    SIZES: SIZES,
    ORIENTATIONS: ORIENTATIONS,
    create: createPaper,
    applySize: applySize,
    printableArea: printableArea,
    describe: describe
  };
})(window.RLT);
