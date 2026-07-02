# 進捗ログ

フォーマット：日付 / Phase / やったこと / 自己検証結果

---

## 2026-07-02 / STEP 1 / 土台構築 / 完了

**やったこと**
- Next.js App Router + TypeScript + Tailwind でプロジェクト作成
- docs/progress.md（本ファイル）作成
- .env.local.example 作成（6キー定義）
- docs/spec.md 作成（事業仕様書 共通ルール + プロジェクトA全文）
- CLAUDE.md 作成（恒久ルール）
- 初回コミット実施

**自己検証結果**
- [x] Next.js ビルドが通る（tsc --noEmit エラーなし）
- [x] .env.local が .gitignore に含まれる（.env* でカバー済み）
- [x] CLAUDE.md が存在する
- [x] docs/spec.md が存在する

**次にやること**
Phase 2 計算エンジン

---

## 2026-07-02 / Phase 1 / データ基盤 / 完了

**やったこと**
- Supabaseスキーマ設計・マイグレーションSQL作成（companies/financials/prices/screening_results/watchlist/user_settings + RLS）
- EDINET APIクライアント実装（書類一覧・XBRLダウンロード）
- XBRLパーサー実装（J-GAAP/IFRS両対応、連結優先、算出不能フラグ）
- J-Quants APIクライアント実装（トークン管理・日次株価取得）
- Vercel Cron設定（EDINET: 17:00 UTC平日 / 株価: 08:30 UTC平日）
- Jestテスト環境構築

**自己検証結果**
- [x] テスト4件全通過（xbrl-parser.test.ts）
- [x] TypeScript型エラーなし
- [x] .env.local未コミット確認
- [x] スクレイピングなし（EDINET API + J-Quants APIのみ）

**次にやること**
Phase 2 計算エンジン（test_cases.md 待機中）

---

## 2026-07-02 / Phase 3 / UI / 完了

**やったこと**
- Supabase Auth ミドルウェア（未認証→/login リダイレクト）
- /login: メール+パスワード認証
- /ranking: 全件テーブル+上位50カード、スマホ優先レスポンシブ
- /stock/[code]: NCAV内訳・時価総額・PBR/PER・EDINET出典・ウォッチリストボタン
- /watchlist: カタリストメモ（RLS: 本人のみ）
- /settings: 掛け目プリセット切替＋カスタム掛け目＋通知設定
- Footer: 免責表示（全ページ共通）

**自己検証結果**
- [x] TypeScript型エラーなし
- [x] テスト21件全通過
- [x] フッター免責表示（全ページ）
- [x] 売買推奨表現なし（grep確認）

**次にやること**
Phase 4 通知

---

## 2026-07-02 / Phase 4 / メール通知 / 完了

**やったこと**
- Resend経由のメール送信モジュール
- 新規ネットネット化・閾値割れ銘柄を朝1回まとめて通知
- 件名・本文に推奨・助言表現なし、免責文常時表示
- Vercel Cron: 09:00 JST 平日

**自己検証結果**
- [x] テスト21件全通過（通知テスト5件追加）
- [x] 件名に「買い」「おすすめ」「推奨」なし
- [x] 通知0件時はメール未送信

**次にやること**
Phase 5 課金

---

## 2026-07-02 / Phase 5 / 課金（テストモードまで）/ 停止待ち

**やったこと**
- Supabase: subscriptions テーブル + get_user_plan() 関数
- Stripe Checkout Session API（テストモード）
- Stripe Webhook ハンドラー（5イベント対応）
- Billing Portal（契約管理）
- 機能制限: 無料=上位10件 / 有料=全件+通知+掛け目変更
- 法的ページ4点雛形: LP・特商法・プライバシーポリシー・利用規約
- docs/stripe-webhook-test.md: CLIテスト手順書

**自己検証結果**
- [x] TypeScript型エラーなし（Stripe 2026-06-24.dahlia API対応）
- [x] テスト21件全通過
- [x] Stripe本番キー未使用（テストキーのみ）

---

## 本番化チェックリスト（停止条件 (a)(b) 対応 - 人間タスク）

### Stripe本番化
- [ ] 特商法表記の実在情報を記入（事業者名・住所・電話番号・メール）
- [ ] プライバシーポリシー・利用規約の日付を記入
- [ ] LP の価格プレースホルダー [PRICE] を実際の金額に置換
- [ ] Stripeダッシュボードで本番審査申請
- [ ] 審査完了後、Vercel環境変数を本番キーに切替:
  - STRIPE_SECRET_KEY=sk_live_...
  - STRIPE_PUBLISHABLE_KEY=pk_live_...
  - STRIPE_WEBHOOK_SECRET=whsec_... (本番Webhookエンドポイントから取得)
  - STRIPE_PRICE_ID_MONTHLY=price_live_...

### Vercel公開デプロイ
- [ ] GitHubにプッシュ
- [ ] Vercelプロジェクト作成・SupabaseURL/キー等全環境変数設定
- [ ] CRON_SECRET を設定
- [ ] NEXT_PUBLIC_APP_URL を本番URLに設定
- [ ] カスタムドメイン設定（任意）
- [ ] Supabaseマイグレーション実行（001_initial.sql + 002_subscriptions.sql）
- [ ] Stripe本番Webhook設定（本番URLへ）

---

## 2026-07-02 / v2改修 / 実装計画 / 計画完了

### STEP A：計算エンジン差し替え
- 割安度・実質的PER・NOPATの計算モジュール新規実装
- XBRLパーサー拡張（借入6項目・非支配株主持分・営業利益・売上高・EPS・BPS・配当）
- 旧NCAVをlegacyに隔離、バッチ・UI・通知を割安度ベースへ切替
- DB: v2用フィールドをfinancials/screening_resultsに追加
- test_cases_v2.md なし → テストハーネスのみ実装、「検証保留」で続行
- 株価履歴：J-Quants無料プランで取得できる範囲（～12週遅延）を使用、期間をチャートに明示

### STEP B：フィルタ・ランキング
- デフォルトフィルタ（時価総額100億以上・PBR0.4以下）実装
- ランキングタブ7種（割安度/実質PER/低PER/低PBR/年初来安値/52週安値/1年下落率）
- 銘柄詳細のv2対応（割安度内訳・実質PER並記・出典表示）
- 通知ロジックを「新規フィルタ通過・割安度閾値超え」に切替

### STEP C：リンチ・チャート
- 年次財務系列バックフィルバッチ（EDINET全期間）
- recharts チャート（対数軸基数2・階段ライン・年目盛り）
- ライン種別6種・倍率3水準・手動上書き
- 目標株価×0.66（買いライン）・÷1.5（売りライン）
- 予想EPS/BPS手入力→未来延長

### STEP D：統合・整合
- 課金出し分けv2対応（有料=全件+7タブ+リンチ+通知+設定）
- 法的ページ更新・免責フッター確認
- legacyへの残存参照をgrepで排除
- 日次バッチ全体通しテスト

### STEP E：最終検証
- 完成条件チェックリスト（spec_v2.md 6章）全項目自己検証
- 本番化チェックリスト最新化
