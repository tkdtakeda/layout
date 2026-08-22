/* =============================================================================
   statusbar.js — 画面下の状態表示
   左：いま何ができて、何ができないか（理由つき）。中央：移動・リサイズ中の実測値。
   右：検証結果の件数（アイコン＋文字＋色）。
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

    dom.hint = el('div', { class: 'statusbar__hint' });
    dom.hintIcon = el('span', { html: RLT.icon('bulb') });
    dom.hintText = el('span', { class: 'statusbar__hint-text' });
    dom.hint.appendChild(dom.hintIcon);
    dom.hint.appendChild(dom.hintText);

    dom.readout = el('div', { class: 'statusbar__readout', hidden: true, 'aria-live': 'polite' });
    dom.validation = el('div', { class: 'statusbar__validation' });

    node.appendChild(dom.hint);
    node.appendChild(dom.readout);
    node.appendChild(dom.validation);

    RLT.canvas.setReadoutHandler(setReadout);
    render();
  }

  /* ---------------------------------------------------------------------------
     移動中は座標、リサイズ中は幅と高さを即時表示する（仕様書 6.1）
     ------------------------------------------------------------------------ */
  function setReadout(payload) {
    if (!payload) {
      dom.readout.hidden = true;
      util.clear(dom.readout);
      renderHint();
      return;
    }
    util.clear(dom.readout);
    dom.readout.hidden = false;

    if (payload.x !== undefined) {
      dom.readout.appendChild(el('span', {}, [el('b', { text: 'X ' }), util.mm(payload.x)]));
      dom.readout.appendChild(el('span', {}, [el('b', { text: 'Y ' }), util.mm(payload.y)]));
      dom.readout.appendChild(el('span', {}, [el('b', { text: 'W ' }), util.mm(payload.w)]));
      dom.readout.appendChild(el('span', {}, [el('b', { text: 'H ' }), util.mm(payload.h)]));
      if (payload.count > 1) {
        dom.readout.appendChild(el('span', {}, [el('b', { text: '選択 ' }), payload.count + ' 部品']));
      }
    }

    if (payload.warning) {
      dom.hintIcon.innerHTML = RLT.icon('warning');
      dom.hintIcon.style.color = 'var(--color-danger-600)';
      dom.hintText.textContent = payload.warning;
    } else if (payload.note) {
      dom.hintIcon.innerHTML = RLT.icon('magnet');
      dom.hintIcon.style.color = 'var(--color-accent-600)';
      dom.hintText.textContent = payload.note;
    } else if (payload.hint) {
      dom.hintIcon.innerHTML = RLT.icon('info');
      dom.hintIcon.style.color = '';
      dom.hintText.textContent = payload.hint;
    }
  }

  function renderHint() {
    dom.hintIcon.innerHTML = RLT.icon('bulb');
    dom.hintIcon.style.color = '';
    dom.hintText.textContent = RLT.session.selectionHint();
  }

  /* ---------------------------------------------------------------------------
     検証結果（状態は色だけで伝えない。ルール3）
     ------------------------------------------------------------------------ */
  function renderValidation() {
    util.clear(dom.validation);
    var counts = RLT.session.data.summary;
    var total = counts.error + counts.warn + counts.info;

    if (store.state.ui.mode !== 'design') {
      dom.validation.appendChild(ui.chip({
        tone: 'info', icon: 'printer', label: '出力用の表示（編集用の表示は含みません）'
      }));
      return;
    }

    if (!total) {
      dom.validation.appendChild(ui.chip({
        tone: 'ok', icon: 'check-circle', label: '指摘なし',
        title: '用紙外・未割り当て・重なり・列定義などを確認しました',
        onClick: function () { RLT.validationPanel.setFilter('all'); }
      }));
      return;
    }

    [
      { key: 'error', tone: 'danger', icon: 'error', label: 'エラー' },
      { key: 'warn', tone: 'warn', icon: 'warning', label: '警告' },
      { key: 'info', tone: 'info', icon: 'info', label: '情報' }
    ].forEach(function (item) {
      if (!counts[item.key]) return;
      dom.validation.appendChild(ui.chip({
        tone: item.tone, icon: item.icon,
        label: item.label + ' ' + counts[item.key] + ' 件',
        title: 'クリックすると該当箇所の一覧を開きます',
        onClick: function () { RLT.validationPanel.setFilter(item.key); }
      }));
    });
  }

  function render() {
    if (!dom.root) return;
    renderHint();
    renderValidation();
  }

  RLT.statusbar = { mount: mount, render: render, setReadout: setReadout };
})(window.RLT);
