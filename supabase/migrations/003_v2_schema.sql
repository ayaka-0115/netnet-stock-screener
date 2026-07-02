-- v2 スキーマ拡張：割安度・実質的PER・リンチ・チャート用

-- financials に v2 追加フィールド
ALTER TABLE financials
  ADD COLUMN IF NOT EXISTS securities_holdings BIGINT,        -- 有価証券
  ADD COLUMN IF NOT EXISTS short_term_loans BIGINT,           -- 短期借入金
  ADD COLUMN IF NOT EXISTS current_long_term_loans BIGINT,    -- 1年内返済予定長期借入金
  ADD COLUMN IF NOT EXISTS current_bonds_payable BIGINT,      -- 1年内償還予定社債
  ADD COLUMN IF NOT EXISTS commercial_paper BIGINT,           -- コマーシャル・ペーパー
  ADD COLUMN IF NOT EXISTS bonds_payable BIGINT,              -- 社債
  ADD COLUMN IF NOT EXISTS long_term_loans BIGINT,            -- 長期借入金
  ADD COLUMN IF NOT EXISTS minority_interests BIGINT,         -- 非支配株主持分
  ADD COLUMN IF NOT EXISTS operating_income BIGINT,           -- 営業利益
  ADD COLUMN IF NOT EXISTS net_sales BIGINT,                  -- 売上高
  ADD COLUMN IF NOT EXISTS net_income_actual BIGINT,          -- 純利益（実績）
  ADD COLUMN IF NOT EXISTS net_income_forecast BIGINT,        -- 純利益（会社予想）
  ADD COLUMN IF NOT EXISTS eps_actual NUMERIC(12,4),          -- EPS（実績・円）
  ADD COLUMN IF NOT EXISTS bps_actual NUMERIC(12,4),          -- BPS（実績・円）
  ADD COLUMN IF NOT EXISTS dividend_per_share NUMERIC(10,4),  -- 1株配当（円）
  ADD COLUMN IF NOT EXISTS missing_fields TEXT[];              -- 欠損フィールド一覧（低精度判定用）

-- screening_results に v2 追加フィールド
ALTER TABLE screening_results
  ADD COLUMN IF NOT EXISTS discount_ratio NUMERIC(12,6),       -- 割安度
  ADD COLUMN IF NOT EXISTS discount_ratio_breakdown JSONB,      -- 割安度内訳
  ADD COLUMN IF NOT EXISTS is_low_precision BOOLEAN DEFAULT FALSE, -- 低精度フラグ
  ADD COLUMN IF NOT EXISTS low_precision_fields TEXT[],          -- 低精度の欠損項目
  ADD COLUMN IF NOT EXISTS real_per NUMERIC(12,4),              -- 実質的PER（予想利益）
  ADD COLUMN IF NOT EXISTS real_per_actual NUMERIC(12,4),       -- 実質的PER（実績利益）
  ADD COLUMN IF NOT EXISTS normal_per NUMERIC(12,4),            -- 通常PER
  ADD COLUMN IF NOT EXISTS nopat BIGINT,                        -- NOPAT
  ADD COLUMN IF NOT EXISTS effective_tax_rate NUMERIC(6,4),     -- 実効税率
  ADD COLUMN IF NOT EXISTS net_interest_bearing_debt BIGINT,    -- 純有利子負債
  ADD COLUMN IF NOT EXISTS is_filter_pass BOOLEAN DEFAULT FALSE, -- フィルタ通過フラグ
  ADD COLUMN IF NOT EXISTS is_new_filter_pass BOOLEAN DEFAULT FALSE; -- 新規フィルタ通過

-- 年次財務履歴テーブル（リンチ・チャート用）
CREATE TABLE IF NOT EXISTS annual_financials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  fiscal_year INTEGER NOT NULL,            -- 決算年（西暦）
  period_end DATE NOT NULL,
  edinet_document_id VARCHAR(50),
  -- P/L
  operating_income BIGINT,
  net_sales BIGINT,
  net_income BIGINT,
  -- B/S
  equity_per_share NUMERIC(12,4),          -- BPS
  -- Per share
  earnings_per_share NUMERIC(12,4),        -- EPS
  dividend_per_share NUMERIC(10,4),        -- DPS
  -- Derived
  nopat BIGINT,                            -- NOPAT（算出済み）
  effective_tax_rate NUMERIC(6,4),
  -- Meta
  shares_outstanding BIGINT,
  cash_and_equivalents BIGINT,             -- 現預金（PSR/現預金ライン用）
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(company_id, fiscal_year)
);

CREATE INDEX idx_annual_financials_company ON annual_financials(company_id, fiscal_year);

-- リンチ・チャート設定テーブル（ユーザーごと・銘柄ごと）
CREATE TABLE IF NOT EXISTS lynch_chart_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  -- ライン設定（JSON）
  line_settings JSONB NOT NULL DEFAULT '{
    "per": {"enabled": true, "low": null, "avg": null, "high": null},
    "pbr": {"enabled": true, "low": null, "avg": null, "high": null},
    "nopat": {"enabled": false, "low": null, "avg": null, "high": null},
    "psr": {"enabled": false, "low": null, "avg": null, "high": null},
    "dividend": {"enabled": false, "low": null, "avg": null, "high": null},
    "cash": {"enabled": false, "multiplier": 1.0}
  }',
  -- 予想EPS/BPS（手入力）
  forecast_eps JSONB DEFAULT '[]',         -- [{year: 2025, eps: 120.5}, ...]
  forecast_bps JSONB DEFAULT '[]',
  -- 目標株価設定
  target_line_type VARCHAR(20) DEFAULT 'per',  -- 基準ライン種別
  target_line_level VARCHAR(10) DEFAULT 'avg', -- low/avg/high
  target_years INTEGER DEFAULT 3,          -- 到達年数
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, company_id)
);

ALTER TABLE lynch_chart_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lynch_chart_settings_own" ON lynch_chart_settings
  FOR ALL USING (auth.uid() = user_id);

-- user_settings に v2 フィールド追加
ALTER TABLE user_settings
  ADD COLUMN IF NOT EXISTS filter_min_market_cap BIGINT DEFAULT 10000000000,  -- 100億円（単位：円）
  ADD COLUMN IF NOT EXISTS filter_max_pbr NUMERIC(6,3) DEFAULT 0.4,
  ADD COLUMN IF NOT EXISTS effective_tax_rate NUMERIC(6,4) DEFAULT 0.3062,
  ADD COLUMN IF NOT EXISTS use_forecast_income BOOLEAN DEFAULT TRUE,         -- 予想/実績切替
  ADD COLUMN IF NOT EXISTS discount_ratio_threshold NUMERIC(8,4) DEFAULT 1.0; -- 通知閾値（割安度）

-- annual_financials の公開READ
ALTER TABLE annual_financials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "annual_financials_read" ON annual_financials FOR SELECT USING (TRUE);

ALTER TABLE lynch_chart_settings ENABLE ROW LEVEL SECURITY;
