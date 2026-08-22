# layout

可変帳票レイアウトツールの実装リポジトリ。

| ファイル | 内容 |
|---|---|
| [`基本設計.md`](基本設計.md) | 依頼者から明示された UI 設計ルール（面積配分・CTA・状態表現・トークンなど） |
| [`report_layout_tool_specification.md`](report_layout_tool_specification.md) | 可変帳票レイアウトツール 仕様書 1.0 |
| [`report-layout-tool/`](report-layout-tool/) | 上記 2 つに沿った実装（HTML / CSS / JavaScript） |

## 動かし方

ビルド不要です。`report-layout-tool/index.html` をブラウザで開いてください。

```bash
# ローカルサーバーで開く場合
cd report-layout-tool && python3 -m http.server 8000
```

詳細は [`report-layout-tool/README.md`](report-layout-tool/README.md) を参照してください。
