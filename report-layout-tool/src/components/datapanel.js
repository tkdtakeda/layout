/* =============================================================================
   datapanel.js — データ項目一覧（仕様書 16.3）
   変数名を記憶して入力させず、一覧から選択またはドラッグで割り当てる。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var ui = RLT.ui;
  var store = RLT.store;
  var el = util.el;

  var dom = {};
  var query = '';
  var openPaths = { };

  function mount(node) {
    dom.root = node;

    node.appendChild(el('div', { class: 'panel__head' }, [
      el('h2', { class: 'panel__title', text: 'データ' }),
      el('span', { class: 'panel__subtitle', text: '部品へドラッグで割り当て' })
    ]));

    dom.toolbar = el('div', { class: 'data-toolbar' });
    node.appendChild(dom.toolbar);

    dom.scroll = el('div', { class: 'panel__scroll' });
    dom.tree = el('div', { class: 'data-tree' });
    dom.scroll.appendChild(dom.tree);
    node.appendChild(dom.scroll);
    render();
  }

  /* ---------------------------------------------------------------------------
     読込元の表示（出どころを画面に出す。ルール6）
     ------------------------------------------------------------------------ */
  function renderToolbar() {
    var state = store.state;
    util.clear(dom.toolbar);

    var loaded = state.data.values !== null && state.data.values !== undefined;
    dom.toolbar.appendChild(el('div', { style: { display: 'flex', alignItems: 'center', gap: 'var(--space-2)' } }, [
      ui.chip({
        tone: loaded ? 'ok' : 'muted',
        icon: loaded ? 'check-circle' : 'info',
        label: loaded ? '読込済み' : '未読込',
        title: loaded ? 'データが読み込まれています' : 'データが読み込まれていません'
      }),
      el('span', {
        style: { fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)',
                 overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
        title: state.data.sourceName,
        text: state.data.sourceName
      })
    ]));

    var buttons = el('div', { style: { display: 'flex', gap: 'var(--space-2)' } });
    var sampleTrigger = ui.button({ icon: 'database', label: 'サンプル', title: '同梱のサンプルデータを読み込む' });
    buttons.appendChild(ui.menu({
      trigger: sampleTrigger,
      build: function (close) {
        return RLT.sampleData.list.map(function (sample) {
          return ui.menuItem({
            icon: 'database', label: sample.name, hint: sample.note, close: close,
            onClick: function () { RLT.actions.loadSampleData(sample.id); }
          });
        }).concat([
          ui.menuSep(),
          ui.menuItem({
            icon: 'unlink', label: 'データを外す', close: close,
            disabled: !loaded, reason: 'いまデータは読み込まれていません',
            onClick: RLT.actions.clearData
          }),
          ui.menuHint('データを差し替えても、テンプレートの配置はそのまま保たれます。')
        ]);
      }
    }));
    buttons.appendChild(ui.button({
      icon: 'open', label: 'JSON', title: 'データ JSON ファイルを読み込む',
      onClick: RLT.actions.loadDataFile
    }));
    dom.toolbar.appendChild(buttons);

    var search = el('div', { class: 'search', html: RLT.icon('search') });
    var input = el('input', {
      class: 'input', type: 'search', placeholder: 'データ項目を検索', value: query,
      'aria-label': 'データ項目を検索'
    });
    input.addEventListener('input', function () { query = input.value; renderTree(); });
    input.addEventListener('keydown', function (event) { event.stopPropagation(); });
    search.appendChild(input);
    dom.toolbar.appendChild(search);
  }

  /* ---------------------------------------------------------------------------
     ツリー
     ------------------------------------------------------------------------ */
  function usedPaths() {
    var used = {};
    var page = store.currentPage();
    if (page) {
      page.elements.forEach(function (element) {
        if (element.binding) used[element.binding] = true;
      });
    }
    return used;
  }

  /** どの部品種別で受けるのが自然かを、値の形から決める */
  function suggestType(node) {
    if (node.kind === 'array') {
      if (node.value.length && typeof node.value[0] === 'object' && node.value[0] !== null) return 'table';
      return 'data-field';
    }
    if (node.kind === 'image') return 'image';
    if (node.kind === 'object') {
      if (RLT.binding.normalizeChartData(node.value)) return 'chart';
      if (typeof node.value.src === 'string' && /^data:image\//.test(node.value.src)) return 'image';
      return 'data-field';
    }
    return 'data-field';
  }

  function matches(node) {
    if (!query) return true;
    var q = query.toLowerCase();
    if (node.path.toLowerCase().indexOf(q) >= 0) return true;
    if (String(node.key).toLowerCase().indexOf(q) >= 0) return true;
    return node.children.some(matches);
  }

  function isOpen(node) {
    if (query) return true;
    if (openPaths[node.path] !== undefined) return openPaths[node.path];
    return node.path.indexOf('.') === -1;      /* 第 1 階層は開いておく */
  }

  function renderNode(node, depth, used) {
    if (!matches(node)) return null;
    var isBranch = node.children.length > 0;
    var open = isBranch ? isOpen(node) : false;

    var wrapper = el('div', { class: 'data-node', dataset: { open: String(open) } });
    wrapper.style.setProperty('--depth', String(depth));

    var row = el('div', {
      class: 'data-node__row' + (isBranch ? ' data-node__row--branch' : ''),
      role: 'button', tabindex: '0',
      title: node.path + '（' + RLT.binding.KIND_LABEL[node.kind] + '）' +
             '\nドラッグ：部品へ割り当て／クリック：選択中の部品へ割り当て'
    });
    row.style.setProperty('--depth', String(depth));

    row.appendChild(el('span', {
      class: 'data-node__toggle',
      html: isBranch ? RLT.icon('chevron') : ''
    }));
    row.appendChild(el('span', {
      class: 'data-node__key' + (isBranch ? ' data-node__key--branch' : ''),
      text: node.key
    }));
    row.appendChild(el('span', { class: 'data-node__value', text: RLT.binding.previewText(node.value) }));
    row.appendChild(el('span', { class: 'data-node__type', text: RLT.binding.KIND_LABEL[node.kind] }));
    if (used[node.path]) {
      row.appendChild(el('span', {
        class: 'data-node__used', html: RLT.icon('check'),
        title: 'この項目はこのページの部品で使われています'
      }));
    }

    var type = suggestType(node);
    row.draggable = true;
    row.addEventListener('dragstart', function (event) {
      RLT.canvas.setDragPayload({
        kind: 'binding', path: node.path, suggestType: type, label: node.key
      });
      try {
        event.dataTransfer.setData('text/plain', node.path);
        event.dataTransfer.effectAllowed = 'copy';
      } catch (e) { /* 一部ブラウザは text/plain のみ */ }
    });
    row.addEventListener('dragend', function () { RLT.canvas.setDragPayload(null); });

    function activate() {
      if (isBranch && !query) {
        openPaths[node.path] = !open;
        renderTree();
        return;
      }
      assignToSelection(node, type);
    }
    row.addEventListener('click', activate);
    row.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activate(); }
      event.stopPropagation();
    });

    wrapper.appendChild(row);
    if (isBranch) {
      var children = el('div', { class: 'data-node__children' });
      node.children.forEach(function (child) {
        var childNode = renderNode(child, depth + 1, used);
        if (childNode) children.appendChild(childNode);
      });
      wrapper.appendChild(children);
    }
    return wrapper;
  }

  /** 選択中の部品へ割り当てる。割り当てられないときは理由を出す（ルール4） */
  function assignToSelection(node, type) {
    var selected = store.selectedElements();
    var bindable = selected.filter(function (e) { return RLT.model.isBindable(e) && !e.locked; });

    if (!bindable.length) {
      RLT.toast.show({
        level: 'info', timeout: 5000,
        message: selected.length
          ? '選択中の部品は値を表示しない種類です。データ欄・表・画像・グラフを選ぶか、用紙へドラッグしてください'
          : '割り当て先の部品を選ぶか、この項目を用紙へドラッグしてください（' +
            RLT.model.typeLabel(type) + 'を作成します）'
      });
      return;
    }
    bindable.forEach(function (element) { RLT.actions.setBinding(element.id, node.path); });
    RLT.toast.show({
      level: 'ok',
      message: node.path + ' を ' + util.counted(bindable.length, '部品') + 'へ割り当てました',
      action: { label: '取り消す', onClick: RLT.actions.undo }
    });
  }

  function renderTree() {
    var state = store.state;
    util.clear(dom.tree);

    if (state.data.values === null || state.data.values === undefined) {
      dom.tree.appendChild(ui.emptyState({
        icon: 'database',
        title: 'データが読み込まれていません',
        description: 'サンプルを読み込むか、DB や別ツールが出力した JSON を読み込んでください。テンプレートの配置はデータと切り離して保持されます。',
        action: ui.button({
          icon: 'database', label: 'サンプル A を読み込む', className: 'btn--primary',
          onClick: function () { RLT.actions.loadSampleData('sample-a'); }
        })
      }));
      return;
    }

    var tree = RLT.binding.buildTree(state.data.values);
    var used = usedPaths();
    var any = false;
    tree.forEach(function (node) {
      var rendered = renderNode(node, 0, used);
      if (rendered) { dom.tree.appendChild(rendered); any = true; }
    });
    if (!any) {
      dom.tree.appendChild(ui.emptyState({
        icon: 'search',
        title: '「' + query + '」に一致する項目はありません',
        description: '検索語を短くするか、別の語で試してください。'
      }));
    }
  }

  function render() {
    if (!dom.root) return;
    renderToolbar();
    renderTree();
  }

  RLT.dataPanel = { mount: mount, render: render };
})(window.RLT);
