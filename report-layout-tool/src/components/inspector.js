/* =============================================================================
   inspector.js — 右側の設定パネル
   選択が無いときは用紙とテンプレート、選択があるときはその部品の設定を出す。
   通常設定と詳細設定を分け、初期画面に設定を過剰表示しない（仕様書 6.1）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var ui = RLT.ui;
  var store = RLT.store;
  var el = util.el;

  var dom = {};
  var open = { position: true, content: true, format: true, detail: false, paper: true, meta: false };

  function mount(node) {
    dom.root = node;
    dom.identity = el('div', { class: 'inspector__identity' });
    dom.scroll = el('div', { class: 'panel__scroll' });
    node.appendChild(el('div', { class: 'panel__head' }, [
      el('h2', { class: 'panel__title', text: '設定' })
    ]));
    node.appendChild(dom.identity);
    node.appendChild(dom.scroll);
    render();
  }

  /* ---------------------------------------------------------------------------
     フォーカスを保ったまま作り直す
     ------------------------------------------------------------------------ */
  function captureFocus() {
    var active = document.activeElement;
    if (!active || !dom.scroll.contains(active)) return null;
    return {
      key: active.getAttribute('data-field-key'),
      start: active.selectionStart, end: active.selectionEnd
    };
  }

  function restoreFocus(snapshot) {
    if (!snapshot || !snapshot.key) return;
    var node = dom.scroll.querySelector('[data-field-key="' + snapshot.key + '"]');
    if (!node) return;
    node.focus();
    if (snapshot.start !== null && snapshot.start !== undefined && node.setSelectionRange) {
      try { node.setSelectionRange(snapshot.start, snapshot.end); } catch (e) { /* number 型など */ }
    }
  }

  /* ---------------------------------------------------------------------------
     共通の更新ヘルパー
     ------------------------------------------------------------------------ */
  function editOne(element, label, apply) {
    RLT.actions.updateElement(element.id, label, function (target) {
      apply(target);
      return true;
    });
  }

  function editStyle(element, label, key, value) {
    editOne(element, label, function (target) { target.style[key] = value; });
  }

  function editMany(label, apply) {
    RLT.actions.updateSelected(label, function (target) { apply(target); return true; });
  }

  /* ---------------------------------------------------------------------------
     位置とサイズ（仕様書 12.2 / 12.3）
     ------------------------------------------------------------------------ */
  function positionSection(element) {
    var paper = store.state.template.paper;
    var area = RLT.geometry.areaState(element, paper);
    var printable = RLT.paper.printableArea(paper);

    var areaChip;
    if (area === 'outside-paper') {
      areaChip = ui.chip({
        tone: 'danger', icon: 'error', label: '用紙の外にはみ出しています',
        title: '用紙 ' + util.mm(paper.widthMm) + ' × ' + util.mm(paper.heightMm)
      });
    } else if (area === 'outside-printable') {
      areaChip = ui.chip({
        tone: 'warn', icon: 'warning', label: '印刷可能領域の外です',
        title: '印刷可能領域 X ' + util.mm(printable.xMm) + '〜' + util.mm(printable.xMm + printable.widthMm)
      });
    } else {
      areaChip = ui.chip({ tone: 'ok', icon: 'check-circle', label: '印刷可能領域の中です' });
    }

    function num(key, labelText, fieldKey) {
      return ui.field({
        label: labelText,
        control: ui.numberInput({
          key: fieldKey, value: element[key], step: 0.5, unit: 'mm',
          disabled: element.locked, reason: 'ロック中は変更できません',
          onChange: function (v) {
            editOne(element, labelText + ' を変更', function (target) { target[key] = util.roundMm(v); });
          }
        })
      });
    }

    return ui.section({
      title: '位置とサイズ', open: open.position,
      onToggle: function (v) { open.position = v; },
      body: [
        el('div', { class: 'field-grid' }, [
          num('xMm', 'X（左端）', 'x'), num('yMm', 'Y（上端）', 'y'),
          num('widthMm', '幅', 'w'), num('heightMm', '高さ', 'h')
        ]),
        el('div', { style: { marginTop: 'var(--space-2)' } }, [areaChip]),
        el('div', {
          class: 'field__hint',
          text: '右端 ' + util.mm(element.xMm + element.widthMm) +
                ' ／ 下端 ' + util.mm(element.yMm + element.heightMm) +
                '（用紙 ' + util.mm(paper.widthMm) + ' × ' + util.mm(paper.heightMm) + '）'
        })
      ]
    });
  }

  /* ---------------------------------------------------------------------------
     データ割り当て（仕様書 16.3）
     ------------------------------------------------------------------------ */
  function bindingBox(element) {
    var state = store.state;
    var stateKey = RLT.binding.bindingState(element, state.data.values) || 'unbound';
    var info = RLT.binding.STATES[stateKey];
    var tone = info.tone === 'danger' ? 'danger' : (info.tone === 'warn' ? 'warn' : (info.tone === 'ok' ? 'ok' : 'muted'));

    var box = el('div', { class: 'binding-box' }, [
      el('div', { class: 'binding-box__path' }, [
        el('span', { html: RLT.icon(element.binding ? 'link' : 'unlink') }),
        el('span', { text: element.binding || '（未割り当て）' })
      ]),
      el('div', { class: 'binding-box__row' }, [
        ui.chip({ tone: tone, icon: info.icon, label: info.label, title: info.reason })
      ])
    ]);

    if (info.reason) {
      box.appendChild(el('div', { class: 'field__hint', text: info.reason }));
    }

    /* 出どころと実際の値を画面で追えるようにする（ルール6） */
    if (element.binding && state.data.values) {
      var hit = RLT.binding.resolve(state.data.values, element.binding);
      if (hit.found) {
        box.appendChild(el('div', { class: 'binding-box__preview' }, [
          el('span', { text: '現在の値（出典：' + state.data.sourceName + '）' }),
          el('b', { text: RLT.binding.previewText(hit.value) })
        ]));
      }
    }

    var row = el('div', { class: 'binding-box__row' }, [
      ui.button({
        icon: 'database', label: 'データから選ぶ',
        onClick: function () { showBindingPicker(element); }
      }),
      ui.button({
        icon: 'unlink', ariaLabel: '割り当てを外す', title: '割り当てを外す',
        disabled: !element.binding, reason: 'まだ割り当てられていません',
        onClick: function () { RLT.actions.setBinding(element.id, ''); }
      })
    ]);
    box.appendChild(row);
    return box;
  }

  /** 割り当て可能なパスを、部品の種類に合わせて集める */
  function collectPaths(root, kind) {
    var out = [];
    function walk(value, path) {
      var nodeKind = RLT.binding.valueKind(value);
      var ok = false;
      if (kind === 'array') ok = nodeKind === 'array';
      else if (kind === 'chart') ok = !!RLT.binding.normalizeChartData(value);
      else if (kind === 'image') {
        ok = nodeKind === 'image' ||
             (nodeKind === 'object' && typeof value.src === 'string' && /^data:image\//.test(value.src));
      } else {
        ok = ['string', 'number', 'boolean', 'image'].indexOf(nodeKind) >= 0;
      }
      if (ok && path) out.push({ path: path, kind: nodeKind, value: value });
      if (nodeKind === 'object') {
        Object.keys(value).forEach(function (key) {
          walk(value[key], path ? path + '.' + key : key);
        });
      } else if (nodeKind === 'array' && value.length && typeof value[0] === 'object' && value[0] !== null) {
        Object.keys(value[0]).forEach(function (key) {
          walk(value[0][key], (path ? path : '') + '[0].' + key);
        });
      }
    }
    walk(root, '');
    return out;
  }

  function showBindingPicker(element) {
    var state = store.state;
    if (!state.data.values) {
      RLT.toast.show({
        level: 'warn',
        message: 'データが読み込まれていません。左の「データ」タブからサンプルまたは JSON を読み込んでください'
      });
      return;
    }
    var kind = RLT.model.bindingKind(element);
    var paths = collectPaths(state.data.values, kind);
    var listNode = el('div', { style: { display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' } });
    var query = '';

    function renderList(close) {
      util.clear(listNode);
      var filtered = paths.filter(function (p) {
        return !query || p.path.toLowerCase().indexOf(query.toLowerCase()) >= 0;
      });
      if (!filtered.length) {
        listNode.appendChild(ui.emptyState({
          icon: 'search',
          title: '割り当てられる項目が見つかりません',
          description: kind === 'array' ? 'この部品には配列データが必要です。'
            : (kind === 'chart' ? 'labels と series を持つ項目が必要です。'
            : (kind === 'image' ? 'data:image/… 形式の項目が必要です。' : '検索語を変えてみてください。'))
        }));
        return;
      }
      filtered.forEach(function (item) {
        var btn = el('button', {
          class: 'preset-item', type: 'button',
          style: { cursor: 'pointer' },
          'aria-pressed': String(item.path === element.binding)
        });
        btn.innerHTML = RLT.icon('link');
        btn.appendChild(el('div', { class: 'preset-item__text' }, [
          el('div', { class: 'preset-item__name', style: { fontFamily: 'var(--font-mono)', fontSize: 'var(--font-size-xs)' }, text: item.path }),
          el('div', { class: 'preset-item__meta', text: RLT.binding.KIND_LABEL[item.kind] + ' ／ ' + RLT.binding.previewText(item.value) })
        ]));
        if (item.path === element.binding) {
          btn.appendChild(el('span', { html: RLT.icon('check'), style: { color: 'var(--color-ok-600)' } }));
        }
        btn.addEventListener('click', function () {
          RLT.actions.setBinding(element.id, item.path);
          close();
        });
        listNode.appendChild(btn);
      });
    }

    ui.dialog({
      title: '「' + (element.name || RLT.model.typeLabel(element.type)) + '」へ割り当てるデータ',
      icon: 'database',
      body: function (close) {
        var search = el('div', { class: 'search', html: RLT.icon('search') });
        var input = el('input', { class: 'input', type: 'search', placeholder: 'パスで検索', 'aria-label': 'パスで検索' });
        input.addEventListener('input', function () { query = input.value; renderList(close); });
        search.appendChild(input);
        renderList(close);
        return el('div', {}, [
          el('div', { style: { marginBottom: 'var(--space-4)' } }, [search]),
          el('div', {
            class: 'field__hint',
            style: { marginBottom: 'var(--space-3)' },
            text: '出典：' + store.state.data.sourceName + ' ／ 表示できる形の項目だけを並べています（' +
                  util.counted(paths.length, '項目') + '）'
          }),
          listNode
        ]);
      },
      actions: [{ label: '閉じる' }]
    });
  }

  /* ---------------------------------------------------------------------------
     種別ごとの内容セクション
     ------------------------------------------------------------------------ */
  function contentSection(element) {
    var body = [];
    var title = '内容';

    if (element.type === 'text') {
      body.push(ui.field({
        label: '表示するテキスト',
        control: ui.textArea({
          key: 'text', value: element.text, rows: 3,
          onChange: function (v) { editOne(element, 'テキストを変更', function (t) { t.text = v; }); }
        })
      }));
    } else if (element.type === 'data-field') {
      title = 'データ割り当てと表示書式';
      body.push(bindingBox(element));
      body.push(el('div', { style: { height: 'var(--space-5)' } }));
      body.push(el('div', { class: 'field-grid' }, [
        ui.field({
          label: '小数桁',
          control: ui.select({
            key: 'decimals', value: element.format.decimals === null ? '' : String(element.format.decimals),
            options: [{ value: '', label: 'そのまま' }, { value: '0', label: '0 桁' }, { value: '1', label: '1 桁' },
                      { value: '2', label: '2 桁' }, { value: '3', label: '3 桁' }, { value: '4', label: '4 桁' }],
            onChange: function (v) {
              editOne(element, '小数桁を変更', function (t) {
                t.format.decimals = v === '' ? null : parseInt(v, 10);
              });
            }
          })
        }),
        ui.field({
          label: '単位',
          control: ui.textInput({
            key: 'unit', value: element.format.unit, placeholder: '例: mm',
            onChange: function (v) { editOne(element, '単位を変更', function (t) { t.format.unit = v; }); }
          })
        })
      ]));
      body.push(el('div', { class: 'field-grid' }, [
        ui.field({
          label: '接頭辞',
          control: ui.textInput({
            key: 'prefix', value: element.format.prefix, placeholder: '例: 帳票番号 ',
            onChange: function (v) { editOne(element, '接頭辞を変更', function (t) { t.format.prefix = v; }); }
          })
        }),
        ui.field({
          label: '空のときの表示',
          control: ui.textInput({
            key: 'emptyText', value: element.format.emptyText, placeholder: '-',
            onChange: function (v) { editOne(element, '空値表示を変更', function (t) { t.format.emptyText = v; }); }
          })
        })
      ]));
      body.push(ui.field({
        label: '日付の形式',
        control: ui.select({
          key: 'dateFormat', value: element.format.dateFormat || '',
          options: [
            { value: '', label: '日付として扱わない' },
            { value: 'YYYY/MM/DD', label: '2026/08/22' },
            { value: 'YYYY-MM-DD', label: '2026-08-22' },
            { value: 'YYYY年M月D日', label: '2026年8月22日' },
            { value: 'YYYY/MM/DD HH:mm', label: '2026/08/22 09:15' }
          ],
          onChange: function (v) { editOne(element, '日付形式を変更', function (t) { t.format.dateFormat = v; }); }
        }),
        hint: 'ISO 形式（2026-08-22…）の文字列だけを変換します。'
      }));
    } else if (element.type === 'table') {
      title = 'データ割り当てと列';
      body.push(bindingBox(element));
      body.push(el('div', { style: { height: 'var(--space-5)' } }));
      body.push(columnEditor(element));
      body.push(el('div', { class: 'field-grid' }, [
        ui.field({
          label: '行の高さ',
          control: ui.numberInput({
            key: 'rowH', value: element.table.rowHeightMm, step: 0.5, min: 2, unit: 'mm',
            onChange: function (v) { editOne(element, '行の高さを変更', function (t) { t.table.rowHeightMm = v; }); }
          })
        }),
        ui.field({
          label: '最大表示行数',
          control: ui.numberInput({
            key: 'maxRows', value: element.table.maxRows, step: 1, min: 0, unit: '行',
            onChange: function (v) { editOne(element, '最大表示行数を変更', function (t) { t.table.maxRows = Math.max(0, Math.round(v)); }); }
          })
        })
      ]));
      body.push(ui.checkbox({
        label: '見出し行を表示する', value: element.table.showHeader !== false,
        onChange: function (v) { editOne(element, '見出し行の表示を変更', function (t) { t.table.showHeader = v; }); }
      }));
      body.push(el('div', { style: { height: 'var(--space-3)' } }));
      body.push(ui.checkbox({
        label: '改ページ時に見出しを再表示する', value: element.table.headerRepeat !== false,
        onChange: function (v) { editOne(element, '見出し再表示を変更', function (t) { t.table.headerRepeat = v; }); }
      }));
      body.push(ui.field({
        label: '空配列のときの表示',
        control: ui.textInput({
          key: 'tableEmpty', value: element.table.emptyText,
          onChange: function (v) { editOne(element, '空配列時の表示を変更', function (t) { t.table.emptyText = v; }); }
        })
      }));
    } else if (element.type === 'image') {
      title = '画像';
      body.push(bindingBox(element));
      body.push(el('div', { style: { height: 'var(--space-5)' } }));
      body.push(ui.field({
        label: '画像 URL（割り当てが無いときに使う）',
        control: ui.textInput({
          key: 'imgSrc', value: element.image.src, placeholder: 'https://… または data:image/…',
          onChange: function (v) { editOne(element, '画像 URL を変更', function (t) { t.image.src = v; }); }
        }),
        hint: 'data:image/… と https:// のみ受け付けます。'
      }));
      body.push(ui.field({
        label: '収め方',
        control: ui.segmented({
          value: element.image.fit, ariaLabel: '画像の収め方',
          options: [
            { value: 'contain', label: '全体を表示' },
            { value: 'cover', label: '枠を埋める' },
            { value: 'fill', label: '引き伸ばす' }
          ],
          onChange: function (v) { editOne(element, '画像の収め方を変更', function (t) { t.image.fit = v; }); }
        })
      }));
      body.push(ui.checkbox({
        label: '縦横比を保持する', value: element.image.preserveAspectRatio !== false,
        onChange: function (v) { editOne(element, '縦横比の保持を変更', function (t) { t.image.preserveAspectRatio = v; }); }
      }));
      body.push(el('div', { style: { height: 'var(--space-4)' } }));
      body.push(ui.field({
        label: '代替テキスト',
        control: ui.textInput({
          key: 'alt', value: element.image.alt,
          onChange: function (v) { editOne(element, '代替テキストを変更', function (t) { t.image.alt = v; }); }
        })
      }));
    } else if (element.type === 'chart') {
      title = 'グラフ';
      body.push(bindingBox(element));
      body.push(el('div', { style: { height: 'var(--space-5)' } }));
      body.push(ui.field({
        label: 'グラフの種類',
        control: ui.segmented({
          value: element.chart.kind, ariaLabel: 'グラフの種類',
          options: [
            { value: 'line', label: '折れ線' },
            { value: 'bar', label: '棒' },
            { value: 'scatter', label: '散布' }
          ],
          onChange: function (v) { editOne(element, 'グラフの種類を変更', function (t) { t.chart.kind = v; }); }
        })
      }));
      body.push(el('div', { class: 'field-grid' }, [
        ui.field({
          label: '横軸ラベル',
          control: ui.textInput({
            key: 'xLabel', value: element.chart.xLabel,
            onChange: function (v) { editOne(element, '横軸ラベルを変更', function (t) { t.chart.xLabel = v; }); }
          })
        }),
        ui.field({
          label: '縦軸ラベル',
          control: ui.textInput({
            key: 'yLabel', value: element.chart.yLabel,
            onChange: function (v) { editOne(element, '縦軸ラベルを変更', function (t) { t.chart.yLabel = v; }); }
          })
        })
      ]));
      body.push(ui.checkbox({
        label: '凡例を表示する', value: element.chart.showLegend !== false,
        onChange: function (v) { editOne(element, '凡例の表示を変更', function (t) { t.chart.showLegend = v; }); }
      }));
      body.push(el('div', { style: { height: 'var(--space-3)' } }));
      body.push(ui.checkbox({
        label: 'グリッド線を表示する', value: element.chart.showGrid !== false,
        onChange: function (v) { editOne(element, 'グリッド線の表示を変更', function (t) { t.chart.showGrid = v; }); }
      }));
      body.push(el('div', { style: { height: 'var(--space-3)' } }));
      body.push(ui.checkbox({
        label: '各点を表示する', value: element.chart.showPoints !== false,
        onChange: function (v) { editOne(element, '点の表示を変更', function (t) { t.chart.showPoints = v; }); }
      }));
      body.push(el('div', {
        class: 'field__hint',
        text: '基準線と点別の色分けは、外部データに含まれる指定だけを反映します。規格値の決定や合否判定はこのツールでは行いません。'
      }));
    } else if (element.type === 'line') {
      title = '線';
      body.push(ui.field({
        label: '向き',
        control: ui.segmented({
          value: element.line.orientation, ariaLabel: '線の向き',
          options: [{ value: 'h', label: '横線' }, { value: 'v', label: '縦線' }],
          onChange: function (v) { editOne(element, '線の向きを変更', function (t) { t.line.orientation = v; }); }
        })
      }));
      body.push(el('div', { class: 'field-grid' }, [
        ui.field({
          label: '太さ',
          control: ui.numberInput({
            key: 'lineW', value: element.line.thicknessMm, step: 0.1, min: 0.1, unit: 'mm',
            onChange: function (v) { editOne(element, '線の太さを変更', function (t) { t.line.thicknessMm = v; }); }
          })
        }),
        ui.field({
          label: '線種',
          control: ui.select({
            key: 'lineStyle', value: element.line.style,
            options: [{ value: 'solid', label: '実線' }, { value: 'dashed', label: '破線' }, { value: 'dotted', label: '点線' }],
            onChange: function (v) { editOne(element, '線種を変更', function (t) { t.line.style = v; }); }
          })
        })
      ]));
      body.push(ui.field({
        label: '線の色',
        control: ui.colorInput({
          value: element.line.color,
          onChange: function (v) { editOne(element, '線の色を変更', function (t) { t.line.color = v; }); }
        })
      }));
    } else if (element.type === 'page-number') {
      title = 'ページ番号';
      body.push(ui.field({
        label: '表示形式',
        control: ui.textInput({
          key: 'pnFormat', value: element.pageNumber.format,
          onChange: function (v) { editOne(element, 'ページ番号の形式を変更', function (t) { t.pageNumber.format = v; }); }
        }),
        hint: '{page} は現在ページ、{pages} は総ページ数に置き換わります。'
      }));
    } else {
      return null;
    }

    return ui.section({
      title: title, open: open.content,
      onToggle: function (v) { open.content = v; },
      body: body
    });
  }

  /* ---------------------------------------------------------------------------
     表の列定義（仕様書 10.2）
     ------------------------------------------------------------------------ */
  function columnEditor(element) {
    var columns = element.table.columns || [];
    var wrap = el('div', { class: 'col-editor' });

    wrap.appendChild(el('div', { class: 'col-header' }, [
      el('span', { text: '列見出し' }), el('span', { text: '幅(mm)' }),
      el('span', { text: '揃え' }), el('span', { text: '' })
    ]));

    columns.forEach(function (col, index) {
      wrap.appendChild(el('div', { class: 'col-row' }, [
        ui.textInput({
          key: 'col-label-' + index, value: col.label,
          onChange: function (v) { editOne(element, '列見出しを変更', function (t) { t.table.columns[index].label = v; }); }
        }),
        ui.numberInput({
          key: 'col-width-' + index, value: col.widthMm, step: 1, min: 1,
          onChange: function (v) { editOne(element, '列幅を変更', function (t) { t.table.columns[index].widthMm = util.roundMm(v); }); }
        }),
        ui.select({
          key: 'col-align-' + index, value: col.align || 'left',
          options: [{ value: 'left', label: '左' }, { value: 'center', label: '中' }, { value: 'right', label: '右' }],
          onChange: function (v) { editOne(element, '列の文字揃えを変更', function (t) { t.table.columns[index].align = v; }); }
        }),
        ui.button({
          icon: 'trash', className: 'col-row__del',
          ariaLabel: '「' + (col.label || col.key) + '」列を削除',
          title: 'この列を削除',
          onClick: function () {
            editOne(element, '列「' + (col.label || col.key) + '」を削除', function (t) {
              t.table.columns.splice(index, 1);
            });
          }
        })
      ]));
    });

    if (!columns.length) {
      wrap.appendChild(el('div', {
        class: 'field__hint',
        text: '列が未定義です。データを割り当てると、先頭行から自動で列を作れます。'
      }));
    }

    var hasArray = false;
    if (element.binding && store.state.data.values) {
      var hit = RLT.binding.resolve(store.state.data.values, element.binding);
      hasArray = hit.found && Array.isArray(hit.value) && hit.value.length > 0;
    }

    wrap.appendChild(el('div', { class: 'field__row', style: { marginTop: 'var(--space-2)' } }, [
      ui.button({
        icon: 'database', label: 'データから列を作る',
        disabled: !hasArray,
        reason: element.binding ? '割り当て先に行データがありません' : '先にデータを割り当ててください',
        onClick: function () {
          var hit2 = RLT.binding.resolve(store.state.data.values, element.binding);
          editOne(element, '列定義をデータから作成', function (t) {
            t.table.columns = RLT.binding.inferColumns(hit2.value, t.widthMm);
          });
        }
      }),
      ui.button({
        icon: 'plus', ariaLabel: '列を追加', title: '空の列を追加',
        onClick: function () {
          editOne(element, '列を追加', function (t) {
            t.table.columns.push({ key: '', label: '新しい列', widthMm: 20, align: 'left' });
          });
        }
      })
    ]));

    var total = columns.reduce(function (sum, c) { return sum + (c.widthMm || 0); }, 0);
    wrap.appendChild(el('div', {
      class: 'field__hint',
      text: '列幅の合計 ' + util.mm(total) + ' ／ 部品の幅 ' + util.mm(element.widthMm) +
            (total > element.widthMm + 0.5 ? '（幅を超えています）' : '')
    }));
    return wrap;
  }

  /* ---------------------------------------------------------------------------
     書式
     ------------------------------------------------------------------------ */
  function formatSection(elements) {
    var element = elements[0];
    var many = elements.length > 1;
    function apply(label, fn) {
      if (many) editMany(label, fn); else editOne(element, label, fn);
    }

    return ui.section({
      title: '書式', open: open.format,
      onToggle: function (v) { open.format = v; },
      body: [
        el('div', { class: 'field-grid' }, [
          ui.field({
            label: '書体',
            control: ui.select({
              key: 'fontFamily', value: element.style.fontFamily,
              options: [{ value: 'gothic', label: 'ゴシック体' }, { value: 'mincho', label: '明朝体' }],
              onChange: function (v) { apply('書体を変更', function (t) { t.style.fontFamily = v; }); }
            })
          }),
          ui.field({
            label: '文字サイズ',
            control: ui.numberInput({
              key: 'fontSize', value: element.style.fontSizePt, step: 0.5, min: 4, unit: 'pt',
              onChange: function (v) { apply('文字サイズを変更', function (t) { t.style.fontSizePt = v; }); }
            })
          })
        ]),
        ui.field({
          label: '文字揃え（左右）',
          control: ui.segmented({
            value: element.style.align, ariaLabel: '文字揃え',
            options: [
              { value: 'left', label: '左揃え', icon: 'align-left' },
              { value: 'center', label: '中央揃え', icon: 'align-center-h' },
              { value: 'right', label: '右揃え', icon: 'align-right' }
            ],
            onChange: function (v) { apply('文字揃えを変更', function (t) { t.style.align = v; }); }
          })
        }),
        ui.field({
          label: '文字揃え（上下）',
          control: ui.segmented({
            value: element.style.valign, ariaLabel: '上下の位置',
            options: [
              { value: 'top', label: '上', icon: 'align-top' },
              { value: 'middle', label: '中', icon: 'align-middle' },
              { value: 'bottom', label: '下', icon: 'align-bottom' }
            ],
            onChange: function (v) { apply('上下の位置を変更', function (t) { t.style.valign = v; }); }
          })
        }),
        el('div', { class: 'field__row', style: { marginBottom: 'var(--space-4)' } }, [
          ui.checkbox({
            label: '太字', value: element.style.bold,
            onChange: function (v) { apply('太字を変更', function (t) { t.style.bold = v; }); }
          }),
          ui.checkbox({
            label: '斜体', value: element.style.italic,
            onChange: function (v) { apply('斜体を変更', function (t) { t.style.italic = v; }); }
          })
        ]),
        el('div', { class: 'field-grid' }, [
          ui.field({
            label: '文字色',
            control: ui.colorInput({
              value: element.style.color,
              onChange: function (v) { apply('文字色を変更', function (t) { t.style.color = v; }); }
            })
          }),
          ui.field({
            label: '背景色',
            control: ui.colorInput({
              value: element.style.background || '#ffffff', allowEmpty: true,
              onChange: function (v) { apply('背景色を変更', function (t) { t.style.background = v; }); }
            }),
            hint: element.style.background ? '' : '現在は背景なし（透明）'
          })
        ])
      ]
    });
  }

  /* ---------------------------------------------------------------------------
     詳細設定（初期状態では閉じる。ルール1）
     ------------------------------------------------------------------------ */
  function detailSection(elements) {
    var element = elements[0];
    var many = elements.length > 1;
    function apply(label, fn) {
      if (many) editMany(label, fn); else editOne(element, label, fn);
    }

    var overlapOptions = Object.keys(RLT.model.OVERLAP_MODES).map(function (key) {
      return { value: key, label: RLT.model.OVERLAP_MODES[key].label };
    });
    var overlapHint = (RLT.model.OVERLAP_MODES[element.overlap] || {}).hint || '';

    var body = [
      ui.field({
        label: '枠線の太さ',
        control: ui.numberInput({
          key: 'borderW', value: element.style.borderWidthMm, step: 0.1, min: 0, unit: 'mm',
          onChange: function (v) { apply('枠線の太さを変更', function (t) { t.style.borderWidthMm = v; }); }
        }),
        hint: element.style.borderWidthMm > 0 ? '' : '0 mm のときは枠線なし（編集画面では薄い破線で位置を示します）'
      }),
      el('div', { class: 'field-grid' }, [
        ui.field({
          label: '枠線の色',
          control: ui.colorInput({
            value: element.style.borderColor,
            onChange: function (v) { apply('枠線の色を変更', function (t) { t.style.borderColor = v; }); }
          })
        }),
        ui.field({
          label: '枠線の種類',
          control: ui.select({
            key: 'borderStyle', value: element.style.borderStyle,
            options: [{ value: 'solid', label: '実線' }, { value: 'dashed', label: '破線' }, { value: 'dotted', label: '点線' }],
            onChange: function (v) { apply('枠線の種類を変更', function (t) { t.style.borderStyle = v; }); }
          })
        })
      ]),
      el('div', { class: 'field-grid' }, [
        ui.field({
          label: '内部余白',
          control: ui.numberInput({
            key: 'padding', value: element.style.paddingMm, step: 0.1, min: 0, unit: 'mm',
            onChange: function (v) { apply('内部余白を変更', function (t) { t.style.paddingMm = v; }); }
          })
        }),
        ui.field({
          label: '角丸',
          control: ui.numberInput({
            key: 'radius', value: element.style.radiusMm, step: 0.5, min: 0, unit: 'mm',
            onChange: function (v) { apply('角丸を変更', function (t) { t.style.radiusMm = v; }); }
          })
        })
      ]),
      ui.field({
        label: '行間',
        control: ui.numberInput({
          key: 'lineHeight', value: element.style.lineHeight, step: 0.05, min: 1, unit: '倍',
          onChange: function (v) { apply('行間を変更', function (t) { t.style.lineHeight = v; }); }
        })
      }),
      ui.checkbox({
        label: '文字を折り返す', value: element.style.wrap !== false,
        onChange: function (v) { apply('折り返しを変更', function (t) { t.style.wrap = v; }); }
      }),
      el('div', { style: { height: 'var(--space-3)' } }),
      ui.checkbox({
        label: '入りきらない文字を「…」で省略する', value: !!element.style.ellipsis,
        onChange: function (v) { apply('省略表示を変更', function (t) { t.style.ellipsis = v; }); }
      }),
      el('div', { style: { height: 'var(--space-5)' } }),
      ui.field({
        label: '重なりの扱い',
        control: ui.select({
          key: 'overlap', value: element.overlap, options: overlapOptions,
          onChange: function (v) { apply('重なりの扱いを変更', function (t) { t.overlap = v; }); }
        }),
        hint: overlapHint
      })
    ];

    if (!many) {
      body.push(ui.field({
        label: '部品名（レイヤー一覧に出ます）',
        control: ui.textInput({
          key: 'name', value: element.name,
          onChange: function (v) { RLT.actions.rename(element.id, v.trim() || RLT.model.typeLabel(element.type)); }
        })
      }));
      body.push(el('div', { class: 'field__row' }, [
        ui.checkbox({
          label: 'ロックする', value: element.locked,
          onChange: function (v) { RLT.actions.setLocked(element.id, v); }
        }),
        ui.checkbox({
          label: '非表示にする', value: element.hidden,
          onChange: function (v) { RLT.actions.setHidden(element.id, v); }
        })
      ]));
      body.push(el('div', {
        class: 'field__hint',
        text: '部品 ID：' + element.id + '（テンプレート JSON に保存されます）'
      }));
    }

    return ui.section({
      title: '詳細設定', open: open.detail,
      onToggle: function (v) { open.detail = v; },
      body: body
    });
  }

  /* ---------------------------------------------------------------------------
     用紙とテンプレート（選択が無いとき）
     ------------------------------------------------------------------------ */
  function paperSection() {
    var paper = store.state.template.paper;
    var sizeOptions = Object.keys(RLT.paper.SIZES).map(function (key) {
      return { value: key, label: RLT.paper.SIZES[key].label };
    });

    var body = [
      ui.field({
        label: '用紙サイズ',
        control: ui.select({
          key: 'paperSize', value: paper.size, options: sizeOptions,
          onChange: function (v) { RLT.actions.setPaper({ size: v }); }
        })
      }),
      ui.field({
        label: '向き',
        control: ui.segmented({
          value: paper.orientation, ariaLabel: '用紙の向き',
          options: [{ value: 'portrait', label: '縦' }, { value: 'landscape', label: '横' }],
          onChange: function (v) { RLT.actions.setPaper({ orientation: v }); }
        })
      })
    ];

    if (paper.size === 'custom') {
      body.push(el('div', { class: 'field-grid' }, [
        ui.field({
          label: '幅',
          control: ui.numberInput({
            key: 'paperW', value: paper.widthMm, step: 1, min: 10, unit: 'mm',
            onChange: function (v) { RLT.actions.setPaper({ widthMm: v }); }
          })
        }),
        ui.field({
          label: '高さ',
          control: ui.numberInput({
            key: 'paperH', value: paper.heightMm, step: 1, min: 10, unit: 'mm',
            onChange: function (v) { RLT.actions.setPaper({ heightMm: v }); }
          })
        })
      ]));
    } else {
      body.push(el('div', {
        class: 'field__hint',
        text: '用紙寸法 ' + util.mm(paper.widthMm) + ' × ' + util.mm(paper.heightMm)
      }));
    }

    body.push(el('div', { class: 'field__label', style: { marginTop: 'var(--space-5)' }, text: '余白' }));
    body.push(el('div', { class: 'field-grid' }, [
      marginField(paper, 'top', '上'), marginField(paper, 'right', '右'),
      marginField(paper, 'bottom', '下'), marginField(paper, 'left', '左')
    ]));
    var printable = RLT.paper.printableArea(paper);
    body.push(el('div', {
      class: 'field__hint',
      text: '印刷可能領域 ' + util.mm(printable.widthMm) + ' × ' + util.mm(printable.heightMm) +
            '（左上 ' + util.mm(printable.xMm) + ', ' + util.mm(printable.yMm) + '）'
    }));

    return ui.section({
      title: '用紙', open: open.paper,
      onToggle: function (v) { open.paper = v; },
      body: body
    });
  }

  function marginField(paper, side, label) {
    return ui.field({
      label: label,
      control: ui.numberInput({
        key: 'margin-' + side, value: paper.marginMm[side], step: 1, min: 0, unit: 'mm',
        onChange: function (v) {
          var patch = {};
          patch[side] = util.roundMm(v);
          RLT.actions.setPaper({ marginMm: patch });
        }
      })
    });
  }

  function metaSection() {
    var state = store.state;
    var template = state.template;
    var page = store.currentPage();
    function row(label, value) {
      return [
        el('dt', { style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-xs)' }, text: label }),
        el('dd', { style: { margin: 0, fontSize: 'var(--font-size-xs)', wordBreak: 'break-all' }, text: value })
      ];
    }
    var rows = []
      .concat(row('テンプレート ID', template.templateId))
      .concat(row('テンプレート版', template.templateVersion))
      .concat(row('スキーマ版', template.schemaVersion))
      .concat(row('ページ', (state.ui.pageIndex + 1) + ' / ' + template.pages.length))
      .concat(row('このページの部品', util.counted(page.elements.length, '部品')))
      .concat(row('データ出典', state.data.sourceName))
      .concat(row('未保存の変更', state.dirty ? 'あり' : 'なし'));

    return ui.section({
      title: 'テンプレート情報', open: open.meta,
      onToggle: function (v) { open.meta = v; },
      body: el('dl', {
        style: { display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 'var(--space-2) var(--space-4)', margin: 0 }
      }, rows)
    });
  }

  /* ---------------------------------------------------------------------------
     見出し
     ------------------------------------------------------------------------ */
  function renderIdentity(selected) {
    util.clear(dom.identity);
    if (!selected.length) {
      dom.identity.innerHTML = RLT.icon('page');
      dom.identity.appendChild(el('div', { class: 'inspector__identity-text' }, [
        el('div', { class: 'inspector__identity-title', text: '帳票とページの設定' }),
        el('div', { class: 'inspector__identity-sub', text: RLT.paper.describe(store.state.template.paper) })
      ]));
      return;
    }
    if (selected.length === 1) {
      var element = selected[0];
      dom.identity.innerHTML = RLT.icon(RLT.model.typeIcon(element.type));
      dom.identity.appendChild(el('div', { class: 'inspector__identity-text' }, [
        el('div', { class: 'inspector__identity-title', text: element.name || RLT.model.typeLabel(element.type) }),
        el('div', { class: 'inspector__identity-sub', text: RLT.model.typeLabel(element.type) })
      ]));
      if (element.locked) {
        dom.identity.appendChild(ui.chip({ tone: 'warn', icon: 'lock', label: 'ロック中' }));
      }
      return;
    }
    dom.identity.innerHTML = RLT.icon('group');
    dom.identity.appendChild(el('div', { class: 'inspector__identity-text' }, [
      el('div', { class: 'inspector__identity-title', text: util.counted(selected.length, '部品') + 'を選択中' }),
      el('div', { class: 'inspector__identity-sub', text: '変更はすべての選択部品へ同時に反映されます' })
    ]));
  }

  /* ---------------------------------------------------------------------------
     複数選択のときの位置とサイズ
     ------------------------------------------------------------------------ */
  function multiPositionSection(elements) {
    var box = RLT.geometry.unionBounds(elements);
    return ui.section({
      title: '位置とサイズ', open: open.position,
      onToggle: function (v) { open.position = v; },
      body: [
        el('div', { class: 'field__hint', style: { marginBottom: 'var(--space-4)' },
          text: '選択範囲：X ' + util.mm(box.x) + '〜' + util.mm(box.right) +
                ' ／ Y ' + util.mm(box.y) + '〜' + util.mm(box.bottom) }),
        el('div', { class: 'field-grid' }, [
          ui.field({
            label: '幅をそろえる',
            control: ui.numberInput({
              key: 'multiW', value: util.roundMm(elements[0].widthMm), step: 0.5, min: 2, unit: 'mm',
              onChange: function (v) { editMany('幅をそろえる', function (t) { t.widthMm = util.roundMm(v); }); }
            })
          }),
          ui.field({
            label: '高さをそろえる',
            control: ui.numberInput({
              key: 'multiH', value: util.roundMm(elements[0].heightMm), step: 0.5, min: 2, unit: 'mm',
              onChange: function (v) { editMany('高さをそろえる', function (t) { t.heightMm = util.roundMm(v); }); }
            })
          })
        ]),
        el('div', { class: 'field__hint',
          text: '個別の X・Y は、部品を 1 つだけ選ぶと編集できます。並べ方は上部ツールバーの「整列」から行えます。' })
      ]
    });
  }

  /* ---------------------------------------------------------------------------
     再描画
     ------------------------------------------------------------------------ */
  function render() {
    if (!dom.scroll || !store.state.template) return;
    var focus = captureFocus();
    var selected = store.selectedElements();

    renderIdentity(selected);
    util.clear(dom.scroll);

    if (store.state.ui.mode === 'preview') {
      dom.scroll.appendChild(ui.emptyState({
        icon: 'eye',
        title: 'プレビュー表示中です',
        description: '編集するにはヘッダーの「デザイン」に切り替えてください。'
      }));
      return;
    }

    if (!selected.length) {
      dom.scroll.appendChild(paperSection());
      dom.scroll.appendChild(metaSection());
      dom.scroll.appendChild(el('div', { class: 'section' }, [
        el('div', { class: 'section__body', style: { paddingTop: 'var(--space-5)' } }, [
          ui.emptyState({
            icon: 'sliders',
            title: '部品を選ぶと設定が出ます',
            description: '用紙をクリックして部品を選ぶか、左の「部品」から追加してください。'
          })
        ])
      ]));
      restoreFocus(focus);
      return;
    }

    if (selected.length === 1) {
      var element = selected[0];
      dom.scroll.appendChild(positionSection(element));
      var content = contentSection(element);
      if (content) dom.scroll.appendChild(content);
      dom.scroll.appendChild(formatSection([element]));
      dom.scroll.appendChild(detailSection([element]));
    } else {
      dom.scroll.appendChild(multiPositionSection(selected));
      dom.scroll.appendChild(formatSection(selected));
      dom.scroll.appendChild(detailSection(selected));
    }
    restoreFocus(focus);
  }

  RLT.inspector = { mount: mount, render: render };
})(window.RLT);
