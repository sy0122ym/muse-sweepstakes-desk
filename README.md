# 懸賞ダッシュボード（Web版）

MUSE SWEEPSTAKES ENGINE の公開ダッシュボードです。

- `index.html` — ダッシュボード本体（単一ファイル、外部ライブラリなし）
- `data.json` — 表示用データ

## データについて

`data.json` は `~/workspace/sweepstakes-engine` の台帳から
`src/web_export.py` で自動生成されます。**手で編集しないでください。**
台帳が更新されても、このリポジトリの `data.json` は次回エクスポート時に
再生成・反映されます。

確認待ちキューでの「確認済み」「見送り」ボタンは、エンジン側リポジトリ
（sy0122ym/muse-sweepstakes）への GitHub Issue 起票リンクです。
Issue の送信をもって記録され、次回サイクルで台帳に反映されます。

応募の実行はこの画面からは行いません（Phase 4 は別途承認が必要）。
