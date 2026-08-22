/* =============================================================================
   print.js — 出力用レンダラーとプレビュー（仕様書 20）
   編集用表示と同じ帳票モデルから、選択枠・ハンドル・グリッド・編集用警告を
   含まない表示を作る。用紙サイズと mm 配置はそのまま印刷へ渡す。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var ui = RLT.ui;
  var store = RLT.store;
  var el = util.el;

  var dom = {};

  function mount(workspace) {
    dom.workspace = workspace;
    dom.preview = el('div', { class: 'preview-scroll', hidden: true });
    workspace.appendChild(dom.preview);

    dom.printRoot = el('div', { class: 'print-root' });
    document.body.appendChild(dom.printRoot);

    dom.pageStyle = el('style', { id: 'print-page-size' });
    document.head.appendChild(dom.pageStyle);

    /* Ctrl+P など、ブラウザ側から印刷された場合も出力用の内容を用意する */
    window.addEventListener('beforeprint', buildPrintRoot);
    if (window.matchMedia) {
      var mq = window.matchMedia('print');
      if (mq.addEventListener) mq.addEventListener('change', function (e) { if (e.matches) buildPrintRoot(); });
    }
  }

  /* ---------------------------------------------------------------------------
     1 ページ分を出力用に描く
     ------------------------------------------------------------------------ */
  function renderPage(pageIndex, zoom) {
    var state = store.state;
    var template = state.template;
    var page = template.pages[pageIndex];
    var paper = template.paper;

    var paperNode = el('div', { class: 'paper' });
    paperNode.style.setProperty('--zoom', String(zoom));
    paperNode.style.width = paper.widthMm + 'mm';
    paperNode.style.height = paper.heightMm + 'mm';

    var layer = el('div', { class: 'paper__layer' });
    page.elements.forEach(function (element) {
      var node = RLT.renderer.renderElement(element, {
        mode: 'output',
        data: state.data.values,
        pageIndex: pageIndex,
        pageCount: template.pages.length
      });
      if (node) layer.appendChild(node);
    });
    paperNode.appendChild(layer);
    return paperNode;
  }

  /* ---------------------------------------------------------------------------
     画面上のプレビュー
     ------------------------------------------------------------------------ */
  function renderPreview() {
    var state = store.state;
    var visible = state.ui.mode === 'preview';
    dom.preview.hidden = !visible;
    if (!visible) return;

    util.clear(dom.preview);
    var zoom = state.ui.zoomMode === 'fit' ? RLT.canvas.fitZoom(dom.preview, 88) : state.ui.zoom;
    state.ui.zoom = zoom;
    var paper = state.template.paper;

    var counts = RLT.session.data.summary;
    dom.preview.appendChild(el('div', { class: 'preview-note' }, [
      el('span', { html: RLT.icon('printer') }),
      el('span', {
        text: RLT.paper.describe(paper) + ' ／ 全 ' + state.template.pages.length + ' ページ ／ ' +
              '用紙 ' + util.mm(paper.widthMm) + ' × ' + util.mm(paper.heightMm) +
              '（データ出典：' + state.data.sourceName + '）'
      }),
      counts.warn ? ui.chip({
        tone: 'warn', icon: 'warning', label: '警告 ' + counts.warn + ' 件',
        title: 'デザインに戻ると内容を確認できます'
      }) : null
    ]));

    state.template.pages.forEach(function (page, index) {
      var wrap = el('div', { class: 'preview-page' });
      wrap.style.width = 'calc(' + paper.widthMm + 'mm * ' + zoom + ')';
      wrap.style.height = 'calc(' + paper.heightMm + 'mm * ' + zoom + ')';
      wrap.appendChild(el('div', {
        class: 'preview-page__caption',
        text: 'ページ ' + (index + 1) + ' / ' + state.template.pages.length +
              '（' + util.counted(page.elements.filter(function (e) { return !e.hidden; }).length, '部品') + '）'
      }));
      wrap.appendChild(renderPage(index, zoom));
      dom.preview.appendChild(wrap);
    });
  }

  /* ---------------------------------------------------------------------------
     印刷
     ------------------------------------------------------------------------ */
  function buildPrintRoot() {
    var state = store.state;
    if (!state.template) return;
    var paper = state.template.paper;

    /* 用紙サイズを @page へ反映する（仕様書 20.3） */
    dom.pageStyle.textContent = '@page { size: ' + paper.widthMm + 'mm ' + paper.heightMm + 'mm; margin: 0; }';

    util.clear(dom.printRoot);
    var scroll = el('div', { class: 'preview-scroll' });
    state.template.pages.forEach(function (page, index) {
      var wrap = el('div', { class: 'preview-page' });
      wrap.appendChild(renderPage(index, 1));
      scroll.appendChild(wrap);
    });
    dom.printRoot.appendChild(scroll);
  }

  function run() {
    var counts = RLT.session.data.summary;
    if (counts.error > 0) {
      RLT.toast.show({
        level: 'danger', timeout: 8000,
        message: 'エラー ' + counts.error + ' 件が残っています。先に修正してください'
      });
      return false;
    }
    buildPrintRoot();
    /* 描画が終わってから印刷ダイアログを開く */
    window.setTimeout(function () { window.print(); }, 60);
    return true;
  }

  RLT.print = {
    mount: mount,
    renderPreview: renderPreview,
    buildPrintRoot: buildPrintRoot,
    renderPage: renderPage,
    run: run
  };
})(window.RLT);
