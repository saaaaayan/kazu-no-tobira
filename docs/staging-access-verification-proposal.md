# Access 保護下のゲーム自動検証（実装候補・統合前）
2026-12-08 JST

## 設定確認
- 所有者がテスト専用サービス資格情報を作成し、Bitwardenへの保管と staging Environment の2 Secrets登録を報告。秘密値は取得・保存しない。
- 所有者の明示承認により、既存の共通Accessアプリのゲーム・HPテスト2ドメインに限り、指定トークンのみのService Authを追加。既存の人間用Allowを維持。実際の通信は未検証。プログラムが資格情報を送るのはゲームテストの固定オリジンのみ。
- staging Environmentの許可ブランチはstagingのみ。staging ruleset 28980434 active、PR・verify必須、最新状態必須、削除・force push禁止、bypassなし。承認数0のため独立レビューは運用上の条件であり技術的強制ではない。
- 本番、DB、Pages管理用トークンには変更なし。

## 動作
- 初期設定が済んだため、追加の手動有効化変数は不要とする。独立レビュー合格後、このPRをstagingへ統合すると次のstaging pushで検査が実行される。
- 検査は同一repoのstaging pushのみ、staging Environmentを使用。PR・main・workflow_dispatchには資格情報を渡さない。資格情報が欠落していれば失敗する。
- 固定Cloudflare Appの成功checkと正確なSHAを待ち、匿名拒否・認証付き既存全資産検査・配信証跡不変・匿名拒否を再確認する。ログは検証結果のみ、認証情報は出さない。
- 従来の昇格ゲートを変更しない。実環境での検査が成功し、信頼できる同一SHA/CI attempt/配信証跡の照合方法を別途検証・レビューするまで本番昇格は不可。
- サービス資格情報は1年有効。期限前にBitwardenとEnvironment Secretsの更新を行い、再検証する。漏えい時は即失効・交換する。

## 残作業
独立レビュー・最新CI・staging統合・実認証/匿名拒否試験・昇格ゲート統合。未確認を合格扱いしない。既存の本番承認・バックアップ・公開後検査条件を維持する。
参考: https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/
