-- v3 発掘スクリーニング用スキーマ

-- annual_financials に v3 用フィールド追加
ALTER TABLE annual_financials
  ADD COLUMN IF NOT EXISTS equity_ratio NUMERIC(8,4),
  ADD COLUMN IF NOT EXISTS total_equity BIGINT,
  ADD COLUMN IF NOT EXISTS total_assets BIGINT;

-- TDnet 適時開示テーブル
CREATE TABLE IF NOT EXISTS tdnet_disclosures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  securities_code VARCHAR(6) NOT NULL,
  company_name TEXT NOT NULL,
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  doc_id TEXT,
  doc_title TEXT NOT NULL,
  disclosure_date DATE NOT NULL,
  disclosure_time TIME,
  catalyst_type TEXT,   -- 'buyback'|'dividend_increase'|'shareholder_return'|'defense_abolish'|null
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(securities_code, disclosure_date, doc_id)
);

CREATE INDEX IF NOT EXISTS idx_tdnet_date ON tdnet_disclosures(disclosure_date);
CREATE INDEX IF NOT EXISTS idx_tdnet_company ON tdnet_disclosures(company_id, disclosure_date);
CREATE INDEX IF NOT EXISTS idx_tdnet_catalyst ON tdnet_disclosures(catalyst_type, disclosure_date) WHERE catalyst_type IS NOT NULL;

ALTER TABLE tdnet_disclosures ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tdnet_disclosures_read" ON tdnet_disclosures;
CREATE POLICY "tdnet_disclosures_read" ON tdnet_disclosures FOR SELECT USING (TRUE);

-- 大量保有報告書テーブル
CREATE TABLE IF NOT EXISTS large_holder_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  securities_code VARCHAR(6),
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  company_name TEXT,
  holder_name TEXT NOT NULL,
  holding_ratio NUMERIC(8,4),
  report_date DATE NOT NULL,
  edinet_doc_id TEXT UNIQUE,
  change_type TEXT,   -- 'new'|'increase'|'decrease'
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_large_holder_company ON large_holder_reports(company_id, report_date);
CREATE INDEX IF NOT EXISTS idx_large_holder_date ON large_holder_reports(report_date);

ALTER TABLE large_holder_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "large_holder_reports_read" ON large_holder_reports;
CREATE POLICY "large_holder_reports_read" ON large_holder_reports FOR SELECT USING (TRUE);

-- 発掘スコアテーブル（日次）
CREATE TABLE IF NOT EXISTS hakkutsu_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  total_score NUMERIC(8,4),
  score_a NUMERIC(8,4),   -- 割安
  score_b NUMERIC(8,4),   -- 下がらない
  score_c NUMERIC(8,4),   -- 育っている
  score_d NUMERIC(8,4),   -- 不人気
  score_e NUMERIC(8,4),   -- カタリスト
  breakdown JSONB,
  weights JSONB,
  is_new_entry BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, date)
);

CREATE INDEX IF NOT EXISTS idx_hakkutsu_date_score ON hakkutsu_scores(date, total_score DESC);
CREATE INDEX IF NOT EXISTS idx_hakkutsu_new_entry ON hakkutsu_scores(date, is_new_entry) WHERE is_new_entry = TRUE;

ALTER TABLE hakkutsu_scores ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hakkutsu_scores_read" ON hakkutsu_scores;
CREATE POLICY "hakkutsu_scores_read" ON hakkutsu_scores FOR SELECT USING (TRUE);

-- user_settings に v3 重み設定追加
ALTER TABLE user_settings
  ADD COLUMN IF NOT EXISTS v3_weight_a INTEGER DEFAULT 30,
  ADD COLUMN IF NOT EXISTS v3_weight_b INTEGER DEFAULT 20,
  ADD COLUMN IF NOT EXISTS v3_weight_c INTEGER DEFAULT 20,
  ADD COLUMN IF NOT EXISTS v3_weight_d INTEGER DEFAULT 15,
  ADD COLUMN IF NOT EXISTS v3_weight_e INTEGER DEFAULT 15,
  ADD COLUMN IF NOT EXISTS v3_catalyst_decay_days INTEGER DEFAULT 180;
