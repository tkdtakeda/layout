/* =============================================================================
   element.js（renderer） — 帳票部品の描画
   同じ帳票モデルから、編集用表示（mode: 'edit'）と出力用表示（mode: 'output'）を
   生成する（仕様書 20）。出力用では選択枠・ハンドル・編集用警告を描かない。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var el = util.el;

  var ALIGN_TO_FLEX = { left: 'flex-start', center: 'center', right: 'flex-end', justify: 'space-between' };
  var VALIGN_TO_FLEX = { top: 'flex-start', middle: 'center', bottom: 'flex-end' };

  function fontStack(family) {
    return family === 'mincho'
      ? util.token('--font-report-mincho', 'serif')
      : util.token('--font-report', 'sans-serif');
  }

  /** 共通の書式を body へ適用する */
  function applyBodyStyle(body, style) {
    body.style.fontFamily = fontStack(style.fontFamily);
    body.style.fontSize = style.fontSizePt + 'pt';
    body.style.fontWeight = style.bold ? '700' : '400';
    body.style.fontStyle = style.italic ? 'italic' : 'normal';
    body.style.lineHeight = String(style.lineHeight || 1.35);
    body.style.color = style.color || 'inherit';
    body.style.background = style.background || 'transparent';
    body.style.padding = (style.paddingMm || 0) + 'mm';
    body.style.borderRadius = (style.radiusMm || 0) + 'mm';
    if (style.borderWidthMm > 0) {
      body.style.border = style.borderWidthMm + 'mm ' + (style.borderStyle || 'solid') + ' ' +
        (style.borderColor || '#000');
    } else {
      body.style.border = 'none';
    }
    body.style.justifyContent = ALIGN_TO_FLEX[style.align] || 'flex-start';
    body.style.alignItems = VALIGN_TO_FLEX[style.valign] || 'center';
    body.style.textAlign = style.align === 'justify' ? 'left' : (style.align || 'left');
  }

  /** HTML へ未検証文字列を直接挿入しない。画像は data: と http(s) のみ通す（仕様書 25） */
  function safeImageSrc(value) {
    if (typeof value !== 'string') return null;
    var trimmed = value.trim();
    if (/^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) return trimmed;
    if (/^data:image\/svg\+xml[,;]/i.test(trimmed)) return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return null;
  }

  /** 取得できない・割り当てられていないときの代替表示（アイコン＋文字＋色） */
  function missingBlock(label, detail) {
    return el('div', { class: 'el__missing' }, [
      el('span', { html: RLT.icon('warning') }),
      el('span', { text: label }),
      detail ? el('span', { text: detail, style: { fontSize: '0.8em', opacity: '.8' } }) : null
    ]);
  }

  /* ---------------------------------------------------------------------------
     種別ごとの中身
     ------------------------------------------------------------------------ */

  function renderText(element) {
    var body = el('div', { class: 'el__body' });
    applyBodyStyle(body, element.style);
    body.appendChild(el('span', { text: element.text || '' }));
    return body;
  }

  function renderDataField(element, ctx) {
    var body = el('div', { class: 'el__body' });
    applyBodyStyle(body, element.style);
    var state = RLT.binding.bindingState(element, ctx.data);

    if (state === 'unbound') {
      body.appendChild(el('span', {
        class: 'el__placeholder',
        text: ctx.mode === 'edit' ? '未割り当て' : (element.format && element.format.emptyText) || '-'
      }));
      return body;
    }
    if (state === 'missing') {
      body.appendChild(el('span', {
        class: 'el__placeholder',
        text: ctx.mode === 'edit' ? '参照先なし: ' + element.binding
                                  : (element.format && element.format.emptyText) || '-'
      }));
      return body;
    }
    if (state === 'nodata') {
      body.appendChild(el('span', { class: 'el__placeholder', text: element.binding }));
      return body;
    }

    var hit = RLT.binding.resolve(ctx.data, element.binding);
    var formatted = RLT.binding.formatValue(hit.value, element.format);
    var span = el('span', { text: formatted.text });
    if (formatted.isEmpty) span.className = 'el__placeholder';

    /* 表示指定が外部データに含まれる場合のみ反映する（帳票側では判定しない） */
    var display = hit.value && typeof hit.value === 'object' ? hit.value.display : null;
    if (display && typeof display === 'object') {
      if (display.color) span.style.color = display.color;
      if (display.bold) span.style.fontWeight = '700';
    }
    body.appendChild(span);
    return body;
  }

  function renderBox(element) {
    var body = el('div', { class: 'el__body' });
    applyBodyStyle(body, element.style);
    return body;
  }

  function renderLine(element) {
    var body = el('div', { class: 'el__body' });
    var line = element.line || {};
    var thickness = (line.thicknessMm || 0.3) + 'mm';
    var rule = el('div', { class: 'el__rule' });
    if (line.orientation === 'v') {
      rule.style.width = '0';
      rule.style.height = '100%';
      rule.style.margin = '0 auto';
      rule.style.borderLeft = thickness + ' ' + (line.style || 'solid') + ' ' + (line.color || '#333');
    } else {
      rule.style.height = '0';
      rule.style.borderTop = thickness + ' ' + (line.style || 'solid') + ' ' + (line.color || '#333');
    }
    body.appendChild(rule);
    return body;
  }

  function renderPageNumber(element, ctx) {
    var body = el('div', { class: 'el__body' });
    applyBodyStyle(body, element.style);
    var format = (element.pageNumber && element.pageNumber.format) || '{page} / {pages}';
    var content = format
      .replace(/\{page\}/g, String((ctx.pageIndex || 0) + 1))
      .replace(/\{pages\}/g, String(ctx.pageCount || 1));
    body.appendChild(el('span', { text: content }));
    return body;
  }

  function renderTable(element, ctx) {
    var body = el('div', { class: 'el__body' });
    var style = element.style;
    var conf = element.table || {};
    body.style.padding = (style.paddingMm || 0) + 'mm';
    body.style.background = style.background || 'transparent';
    if (style.borderWidthMm > 0) {
      body.style.border = style.borderWidthMm + 'mm ' + (style.borderStyle || 'solid') + ' ' +
        (style.borderColor || '#000');
    }

    var state = RLT.binding.bindingState(element, ctx.data);
    if (state === 'unbound') {
      body.appendChild(missingBlock('表のデータ未割り当て', 'データ項目（配列）を割り当ててください'));
      return body;
    }
    if (state === 'missing') {
      body.appendChild(missingBlock('参照先が見つかりません', element.binding));
      return body;
    }

    var rows = [];
    if (state !== 'nodata') {
      var hit = RLT.binding.resolve(ctx.data, element.binding);
      rows = Array.isArray(hit.value) ? hit.value : [];
    }

    var columns = (conf.columns && conf.columns.length)
      ? conf.columns
      : RLT.binding.inferColumns(rows, element.widthMm);

    if (!columns.length) {
      body.appendChild(missingBlock('列が定義されていません', '割り当てたデータから列を作成してください'));
      return body;
    }

    var border = (conf.borderWidthMm || 0.2) + 'mm solid ' + (conf.borderColor || '#5b6b7b');
    var table = el('table', { class: 'rpt-table' });
    table.style.fontFamily = fontStack(style.fontFamily);
    table.style.fontSize = style.fontSizePt + 'pt';
    table.style.color = style.color;
    table.style.lineHeight = String(style.lineHeight || 1.3);

    var colgroup = el('colgroup');
    columns.forEach(function (col) {
      var c = el('col');
      if (col.widthMm) c.style.width = col.widthMm + 'mm';
      colgroup.appendChild(c);
    });
    table.appendChild(colgroup);

    if (conf.showHeader !== false) {
      var thead = el('thead');
      var tr = el('tr');
      columns.forEach(function (col) {
        var th = el('th', { text: col.label || col.key });
        th.style.border = border;
        th.style.padding = (conf.cellPaddingMm || 0.6) + 'mm';
        th.style.background = conf.headerBackground || 'transparent';
        th.style.fontWeight = '700';
        th.style.textAlign = 'center';
        th.style.height = (conf.rowHeightMm || 7) + 'mm';
        tr.appendChild(th);
      });
      thead.appendChild(tr);
      table.appendChild(thead);
    }

    var tbody = el('tbody');
    if (!rows.length) {
      var emptyTr = el('tr');
      var td = el('td', { class: 'rpt-table__empty', text: conf.emptyText || 'データがありません' });
      td.colSpan = columns.length;
      td.style.border = border;
      td.style.padding = (conf.cellPaddingMm || 0.6) + 'mm';
      td.style.height = (conf.rowHeightMm || 7) + 'mm';
      emptyTr.appendChild(td);
      tbody.appendChild(emptyTr);
    } else {
      var limit = conf.maxRows > 0 ? Math.min(rows.length, conf.maxRows) : rows.length;
      for (var r = 0; r < limit; r += 1) {
        var row = rows[r];
        var trBody = el('tr');
        columns.forEach(function (col) {
          var raw = row && typeof row === 'object' ? row[col.key] : undefined;
          var formatted = RLT.binding.formatValue(raw, {
            decimals: col.decimals === undefined ? null : col.decimals,
            unit: col.unit || '',
            emptyText: col.emptyText === undefined ? '-' : col.emptyText,
            dateFormat: col.dateFormat || ''
          });
          var cell = el('td', { text: formatted.text });
          cell.style.border = border;
          cell.style.padding = (conf.cellPaddingMm || 0.6) + 'mm';
          cell.style.textAlign = col.align || 'left';
          cell.style.height = (conf.rowHeightMm || 7) + 'mm';
          /* 外部データが表示指定を持つ場合のみ反映する */
          if (raw && typeof raw === 'object' && raw.display && raw.display.color) {
            cell.style.color = raw.display.color;
          }
          trBody.appendChild(cell);
        });
        tbody.appendChild(trBody);
      }
      if (conf.maxRows > 0 && rows.length > conf.maxRows) {
        var moreTr = el('tr');
        var moreTd = el('td', {
          class: 'rpt-table__empty',
          text: '他 ' + (rows.length - conf.maxRows) + ' 件（最大表示行数 ' + conf.maxRows + ' 行）'
        });
        moreTd.colSpan = columns.length;
        moreTd.style.border = border;
        moreTd.style.padding = (conf.cellPaddingMm || 0.6) + 'mm';
        moreTr.appendChild(moreTd);
        tbody.appendChild(moreTr);
      }
    }
    table.appendChild(tbody);
    body.appendChild(table);
    return body;
  }

  function renderImage(element, ctx) {
    var body = el('div', { class: 'el__body' });
    applyBodyStyle(body, element.style);
    var conf = element.image || {};
    var src = null;

    if (element.binding) {
      var state = RLT.binding.bindingState(element, ctx.data);
      if (state === 'missing') {
        body.appendChild(missingBlock('参照先が見つかりません', element.binding));
        return body;
      }
      if (state === 'nodata') {
        body.appendChild(missingBlock('データ未読込', element.binding));
        return body;
      }
      var hit = RLT.binding.resolve(ctx.data, element.binding);
      var value = hit.value;
      if (value && typeof value === 'object') value = value.src;
      src = safeImageSrc(value);
      if (!src && hit.found) {
        body.appendChild(missingBlock('画像として読めません', '対応形式: data:image/… または https://…'));
        return body;
      }
    }
    if (!src) src = safeImageSrc(conf.src);

    if (!src) {
      body.appendChild(missingBlock('画像未取得', 'データ項目を割り当てるか、URL を指定してください'));
      return body;
    }

    var img = el('img', { src: src, alt: conf.alt || '' });
    img.dataset.fit = conf.preserveAspectRatio === false ? 'fill' : (conf.fit || 'contain');
    img.addEventListener('error', function () {
      util.clear(body);
      body.appendChild(missingBlock('画像を読み込めませんでした', conf.alt || ''));
    });
    body.appendChild(img);
    return body;
  }

  function renderChart(element, ctx) {
    var body = el('div', { class: 'el__body' });
    body.style.padding = (element.style.paddingMm || 0) + 'mm';
    body.style.background = element.style.background || 'transparent';
    if (element.style.borderWidthMm > 0) {
      body.style.border = element.style.borderWidthMm + 'mm ' +
        (element.style.borderStyle || 'solid') + ' ' + (element.style.borderColor || '#000');
    }

    var state = RLT.binding.bindingState(element, ctx.data);
    if (state === 'unbound') {
      body.appendChild(missingBlock('グラフのデータ未割り当て', 'labels と series を持つ項目を割り当ててください'));
      return body;
    }
    if (state === 'missing') {
      body.appendChild(missingBlock('参照先が見つかりません', element.binding));
      return body;
    }
    if (state === 'nodata') {
      body.appendChild(missingBlock('データ未読込', element.binding));
      return body;
    }

    var hit = RLT.binding.resolve(ctx.data, element.binding);
    var chartData = RLT.binding.normalizeChartData(hit.value);
    if (!chartData) {
      body.appendChild(missingBlock('グラフデータが不足しています',
        '{ labels: [...], series: [{ name, values }] } の形が必要です'));
      return body;
    }

    var pad = (element.style.paddingMm || 0) * 2;
    body.appendChild(RLT.chart.render(
      chartData, element.chart || {},
      Math.max(4, element.widthMm - pad),
      Math.max(4, element.heightMm - pad)
    ));
    return body;
  }

  var RENDERERS = {
    'text': renderText,
    'data-field': renderDataField,
    'box': renderBox,
    'line': renderLine,
    'table': renderTable,
    'image': renderImage,
    'chart': renderChart,
    'page-number': renderPageNumber
  };

  /* ---------------------------------------------------------------------------
     公開関数
     ------------------------------------------------------------------------ */

  /**
   * 部品 1 つを描画する。
   * @param {object} element
   * @param {object} ctx { mode:'edit'|'output', data, pageIndex, pageCount, issueLevel }
   */
  function renderElement(element, ctx) {
    ctx = ctx || {};
    var node = el('div', {
      class: 'el el--' + element.type,
      dataset: { id: element.id, type: element.type }
    });
    node.style.left = element.xMm + 'mm';
    node.style.top = element.yMm + 'mm';
    node.style.width = element.widthMm + 'mm';
    node.style.height = element.heightMm + 'mm';

    if (element.hidden) {
      if (ctx.mode === 'output') return null;      /* 出力には出さない */
      node.dataset.hidden = 'true';
    }
    if (element.locked) node.dataset.locked = 'true';
    if (element.style.wrap === false) node.dataset.wrap = 'off';
    if (element.style.ellipsis) node.dataset.ellipsis = 'on';

    if (RLT.model.isBindable(element)) {
      node.dataset.bindingState = RLT.binding.bindingState(element, ctx.data) || 'unbound';
    }
    /* 見た目の輪郭がない部品は、編集中だけ薄い破線で場所が分かるようにする */
    if (ctx.mode === 'edit' && element.style.borderWidthMm <= 0 && !element.style.background &&
        (element.type === 'box' || element.type === 'text' || element.type === 'data-field' ||
         element.type === 'page-number')) {
      node.classList.add('el--empty-frame');
    }

    var renderer = RENDERERS[element.type] || renderBox;
    node.appendChild(renderer(element, ctx));

    /* 編集中は、検証で見つかった問題を発生箇所へ即時表示する（仕様書 6.1） */
    if (ctx.mode === 'edit' && ctx.issueLevel) {
      node.appendChild(el('div', {
        class: 'el__badge el__badge--' + (ctx.issueLevel === 'error' ? 'error' : 'warn'),
        html: RLT.icon(ctx.issueLevel === 'error' ? 'error' : 'warning') +
              '<span>' + util.escapeHtml(ctx.issueLabel || '') + '</span>'
      }));
    }
    return node;
  }

  RLT.renderer = {
    renderElement: renderElement,
    applyBodyStyle: applyBodyStyle,
    safeImageSrc: safeImageSrc,
    fontStack: fontStack
  };
})(window.RLT);
