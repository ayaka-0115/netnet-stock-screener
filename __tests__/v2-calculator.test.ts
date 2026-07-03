import {
  calcDiscountRatio,
  calcRealPER,
  calcNOPAT,
  calcV2Screening,
  type V2FinancialInput,
} from '@/lib/screening/v2-calculator'

// 本書の「新日本建設」例（概算値）
// 通常PER8.72倍→実質的PER5.15倍 になるはずの構造を再現
const SHINICHI_FINANCIAL: V2FinancialInput = {
  cash_and_equivalents: 20_000_000,   // 200億円（千円単位）
  securities_holdings: 5_000_000,     // 50億円
  investment_securities: 3_000_000,   // 30億円
  short_term_loans: 0,
  current_long_term_loans: 0,
  current_bonds_payable: 0,
  commercial_paper: 0,
  bonds_payable: 0,
  long_term_loans: 0,
  minority_interests: 500_000,        // 5億円
  operating_income: 3_000_000,        // 30億円
  net_income_actual: 2_000_000,       // 20億円
  net_income_forecast: 2_200_000,     // 22億円（予想）
}

// 時価総額（千円単位）
const MARKET_CAP = 11_000_000  // 110億円

describe('calcDiscountRatio', () => {
  it('割安度を正しく計算する（現金リッチ・無借金）', () => {
    const result = calcDiscountRatio(SHINICHI_FINANCIAL, MARKET_CAP)
    // 割安度 = (200億 + 50億 + 30億 - 0 - 5億) / 110億 = 275億 / 110億 ≈ 2.5
    const expected = (20_000_000 + 5_000_000 + 3_000_000 - 0 - 500_000) / 11_000_000
    expect(result.discount_ratio).toBeCloseTo(expected, 4)
    expect(result.is_low_precision).toBe(false)
    expect(result.low_precision_fields).toHaveLength(0)
  })

  it('欠損項目は0として計算し低精度フラグを立てる', () => {
    const withMissing: V2FinancialInput = {
      ...SHINICHI_FINANCIAL,
      securities_holdings: null,   // 欠損
      short_term_loans: null,      // 欠損
    }
    const result = calcDiscountRatio(withMissing, MARKET_CAP)
    expect(result.is_low_precision).toBe(true)
    expect(result.low_precision_fields).toContain('有価証券')
    expect(result.low_precision_fields).toContain('短期借入金')
    expect(result.discount_ratio).not.toBeNull() // 除外しない
  })

  it('有利子負債が大きいと割安度が下がる', () => {
    const withDebt: V2FinancialInput = {
      ...SHINICHI_FINANCIAL,
      long_term_loans: 15_000_000,  // 150億円の有利子負債
    }
    const noDebt = calcDiscountRatio(SHINICHI_FINANCIAL, MARKET_CAP)
    const withDebtResult = calcDiscountRatio(withDebt, MARKET_CAP)
    expect(withDebtResult.discount_ratio!).toBeLessThan(noDebt.discount_ratio!)
  })

  it('時価総額0以下はnullを返す', () => {
    const result = calcDiscountRatio(SHINICHI_FINANCIAL, 0)
    expect(result.discount_ratio).toBeNull()
  })

  it('breakdown の構成要素の合計が正しい', () => {
    const result = calcDiscountRatio(SHINICHI_FINANCIAL, MARKET_CAP)
    const bd = result.breakdown!
    const expected = bd.cash_and_equivalents + bd.securities_holdings +
      bd.investment_securities - bd.interest_bearing_debt - bd.minority_interests
    expect(bd.net_liquid_assets).toBeCloseTo(expected, 0)
  })
})

describe('calcRealPER', () => {
  it('純現金企業は実質的PERが通常PERより低くなる', () => {
    const result = calcRealPER(SHINICHI_FINANCIAL, MARKET_CAP)
    // 純有利子負債 = 0 - (200億+50億) = -250億 → EV = 110億 - 250億 = -140億 → PERはマイナス
    // 実際は純現金企業なのでEV < 時価総額 → 実質PER < 通常PER
    expect(result.normal_per).not.toBeNull()
    expect(result.real_per).not.toBeNull()
    expect(result.real_per!).toBeLessThan(result.normal_per!)
  })

  it('有利子負債企業は実質的PERが通常PERより高くなる', () => {
    const withDebt: V2FinancialInput = {
      ...SHINICHI_FINANCIAL,
      cash_and_equivalents: 500_000,    // 5億円（現金少）
      securities_holdings: 0,
      long_term_loans: 10_000_000,      // 100億円の有利子負債
    }
    const result = calcRealPER(withDebt, MARKET_CAP)
    expect(result.real_per!).toBeGreaterThan(result.normal_per!)
  })

  it('純利益0またはnullはPERをnullで返す', () => {
    const noIncome: V2FinancialInput = {
      ...SHINICHI_FINANCIAL,
      net_income_forecast: 0,
      net_income_actual: null,
    }
    const result = calcRealPER(noIncome, MARKET_CAP)
    expect(result.real_per).toBeNull()
    expect(result.real_per_actual).toBeNull()
  })
})

describe('calcNOPAT', () => {
  it('デフォルト実効税率30.62%でNOPATを計算する', () => {
    const result = calcNOPAT(3_000_000)  // 30億円の営業利益
    const expected = Math.round(3_000_000 * (1 - 0.3062))
    expect(result.nopat).toBe(expected)
    expect(result.effective_tax_rate).toBe(0.3062)
  })

  it('カスタム実効税率を適用できる', () => {
    const result = calcNOPAT(3_000_000, 0.25)
    expect(result.nopat).toBe(Math.round(3_000_000 * 0.75))
  })

  it('営業利益nullはnopat nullを返す', () => {
    const result = calcNOPAT(null)
    expect(result.nopat).toBeNull()
  })
})

describe('calcV2Screening', () => {
  it('フィルタ通過判定：時価総額100億以上・PBR0.4以下', () => {
    // 時価総額110億円（千円単位）・PBR0.35
    const result = calcV2Screening(SHINICHI_FINANCIAL, MARKET_CAP, 0.35)
    expect(result.is_filter_pass).toBe(true)
  })

  it('フィルタ不通過：PBR0.5 > 0.4', () => {
    const result = calcV2Screening(SHINICHI_FINANCIAL, MARKET_CAP, 0.5)
    expect(result.is_filter_pass).toBe(false)
  })

  it('フィルタ不通過：時価総額50億（5000000千円）< 100億', () => {
    const result = calcV2Screening(SHINICHI_FINANCIAL, 5_000_000, 0.3)
    expect(result.is_filter_pass).toBe(false)
  })

  it('全指標が一括で返される', () => {
    const result = calcV2Screening(SHINICHI_FINANCIAL, MARKET_CAP, 0.35)
    expect(result.is_calculation_possible).toBe(true)
    expect(result.discount_ratio).not.toBeNull()
    expect(result.real_per).not.toBeNull()
    expect(result.nopat).not.toBeNull()
  })
})

describe('誤差±2%検証ハーネス（test_cases_v2.md用）', () => {
  function isWithin2Pct(actual: number, expected: number): boolean {
    if (expected === 0) return actual === 0
    return Math.abs(actual - expected) / Math.abs(expected) <= 0.02
  }

  it('isWithin2Pct が正しく機能する', () => {
    expect(isWithin2Pct(1.0, 1.0)).toBe(true)
    expect(isWithin2Pct(1.019, 1.0)).toBe(true)   // 1.9%差 → OK
    expect(isWithin2Pct(1.021, 1.0)).toBe(false)   // 2.1%差 → NG
  })

  // docs/test_cases_v2.md の5社データ（2026-07-03、2ソース以上でクロス検証済み）
  const TEST_CASES: Array<
    V2FinancialInput & {
      company_name: string
      market_cap: number
      discount_ratio_expected: number
      real_per_expected: number
    }
  > = [
    {
      company_name: '金下建設(1897)',
      cash_and_equivalents: 8_925_000,
      securities_holdings: 600_000,
      investment_securities: 8_378_000,
      short_term_loans: 0,
      current_long_term_loans: 0,
      current_bonds_payable: 0,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 0,
      minority_interests: 366_000,
      operating_income: 99_000,
      net_income_actual: 236_000,
      net_income_forecast: 200_000,
      market_cap: 12_600_045,
      discount_ratio_expected: 1.391822,
      real_per_expected: 15.38,
    },
    {
      company_name: '三共生興(8018)',
      cash_and_equivalents: 10_786_000,
      securities_holdings: 999_000,
      investment_securities: 38_103_000,
      short_term_loans: 3_620_000,
      current_long_term_loans: 666_000,
      current_bonds_payable: 0,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 1_570_000,
      minority_interests: 362_000,
      operating_income: 750_000,
      net_income_actual: 2_069_000,
      net_income_forecast: 2_000_000,
      market_cap: 36_800_000,
      discount_ratio_expected: 1.186685,
      real_per_expected: 15.44,
    },
    {
      company_name: '東京都競馬(9672)',
      cash_and_equivalents: 17_466_665,
      securities_holdings: 4_400_000,
      investment_securities: 2_665_683,
      short_term_loans: 16_600,
      current_long_term_loans: 1_700_000,
      current_bonds_payable: 10_000_000,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 5_750_000,
      minority_interests: 141_233,
      operating_income: 15_414_135,
      net_income_actual: 10_461_646,
      net_income_forecast: 10_792_000,
      market_cap: 134_526_451,
      discount_ratio_expected: 0.051476,
      real_per_expected: 12.06,
    },
    {
      company_name: '新日本建設(1879)',
      cash_and_equivalents: 95_824_000,
      securities_holdings: 0,
      investment_securities: 1_972_000,
      short_term_loans: 0,
      current_long_term_loans: 0,
      current_bonds_payable: 0,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 0,
      minority_interests: 0,
      operating_income: 20_405_000,
      net_income_actual: 15_224_000,
      net_income_forecast: 17_500_000,
      market_cap: 129_593_841,
      discount_ratio_expected: 0.754625,
      real_per_expected: 1.93,
    },
    {
      company_name: '岡谷鋼機(7485)',
      cash_and_equivalents: 23_467_000,
      securities_holdings: 0,
      investment_securities: 321_926_000,
      short_term_loans: 124_998_000,
      current_long_term_loans: 0,
      current_bonds_payable: 0,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 36_032_000,
      minority_interests: 21_417_000,
      operating_income: 40_457_000,
      net_income_actual: 30_506_000,
      net_income_forecast: 28_000_000,
      market_cap: 187_984_800,
      discount_ratio_expected: 0.866783,
      real_per_expected: 11.63,
    },
  ]

  it.each(TEST_CASES)('$company_name: 割安度誤差±2%以内', ({ discount_ratio_expected, real_per_expected, market_cap, company_name, ...financial }) => {
    const result = calcDiscountRatio(financial, market_cap)
    expect(isWithin2Pct(result.discount_ratio!, discount_ratio_expected)).toBe(true)
  })

  it.each(TEST_CASES)('$company_name: 実質的PER誤差±2%以内', ({ discount_ratio_expected, real_per_expected, market_cap, company_name, ...financial }) => {
    const result = calcRealPER(financial, market_cap)
    expect(isWithin2Pct(result.real_per!, real_per_expected)).toBe(true)
  })
})
