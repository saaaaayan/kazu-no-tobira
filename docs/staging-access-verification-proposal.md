# Access 保護下のゲーム自動検証（提案・未承認）

現状: Cloudflare Access の 302 は正常な保護動作。既存昇格ゲートはそのまま維持し、Access 解除・公開例外・本番トークン流用は行わない。

今回のコードは機械認証付き読み取り専用検査の部品と回帰試験のみ。既存staging workflowに opt-in の検査ジョブを追加する。STAGING_ACCESS_PROBE_ENABLED=true が設定されない限り実行しない。現行昇格ゲートは変更しない。既存のブラウザーCookieや認証情報を取得・再利用しない。

次工程（別途設定承認）:
- Cloudflare Access の既存テストゲームアプリだけに限定した Service Auth ポリシーと専用サービス資格情報。既存利用可能な資格情報がない場合に限り新規作成し、他アプリ・本番・Pages管理・DBへの権限を付けない。
- GitHub Environment の staging 専用ブランチ制限、書込主体・レビュー・ワークフロー変更保護を確認してから、資格情報を Environment Secret に格納する。PR ジョブには渡さない。既存の staging は API 上 protected=false、Environment の設定は現接続で読めないため要確認。
- staging push の CI で Cloudflare公式チェックの成功を待ち、完全SHA・版・manifest・HTML/JS・既存資産検査を実行する。匿名アクセス拒否も確認する。配信証跡と検査結果を同一のCI run/attemptに紐付け、候補変更や再配信時は再検査する。
- PR/main側は証跡を読み取り専用で再照合する設計をレビューする。現在の実HTTP検査を先に削除しない。新方式が実環境で同等以上に機能すると確認できるまで昇格不可。
- テスト専用資格情報の有効期限・失効手順を運用に記録する。秘密値をコード、ログ、PR、チャットに記載しない。

本番配信・DB操作・権限変更なし。独立レビュー、設定、実環境試験、昇格ゲート統合は未完了。

参考: https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/ および https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments

初期設定時は staging Environment のブランチ制限と書込権限を確認し、STAGING_ACCESS_CLIENT_ID / STAGING_ACCESS_CLIENT_SECRET を Environment Secrets として登録する。確認後に STAGING_ACCESS_PROBE_ENABLED=true を設定し、次の staging push で検証する。未設定時は検査を実行しないため本番候補の認証検査合格を意味しない。期限切れ等で失敗した場合は停止。設定はこのPRの独立レビューと別途承認後に実施する。
