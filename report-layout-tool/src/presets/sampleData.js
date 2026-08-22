/* =============================================================================
   sampleData.js — サンプル実データ（仕様書 16.2）
   テンプレートとは完全に分離した「表示用データ」。社内固有値・接続情報は持たない。
   データ差し替えでテンプレート配置が変わらないことを確かめるため、2 種類用意する。
   ========================================================================== */
(function (RLT) {
  'use strict';

  /* --- 外部ツールが生成した解析グラフの代わり（応力ひずみ線図） --------------- */
  var STRESS_STRAIN_SVG = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200">',
    '<rect width="320" height="200" fill="#ffffff"/>',
    '<g stroke="#dfe5ec" stroke-width="1">',
    '<path d="M40 20V170M100 20V170M160 20V170M220 20V170M280 20V170"/>',
    '<path d="M40 40H300M40 70H300M40 100H300M40 130H300"/>',
    '</g>',
    '<path d="M40 170H300M40 20V170" stroke="#7a8796" stroke-width="1.5" fill="none"/>',
    '<path d="M40 170 L70 120 L95 92 L120 82 L150 76 L190 70 L230 68 L262 74 L280 96"',
    ' fill="none" stroke="#2c608e" stroke-width="2.4" stroke-linejoin="round"/>',
    '<path d="M52 170 L128 60" stroke="#a93f3f" stroke-width="1.4" stroke-dasharray="5 4"/>',
    '<circle cx="150" cy="76" r="4" fill="#a8672a"/>',
    '<text x="158" y="72" font-family="sans-serif" font-size="11" fill="#a8672a">0.2% 耐力</text>',
    '<text x="170" y="192" font-family="sans-serif" font-size="11" fill="#47566a">ひずみ (%)</text>',
    '<text x="10" y="100" font-family="sans-serif" font-size="11" fill="#47566a"',
    ' transform="rotate(-90 10 100)">応力 (MPa)</text>',
    '</svg>'
  ].join('');

  /* --- 表面検査の欠陥分布（ヒートマップ画像の代わり） ------------------------ */
  function heatmapSvg(seed) {
    var cells = [];
    var palette = ['#eff4f9', '#dce8f2', '#c2d7e8', '#96b8d3', '#6395bb', '#3c739f', '#2c608e'];
    for (var r = 0; r < 8; r += 1) {
      for (var c = 0; c < 14; c += 1) {
        var v = (Math.sin((r + seed) * 1.7) + Math.cos((c + seed) * 0.9) + 2) / 4;
        var idx = Math.max(0, Math.min(palette.length - 1, Math.round(v * (palette.length - 1))));
        cells.push('<rect x="' + (20 + c * 20) + '" y="' + (16 + r * 18) + '" width="19" height="17" fill="' +
          palette[idx] + '"/>');
      }
    }
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">',
      '<rect width="320" height="180" fill="#ffffff"/>',
      cells.join(''),
      '<rect x="20" y="16" width="280" height="144" fill="none" stroke="#7a8796" stroke-width="1"/>',
      '<text x="20" y="174" font-family="sans-serif" font-size="10" fill="#47566a">板幅方向 (mm)</text>',
      '<text x="230" y="174" font-family="sans-serif" font-size="10" fill="#47566a">濃色ほど欠陥密度が高い</text>',
      '</svg>'
    ].join('');
  }

  function toDataUri(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  /* ===========================================================================
     サンプル A：規格内（総合判定 OK）
     ======================================================================== */
  var SAMPLE_A = {
    reportId: 'inspection-report-001',
    templateId: 'inspection-report-a4',
    meta: {
      source: '検査結果DB（表示用ビュー）',
      fetchedAt: '2026-08-22T09:15:00',
      dataVersion: '1.0'
    },
    data: {
      header: {
        title: '検査成績書',
        reportNo: 'IR-2026-0812',
        issuedAt: '2026-08-22'
      },
      lot: {
        lotNo: 'LOT-2026-001',
        material: 'A5052P-H34',
        supplier: '第一圧延ライン',
        receivedAt: '2026-08-18'
      },
      dimensions: {
        nominalThickness: 2.00,
        measuredThickness: 2.03,
        tolerance: '±0.10'
      },
      condition: {
        device: '接触式厚み計 TM-220',
        temperatureC: 23.4,
        humidityPct: 47,
        inspector: '検査課 A'
      },
      judgement: {
        status: 'OK',
        message: '規格内',
        ruleId: 'RULE-THK-A5052',
        ruleVersion: '2.3',
        judgedAt: '2026-08-22T09:10:00'
      },
      remarks: '受入時の外観に異常なし。板厚は全測定点で公差内。次工程へ払い出し可。'
    },
    tables: {
      measurements: [
        { position: '左端',   nominal: 2.00, measured: 2.01, status: 'OK' },
        { position: '左',     nominal: 2.00, measured: 2.02, status: 'OK' },
        { position: '中央',   nominal: 2.00, measured: 2.03, status: 'OK' },
        { position: '右',     nominal: 2.00, measured: 2.04, status: 'OK' },
        { position: '右端',   nominal: 2.00, measured: 2.02, status: 'OK' },
        { position: '対角平均', nominal: 2.00, measured: 2.02, status: 'OK' }
      ],
      defects: [
        { no: 1, kind: '微小打痕', xMm: 120, yMm: 45, sizeMm: 0.4, status: 'OK' },
        { no: 2, kind: '微小打痕', xMm: 310, yMm: 80, sizeMm: 0.3, status: 'OK' }
      ]
    },
    charts: {
      thickness: {
        unit: 'mm',
        labels: ['左端', '左', '中央', '右', '右端'],
        series: [
          { name: '板厚 (mm)', values: [2.01, 2.02, 2.03, 2.04, 2.02],
            pointStatus: ['OK', 'OK', 'OK', 'OK', 'OK'] }
        ],
        refLines: [
          { value: 2.10, label: '上限 2.10' },
          { value: 1.90, label: '下限 1.90' }
        ]
      },
      hardness: {
        unit: 'HV',
        labels: ['1', '2', '3', '4', '5', '6'],
        series: [{ name: '硬さ (HV)', values: [71, 73, 72, 74, 72, 73] }],
        refLines: [{ value: 68, label: '下限 68' }]
      }
    },
    images: {
      analysisGraph: { src: toDataUri(STRESS_STRAIN_SVG), alt: '応力ひずみ線図（外部解析ツール生成）' },
      defectMap: { src: toDataUri(heatmapSvg(0.4)), alt: '欠陥分布図' }
    }
  };

  /* ===========================================================================
     サンプル B：規格外（総合判定 NG）
     テンプレートを変えずにデータだけ差し替えられることの確認用
     ======================================================================== */
  var SAMPLE_B = {
    reportId: 'inspection-report-014',
    templateId: 'inspection-report-a4',
    meta: {
      source: '検査結果DB（表示用ビュー）',
      fetchedAt: '2026-08-22T14:02:00',
      dataVersion: '1.0'
    },
    data: {
      header: { title: '検査成績書', reportNo: 'IR-2026-0827', issuedAt: '2026-08-22' },
      lot: {
        lotNo: 'LOT-2026-014',
        material: 'A5052P-H34',
        supplier: '第二圧延ライン',
        receivedAt: '2026-08-20'
      },
      dimensions: { nominalThickness: 2.00, measuredThickness: 2.14, tolerance: '±0.10' },
      condition: {
        device: '接触式厚み計 TM-220',
        temperatureC: 24.1,
        humidityPct: 52,
        inspector: '検査課 B'
      },
      judgement: {
        status: 'NG',
        message: '板厚が上限を超過',
        ruleId: 'RULE-THK-A5052',
        ruleVersion: '2.3',
        judgedAt: '2026-08-22T13:58:00'
      },
      remarks: '右側 2 点が上限超過。圧延条件の確認を依頼済み。該当ロットは保留とする。'
    },
    tables: {
      measurements: [
        { position: '左端', nominal: 2.00, measured: 2.03, status: 'OK' },
        { position: '左',   nominal: 2.00, measured: 2.06, status: 'OK' },
        { position: '中央', nominal: 2.00, measured: 2.09, status: 'OK' },
        { position: '右',   nominal: 2.00, measured: 2.14, status: 'NG' },
        { position: '右端', nominal: 2.00, measured: 2.12, status: 'NG' }
      ],
      defects: [
        { no: 1, kind: '線状疵', xMm: 220, yMm: 60, sizeMm: 4.2, status: 'NG' },
        { no: 2, kind: '微小打痕', xMm: 90, yMm: 30, sizeMm: 0.5, status: 'OK' },
        { no: 3, kind: '微小打痕', xMm: 415, yMm: 120, sizeMm: 0.6, status: 'OK' }
      ]
    },
    charts: {
      thickness: {
        unit: 'mm',
        labels: ['左端', '左', '中央', '右', '右端'],
        series: [
          { name: '板厚 (mm)', values: [2.03, 2.06, 2.09, 2.14, 2.12],
            pointStatus: ['OK', 'OK', 'OK', 'NG', 'NG'] }
        ],
        refLines: [
          { value: 2.10, label: '上限 2.10' },
          { value: 1.90, label: '下限 1.90' }
        ]
      },
      hardness: {
        unit: 'HV',
        labels: ['1', '2', '3', '4', '5', '6'],
        series: [{ name: '硬さ (HV)', values: [69, 70, 71, 70, 68, 69] }],
        refLines: [{ value: 68, label: '下限 68' }]
      }
    },
    images: {
      analysisGraph: { src: toDataUri(STRESS_STRAIN_SVG), alt: '応力ひずみ線図（外部解析ツール生成）' },
      defectMap: { src: toDataUri(heatmapSvg(1.6)), alt: '欠陥分布図' }
    }
  };

  RLT.sampleData = {
    list: [
      { id: 'sample-a', name: '検査成績書サンプル A（判定 OK）',
        note: 'LOT-2026-001 ／ 全測定点が公差内', values: SAMPLE_A },
      { id: 'sample-b', name: '検査成績書サンプル B（判定 NG）',
        note: 'LOT-2026-014 ／ 右側 2 点が上限超過', values: SAMPLE_B }
    ],
    byId: function (id) {
      var found = null;
      RLT.sampleData.list.forEach(function (s) { if (s.id === id) found = s; });
      return found;
    }
  };
})(window.RLT);
