import { calcNcav, calcNetNetIndex, calcScreening, PRESETS } from '@/lib/screening/calculator'

const BASE_FINANCIAL = {
  cash_and_equivalents: 10_000_000, // 1000万円（千円単位）
  trade_receivables: 8_000_000,
  inventories: 6_000_000,
  other_current_assets: 2_000_000,
  investment_securities: 4_000_000,
  total_liabilities: 15_000_000,
}

describe('calcNcav', () => {
  it('シケモク流掛け目でNCAVを正しく計算する', () => {
    const params = PRESETS.shikemoku
    const { ncav, breakdown, reason } = calcNcav(BASE_FINANCIAL, params)

    // 期待値:
    // 現預金: 10,000,000 × 1.0 = 10,000,000
    // 売掛: 8,000,000 × 0.85 = 6,800,000
    // 棚卸: 6,000,000 × 0.5 = 3,000,000
    // その他流動: 2,000,000 × 0.5 = 1,000,000
    // 投資有価証券: 4,000,000 × 1.0 = 4,000,000
    // 合計流動: 24,800,000
    // NCAV = 24,800,000 - 15,000,000 = 9,800,000
    expect(ncav).toBe(9_800_000)
    expect(breakdown.cash_adjusted).toBe(10_000_000)
    expect(breakdown.receivables_adjusted).toBe(6_800_000)
    expect(breakdown.inventories_adjusted).toBe(3_000_000)
    expect(breakdown.other_current_adjusted).toBe(1_000_000)
    expect(breakdown.investment_securities_adjusted).toBe(4_000_000)
    expect(reason).toBeNull()
  })

  it('グレアム流掛け目でNCAVを計算する', () => {
    const params = PRESETS.graham
    const { ncav } = calcNcav(BASE_FINANCIAL, params)

    // 現預金: 10,000,000 × 1.0 = 10,000,000
    // 売掛: 8,000,000 × 0.75 = 6,000,000
    // 棚卸: 6,000,000 × 0.5 = 3,000,000
    // その他流動: 2,000,000 × 0.5 = 1,000,000
    // 投資有価証券: 4,000,000 × 0.75 = 3,000,000
    // NCAV = 23,000,000 - 15,000,000 = 8,000,000
    expect(ncav).toBe(8_000_000)
  })

  it('総負債がnullの場合はNCАVがnullになる', () => {
    const { ncav, reason } = calcNcav(
      { ...BASE_FINANCIAL, total_liabilities: null },
      PRESETS.shikemoku
    )
    expect(ncav).toBeNull()
    expect(reason).toContain('総負債')
  })

  it('流動資産が全てnullの場合はNCАVがnullになる', () => {
    const { ncav, reason } = calcNcav(
      {
        cash_and_equivalents: null,
        trade_receivables: null,
        inventories: null,
        other_current_assets: 1_000_000,
        investment_securities: null,
        total_liabilities: 5_000_000,
      },
      PRESETS.shikemoku
    )
    expect(ncav).toBeNull()
    expect(reason).toContain('流動資産')
  })

  it('一部項目がnullでも計算可能（nullは0として扱う）', () => {
    const { ncav } = calcNcav(
      {
        cash_and_equivalents: 10_000_000,
        trade_receivables: null,
        inventories: null,
        other_current_assets: null,
        investment_securities: null,
        total_liabilities: 5_000_000,
      },
      PRESETS.shikemoku
    )
    expect(ncav).toBe(5_000_000) // 10,000,000 - 5,000,000
  })
})

describe('calcNetNetIndex', () => {
  it('時価総額がNCAVの0.6倍ならインデックスは0.6', () => {
    const index = calcNetNetIndex(5_880_000, 9_800_000)
    expect(index).toBeCloseTo(0.6, 4)
  })

  it('NCAVが0以下なら null を返す', () => {
    expect(calcNetNetIndex(1_000_000, 0)).toBeNull()
    expect(calcNetNetIndex(1_000_000, -1)).toBeNull()
  })
})

describe('calcScreening', () => {
  it('ネットネット株（指数<1）を正しく判定する', () => {
    const result = calcScreening(BASE_FINANCIAL, 5_000_000, PRESETS.shikemoku)

    expect(result.is_calculation_possible).toBe(true)
    expect(result.net_current_asset_value).toBe(9_800_000)
    expect(result.net_net_index).toBeCloseTo(5_000_000 / 9_800_000, 4)
    expect(result.is_net_net).toBe(true)
  })

  it('ネットネット株でない（指数>=1）場合', () => {
    const result = calcScreening(BASE_FINANCIAL, 20_000_000, PRESETS.shikemoku)

    expect(result.is_net_net).toBe(false)
    expect(result.net_net_index).toBeGreaterThan(1)
  })

  it('時価総額がnullなら算出不能', () => {
    const result = calcScreening(BASE_FINANCIAL, null, PRESETS.shikemoku)

    expect(result.is_calculation_possible).toBe(false)
    expect(result.calculation_impossible_reason).toContain('時価総額')
  })

  it('NCАVがマイナスなら net_net_index は null', () => {
    const negativeNcav = {
      ...BASE_FINANCIAL,
      total_liabilities: 50_000_000, // 負債が大きくNCAV<0
    }
    const result = calcScreening(negativeNcav, 5_000_000, PRESETS.shikemoku)

    expect(result.net_net_index).toBeNull()
    expect(result.is_net_net).toBe(false)
  })
})

describe('誤差±2%検証ヘルパー', () => {
  it('NCAV計算の誤差が±2%以内であることを確認する関数', () => {
    // 手計算値との照合用
    function isWithinTolerance(actual: number, expected: number, tolerancePct = 0.02): boolean {
      return Math.abs(actual - expected) / Math.abs(expected) <= tolerancePct
    }

    const { ncav } = calcNcav(BASE_FINANCIAL, PRESETS.shikemoku)
    expect(isWithinTolerance(ncav!, 9_800_000)).toBe(true)
    // 2%超の誤差
    expect(isWithinTolerance(ncav!, 9_000_000)).toBe(false)
  })
})
