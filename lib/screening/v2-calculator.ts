// v2 計算エンジン：割安度・実質的PER・NOPAT
// 計算式は spec_v2.md 2章の定義に完全準拠

export interface V2FinancialInput {
  // 現金系
  cash_and_equivalents: number | null      // 現金及び預金
  securities_holdings: number | null        // 有価証券
  investment_securities: number | null      // 投資有価証券
  // 有利子負債6項目
  short_term_loans: number | null           // 短期借入金
  current_long_term_loans: number | null    // 1年内返済予定の長期借入金
  current_bonds_payable: number | null      // 1年内償還予定の社債
  commercial_paper: number | null           // コマーシャル・ペーパー
  bonds_payable: number | null              // 社債
  long_term_loans: number | null            // 長期借入金
  // その他
  minority_interests: number | null         // 非支配株主持分
  operating_income: number | null           // 営業利益
  net_income_actual: number | null          // 純利益（実績）
  net_income_forecast: number | null        // 純利益（会社予想）
}

export interface DiscountRatioBreakdown {
  cash_and_equivalents: number
  securities_holdings: number
  investment_securities: number
  interest_bearing_debt: number
  minority_interests: number
  net_liquid_assets: number   // 上記合計
  market_cap: number
  discount_ratio: number
}

export interface DiscountRatioResult {
  discount_ratio: number | null
  breakdown: DiscountRatioBreakdown | null
  is_low_precision: boolean
  low_precision_fields: string[]
}

export interface RealPERResult {
  real_per: number | null          // 予想利益ベース
  real_per_actual: number | null   // 実績利益ベース
  normal_per: number | null        // 通常PER（予想ベース）
  net_interest_bearing_debt: number | null
}

export interface NOPATResult {
  nopat: number | null
  effective_tax_rate: number
}

/**
 * 2-1. 割安度（簡略版）
 * 割安度 = （現金及び預金 + 有価証券 + 投資有価証券 − 有利子負債 − 非支配株主持分）÷ 時価総額
 * 有利子負債 = 短期借入金 + 1年内返済予定の長期借入金 + 1年内償還予定の社債
 *            + コマーシャル・ペーパー + 社債 + 長期借入金
 * 欠損項目は0として算出し低精度フラグを立てる（除外しない）
 */
export function calcDiscountRatio(
  financial: V2FinancialInput,
  marketCap: number
): DiscountRatioResult {
  if (marketCap <= 0) {
    return { discount_ratio: null, breakdown: null, is_low_precision: false, low_precision_fields: [] }
  }

  const missingFields: string[] = []

  const get = (val: number | null, name: string): number => {
    if (val === null) { missingFields.push(name); return 0 }
    return val
  }

  const cash = get(financial.cash_and_equivalents, '現金及び預金')
  const securities = get(financial.securities_holdings, '有価証券')
  const investSec = get(financial.investment_securities, '投資有価証券')
  const stLoans = get(financial.short_term_loans, '短期借入金')
  const curLtLoans = get(financial.current_long_term_loans, '1年内返済予定の長期借入金')
  const curBonds = get(financial.current_bonds_payable, '1年内償還予定の社債')
  const cp = get(financial.commercial_paper, 'コマーシャル・ペーパー')
  const bonds = get(financial.bonds_payable, '社債')
  const ltLoans = get(financial.long_term_loans, '長期借入金')
  const minority = get(financial.minority_interests, '非支配株主持分')

  const interestBearingDebt = stLoans + curLtLoans + curBonds + cp + bonds + ltLoans
  const netLiquidAssets = cash + securities + investSec - interestBearingDebt - minority
  const discountRatio = netLiquidAssets / marketCap

  return {
    discount_ratio: Math.round(discountRatio * 1000000) / 1000000,
    breakdown: {
      cash_and_equivalents: cash,
      securities_holdings: securities,
      investment_securities: investSec,
      interest_bearing_debt: interestBearingDebt,
      minority_interests: minority,
      net_liquid_assets: netLiquidAssets,
      market_cap: marketCap,
      discount_ratio: Math.round(discountRatio * 1000000) / 1000000,
    },
    is_low_precision: missingFields.length > 0,
    low_precision_fields: missingFields,
  }
}

/**
 * 2-2. 実質的PER
 * 実質的PER = （時価総額 + 純有利子負債）÷ 純利益
 * 純有利子負債 = 有利子負債 − 現金同等物（現金及び預金 + 有価証券）
 */
export function calcRealPER(
  financial: V2FinancialInput,
  marketCap: number
): RealPERResult {
  const stLoans = financial.short_term_loans ?? 0
  const curLtLoans = financial.current_long_term_loans ?? 0
  const curBonds = financial.current_bonds_payable ?? 0
  const cp = financial.commercial_paper ?? 0
  const bonds = financial.bonds_payable ?? 0
  const ltLoans = financial.long_term_loans ?? 0

  const interestBearingDebt = stLoans + curLtLoans + curBonds + cp + bonds + ltLoans
  const cashEquiv = (financial.cash_and_equivalents ?? 0) + (financial.securities_holdings ?? 0)
  const netInterestBearingDebt = interestBearingDebt - cashEquiv

  const enterpriseValue = marketCap + netInterestBearingDebt

  const calcPer = (netIncome: number | null): number | null => {
    if (netIncome === null || netIncome <= 0) return null
    return Math.round((enterpriseValue / netIncome) * 100) / 100
  }

  // 通常PER（予想利益ベース、時価総額÷純利益）
  const normalPer = financial.net_income_forecast !== null && financial.net_income_forecast > 0
    ? Math.round((marketCap / financial.net_income_forecast) * 100) / 100
    : null

  return {
    real_per: calcPer(financial.net_income_forecast),
    real_per_actual: calcPer(financial.net_income_actual),
    normal_per: normalPer,
    net_interest_bearing_debt: netInterestBearingDebt,
  }
}

/**
 * 2-3. NOPAT
 * NOPAT = 営業利益 ×（1 − 実効税率）
 */
export function calcNOPAT(
  operatingIncome: number | null,
  effectiveTaxRate: number = 0.3062
): NOPATResult {
  if (operatingIncome === null) {
    return { nopat: null, effective_tax_rate: effectiveTaxRate }
  }
  const nopat = Math.round(operatingIncome * (1 - effectiveTaxRate))
  return { nopat, effective_tax_rate: effectiveTaxRate }
}

export interface V2ScreeningResult {
  // 割安度
  discount_ratio: number | null
  discount_ratio_breakdown: DiscountRatioBreakdown | null
  is_low_precision: boolean
  low_precision_fields: string[]
  // 実質的PER
  real_per: number | null
  real_per_actual: number | null
  normal_per: number | null
  net_interest_bearing_debt: number | null
  // NOPAT
  nopat: number | null
  effective_tax_rate: number
  // フィルタ
  is_filter_pass: boolean
  is_calculation_possible: boolean
}

/**
 * v2の全指標を一括計算
 */
export function calcV2Screening(
  financial: V2FinancialInput,
  marketCap: number | null,
  pbr: number | null,
  filterMinMarketCap: number = 10_000_000_000,   // 100億円（単位：円）
  filterMaxPbr: number = 0.4,
  effectiveTaxRate: number = 0.3062
): V2ScreeningResult {
  if (marketCap === null || marketCap <= 0) {
    return {
      discount_ratio: null,
      discount_ratio_breakdown: null,
      is_low_precision: false,
      low_precision_fields: [],
      real_per: null,
      real_per_actual: null,
      normal_per: null,
      net_interest_bearing_debt: null,
      nopat: null,
      effective_tax_rate: effectiveTaxRate,
      is_filter_pass: false,
      is_calculation_possible: false,
    }
  }

  const discResult = calcDiscountRatio(financial, marketCap)
  const perResult = calcRealPER(financial, marketCap)
  const { nopat } = calcNOPAT(financial.operating_income, effectiveTaxRate)

  // フィルタ判定（単位: Supabase の千円単位を円に換算 → ×1000 で比較）
  // marketCap は prices テーブルから来る値（千円単位）
  const marketCapYen = marketCap * 1000  // 千円 → 円
  const isFilterPass =
    marketCapYen >= filterMinMarketCap &&
    pbr !== null &&
    pbr <= filterMaxPbr

  return {
    discount_ratio: discResult.discount_ratio,
    discount_ratio_breakdown: discResult.breakdown,
    is_low_precision: discResult.is_low_precision,
    low_precision_fields: discResult.low_precision_fields,
    real_per: perResult.real_per,
    real_per_actual: perResult.real_per_actual,
    normal_per: perResult.normal_per,
    net_interest_bearing_debt: perResult.net_interest_bearing_debt,
    nopat,
    effective_tax_rate: effectiveTaxRate,
    is_filter_pass: isFilterPass,
    is_calculation_possible: true,
  }
}
