/* =============================================================================
   header.js — ヘッダー（帳票名 / モード切替 / 主要動作 / その他メニュー）
   主要動作は 1 つだけ、位置は固定。危ない操作は「その他」メニューへ逃がす。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var ui = RLT.ui;
  var store = RLT.store;
  var el = util.el;

  var dom = {};

  function mount(node) {
    dom.root = node;

    dom.nameInput = el('input', {
      class: 'header__doc-input', type: 'text', 'aria-label': '帳票名',
      value: store.state.template ? store.state.template.name : ''
    });
    dom.nameInput.addEventListener('change', function () {
      RLT.actions.setTemplateName(dom.nameInput.value.trim() || '無題の帳票');
    });
    dom.nameInput.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') dom.nameInput.blur();
      event.stopPropagation();
    });

    dom.dirty = el('span', { class: 'header__dirty' });

    node.appendChild(el('div', { class: 'header__brand' }, [
      el('div', { class: 'header__logo', html: RLT.icon('logo') }),
      el('div', { class: 'header__titles' }, [
        el('div', { class: 'header__app-name', text: '可変帳票レイアウトツール' }),
        el('div', { class: 'header__doc-name' }, [dom.nameInput, dom.dirty])
      ])
    ]));

    dom.modeSwitch = el('div', { class: 'mode-switch', role: 'group', 'aria-label': '表示モード' });
    node.appendChild(dom.modeSwitch);
    node.appendChild(el('div', { class: 'header__spacer' }));

    dom.ctaButton = el('button', { class: 'cta', type: 'button' });
    dom.ctaReason = el('div', { class: 'cta-reason' });
    dom.ctaButton.addEventListener('click', onCta);
    node.appendChild(el('div', { class: 'cta-block' }, [dom.ctaButton, dom.ctaReason]));

    node.appendChild(buildMenu());
    render();
  }

  /* ---------------------------------------------------------------------------
     モード切替（デザイン / プレビュー）
     ------------------------------------------------------------------------ */
  var MODES = [
    { id: 'design', label: 'デザイン', icon: 'edit' },
    { id: 'preview', label: 'プレビュー', icon: 'eye' }
  ];

  function renderModeSwitch() {
    util.clear(dom.modeSwitch);
    var current = store.state.ui.mode;
    MODES.forEach(function (mode) {
      var btn = el('button', {
        class: 'mode-switch__btn', type: 'button',
        'aria-pressed': String(current === mode.id),
        html: RLT.icon(mode.icon)
      });
      btn.appendChild(el('span', { text: mode.label }));
      btn.addEventListener('click', function () { RLT.actions.setMode(mode.id); });
      dom.modeSwitch.appendChild(btn);
    });
  }

  /* ---------------------------------------------------------------------------
     主要動作（CTA）
     ------------------------------------------------------------------------ */
  var ctaState = null;

  function onCta() {
    if (!ctaState || ctaState.disabled) return;
    if (ctaState.kind === 'fix') {
      RLT.actions.setMode('design');
      var issue = RLT.session.firstIssue('error');
      RLT.actions.setUi('validationOpen', true);
      if (issue && issue.elementId) {
        RLT.actions.setPageIndex(issue.pageIndex || 0);
        store.setSelection([issue.elementId]);
        RLT.canvas.scrollToElement(issue.elementId);
      }
      return;
    }
    if (ctaState.kind === 'preview') { RLT.actions.setMode('preview'); return; }
    if (ctaState.kind === 'print') { RLT.print.run(); }
  }

  function renderCta() {
    ctaState = RLT.session.cta();
    dom.ctaButton.innerHTML = RLT.icon(ctaState.icon);
    dom.ctaButton.appendChild(el('span', { text: ctaState.label }));
    dom.ctaButton.disabled = !!ctaState.disabled;
    dom.ctaButton.title = ctaState.disabled ? ctaState.reason : ctaState.label;

    util.clear(dom.ctaReason);
    if (ctaState.reason) {
      dom.ctaReason.innerHTML = RLT.icon(ctaState.disabled ? 'info' : 'warning');
      dom.ctaReason.appendChild(el('span', { text: ctaState.reason }));
    }
  }

  /* ---------------------------------------------------------------------------
     その他メニュー
     ------------------------------------------------------------------------ */
  function buildMenu() {
    var trigger = ui.button({ icon: 'more', ariaLabel: 'その他の操作', className: 'btn--ghost' });
    trigger.style.color = 'var(--color-text-invert)';
    trigger.style.borderColor = 'transparent';

    return ui.menu({
      trigger: trigger,
      build: function (close) {
        var cap = RLT.session.capability;
        return [
          ui.menuTitle('帳票'),
          ui.menuItem({ icon: 'file-plus', label: '新規作成（空の A4 縦）', close: close,
            onClick: RLT.actions.newTemplate }),
          ui.menuItem({ icon: 'preset', label: 'サンプル帳票を読み込む', close: close,
            onClick: RLT.actions.loadSampleTemplate }),

          ui.menuSep(),
          ui.menuTitle('データ'),
          ui.menuItem({ icon: 'database', label: 'サンプル A（判定 OK）を読み込む', close: close,
            onClick: function () { RLT.actions.loadSampleData('sample-a'); } }),
          ui.menuItem({ icon: 'database', label: 'サンプル B（判定 NG）を読み込む', close: close,
            onClick: function () { RLT.actions.loadSampleData('sample-b'); } }),
          ui.menuItem({ icon: 'open', label: 'データ JSON を読み込む', close: close,
            onClick: RLT.actions.loadDataFile }),

          ui.menuSep(),
          ui.menuTitle('ヘルプ'),
          ui.menuItem({ icon: 'keyboard', label: 'キーボード操作の一覧', close: close,
            onClick: showShortcuts }),
          ui.menuItem({ icon: 'help', label: 'このツールについて', close: close, onClick: showAbout }),

          ui.menuSep(),
          ui.menuTitle('取り扱い注意'),
          ui.menuItem({
            icon: 'trash', label: 'このページの部品をすべて削除', danger: true, close: close,
            disabled: RLT.session.elementCount() === 0,
            reason: '削除できる部品がありません',
            onClick: RLT.actions.clearPage
          }),
          ui.menuItem({
            icon: 'trash', label: 'ブラウザ内の下書き保存を消す', danger: true, close: close,
            onClick: RLT.actions.forgetAutosave
          }),
          ui.menuHint('削除はすべて、実行後に画面下の「取り消す」で戻せます。')
        ];
      }
    });
  }

  /* ---------------------------------------------------------------------------
     ヘルプ
     ------------------------------------------------------------------------ */
  var SHORTCUTS = [
    { keys: ['Ctrl', 'Z'], label: '取り消す' },
    { keys: ['Ctrl', 'Shift', 'Z'], label: 'やり直す' },
    { keys: ['Ctrl', 'C'], label: 'コピー' },
    { keys: ['Ctrl', 'V'], label: '貼り付け' },
    { keys: ['Ctrl', 'D'], label: '複製' },
    { keys: ['Ctrl', 'A'], label: 'すべて選択' },
    { keys: ['Ctrl', 'G'], label: 'グループ化' },
    { keys: ['Ctrl', 'Shift', 'G'], label: 'グループ解除' },
    { keys: ['Ctrl', 'S'], label: 'テンプレートを保存' },
    { keys: ['Ctrl', 'P'], label: '印刷（プレビューへ自動で切替）' },
    { keys: ['Delete'], label: '選択中の部品を削除' },
    { keys: ['←', '→', '↑', '↓'], label: '0.5 mm 動かす' },
    { keys: ['Shift', '←→↑↓'], label: '5 mm 動かす' },
    { keys: ['Shift', 'クリック'], label: '選択を追加・解除' },
    { keys: ['Shift', 'ドラッグ'], label: '角ハンドルで縦横比を保持' },
    { keys: ['Alt', 'ドラッグ'], label: '吸着を一時的に切る' },
    { keys: ['ダブルクリック'], label: 'グループの中に入る' },
    { keys: ['Esc'], label: '選択解除／グループから出る' }
  ];

  function showShortcuts() {
    ui.dialog({
      title: 'キーボードとマウスの操作',
      icon: 'keyboard',
      body: el('div', { class: 'shortcut-grid' }, SHORTCUTS.map(function (s) {
        return el('div', { class: 'shortcut-row' }, [
          el('span', { text: s.label }),
          el('span', { class: 'shortcut-row__keys' }, s.keys.map(function (k) {
            return el('kbd', { text: k });
          }))
        ]);
      })),
      actions: [{ label: '閉じる', primary: true }]
    });
  }

  function showAbout() {
    var template = store.state.template;
    ui.dialog({
      title: 'このツールについて',
      icon: 'help',
      body: el('div', {}, [
        el('p', { text: 'DB や別ツールから取得済みのデータを、作成した帳票レイアウトへ割り当てて表示・印刷するためのツールです。データの入力・DB 登録・合否判定は行いません。' }),
        el('dl', { style: { display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', margin: '16px 0 0', fontSize: 'var(--font-size-sm)' } }, [
          el('dt', { text: 'テンプレート ID' }), el('dd', { style: { margin: 0, fontFamily: 'var(--font-mono)' }, text: template.templateId }),
          el('dt', { text: 'テンプレート版' }), el('dd', { style: { margin: 0 }, text: template.templateVersion }),
          el('dt', { text: 'スキーマ版' }), el('dd', { style: { margin: 0 }, text: template.schemaVersion + '（対応版 ' + RLT.model.SUPPORTED_SCHEMA_VERSIONS.join(' / ') + '）' }),
          el('dt', { text: '座標単位' }), el('dd', { style: { margin: 0 }, text: 'mm（画面倍率を変えても内部寸法は変わりません）' }),
          el('dt', { text: 'データ出典' }), el('dd', { style: { margin: 0 }, text: store.state.data.sourceName })
        ]),
        el('p', { style: { marginTop: '16px', color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' },
          text: 'テンプレートには接続文字列・認証情報・実サーバー名を保存しません。外部共有する場合も社内固有値を含めない構成です。' })
      ]),
      actions: [{ label: '閉じる', primary: true }]
    });
  }

  /* ---------------------------------------------------------------------------
     再描画
     ------------------------------------------------------------------------ */
  function render() {
    var state = store.state;
    if (document.activeElement !== dom.nameInput) {
      dom.nameInput.value = state.template ? state.template.name : '';
    }
    dom.nameInput.size = Math.max(8, Math.min(30, (dom.nameInput.value || '').length + 2));

    var parts = [];
    if (state.dirty) parts.push('未保存の変更があります');
    if (state.lastSavedAt) parts.push('最終保存 ' + state.lastSavedAt);
    dom.dirty.textContent = parts.join(' ／ ');

    renderModeSwitch();
    renderCta();
  }

  RLT.header = { mount: mount, render: render, showShortcuts: showShortcuts };
})(window.RLT);
