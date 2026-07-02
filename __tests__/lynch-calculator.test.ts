import {
  calcTargetPrice,
  buildLynchChartData,
  generateLog2Ticks,
  toLog2,
  fromLog2,
} from '@/lib/lynch/calculator'
import type { AnnualFinancial, MonthlyPrice } from '@/lib/lynch/types'
import { DEFAULT_LINE_SETTINGS } from '@/lib/lynch/types'

const SAMPLE_ANNUAL: AnnualFinancial = {
  fiscal_year: 2024,
  period_end: '2024-03-31',
  operating_income: 3_000_000,
  net_sales: 30_000_000,
  net_income: 2_000_000,
  equity_per_share: 1200,
  earnings_per_share: 200,
  dividend_per_share: 40,
  nopat: 2_082_000,
  effective_tax_rate: 0.3062,
  shares_outstanding: 10_000_000,
  cash_and_equivalents: 5_000_000,
}

const SAMPLE_PRICES: MonthlyPrice[] = [
  { date: '2024-01-31', close_price: 1800, market_cap: 18_000_000 },
  { date: '2024-06-28', close_price: 2000, market_cap: 20_000_000 },
]

describe('対数2スケール変換', () => {
  it('toLog2/fromLog2が逆変換になっている', () => {
    const original = 1024
    const log2 = toLog2(original)
    const restored = fromLog2(log2)
    expect(restored).toBeCloseTo(original, 5)
  })

  it('2の冪乗は整数のlog2値になる', () => {
    expect(toLog2(64)).toBeCloseTo(6, 10)
    expect(toLog2(1024)).toBeCloseTo(10, 10)
  })

  it('0以下はtoLog2で0を返す', () => {
    expect(toLog2(0)).toBe(0)
    expect(toLog2(-1)).toBe(0)
  })
})

describe('generateLog2Ticks', () => {
  it('指定範囲内の2の冪乗を返す', () => {
    const ticks = generateLog2Ticks(100, 4000)
    expect(ticks).toContain(128)
    expect(ticks).toContain(256)
    expect(ticks).toContain(512)
    expect(ticks).toContain(1024)
    expect(ticks).toContain(2048)
    expect(ticks).toContain(4096)
  })

  it('0以下の入力は空配列を返す', () => {
    expect(generateLog2Ticks(0, 1000)).toEqual([])
  })
})

describe('calcTargetPrice', () => {
  const settings = {
    ...DEFAULT_LINE_SETTINGS,
    per: { enabled: true, low: 10, avg: 15, high: 25 },
    pbr: { enabled: true, low: 0.8, avg: 1.2, high: 2.0 },
  }

  it('目標株価 = EPS × PER平均倍率', () => {
    const result = calcTargetPrice([SAMPLE_ANNUAL], [], settings, 'per', 'avg', 3)
    // EPS=200 × PER平均15 = 3000
    expect(result.targetPrice).toBe(3000)
  })

  it('買いライン = 目標株価 × 0.66（本書仕様）', () => {
    const result = calcTargetPrice([SAMPLE_ANNUAL], [], settings, 'per', 'avg', 3)
    expect(result.buyLine).toBe(Math.round(3000 * 0.66))  // 1980
  })

  it('売りライン = 目標株価 ÷ 1.5（本書仕様）', () => {
    const result = calcTargetPrice([SAMPLE_ANNUAL], [], settings, 'per', 'avg', 3)
    expect(result.sellLine).toBe(Math.round(3000 / 1.5))  // 2000
  })

  it('PBR倍率でも計算できる', () => {
    const result = calcTargetPrice([SAMPLE_ANNUAL], [], settings, 'pbr', 'avg', 3)
    // BPS=1200 × PBR平均1.2 = 1440
    expect(result.targetPrice).toBe(1440)
  })

  it('データなしの場合はすべてnullを返す', () => {
    const result = calcTargetPrice([], [], settings, 'per', 'avg', 3)
    expect(result.targetPrice).toBeNull()
    expect(result.buyLine).toBeNull()
    expect(result.sellLine).toBeNull()
  })

  it('倍率未設定（null）の場合はnullを返す', () => {
    const noAvg = { ...settings, per: { enabled: true, low: 10, avg: null, high: 25 } }
    const result = calcTargetPrice([SAMPLE_ANNUAL], [], noAvg, 'per', 'avg', 3)
    expect(result.targetPrice).toBeNull()
  })
})

describe('buildLynchChartData', () => {
  it('月次株価ポイントが含まれる', () => {
    const settings = {
      ...DEFAULT_LINE_SETTINGS,
      per: { enabled: true, low: null, avg: 15, high: null },
    }
    const points = buildLynchChartData([SAMPLE_ANNUAL], SAMPLE_PRICES, settings)
    const pricePoints = points.filter((p) => p.price !== undefined)
    expect(pricePoints.length).toBe(2)
    expect(pricePoints[0].price).toBe(1800)
  })

  it('PERラインが計算される', () => {
    const settings = {
      ...DEFAULT_LINE_SETTINGS,
      per: { enabled: true, low: null, avg: 15, high: null },
    }
    const points = buildLynchChartData([SAMPLE_ANNUAL], SAMPLE_PRICES, settings)
    const withPer = points.filter((p) => p.per_avg !== undefined)
    expect(withPer.length).toBeGreaterThan(0)
    // EPS=200 × 15 = 3000
    expect(withPer[0].per_avg).toBeCloseTo(3000, 0)
  })

  it('データなしは空配列を返す', () => {
    const points = buildLynchChartData([], [], DEFAULT_LINE_SETTINGS)
    expect(points).toHaveLength(0)
  })
})
