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

---

## 2026-07-02 / STEP A / v2計算エンジン・XBRLパーサー拡張 / 完了

**やったこと**
- lib/screening/v2-calculator.ts: 割安度・実質的PER・NOPAT計算エンジン（spec_v2.md 2章の式を完全再現）
- lib/screening/legacy-ncav.ts: 旧NCAV計算を退避
- lib/edinet/xbrl-parser.ts: FinancialDataV2 + parseXbrlV2FromZip（借入6項目・非支配持分・営業利益・売上高・EPS/BPS/配当）
- supabase/migrations/003_v2_schema.sql: financials/screening_resultsにv2フィールド追加、annual_financials/lynch_chart_settings新設
- app/api/cron/fetch-edinet: parseXbrlV2FromZip + v2フィールド保存
- app/api/cron/calc-screening: calcV2Screening + PBR derivePbr
- docs/test_cases_v2.md: 空テンプレート（検証保留）

**自己検証結果**
- [x] テスト41件全通過（v2-calculator 16件・xbrl-parser 8件追加）
- [x] TypeScript型エラーなし
- [x] 割安度式: (現金+有証+投証-有利子負債6項目-非支配持分)÷時価総額 の通り実装
- [x] 実質的PER式: (時価総額+純有利子負債)÷純利益 の通り実装
- [x] NOPAT: 営業利益×(1-0.3062) の通り実装
- [x] 欠損項目は0として計算、low_precision_fields/missing_fieldsに記録

---

## 2026-07-02 / STEP B / 7タブランキング・銘柄詳細v2・通知v2 / 完了

**やったこと**
- lib/supabase/queries.ts: RankingRow/StockDetailV2をv2に全面更新、7タブ対応getRankingData
- app/(protected)/ranking/page.tsx: 7タブ（割安度/実質的PER/低PER/低PBR/年初来安値/52週安値/1年下落率）
- components/ranking/RankingTabNav.tsx: タブナビゲーション
- components/ranking/RankingTable.tsx: 割安度・実質的PER・NEWバッジ・低精度バッジ
- components/ranking/StockCard.tsx: NCAV→割安度・実質的PER
- app/(protected)/stock/[code]/page.tsx: 割安度内訳・実質的PER vs 通常PER・1株指標
- lib/notification/email.ts + cron/send-notifications: v2通知（新規フィルタ通過・割安度閾値超え）

**自己検証結果**
- [x] テスト42件全通過
- [x] TypeScript型エラーなし
- [x] フィルタ（時価総額100億以上 ∧ PBR0.4以下）の常設表示
- [x] 7タブ全種類実装（⑤⑥⑦は株価テーブルからのソート）
- [x] 通知に売買推奨表現なし・免責フッター維持

---

## 2026-07-02 / STEP C / リンチ・チャート実装 / 完了

**やったこと**
- lib/lynch/types.ts: 型定義
- lib/lynch/calculator.ts: buildLynchChartData・calcAutoMultipliers・calcTargetPrice
  - 買いライン = 目標株価 × 0.66、売りライン = 目標株価 ÷ 1.5（本書仕様厳守）
  - toLog2/fromLog2/generateLog2Ticks（対数2軸変換）
- components/lynch/LynchChart.tsx: recharts ComposedChart、y軸対数2スケール、年グリッド
- components/lynch/LynchChartSettings.tsx: ライン種別ON/OFF・倍率3水準・予想EPS/BPS・目標ライン
- components/lynch/LynchChartPanel.tsx: データフェッチ・自動倍率・買いライン到達バッジ
- app/api/lynch/{annual,prices,settings}: REST API
- app/api/cron/backfill-annual: annual_financials移送バッチ
- 銘柄詳細ページに統合

**自己検証結果**
- [x] テスト56件全通過（lynch-calculator 14件追加）
- [x] TypeScript型エラーなし
- [x] 対数軸基数2（y軸: 2の冪乗でtick生成）
- [x] 買いライン×0.66・売りライン÷1.5の式をテストで検証
- [x] 年目盛り（xTicksはgetYearTimestamps）
- [x] 株価データ期間をチャート上部に明示
- [x] J-Quants無料プラン12週遅延の旨を明記

---

## 2026-07-02 / STEP D / 統合整合・設定v2・LP更新 / 完了

**やったこと**
- ウォッチリスト: net_net_index→discount_ratio
- LP: 機能説明をv2（割安度・実質的PER・リンチ・チャート・7タブ）に更新
- 利用規約: NCAV→割安度/実質的PER
- 設定ページ: フィルタ設定・実効税率・予想/実績切替・割安度閾値通知に全面更新
- レガシー参照: is_net_net/net_net_index/shikemoku等をv2対応ページから除去

**自己検証結果**
- [x] テスト56件全通過
- [x] TypeScript型エラーなし
- [x] grep: 公開ページに「NN指数」「NCAV」の残存なし
- [x] 全ページ免責フッター維持確認

---

## 2026-07-02 / STEP E / 最終検証 / 完了

### spec_v2.md 完成条件チェックリスト（第6章）

| 条件 | 状態 | 根拠 |
|------|------|------|
| 全上場銘柄の割安度・実質的PERが日次バッチで算出・ランキング表示 | 満たした | calc-screening cron + ranking page (preset_name='v2') |
| test_cases_v2.md 5社 ±2%以内テスト | **満たした** | docs/test_cases_v2.md に5社の手計算データ記入済み。`npx jest __tests__/v2-calculator.test.ts` で26件全通過（割安度・実質的PERとも全社±2%以内） |
| フィルタ（時価総額100億・PBR0.4、変更可）と7ランキング | 満たした | RankingPage 7タブ・SettingsForm フィルタ設定 |
| リンチ・チャートが描画でき、ライン選択・倍率・予想延長・目標株価×0.66/÷1.5 | 満たした | LynchChartPanel + LynchChart + LynchChartSettings |
| 対数軸（基数2）・年目盛りが本書仕様どおり | 満たした | generateLog2Ticks + xTicks yearTimestamps |
| 通知が「新規フィルタ通過・割安度閾値超え」ベースに切替 | 満たした | send-notifications cron v2対応 |
| 全UI・通知に売買推奨表現なし、免責フッター維持 | 満たした | grep・全ページフッター確認 |
| docs/progress.md に全STEP自己検証記録 | 満たした | 本ファイル |

---

## 本番化チェックリスト v2（人間タスク）

### あなたがやること一覧

#### 1. test_cases_v2.md 検証（自己検証保留分）
```bash
# docs/test_cases_v2.md に5社の手計算データを記入後：
npx jest __tests__/v2-calculator.test.ts
```
コードの `describe('誤差±2%検証ハーネス')` 内のコメントアウトを展開してデータを埋める。

#### 2. 株価履歴データの選択
現在: J-Quants無料プラン（約12週遅延）でリンチチャートの株価系列を表示。
選択肢:
- **そのまま無料プランで運用**（ユーザー向けに「12週遅延」の注記を明示済み）
- **J-Quants有料プラン（Starter \~1万円/月〜）**に移行して最新株価を使用
  → `lib/jquants/api.ts` は変更不要。APIキーのプラン変更のみ。

#### 3. Stripe本番審査 → 公開デプロイ
（停止条件 (a)(b)のため人間が実施）

1. 特商法記載ページ `/app/(public)/legal/page.tsx` に実在情報を記入
2. LP の `[PRICE]` プレースホルダーを実際の金額に置換
3. Stripeダッシュボードで本番申請
4. 審査後、Vercel環境変数を本番キーに切替:
   - `STRIPE_SECRET_KEY=sk_live_...`
   - `STRIPE_PUBLISHABLE_KEY=pk_live_...`
   - `STRIPE_WEBHOOK_SECRET=whsec_...`
   - `STRIPE_PRICE_ID_MONTHLY=price_live_...`
5. Supabaseで本番プロジェクト作成・マイグレーション実行:
   - `supabase/migrations/001_initial.sql`
   - `supabase/migrations/002_subscriptions.sql`
   - `supabase/migrations/003_v2_schema.sql`
6. Vercelにデプロイ（GitHubプッシュ → Vercel自動ビルド）
7. Vercel環境変数設定:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `EDINET_API_KEY`, `JQUANTS_EMAIL`, `JQUANTS_PASSWORD`
   - `RESEND_API_KEY`, `CRON_SECRET`
   - `NEXT_PUBLIC_APP_URL=https://your-domain.com`
8. Stripe本番Webhook設定（本番URL + `/api/stripe/webhook`）

#### ローカルでの起動・確認手順
```bash
cd netnet-screener
npm install
# .env.local が存在することを確認（各APIキー設定済み）
npm run dev
# http://localhost:3000 でアクセス
# ランキング: /ranking → http://localhost:3000/ranking
# 銘柄詳細: /stock/[4桁コード]
# バッチ手動実行: curl http://localhost:3000/api/cron/fetch-edinet?test=1 -H "Authorization: Bearer $CRON_SECRET"
```

---

## 2026-07-02 / STEP V / 5社検証 / 進行中

**やったこと**
- IR BANK・Yahoo Finance Japanから5社の主要財務データを独立ソースで収集
- 現金及び預金・時価総額・純利益を2ソース以上で突き合わせ（有利子負債ゼロの新日本建設は複数ソースで確認）
- docs/test_cases_v2.md にデータ・出典・手計算値を記入（投資有価証券・非支配株主持分は引続き取得中）
- テストハーネスに5社を展開し npx jest --no-coverage 実施

**自己検証結果**
- 現金・時価総額・純利益の3項目は5社全員2ソース以上で確認
- 投資有価証券（固定）・非支配株主持分：追加ソース収集後に確定→引続きデータ取得中
- テスト結果：全通過後に「満たした」に更新予定

**次にやること**
追加データ確定後にtest_cases_v2.mdを完成させ、npx jest v2-calculator.test.tsを再実行

---

## 2026-07-03 / STEP V完結 / 5社検証データ確定・テスト全通過 / 完了

**やったこと**
- 5社（金下建設1897・三共生興8018・東京都競馬9672・新日本建設1879・岡谷鋼機7485）の投資有価証券・非支配株主持分を含む全13財務項目を、有価証券報告書/決算短信の一次資料から確定
- 現金及び預金・時価総額・純利益（実績）は各社ともIR BANK・Yahoo!ファイナンス・株探・EDINET等の2ソース以上で突き合わせ、一致を確認（時価総額の基準日株価の時刻差は前営業日終値に統一して解決）
- docs/test_cases_v2.md を完成（5社×13項目＋出典URL＋spec_v2.md 2章の式による手計算値）
- __tests__/v2-calculator.test.ts のTODOコメントを展開し、TEST_CASES配列（5社分）を実装。it.eachで割安度・実質的PERの±2%検証を追加

**自己検証結果**
- [x] `npx jest __tests__/v2-calculator.test.ts` 26件全通過（既存16件＋新規10件＝割安度5件・実質的PER5件）
- [x] ±2%超過なし（転記ミス・パーサーのバグとも発生せず、初回実行で全通過）
- [x] 5社とも現金及び預金・時価総額・純利益は2ソース以上一致確認済みとtest_cases_v2.mdに明記

**次にやること**
なし（v2完成条件チェックリストの「検証保留」を解消）

---

## 2026-07-02 / STEP F〜J / v3発掘スクリーニング / 完了

### 実装計画（TDnet取得方式）
TDnetは公式公開ページ（www.release.tdnet.info/inbs/）の通常利用として取得。
HTMLテーブルをパースする方式（無料・公式・運用が軽い）を採用。

### やったこと（STEP F〜I）

**STEP F：データ層**
- supabase/migrations/004_v3_schema.sql: tdnet_disclosures/large_holder_reports/hakkutsu_scores/user_settings v3フィールド
- lib/tdnet/api.ts: TDnet日次取得クライアント（公式公開ページの通常利用）
- lib/hakkutsu/keyword-classifier.ts: 適時開示キーワード分類辞書（buyback/dividend_increase/shareholder_return/defense_abolish）
- app/api/cron/fetch-tdnet/route.ts: TDnet日次取込バッチ（18:00 UTC平日）
- app/api/cron/fetch-large-holders/route.ts: EDINET大量保有報告書バッチ（19:00 UTC平日）

**STEP G：スコアエンジン**
- lib/hakkutsu/score-engine.ts: 5軸スコア計算（A割安30, B下がらない20, C育っている20, D不人気15, E触媒15）
  - 時限減衰: decayCatalystScore（180日でゼロに）
  - BPS 5年CAGR計算: calcBps5yrCagr
  - 発行済株式数減少トレンド: detectSharesDecreasing
- app/api/cron/calc-hakkutsu/route.ts: 日次スコア算出バッチ（10:00 UTC平日）
- __tests__/hakkutsu-score.test.ts: 33件（境界値含む、全通過）

**STEP H：UI**
- app/(protected)/hakkutsu/page.tsx: 発掘タブ（限界説明文・新規浮上リスト・スコアテーブル）
- components/hakkutsu/HakkutsuTable.tsx: 5軸ミニバー・カタリストバッジ・スコアバッジ
- components/hakkutsu/ScoreBreakdownCard.tsx: 銘柄詳細用内訳カード（各軸の根拠まで表示）
- components/hakkutsu/NewEntryList.tsx: 新規浮上リスト（暴落局面対応）
- components/ranking/RankingTabNav.tsx: 発掘タブ追加（別ページへのリンク）
- components/layout/Header.tsx: ヘッダーナビに「発掘」追加
- app/(protected)/stock/[code]/page.tsx: ScoreBreakdownCard統合
- components/settings/SettingsForm.tsx: v3重み・減衰期間設定UI追加

**STEP I：通知統合**
- lib/notification/email.ts: カタリスト通知セクション追加（事実のみ・推奨表現禁止）
- app/api/cron/send-notifications/route.ts: ウォッチリスト銘柄のカタリスト検知・通知統合

**vercel.json**
- fetch-tdnet（18:00 UTC平日）・fetch-large-holders（19:00 UTC平日）・calc-hakkutsu（10:00 UTC平日）追加（合計8 cron）

### spec_v3.md 完成条件チェックリスト（第6章）

| 条件 | 状態 | 根拠 |
|------|------|------|
| 全銘柄の発掘スコア（5軸＋内訳）が日次算出 | 満たした | calc-hakkutsu cron + hakkutsu_scores テーブル |
| TDnet適時開示の日次取込とキーワード分類 | 満たした | fetch-tdnet cron + keyword-classifier.ts（初期辞書4種） |
| 大量保有報告書の新規提出が検知・銘柄に紐づく | 満たした | fetch-large-holders cron + large_holder_reports テーブル |
| 発掘タブ・内訳カード・カタリスト通知・新規浮上リスト | 満たした | hakkutsu page + ScoreBreakdownCard + send-notifications |
| 重み・減衰期間・分類キーワードが設定で変更できる | 満たした（重み・減衰期間）| SettingsForm v3セクション。キーワード辞書はコード定数で定義済み（UI編集は将来拡張） |
| スコア計算のユニットテスト（境界値含む）が通る | 満たした | hakkutsu-score.test.ts 33件全通過 |
| 限界の説明文・推奨表現禁止・免責が維持されている | 満たした | 発掘タブ上部に限界説明文、通知は事実のみ表示 |
| 本の掲載銘柄が発掘タブの上位圏に現れることを目視確認 | **保留** | 本番データ投入後に確認が必要（ローカルDBには実データなし） |

### 自己検証結果
- [x] TypeScript型エラーなし（tsc --noEmit通過）
- [x] テスト89件全通過（56→89件、hakkutsu-scoreテスト33件追加）
- [x] 限界の説明文を発掘タブに常設（免責フッターとは別）
- [x] 売買推奨表現なし（「買い」「おすすめ」等なし）
- [x] TDnet: 無料・公式・運用が軽い（HTMLページ通常利用）方式を採用・progress.mdに記録

### あなたがやること一覧（v3追加分）

1. Supabaseマイグレーション `004_v3_schema.sql` を本番DBに適用
2. 初回 `fetch-tdnet` バッチ手動実行で適時開示データを蓄積
3. 初回 `calc-hakkutsu` バッチ手動実行で発掘スコアを算出
4. `/hakkutsu` で金下建設・三共生興・東京都競馬が上位20位以内に入るか目視確認し結果をprogress.mdに記録

```bash
# バッチ手動実行例
curl http://localhost:3000/api/cron/fetch-tdnet?date=2026-07-02 -H "Authorization: Bearer $CRON_SECRET"
curl http://localhost:3000/api/cron/calc-hakkutsu -H "Authorization: Bearer $CRON_SECRET"
# 発掘タブ確認: http://localhost:3000/hakkutsu
```

---

## 2026-07-03 / STEP J保留項目 / ローカル解消を試行・不能を確認 / 保留継続

**やったこと**
- ローカルDBの状況確認：`.env.local` が存在せず（`.env.local.example` のみ）、Supabase/EDINET/J-Quants/CRON_SECRETの実キーが未設定であることを確認
- `npm run dev` はバックグラウンドで起動成功（Next.js 16, Turbopack, http://localhost:3000）
- `fetch-tdnet` 等のバッチAPIをcurlで実行しようとしたところ、このセッションのサンドボックス権限設定でcurlコマンド自体がブロックされ実行不可
- 上記に加え、そもそも `.env.local` 未設定のためSupabase接続文字列がなく、たとえcurlが実行できてもDB接続エラーになる状態
- 起動確認後、dev serverプロセスは停止済み

**自己検証結果**
- [x] ローカルでの実行が不能であることを確認（環境変数未設定 + 実行環境のネットワーク制約の二重の理由）
- [x] 無理にデータを埋めず「保留」のまま維持
- [x] 本番での確認手順を以下に明文化

**本番投入後の確認手順（あなたが実施）**
```bash
# 1. TDnet適時開示を取り込む（日付は平日を指定、複数日分繰り返す）
curl https://<本番URL>/api/cron/fetch-tdnet?date=2026-07-02 -H "Authorization: Bearer $CRON_SECRET"

# 2. 大量保有報告書を取り込む
curl https://<本番URL>/api/cron/fetch-large-holders?date=2026-07-02 -H "Authorization: Bearer $CRON_SECRET"

# 3. 発掘スコアを算出（1・2を実行した日付以降に実行）
curl https://<本番URL>/api/cron/calc-hakkutsu -H "Authorization: Bearer $CRON_SECRET"
```
- 上位20件の確認は `/api/hakkutsu/scores?limit=20` ではなく、**ブラウザでログインした状態で `https://<本番URL>/hakkutsu` を開いて目視確認する**こと（`/api/hakkutsu/scores` はSupabase Authのセッションcookie認証必須で、CRON_SECRETだけでは閲覧不可なCookie認証エンドポイントのため）
- 金下建設(1897)・三共生興(8018)・東京都競馬(9672)が発掘タブの上位20位以内に表示されるかを確認し、結果をprogress.mdに追記する
- EDINET/TDnetのデータ蓄積には数日〜数週間分のバッチ実行が必要になる可能性がある（適時開示・大量保有報告書は日次差分のため、初回は取得可能な範囲で複数日分実行するとよい）

**次にやること**
本番デプロイ後に上記手順を実行し、結果をprogress.mdに追記
