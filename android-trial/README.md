# Android の試作版（C71）

試作専用。main、開発・テスト・本番の画面には入れない。

## 包み方：Capacitor（画面のファイルをアプリに同梱）
- TWA は使わない。開発の画面は Cloudflare Access の内側で、TWA に要る `/.well-known/assetlinks.json` の確認が通らないため。
- 画面はアプリに同梱し、アプリ内のアドレスを `https://dev-game.kazu-no-tobira.com` にする。ゲームは origin が一致するときだけログインの機能を使い、開発の関数もこの origin だけを許すので、コードと開発の設定を変えずに済む。アドレスはアプリの中で処理され、Access は通らない。DB と関数（開発の Supabase）には直接つなぐ。
- 製品版では、この借用をやめて専用の origin を決め、関数の許可とコードの判定に足す。

## 組み立て
1. 画面：game の一番上で、開発向けに組み立てる（ops の runbooks/020 の環境変数。出力先は `.expo/c71-web`）。
   `node scripts/export-ui-preview.mjs .expo/c71-web --local-dev`
2. このフォルダーで `npm install`、`npx cap sync android`（`android/` はこの枝に入れてある。組み立ての部品 9.2.1、Gradle 9.5.1、build-tools 37.0.0 に合わせてある）。
3. `android/` で `gradlew assembleDebug`（試作用の debug 署名。鍵は GitHub に入れない）。
