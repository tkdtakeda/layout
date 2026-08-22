/* =============================================================================
   template.js — 帳票テンプレート（仕様書 17）
   テンプレート・データスキーマ・実データを分離し、ここではテンプレートのみ扱う。
   接続文字列や認証情報はテンプレートへ保存しない（仕様書 25）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var SCHEMA_VERSION = '1.0';
  var SUPPORTED_SCHEMA_VERSIONS = ['1.0'];

  function createTemplate(options) {
    options = options || {};
    return {
      schemaVersion: SCHEMA_VERSION,
      templateId: options.templateId || util.uid('template'),
      templateVersion: options.templateVersion || '1.0',
      name: options.name || '無題の帳票',
      modeCapabilities: { design: true, view: true, entry: false },
      paper: RLT.paper.create(options.size || 'A4', options.orientation || 'portrait'),
      pages: [createPage('page-1')],
      groups: {}
    };
  }

  function createPage(id) {
    return { id: id || util.uid('page'), name: '', elements: [] };
  }

  /**
   * 読み込んだ JSON を安全な形へ整える。
   * 未対応スキーマ版は errors に積み、呼び出し側で表示する（仕様書 21）。
   */
  function normalizeTemplate(raw) {
    var errors = [];
    if (!raw || typeof raw !== 'object') {
      return { template: null, errors: ['テンプレートとして読めない内容です（JSON オブジェクトではありません）'] };
    }
    var version = raw.schemaVersion || '(未記載)';
    if (SUPPORTED_SCHEMA_VERSIONS.indexOf(raw.schemaVersion) === -1) {
      errors.push('未対応のテンプレートスキーマ版です（このツールの対応版: ' +
        SUPPORTED_SCHEMA_VERSIONS.join(' / ') + ' ／ 読み込んだ版: ' + version + '）');
      return { template: null, errors: errors };
    }

    var template = createTemplate({
      templateId: raw.templateId,
      templateVersion: raw.templateVersion,
      name: raw.name
    });

    if (raw.paper && typeof raw.paper === 'object') {
      var paper = RLT.paper.create(raw.paper.size || 'A4', raw.paper.orientation || 'portrait');
      if (raw.paper.size === 'custom') {
        paper.widthMm = util.numberOrNull(raw.paper.widthMm) || paper.widthMm;
        paper.heightMm = util.numberOrNull(raw.paper.heightMm) || paper.heightMm;
      }
      if (raw.paper.marginMm) {
        ['top', 'right', 'bottom', 'left'].forEach(function (side) {
          var n = util.numberOrNull(raw.paper.marginMm[side]);
          if (n !== null) paper.marginMm[side] = util.roundMm(n);
        });
      }
      template.paper = paper;
    }

    if (raw.modeCapabilities) {
      template.modeCapabilities = Object.assign(template.modeCapabilities, raw.modeCapabilities);
    }
    if (raw.groups && typeof raw.groups === 'object') {
      template.groups = util.deepClone(raw.groups);
    }

    var pages = Array.isArray(raw.pages) && raw.pages.length ? raw.pages : [{ id: 'page-1', elements: [] }];
    var seenIds = {};
    template.pages = pages.map(function (rawPage, pageIndex) {
      var page = createPage(rawPage.id || 'page-' + (pageIndex + 1));
      page.name = rawPage.name || '';
      var list = Array.isArray(rawPage.elements) ? rawPage.elements : [];
      list.forEach(function (rawElement) {
        var element = RLT.model.normalizeElement(rawElement);
        if (!element) {
          errors.push('未対応の部品種別を読み飛ばしました: ' + String(rawElement && rawElement.type));
          return;
        }
        /* 重複した部品 ID は検証で弾けるよう、ここでは記録だけして通す */
        if (seenIds[element.id]) errors.push('部品 ID が重複しています: ' + element.id);
        seenIds[element.id] = true;
        page.elements.push(element);
      });
      return page;
    });

    return { template: template, errors: errors };
  }

  /** 保存用に整形（内部だけで使う一時プロパティを落とす） */
  function serializeTemplate(template) {
    var out = util.deepClone(template);
    out.schemaVersion = SCHEMA_VERSION;
    out.pages.forEach(function (page) {
      page.elements.forEach(function (element) {
        delete element._runtime;
      });
    });
    return out;
  }

  /* ---------------------------------------------------------------------------
     ページ操作
     ------------------------------------------------------------------------ */
  function pageAt(template, index) {
    return template.pages[util.clamp(index, 0, template.pages.length - 1)];
  }

  function allElements(template) {
    var out = [];
    template.pages.forEach(function (page, pageIndex) {
      page.elements.forEach(function (element) {
        out.push({ element: element, page: page, pageIndex: pageIndex });
      });
    });
    return out;
  }

  function findElement(template, id) {
    for (var p = 0; p < template.pages.length; p += 1) {
      var list = template.pages[p].elements;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].id === id) return { element: list[i], page: template.pages[p], pageIndex: p, index: i };
      }
    }
    return null;
  }

  /** 配置時は必ず新しい ID を振り、元プリセットと切り離す（仕様書 15.4） */
  function detachCopy(elements) {
    var idMap = {};
    var groupMap = {};
    var copies = util.deepClone(elements).map(function (element) {
      var newId = util.uid(element.type);
      idMap[element.id] = newId;
      element.id = newId;
      if (element.groupId) {
        if (!groupMap[element.groupId]) groupMap[element.groupId] = util.uid('group');
        element.groupId = groupMap[element.groupId];
      }
      return element;
    });
    return { elements: copies, idMap: idMap, groupMap: groupMap };
  }

  RLT.model = RLT.model || {};
  RLT.model.SCHEMA_VERSION = SCHEMA_VERSION;
  RLT.model.SUPPORTED_SCHEMA_VERSIONS = SUPPORTED_SCHEMA_VERSIONS;
  RLT.model.createTemplate = createTemplate;
  RLT.model.createPage = createPage;
  RLT.model.normalizeTemplate = normalizeTemplate;
  RLT.model.serializeTemplate = serializeTemplate;
  RLT.model.pageAt = pageAt;
  RLT.model.allElements = allElements;
  RLT.model.findElement = findElement;
  RLT.model.detachCopy = detachCopy;
})(window.RLT);
