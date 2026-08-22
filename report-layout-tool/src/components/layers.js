/* =============================================================================
   layers.js — レイヤー一覧（仕様書 14.1）
   表示順と操作可否を管理する。前面のものを上に並べ、画面上の重なりと一致させる。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var ui = RLT.ui;
  var store = RLT.store;
  var el = util.el;

  var dom = {};
  var renamingId = null;

  function mount(node) {
    dom.root = node;
    node.appendChild(el('div', { class: 'panel__head' }, [
      el('h2', { class: 'panel__title', text: 'レイヤー' }),
      el('span', { class: 'panel__subtitle', text: '上ほど前面' })
    ]));
    dom.scroll = el('div', { class: 'panel__scroll' });
    dom.list = el('div', { class: 'layer-list' });
    dom.scroll.appendChild(dom.list);
    node.appendChild(dom.scroll);
    render();
  }

  function metaText(element) {
    var parts = [util.roundMm(element.xMm) + ', ' + util.roundMm(element.yMm) + ' mm'];
    if (element.binding) parts.push(element.binding);
    else parts.push(RLT.model.typeLabel(element.type));
    return parts.join(' ／ ');
  }

  function row(element, index, groupSeq) {
    var state = store.state;
    var selected = state.ui.selection.indexOf(element.id) >= 0;
    var issue = RLT.session.data.issueByElement[element.id];

    var node = el('div', {
      class: 'layer-item' + (selected ? ' is-selected' : ''),
      dataset: { id: element.id, hidden: String(!!element.hidden) },
      title: (element.name || RLT.model.typeLabel(element.type)) + '\n' + metaText(element)
    });

    node.appendChild(el('span', { class: 'layer-item__icon', html: RLT.icon(RLT.model.typeIcon(element.type)) }));

    var text = el('div', { class: 'layer-item__text' });
    if (renamingId === element.id) {
      var input = el('input', { class: 'layer-item__name-input', type: 'text', value: element.name });
      input.addEventListener('keydown', function (event) {
        event.stopPropagation();
        if (event.key === 'Enter') input.blur();
        if (event.key === 'Escape') { renamingId = null; render(); }
      });
      input.addEventListener('blur', function () {
        var value = input.value.trim();
        renamingId = null;
        if (value && value !== element.name) RLT.actions.rename(element.id, value);
        else render();
      });
      text.appendChild(input);
      setTimeout(function () { input.focus(); input.select(); }, 0);
    } else {
      text.appendChild(el('div', { class: 'layer-item__name' }, [
        el('span', { text: element.name || RLT.model.typeLabel(element.type) }),
        issue && issue.level !== 'info'
          ? el('span', {
              style: { marginLeft: '4px', color: issue.level === 'error' ? 'var(--color-danger-600)' : 'var(--color-warn-600)' },
              html: RLT.icon(RLT.validate.LEVEL[issue.level].icon),
              title: RLT.validate.LEVEL[issue.level].label + '：' + issue.message
            })
          : null
      ]));
      text.appendChild(el('div', { class: 'layer-item__meta', text: metaText(element) }));
    }
    node.appendChild(text);

    if (element.groupId) {
      node.appendChild(el('span', {
        class: 'layer-group-mark', text: 'G' + groupSeq,
        title: 'グループ ' + groupSeq + ' に属しています（ダブルクリックで中に入れます）'
      }));
    }

    node.appendChild(ui.button({
      icon: element.hidden ? 'eye-off' : 'eye',
      className: 'layer-item__btn',
      ariaLabel: element.hidden ? '表示する' : '非表示にする',
      title: element.hidden ? '非表示：印刷されません。押すと表示に戻します' : '表示中：押すと非表示にします',
      pressed: element.hidden,
      onClick: function () { RLT.actions.setHidden(element.id, !element.hidden); }
    }));
    node.appendChild(ui.button({
      icon: element.locked ? 'lock' : 'unlock',
      className: 'layer-item__btn',
      ariaLabel: element.locked ? 'ロックを解除' : 'ロックする',
      title: element.locked ? 'ロック中：移動・サイズ変更ができません。押すと解除します'
                            : 'ロックなし：押すと移動できないようにします',
      pressed: element.locked,
      onClick: function () { RLT.actions.setLocked(element.id, !element.locked); }
    }));

    node.addEventListener('click', function (event) {
      if (event.target.closest('.layer-item__btn') || event.target.closest('input')) return;
      var ids = element.groupId && store.state.ui.activeGroup !== element.groupId
        ? RLT.actions.expandGroupSelection([element.id])
        : [element.id];
      if (event.shiftKey) {
        var next = store.state.ui.selection.slice();
        ids.forEach(function (id) {
          var i = next.indexOf(id);
          if (i >= 0) next.splice(i, 1); else next.push(id);
        });
        store.setSelection(next);
      } else {
        store.setSelection(ids);
      }
    });
    node.addEventListener('dblclick', function (event) {
      if (event.target.closest('.layer-item__btn')) return;
      renamingId = element.id;
      render();
    });

    return node;
  }

  function render() {
    if (!dom.list) return;
    util.clear(dom.list);
    var page = store.currentPage();
    if (!page) return;

    if (!page.elements.length) {
      dom.list.appendChild(ui.emptyState({
        icon: 'layers',
        title: 'このページには部品がありません',
        description: '「部品」タブから追加すると、ここに前面から順に並びます。'
      }));
      return;
    }

    /* グループへ通し番号を振り、一覧でも同じ塊だと分かるようにする */
    var groupSeq = {};
    var seq = 0;
    page.elements.forEach(function (element) {
      if (element.groupId && !groupSeq[element.groupId]) {
        seq += 1;
        groupSeq[element.groupId] = seq;
      }
    });

    dom.list.appendChild(el('div', {
      class: 'field__hint',
      style: { marginBottom: 'var(--space-3)' },
      text: '重ね順の変更は上部ツールバーの「重ね順」から行えます。ダブルクリックで名前を変更できます。'
    }));

    page.elements.slice().reverse().forEach(function (element, index) {
      dom.list.appendChild(row(element, index, groupSeq[element.groupId]));
    });
  }

  RLT.layers = { mount: mount, render: render };
})(window.RLT);
