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
