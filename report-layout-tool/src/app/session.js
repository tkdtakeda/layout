/* =============================================================================
   session.js — 検証結果と「次にすること 1 つ」の判定
   主要動作（CTA）は画面に 1 つ。位置は固定し、状態でラベルだけ変える（ルール2）。
   件数はこちらで数えて文言に入れる。押せない場合は理由を必ず返す（ルール4）。
   ========================================================================== */
(function (RLT) {
  'use strict';

  var util = RLT.util;
  var store = RLT.store;

  var session = {
    issues: [],
    summary: { error: 0, warn: 0, info: 0 },
    issueByElement: {}
  };

  /** 検証を実行し、結果を全画面で共有する */
  function run() {
    var state = store.state;
    if (!state.template) return session;
    session.issues = RLT.validate.run({
      template: state.template,
      data: state.data.values,
      dataSourceName: state.data.sourceName,
      measure: RLT.canvas ? RLT.canvas.measureOverflow : null
    });
    session.summary = RLT.validate.summarize(session.issues);
    session.issueByElement = RLT.validate.byElement(session.issues);
    return session;
  }

  function elementCount() {
    var state = store.state;
    if (!state.template) return 0;
    return state.template.pages.reduce(function (sum, page) {
      return sum + page.elements.length;
    }, 0);
  }

  function firstIssue(level) {
    var found = null;
    session.issues.forEach(function (i) { if (!found && i.level === level) found = i; });
    return found;
  }

  /**
   * 画面にただ 1 つ置く主要動作を決める。
   * @returns {{label, icon, disabled, reason, kind}}
   */
  function cta() {
    var state = store.state;
    var pages = state.template ? state.template.pages.length : 0;
    var paperText = state.template ? RLT.paper.describe(state.template.paper) : '';
    var errors = session.summary.error;
    var warns = session.summary.warn;
    var count = elementCount();

    /* 1) エラーがあるなら、次にすることは「エラーを直す」 */
    if (errors > 0) {
      return {
        kind: 'fix',
        icon: 'error',
        label: 'エラー ' + errors + ' 件を確認する',
        disabled: false,
        reason: 'エラーが残っているため、印刷へ進めません'
      };
    }

    /* 2) 部品が無いなら印刷しようがない。理由を出したうえで無効にする */
    if (count === 0) {
      return {
        kind: 'preview',
        icon: 'printer',
        label: '印刷プレビューへ進む',
        disabled: true,
        reason: '部品がまだ 1 つもありません。左の「部品」から追加してください'
      };
    }

    /* 3) デザイン中なら、次はプレビュー確認 */
    if (state.ui.mode === 'design') {
      return {
        kind: 'preview',
        icon: 'printer',
        label: '印刷プレビューへ進む（' + paperText + '・' + pages + ' ページ）',
        disabled: false,
        reason: warns > 0 ? '警告 ' + warns + ' 件があります（印刷はできます）' : ''
      };
    }

    /* 4) プレビュー中なら、次は印刷 */
    return {
      kind: 'print',
      icon: 'printer',
      label: '印刷する（' + paperText + '・全 ' + pages + ' ページ）',
      disabled: false,
      reason: warns > 0 ? '警告 ' + warns + ' 件があります（印刷はできます）' : ''
    };
  }

  /**
   * 選択状態から「いま何ができて、何ができないか」を 1 文で返す（ルール2・ルール4）。
   * 使えない操作は、その理由をここで言い切る。
   */
  function selectionHint() {
    var state = store.state;
    var selected = store.selectedElements();
    var locked = selected.filter(function (e) { return e.locked; });
    var hidden = selected.filter(function (e) { return e.hidden; });

    if (state.ui.mode === 'preview') {
      return '印刷される状態を表示しています。編集するには「デザイン」に戻ってください';
    }
    if (!selected.length) {
      return '部品を選ぶと、位置・書式・データ割り当てを変更できます（範囲をドラッグすると複数選択）';
    }
    if (selected.length === 1) {
      var one = selected[0];
      var name = one.name || RLT.model.typeLabel(one.type);
      if (one.locked) {
        return '「' + name + '」はロック中です。移動・サイズ変更するにはレイヤーでロックを解除してください';
      }
      if (one.hidden) {
        return '「' + name + '」は非表示です。印刷されません。レイヤーで表示に戻せます';
      }
      if (state.ui.activeGroup) {
        return 'グループの中を編集中です（Esc でグループから出ます）';
      }
      return '「' + name + '」を選択中。整列と均等配置は 2 部品以上を選ぶと使えます';
    }

    var parts = [util.counted(selected.length, '部品') + 'を選択中'];
    if (selected.length >= 3) parts.push('整列・均等配置が使えます');
    else parts.push('整列が使えます（均等配置は 3 部品以上）');
    if (locked.length) parts.push('うち ' + locked.length + ' 件はロック中のため動きません');
    if (hidden.length) parts.push('うち ' + hidden.length + ' 件は非表示です');
    return parts.join('。');
  }

  /** ツールバー各操作の可否と、その理由（ルール4） */
  function capability(action) {
    var state = store.state;
    var selected = store.selectedElements();
    var movable = store.movableSelection();

    switch (action) {
      case 'undo':
        return state.history.past.length
          ? { enabled: true, reason: '取り消す：' + store.nextUndoLabel() }
          : { enabled: false, reason: '取り消せる操作がまだありません' };
      case 'redo':
        return state.history.future.length
          ? { enabled: true, reason: 'やり直す：' + store.nextRedoLabel() }
          : { enabled: false, reason: 'やり直せる操作がありません' };
      case 'duplicate':
      case 'copy':
        return selected.length
          ? { enabled: true, reason: util.counted(selected.length, '部品') + 'が対象です' }
          : { enabled: false, reason: '部品を選ぶと使えます' };
      case 'paste':
        return RLT.actions.hasClipboard()
          ? { enabled: true, reason: 'コピーした部品を貼り付けます' }
          : { enabled: false, reason: 'コピーした部品がありません' };
      case 'delete':
        if (!selected.length) return { enabled: false, reason: '部品を選ぶと使えます' };
        if (!movable.length) return { enabled: false, reason: '選択中の部品はすべてロック中です' };
        return { enabled: true, reason: util.counted(movable.length, '部品') + 'を削除します' };
      case 'align':
        return movable.length >= 2
          ? { enabled: true, reason: util.counted(movable.length, '部品') + 'を揃えます' }
          : { enabled: false, reason: '整列は 2 部品以上を選ぶと使えます（現在 ' + movable.length + ' 部品）' };
      case 'distribute':
        return movable.length >= 3
          ? { enabled: true, reason: util.counted(movable.length, '部品') + 'を均等に配置します' }
          : { enabled: false, reason: '均等配置は 3 部品以上を選ぶと使えます（現在 ' + movable.length + ' 部品）' };
      case 'order':
        return selected.length
          ? { enabled: true, reason: '重ね順を変えます' }
          : { enabled: false, reason: '部品を選ぶと使えます' };
      case 'group':
        return selected.length >= 2
          ? { enabled: true, reason: util.counted(selected.length, '部品') + 'をグループにします' }
          : { enabled: false, reason: 'グループ化は 2 部品以上を選ぶと使えます' };
      case 'ungroup':
        return selected.some(function (e) { return e.groupId; })
          ? { enabled: true, reason: '選択中のグループを解除します' }
          : { enabled: false, reason: 'グループに属する部品を選ぶと使えます' };
      case 'savePreset':
        return selected.length
          ? { enabled: true, reason: util.counted(selected.length, '部品') + 'をプリセットとして登録します' }
          : { enabled: false, reason: '部品を選ぶと登録できます' };
      case 'deletePage':
        return state.template && state.template.pages.length > 1
          ? { enabled: true, reason: '現在のページを削除します' }
          : { enabled: false, reason: '最後の 1 ページは削除できません' };
      default:
        return { enabled: true, reason: '' };
    }
  }

  RLT.session = {
    data: session,
    run: run,
    cta: cta,
    selectionHint: selectionHint,
    capability: capability,
    elementCount: elementCount,
    firstIssue: firstIssue
  };
})(window.RLT);
