/* =============================================================================
   ui.js — 画面共通の小さな部品
   ここでしか DOM の作法を決めない。各パネルはこれを組み合わせるだけにする。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var el = util.el;

  /* ---------------------------------------------------------------------------
     ボタン
     ------------------------------------------------------------------------ */

  /**
   * @param {object} o { icon, label, title, className, disabled, reason, onClick, pressed }
   * 使えないときは disabled にしたうえで、理由を title と data-reason に必ず入れる（ルール4）
   */
  function button(o) {
    var classes = ['btn'];
    if (o.className) classes.push(o.className);
    if (!o.label) classes.push('btn--icon');

    var node = el('button', {
      type: 'button',
      class: classes.join(' '),
      title: o.disabled ? (o.reason || o.title || '') : (o.title || o.label || ''),
      'aria-label': o.ariaLabel || o.label || o.title || ''
    });
    if (o.icon) node.innerHTML = RLT.icon(o.icon);
    if (o.label) node.appendChild(el('span', { text: o.label }));
    if (o.pressed !== undefined) node.setAttribute('aria-pressed', String(!!o.pressed));
    if (o.disabled) {
      node.disabled = true;
      node.dataset.reason = o.reason || '';
    } else if (o.onClick) {
      node.addEventListener('click', o.onClick);
    }
    return node;
  }

  /* ---------------------------------------------------------------------------
     メニュー（開閉と外側クリック）
     ------------------------------------------------------------------------ */
  var openMenus = [];

  function closeAllMenus() {
    openMenus.slice().forEach(function (m) { m.close(); });
  }

  document.addEventListener('pointerdown', function (event) {
    openMenus.slice().forEach(function (menu) {
      if (!menu.root.contains(event.target)) menu.close();
    });
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && openMenus.length) {
      closeAllMenus();
      event.stopPropagation();
    }
  });

  /**
   * @param {object} o { trigger:HTMLElement, build:function(close):Node[] , align }
   */
  function menu(o) {
    var panel = el('div', { class: 'menu', hidden: true, role: 'menu' });
    var root = el('div', { class: 'menu-anchor' }, [o.trigger, panel]);
    var entry = { root: root, close: close };

    function close() {
      panel.hidden = true;
      o.trigger.setAttribute('aria-expanded', 'false');
      var i = openMenus.indexOf(entry);
      if (i >= 0) openMenus.splice(i, 1);
    }
    function open() {
      closeAllMenus();
      util.clear(panel);
      util.append(panel, o.build(close));
      panel.hidden = false;
      o.trigger.setAttribute('aria-expanded', 'true');
      openMenus.push(entry);
    }

    o.trigger.setAttribute('aria-haspopup', 'true');
    o.trigger.setAttribute('aria-expanded', 'false');
    o.trigger.addEventListener('click', function (event) {
      event.stopPropagation();
      if (panel.hidden) open(); else close();
    });
    return root;
  }

  function menuItem(o) {
    var node = el('button', {
      type: 'button',
      class: 'menu__item' + (o.danger ? ' menu__item--danger' : ''),
      title: o.disabled ? (o.reason || '') : (o.title || ''),
      role: 'menuitem'
    });
    if (o.icon) node.innerHTML = RLT.icon(o.icon);
    node.appendChild(el('span', { text: o.label }));
    if (o.hint) node.appendChild(el('span', {
      style: { marginLeft: 'auto', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-faint)' },
      text: o.hint
    }));
    if (o.disabled) node.disabled = true;
    else if (o.onClick) node.addEventListener('click', function () { o.onClick(); if (o.close) o.close(); });
    return node;
  }

  function menuTitle(text) { return el('div', { class: 'menu__section-title', text: text }); }
  function menuSep() { return el('div', { class: 'menu__sep' }); }
  function menuHint(text) { return el('div', { class: 'menu__hint', text: text }); }

  /* ---------------------------------------------------------------------------
     折りたたみセクション（詳細は初期状態で閉じる。ルール1）
     ------------------------------------------------------------------------ */
  function section(o) {
    var body = el('div', { class: 'section__body' });
    util.append(body, o.body);
    var head = el('button', {
      type: 'button', class: 'section__head',
      'aria-expanded': String(!!o.open)
    }, [
      o.collapsible === false ? null : el('span', { class: 'section__chevron', html: RLT.icon('chevron') }),
      el('span', { text: o.title }),
      o.count ? el('span', { class: 'section__count', text: o.count }) : null
    ]);
    var root = el('div', {
      class: 'section' + (o.collapsible === false ? ' section--static' : ''),
      dataset: { open: String(!!o.open) }
    }, [head, body]);

    if (o.collapsible !== false) {
      head.addEventListener('click', function () {
        var next = root.dataset.open !== 'true';
        root.dataset.open = String(next);
        head.setAttribute('aria-expanded', String(next));
        if (o.onToggle) o.onToggle(next);
      });
    }
    return root;
  }

  /* ---------------------------------------------------------------------------
     フォーム
     ------------------------------------------------------------------------ */
  function field(o) {
    return el('div', { class: 'field' }, [
      o.label ? el('label', { class: 'field__label', for: o.id || null }, [
        el('span', { text: o.label }),
        o.labelExtra || null
      ]) : null,
      o.control,
      o.hint ? el('div', { class: 'field__hint', text: o.hint }) : null
    ]);
  }

  /** 数値入力。単位を必ず表示する（ルール6） */
  function numberInput(o) {
    var input = el('input', {
      class: 'input', type: 'number', id: o.id || null, 'data-field-key': o.key || null,
      value: o.value === null || o.value === undefined ? '' : o.value,
      step: o.step === undefined ? 0.1 : o.step,
      min: o.min === undefined ? null : o.min,
      max: o.max === undefined ? null : o.max,
      disabled: o.disabled || false,
      title: o.disabled ? (o.reason || '') : (o.title || '')
    });
    var commit = function () {
      var n = util.numberOrNull(input.value);
      if (n === null) { input.value = o.value; return; }
      o.onChange(n);
    };
    input.addEventListener('change', commit);
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { commit(); input.blur(); }
      event.stopPropagation();
    });
    if (!o.unit) return input;
    return el('div', { class: 'input-unit' }, [input, el('span', { class: 'input-unit__suffix', text: o.unit })]);
  }

  function textInput(o) {
    var input = el('input', {
      class: 'input', type: 'text', id: o.id || null, 'data-field-key': o.key || null,
      value: o.value === null || o.value === undefined ? '' : o.value,
      placeholder: o.placeholder || '',
      disabled: o.disabled || false,
      title: o.disabled ? (o.reason || '') : (o.title || '')
    });
    input.addEventListener('change', function () { o.onChange(input.value); });
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { o.onChange(input.value); input.blur(); }
      event.stopPropagation();
    });
    return input;
  }

  function textArea(o) {
    var input = el('textarea', {
      class: 'textarea', id: o.id || null, rows: o.rows || 3, 'data-field-key': o.key || null,
      placeholder: o.placeholder || ''
    });
    input.value = o.value || '';
    input.addEventListener('change', function () { o.onChange(input.value); });
    input.addEventListener('keydown', function (event) { event.stopPropagation(); });
    return input;
  }

  function select(o) {
    var node = el('select', {
      class: 'select', id: o.id || null, 'data-field-key': o.key || null,
      disabled: o.disabled || false
    });
    o.options.forEach(function (option) {
      node.appendChild(el('option', {
        value: option.value, text: option.label,
        selected: String(option.value) === String(o.value)
      }));
    });
    node.addEventListener('change', function () { o.onChange(node.value); });
    return node;
  }

  function checkbox(o) {
    var input = el('input', { type: 'checkbox', checked: !!o.value, disabled: o.disabled || false });
    input.addEventListener('change', function () { o.onChange(input.checked); });
    return el('label', { class: 'checkbox', title: o.title || '' }, [input, el('span', { text: o.label })]);
  }

  function colorInput(o) {
    var input = el('input', { class: 'input', type: 'color', value: o.value || '#000000' });
    input.addEventListener('change', function () { o.onChange(input.value); });
    var wrap = el('div', { class: 'field__row' }, [input]);
    if (o.allowEmpty) {
      wrap.appendChild(button({
        icon: 'x', title: '色を外す（透明にする）', className: 'btn--ghost',
        onClick: function () { o.onChange(''); }
      }));
    }
    return wrap;
  }

  /** 排他選択。アイコンだけにせず、必ず読み上げ用のラベルを持たせる */
  function segmented(o) {
    var node = el('div', { class: 'segmented', role: 'group', 'aria-label': o.ariaLabel || '' });
    o.options.forEach(function (option) {
      var btn = el('button', {
        type: 'button', class: 'segmented__btn',
        'aria-pressed': String(String(option.value) === String(o.value)),
        title: option.title || option.label,
        'aria-label': option.label
      });
      if (option.icon) btn.innerHTML = RLT.icon(option.icon);
      else btn.appendChild(el('span', { text: option.label }));
      btn.addEventListener('click', function () { o.onChange(option.value); });
      node.appendChild(btn);
    });
    return node;
  }

  /* ---------------------------------------------------------------------------
     状態チップ（アイコン＋文字＋色。ルール3）
     ------------------------------------------------------------------------ */
  function chip(o) {
    var tag = o.onClick ? 'button' : 'span';
    var node = el(tag, {
      class: 'chip chip--' + (o.tone || 'muted') + (o.onClick ? ' chip--button' : ''),
      title: o.title || '',
      type: o.onClick ? 'button' : null
    });
    if (o.icon) node.innerHTML = RLT.icon(o.icon);
    node.appendChild(el('span', { text: o.label }));
    if (o.onClick) node.addEventListener('click', o.onClick);
    return node;
  }

  /* ---------------------------------------------------------------------------
     ダイアログ
     ------------------------------------------------------------------------ */
  var dialogHost = null;
  function mountDialogHost(node) { dialogHost = node; }

  /**
   * @param {object} o { title, icon, body, actions:[{label, primary, onClick}], note }
   */
  function dialog(o) {
    if (!dialogHost) return null;
    var backdrop = el('div', { class: 'dialog-backdrop' });
    var panel = el('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title });

    function close() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      document.removeEventListener('keydown', onKey, true);
    }
    function onKey(event) {
      if (event.key === 'Escape') { event.stopPropagation(); close(); }
    }

    panel.appendChild(el('div', { class: 'dialog__head' }, [
      o.icon ? el('span', { html: RLT.icon(o.icon) }) : null,
      el('h2', { class: 'dialog__title', text: o.title }),
      button({ icon: 'x', className: 'btn--ghost', ariaLabel: '閉じる', onClick: close })
    ]));
    var body = el('div', { class: 'dialog__body' });
    util.append(body, typeof o.body === 'function' ? o.body(close) : o.body);
    panel.appendChild(body);

    if (o.actions && o.actions.length) {
      var foot = el('div', { class: 'dialog__foot' });
      if (o.note) foot.appendChild(el('div', { class: 'dialog__foot-note', text: o.note }));
      o.actions.forEach(function (action) {
        foot.appendChild(button({
          label: action.label,
          className: action.primary ? 'btn--primary' : '',
          icon: action.icon,
          onClick: function () {
            if (!action.onClick || action.onClick() !== false) close();
          }
        }));
      });
      panel.appendChild(foot);
    }

    backdrop.appendChild(panel);
    backdrop.addEventListener('pointerdown', function (event) {
      if (event.target === backdrop) close();
    });
    document.addEventListener('keydown', onKey, true);
    dialogHost.appendChild(backdrop);
    return { close: close, panel: panel };
  }

  function emptyState(o) {
    return el('div', { class: 'empty' }, [
      el('span', { html: RLT.icon(o.icon || 'info') }),
      el('div', { class: 'empty__title', text: o.title }),
      o.description ? el('div', { text: o.description }) : null,
      o.action || null
    ]);
  }

  RLT.ui = {
    button: button,
    menu: menu, menuItem: menuItem, menuTitle: menuTitle, menuSep: menuSep, menuHint: menuHint,
    closeAllMenus: closeAllMenus,
    section: section,
    field: field, numberInput: numberInput, textInput: textInput, textArea: textArea,
    select: select, checkbox: checkbox, colorInput: colorInput, segmented: segmented,
    chip: chip,
    dialog: dialog, mountDialogHost: mountDialogHost,
    emptyState: emptyState
  };
})(window.RLT);
