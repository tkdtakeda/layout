/* =============================================================================
   palette.js — 部品パレットとプリセット（仕様書 8・15）
   使う頻度の高い基本部品を上に置き、プリセットはその下に畳んで置く（ルール1）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var ui = RLT.ui;
  var store = RLT.store;
  var el = util.el;

  var dom = {};
  var openSections = { basic: true, component: true, style: false };

  function mount(node) {
    dom.root = node;
    dom.scroll = el('div', { class: 'panel__scroll' });
    node.appendChild(el('div', { class: 'panel__head' }, [
      el('h2', { class: 'panel__title', text: '部品' }),
      el('span', { class: 'panel__subtitle', text: 'クリックで追加／用紙へドラッグ' })
    ]));
    node.appendChild(dom.scroll);
    render();
  }

  /* ---------------------------------------------------------------------------
     ドラッグ開始（キャンバス側で受け取る）
     ------------------------------------------------------------------------ */
  function makeDraggable(node, payload) {
    node.draggable = true;
    node.addEventListener('dragstart', function (event) {
      RLT.canvas.setDragPayload(payload);
      try {
        event.dataTransfer.setData('text/plain', payload.label || '');
        event.dataTransfer.effectAllowed = 'copy';
      } catch (e) { /* 一部ブラウザは text/plain のみ許可 */ }
    });
    node.addEventListener('dragend', function () { RLT.canvas.setDragPayload(null); });
  }

  /* ---------------------------------------------------------------------------
     基本部品
     ------------------------------------------------------------------------ */
  function basicGrid() {
    var grid = el('div', { class: 'palette-grid' });
    Object.keys(RLT.model.TYPES).forEach(function (type) {
      var def = RLT.model.TYPES[type];
      var item = el('button', {
        class: 'palette-item', type: 'button',
        title: def.label + '：' + def.hint + '（クリックで追加、ドラッグで位置を指定）'
      });
      item.innerHTML = RLT.icon(def.icon);
      item.appendChild(el('span', { class: 'palette-item__label', text: def.label }));
      item.addEventListener('click', function () { RLT.actions.addElement(type); });
      makeDraggable(item, { kind: 'element', elementType: type, label: def.label });
      grid.appendChild(item);
    });
    return grid;
  }

  /* ---------------------------------------------------------------------------
     部品プリセット
     ------------------------------------------------------------------------ */
  function componentList() {
    var list = el('div', { class: 'preset-list' });
    RLT.componentPresets.all().forEach(function (preset) {
      var item = el('div', {
        class: 'preset-item', role: 'button', tabindex: '0',
        title: preset.name + '：' + preset.note + '（配置すると独立コピーになります）'
      });
      item.innerHTML = RLT.icon('preset');
      item.appendChild(el('div', { class: 'preset-item__text' }, [
        el('div', { class: 'preset-item__name', text: preset.name }),
        el('div', {
          class: 'preset-item__meta',
          text: util.roundMm(preset.widthMm) + '×' + util.roundMm(preset.heightMm) + ' mm ／ ' +
                util.counted(preset.elements.length, '部品')
        })
      ]));
      function place() { RLT.actions.addPreset(preset.id); }
      item.addEventListener('click', function (event) {
        if (event.target.closest('.preset-item__del')) return;
        place();
      });
      item.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); place(); }
      });
      makeDraggable(item, {
        kind: 'preset', presetId: preset.id, name: preset.name,
        widthMm: preset.widthMm, heightMm: preset.heightMm, label: preset.name
      });

      if (preset.userDefined) {
        item.appendChild(ui.button({
          icon: 'trash', className: 'preset-item__del',
          ariaLabel: '「' + preset.name + '」を削除',
          title: '登録したプリセットを削除する',
          onClick: function () { RLT.actions.deleteUserPreset(preset.id); }
        }));
      }
      list.appendChild(item);
    });

    var cap = RLT.session.capability('savePreset');
    list.appendChild(ui.button({
      icon: 'plus', label: '選択中の部品を登録', className: 'btn--block',
      disabled: !cap.enabled, reason: cap.reason,
      title: cap.reason,
      onClick: showSaveDialog
    }));
    if (!cap.enabled) {
      list.appendChild(el('div', { class: 'field__hint', text: cap.reason }));
    }

    /* 登録したプリセットは JSON で持ち出せる（仕様書 19.1） */
    var userCount = RLT.componentPresets.loadUserPresets().length;
    list.appendChild(el('div', { class: 'field__row' }, [
      ui.button({
        icon: 'save', label: '書き出し', className: 'btn--sm',
        disabled: userCount === 0,
        reason: '書き出せる登録プリセットがありません（同梱のプリセットは対象外です）',
        title: '登録した部品プリセットを JSON で保存する',
        onClick: RLT.actions.exportPresets
      }),
      ui.button({
        icon: 'open', label: '読み込み', className: 'btn--sm',
        title: '部品プリセット JSON を読み込む',
        onClick: RLT.actions.importPresets
      })
    ]));
    return list;
  }

  function showSaveDialog() {
    var count = store.selectedElements().length;
    var name = '';
    ui.dialog({
      title: '部品プリセットとして登録',
      icon: 'preset',
      body: el('div', {}, [
        ui.field({
          label: 'プリセット名',
          control: ui.textInput({
            placeholder: '例：測定条件欄',
            onChange: function (v) { name = v; }
          }),
          hint: '選択中の ' + util.counted(count, '部品') + 'を、相対位置・書式・データ割り当てごと保存します。'
        }),
        el('p', {
          style: { fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', margin: 0 },
          text: '登録したプリセットはこのブラウザに保存されます。帳票へ配置した時点で独立コピーになるため、あとからプリセットを変えても配置済みの部品は変わりません。'
        })
      ]),
      actions: [
        { label: 'キャンセル' },
        {
          label: '登録する', primary: true,
          onClick: function () {
            var trimmed = (name || '').trim();
            if (!trimmed) {
              RLT.toast.show({ level: 'warn', message: 'プリセット名を入力してください' });
              return false;
            }
            RLT.actions.savePresetFromSelection(trimmed);
          }
        }
      ]
    });
  }

  /* ---------------------------------------------------------------------------
     スタイルプリセット
     ------------------------------------------------------------------------ */
  function styleList() {
    var selected = store.selectedElements();
    var list = el('div', { class: 'preset-list' });
    if (!selected.length) {
      list.appendChild(el('div', {
        class: 'field__hint',
        text: '部品を選ぶと、外観だけをまとめて変更できます（位置とデータ割り当ては変わりません）。'
      }));
    }
    RLT.stylePresets.list.forEach(function (preset) {
      var item = ui.button({
        label: preset.name, icon: 'sliders', className: 'btn--block',
        title: preset.note + (selected.length ? '（' + util.counted(selected.length, '部品') + 'へ適用）' : ''),
        disabled: !selected.length,
        reason: '部品を選ぶと適用できます',
        onClick: function () { RLT.actions.applyStylePreset(preset.id); }
      });
      item.style.justifyContent = 'flex-start';
      list.appendChild(item);
    });
    return list;
  }

  /* ---------------------------------------------------------------------------
     再描画
     ------------------------------------------------------------------------ */
  function render() {
    if (!dom.scroll) return;
    util.clear(dom.scroll);

    dom.scroll.appendChild(ui.section({
      title: '基本部品', open: openSections.basic,
      count: util.counted(Object.keys(RLT.model.TYPES).length, '種'),
      body: basicGrid(),
      onToggle: function (open) { openSections.basic = open; }
    }));

    dom.scroll.appendChild(ui.section({
      title: '部品プリセット', open: openSections.component,
      count: util.counted(RLT.componentPresets.all().length),
      body: componentList(),
      onToggle: function (open) { openSections.component = open; }
    }));

    dom.scroll.appendChild(ui.section({
      title: 'スタイルプリセット（外観のみ）', open: openSections.style,
      count: util.counted(RLT.stylePresets.list.length),
      body: styleList(),
      onToggle: function (open) { openSections.style = open; }
    }));
  }

  RLT.palette = { mount: mount, render: render };
})(window.RLT);
