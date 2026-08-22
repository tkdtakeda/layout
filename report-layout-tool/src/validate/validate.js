/* =============================================================================
   validate.js — レイアウト検証（仕様書 21）
   結果は エラー / 警告 / 情報 に分類し、必ず「根拠」を添える（基本設計 ルール6）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;

  var LEVEL = {
    error: { label: 'エラー', icon: 'error', order: 0 },
    warn:  { label: '警告',   icon: 'warning', order: 1 },
    info:  { label: '情報',   icon: 'info', order: 2 }
  };

  function issue(level, code, message, reason, elementId, pageIndex) {
    return {
      level: level, code: code, message: message, reason: reason,
      elementId: elementId || null, pageIndex: pageIndex === undefined ? null : pageIndex
    };
  }

  /**
   * テンプレート全体を検証する。
   * @param {object} ctx { template, data, measure(elementId) }
   *        measure は描画済み DOM から文字あふれを測る関数（省略可）
   */
  function validate(ctx) {
    var template = ctx.template;
    var data = ctx.data;
    var issues = [];
    if (!template) return issues;

    var paper = template.paper;
    var printable = RLT.paper.printableArea(paper);
    var seenIds = {};

    template.pages.forEach(function (page, pageIndex) {
      /* 差し込み変数・計算式は、そのページのページ番号などを含めて評価する */
      var exprCtx = RLT.expression.context({
        data: data, pageIndex: pageIndex, pageCount: template.pages.length
      });

      /* --- 重なり（仕様書 13） --------------------------------------------- */
      RLT.geometry.findOverlaps(page.elements).forEach(function (hit) {
        var nameA = elementName(hit.a);
        var nameB = elementName(hit.b);
        var size = util.roundMm(hit.rect.w) + '×' + util.roundMm(hit.rect.h) + ' mm';
        if (hit.level === 'error') {
          issues.push(issue('error', 'overlap-deny',
            '重なり禁止の部品が重なっています：' + nameA + ' と ' + nameB,
            '重複範囲 ' + size + '／重なりモード：' +
              nameA + '=' + overlapLabel(hit.a) + '、' + nameB + '=' + overlapLabel(hit.b),
            hit.a.id, pageIndex));
        } else {
          issues.push(issue('warn', 'overlap-warn',
            '部品が重なっています：' + nameA + ' と ' + nameB,
            '重複範囲 ' + size + '／重なりモード「警告」の部品が含まれています',
            hit.a.id, pageIndex));
        }
      });

      page.elements.forEach(function (element) {
        var name = elementName(element);
        var b = RLT.geometry.bounds(element);

        /* --- 部品 ID の重複 ------------------------------------------------ */
        if (seenIds[element.id]) {
          issues.push(issue('error', 'duplicate-id',
            '部品 ID が重複しています：' + element.id,
            '同じ ID の部品が ' + seenIds[element.id] + ' にもあります。JSON 保存時に区別できません',
            element.id, pageIndex));
        } else {
          seenIds[element.id] = 'ページ ' + (pageIndex + 1);
        }

        /* --- 用紙外・印刷可能領域外（仕様書 7.3） -------------------------- */
        var area = RLT.geometry.areaState(element, paper);
        if (area === 'outside-paper') {
          issues.push(issue('error', 'outside-paper',
            '用紙の外にはみ出しています：' + name,
            '配置範囲 X ' + util.mm(b.x) + '〜' + util.mm(b.right) +
              '／Y ' + util.mm(b.y) + '〜' + util.mm(b.bottom) +
              '（用紙 ' + util.mm(paper.widthMm) + ' × ' + util.mm(paper.heightMm) + '）',
            element.id, pageIndex));
        } else if (area === 'outside-printable') {
          issues.push(issue('warn', 'outside-printable',
            '印刷可能領域からはみ出しています：' + name,
            '印刷可能領域 X ' + util.mm(printable.xMm) + '〜' + util.mm(printable.xMm + printable.widthMm) +
              '／Y ' + util.mm(printable.yMm) + '〜' + util.mm(printable.yMm + printable.heightMm) +
              '（余白 上' + printable.yMm + ' 右' + paper.marginMm.right +
              ' 下' + paper.marginMm.bottom + ' 左' + paper.marginMm.left + ' mm）',
            element.id, pageIndex));
        }

        /* --- 差し込み変数と計算式 ------------------------------------------ */
        if (element.type === 'data-field' && element.source === 'expression') {
          if (!element.expression) {
            issues.push(issue('warn', 'expression-empty',
              '計算式が入力されていません：' + name,
              '値の取得元が「計算式」になっていますが、式が空です',
              element.id, pageIndex));
          } else {
            var evaluated = RLT.expression.evaluate(element.expression, exprCtx);
            if (!evaluated.ok) {
              issues.push(issue('error', 'expression-error',
                '計算式を評価できません：' + name,
                '式「' + element.expression + '」／' + evaluated.error,
                element.id, pageIndex));
            }
          }
        }
        if (element.type === 'text' || element.type === 'page-number') {
          var source = element.type === 'text'
            ? element.text
            : (element.pageNumber && element.pageNumber.format);
          if (RLT.expression.hasPlaceholder(source)) {
            RLT.expression.interpolate(source, exprCtx).errors.forEach(function (e) {
              issues.push(issue('error', 'placeholder-error',
                '差し込み変数を評価できません：' + name,
                '{{' + e.source + '}} ／ ' + e.message,
                element.id, pageIndex));
            });
          }
        }

        /* --- データ割り当て（仕様書 16.3） --------------------------------- */
        if (RLT.model.isBindable(element) && element.source !== 'expression') {
          var state = RLT.binding.bindingState(element, data);
          if (state === 'unbound') {
            issues.push(issue('warn', 'unbound',
              'データが割り当てられていません：' + name,
              '部品種別「' + RLT.model.typeLabel(element.type) + '」は表示する値の割り当てが必要です',
              element.id, pageIndex));
          } else if (state === 'missing') {
            issues.push(issue('error', 'missing-binding',
              '参照先のデータがありません：' + name,
              '割り当てパス「' + element.binding + '」は、読み込み中のデータ（' +
                (ctx.dataSourceName || '未読込') + '）に存在しません',
              element.id, pageIndex));
          }
        }

        /* --- 表の列定義（仕様書 10） --------------------------------------- */
        if (element.type === 'table' && element.binding && data) {
          var hit = RLT.binding.resolve(data, element.binding);
          if (hit.found && Array.isArray(hit.value)) {
            var conf = element.table || {};
            var columns = conf.columns || [];
            if (!columns.length) {
              issues.push(issue('warn', 'table-no-columns',
                '表の列が定義されていません：' + name,
                '列未定義のため、割り当てデータの先頭行から自動生成して表示しています',
                element.id, pageIndex));
            } else if (hit.value.length && typeof hit.value[0] === 'object' && hit.value[0] !== null) {
              var rowKeys = Object.keys(hit.value[0]);
              var unknown = columns.filter(function (col) { return rowKeys.indexOf(col.key) === -1; });
              if (unknown.length) {
                issues.push(issue('warn', 'table-column-mismatch',
                  '表の列定義がデータと一致しません：' + name,
                  'データ側に無い列キー：' + unknown.map(function (c) { return c.key; }).join('、') +
                    '／データ側の項目：' + rowKeys.join('、'),
                  element.id, pageIndex));
              }
              var totalWidth = columns.reduce(function (sum, c) { return sum + (c.widthMm || 0); }, 0);
              if (totalWidth > element.widthMm + 0.5) {
                issues.push(issue('warn', 'table-width-overflow',
                  '表の列幅の合計が部品幅を超えています：' + name,
                  '列幅合計 ' + util.mm(totalWidth) + ' ＞ 部品幅 ' + util.mm(element.widthMm),
                  element.id, pageIndex));
              }
            }
          }
        }

        /* --- 画像未取得（仕様書 21） --------------------------------------- */
        if (element.type === 'image') {
          var hasBinding = !!element.binding;
          var hasSrc = !!(element.image && element.image.src);
          if (!hasBinding && !hasSrc) {
            issues.push(issue('warn', 'image-missing',
              '画像が指定されていません：' + name,
              'データ項目の割り当て、または画像 URL の指定が必要です',
              element.id, pageIndex));
          } else if (hasBinding && data) {
            var imageHit = RLT.binding.resolve(data, element.binding);
            var value = imageHit.value;
            if (value && typeof value === 'object') value = value.src;
            if (imageHit.found && !RLT.renderer.safeImageSrc(value)) {
              issues.push(issue('warn', 'image-unsupported',
                '画像として扱えないデータです：' + name,
                '対応形式は data:image/… または https://… です（受け取った型: ' +
                  RLT.binding.KIND_LABEL[RLT.binding.valueKind(imageHit.value)] + '）',
                element.id, pageIndex));
            }
          }
        }

        /* --- グラフデータ不足（仕様書 11） --------------------------------- */
        if (element.type === 'chart' && element.binding && data) {
          var chartHit = RLT.binding.resolve(data, element.binding);
          if (chartHit.found && !RLT.binding.normalizeChartData(chartHit.value)) {
            issues.push(issue('warn', 'chart-data',
              'グラフに必要なデータが足りません：' + name,
              '必要な形： { labels: [...], series: [{ name, values: [...] }] }',
              element.id, pageIndex));
          }
        }

        /* --- 非表示・ロックの矛盾 ------------------------------------------ */
        if (element.hidden && element.binding) {
          issues.push(issue('info', 'hidden-bound',
            '非表示の部品にデータが割り当てられています：' + name,
            '割り当て「' + element.binding + '」は印刷結果に出力されません',
            element.id, pageIndex));
        }
        if (element.locked && area !== 'inside') {
          issues.push(issue('info', 'locked-outside',
            'ロック中の部品が印刷範囲外にあります：' + name,
            '移動するにはレイヤーでロックを解除してください',
            element.id, pageIndex));
        }

        /* --- 文字切れの可能性（描画済み DOM を実測する） -------------------- */
        if (ctx.measure) {
          var overflow = ctx.measure(element.id);
          if (overflow && (overflow.x > 1 || overflow.y > 1)) {
            issues.push(issue('info', 'clipped-text',
              '内容が部品の中に収まっていない可能性があります：' + name,
              '実測はみ出し量 横 ' + Math.round(overflow.x) + ' px ／ 縦 ' + Math.round(overflow.y) +
                ' px（部品サイズ ' + util.mm(element.widthMm) + ' × ' + util.mm(element.heightMm) + '）',
              element.id, pageIndex));
          }
        }
      });
    });

    issues.sort(function (a, b) { return LEVEL[a.level].order - LEVEL[b.level].order; });
    return issues;
  }

  function elementName(element) {
    return element.name || RLT.model.typeLabel(element.type);
  }

  function overlapLabel(element) {
    var mode = RLT.model.OVERLAP_MODES[element.overlap];
    return mode ? mode.label : element.overlap;
  }

  function summarize(issues) {
    var counts = { error: 0, warn: 0, info: 0 };
    issues.forEach(function (i) { counts[i.level] += 1; });
    return counts;
  }

  /** 発生箇所ごとの最も重い段階（部品バッジ用） */
  function byElement(issues) {
    var map = {};
    issues.forEach(function (i) {
      if (!i.elementId) return;
      var current = map[i.elementId];
      if (!current || LEVEL[i.level].order < LEVEL[current.level].order) {
        map[i.elementId] = i;
      }
    });
    return map;
  }

  RLT.validate = {
    LEVEL: LEVEL,
    run: validate,
    summarize: summarize,
    byElement: byElement
  };
})(window.RLT);
