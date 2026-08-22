/* =============================================================================
   actions.js — 操作の一元管理
   画面のどこから呼んでも同じ結果になるよう、状態変更はすべてここを通す。
   履歴に残す操作は commit()、残さない表示状態は update() を使う（仕様書 22）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var store = RLT.store;
  var clipboard = [];

  function page() { return store.currentPage(); }
  function paper() { return store.state.template.paper; }

  /* ---------------------------------------------------------------------------
     部品の追加
     ------------------------------------------------------------------------ */

  /** 用紙内へ収める */
  function clampToPaper(element) {
    var p = paper();
    element.xMm = util.roundMm(util.clamp(element.xMm, 0, Math.max(0, p.widthMm - element.widthMm)));
    element.yMm = util.roundMm(util.clamp(element.yMm, 0, Math.max(0, p.heightMm - element.heightMm)));
    return element;
  }

  /** 位置指定がないときは、印刷可能領域の左上から少しずつずらして置く */
  function cascadePosition(widthMm, heightMm) {
    var printable = RLT.paper.printableArea(paper());
    var count = page().elements.length;
    var step = 4;
    return {
      xMm: util.roundMm(printable.xMm + (count % 8) * step),
      yMm: util.roundMm(printable.yMm + (count % 8) * step)
    };
  }

  function addElement(type, position) {
    var def = RLT.model.TYPES[type];
    if (!def) return false;
    var size = def.defaultSize;
    var pos = position || cascadePosition(size.widthMm, size.heightMm);
    var element = RLT.model.createElement(type, {
      xMm: pos.xMm, yMm: pos.yMm
    });
    clampToPaper(element);

    store.commit(def.label + ' を追加', function (state) {
      page().elements.push(element);
      state.ui.selection = [element.id];
      state.ui.activeGroup = null;
      return true;
    }, ['selection']);
    return element;
  }

  function addPreset(presetId, position) {
    var preset = RLT.componentPresets.byId(presetId);
    if (!preset) return false;
    var pos = position || cascadePosition(preset.widthMm, preset.heightMm);
    /* 配置した時点で独立コピーにする（仕様書 15.4） */
    var elements = RLT.componentPresets.instantiate(preset, pos.xMm, pos.yMm);
    elements.forEach(clampToPaper);

    store.commit('部品プリセット「' + preset.name + '」を配置', function (state) {
      elements.forEach(function (element) { page().elements.push(element); });
      state.ui.selection = elements.map(function (e) { return e.id; });
      state.ui.activeGroup = null;
      return true;
    }, ['selection']);

    RLT.toast.show({
      level: 'ok',
      message: '「' + preset.name + '」を配置しました（' + util.counted(elements.length, '部品') +
               '／元プリセットとは切り離した独立コピーです）',
      action: { label: '取り消す', onClick: undo }
    });
    return elements;
  }

  function applyStylePreset(presetId) {
    var preset = null;
    RLT.stylePresets.list.forEach(function (p) { if (p.id === presetId) preset = p; });
    var targets = store.selectedElements();
    if (!preset || !targets.length) return false;
    store.commit('スタイル「' + preset.name + '」を適用', function () {
      targets.forEach(function (element) { RLT.stylePresets.apply(element, preset); });
      return true;
    });
    RLT.toast.show({
      level: 'ok',
      message: 'スタイル「' + preset.name + '」を ' + util.counted(targets.length, '部品') + 'へ適用しました',
      action: { label: '取り消す', onClick: undo }
    });
    return true;
  }

  /* ---------------------------------------------------------------------------
     選択部品の操作
     ------------------------------------------------------------------------ */
  function deleteSelection() {
    var ids = store.state.ui.selection.slice();
    var targets = store.selectedElements();
    var locked = targets.filter(function (e) { return e.locked; });
    if (!ids.length || locked.length === targets.length) return false;

    var removable = targets.filter(function (e) { return !e.locked; });
    var count = removable.length;
    store.commit(util.counted(count, '部品') + 'を削除', function (state) {
      var removeIds = {};
      removable.forEach(function (e) { removeIds[e.id] = true; });
      var list = page().elements;
      for (var i = list.length - 1; i >= 0; i -= 1) {
        if (removeIds[list[i].id]) list.splice(i, 1);
      }
      state.ui.selection = [];
      return true;
    }, ['selection']);

    /* 確認ダイアログではなく、実行してから取り消せるようにする（ルール5） */
    RLT.toast.show({
      level: 'warn',
      message: util.counted(count, '部品') + 'を削除しました' +
        (locked.length ? '（ロック中の ' + locked.length + ' 件は残しました）' : ''),
      action: { label: '取り消す', onClick: undo }
    });
    return true;
  }

  function duplicateSelection() {
    var targets = store.selectedElements();
    if (!targets.length) return false;
    var copy = RLT.model.detachCopy(targets);
    copy.elements.forEach(function (element) {
      element.xMm = util.roundMm(element.xMm + 4);
      element.yMm = util.roundMm(element.yMm + 4);
      clampToPaper(element);
    });
    store.commit(util.counted(targets.length, '部品') + 'を複製', function (state) {
      copy.elements.forEach(function (element) { page().elements.push(element); });
      state.ui.selection = copy.elements.map(function (e) { return e.id; });
      return true;
    }, ['selection']);
    return true;
  }

  function copySelection() {
    var targets = store.selectedElements();
    if (!targets.length) return false;
    clipboard = util.deepClone(targets);
    RLT.toast.show({ level: 'info', message: util.counted(targets.length, '部品') + 'をコピーしました' });
    return true;
  }

  function pasteClipboard() {
    if (!clipboard.length) return false;
    var copy = RLT.model.detachCopy(clipboard);
    copy.elements.forEach(function (element) {
      element.xMm = util.roundMm(element.xMm + 5);
      element.yMm = util.roundMm(element.yMm + 5);
      clampToPaper(element);
    });
    store.commit(util.counted(copy.elements.length, '部品') + 'を貼り付け', function (state) {
      copy.elements.forEach(function (element) { page().elements.push(element); });
      state.ui.selection = copy.elements.map(function (e) { return e.id; });
      return true;
    }, ['selection']);
    return true;
  }

  function selectAll() {
    var ids = page().elements.filter(function (e) { return !e.hidden; })
      .map(function (e) { return e.id; });
    store.setSelection(ids);
    return true;
  }

  /* ---------------------------------------------------------------------------
     整列・均等配置（仕様書 12.4 / 12.5）
     ------------------------------------------------------------------------ */
  function align(mode) {
    var targets = store.movableSelection();
    if (targets.length < 2) return false;
    return store.commit(RLT.geometry.ALIGN_LABELS[mode] || '整列', function () {
      return RLT.geometry.align(targets, mode);
    });
  }

  function distribute(axis, gapMm) {
    var targets = store.movableSelection();
    var minimum = (gapMm === undefined || gapMm === null) ? 3 : 2;
    if (targets.length < minimum) return false;
    var label = (gapMm === undefined || gapMm === null)
      ? (axis === 'h' ? '横方向に均等配置' : '縦方向に均等配置')
      : '間隔 ' + gapMm + ' mm で配置';
    return store.commit(label, function () {
      return RLT.geometry.distribute(targets, axis, gapMm);
    });
  }

  /* ---------------------------------------------------------------------------
     重ね順（仕様書 14.1）
     ------------------------------------------------------------------------ */
  function reorder(op) {
    var ids = store.state.ui.selection;
    if (!ids.length) return false;
    var labels = { front: '最前面へ移動', back: '最背面へ移動', forward: '1 つ前面へ', backward: '1 つ背面へ' };
    return store.commit(labels[op] || '重ね順を変更', function () {
      var list = page().elements;
      var selected = list.filter(function (e) { return ids.indexOf(e.id) >= 0; });
      var rest = list.filter(function (e) { return ids.indexOf(e.id) < 0; });
      if (op === 'front') {
        page().elements = rest.concat(selected);
      } else if (op === 'back') {
        page().elements = selected.concat(rest);
      } else {
        var step = op === 'forward' ? 1 : -1;
        var indices = selected.map(function (e) { return list.indexOf(e); })
          .sort(function (a, b) { return step > 0 ? b - a : a - b; });
        var moved = false;
        indices.forEach(function (index) {
          var target = index + step;
          if (target < 0 || target >= list.length) return;
          var tmp = list[target];
          list[target] = list[index];
          list[index] = tmp;
          moved = true;
        });
        if (!moved) return false;
      }
      return true;
    });
  }

  /* ---------------------------------------------------------------------------
     グループ（仕様書 14.2）
     ------------------------------------------------------------------------ */
  function group() {
    var targets = store.selectedElements();
    if (targets.length < 2) return false;
    var groupId = util.uid('group');
    return store.commit(util.counted(targets.length, '部品') + 'をグループ化', function (state) {
      targets.forEach(function (element) { element.groupId = groupId; });
      state.ui.activeGroup = null;
      return true;
    }, ['selection']);
  }

  function ungroup() {
    var targets = store.selectedElements().filter(function (e) { return e.groupId; });
    if (!targets.length) return false;
    return store.commit('グループを解除', function (state) {
      targets.forEach(function (element) { element.groupId = null; });
      state.ui.activeGroup = null;
      return true;
    }, ['selection']);
  }

  /** グループの仲間を含めた選択 ID を返す */
  function expandGroupSelection(ids) {
    var list = page().elements;
    var groupIds = {};
    list.forEach(function (element) {
      if (ids.indexOf(element.id) >= 0 && element.groupId) groupIds[element.groupId] = true;
    });
    var out = ids.slice();
    list.forEach(function (element) {
      if (element.groupId && groupIds[element.groupId] && out.indexOf(element.id) < 0) {
        out.push(element.id);
      }
    });
    return out;
  }

  /* ---------------------------------------------------------------------------
     部品プロパティ
     ------------------------------------------------------------------------ */

  /**
   * 選択部品へまとめて変更を適用する。
   * @param {string} label   履歴に残す操作名
   * @param {function} apply element を受け取って変更する関数
   */
  function updateSelected(label, apply) {
    var targets = store.selectedElements();
    if (!targets.length) return false;
    return store.commit(label, function () {
      var changed = false;
      targets.forEach(function (element) {
        if (apply(element) !== false) changed = true;
      });
      return changed;
    });
  }

  function updateElement(id, label, apply, topics) {
    var element = store.elementById(id);
    if (!element) return false;
    return store.commit(label, function () { return apply(element); }, topics);
  }

  function setBinding(id, path) {
    var element = store.elementById(id);
    if (!element) return false;
    return store.commit('データ割り当てを変更', function () {
      element.binding = path;
      /* データ項目を割り当てたら、値の取得元もデータ項目へ戻す */
      if (path && element.source === 'expression') element.source = 'binding';
      /* 表は割り当て直後に列定義を作っておく（毎回手で作らせない） */
      if (element.type === 'table' && element.table && !element.table.columns.length) {
        var hit = RLT.binding.resolve(store.state.data.values, path);
        if (hit.found && Array.isArray(hit.value)) {
          element.table.columns = RLT.binding.inferColumns(hit.value, element.widthMm);
        }
      }
      return true;
    });
  }

  function setLocked(id, locked) {
    return updateElement(id, locked ? 'ロック' : 'ロック解除', function (element) {
      element.locked = locked;
      return true;
    }, ['selection']);
  }

  function setHidden(id, hidden) {
    return updateElement(id, hidden ? '非表示にする' : '表示する', function (element) {
      element.hidden = hidden;
      return true;
    }, ['selection']);
  }

  function rename(id, name) {
    return updateElement(id, '名前を変更', function (element) {
      if (element.name === name) return false;
      element.name = name;
      return true;
    }, ['selection']);
  }

  /* ---------------------------------------------------------------------------
     用紙・ページ・テンプレート
     ------------------------------------------------------------------------ */
  function setPaper(patch) {
    return store.commit('用紙設定を変更', function (state) {
      var p = state.template.paper;
      if (patch.size !== undefined || patch.orientation !== undefined) {
        RLT.paper.applySize(p, patch.size || p.size, patch.orientation || p.orientation);
      }
      if (patch.widthMm !== undefined) p.widthMm = util.roundMm(patch.widthMm);
      if (patch.heightMm !== undefined) p.heightMm = util.roundMm(patch.heightMm);
      if (patch.marginMm) Object.assign(p.marginMm, patch.marginMm);
      return true;
    }, ['paper']);
  }

  function setTemplateName(name) {
    return store.commit('帳票名を変更', function (state) {
      if (state.template.name === name) return false;
      state.template.name = name;
      return true;
    }, ['meta']);
  }

  function addPage() {
    return store.commit('ページを追加', function (state) {
      state.template.pages.push(RLT.model.createPage());
      state.ui.pageIndex = state.template.pages.length - 1;
      state.ui.selection = [];
      return true;
    }, ['selection', 'paper']);
  }

  function duplicatePage() {
    return store.commit('ページを複製', function (state) {
      var source = state.template.pages[state.ui.pageIndex];
      var copy = RLT.model.createPage();
      copy.name = source.name;
      copy.elements = RLT.model.detachCopy(source.elements).elements;
      state.template.pages.splice(state.ui.pageIndex + 1, 0, copy);
      state.ui.pageIndex += 1;
      state.ui.selection = [];
      return true;
    }, ['selection', 'paper']);
  }

  function deletePage() {
    var state = store.state;
    if (state.template.pages.length < 2) return false;
    var index = state.ui.pageIndex;
    var count = state.template.pages[index].elements.length;
    store.commit('ページ ' + (index + 1) + ' を削除', function (s) {
      s.template.pages.splice(index, 1);
      s.ui.pageIndex = util.clamp(index, 0, s.template.pages.length - 1);
      s.ui.selection = [];
      return true;
    }, ['selection', 'paper']);
    RLT.toast.show({
      level: 'warn',
      message: 'ページ ' + (index + 1) + ' を削除しました（' + util.counted(count, '部品') + 'を含みます）',
      action: { label: '取り消す', onClick: undo }
    });
    return true;
  }

  function setPageIndex(index) {
    return store.update(['selection', 'paper'], function (state) {
      var next = util.clamp(index, 0, state.template.pages.length - 1);
      if (next === state.ui.pageIndex) return false;
      state.ui.pageIndex = next;
      state.ui.selection = [];
      state.ui.activeGroup = null;
      return true;
    });
  }

  /* ---------------------------------------------------------------------------
     保存・読込（仕様書 19）
     ------------------------------------------------------------------------ */
  function newTemplate() {
    var template = RLT.model.createTemplate({ name: '無題の帳票' });
    store.loadTemplate(template, { dirty: false });
    RLT.toast.show({
      level: 'ok', message: '新しい空の帳票を作成しました',
      action: { label: '取り消す', onClick: function () { store.undo(); } }
    });
  }

  function loadSampleTemplate() {
    store.loadTemplate(RLT.sampleTemplate.build(), { dirty: false });
    RLT.toast.show({ level: 'ok', message: 'サンプル帳票「検査成績書 A4縦」を読み込みました' });
  }

  function saveTemplateFile() {
    var template = RLT.model.serializeTemplate(store.state.template);
    var filename = (template.name || 'report-template').replace(/[\\/:*?"<>|]/g, '_') +
      '_' + util.dateStamp() + '.json';
    util.downloadJson(filename, template);
    store.update(['meta'], function (state) {
      state.dirty = false;
      state.lastSavedAt = util.nowText();
      return true;
    });
    RLT.toast.show({ level: 'ok', message: 'テンプレートを保存しました：' + filename });
  }

  function loadTemplateFile() {
    util.pickFile('application/json,.json', function (json, filename) {
      var result = RLT.model.normalizeTemplate(json);
      if (!result.template) {
        RLT.toast.show({
          level: 'danger', timeout: 9000,
          message: '読み込めませんでした：' + (result.errors[0] || '不明な形式です')
        });
        return;
      }
      store.loadTemplate(result.template, { dirty: false });
      if (result.errors.length) {
        RLT.toast.show({
          level: 'warn', timeout: 9000,
          message: filename + ' を読み込みました（注意 ' + util.counted(result.errors.length) +
                   '：' + result.errors[0] + '）'
        });
      } else {
        RLT.toast.show({ level: 'ok', message: filename + ' を読み込みました' });
      }
    }, function (err, filename) {
      RLT.toast.show({
        level: 'danger', timeout: 9000,
        message: filename + ' を JSON として解釈できませんでした'
      });
    });
  }

  function loadSampleData(id) {
    var sample = RLT.sampleData.byId(id);
    if (!sample) return false;
    store.setData(sample.values, sample.name, 'sample');
    RLT.toast.show({ level: 'ok', message: 'サンプルデータ「' + sample.name + '」を読み込みました' });
    return true;
  }

  function loadDataFile() {
    util.pickFile('application/json,.json', function (json, filename) {
      store.setData(json, filename, 'file');
      RLT.toast.show({ level: 'ok', message: 'データ「' + filename + '」を読み込みました' });
    }, function (err, filename) {
      RLT.toast.show({
        level: 'danger', timeout: 9000,
        message: filename + ' を JSON として解釈できませんでした'
      });
    });
  }

  function clearData() {
    store.setData(null, '（未読込）', 'none');
    RLT.toast.show({
      level: 'info', message: 'データを外しました（テンプレートの配置はそのままです）',
      action: { label: '元に戻す', onClick: function () { loadSampleData('sample-a'); } }
    });
  }

  /** 危ない操作。主要動線には置かず、実行後に取り消せるようにする（ルール5） */
  function clearPage() {
    var count = page().elements.length;
    if (!count) return false;
    store.commit('ページ ' + (store.state.ui.pageIndex + 1) + ' の部品をすべて削除', function (state) {
      page().elements = [];
      state.ui.selection = [];
      return true;
    }, ['selection']);
    RLT.toast.show({
      level: 'danger', timeout: 12000,
      message: 'このページの ' + util.counted(count, '部品') + 'をすべて削除しました',
      action: { label: '取り消す', onClick: undo }
    });
    return true;
  }

  function forgetAutosave() {
    store.clearAutosave();
    RLT.toast.show({
      level: 'info',
      message: 'ブラウザ内の下書き保存を消しました（いま開いている内容はそのままです）'
    });
    return true;
  }

  /* ---------------------------------------------------------------------------
     プリセット登録
     ------------------------------------------------------------------------ */
  function savePresetFromSelection(name) {
    var targets = store.selectedElements();
    if (targets.length < 1) return false;
    var preset = RLT.componentPresets.createFromElements(name, targets);
    RLT.componentPresets.addUserPreset(preset);
    store.notify(['presets']);
    RLT.toast.show({
      level: 'ok',
      message: '部品プリセット「' + name + '」を登録しました（' + util.counted(targets.length, '部品') + '）',
      action: {
        label: '取り消す',
        onClick: function () {
          RLT.componentPresets.removeUserPreset(preset.id);
          store.notify(['presets']);
        }
      }
    });
    return true;
  }

  function exportPresets() {
    var list = RLT.componentPresets.loadUserPresets();
    if (!list.length) return false;
    util.downloadJson('component-presets_' + util.dateStamp() + '.json', {
      kind: 'rlt.component-presets',
      schemaVersion: RLT.model.SCHEMA_VERSION,
      presets: list
    });
    RLT.toast.show({
      level: 'ok',
      message: '登録済みの部品プリセット ' + util.counted(list.length) + 'を書き出しました'
    });
    return true;
  }

  function importPresets() {
    util.pickFile('application/json,.json', function (json, filename) {
      var list = json && Array.isArray(json.presets) ? json.presets : (Array.isArray(json) ? json : null);
      if (!list) {
        RLT.toast.show({
          level: 'danger', timeout: 9000,
          message: filename + ' は部品プリセットの形式ではありません（presets 配列が必要です）'
        });
        return;
      }
      var added = [];
      list.forEach(function (raw) {
        if (!raw || !Array.isArray(raw.elements)) return;
        var preset = util.deepClone(raw);
        preset.id = util.uid('preset');
        preset.userDefined = true;
        RLT.componentPresets.addUserPreset(preset);
        added.push(preset);
      });
      store.notify(['presets']);
      RLT.toast.show({
        level: added.length ? 'ok' : 'warn',
        message: added.length
          ? filename + ' から部品プリセット ' + util.counted(added.length) + 'を読み込みました'
          : filename + ' に読み込めるプリセットがありませんでした',
        action: added.length ? {
          label: '取り消す',
          onClick: function () {
            added.forEach(function (p) { RLT.componentPresets.removeUserPreset(p.id); });
            store.notify(['presets']);
          }
        } : null
      });
    }, function (err, filename) {
      RLT.toast.show({
        level: 'danger', timeout: 9000,
        message: filename + ' を JSON として解釈できませんでした'
      });
    });
  }

  function deleteUserPreset(id) {
    var preset = RLT.componentPresets.byId(id);
    if (!preset) return false;
    RLT.componentPresets.removeUserPreset(id);
    store.notify(['presets']);
    RLT.toast.show({
      level: 'warn',
      message: '部品プリセット「' + preset.name + '」を削除しました',
      action: {
        label: '取り消す',
        onClick: function () {
          RLT.componentPresets.addUserPreset(preset);
          store.notify(['presets']);
        }
      }
    });
    return true;
  }

  /* ---------------------------------------------------------------------------
     Undo / Redo
     ------------------------------------------------------------------------ */
  function undo() {
    var label = store.undo();
    if (label) RLT.toast.show({ level: 'info', message: '取り消しました：' + label, timeout: 2600 });
    return !!label;
  }

  function redo() {
    var label = store.redo();
    if (label) RLT.toast.show({ level: 'info', message: 'やり直しました：' + label, timeout: 2600 });
    return !!label;
  }

  /* ---------------------------------------------------------------------------
     表示状態
     ------------------------------------------------------------------------ */
  function setMode(mode) {
    return store.update(['mode', 'ui'], function (state) {
      if (state.ui.mode === mode) return false;
      state.ui.mode = mode;
      return true;
    });
  }

  function toggleUi(key) {
    return store.update(['ui'], function (state) {
      state.ui[key] = !state.ui[key];
      return true;
    });
  }

  function setUi(key, value) {
    return store.update(['ui'], function (state) {
      if (state.ui[key] === value) return false;
      state.ui[key] = value;
      return true;
    });
  }

  RLT.actions = {
    addElement: addElement,
    addPreset: addPreset,
    applyStylePreset: applyStylePreset,
    deleteSelection: deleteSelection,
    duplicateSelection: duplicateSelection,
    copySelection: copySelection,
    pasteClipboard: pasteClipboard,
    hasClipboard: function () { return clipboard.length > 0; },
    selectAll: selectAll,
    align: align,
    distribute: distribute,
    reorder: reorder,
    group: group,
    ungroup: ungroup,
    expandGroupSelection: expandGroupSelection,
    updateSelected: updateSelected,
    updateElement: updateElement,
    setBinding: setBinding,
    setLocked: setLocked,
    setHidden: setHidden,
    rename: rename,
    setPaper: setPaper,
    setTemplateName: setTemplateName,
    addPage: addPage,
    duplicatePage: duplicatePage,
    deletePage: deletePage,
    setPageIndex: setPageIndex,
    newTemplate: newTemplate,
    loadSampleTemplate: loadSampleTemplate,
    saveTemplateFile: saveTemplateFile,
    loadTemplateFile: loadTemplateFile,
    loadSampleData: loadSampleData,
    loadDataFile: loadDataFile,
    clearData: clearData,
    clearPage: clearPage,
    forgetAutosave: forgetAutosave,
    savePresetFromSelection: savePresetFromSelection,
    deleteUserPreset: deleteUserPreset,
    exportPresets: exportPresets,
    importPresets: importPresets,
    undo: undo, redo: redo,
    setMode: setMode, toggleUi: toggleUi, setUi: setUi,
    clampToPaper: clampToPaper
  };
})(window.RLT);
