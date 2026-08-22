/* =============================================================================
   toast.js — 取り消し導線つき通知
   危ない操作は確認ダイアログではなく「取り消し」を用意する（基本設計 ルール5）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var container = null;

  function mount(node) { container = node; }

  var ICONS = { ok: 'check-circle', warn: 'warning', danger: 'error', info: 'info' };

  /**
   * @param {object} options { message, level, action:{label, onClick}, timeout }
   */
  function show(options) {
    if (!container) return null;
    var level = options.level || 'info';
    var toast = util.el('div', { class: 'toast toast--' + level, role: 'status' }, [
      util.el('span', { html: RLT.icon(ICONS[level] || 'info') }),
      util.el('span', { class: 'toast__text', text: options.message })
    ]);

    var timer = null;
    function close() {
      if (timer) clearTimeout(timer);
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }

    if (options.action) {
      toast.appendChild(util.el('button', {
        class: 'toast__action', type: 'button', text: options.action.label,
        onclick: function () { close(); options.action.onClick(); }
      }));
    }
    /* 閉じるボタンは「取り消す」より弱く見せ、主要な選択肢を迷わせない */
    toast.appendChild(util.el('button', {
      class: 'toast__close', type: 'button', 'aria-label': '通知を閉じる',
      html: RLT.icon('x'), onclick: close
    }));

    container.appendChild(toast);
    /* 同時表示は 3 件まで。古いものから消し、用紙を覆い隠さない */
    while (container.children.length > 3) container.removeChild(container.firstChild);
    var timeout = options.timeout === undefined ? (options.action ? 7000 : 3600) : options.timeout;
    if (timeout > 0) timer = setTimeout(close, timeout);
    return { close: close };
  }

  RLT.toast = { mount: mount, show: show };
})(window.RLT);
