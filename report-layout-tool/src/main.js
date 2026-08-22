/* =============================================================================
   main.js — 起動と画面全体の更新
   状態変更 → 検証 → 描画 の順を 1 か所で管理し、各パネルは受け取って描くだけにする。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var store = RLT.store;

  var dom = {};
  var refreshQueued = false;
  var pendingTopics = {};

  /* ---------------------------------------------------------------------------
     起動
     ------------------------------------------------------------------------ */
  function boot() {
    dom.app = util.qs('#app');
    dom.workspace = util.qs('#workspace');

    RLT.toast.mount(util.qs('#toasts'));
    RLT.ui.mountDialogHost(util.qs('#dialogs'));

    /* テンプレートを先に用意してから各パネルを組み立てる */
    loadInitialTemplate();
    RLT.actions.loadSampleData('sample-a');

    RLT.canvas.mount(dom.workspace);
    RLT.print.mount(dom.workspace);
    RLT.validationPanel.mount(dom.workspace);

    RLT.header.mount(util.qs('#header'));
    RLT.toolbar.mount(util.qs('#toolbar'));
    RLT.rail.mount(util.qs('#rail'));
    RLT.inspector.mount(util.qs('#inspector'));
    RLT.statusbar.mount(util.qs('#statusbar'));

    store.subscribe(function (topics) {
      Object.keys(topics).forEach(function (key) { pendingTopics[key] = true; });
      queueRefresh();
    });
    bindKeyboard();

    refresh();
    /* 用紙全体が見える倍率で始める */
    store.update(['ui'], function (state) { state.ui.zoomMode = 'fit'; return true; });
  }

  function loadInitialTemplate() {
    var saved = store.readAutosave();
    if (saved && saved.template) {
      var result = RLT.model.normalizeTemplate(saved.template);
      if (result.template) {
        store.loadTemplate(result.template, { dirty: false, autosave: false });
        window.setTimeout(function () {
          RLT.toast.show({
            level: 'info', timeout: 9000,
            message: '前回の続きから開きました（このブラウザに自動保存された内容です）',
            action: { label: 'サンプル帳票に戻す', onClick: RLT.actions.loadSampleTemplate }
          });
        }, 400);
        return;
      }
    }
    store.loadTemplate(RLT.sampleTemplate.build(), { dirty: false, autosave: false });
  }

  /* ---------------------------------------------------------------------------
     更新（1 フレームにまとめる）
     ------------------------------------------------------------------------ */
  function queueRefresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    window.requestAnimationFrame(function () {
      refreshQueued = false;
      refresh();
    });
  }

  /** 帳票そのものが変わったか（選択や表示状態だけの変更なら作り直さない） */
  function needsRebuild(topics) {
    if (!topics || !Object.keys(topics).length) return true;
    return !!(topics.all || topics.doc || topics.data || topics.paper || topics.mode || topics.meta);
  }

  function refresh() {
    var state = store.state;
    if (!state.template) return;
    var topics = pendingTopics;
    pendingTopics = {};

    dom.app.dataset.mode = state.ui.mode;
    dom.app.classList.toggle('mode-design', state.ui.mode === 'design');
    dom.app.classList.toggle('mode-preview', state.ui.mode === 'preview');
    RLT.canvas.dom.scroll.hidden = state.ui.mode !== 'design';

    if (state.ui.mode === 'design') {
      if (needsRebuild(topics)) {
        RLT.canvas.render();
        /* 検証は描画済みの DOM を実測するため、描画のあとで走らせる */
        RLT.session.run();
        RLT.canvas.setIssues(RLT.session.data.issues);
        RLT.canvas.applyIssueBadges();
      } else {
        /* 選択や表示倍率だけの変更では、部品の DOM を作り直さない
           （作り直すとダブルクリックなどの連続操作が途切れるため） */
        RLT.canvas.applyZoom();
      }
      RLT.canvas.renderOverlay();
    } else {
      RLT.session.run();
      RLT.print.renderPreview();
    }

    RLT.header.render();
    RLT.toolbar.render();
    RLT.rail.render();
    RLT.palette.render();
    RLT.dataPanel.render();
    RLT.layers.render();
    RLT.inspector.render();
    RLT.statusbar.render();
    RLT.validationPanel.render();
  }

  /* ---------------------------------------------------------------------------
     キーボード（仕様書 26.1：主要操作はマウスとキーボードの両方に対応する）
     ------------------------------------------------------------------------ */
  function isTyping(event) {
    var node = event.target;
    if (!node || !node.tagName) return false;
    var tag = node.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || node.isContentEditable;
  }

  function bindKeyboard() {
    document.addEventListener('keydown', function (event) {
      var mod = event.ctrlKey || event.metaKey;

      /* 入力中でも効かせるのは保存・印刷・取り消しだけにする */
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        RLT.actions.saveTemplateFile();
        return;
      }
      if (mod && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        RLT.actions.setMode('preview');
        window.setTimeout(function () { RLT.print.run(); }, 80);
        return;
      }
      if (isTyping(event)) return;

      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) RLT.actions.redo(); else RLT.actions.undo();
        return;
      }
      if (mod && event.key.toLowerCase() === 'y') { event.preventDefault(); RLT.actions.redo(); return; }
      if (mod && event.key.toLowerCase() === 'c') { event.preventDefault(); RLT.actions.copySelection(); return; }
      if (mod && event.key.toLowerCase() === 'v') { event.preventDefault(); RLT.actions.pasteClipboard(); return; }
      if (mod && event.key.toLowerCase() === 'd') { event.preventDefault(); RLT.actions.duplicateSelection(); return; }
      if (mod && event.key.toLowerCase() === 'a') { event.preventDefault(); RLT.actions.selectAll(); return; }
      if (mod && event.key.toLowerCase() === 'g') {
        event.preventDefault();
        if (event.shiftKey) RLT.actions.ungroup(); else RLT.actions.group();
        return;
      }

      if (store.state.ui.mode !== 'design') return;

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        RLT.actions.deleteSelection();
        return;
      }
      if (event.key === 'Escape') {
        var state = store.state;
        if (state.ui.validationOpen) { RLT.validationPanel.close(); return; }
        if (state.ui.activeGroup) {
          store.update(['selection'], function (s) { s.ui.activeGroup = null; return true; });
          return;
        }
        store.setSelection([]);
        return;
      }

      var map = {
        ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
      };
      if (map[event.key]) {
        event.preventDefault();
        RLT.canvas.nudge(map[event.key][0], map[event.key][1], event.shiftKey);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.RLT);
