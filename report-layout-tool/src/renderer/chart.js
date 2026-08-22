/* =============================================================================
   chart.js — 簡易グラフ描画（仕様書 11）
   帳票側が行うのは「描画」だけ。規格値の決定・合否判定・回帰計算は行わない。
   基準線や点別状態は外部データで渡されたものだけを反映する。
   座標系は 1 SVG 単位 = 1mm。印刷時もそのまま実寸で出力される。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';

  function svg(tag, attrs, children) {
    var node = document.createElementNS(NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (attrs[key] === null || attrs[key] === undefined) return;
        node.setAttribute(key, String(attrs[key]));
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (child) {
        if (child) node.appendChild(child);
      });
    }
    return node;
  }

  function text(content, attrs) {
    var node = svg('text', attrs);
    node.textContent = String(content);
    return node;
  }

  function seriesColor(index) {
    return RLT.util.token('--chart-series-' + ((index % 6) + 1), '#2c608e');
  }

  /** 目盛りが読みやすい刻み幅を選ぶ */
  function niceStep(range, targetCount) {
    if (!(range > 0)) return 1;
    var rough = range / Math.max(1, targetCount);
    var exp = Math.floor(Math.log(rough) / Math.LN10);
    var base = Math.pow(10, exp);
    var norm = rough / base;
    var step;
    if (norm <= 1) step = 1;
    else if (norm <= 2) step = 2;
    else if (norm <= 5) step = 5;
    else step = 10;
    return step * base;
  }

  function formatTick(value, step) {
    var decimals = step < 1 ? Math.min(4, Math.ceil(-Math.log(step) / Math.LN10)) : 0;
    return value.toFixed(decimals);
  }

  /**
   * グラフを描く。
   * @param {object} chartData binding.normalizeChartData の戻り値
   * @param {object} options   kind / showLegend / showGrid / xLabel / yLabel / showPoints
   * @param {number} wMm 部品幅(mm)
   * @param {number} hMm 部品高さ(mm)
   */
  function render(chartData, options, wMm, hMm) {
    options = options || {};
    var kind = options.kind || 'line';
    var root = svg('svg', {
      viewBox: '0 0 ' + wMm + ' ' + hMm,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img'
    });

    /* 部品側で色を決めていればそれを使い、無ければトークンの既定色 */
    var axisColor = options.axisColor || RLT.util.token('--chart-axis', '#7a8796');
    var gridColor = options.gridColor || RLT.util.token('--chart-grid', '#dfe5ec');
    var refColor = RLT.util.token('--chart-ref-line', '#a93f3f');
    var textColor = RLT.util.token('--color-text-muted', '#47566a');

    /* 小さい部品でも破綻しないよう、文字と余白を寸法に合わせて縮める */
    var fs = Math.max(1.6, Math.min(2.8, hMm / 22));
    var showLegend = options.showLegend !== false && chartData.series.length > 0 && hMm > 22;
    var legendH = showLegend ? fs * 2.2 : 0;
    var padTop = fs * 1.2 + legendH;
    var padRight = fs * 1.6;
    var padBottom = fs * 2.6 + (options.xLabel ? fs * 1.4 : 0);
    var padLeft = fs * 4.4 + (options.yLabel ? fs * 1.4 : 0);

    var plotW = Math.max(4, wMm - padLeft - padRight);
    var plotH = Math.max(4, hMm - padTop - padBottom);

    /* --- 値域 ------------------------------------------------------------- */
    var values = [];
    chartData.series.forEach(function (s) {
      s.values.forEach(function (v) { if (typeof v === 'number' && isFinite(v)) values.push(v); });
    });
    chartData.refLines.forEach(function (r) {
      if (typeof r.value === 'number' && isFinite(r.value)) values.push(r.value);
    });
    if (!values.length) values = [0, 1];

    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    if (min === max) { min -= 1; max += 1; }
    if (kind === 'bar' && min > 0) min = 0;

    var step = niceStep(max - min, Math.max(2, Math.min(5, Math.floor(plotH / (fs * 3)))));
    var axisMin = Math.floor(min / step) * step;
    var axisMax = Math.ceil(max / step) * step;
    if (axisMax === axisMin) axisMax = axisMin + step;

    function yPos(value) {
      return padTop + plotH - ((value - axisMin) / (axisMax - axisMin)) * plotH;
    }

    var labels = chartData.labels;
    var count = Math.max(1, labels.length);
    function xPos(index) {
      if (kind === 'bar') return padLeft + (plotW / count) * (index + 0.5);
      return count === 1 ? padLeft + plotW / 2 : padLeft + (plotW / (count - 1)) * index;
    }

    /* --- グリッドと Y 軸目盛り ------------------------------------------- */
    var gridGroup = svg('g');
    if (options.showGrid !== false) {
      for (var v = axisMin; v <= axisMax + step / 2; v += step) {
        var y = yPos(v);
        gridGroup.appendChild(svg('line', {
          x1: padLeft, y1: y, x2: padLeft + plotW, y2: y,
          stroke: gridColor, 'stroke-width': 0.12
        }));
        gridGroup.appendChild(text(formatTick(v, step), {
          x: padLeft - fs * 0.5, y: y + fs * 0.35,
          'text-anchor': 'end', 'font-size': fs, fill: textColor
        }));
      }
    }
    root.appendChild(gridGroup);

    /* --- 軸 --------------------------------------------------------------- */
    root.appendChild(svg('line', {
      x1: padLeft, y1: padTop, x2: padLeft, y2: padTop + plotH,
      stroke: axisColor, 'stroke-width': 0.2
    }));
    root.appendChild(svg('line', {
      x1: padLeft, y1: padTop + plotH, x2: padLeft + plotW, y2: padTop + plotH,
      stroke: axisColor, 'stroke-width': 0.2
    }));

    /* --- X 軸ラベル（重なるときは間引く） --------------------------------- */
    var maxLabels = Math.max(1, Math.floor(plotW / (fs * 2.6)));
    var labelStep = Math.ceil(count / maxLabels);
    labels.forEach(function (label, i) {
      if (i % labelStep !== 0) return;
      root.appendChild(text(label, {
        x: xPos(i), y: padTop + plotH + fs * 1.5,
        'text-anchor': 'middle', 'font-size': fs, fill: textColor
      }));
    });

    if (options.xLabel) {
      root.appendChild(text(options.xLabel, {
        x: padLeft + plotW / 2, y: hMm - fs * 0.3,
        'text-anchor': 'middle', 'font-size': fs, fill: textColor
      }));
    }
    if (options.yLabel) {
      root.appendChild(text(options.yLabel, {
        x: fs * 1.1, y: padTop + plotH / 2,
        'text-anchor': 'middle', 'font-size': fs, fill: textColor,
        transform: 'rotate(-90 ' + (fs * 1.1) + ' ' + (padTop + plotH / 2) + ')'
      }));
    }

    /* --- 基準線（外部から受け取ったものだけ描く） ------------------------- */
    chartData.refLines.forEach(function (ref) {
      if (typeof ref.value !== 'number' || !isFinite(ref.value)) return;
      var y = yPos(ref.value);
      root.appendChild(svg('line', {
        x1: padLeft, y1: y, x2: padLeft + plotW, y2: y,
        stroke: ref.color || refColor, 'stroke-width': 0.22, 'stroke-dasharray': '1.2 0.8'
      }));
      if (ref.label) {
        root.appendChild(text(ref.label, {
          x: padLeft + plotW, y: y - fs * 0.4,
          'text-anchor': 'end', 'font-size': fs * 0.9, fill: ref.color || refColor
        }));
      }
    });

    /* --- 系列 ------------------------------------------------------------- */
    chartData.series.forEach(function (series, si) {
      /* 外部データの指定 → 部品の指定 → トークンの既定色 の順で決める */
      var color = series.color || (options.seriesColors && options.seriesColors[si]) || seriesColor(si);
      var vals = series.values;

      if (kind === 'bar') {
        var slot = plotW / count;
        var barW = Math.max(0.4, (slot * 0.7) / chartData.series.length);
        vals.forEach(function (value, i) {
          if (typeof value !== 'number' || !isFinite(value)) return;
          var y0 = yPos(Math.max(axisMin, 0));
          var y1 = yPos(value);
          var cx = padLeft + slot * (i + 0.5)
                 - (barW * chartData.series.length) / 2 + barW * si;
          root.appendChild(svg('rect', {
            x: cx, y: Math.min(y0, y1), width: barW, height: Math.max(0.2, Math.abs(y1 - y0)),
            fill: pointColor(series, i, color)
          }));
        });
      } else if (kind === 'scatter') {
        vals.forEach(function (value, i) {
          if (typeof value !== 'number' || !isFinite(value)) return;
          root.appendChild(svg('circle', {
            cx: xPos(i), cy: yPos(value), r: Math.max(0.35, fs * 0.32),
            fill: pointColor(series, i, color)
          }));
        });
      } else {
        var points = [];
        vals.forEach(function (value, i) {
          if (typeof value !== 'number' || !isFinite(value)) return;
          points.push(xPos(i) + ',' + yPos(value));
        });
        if (points.length > 1) {
          root.appendChild(svg('polyline', {
            points: points.join(' '), fill: 'none',
            stroke: color, 'stroke-width': 0.28,
            'stroke-linejoin': 'round', 'stroke-linecap': 'round'
          }));
        }
        if (options.showPoints !== false) {
          vals.forEach(function (value, i) {
            if (typeof value !== 'number' || !isFinite(value)) return;
            root.appendChild(svg('circle', {
              cx: xPos(i), cy: yPos(value), r: Math.max(0.3, fs * 0.26),
              fill: pointColor(series, i, color)
            }));
          });
        }
      }
    });

    /* --- 凡例 ------------------------------------------------------------- */
    if (showLegend) {
      var lx = padLeft;
      var ly = fs * 1.3;
      chartData.series.forEach(function (series, si) {
        var color = series.color || (options.seriesColors && options.seriesColors[si]) || seriesColor(si);
        var name = series.name || '系列 ' + (si + 1);
        root.appendChild(svg('rect', {
          x: lx, y: ly - fs * 0.7, width: fs * 0.9, height: fs * 0.9, rx: 0.2, fill: color
        }));
        root.appendChild(text(name, {
          x: lx + fs * 1.3, y: ly + fs * 0.1, 'font-size': fs, fill: textColor
        }));
        lx += fs * 1.3 + String(name).length * fs * 0.62 + fs * 1.2;
      });
    }

    return root;
  }

  /** 点別状態の色分けも「外部から受け取ったもの」だけを反映する */
  function pointColor(series, index, fallback) {
    if (Array.isArray(series.pointColors) && series.pointColors[index]) {
      return series.pointColors[index];
    }
    if (Array.isArray(series.pointStatus)) {
      var status = series.pointStatus[index];
      if (status === 'NG') return RLT.util.token('--color-danger-600', '#a93f3f');
      if (status === 'OK') return RLT.util.token('--color-ok-600', '#2c765a');
    }
    return fallback;
  }

  RLT.chart = { render: render, seriesColor: seriesColor };
})(window.RLT);
