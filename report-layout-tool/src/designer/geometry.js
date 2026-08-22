/* =============================================================================
   geometry.js — 配置支援（仕様書 12・13）
   すべて mm 空間で計算する。画面倍率は結果へ影響させない。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;

  function bounds(element) {
    return {
      x: element.xMm, y: element.yMm,
      w: element.widthMm, h: element.heightMm,
      right: element.xMm + element.widthMm,
      bottom: element.yMm + element.heightMm,
      cx: element.xMm + element.widthMm / 2,
      cy: element.yMm + element.heightMm / 2
    };
  }

  function unionBounds(elements) {
    if (!elements.length) return null;
    var b = bounds(elements[0]);
    var out = { x: b.x, y: b.y, right: b.right, bottom: b.bottom };
    elements.slice(1).forEach(function (element) {
      var e = bounds(element);
      out.x = Math.min(out.x, e.x);
      out.y = Math.min(out.y, e.y);
      out.right = Math.max(out.right, e.right);
      out.bottom = Math.max(out.bottom, e.bottom);
    });
    out.w = out.right - out.x;
    out.h = out.bottom - out.y;
    out.cx = out.x + out.w / 2;
    out.cy = out.y + out.h / 2;
    return out;
  }

  /* ---------------------------------------------------------------------------
     スナップ（仕様書 12.6）
     ------------------------------------------------------------------------ */

  /**
   * 吸着先の候補を作る。
   * @returns {{v: Array<{pos:number,label:string}>, h: Array<{pos:number,label:string}>}}
   */
  function buildTargets(paper, others) {
    var printable = RLT.paper.printableArea(paper);
    var v = [
      { pos: 0, label: '用紙左端' },
      { pos: paper.widthMm, label: '用紙右端' },
      { pos: printable.xMm, label: '左余白' },
      { pos: printable.xMm + printable.widthMm, label: '右余白' },
      { pos: paper.widthMm / 2, label: 'ページ中央' }
    ];
    var h = [
      { pos: 0, label: '用紙上端' },
      { pos: paper.heightMm, label: '用紙下端' },
      { pos: printable.yMm, label: '上余白' },
      { pos: printable.yMm + printable.heightMm, label: '下余白' },
      { pos: paper.heightMm / 2, label: 'ページ中央' }
    ];
    others.forEach(function (element) {
      if (element.hidden) return;
      var b = bounds(element);
      var name = element.name || RLT.model.typeLabel(element.type);
      v.push({ pos: b.x, label: name + ' の左端' });
      v.push({ pos: b.cx, label: name + ' の中心' });
      v.push({ pos: b.right, label: name + ' の右端' });
      h.push({ pos: b.y, label: name + ' の上端' });
      h.push({ pos: b.cy, label: name + ' の中心' });
      h.push({ pos: b.bottom, label: name + ' の下端' });
    });
    return { v: v, h: h };
  }

  /**
   * 移動中の吸着量を求める。
   * @param {object} box       移動後の想定位置 {x,y,w,h}
   * @param {object} targets   buildTargets の戻り値
   * @param {object} options   { thresholdMm, gridMm, useGrid }
   * @returns {{dx:number, dy:number, guides:Array}}
   */
  function snapMove(box, targets, options) {
    var threshold = options.thresholdMm;
    var edgesV = [
      { key: 'left', value: box.x, offset: 0, label: '左端' },
      { key: 'centerX', value: box.x + box.w / 2, offset: box.w / 2, label: '中心' },
      { key: 'right', value: box.x + box.w, offset: box.w, label: '右端' }
    ];
    var edgesH = [
      { key: 'top', value: box.y, offset: 0, label: '上端' },
      { key: 'centerY', value: box.y + box.h / 2, offset: box.h / 2, label: '中心' },
      { key: 'bottom', value: box.y + box.h, offset: box.h, label: '下端' }
    ];

    var best = { v: null, h: null };
    function consider(axis, edge, targetPos, label) {
      var delta = targetPos - edge.value;
      var distance = Math.abs(delta);
      if (distance > threshold) return;
      var slot = best[axis];
      if (!slot || distance < slot.distance) {
        best[axis] = { delta: delta, distance: distance, pos: targetPos, edge: edge, label: label };
      }
    }

    edgesV.forEach(function (edge) {
      targets.v.forEach(function (t) { consider('v', edge, t.pos, t.label); });
      if (options.useGrid) {
        consider('v', edge, Math.round(edge.value / options.gridMm) * options.gridMm, 'グリッド');
      }
    });
    edgesH.forEach(function (edge) {
      targets.h.forEach(function (t) { consider('h', edge, t.pos, t.label); });
      if (options.useGrid) {
        consider('h', edge, Math.round(edge.value / options.gridMm) * options.gridMm, 'グリッド');
      }
    });

    var guides = [];
    var dx = 0, dy = 0;
    /* どの辺が、どこへ吸着したのかを言い切る（数値のずれを疑わせない） */
    if (best.v) {
      dx = best.v.delta;
      guides.push({
        axis: 'v', pos: best.v.pos,
        label: best.v.edge.label + ' を ' + best.v.label + ' に吸着 · X ' + util.mm(best.v.pos)
      });
    }
    if (best.h) {
      dy = best.h.delta;
      guides.push({
        axis: 'h', pos: best.h.pos,
        label: best.h.edge.label + ' を ' + best.h.label + ' に吸着 · Y ' + util.mm(best.h.pos)
      });
    }
    return { dx: dx, dy: dy, guides: guides };
  }

  /** リサイズ中の吸着（動かしている辺だけを対象にする） */
  function snapEdge(value, axis, targets, options) {
    var list = axis === 'v' ? targets.v : targets.h;
    var best = null;
    list.forEach(function (t) {
      var distance = Math.abs(t.pos - value);
      if (distance <= options.thresholdMm && (!best || distance < best.distance)) {
        best = { pos: t.pos, distance: distance, label: t.label };
      }
    });
    if (options.useGrid) {
      var grid = Math.round(value / options.gridMm) * options.gridMm;
      var gridDistance = Math.abs(grid - value);
      if (gridDistance <= options.thresholdMm && (!best || gridDistance < best.distance)) {
        best = { pos: grid, distance: gridDistance, label: 'グリッド' };
      }
    }
    return best;
  }

  /* ---------------------------------------------------------------------------
     整列（仕様書 12.4）
     ------------------------------------------------------------------------ */
  var ALIGN_LABELS = {
    left: '左揃え', centerX: '水平中央揃え', right: '右揃え',
    top: '上揃え', centerY: '垂直中央揃え', bottom: '下揃え',
    sameWidth: '同じ幅', sameHeight: '同じ高さ', sameSize: '同じサイズ'
  };

  /** 選択範囲の外接矩形を基準に揃える。最初に選んだ部品をサイズの基準にする。 */
  function align(elements, mode) {
    if (elements.length < 2) return false;
    var box = unionBounds(elements);
    var base = elements[0];
    elements.forEach(function (element) {
      switch (mode) {
        case 'left':    element.xMm = util.roundMm(box.x); break;
        case 'centerX': element.xMm = util.roundMm(box.cx - element.widthMm / 2); break;
        case 'right':   element.xMm = util.roundMm(box.right - element.widthMm); break;
        case 'top':     element.yMm = util.roundMm(box.y); break;
        case 'centerY': element.yMm = util.roundMm(box.cy - element.heightMm / 2); break;
        case 'bottom':  element.yMm = util.roundMm(box.bottom - element.heightMm); break;
        case 'sameWidth':  element.widthMm = util.roundMm(base.widthMm); break;
        case 'sameHeight': element.heightMm = util.roundMm(base.heightMm); break;
        case 'sameSize':
          element.widthMm = util.roundMm(base.widthMm);
          element.heightMm = util.roundMm(base.heightMm);
          break;
        default: break;
      }
    });
    return true;
  }

  /* ---------------------------------------------------------------------------
     均等配置（仕様書 12.5）
     ------------------------------------------------------------------------ */
  function distribute(elements, axis, gapMm) {
    if (elements.length < 3 && gapMm === undefined) return false;
    if (elements.length < 2) return false;
    var sorted = elements.slice().sort(function (a, b) {
      return axis === 'h' ? (a.xMm - b.xMm) : (a.yMm - b.yMm);
    });

    if (gapMm !== undefined && gapMm !== null) {
      /* 指定間隔で並べる */
      var cursor = axis === 'h' ? sorted[0].xMm : sorted[0].yMm;
      sorted.forEach(function (element) {
        if (axis === 'h') { element.xMm = util.roundMm(cursor); cursor += element.widthMm + gapMm; }
        else { element.yMm = util.roundMm(cursor); cursor += element.heightMm + gapMm; }
      });
      return true;
    }

    /* 両端を固定し、間の空きを均等にする */
    var first = sorted[0];
    var last = sorted[sorted.length - 1];
    var totalSpan = axis === 'h'
      ? (last.xMm + last.widthMm) - first.xMm
      : (last.yMm + last.heightMm) - first.yMm;
    var used = sorted.reduce(function (sum, element) {
      return sum + (axis === 'h' ? element.widthMm : element.heightMm);
    }, 0);
    var gap = (totalSpan - used) / (sorted.length - 1);
    var pos = axis === 'h' ? first.xMm : first.yMm;
    sorted.forEach(function (element) {
      if (axis === 'h') { element.xMm = util.roundMm(pos); pos += element.widthMm + gap; }
      else { element.yMm = util.roundMm(pos); pos += element.heightMm + gap; }
    });
    return true;
  }

  /* ---------------------------------------------------------------------------
     重なり（仕様書 13）
     ------------------------------------------------------------------------ */
  function intersects(a, b) {
    return !(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y);
  }

  function intersectRect(a, b) {
    var x = Math.max(a.x, b.x);
    var y = Math.max(a.y, b.y);
    var right = Math.min(a.right, b.right);
    var bottom = Math.min(a.bottom, b.bottom);
    if (right <= x || bottom <= y) return null;
    return { x: x, y: y, w: right - x, h: bottom - y };
  }

  /** 重なり判定の対象になる部品か（背景モードと非表示は除外する） */
  function participates(element) {
    return !element.hidden && element.overlap !== 'background';
  }

  /**
   * 重なりを列挙する。
   * @returns {Array<{a, b, level:'error'|'warn', rect}>}
   */
  function findOverlaps(elements) {
    var list = elements.filter(participates);
    var out = [];
    for (var i = 0; i < list.length; i += 1) {
      for (var j = i + 1; j < list.length; j += 1) {
        var a = list[i], b = list[j];
        var ba = bounds(a), bb = bounds(b);
        if (!intersects(ba, bb)) continue;
        var deny = a.overlap === 'deny' || b.overlap === 'deny';
        var warn = a.overlap === 'warn' || b.overlap === 'warn';
        if (!deny && !warn) continue;
        out.push({ a: a, b: b, level: deny ? 'error' : 'warn', rect: intersectRect(ba, bb) });
      }
    }
    return out;
  }

  /**
   * 移動・リサイズ後に「禁止」設定の重なりが生じるか調べる。
   * @returns {{a:object,b:object}|null} 最初の違反
   */
  function findDenyViolation(movedElements, allElements) {
    var movedIds = {};
    movedElements.forEach(function (element) { movedIds[element.id] = true; });
    var others = allElements.filter(function (element) {
      return !movedIds[element.id] && participates(element);
    });
    for (var i = 0; i < movedElements.length; i += 1) {
      var moved = movedElements[i];
      if (!participates(moved)) continue;
      var mb = bounds(moved);
      for (var j = 0; j < others.length; j += 1) {
        var other = others[j];
        if (moved.overlap !== 'deny' && other.overlap !== 'deny') continue;
        if (intersects(mb, bounds(other))) return { a: moved, b: other };
      }
    }
    return null;
  }

  /** 用紙・印刷可能領域との関係を返す */
  function areaState(element, paper) {
    var b = bounds(element);
    var printable = RLT.paper.printableArea(paper);
    if (b.x < 0 || b.y < 0 || b.right > paper.widthMm || b.bottom > paper.heightMm) {
      return 'outside-paper';
    }
    if (b.x < printable.xMm - 0.05 || b.y < printable.yMm - 0.05 ||
        b.right > printable.xMm + printable.widthMm + 0.05 ||
        b.bottom > printable.yMm + printable.heightMm + 0.05) {
      return 'outside-printable';
    }
    return 'inside';
  }

  RLT.geometry = {
    bounds: bounds,
    unionBounds: unionBounds,
    buildTargets: buildTargets,
    snapMove: snapMove,
    snapEdge: snapEdge,
    align: align,
    ALIGN_LABELS: ALIGN_LABELS,
    distribute: distribute,
    intersects: intersects,
    intersectRect: intersectRect,
    findOverlaps: findOverlaps,
    findDenyViolation: findDenyViolation,
    areaState: areaState
  };
})(window.RLT);
