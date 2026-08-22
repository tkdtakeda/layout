/* =============================================================================
   canvas.js — 帳票キャンバス（仕様書 12）
   操作は「部品追加 → 選択 → 移動またはリサイズ → 右側で設定」に統一する。
   移動中は座標、リサイズ中は幅と高さを即時表示する（仕様書 6.1）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var store = RLT.store;
  var geometry = RLT.geometry;

  var dom = {};
  var readoutHandler = null;
  var issueMap = {};
  var overlapHits = [];
  var drag = null;               /* 進行中の操作 */
  /* ポインタキャプチャ中は click / dblclick の target が用紙へ付け替わるため、
     押した部品を覚えておき、ダブルクリックの判定にはこちらを使う */
  var lastPointerDownId = null;

  var NUDGE_MM = 0.5;
  var NUDGE_LARGE_MM = 5;
  var SNAP_THRESHOLD_PX = 7;

  /* ---------------------------------------------------------------------------
     組み立て
     ------------------------------------------------------------------------ */
  function mount(workspace) {
    dom.workspace = workspace;
    dom.scroll = util.el('div', { class: 'workspace__scroll' });
    dom.stage = util.el('div', { class: 'workspace__stage' });
    dom.paper = util.el('div', { class: 'paper' });
    dom.grid = util.el('div', { class: 'paper__grid' });
    dom.printable = util.el('div', { class: 'paper__printable' });
    dom.elements = util.el('div', { class: 'paper__layer paper__layer--elements' });
    dom.overlay = util.el('div', { class: 'paper__layer paper__layer--overlay' });
    dom.dropHint = util.el('div', { class: 'drop-hint', hidden: true });

    dom.paper.appendChild(dom.grid);
    dom.paper.appendChild(dom.printable);
    dom.paper.appendChild(dom.elements);
    dom.paper.appendChild(dom.overlay);
    dom.stage.appendChild(dom.paper);
    dom.scroll.appendChild(dom.stage);
    workspace.appendChild(dom.scroll);
    workspace.appendChild(dom.dropHint);

    bindPointer();
    bindDrop();
    window.addEventListener('resize', util.debounce(function () {
      if (store.state.ui.zoomMode === 'fit') applyZoom();
    }, 120));
  }

  /* ---------------------------------------------------------------------------
     座標変換（mm ⇔ 画面 px）。倍率は毎回実測から求める。
     ------------------------------------------------------------------------ */
  function pxPerMm() {
    var rect = dom.paper.getBoundingClientRect();
    var width = store.state.template.paper.widthMm;
    return width > 0 ? rect.width / width : 1;
  }

  function clientToMm(clientX, clientY) {
    var rect = dom.paper.getBoundingClientRect();
    var scale = pxPerMm();
    return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
  }

  /* ---------------------------------------------------------------------------
     ズーム
     ------------------------------------------------------------------------ */
  /** CSS の 1mm が何 px かを一度だけ実測して覚えておく */
  var mmToPxCache = null;
  function mmToPx() {
    if (mmToPxCache) return mmToPxCache;
    var probe = util.el('div', {
      style: { position: 'absolute', left: '-9999px', top: '0', width: '100mm', height: '0', visibility: 'hidden' }
    });
    document.body.appendChild(probe);
    mmToPxCache = probe.getBoundingClientRect().width / 100;
    document.body.removeChild(probe);
    return mmToPxCache || (96 / 25.4);
  }

  /**
   * 用紙全体が入る倍率を求める。
   * @param {HTMLElement} [container] 省略時は編集キャンバスの表示領域
   * @param {number} [extraPadding] 見出しなど、用紙以外に使う高さ(px)
   */
  function fitZoom(container, extraPadding) {
    var target = container || dom.scroll;
    var paper = store.state.template.paper;
    var padding = 44 + (extraPadding || 0);
    var availableW = target.clientWidth - padding;
    var availableH = target.clientHeight - padding;
    if (availableW <= 0 || availableH <= 0) return store.state.ui.zoom || 1;
    var scale = mmToPx();
    return util.clamp(Math.min(
      availableW / (paper.widthMm * scale),
      availableH / (paper.heightMm * scale)
    ), 0.1, 4);
  }

  function applyZoom() {
    var state = store.state;
    var zoom = state.ui.zoomMode === 'fit' ? fitZoom() : state.ui.zoom;
    zoom = util.clamp(zoom, 0.1, 4);
    state.ui.zoom = zoom;

    var paper = state.template.paper;
    dom.paper.style.setProperty('--zoom', String(zoom));
    dom.paper.style.width = paper.widthMm + 'mm';
    dom.paper.style.height = paper.heightMm + 'mm';
    dom.stage.style.width = 'calc(' + paper.widthMm + 'mm * ' + zoom + ')';
    dom.stage.style.height = 'calc(' + paper.heightMm + 'mm * ' + zoom + ')';
    dom.paper.style.setProperty('--grid-mm', state.ui.gridMm + 'mm');
    /* 縮小表示ではグリッドが密になりすぎるため、薄くして部品の輪郭を優先する */
    dom.paper.style.setProperty('--grid-opacity', zoom < 0.6 ? '0.5' : '1');
    dom.paper.dataset.grid = state.ui.showGrid ? 'on' : 'off';

    var printable = RLT.paper.printableArea(paper);
    dom.printable.style.left = printable.xMm + 'mm';
    dom.printable.style.top = printable.yMm + 'mm';
    dom.printable.style.width = printable.widthMm + 'mm';
    dom.printable.style.height = printable.heightMm + 'mm';
  }

  /* ---------------------------------------------------------------------------
     描画
     ------------------------------------------------------------------------ */
  function render() {
    var state = store.state;
    if (!state.template) return;
    applyZoom();

    var page = store.currentPage();
    var ctx = {
      mode: 'edit',
      data: state.data.values,
      pageIndex: state.ui.pageIndex,
      pageCount: state.template.pages.length
    };

    util.clear(dom.elements);
    page.elements.forEach(function (element) {
      var issue = issueMap[element.id];
      var node = RLT.renderer.renderElement(element, Object.assign({}, ctx, {
        issueLevel: issue && issue.level !== 'info' ? issue.level : null,
        issueLabel: issue && issue.level !== 'info' ? RLT.validate.LEVEL[issue.level].label : ''
      }));
      if (node) dom.elements.appendChild(node);
    });
    renderOverlay();
  }

  /**
   * 検証結果のバッジだけを差し替える。
   * 検証は描画後の DOM を実測するため、全体を作り直さずに反映する。
   */
  function applyIssueBadges() {
    util.qsa('.el', dom.elements).forEach(function (node) {
      var existing = node.querySelector('.el__badge');
      if (existing) node.removeChild(existing);
      var issue = issueMap[node.dataset.id];
      if (!issue || issue.level === 'info') return;
      node.appendChild(util.el('div', {
        class: 'el__badge el__badge--' + (issue.level === 'error' ? 'error' : 'warn'),
        html: RLT.icon(issue.level === 'error' ? 'error' : 'warning') +
              '<span>' + util.escapeHtml(RLT.validate.LEVEL[issue.level].label) + '</span>'
      }));
    });
  }

  function setIssues(issues) {
    issueMap = RLT.validate.byElement(issues);
    overlapHits = geometry.findOverlaps(store.currentPage().elements);
  }

  /* ---------------------------------------------------------------------------
     オーバーレイ（選択枠・ハンドル・ガイド・重なり表示）
     ------------------------------------------------------------------------ */
  function renderOverlay(extras) {
    var state = store.state;
    util.clear(dom.overlay);
    if (state.ui.mode !== 'design') return;

    /* 重なり警告は場所が分かるよう、キャンバス上に塗る */
    overlapHits.forEach(function (hit) {
      if (!hit.rect) return;
      dom.overlay.appendChild(box('overlap-box', hit.rect));
    });

    var selected = store.selectedElements();

    /* グループの範囲を点線で示す */
    var groupIds = {};
    selected.forEach(function (e) { if (e.groupId) groupIds[e.groupId] = true; });
    Object.keys(groupIds).forEach(function (groupId) {
      var members = store.currentPage().elements.filter(function (e) { return e.groupId === groupId; });
      if (members.length < 2) return;
      var b = geometry.unionBounds(members);
      dom.overlay.appendChild(box('sel-box sel-box--group', { x: b.x - 1, y: b.y - 1, w: b.w + 2, h: b.h + 2 }));
    });

    selected.forEach(function (element) {
      dom.overlay.appendChild(box(
        selected.length > 1 ? 'sel-box sel-box--secondary' : 'sel-box',
        geometry.bounds(element)
      ));
    });

    /* ハンドルは 1 部品だけ選んでいるときに出す（複数時は整列・同じサイズを使う） */
    if (selected.length === 1 && !selected[0].locked && !selected[0].hidden) {
      appendHandles(selected[0]);
    }

    if (extras && extras.guides) {
      extras.guides.forEach(function (guide) { appendGuide(guide); });
    }
    if (extras && extras.marquee) {
      dom.overlay.appendChild(box('marquee', extras.marquee));
    }
  }

  function box(className, rect) {
    var node = util.el('div', { class: className });
    node.style.left = rect.x + 'mm';
    node.style.top = rect.y + 'mm';
    node.style.width = rect.w + 'mm';
    node.style.height = rect.h + 'mm';
    return node;
  }

  var HANDLE_DIRS = [
    { dir: 'nw', fx: 0,   fy: 0 },   { dir: 'n', fx: 0.5, fy: 0 },   { dir: 'ne', fx: 1, fy: 0 },
    { dir: 'w',  fx: 0,   fy: 0.5 },                                 { dir: 'e',  fx: 1, fy: 0.5 },
    { dir: 'sw', fx: 0,   fy: 1 },   { dir: 's', fx: 0.5, fy: 1 },   { dir: 'se', fx: 1, fy: 1 }
  ];

  function appendHandles(element) {
    var b = geometry.bounds(element);
    HANDLE_DIRS.forEach(function (spec) {
      var handle = util.el('div', { class: 'handle', dataset: { dir: spec.dir, id: element.id } });
      handle.style.left = (b.x + b.w * spec.fx) + 'mm';
      handle.style.top = (b.y + b.h * spec.fy) + 'mm';
      dom.overlay.appendChild(handle);
    });
  }

  function appendGuide(guide) {
    var line = util.el('div', { class: 'guide guide--' + guide.axis });
    if (guide.axis === 'v') line.style.left = guide.pos + 'mm';
    else line.style.top = guide.pos + 'mm';
    dom.overlay.appendChild(line);

    var label = util.el('div', { class: 'guide-label', text: guide.label });
    if (guide.axis === 'v') {
      label.style.left = guide.pos + 'mm';
      label.style.top = (guide.labelAt || 4) + 'mm';
    } else {
      label.style.top = guide.pos + 'mm';
      label.style.left = (guide.labelAt || 4) + 'mm';
    }
    dom.overlay.appendChild(label);
  }

  /* ---------------------------------------------------------------------------
     読み取り値（ステータスバーへ即時表示）
     ------------------------------------------------------------------------ */
  function setReadoutHandler(fn) { readoutHandler = fn; }
  function readout(payload) { if (readoutHandler) readoutHandler(payload); }

  /* ---------------------------------------------------------------------------
     ポインタ操作
     ------------------------------------------------------------------------ */
  function bindPointer() {
    dom.paper.addEventListener('pointerdown', onPointerDown);
    dom.paper.addEventListener('dblclick', onDoubleClick);
  }

  function onPointerDown(event) {
    if (store.state.ui.mode !== 'design') return;
    if (event.button !== 0) return;

    var handle = event.target.closest('.handle');
    if (handle) { lastPointerDownId = null; startResize(event, handle); return; }

    var node = event.target.closest('.el');
    if (node) { lastPointerDownId = node.dataset.id; startMove(event, node); return; }

    lastPointerDownId = null;
    startMarquee(event);
  }

  function elementIdsForSelection(element) {
    var state = store.state;
    if (element.groupId && state.ui.activeGroup !== element.groupId) {
      return RLT.actions.expandGroupSelection([element.id]);
    }
    return [element.id];
  }

  function startMove(event, node) {
    var element = store.elementById(node.dataset.id);
    if (!element) return;
    var state = store.state;

    /* 選択を決める（Shift で追加・解除） */
    var ids = elementIdsForSelection(element);
    if (event.shiftKey) {
      var next = state.ui.selection.slice();
      ids.forEach(function (id) {
        var i = next.indexOf(id);
        if (i >= 0) next.splice(i, 1); else next.push(id);
      });
      store.setSelection(next);
    } else if (state.ui.selection.indexOf(element.id) < 0) {
      store.setSelection(ids);
    }

    var moving = store.movableSelection();
    if (!moving.length) {
      readout({ hint: element.locked
        ? 'ロック中のため移動できません。レイヤーパネルまたは右側の設定で解除できます'
        : '非表示のため移動できません' });
      return;
    }

    event.preventDefault();
    dom.paper.setPointerCapture(event.pointerId);
    var start = clientToMm(event.clientX, event.clientY);
    drag = {
      kind: 'move',
      pointerId: event.pointerId,
      start: start,
      elements: moving,
      origins: moving.map(function (e) { return { x: e.xMm, y: e.yMm }; }),
      targets: geometry.buildTargets(state.template.paper, othersOf(moving)),
      lastValid: moving.map(function (e) { return { x: e.xMm, y: e.yMm }; }),
      moved: false,
      blocked: null
    };
    store.beginTransaction();
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  function othersOf(moving) {
    var ids = {};
    moving.forEach(function (e) { ids[e.id] = true; });
    return store.currentPage().elements.filter(function (e) { return !ids[e.id]; });
  }

  function startResize(event, handle) {
    var element = store.elementById(handle.dataset.id);
    if (!element || element.locked) return;
    event.preventDefault();
    dom.paper.setPointerCapture(event.pointerId);

    drag = {
      kind: 'resize',
      pointerId: event.pointerId,
      dir: handle.dataset.dir,
      element: element,
      start: clientToMm(event.clientX, event.clientY),
      origin: { x: element.xMm, y: element.yMm, w: element.widthMm, h: element.heightMm },
      ratio: element.heightMm > 0 ? element.widthMm / element.heightMm : 1,
      targets: geometry.buildTargets(store.state.template.paper, othersOf([element])),
      lastValid: { x: element.xMm, y: element.yMm, w: element.widthMm, h: element.heightMm },
      moved: false
    };
    store.beginTransaction();
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  function startMarquee(event) {
    event.preventDefault();
    dom.paper.setPointerCapture(event.pointerId);
    drag = {
      kind: 'marquee',
      pointerId: event.pointerId,
      start: clientToMm(event.clientX, event.clientY),
      additive: event.shiftKey,
      moved: false
    };
    if (!event.shiftKey) store.setSelection([]);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  function snapOptions() {
    return {
      thresholdMm: SNAP_THRESHOLD_PX / Math.max(0.0001, pxPerMm()),
      gridMm: store.state.ui.gridMm,
      useGrid: store.state.ui.snapEnabled && store.state.ui.showGrid
    };
  }

  function onPointerMove(event) {
    if (!drag) return;
    var current = clientToMm(event.clientX, event.clientY);
    if (drag.kind === 'move') moveTo(current, event);
    else if (drag.kind === 'resize') resizeTo(current, event);
    else if (drag.kind === 'marquee') marqueeTo(current);
  }

  function moveTo(current, event) {
    var dx = current.x - drag.start.x;
    var dy = current.y - drag.start.y;
    drag.moved = drag.moved || Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2;

    /* 選択全体の外接矩形で吸着を判定し、同じ量だけ全部品を動かす */
    var union = unionOfOrigins(drag.origins, drag.elements);
    var proposed = { x: union.x + dx, y: union.y + dy, w: union.w, h: union.h };
    var guides = [];
    if (store.state.ui.snapEnabled && !event.altKey) {
      var snap = geometry.snapMove(proposed, drag.targets, snapOptions());
      proposed.x += snap.dx;
      proposed.y += snap.dy;
      guides = snap.guides;
    }

    var shiftX = proposed.x - union.x;
    var shiftY = proposed.y - union.y;
    drag.elements.forEach(function (element, i) {
      element.xMm = util.roundMm(drag.origins[i].x + shiftX);
      element.yMm = util.roundMm(drag.origins[i].y + shiftY);
    });

    /* 重なり禁止（仕様書 13）は、違反する位置で止める */
    var violation = geometry.findDenyViolation(drag.elements, store.currentPage().elements);
    if (violation) {
      drag.elements.forEach(function (element, i) {
        element.xMm = drag.lastValid[i].x;
        element.yMm = drag.lastValid[i].y;
      });
      drag.blocked = violation;
      guides = [];
    } else {
      drag.blocked = null;
      drag.lastValid = drag.elements.map(function (e) { return { x: e.xMm, y: e.yMm }; });
    }

    syncBoxes(drag.elements);
    renderOverlay({ guides: guides });
    reportMove(guides);
  }

  function unionOfOrigins(origins, elements) {
    var x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
    origins.forEach(function (origin, i) {
      x = Math.min(x, origin.x);
      y = Math.min(y, origin.y);
      right = Math.max(right, origin.x + elements[i].widthMm);
      bottom = Math.max(bottom, origin.y + elements[i].heightMm);
    });
    return { x: x, y: y, w: right - x, h: bottom - y };
  }

  function reportMove(guides) {
    var first = drag.elements[0];
    var payload = {
      x: first.xMm, y: first.yMm, w: first.widthMm, h: first.heightMm,
      count: drag.elements.length
    };
    var outside = outsideNames(drag.elements);
    if (drag.blocked) {
      payload.warning = '重なり禁止の設定により、「' + labelOf(drag.blocked.b) + '」の手前で止まりました';
    } else if (outside) {
      payload.warning = outside;
    } else if (guides && guides.length) {
      payload.note = guides.map(function (g) { return g.label; }).join(' ／ ');
    }
    readout(payload);
  }

  function labelOf(element) {
    return element.name || RLT.model.typeLabel(element.type);
  }

  /** 用紙外・印刷可能領域外に出たら、その場で理由を返す（仕様書 12.2） */
  function outsideNames(elements) {
    var paper = store.state.template.paper;
    var outPaper = [], outPrintable = [];
    elements.forEach(function (element) {
      var area = geometry.areaState(element, paper);
      if (area === 'outside-paper') outPaper.push(labelOf(element));
      else if (area === 'outside-printable') outPrintable.push(labelOf(element));
    });
    if (outPaper.length) {
      return '用紙の外にはみ出しています：' + outPaper.slice(0, 2).join('、') +
        (outPaper.length > 2 ? ' ほか ' + (outPaper.length - 2) + ' 件' : '');
    }
    if (outPrintable.length) {
      return '印刷可能領域の外です：' + outPrintable.slice(0, 2).join('、') +
        (outPrintable.length > 2 ? ' ほか ' + (outPrintable.length - 2) + ' 件' : '');
    }
    return null;
  }

  function resizeTo(current, event) {
    var origin = drag.origin;
    var element = drag.element;
    var dir = drag.dir;
    var dx = current.x - drag.start.x;
    var dy = current.y - drag.start.y;
    drag.moved = drag.moved || Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2;

    var left = origin.x, top = origin.y;
    var right = origin.x + origin.w, bottom = origin.y + origin.h;
    if (dir.indexOf('w') >= 0) left = origin.x + dx;
    if (dir.indexOf('e') >= 0) right = origin.x + origin.w + dx;
    if (dir.indexOf('n') >= 0) top = origin.y + dy;
    if (dir.indexOf('s') >= 0) bottom = origin.y + origin.h + dy;

    var guides = [];
    var options = snapOptions();
    if (store.state.ui.snapEnabled && !event.altKey) {
      if (dir.indexOf('w') >= 0) {
        var sw = geometry.snapEdge(left, 'v', drag.targets, options);
        if (sw) { left = sw.pos; guides.push({ axis: 'v', pos: sw.pos, label: sw.label + ' に吸着' }); }
      }
      if (dir.indexOf('e') >= 0) {
        var se = geometry.snapEdge(right, 'v', drag.targets, options);
        if (se) { right = se.pos; guides.push({ axis: 'v', pos: se.pos, label: se.label + ' に吸着' }); }
      }
      if (dir.indexOf('n') >= 0) {
        var sn = geometry.snapEdge(top, 'h', drag.targets, options);
        if (sn) { top = sn.pos; guides.push({ axis: 'h', pos: sn.pos, label: sn.label + ' に吸着' }); }
      }
      if (dir.indexOf('s') >= 0) {
        var ss = geometry.snapEdge(bottom, 'h', drag.targets, options);
        if (ss) { bottom = ss.pos; guides.push({ axis: 'h', pos: ss.pos, label: ss.label + ' に吸着' }); }
      }
    }

    var minimum = RLT.model.MIN_SIZE_MM;
    var width = Math.max(minimum, right - left);
    var height = Math.max(minimum, bottom - top);

    /* 縦横比の保持：Shift、または画像で保持指定のとき（仕様書 12.3） */
    var isCorner = dir.length === 2;
    var keepRatio = (event.shiftKey && isCorner) ||
      (isCorner && element.type === 'image' && element.image && element.image.preserveAspectRatio);
    if (keepRatio && drag.ratio > 0) {
      if (width / height > drag.ratio) width = height * drag.ratio;
      else height = width / drag.ratio;
      if (dir.indexOf('w') >= 0) left = right - width;
      if (dir.indexOf('n') >= 0) top = bottom - height;
      guides = [];
    }

    element.xMm = util.roundMm(dir.indexOf('w') >= 0 ? left : origin.x);
    element.yMm = util.roundMm(dir.indexOf('n') >= 0 ? top : origin.y);
    element.widthMm = util.roundMm(width);
    element.heightMm = util.roundMm(height);

    var violation = geometry.findDenyViolation([element], store.currentPage().elements);
    if (violation) {
      element.xMm = drag.lastValid.x; element.yMm = drag.lastValid.y;
      element.widthMm = drag.lastValid.w; element.heightMm = drag.lastValid.h;
      guides = [];
      readout({
        x: element.xMm, y: element.yMm, w: element.widthMm, h: element.heightMm,
        warning: '重なり禁止の設定により、「' + labelOf(violation.b) + '」の手前で止まりました'
      });
    } else {
      drag.lastValid = { x: element.xMm, y: element.yMm, w: element.widthMm, h: element.heightMm };
      var outsideNow = outsideNames([element]);
      readout({
        x: element.xMm, y: element.yMm, w: element.widthMm, h: element.heightMm,
        warning: outsideNow,
        note: keepRatio ? '縦横比を保持しています'
          : (guides.length ? guides.map(function (g) { return g.label; }).join(' ／ ') : '')
      });
    }

    /* 表・グラフは寸法で描画結果が変わるため、この 2 種だけ描き直す */
    if (element.type === 'chart' || element.type === 'table') redrawElement(element);
    else syncBoxes([element]);
    renderOverlay({ guides: guides });
  }

  function marqueeTo(current) {
    var rect = {
      x: Math.min(drag.start.x, current.x),
      y: Math.min(drag.start.y, current.y),
      w: Math.abs(current.x - drag.start.x),
      h: Math.abs(current.y - drag.start.y)
    };
    drag.rect = rect;
    drag.moved = rect.w > 1 || rect.h > 1;
    renderOverlay({ marquee: rect });
    readout({ note: '範囲選択中 ' + util.mm(rect.w) + ' × ' + util.mm(rect.h) });
  }

  function onPointerUp() {
    if (!drag) return;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    try { dom.paper.releasePointerCapture(drag.pointerId); } catch (e) { /* すでに解放済み */ }

    if (drag.kind === 'marquee') {
      if (drag.moved && drag.rect) selectInRect(drag.rect, drag.additive);
      drag = null;
      renderOverlay();
      readout(null);
      return;
    }

    if (!drag.moved) {
      store.endTransaction('', false);
      drag = null;
      readout(null);
      renderOverlay();
      return;
    }

    var label = drag.kind === 'move'
      ? util.counted(drag.elements.length, '部品') + 'を移動'
      : '「' + labelOf(drag.element) + '」のサイズを変更';
    var blocked = drag.blocked;
    drag = null;
    store.endTransaction(label, true);
    readout(null);
    if (blocked) {
      RLT.toast.show({
        level: 'warn',
        message: '重なり禁止のため、これ以上は移動できませんでした（相手：' + labelOf(blocked.b) + '）'
      });
    }
  }

  function selectInRect(rect, additive) {
    var hit = store.currentPage().elements.filter(function (element) {
      if (element.hidden) return false;
      var b = geometry.bounds(element);
      return geometry.intersects(b, {
        x: rect.x, y: rect.y, right: rect.x + rect.w, bottom: rect.y + rect.h
      });
    }).map(function (e) { return e.id; });

    var expanded = RLT.actions.expandGroupSelection(hit);
    store.setSelection(additive ? store.state.ui.selection.concat(expanded) : expanded);
  }

  /** グループ内部を個別編集するために「入る」（仕様書 14.2） */
  function onDoubleClick(event) {
    var node = event.target.closest('.el');
    var id = node ? node.dataset.id : lastPointerDownId;
    if (!id) {
      store.update(['selection'], function (state) {
        if (!state.ui.activeGroup) return false;
        state.ui.activeGroup = null;
        return true;
      });
      return;
    }
    var element = store.elementById(id);
    if (!element) return;
    if (element.groupId && store.state.ui.activeGroup !== element.groupId) {
      store.update(['selection'], function (state) {
        state.ui.activeGroup = element.groupId;
        state.ui.selection = [element.id];
        return true;
      });
      RLT.toast.show({
        level: 'info', timeout: 4000,
        message: 'グループの中に入りました。個別に編集できます（Esc で出ます）'
      });
    }
  }

  /* ---------------------------------------------------------------------------
     高速更新（ドラッグ中は DOM を作り直さない）
     ------------------------------------------------------------------------ */
  function syncBoxes(elements) {
    elements.forEach(function (element) {
      var node = dom.elements.querySelector('.el[data-id="' + cssEscape(element.id) + '"]');
      if (!node) return;
      node.style.left = element.xMm + 'mm';
      node.style.top = element.yMm + 'mm';
      node.style.width = element.widthMm + 'mm';
      node.style.height = element.heightMm + 'mm';
    });
  }

  function redrawElement(element) {
    var node = dom.elements.querySelector('.el[data-id="' + cssEscape(element.id) + '"]');
    if (!node) return;
    var state = store.state;
    var fresh = RLT.renderer.renderElement(element, {
      mode: 'edit', data: state.data.values,
      pageIndex: state.ui.pageIndex, pageCount: state.template.pages.length
    });
    if (fresh) node.parentNode.replaceChild(fresh, node);
  }

  function cssEscape(value) {
    return String(value).replace(/["\\]/g, '\\$&');
  }

  /* ---------------------------------------------------------------------------
     キーボード（仕様書 12.2）
     ------------------------------------------------------------------------ */
  function nudge(dx, dy, large) {
    var targets = store.movableSelection();
    if (!targets.length) return false;
    var step = large ? NUDGE_LARGE_MM : NUDGE_MM;
    var before = targets.map(function (e) { return { x: e.xMm, y: e.yMm }; });
    var label = '矢印キーで移動（' + step + ' mm）';

    return store.commit(label, function () {
      targets.forEach(function (element) {
        element.xMm = util.roundMm(element.xMm + dx * step);
        element.yMm = util.roundMm(element.yMm + dy * step);
      });
      var violation = geometry.findDenyViolation(targets, store.currentPage().elements);
      if (violation) {
        targets.forEach(function (element, i) {
          element.xMm = before[i].x; element.yMm = before[i].y;
        });
        RLT.toast.show({
          level: 'warn',
          message: '重なり禁止のため移動できません（相手：' + labelOf(violation.b) + '）'
        });
        return false;
      }
      return true;
    });
  }

  /* ---------------------------------------------------------------------------
     ドラッグ＆ドロップでの配置・データ割り当て（仕様書 16.3）
     ------------------------------------------------------------------------ */
  var payload = null;
  function setDragPayload(value) { payload = value; }

  function bindDrop() {
    dom.workspace.addEventListener('dragover', function (event) {
      if (!payload || store.state.ui.mode !== 'design') return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      dom.workspace.classList.add('is-drop-target');
      showDropHint(event);
    });
    dom.workspace.addEventListener('dragleave', function (event) {
      if (event.target === dom.workspace) clearDropState();
    });
    dom.workspace.addEventListener('drop', function (event) {
      if (!payload) return;
      event.preventDefault();
      var point = clientToMm(event.clientX, event.clientY);
      handleDrop(payload, point, event);
      clearDropState();
      payload = null;
    });
  }

  function showDropHint(event) {
    var hint = dom.dropHint;
    var target = event.target.closest ? event.target.closest('.el') : null;
    util.qsa('.el.is-drop-target', dom.elements).forEach(function (n) { n.classList.remove('is-drop-target'); });

    if (payload.kind === 'binding' && target) {
      var element = store.elementById(target.dataset.id);
      if (element && RLT.model.isBindable(element)) {
        target.classList.add('is-drop-target');
        hint.innerHTML = RLT.icon('link') + '<span>「' + util.escapeHtml(labelOf(element)) +
          '」へ ' + util.escapeHtml(payload.path) + ' を割り当て</span>';
        hint.hidden = false;
        return;
      }
    }
    if (payload.kind === 'binding') {
      hint.innerHTML = RLT.icon('plus') + '<span>' + util.escapeHtml(payload.path) +
        ' を表示する' + util.escapeHtml(RLT.model.typeLabel(payload.suggestType)) + 'を作成</span>';
    } else if (payload.kind === 'element') {
      hint.innerHTML = RLT.icon('plus') + '<span>' +
        util.escapeHtml(RLT.model.typeLabel(payload.elementType)) + 'を置く</span>';
    } else if (payload.kind === 'preset') {
      hint.innerHTML = RLT.icon('preset') + '<span>' + util.escapeHtml(payload.name) + ' を置く</span>';
    }
    hint.hidden = false;
  }

  function clearDropState() {
    dom.workspace.classList.remove('is-drop-target');
    dom.dropHint.hidden = true;
    util.qsa('.el.is-drop-target', dom.elements).forEach(function (n) { n.classList.remove('is-drop-target'); });
  }

  function handleDrop(item, point, event) {
    if (item.kind === 'element') {
      var def = RLT.model.TYPES[item.elementType];
      RLT.actions.addElement(item.elementType, {
        xMm: util.roundMm(point.x - def.defaultSize.widthMm / 2),
        yMm: util.roundMm(point.y - def.defaultSize.heightMm / 2)
      });
      return;
    }
    if (item.kind === 'preset') {
      RLT.actions.addPreset(item.presetId, {
        xMm: util.roundMm(point.x - item.widthMm / 2),
        yMm: util.roundMm(point.y - item.heightMm / 2)
      });
      return;
    }
    if (item.kind === 'binding') {
      var node = event.target.closest ? event.target.closest('.el') : null;
      var target = node ? store.elementById(node.dataset.id) : null;
      if (target && RLT.model.isBindable(target)) {
        RLT.actions.setBinding(target.id, item.path);
        store.setSelection([target.id]);
        RLT.toast.show({
          level: 'ok',
          message: '「' + labelOf(target) + '」へ ' + item.path + ' を割り当てました',
          action: { label: '取り消す', onClick: RLT.actions.undo }
        });
        return;
      }
      /* 空き場所へ落としたら、その値に合う部品を作って割り当てる */
      var type = item.suggestType;
      var def2 = RLT.model.TYPES[type];
      var created = RLT.actions.addElement(type, {
        xMm: util.roundMm(point.x - def2.defaultSize.widthMm / 2),
        yMm: util.roundMm(point.y - def2.defaultSize.heightMm / 2)
      });
      if (created) {
        RLT.actions.setBinding(created.id, item.path);
        RLT.actions.rename(created.id, item.label || created.name);
      }
    }
  }

  /* ---------------------------------------------------------------------------
     検証用の実測（文字あふれ）
     ------------------------------------------------------------------------ */
  function measureOverflow(id) {
    var node = dom.elements.querySelector('.el[data-id="' + cssEscape(id) + '"]');
    if (!node) return null;
    var body = node.querySelector('.el__body');
    if (!body) return null;
    return {
      x: Math.max(0, body.scrollWidth - body.clientWidth),
      y: Math.max(0, body.scrollHeight - body.clientHeight)
    };
  }

  function scrollToElement(id) {
    var node = dom.elements.querySelector('.el[data-id="' + cssEscape(id) + '"]');
    if (node && node.scrollIntoView) {
      node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    }
  }

  RLT.canvas = {
    mount: mount,
    render: render,
    renderOverlay: renderOverlay,
    applyZoom: applyZoom,
    fitZoom: fitZoom,
    setIssues: setIssues,
    applyIssueBadges: applyIssueBadges,
    setReadoutHandler: setReadoutHandler,
    setDragPayload: setDragPayload,
    nudge: nudge,
    measureOverflow: measureOverflow,
    scrollToElement: scrollToElement,
    clientToMm: clientToMm,
    dom: dom
  };
})(window.RLT);
