// リンチ・チャート関連の型定義

export type LineType = 'per' | 'pbr' | 'nopat' | 'psr' | 'dividend' | 'cash'
export type LineLevel = 'low' | 'avg' | 'high'

export interface LineMultipliers {
  low: number | null
  avg: number | null
  high: number | null
}

export interface LineSettings {
  per: { enabled: boolean } & LineMultipliers
  pbr: { enabled: boolean } & LineMultipliers
  nopat: { enabled: boolean } & LineMultipliers
  psr: { enabled: boolean } & LineMultipliers
  dividend: { enabled: boolean } & LineMultipliers
  cash: { enabled: boolean; multiplier: number }
}

export const DEFAULT_LINE_SETTINGS: LineSettings = {
  per:      { enabled: true,  low: null, avg: null, high: null },
  pbr:      { enabled: true,  low: null, avg: null, high: null },
  nopat:    { enabled: false, low: null, avg: null, high: null },
  psr:      { enabled: false, low: null, avg: null, high: null },
  dividend: { enabled: false, low: null, avg: null, high: null },
  cash:     { enabled: false, multiplier: 1.0 },
}

export interface AnnualFinancial {
  fiscal_year: number
  period_end: string
  operating_income: number | null
  net_sales: number | null
  net_income: number | null
  equity_per_share: number | null      // BPS
  earnings_per_share: number | null    // EPS
  dividend_per_share: number | null
  nopat: number | null
  effective_tax_rate: number | null
  shares_outstanding: number | null
  cash_and_equivalents: number | null
}

export interface MonthlyPrice {
  date: string            // YYYY-MM-DD
  close_price: number
  market_cap: number | null
}

export interface LynchChartPoint {
  timestamp: number        // Unix ms
  dateLabel: string        // YYYY-MM
  price?: number           // 月次株価
  // ラインの株価換算値（年次なので階段状）
  per_low?: number
  per_avg?: number
  per_high?: number
  pbr_low?: number
  pbr_avg?: number
  pbr_high?: number
  nopat_low?: number
  nopat_avg?: number
  nopat_high?: number
  psr_low?: number
  psr_avg?: number
  psr_high?: number
  dividend_low?: number
  dividend_avg?: number
  dividend_high?: number
  cash_line?: number
}

export interface ForecastEntry {
  year: number
  eps?: number | null
  bps?: number | null
}

export interface TargetPriceResult {
  targetPrice: number | null
  buyLine: number | null       // 目標株価 × 0.66
  sellLine: number | null      // 目標株価 ÷ 1.5
  targetYear: number | null
  targetLineType: LineType
  targetLineLevel: LineLevel
}
