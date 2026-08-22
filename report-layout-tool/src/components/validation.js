/* =============================================================================
   validation.js — 検証結果パネル（仕様書 21）
   エラーは保存時にまとめて出すだけでなく、発生箇所へ飛べるようにする（仕様書 6.1）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var ui = RLT.ui;
  var store = RLT.store;
  var el = util.el;

  var dom = {};
  var filter = 'all';

  function mount(workspace) {
    dom.panel = el('div', { class: 'validation-panel', hidden: true, role: 'region', 'aria-label': '検証結果' });
    dom.head = el('div', { class: 'validation-panel__head' });
    dom.list = el('div', { class: 'validation-panel__list' });
    dom.panel.appendChild(dom.head);
    dom.panel.appendChild(dom.list);
    workspace.appendChild(dom.panel);
    render();
  }

  function setFilter(level) {
    filter = level;
    RLT.actions.setUi('validationOpen', true);
    render();
  }

  function close() { RLT.actions.setUi('validationOpen', false); }

  function renderHead(counts, total) {
    util.clear(dom.head);
    dom.head.appendChild(el('span', { class: 'validation-panel__title', text: 'レイアウト検証' }));

    dom.head.appendChild(ui.button({
      icon: 'x', className: 'btn--ghost', ariaLabel: '検証結果を閉じる', onClick: close
    }));

    var group = el('div', { class: 'validation-panel__filters' });
    [
      { level: 'all', tone: 'muted', icon: 'check', label: 'すべて ' + total },
      { level: 'error', tone: 'danger', icon: 'error', label: 'エラー ' + counts.error },
      { level: 'warn', tone: 'warn', icon: 'warning', label: '警告 ' + counts.warn },
      { level: 'info', tone: 'info', icon: 'info', label: '情報 ' + counts.info }
    ].forEach(function (item) {
      var chip = ui.chip({
        tone: item.tone, icon: item.icon, label: item.label,
        title: filter === item.level ? '表示中' : 'この分類だけを表示',
        onClick: function () { setFilter(item.level); }
      });
      if (filter === item.level) chip.style.outline = '2px solid var(--color-primary-500)';
      group.appendChild(chip);
    });
    dom.head.appendChild(group);
  }

  function issueRow(issue) {
    var meta = RLT.validate.LEVEL[issue.level];
    var node = el('button', { class: 'issue issue--' + issue.level, type: 'button' });
    node.innerHTML = '<span class="issue__icon">' + RLT.icon(meta.icon) + '</span>';
    node.appendChild(el('div', { class: 'issue__text' }, [
      el('div', { class: 'issue__msg' }, [
        el('span', { class: 'issue__level', text: '[' + meta.label + '] ' }),
        el('span', { text: issue.message })
      ]),
      /* 根拠を必ず併記する（ルール6） */
      el('div', { class: 'issue__reason', text: issue.reason }),
      el('div', {
        class: 'issue__where',
        text: (issue.pageIndex !== null ? 'ページ ' + (issue.pageIndex + 1) : '') +
              (issue.elementId ? ' ／ ' + issue.elementId : '')
      })
    ]));
    node.title = issue.elementId ? 'この部品を選択して表示します' : '';
    node.addEventListener('click', function () {
      if (issue.pageIndex !== null && issue.pageIndex !== store.state.ui.pageIndex) {
        RLT.actions.setPageIndex(issue.pageIndex);
      }
      if (issue.elementId) {
        RLT.actions.setMode('design');
        store.setSelection([issue.elementId]);
        RLT.canvas.scrollToElement(issue.elementId);
      }
    });
    return node;
  }

  function render() {
    if (!dom.panel) return;
    var state = store.state;
    var issues = RLT.session.data.issues;
    var counts = RLT.session.data.summary;
    var visible = state.ui.validationOpen && state.ui.mode === 'design';
    dom.panel.hidden = !visible;
    if (!visible) return;

    renderHead(counts, issues.length);
    util.clear(dom.list);

    var filtered = issues.filter(function (i) { return filter === 'all' || i.level === filter; });
    if (!filtered.length) {
      dom.list.appendChild(ui.emptyState({
        icon: 'check-circle',
        title: issues.length ? 'この分類の指摘はありません' : '指摘はありません',
        description: issues.length
          ? '別の分類を選ぶと、ほかの指摘を確認できます。'
          : '用紙外の部品・未割り当て・重なり・列定義の不一致などを確認しました。'
      }));
      return;
    }
    filtered.forEach(function (issue) { dom.list.appendChild(issueRow(issue)); });
  }

  RLT.validationPanel = { mount: mount, render: render, setFilter: setFilter, close: close };
})(window.RLT);
