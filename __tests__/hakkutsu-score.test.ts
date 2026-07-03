import {
  scoreA,
  scoreB,
  scoreC,
  scoreD,
  scoreE,
  calcHakkutsuScore,
  decayCatalystScore,
  calcBps5yrCagr,
  detectSharesDecreasing,
  DEFAULT_WEIGHTS,
  type ScoreAxisAInput,
  type ScoreAxisBInput,
  type ScoreAxisCInput,
  type ScoreAxisDInput,
  type ScoreAxisEInput,
} from '@/lib/hakkutsu/score-engine'
import { classifyDisclosure } from '@/lib/hakkutsu/keyword-classifier'

// ---- キーワード分類 ----

describe('classifyDisclosure', () => {
  it('自己株式取得を buyback に分類する', () => {
    expect(classifyDisclosure('自己株式取得に関するお知らせ')).toBe('buyback')
  })
  it('増配を dividend_increase に分類する', () => {
    expect(classifyDisclosure('配当予想の修正（増配）に関するお知らせ')).toBe('dividend_increase')
  })
  it('買収防衛策廃止を defense_abolish に分類する', () => {
    expect(classifyDisclosure('買収防衛策の廃止に関するお知らせ')).toBe('defense_abolish')
  })
  it('株主還元方針を shareholder_return に分類する', () => {
    expect(classifyDisclosure('資本コスト・株価を意識した経営について')).toBe('shareholder_return')
  })
  it('関係ないタイトルは null を返す', () => {
    expect(classifyDisclosure('第3四半期決算短信の発表')).toBeNull()
  })
})

// ---- 時限減衰 ----

describe('decayCatalystScore', () => {
  it('0日後はフルスコア', () => {
    expect(decayCatalystScore(40, 0, 180)).toBe(40)
  })
  it('90日後は半分', () => {
    expect(decayCatalystScore(40, 90, 180)).toBe(20)
  })
  it('180日以上は0', () => {
    expect(decayCatalystScore(40, 180, 180)).toBe(0)
    expect(decayCatalystScore(40, 200, 180)).toBe(0)
  })
})

// ---- BPS 5年CAGR ----

describe('calcBps5yrCagr', () => {
  it('5年で2倍なら約14.87%のCAGR', () => {
    const history = [
      { fiscal_year: 2019, bps: 1000 },
      { fiscal_year: 2020, bps: 1100 },
      { fiscal_year: 2021, bps: 1250 },
      { fiscal_year: 2022, bps: 1450 },
      { fiscal_year: 2023, bps: 1700 },
      { fiscal_year: 2024, bps: 2000 },
    ]
    const cagr = calcBps5yrCagr(history)
    expect(cagr).not.toBeNull()
    expect(cagr!).toBeCloseTo(0.1487, 2)
  })

  it('データ1件以下はnullを返す', () => {
    expect(calcBps5yrCagr([{ fiscal_year: 2024, bps: 1000 }])).toBeNull()
    expect(calcBps5yrCagr([])).toBeNull()
  })

  it('BPS0またはnullを含む期はスキップ', () => {
    const history = [
      { fiscal_year: 2019, bps: 1000 },
      { fiscal_year: 2020, bps: null },
      { fiscal_year: 2021, bps: 1210 },
    ]
    const cagr = calcBps5yrCagr(history)
    expect(cagr).not.toBeNull()
    // 1000→1210 in 2 years = 10% CAGR
    expect(cagr!).toBeCloseTo(0.1, 2)
  })
})

// ---- 発行済株式数の減少トレンド ----

describe('detectSharesDecreasing', () => {
  it('3期連続減少はtrueを返す', () => {
    const history = [
      { fiscal_year: 2021, shares: 10_000_000 },
      { fiscal_year: 2022, shares: 9_800_000 },
      { fiscal_year: 2023, shares: 9_600_000 },
      { fiscal_year: 2024, shares: 9_400_000 },
    ]
    expect(detectSharesDecreasing(history)).toBe(true)
  })

  it('途中で増加があればfalseを返す', () => {
    const history = [
      { fiscal_year: 2021, shares: 10_000_000 },
      { fiscal_year: 2022, shares: 9_800_000 },
      { fiscal_year: 2023, shares: 10_100_000 },  // 増加
      { fiscal_year: 2024, shares: 9_900_000 },
    ]
    expect(detectSharesDecreasing(history)).toBe(false)
  })

  it('データが3期未満はfalseを返す', () => {
    expect(detectSharesDecreasing([{ fiscal_year: 2024, shares: 1000 }])).toBe(false)
    expect(detectSharesDecreasing([])).toBe(false)
  })
})

// ---- 軸A：割安 ----

describe('scoreA', () => {
  it('高パーセンタイル・割安度1.0超・低PERで高スコア', () => {
    const input: ScoreAxisAInput = {
      discount_ratio: 1.5,
      real_per: 5,
      discount_ratio_percentile: 90,
    }
    const result = scoreA(input)
    expect(result.score).toBeGreaterThan(70)
  })

  it('割安度1.0未満はボーナスなし', () => {
    const withBonus: ScoreAxisAInput = { discount_ratio: 1.5, real_per: 10, discount_ratio_percentile: 50 }
    const noBonus: ScoreAxisAInput = { discount_ratio: 0.5, real_per: 10, discount_ratio_percentile: 50 }
    expect(scoreA(withBonus).score).toBeGreaterThan(scoreA(noBonus).score)
  })

  it('スコアは0〜100の範囲内', () => {
    const result = scoreA({ discount_ratio: 5.0, real_per: 1, discount_ratio_percentile: 100 })
    expect(result.score).toBeGreaterThanOrEqual(0)
    expect(result.score).toBeLessThanOrEqual(100)
  })
})

// ---- 軸B：下がらない ----

describe('scoreB', () => {
  it('無借金・高自己資本比率・赤字ゼロで高スコア', () => {
    const input: ScoreAxisBInput = {
      discount_ratio: 2.0,
      equity_ratio: 0.8,
      operating_loss_periods: 0,
    }
    const result = scoreB(input)
    expect(result.score).toBeGreaterThan(70)
  })

  it('多数の赤字期はスコアを下げる', () => {
    const noLoss: ScoreAxisBInput = { discount_ratio: 1.0, equity_ratio: 0.5, operating_loss_periods: 0 }
    const manyLoss: ScoreAxisBInput = { discount_ratio: 1.0, equity_ratio: 0.5, operating_loss_periods: 5 }
    expect(scoreB(noLoss).score).toBeGreaterThan(scoreB(manyLoss).score)
  })

  it('スコアは0〜100の範囲内', () => {
    const result = scoreB({ discount_ratio: 0, equity_ratio: 0, operating_loss_periods: 10 })
    expect(result.score).toBeGreaterThanOrEqual(0)
    expect(result.score).toBeLessThanOrEqual(100)
  })
})

// ---- 軸C：育っている ----

describe('scoreC', () => {
  it('BPS高成長・EPS上昇・利益率改善でスコア高い', () => {
    const input: ScoreAxisCInput = {
      bps_5yr_cagr: 0.10,          // 10%
      eps_values: [100, 110, 120, 130, 140],  // 右肩上がり
      op_margins: [0.08, 0.10, 0.12],          // 改善
    }
    const result = scoreC(input)
    expect(result.score).toBeGreaterThan(70)
  })

  it('BPS成長なしはスコア低い', () => {
    const good: ScoreAxisCInput = {
      bps_5yr_cagr: 0.09,
      eps_values: [100, 105, 110],
      op_margins: [0.1, 0.12],
    }
    const bad: ScoreAxisCInput = {
      bps_5yr_cagr: 0.0,
      eps_values: [100, 90, 80],    // 下落
      op_margins: [0.1, 0.05],      // 悪化
    }
    expect(scoreC(good).score).toBeGreaterThan(scoreC(bad).score)
  })
})

// ---- 軸D：不人気 ----

describe('scoreD', () => {
  it('低PBR・52週安値圏・大幅下落で高スコア', () => {
    const input: ScoreAxisDInput = {
      pbr: 0.25,
      price_to_52w_low: 1.02,  // ほぼ安値圏
      decline_1y: -0.35,        // 35%下落
    }
    const result = scoreD(input)
    expect(result.score).toBeGreaterThan(60)
  })

  it('PBR1.0超はPBRスコア0', () => {
    const high: ScoreAxisDInput = { pbr: 1.5, price_to_52w_low: null, decline_1y: null }
    expect(scoreD(high).breakdown.pbr.score).toBe(0)
  })

  it('スコアは0〜100の範囲内', () => {
    const result = scoreD({ pbr: 0.1, price_to_52w_low: 1.0, decline_1y: -0.5 })
    expect(result.score).toBeGreaterThanOrEqual(0)
    expect(result.score).toBeLessThanOrEqual(100)
  })
})

// ---- 軸E：カタリスト ----

describe('scoreE', () => {
  it('直近の自社株買いで高スコア', () => {
    const input: ScoreAxisEInput = {
      catalyst_events: [{ catalyst_type: 'buyback', days_ago: 10 }],
      shares_decreasing: true,
      has_large_holder: false,
      decay_days: 180,
    }
    const result = scoreE(input)
    expect(result.score).toBeGreaterThan(40)
  })

  it('カタリストなしはスコア0', () => {
    const input: ScoreAxisEInput = {
      catalyst_events: [],
      shares_decreasing: false,
      has_large_holder: false,
      decay_days: 180,
    }
    expect(scoreE(input).score).toBe(0)
  })

  it('大量保有報告書はスコアを加算する', () => {
    const noHolder: ScoreAxisEInput = { catalyst_events: [], shares_decreasing: false, has_large_holder: false, decay_days: 180 }
    const withHolder: ScoreAxisEInput = { ...noHolder, has_large_holder: true }
    expect(scoreE(withHolder).score).toBeGreaterThan(scoreE(noHolder).score)
  })

  it('スコアは0〜100の範囲内', () => {
    const input: ScoreAxisEInput = {
      catalyst_events: [
        { catalyst_type: 'buyback', days_ago: 0 },
        { catalyst_type: 'dividend_increase', days_ago: 5 },
        { catalyst_type: 'defense_abolish', days_ago: 10 },
      ],
      shares_decreasing: true,
      has_large_holder: true,
      decay_days: 180,
    }
    const result = scoreE(input)
    expect(result.score).toBeGreaterThanOrEqual(0)
    expect(result.score).toBeLessThanOrEqual(100)
  })
})

// ---- 総合スコア ----

describe('calcHakkutsuScore', () => {
  const fullInput = {
    axisA: { discount_ratio: 1.5, real_per: 5, discount_ratio_percentile: 90 } as ScoreAxisAInput,
    axisB: { discount_ratio: 1.5, equity_ratio: 0.75, operating_loss_periods: 0 } as ScoreAxisBInput,
    axisC: {
      bps_5yr_cagr: 0.091,
      eps_values: [100, 110, 120, 130, 140],
      op_margins: [0.08, 0.1, 0.12],
    } as ScoreAxisCInput,
    axisD: { pbr: 0.3, price_to_52w_low: 1.05, decline_1y: -0.2 } as ScoreAxisDInput,
    axisE: {
      catalyst_events: [{ catalyst_type: 'buyback' as const, days_ago: 30 }],
      shares_decreasing: true,
      has_large_holder: false,
      decay_days: 180,
    } as ScoreAxisEInput,
  }

  it('5軸全部高得点なら総合スコアが高い', () => {
    const { axisA, axisB, axisC, axisD, axisE } = fullInput
    const result = calcHakkutsuScore(axisA, axisB, axisC, axisD, axisE)
    expect(result.total_score).toBeGreaterThan(60)
  })

  it('デフォルト重みの合計が正しく適用される', () => {
    const { axisA, axisB, axisC, axisD, axisE } = fullInput
    const result = calcHakkutsuScore(axisA, axisB, axisC, axisD, axisE)
    expect(result.weights).toEqual(DEFAULT_WEIGHTS)
    // 手計算検証
    const expected = Math.round(
      (result.score_a * 30 + result.score_b * 20 + result.score_c * 20 +
       result.score_d * 15 + result.score_e * 15) / 100
    )
    expect(result.total_score).toBe(expected)
  })

  it('全軸スコアが0〜100の範囲内', () => {
    const { axisA, axisB, axisC, axisD, axisE } = fullInput
    const result = calcHakkutsuScore(axisA, axisB, axisC, axisD, axisE)
    expect(result.score_a).toBeGreaterThanOrEqual(0)
    expect(result.score_a).toBeLessThanOrEqual(100)
    expect(result.score_b).toBeGreaterThanOrEqual(0)
    expect(result.score_b).toBeLessThanOrEqual(100)
    expect(result.score_c).toBeGreaterThanOrEqual(0)
    expect(result.score_c).toBeLessThanOrEqual(100)
    expect(result.score_d).toBeGreaterThanOrEqual(0)
    expect(result.score_d).toBeLessThanOrEqual(100)
    expect(result.score_e).toBeGreaterThanOrEqual(0)
    expect(result.score_e).toBeLessThanOrEqual(100)
    expect(result.total_score).toBeGreaterThanOrEqual(0)
    expect(result.total_score).toBeLessThanOrEqual(100)
  })

  it('カスタム重みが正しく反映される', () => {
    const { axisA, axisB, axisC, axisD, axisE } = fullInput
    const customWeights = { a: 50, b: 20, c: 10, d: 10, e: 10 }
    const result = calcHakkutsuScore(axisA, axisB, axisC, axisD, axisE, customWeights)
    expect(result.weights).toEqual(customWeights)
  })
})
