/* =============================================================================
   styles.js — スタイルプリセット（仕様書 15.1）
   外観だけを保存する。位置・サイズ・データ割り当ては含めない。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var PRESETS = [
    {
      id: 'frame-standard', name: '標準枠', note: '細線 0.3mm ／ 角丸なし',
      style: { borderWidthMm: 0.3, borderColor: '#5b6b7b', borderStyle: 'solid',
               radiusMm: 0, paddingMm: 1.5, background: '' }
    },
    {
      id: 'frame-bold', name: '太枠', note: '太線 0.6mm ／ 強調用',
      style: { borderWidthMm: 0.6, borderColor: '#1d2836', borderStyle: 'solid',
               radiusMm: 0, paddingMm: 1.5, background: '' }
    },
    {
      id: 'frame-heading', name: '見出し枠', note: '薄い青地 ／ 太字 11pt',
      style: { borderWidthMm: 0.3, borderColor: '#2c608e', background: '#eff4f9',
               paddingMm: 1.5, radiusMm: 0, bold: true, fontSizePt: 11, color: '#14314a' }
    },
    {
      id: 'frame-caution', name: '注意枠', note: '警告色の枠 ／ 薄い地色',
      style: { borderWidthMm: 0.4, borderColor: '#99690f', background: '#f9edd6',
               paddingMm: 1.5, radiusMm: 0, color: '#7d5610' }
    },
    {
      id: 'table-header', name: '表ヘッダー', note: '見出し行の地色と罫線',
      style: { fontSizePt: 8, bold: false },
      table: { headerBackground: '#eff4f9', borderColor: '#5b6b7b',
               borderWidthMm: 0.2, showHeader: true }
    },
    {
      id: 'table-rounded', name: '表：丸角＋縞', note: '角丸 2mm ／ 交互行に淡い青',
      style: { fontSizePt: 8 },
      table: {
        radiusMm: 2, borderWidthMm: 0.2, borderStyle: 'solid', borderColor: '#b7c3d0',
        headerBackground: '#2c608e', headerColor: '#ffffff',
        stripeBackground: '#eff4f9', cellBackground: '#ffffff'
      }
    },
    {
      id: 'table-lined', name: '表：横罫のみ', note: '細い横罫 ／ 塗りなし',
      style: { fontSizePt: 8 },
      table: {
        radiusMm: 0, borderWidthMm: 0.15, borderStyle: 'solid', borderColor: '#8f9dac',
        headerBackground: '', headerColor: '', stripeBackground: '', cellBackground: ''
      }
    },
    {
      id: 'table-dashed', name: '表：破線罫', note: '破線 0.2mm ／ 見出しのみ塗り',
      style: { fontSizePt: 8 },
      table: {
        radiusMm: 1, borderWidthMm: 0.2, borderStyle: 'dashed', borderColor: '#667586',
        headerBackground: '#f1f4f8', headerColor: '', stripeBackground: '', cellBackground: ''
      }
    },
    {
      id: 'text-loose', name: '文字：ゆったり', note: '行間 1.7 ／ 文字間隔 0.4pt ／ 段落間隔 2mm',
      style: { lineHeight: 1.7, letterSpacingPt: 0.4, paragraphSpacingMm: 2 }
    },
    {
      id: 'frame-approval', name: '承認欄用枠', note: '中央揃え ／ 上下 2 段の押印欄',
      style: { borderWidthMm: 0.3, borderColor: '#5b6b7b', background: '',
               align: 'center', valign: 'top', fontSizePt: 8, paddingMm: 1 }
    },
    {
      id: 'text-title', name: '帳票タイトル', note: '18pt 太字 ／ 中央揃え',
      style: { fontSizePt: 18, bold: true, align: 'center', valign: 'middle',
               color: '#14314a', borderWidthMm: 0, background: '' }
    },
    {
      id: 'text-label', name: '項目名', note: '8pt ／ 左揃え ／ 枠なし',
      style: { fontSizePt: 8, bold: false, align: 'left', valign: 'middle',
               color: '#47566a', borderWidthMm: 0, background: '', paddingMm: 0.5 }
    },
    {
      id: 'value-emphasis', name: '判定値', note: '20pt 太字 ／ 中央揃え',
      style: { fontSizePt: 20, bold: true, align: 'center', valign: 'middle',
               color: '#1d2836', borderWidthMm: 0, background: '', paddingMm: 0.5 }
    }
  ];

  /** プリセットを部品へ適用する。位置・サイズ・データ割り当ては触らない。 */
  function apply(element, preset) {
    Object.assign(element.style, preset.style || {});
    if (preset.table && element.table) Object.assign(element.table, preset.table);
    return element;
  }

  RLT.stylePresets = { list: PRESETS, apply: apply };
})(window.RLT);
