-- ネットネット株発掘アプリ 初期スキーマ

-- 上場企業マスタ
CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edinet_code VARCHAR(6) UNIQUE NOT NULL,
  securities_code VARCHAR(5),
  company_name VARCHAR(200) NOT NULL,
  company_name_en VARCHAR(200),
  market VARCHAR(50),
  industry VARCHAR(100),
  fiscal_year_end VARCHAR(2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_companies_securities_code ON companies(securities_code);
CREATE INDEX idx_companies_edinet_code ON companies(edinet_code);

-- 財務データ（EDINET XBRLから取得）
CREATE TABLE IF NOT EXISTS financials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  edinet_document_id VARCHAR(50) NOT NULL,
  period_start DATE,
  period_end DATE NOT NULL,
  report_type VARCHAR(20) NOT NULL CHECK (report_type IN ('annual', 'quarterly')),
  -- B/S主要項目（単位：千円）
  cash_and_equivalents BIGINT,
  trade_receivables BIGINT,
  inventories BIGINT,
  other_current_assets BIGINT,
  investment_securities BIGINT,
  total_liabilities BIGINT,
  total_assets BIGINT,
  total_equity BIGINT,
  shares_outstanding BIGINT,
  -- メタデータ
  data_source_url TEXT,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_calculation_possible BOOLEAN NOT NULL DEFAULT TRUE,
  calculation_impossible_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, edinet_document_id)
);

CREATE INDEX idx_financials_company_id ON financials(company_id);
CREATE INDEX idx_financials_period_end ON financials(period_end);

-- 日次株価・時価総額（J-Quantsから取得）
CREATE TABLE IF NOT EXISTS prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  close_price NUMERIC(12, 2),
  market_cap BIGINT,
  per NUMERIC(10, 2),
  pbr NUMERIC(10, 2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, date)
);

CREATE INDEX idx_prices_company_id_date ON prices(company_id, date);
CREATE INDEX idx_prices_date ON prices(date);

-- 掛け目パラメータ設定
CREATE TABLE IF NOT EXISTS multiplier_presets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(50) NOT NULL UNIQUE,
  label VARCHAR(100) NOT NULL,
  multiplier_cash NUMERIC(5, 4) NOT NULL DEFAULT 1.0,
  multiplier_receivables NUMERIC(5, 4) NOT NULL DEFAULT 0.85,
  multiplier_inventories NUMERIC(5, 4) NOT NULL DEFAULT 0.5,
  multiplier_other_current NUMERIC(5, 4) NOT NULL DEFAULT 0.5,
  multiplier_investment_securities NUMERIC(5, 4) NOT NULL DEFAULT 1.0,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- プリセット初期データ
INSERT INTO multiplier_presets (name, label, multiplier_cash, multiplier_receivables, multiplier_inventories, multiplier_other_current, multiplier_investment_securities, is_default) VALUES
  ('shikemoku', 'シケモク流（デフォルト）', 1.0, 0.85, 0.5, 0.5, 1.0, TRUE),
  ('graham', 'グレアム流（保守的）', 1.0, 0.75, 0.5, 0.5, 0.75, FALSE);

-- スクリーニング結果
CREATE TABLE IF NOT EXISTS screening_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  financial_id UUID REFERENCES financials(id),
  -- 計算結果
  net_current_asset_value BIGINT,
  ncav_breakdown JSONB,
  market_cap BIGINT,
  net_net_index NUMERIC(10, 4),
  is_net_net BOOLEAN,
  -- 設定
  preset_name VARCHAR(50) NOT NULL DEFAULT 'shikemoku',
  multiplier_params JSONB,
  -- フラグ
  is_new_entry BOOLEAN DEFAULT FALSE,
  is_calculation_possible BOOLEAN NOT NULL DEFAULT TRUE,
  calculation_impossible_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, date, preset_name)
);

CREATE INDEX idx_screening_results_date ON screening_results(date);
CREATE INDEX idx_screening_results_net_net_index ON screening_results(net_net_index);
CREATE INDEX idx_screening_results_company_date ON screening_results(company_id, date);

-- ウォッチリスト
CREATE TABLE IF NOT EXISTS watchlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  catalyst_memo TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, company_id)
);

CREATE INDEX idx_watchlist_user_id ON watchlist(user_id);

-- ユーザー設定
CREATE TABLE IF NOT EXISTS user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  preset_name VARCHAR(50) NOT NULL DEFAULT 'shikemoku',
  multiplier_cash NUMERIC(5, 4) NOT NULL DEFAULT 1.0,
  multiplier_receivables NUMERIC(5, 4) NOT NULL DEFAULT 0.85,
  multiplier_inventories NUMERIC(5, 4) NOT NULL DEFAULT 0.5,
  multiplier_other_current NUMERIC(5, 4) NOT NULL DEFAULT 0.5,
  multiplier_investment_securities NUMERIC(5, 4) NOT NULL DEFAULT 1.0,
  notification_threshold NUMERIC(5, 4) NOT NULL DEFAULT 1.0,
  notification_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  notification_email VARCHAR(200),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS（Row Level Security）設定
ALTER TABLE watchlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "watchlist_own" ON watchlist
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "user_settings_own" ON user_settings
  FOR ALL USING (auth.uid() = user_id);

-- 公開テーブルは読み取り自由
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE financials ENABLE ROW LEVEL SECURITY;
ALTER TABLE prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE screening_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "companies_read" ON companies FOR SELECT USING (TRUE);
CREATE POLICY "financials_read" ON financials FOR SELECT USING (TRUE);
CREATE POLICY "prices_read" ON prices FOR SELECT USING (TRUE);
CREATE POLICY "screening_results_read" ON screening_results FOR SELECT USING (TRUE);

-- バッチ用（service role）の書き込みは policies の外側で実行されるため追加不要
