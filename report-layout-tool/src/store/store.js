/* =============================================================================
   store.js — 単一の状態管理層（仕様書 18）と Undo / Redo（仕様書 22）
   ドラッグ中の全座標は履歴へ残さず、開始前と完了後を 1 操作として扱う。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var HISTORY_LIMIT = 80;
  var AUTOSAVE_KEY = 'rlt.autosave.v1';

  var state = {
    template: null,
    /* 実データはテンプレートと分離して保持する（仕様書 16.1） */
    data: { sourceName: '（未読込）', sourceKind: 'none', values: null },
    ui: {
      mode: 'design',
      pageIndex: 0,
      selection: [],
      activeGroup: null,
      zoom: 1,
      zoomMode: 'fit',
      showGrid: true,
      snapEnabled: true,
      gridMm: 5,
      railTab: 'palette',
      validationOpen: false,
      openSections: { position: true, content: true, format: true, detail: false, data: true }
    },
    history: { past: [], future: [] },
    dirty: false,
    lastSavedAt: null
  };

  var listeners = [];
  var pendingSnapshot = null;

  /* ---------------------------------------------------------------------------
     購読
     ------------------------------------------------------------------------ */
  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      var i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }

  function notify(topics) {
    var set = {};
    (topics || ['all']).forEach(function (t) { set[t] = true; });
    listeners.forEach(function (fn) { fn(set, state); });
  }

  /* ---------------------------------------------------------------------------
     スナップショット
     ------------------------------------------------------------------------ */
  function snapshot() {
    return {
      template: util.deepClone(state.template),
      selection: state.ui.selection.slice(),
      pageIndex: state.ui.pageIndex,
      activeGroup: state.ui.activeGroup
    };
  }

  function restore(snap) {
    state.template = util.deepClone(snap.template);
    state.ui.selection = snap.selection.slice();
    state.ui.pageIndex = util.clamp(snap.pageIndex, 0, state.template.pages.length - 1);
    state.ui.activeGroup = snap.activeGroup;
  }

  function pushHistory(label, snap) {
    state.history.past.push({ label: label, snap: snap });
    if (state.history.past.length > HISTORY_LIMIT) state.history.past.shift();
    state.history.future.length = 0;
  }

  /* ---------------------------------------------------------------------------
     変更の入口
     ------------------------------------------------------------------------ */

  /** 履歴に残す 1 操作。mutator が false を返したら「変更なし」として何もしない。 */
  function commit(label, mutator, extraTopics) {
    var before = snapshot();
    var result = mutator(state);
    if (result === false) return false;
    pushHistory(label, before);
    state.dirty = true;
    notify(['doc', 'history'].concat(extraTopics || []));
    scheduleAutosave();
    return true;
  }

  /** ドラッグ等の開始時に呼び、完了時に endTransaction でまとめて 1 履歴にする。 */
  function beginTransaction() {
    pendingSnapshot = snapshot();
  }

  function endTransaction(label, changed) {
    if (!pendingSnapshot) return false;
    var before = pendingSnapshot;
    pendingSnapshot = null;
    if (changed === false) return false;
    pushHistory(label, before);
    state.dirty = true;
    notify(['doc', 'history']);
    scheduleAutosave();
    return true;
  }

  function cancelTransaction() {
    if (pendingSnapshot) { restore(pendingSnapshot); pendingSnapshot = null; }
    notify(['doc']);
  }

  /** 履歴に残さない変更（表示状態など） */
  function update(topics, mutator) {
    var result = mutator(state);
    if (result === false) return false;
    notify(topics || ['ui']);
    return true;
  }

  function undo() {
    if (!state.history.past.length) return null;
    var entry = state.history.past.pop();
    state.history.future.push({ label: entry.label, snap: snapshot() });
    restore(entry.snap);
    state.dirty = true;
    notify(['doc', 'history', 'selection']);
    scheduleAutosave();
    return entry.label;
  }

  function redo() {
    if (!state.history.future.length) return null;
    var entry = state.history.future.pop();
    state.history.past.push({ label: entry.label, snap: snapshot() });
    restore(entry.snap);
    state.dirty = true;
    notify(['doc', 'history', 'selection']);
    scheduleAutosave();
    return entry.label;
  }

  function canUndo() { return state.history.past.length > 0; }
  function canRedo() { return state.history.future.length > 0; }
  function nextUndoLabel() {
    var last = state.history.past[state.history.past.length - 1];
    return last ? last.label : null;
  }
  function nextRedoLabel() {
    var last = state.history.future[state.history.future.length - 1];
    return last ? last.label : null;
  }

  /* ---------------------------------------------------------------------------
     テンプレート / データの差し替え
     ------------------------------------------------------------------------ */
  function loadTemplate(template, options) {
    options = options || {};
    state.template = template;
    state.ui.selection = [];
    state.ui.activeGroup = null;
    state.ui.pageIndex = 0;
    state.history.past.length = 0;
    state.history.future.length = 0;
    state.dirty = !!options.dirty;
    if (options.markSaved) state.lastSavedAt = util.nowText();
    notify(['doc', 'history', 'selection', 'paper']);
    if (options.autosave !== false) scheduleAutosave();
  }

  /** テンプレート配置を維持したままデータだけ差し替える（受入条件 29.2） */
  function setData(values, sourceName, sourceKind) {
    state.data.values = values;
    state.data.sourceName = sourceName || '（名称不明）';
    state.data.sourceKind = sourceKind || 'file';
    notify(['data']);
  }

  /* ---------------------------------------------------------------------------
     選択
     ------------------------------------------------------------------------ */
  function setSelection(ids) {
    var next = (ids || []).filter(function (id, i, arr) { return arr.indexOf(id) === i; });
    var same = next.length === state.ui.selection.length &&
      next.every(function (id, i) { return state.ui.selection[i] === id; });
    if (same) return false;
    state.ui.selection = next;
    notify(['selection']);
    return true;
  }

  function toggleSelection(id) {
    var i = state.ui.selection.indexOf(id);
    var next = state.ui.selection.slice();
    if (i >= 0) next.splice(i, 1); else next.push(id);
    return setSelection(next);
  }

  /* ---------------------------------------------------------------------------
     参照ヘルパー
     ------------------------------------------------------------------------ */
  function currentPage() {
    if (!state.template) return null;
    return state.template.pages[util.clamp(state.ui.pageIndex, 0, state.template.pages.length - 1)];
  }

  function elementById(id) {
    var page = currentPage();
    if (!page) return null;
    for (var i = 0; i < page.elements.length; i += 1) {
      if (page.elements[i].id === id) return page.elements[i];
    }
    var found = RLT.model.findElement(state.template, id);
    return found ? found.element : null;
  }

  function selectedElements() {
    return state.ui.selection
      .map(function (id) { return elementById(id); })
      .filter(function (e) { return !!e; });
  }

  /** 移動・変形できる選択（ロック中と非表示は除く） */
  function movableSelection() {
    return selectedElements().filter(function (e) { return !e.locked && !e.hidden; });
  }

  /* ---------------------------------------------------------------------------
     ブラウザ内一時保存（仕様書 19.1）
     ------------------------------------------------------------------------ */
  var scheduleAutosave = util.debounce(function () {
    if (!state.template) return;
    util.storage.set(AUTOSAVE_KEY, {
      savedAt: new Date().toISOString(),
      template: RLT.model.serializeTemplate(state.template)
    });
  }, 600);

  function readAutosave() { return util.storage.get(AUTOSAVE_KEY, null); }
  function clearAutosave() { util.storage.remove(AUTOSAVE_KEY); }

  RLT.store = {
    state: state,
    subscribe: subscribe,
    notify: notify,
    commit: commit,
    update: update,
    beginTransaction: beginTransaction,
    endTransaction: endTransaction,
    cancelTransaction: cancelTransaction,
    undo: undo, redo: redo,
    canUndo: canUndo, canRedo: canRedo,
    nextUndoLabel: nextUndoLabel, nextRedoLabel: nextRedoLabel,
    loadTemplate: loadTemplate,
    setData: setData,
    setSelection: setSelection,
    toggleSelection: toggleSelection,
    currentPage: currentPage,
    elementById: elementById,
    selectedElements: selectedElements,
    movableSelection: movableSelection,
    readAutosave: readAutosave,
    clearAutosave: clearAutosave,
    AUTOSAVE_KEY: AUTOSAVE_KEY
  };
})(window.RLT);
