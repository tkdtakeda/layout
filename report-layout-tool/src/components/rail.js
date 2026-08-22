/* =============================================================================
   rail.js — 左レール（部品 / データ / レイヤー）
   3 つの一覧を縦に積まず 1 列のタブへまとめ、キャンバスへ面積を回す（ルール1）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var store = RLT.store;
  var el = util.el;

  var TABS = [
    { id: 'palette', label: '部品', icon: 'palette' },
    { id: 'data', label: 'データ', icon: 'database' },
    { id: 'layers', label: 'レイヤー', icon: 'layers' }
  ];

  var dom = {};

  function mount(node) {
    dom.root = node;
    dom.tabs = el('div', { class: 'tabs', role: 'tablist' });
    node.appendChild(dom.tabs);

    dom.panels = {};
    TABS.forEach(function (tab) {
      var panel = el('div', { class: 'tabpanel', role: 'tabpanel', id: 'rail-panel-' + tab.id });
      dom.panels[tab.id] = panel;
      node.appendChild(panel);
    });

    RLT.palette.mount(dom.panels.palette);
    RLT.dataPanel.mount(dom.panels.data);
    RLT.layers.mount(dom.panels.layers);
    render();
  }

  function badgeFor(tabId) {
    var state = store.state;
    if (tabId === 'layers') {
      var page = store.currentPage();
      return page ? String(page.elements.length) : null;
    }
    if (tabId === 'data') {
      var unbound = 0;
      RLT.session.data.issues.forEach(function (i) {
        if (i.code === 'unbound' || i.code === 'missing-binding') unbound += 1;
      });
      return unbound ? String(unbound) : null;
    }
    return null;
  }

  function render() {
    var active = store.state.ui.railTab;
    util.clear(dom.tabs);

    TABS.forEach(function (tab) {
      var badge = badgeFor(tab.id);
      var btn = el('button', {
        class: 'tabs__btn', type: 'button', role: 'tab',
        'aria-selected': String(active === tab.id),
        'aria-controls': 'rail-panel-' + tab.id,
        title: tab.label
      });
      btn.innerHTML = RLT.icon(tab.icon);
      btn.appendChild(el('span', {}, [
        el('span', { text: tab.label }),
        badge ? el('span', { class: 'tabs__badge', text: badge, title: labelForBadge(tab.id, badge) }) : null
      ]));
      btn.addEventListener('click', function () { RLT.actions.setUi('railTab', tab.id); });
      dom.tabs.appendChild(btn);

      dom.panels[tab.id].classList.toggle('is-active', active === tab.id);
    });
  }

  function labelForBadge(tabId, badge) {
    if (tabId === 'layers') return 'このページの部品 ' + badge + ' 件';
    if (tabId === 'data') return 'データ割り当ての問題 ' + badge + ' 件';
    return badge;
  }

  RLT.rail = { mount: mount, render: render };
})(window.RLT);
