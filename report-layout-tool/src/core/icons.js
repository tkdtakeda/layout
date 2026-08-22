/* =============================================================================
   icons.js — 線画アイコン集
   状態表現は必ず「アイコン ＋ 文字 ＋ 色」の三重（基本設計 ルール3）。
   アイコン単独で意味を伝えることはしない。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var PATHS = {
    /* 部品 */
    text:        '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    'data-field':'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 12h6M16 10.5v3"/>',
    box:         '<rect x="3" y="5" width="18" height="14" rx="1.5"/>',
    line:        '<path d="M3 12h18"/>',
    table:       '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 10h18M9 10v9M15 10v9"/>',
    image:       '<rect x="3" y="5" width="18" height="14" rx="1.5"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 16l-5-5-6 6-3-3-4 4"/>',
    chart:       '<path d="M4 4v16h16"/><path d="M7 15l4-5 3 3 5-7"/>',
    'page-number':'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 17h6"/>',
    group:       '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M11 7h4a2 2 0 0 1 2 2v4" stroke-dasharray="2 2"/>',
    preset:      '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    palette:     '<rect x="3" y="4" width="7" height="7" rx="1"/><rect x="14" y="4" width="7" height="7" rx="1"/><rect x="3" y="13" width="7" height="7" rx="1"/><rect x="14" y="13" width="7" height="7" rx="1"/>',

    /* パネル */
    database:    '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    layers:      '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    sliders:     '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    page:        '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',

    /* 操作 */
    plus:        '<path d="M12 5v14M5 12h14"/>',
    minus:       '<path d="M5 12h14"/>',
    trash:       '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>',
    copy:        '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
    duplicate:   '<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M20 9v9a2 2 0 0 1-2 2H9"/>',
    undo:        '<path d="M4 10h10a5 5 0 0 1 0 10h-4"/><path d="M8 6L4 10l4 4"/>',
    redo:        '<path d="M20 10H10a5 5 0 0 0 0 10h4"/><path d="M16 6l4 4-4 4"/>',
    save:        '<path d="M5 3h11l3 3v15H5z"/><path d="M9 3v6h6V3M8 21v-7h8v7"/>',
    open:        '<path d="M3 7h6l2 2h10v10H3z"/>',
    'file-plus': '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M12 11v6M9 14h6"/>',
    printer:     '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    eye:         '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
    'eye-off':   '<path d="M4 4l16 16"/><path d="M9.6 6.5A9.7 9.7 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.3 3.9M6.3 8.2A17 17 0 0 0 2 12s3.6 6 10 6a9.9 9.9 0 0 0 3.2-.5"/>',
    lock:        '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    unlock:      '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.5-2"/>',
    search:      '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    x:           '<path d="M6 6l12 12M18 6L6 18"/>',
    more:        '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    keyboard:    '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>',
    grid:        '<path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    magnet:      '<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z"/>',
    move:        '<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
    zoom:        '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M8.5 11h5"/>',
    edit:        '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    link:        '<path d="M10 13a4 4 0 0 0 6 .5l2-2a4 4 0 0 0-6-6l-1 1"/><path d="M14 11a4 4 0 0 0-6-.5l-2 2a4 4 0 0 0 6 6l1-1"/>',
    unlink:      '<path d="M9 15l-1 1a4 4 0 0 1-6-6l2-2M15 9l1-1a4 4 0 0 1 6 6l-2 2M4 4l16 16"/>',

    /* 整列 */
    'align-left':   '<path d="M4 3v18"/><rect x="7" y="6" width="12" height="4" rx="1"/><rect x="7" y="14" width="8" height="4" rx="1"/>',
    'align-center-h':'<path d="M12 3v18"/><rect x="6" y="6" width="12" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/>',
    'align-right':  '<path d="M20 3v18"/><rect x="5" y="6" width="12" height="4" rx="1"/><rect x="9" y="14" width="8" height="4" rx="1"/>',
    'align-top':    '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="12" rx="1"/><rect x="14" y="7" width="4" height="8" rx="1"/>',
    'align-middle': '<path d="M3 12h18"/><rect x="6" y="6" width="4" height="12" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/>',
    'align-bottom': '<path d="M3 20h18"/><rect x="6" y="5" width="4" height="12" rx="1"/><rect x="14" y="9" width="4" height="8" rx="1"/>',
    'dist-h':       '<path d="M4 3v18M20 3v18"/><rect x="10" y="7" width="4" height="10" rx="1"/>',
    'dist-v':       '<path d="M3 4h18M3 20h18"/><rect x="7" y="10" width="10" height="4" rx="1"/>',
    'same-size':    '<rect x="3" y="6" width="8" height="8" rx="1"/><rect x="13" y="6" width="8" height="8" rx="1"/><path d="M7 17h10"/>',

    /* 重ね順 */
    front:  '<rect x="7" y="3" width="14" height="14" rx="2"/><path d="M17 17v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2"/>',
    back:   '<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2" stroke-dasharray="3 2"/>',
    forward:'<path d="M12 4v12"/><path d="M8 8l4-4 4 4"/><path d="M4 20h16"/>',
    backward:'<path d="M12 20V8"/><path d="M8 16l4 4 4-4"/><path d="M4 4h16"/>',

    /* 状態 */
    check:        '<path d="M4 12.5l5 5L20 6.5"/>',
    'check-circle':'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
    warning:      '<path d="M12 3.5L22 20H2z"/><path d="M12 10v4.5M12 17.2v.1"/>',
    error:        '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V13M12 16.2v.1"/>',
    info:         '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.1"/>',
    help:         '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.2 2.4c-.5.2-.7.6-.7 1.1v.6M12 16.6v.1"/>',
    bulb:         '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.5.4.8 1 .8 1.6V16h5.4v-.5c0-.6.3-1.2.8-1.6A6 6 0 0 0 12 3z"/>',

    /* その他 */
    chevron:      '<path d="M9 5l7 7-7 7"/>',
    'chevron-down':'<path d="M5 9l7 7 7-7"/>',
    'arrow-right':'<path d="M4 12h15M13 6l6 6-6 6"/>',
    ruler:        '<path d="M3 8h18v8H3z"/><path d="M7 8v3M11 8v5M15 8v3M19 8v5"/>',
    logo:         '<path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5"/><path d="M8 12h8M8 16h5"/>'
  };

  /**
   * アイコンの SVG 文字列を返す。
   * @param {string} name  PATHS のキー
   * @param {number} [size] 省略時は CSS 側の width/height に従う
   */
  function icon(name, size) {
    var body = PATHS[name] || PATHS.info;
    var attrs = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    if (size) attrs = 'width="' + size + '" height="' + size + '" ' + attrs;
    return '<svg ' + attrs + '>' + body + '</svg>';
  }

  /** DOM ノードとして欲しいとき */
  function iconNode(name, size) {
    var span = document.createElement('span');
    span.style.display = 'contents';
    span.innerHTML = icon(name, size);
    return span.firstChild;
  }

  RLT.icon = icon;
  RLT.iconNode = iconNode;
  RLT.hasIcon = function (name) { return Object.prototype.hasOwnProperty.call(PATHS, name); };
})(window.RLT);
