/* =============================================================================
   toolbar.js — 上部ツールバー
   頻繁に使う操作だけを常時表示し、たまにしか使わないものはメニューへ入れる（ルール1）。
   使えない操作は disabled にし、理由を title とステータスバーへ出す（ルール4）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var ui = RLT.ui;
  var store = RLT.store;
  var el = util.el;

  var root = null;

  function mount(node) { root = node; render(); }

  function sep() { return el('div', { class: 'toolbar__sep' }); }
  function group(children) { return el('div', { class: 'toolbar__group' }, children); }

  function actionButton(o) {
    var cap = RLT.session.capability(o.capability);
    return ui.button({
      icon: o.icon, label: o.label, title: o.title,
      className: o.className,
      disabled: !cap.enabled, reason: cap.reason,
      onClick: o.onClick
    });
  }

  /* ---------------------------------------------------------------------------
     整列メニュー（仕様書 12.4 / 12.5）
     ------------------------------------------------------------------------ */
  function alignMenu() {
    var trigger = ui.button({ icon: 'align-left', label: '整列', title: '整列と均等配置' });
    trigger.appendChild(el('span', { class: 'section__chevron', html: RLT.icon('chevron-down') }));

    return ui.menu({
      trigger: trigger,
      build: function (close) {
        var alignCap = RLT.session.capability('align');
        var distCap = RLT.session.capability('distribute');

        function row(title, items, cap) {
          return el('div', {}, [
            ui.menuTitle(title),
            el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--space-2)', padding: '0 var(--space-3) var(--space-2)' } },
              items.map(function (item) {
                return ui.button({
                  icon: item.icon, title: item.label, ariaLabel: item.label,
                  disabled: !cap.enabled, reason: cap.reason,
                  onClick: function () { item.run(); close(); }
                });
              }))
          ]);
        }

        return [
          row('左右をそろえる', [
            { icon: 'align-left', label: '左揃え', run: function () { RLT.actions.align('left'); } },
            { icon: 'align-center-h', label: '水平中央揃え', run: function () { RLT.actions.align('centerX'); } },
            { icon: 'align-right', label: '右揃え', run: function () { RLT.actions.align('right'); } }
          ], alignCap),
          row('上下をそろえる', [
            { icon: 'align-top', label: '上揃え', run: function () { RLT.actions.align('top'); } },
            { icon: 'align-middle', label: '垂直中央揃え', run: function () { RLT.actions.align('centerY'); } },
            { icon: 'align-bottom', label: '下揃え', run: function () { RLT.actions.align('bottom'); } }
          ], alignCap),
          row('大きさをそろえる（最初に選んだ部品が基準）', [
            { icon: 'same-size', label: '同じ幅', run: function () { RLT.actions.align('sameWidth'); } },
            { icon: 'same-size', label: '同じ高さ', run: function () { RLT.actions.align('sameHeight'); } },
            { icon: 'same-size', label: '同じサイズ', run: function () { RLT.actions.align('sameSize'); } }
          ], alignCap),
          ui.menuSep(),
          ui.menuTitle('均等に並べる'),
          ui.menuItem({
            icon: 'dist-h', label: '横方向に均等配置', close: close,
            disabled: !distCap.enabled, reason: distCap.reason,
            onClick: function () { RLT.actions.distribute('h'); }
          }),
          ui.menuItem({
            icon: 'dist-v', label: '縦方向に均等配置', close: close,
            disabled: !distCap.enabled, reason: distCap.reason,
            onClick: function () { RLT.actions.distribute('v'); }
          }),
          ui.menuItem({
            icon: 'ruler', label: '間隔を指定して並べる…', close: close,
            disabled: !RLT.session.capability('align').enabled,
            reason: RLT.session.capability('align').reason,
            onClick: showGapDialog
          }),
          ui.menuHint(alignCap.enabled ? alignCap.reason : alignCap.reason)
        ];
      }
    });
  }

  function showGapDialog() {
    var gap = 5;
    var axis = 'h';
    ui.dialog({
      title: '間隔を指定して並べる',
      icon: 'ruler',
      body: el('div', {}, [
        ui.field({
          label: '並べる向き',
          control: ui.segmented({
            value: axis, ariaLabel: '並べる向き',
            options: [{ value: 'h', label: '横に並べる', icon: 'dist-h' }, { value: 'v', label: '縦に並べる', icon: 'dist-v' }],
            onChange: function (v) { axis = v; }
          })
        }),
        ui.field({
          label: '部品と部品の間隔',
          control: ui.numberInput({
            value: gap, step: 0.5, min: 0, unit: 'mm',
            onChange: function (v) { gap = v; }
          }),
          hint: '選択中の部品を、左上のものから順に指定間隔で並べ直します。'
        })
      ]),
      actions: [
        { label: 'キャンセル' },
        { label: 'この間隔で並べる', primary: true, onClick: function () { RLT.actions.distribute(axis, gap); } }
      ]
    });
  }

  /* ---------------------------------------------------------------------------
     重ね順メニュー（仕様書 14.1）
     ------------------------------------------------------------------------ */
  function orderMenu() {
    var trigger = ui.button({ icon: 'layers', label: '重ね順', title: '重ね順を変更' });
    trigger.appendChild(el('span', { class: 'section__chevron', html: RLT.icon('chevron-down') }));
    return ui.menu({
      trigger: trigger,
      build: function (close) {
        var cap = RLT.session.capability('order');
        var items = [
          { icon: 'front', label: '最前面へ移動', op: 'front' },
          { icon: 'forward', label: '1 つ前面へ', op: 'forward' },
          { icon: 'backward', label: '1 つ背面へ', op: 'backward' },
          { icon: 'back', label: '最背面へ移動', op: 'back' }
        ].map(function (item) {
          return ui.menuItem({
            icon: item.icon, label: item.label, close: close,
            disabled: !cap.enabled, reason: cap.reason,
            onClick: function () { RLT.actions.reorder(item.op); }
          });
        });
        return items.concat([ui.menuHint(cap.reason)]);
      }
    });
  }

  /* ---------------------------------------------------------------------------
     ページ（仕様書 6）
     ------------------------------------------------------------------------ */
  function pageControls() {
    var state = store.state;
    var chips = el('div', { class: 'page-chips' });
    state.template.pages.forEach(function (page, index) {
      var chip = el('button', {
        class: 'page-chip', type: 'button',
        'aria-pressed': String(index === state.ui.pageIndex),
        title: 'ページ ' + (index + 1) + '（' + util.counted(page.elements.length, '部品') + '）',
        text: String(index + 1)
      });
      chip.addEventListener('click', function () { RLT.actions.setPageIndex(index); });
      chips.appendChild(chip);
    });

    var trigger = ui.button({ icon: 'page', ariaLabel: 'ページの操作', title: 'ページの追加・複製・削除' });
    var menu = ui.menu({
      trigger: trigger,
      build: function (close) {
        var delCap = RLT.session.capability('deletePage');
        return [
          ui.menuTitle('ページ'),
          ui.menuItem({ icon: 'plus', label: '空のページを追加', close: close, onClick: RLT.actions.addPage }),
          ui.menuItem({ icon: 'duplicate', label: 'このページを複製', close: close, onClick: RLT.actions.duplicatePage }),
          ui.menuSep(),
          ui.menuItem({
            icon: 'trash', label: 'このページを削除', danger: true, close: close,
            disabled: !delCap.enabled, reason: delCap.reason,
            onClick: RLT.actions.deletePage
          }),
          ui.menuHint(delCap.enabled ? '削除しても、画面下の「取り消す」で戻せます。' : delCap.reason)
        ];
      }
    });

    return group([
      el('span', { class: 'toolbar__label', text: 'ページ' }),
      chips, menu
    ]);
  }

  /* ---------------------------------------------------------------------------
     表示（グリッド・スナップ・ズーム）
     ------------------------------------------------------------------------ */
  function viewControls() {
    var state = store.state;

    var gridBtn = ui.button({
      icon: 'grid', ariaLabel: 'グリッドを表示', pressed: state.ui.showGrid,
      title: state.ui.showGrid ? 'グリッド表示：オン（' + state.ui.gridMm + ' mm 間隔）'
                               : 'グリッド表示：オフ',
      onClick: function () { RLT.actions.toggleUi('showGrid'); }
    });
    var snapBtn = ui.button({
      icon: 'magnet', ariaLabel: '吸着', pressed: state.ui.snapEnabled,
      title: state.ui.snapEnabled ? '吸着：オン（Alt を押している間は一時的に切れます）' : '吸着：オフ',
      onClick: function () { RLT.actions.toggleUi('snapEnabled'); }
    });

    var zoomValue = el('span', {
      class: 'zoom__value', text: Math.round(state.ui.zoom * 100) + ' %'
    });
    function setZoom(next) {
      store.update(['ui'], function (s) {
        s.ui.zoomMode = 'manual';
        s.ui.zoom = util.clamp(next, 0.1, 4);
        return true;
      });
    }
    var zoom = el('div', { class: 'zoom' }, [
      ui.button({ icon: 'minus', ariaLabel: '縮小', title: '縮小', onClick: function () { setZoom(state.ui.zoom - 0.1); } }),
      zoomValue,
      ui.button({ icon: 'plus', ariaLabel: '拡大', title: '拡大', onClick: function () { setZoom(state.ui.zoom + 0.1); } }),
      ui.button({
        icon: 'zoom', label: '全体', title: '用紙全体が入る倍率に合わせる',
        pressed: state.ui.zoomMode === 'fit',
        onClick: function () {
          store.update(['ui'], function (s) { s.ui.zoomMode = 'fit'; return true; });
        }
      })
    ]);

    return group([gridBtn, snapBtn, sep(), zoom]);
  }

  /* ---------------------------------------------------------------------------
     再描画
     ------------------------------------------------------------------------ */
  function render() {
    if (!root || !store.state.template) return;
    util.clear(root);
    var state = store.state;

    if (state.ui.mode === 'preview') {
      root.appendChild(group([
        el('span', { class: 'toolbar__label', text: '印刷される状態を表示しています。編集用の枠線・グリッド・警告は出力されません。' })
      ]));
      root.appendChild(el('div', { class: 'toolbar__spacer' }));
      root.appendChild(pageControls());
      root.appendChild(sep());
      root.appendChild(viewControls());
      return;
    }

    root.appendChild(group([
      ui.button({ icon: 'open', label: '開く', title: 'テンプレート JSON を読み込む',
        onClick: RLT.actions.loadTemplateFile }),
      ui.button({ icon: 'save', label: '保存', title: 'テンプレート JSON を保存する（Ctrl+S）',
        onClick: RLT.actions.saveTemplateFile })
    ]));
    root.appendChild(sep());

    root.appendChild(group([
      actionButton({ icon: 'undo', capability: 'undo', title: '取り消す（Ctrl+Z）',
        onClick: RLT.actions.undo }),
      actionButton({ icon: 'redo', capability: 'redo', title: 'やり直す（Ctrl+Shift+Z）',
        onClick: RLT.actions.redo })
    ]));
    root.appendChild(sep());

    root.appendChild(group([
      actionButton({ icon: 'duplicate', capability: 'duplicate', title: '複製（Ctrl+D）',
        onClick: RLT.actions.duplicateSelection }),
      actionButton({ icon: 'trash', capability: 'delete', title: '削除（Delete）',
        onClick: RLT.actions.deleteSelection })
    ]));
    root.appendChild(sep());

    root.appendChild(group([alignMenu(), orderMenu()]));
    root.appendChild(sep());

    root.appendChild(group([
      actionButton({ icon: 'group', capability: 'group', title: 'グループ化（Ctrl+G）',
        onClick: RLT.actions.group }),
      actionButton({ icon: 'unlink', capability: 'ungroup', title: 'グループ解除（Ctrl+Shift+G）',
        onClick: RLT.actions.ungroup })
    ]));

    root.appendChild(el('div', { class: 'toolbar__spacer' }));
    root.appendChild(pageControls());
    root.appendChild(sep());
    root.appendChild(viewControls());
  }

  RLT.toolbar = { mount: mount, render: render };
})(window.RLT);
