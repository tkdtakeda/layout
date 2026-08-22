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

  /** 枠・地色・角丸など、箱としての書式 */
  function applyBoxStyle(node, style) {
    node.style.background = style.background || 'transparent';
    node.style.padding = (style.paddingMm || 0) + 'mm';
    node.style.borderRadius = (style.radiusMm || 0) + 'mm';
    if (style.radiusMm > 0) node.style.overflow = 'hidden';
    if (style.borderWidthMm > 0) {
      node.style.border = style.borderWidthMm + 'mm ' + (style.borderStyle || 'solid') + ' ' +
        (style.borderColor || '#000');
    } else {
      node.style.border = 'none';
    }
  }

  /** 共通の書式を body へ適用する。上下位置は縦並びの flex、左右位置は text-align。 */
  function applyBodyStyle(body, style) {
    body.style.fontFamily = fontStack(style.fontFamily);
    body.style.fontSize = style.fontSizePt + 'pt';
    body.style.fontWeight = style.bold ? '700' : '400';
    body.style.fontStyle = style.italic ? 'italic' : 'normal';
    body.style.lineHeight = String(style.lineHeight || 1.35);
    body.style.letterSpacing = (style.letterSpacingPt || 0) + 'pt';
    body.style.color = style.color || 'inherit';
    applyBoxStyle(body, style);
    body.style.flexDirection = 'column';
    body.style.justifyContent = VALIGN_TO_FLEX[style.valign] || 'center';
    body.style.alignItems = 'stretch';
    body.style.textAlign = style.align || 'left';
  }

  /**
   * 改行で区切って段落として並べる。2 段落目以降へ段落間隔を入れる。
   * @param {HTMLElement} body
   * @param {string} text
   * @param {object} style
   * @param {string} [className] 追加のクラス（未割り当て表示など）
   */
  function appendParagraphs(body, text, style, className) {
    var source = String(text === null || text === undefined ? '' : text);
    var lines = source.split('\n');
    var spacing = style.paragraphSpacingMm || 0;
    lines.forEach(function (line, index) {
      var para = el('div', { class: 'el__para' + (className ? ' ' + className : '') });
      /* 空行も高さを保つ */
      para.textContent = line === '' ? '\u00a0' : line;
      para.style.textAlign = style.align || 'left';
      if (index > 0 && spacing > 0) para.style.marginTop = spacing + 'mm';
      body.appendChild(para);
    });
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

  function renderText(element, ctx) {
    var body = el('div', { class: 'el__body' });
    applyBodyStyle(body, element.style);
    /* {{ … }} があればデータ・システム変数・計算式を差し込む */
    var result = RLT.expression.interpolate(element.text || '', ctx.expr);
    appendParagraphs(body, result.text, element.style);
    if (result.errors.length && ctx.mode === 'edit') body.dataset.exprError = 'true';
    return body;
  }

  function renderDataField(element, ctx) {
    var body = el('div', { class: 'el__body' });
    applyBodyStyle(body, element.style);
    var emptyText = (element.format && element.format.emptyText) || '-';

    /* --- 計算式モード --------------------------------------------------- */
    if (element.source === 'expression') {
      if (!element.expression) {
        appendParagraphs(body, ctx.mode === 'edit' ? '計算式が未入力' : emptyText,
          element.style, 'el__placeholder');
        return body;
      }
      var evaluated = RLT.expression.evaluate(element.expression, ctx.expr);
      if (!evaluated.ok) {
        body.dataset.exprError = 'true';
        appendParagraphs(body, ctx.mode === 'edit' ? '式のエラー: ' + evaluated.error : emptyText,
          element.style, 'el__placeholder');
        return body;
      }
      var calc = RLT.binding.formatValue(evaluated.value, element.format);
      appendParagraphs(body, calc.text, element.style, calc.isEmpty ? 'el__placeholder' : null);
      return body;
    }

    /* --- データ項目モード ------------------------------------------------ */
    var state = RLT.binding.bindingState(element, ctx.data);

    if (state === 'unbound') {
      appendParagraphs(body, ctx.mode === 'edit' ? '未割り当て' : emptyText,
        element.style, 'el__placeholder');
      return body;
    }
    if (state === 'missing') {
      appendParagraphs(body,
        ctx.mode === 'edit' ? '参照先なし: ' + element.binding : emptyText,
        element.style, 'el__placeholder');
      return body;
    }
    if (state === 'nodata') {
      appendParagraphs(body, element.binding, element.style, 'el__placeholder');
      return body;
    }

    var hit = RLT.binding.resolve(ctx.data, element.binding);
    var formatted = RLT.binding.formatValue(hit.value, element.format);
    appendParagraphs(body, formatted.text, element.style, formatted.isEmpty ? 'el__placeholder' : null);

    /* 表示指定が外部データに含まれる場合のみ反映する（帳票側では判定しない） */
    var display = hit.value && typeof hit.value === 'object' ? hit.value.display : null;
    if (display && typeof display === 'object') {
      util.qsa('.el__para', body).forEach(function (para) {
        if (display.color) para.style.color = display.color;
        if (display.bold) para.style.fontWeight = '700';
      });
    }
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
    /* {{ … }} の差し込みも使える（例: {{system.today:YYYY/MM/DD}}） */
    var result = RLT.expression.interpolate(content, ctx.expr);
    appendParagraphs(body, result.text, element.style);
    if (result.errors.length && ctx.mode === 'edit') body.dataset.exprError = 'true';
    return body;
  }

  function renderTable(element, ctx) {
    var body = el('div', { class: 'el__body' });
    var style = element.style;
    var conf = element.table || {};
    applyBoxStyle(body, style);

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

    /* 罫線は太さ・色・線種を個別に指定できる */
    var border = (conf.borderWidthMm === undefined ? 0.2 : conf.borderWidthMm) + 'mm ' +
      (conf.borderStyle || 'solid') + ' ' + (conf.borderColor || '#5b6b7b');
    var padding = (conf.cellPaddingMm === undefined ? 0.6 : conf.cellPaddingMm) + 'mm';
    var rowHeight = (conf.rowHeightMm || 7) + 'mm';

    var table = el('table', { class: 'rpt-table' });
    table.style.fontFamily = fontStack(style.fontFamily);
    table.style.fontSize = style.fontSizePt + 'pt';
    table.style.color = style.color;
    table.style.lineHeight = String(style.lineHeight || 1.3);
    table.style.letterSpacing = (style.letterSpacingPt || 0) + 'pt';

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
        th.style.padding = padding;
        th.style.background = conf.headerBackground || 'transparent';
        if (conf.headerColor) th.style.color = conf.headerColor;
        th.style.fontWeight = conf.headerBold === false ? '400' : '700';
        th.style.textAlign = 'center';
        th.style.height = rowHeight;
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
      td.style.padding = padding;
      td.style.height = rowHeight;
      if (conf.cellBackground) td.style.background = conf.cellBackground;
      emptyTr.appendChild(td);
      tbody.appendChild(emptyTr);
    } else {
      var limit = conf.maxRows > 0 ? Math.min(rows.length, conf.maxRows) : rows.length;
      for (var r = 0; r < limit; r += 1) {
        var row = rows[r];
        var trBody = el('tr');
        /* 交互行の塗りつぶし（指定があるときだけ） */
        var rowBackground = (conf.stripeBackground && r % 2 === 1)
          ? conf.stripeBackground
          : (conf.cellBackground || '');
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
          cell.style.padding = padding;
          cell.style.textAlign = col.align || 'left';
          cell.style.height = rowHeight;
          /* 列ごとの塗りつぶしがあれば、行の塗りより優先する */
          var background = col.background || rowBackground;
          if (background) cell.style.background = background;
          if (col.color) cell.style.color = col.color;
          if (col.bold) cell.style.fontWeight = '700';
          /* 外部データが表示指定を持つ場合のみ反映する */
          if (raw && typeof raw === 'object' && raw.display) {
            if (raw.display.color) cell.style.color = raw.display.color;
            if (raw.display.background) cell.style.background = raw.display.background;
            if (raw.display.bold) cell.style.fontWeight = '700';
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
        moreTd.style.padding = padding;
        moreTr.appendChild(moreTd);
        tbody.appendChild(moreTr);
      }
    }
    table.appendChild(tbody);

    /* 角丸は包み枠で切り取る。罫線の重なりを崩さないので印刷でも欠けない。 */
    var wrap = el('div', { class: 'rpt-table-wrap' });
    if (conf.radiusMm > 0) {
      wrap.style.borderRadius = conf.radiusMm + 'mm';
      wrap.style.overflow = 'hidden';
    }
    wrap.appendChild(table);
    body.appendChild(wrap);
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
    applyBoxStyle(body, element.style);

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
    /* 差し込み変数・計算式の評価文脈（データ＋システム変数）を用意する */
    if (!ctx.expr) ctx.expr = RLT.expression.context(ctx);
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
    applyBoxStyle: applyBoxStyle,
    appendParagraphs: appendParagraphs,
    safeImageSrc: safeImageSrc,
    fontStack: fontStack
  };
})(window.RLT);
