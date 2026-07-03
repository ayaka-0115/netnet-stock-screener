// v3 発掘スコアエンジン
// 5軸 × 重み付き合算。spec_v3.md 第2章準拠。

import type { CatalystType } from './keyword-classifier'

export interface HakkutsuWeights {
  a: number  // 割安
  b: number  // 下がらない
  c: number  // 育っている
  d: number  // 不人気
  e: number  // カタリスト
}

export const DEFAULT_WEIGHTS: HakkutsuWeights = { a: 30, b: 20, c: 20, d: 15, e: 15 }

export interface CatalystEvent {
  catalyst_type: NonNullable<CatalystType>
  days_ago: number
}

export interface ScoreAxisAInput {
  discount_ratio: number | null
  real_per: number | null
  discount_ratio_percentile: number  // 0-100 (全銘柄中のパーセンタイル)
}

export interface ScoreAxisBInput {
  discount_ratio: number | null
  equity_ratio: number | null         // 0-1 (例: 0.75 = 75%)
  operating_loss_periods: number      // 過去10期中の営業赤字期数
}

export interface ScoreAxisCInput {
  bps_5yr_cagr: number | null   // e.g., 0.091 = 9.1%
  eps_values: number[]          // 直近5期のEPS（古い順）
  op_margins: number[]          // 直近3期の営業利益率（古い順）
}

export interface ScoreAxisDInput {
  pbr: number | null
  price_to_52w_low: number | null  // 現在値/52週安値。1.0 = 安値圏
  decline_1y: number | null         // 1年下落率 (例: -0.25 = -25%)
}

export interface ScoreAxisEInput {
  catalyst_events: CatalystEvent[]
  shares_decreasing: boolean     // 自己株買いによる発行済株式数減少トレンド
  has_large_holder: boolean      // 直近180日以内に大量保有報告書あり
  decay_days: number             // デフォルト180
}

export interface AxisScore {
  score: number
  breakdown: Record<string, { score: number; detail: string }>
}

export interface HakkutsuScoreResult {
  total_score: number
  score_a: number
  score_b: number
  score_c: number
  score_d: number
  score_e: number
  breakdown: {
    a: AxisScore
    b: AxisScore
    c: AxisScore
    d: AxisScore
    e: AxisScore
  }
  weights: HakkutsuWeights
}

// 軸A：割安
export function scoreA(input: ScoreAxisAInput): AxisScore {
  const { discount_ratio, real_per, discount_ratio_percentile } = input

  // パーセンタイル順位ベース (0-60)
  const pct_score = discount_ratio_percentile * 0.6

  // 割安度1.0超ボーナス (+20)
  const bonus = discount_ratio !== null && discount_ratio >= 1.0 ? 20 : 0

  // 実質的PERの低さ (0-20)
  let per_score = 0
  if (real_per !== null) {
    // real_per <= 5 → 20pt, real_per = 15 → 10pt, real_per >= 30 → 0pt
    per_score = Math.max(0, Math.min(20, (30 - real_per) * 20 / 25))
  }

  const score = Math.min(100, Math.round(pct_score + bonus + per_score))

  return {
    score,
    breakdown: {
      percentile: {
        score: Math.round(pct_score),
        detail: `割安度パーセンタイル${discount_ratio_percentile.toFixed(0)}位`,
      },
      bonus: {
        score: bonus,
        detail: discount_ratio !== null
          ? `割安度${discount_ratio.toFixed(2)}${discount_ratio >= 1.0 ? '（1.0超ボーナス）' : ''}`
          : 'データなし',
      },
      real_per: {
        score: Math.round(per_score),
        detail: real_per !== null ? `実質的PER${real_per.toFixed(1)}倍` : 'データなし',
      },
    },
  }
}

// 軸B：下がらない
export function scoreB(input: ScoreAxisBInput): AxisScore {
  const { discount_ratio, equity_ratio, operating_loss_periods } = input

  // 現金性資産による下値裏付け (0-40)
  const cash_score = discount_ratio !== null
    ? Math.min(40, Math.max(0, Math.round(discount_ratio * 25)))
    : 0

  // 自己資本比率 (0-40)
  const eq_score = equity_ratio !== null
    ? Math.min(40, Math.round(equity_ratio * 40))
    : 20  // 不明時はニュートラル

  // 営業赤字回数: 0期=20, 1期=16, 2期=12, 3期=8, 4期=4, 5期以上=0 (0-20)
  const loss_score = Math.max(0, 20 - operating_loss_periods * 4)

  const score = Math.min(100, cash_score + eq_score + loss_score)

  return {
    score,
    breakdown: {
      cash_backing: {
        score: cash_score,
        detail: discount_ratio !== null
          ? `割安度${discount_ratio.toFixed(2)}（現金裏付け）`
          : 'データなし',
      },
      equity_ratio: {
        score: eq_score,
        detail: equity_ratio !== null
          ? `自己資本比率${(equity_ratio * 100).toFixed(1)}%`
          : 'データなし',
      },
      no_loss: {
        score: loss_score,
        detail: `過去${operating_loss_periods}期営業赤字`,
      },
    },
  }
}

// 軸C：育っている
export function scoreC(input: ScoreAxisCInput): AxisScore {
  const { bps_5yr_cagr, eps_values, op_margins } = input

  // BPS 5年CAGR (0-50)
  // 9%→45pt, 5%→25pt, 0%→0pt, マイナス→0pt
  const bps_score = bps_5yr_cagr !== null
    ? Math.min(50, Math.max(0, Math.round(bps_5yr_cagr * 500)))
    : 0

  // EPSトレンド (0-30)
  const eps_trend_score = calcEpsTrendScore(eps_values)

  // 営業利益率の3年トレンド (0-20)
  const margin_trend_score = calcMarginTrendScore(op_margins)

  const score = Math.min(100, bps_score + eps_trend_score + margin_trend_score)

  return {
    score,
    breakdown: {
      bps_cagr: {
        score: bps_score,
        detail: bps_5yr_cagr !== null
          ? `BPS 5年CAGR ${(bps_5yr_cagr * 100).toFixed(1)}%`
          : 'データ不足（5期未満）',
      },
      eps_trend: {
        score: eps_trend_score,
        detail: describeTrend(eps_values, 'EPS'),
      },
      margin_trend: {
        score: margin_trend_score,
        detail: describeTrend(op_margins, '営業利益率'),
      },
    },
  }
}

function calcEpsTrendScore(values: number[]): number {
  if (values.length < 2) return 0
  const ups = values.slice(1).filter((v, i) => v > values[i]).length
  const ratio = ups / (values.length - 1)
  // 全期上昇→30pt, 半分上昇→15pt, 全期下落→0pt
  return Math.round(ratio * 30)
}

function calcMarginTrendScore(values: number[]): number {
  if (values.length < 2) return 10  // データ不足→ニュートラル
  const last = values[values.length - 1]
  const first = values[0]
  const diff = last - first
  if (diff > 0.01) return 20   // 1%以上改善
  if (diff > -0.01) return 10  // 横ばい
  return 0                     // 悪化
}

function describeTrend(values: number[], label: string): string {
  if (values.length < 2) return `${label}データ不足`
  const last = values[values.length - 1]
  const first = values[0]
  const change = ((last - first) / Math.abs(first || 1)) * 100
  return `${label}${change >= 0 ? '+' : ''}${change.toFixed(1)}%（${values.length}期）`
}

// 軸D：不人気
export function scoreD(input: ScoreAxisDInput): AxisScore {
  const { pbr, price_to_52w_low, decline_1y } = input

  // PBR低さ (0-40)
  let pbr_score = 0
  if (pbr !== null) {
    if (pbr <= 0.3) pbr_score = 40
    else if (pbr <= 0.5) pbr_score = 30
    else if (pbr <= 0.8) pbr_score = 20
    else if (pbr <= 1.0) pbr_score = 10
    else pbr_score = 0
  }

  // 52週安値との距離 (0-30): 安値圏にあるほど高得点
  let low_score = 0
  if (price_to_52w_low !== null) {
    // ratio = 1.0: 安値=現在値 → 30pt
    // ratio = 1.2: 20%高い → 15pt
    // ratio >= 1.5: 50%以上高い → 0pt
    low_score = Math.max(0, Math.round((1.5 - price_to_52w_low) / 0.5 * 30))
  }

  // 1年下落率 (0-30): 大きく下落=不人気=高得点
  let decline_score = 0
  if (decline_1y !== null && decline_1y < 0) {
    // -30%以上下落 → 30pt
    // -10% → 10pt
    decline_score = Math.min(30, Math.round(Math.abs(decline_1y) * 100))
  }

  const score = Math.min(100, pbr_score + low_score + decline_score)

  return {
    score,
    breakdown: {
      pbr: {
        score: pbr_score,
        detail: pbr !== null ? `PBR${pbr.toFixed(2)}倍` : 'データなし',
      },
      near_52w_low: {
        score: low_score,
        detail: price_to_52w_low !== null
          ? `52週安値比+${((price_to_52w_low - 1) * 100).toFixed(0)}%`
          : 'データなし',
      },
      decline: {
        score: decline_score,
        detail: decline_1y !== null
          ? `1年下落率${(decline_1y * 100).toFixed(1)}%`
          : 'データなし',
      },
    },
  }
}

// 時限減衰
export function decayCatalystScore(baseScore: number, daysAgo: number, decayDays: number): number {
  if (daysAgo >= decayDays) return 0
  const factor = 1 - daysAgo / decayDays
  return Math.round(baseScore * factor)
}

// カタリスト種別ごとのベーススコア
const CATALYST_BASE_SCORES: Record<NonNullable<CatalystType>, number> = {
  buyback: 40,
  dividend_increase: 30,
  shareholder_return: 20,
  defense_abolish: 35,
}

// 軸E：カタリスト
export function scoreE(input: ScoreAxisEInput): AxisScore {
  const { catalyst_events, shares_decreasing, has_large_holder, decay_days } = input

  let event_score = 0
  const event_details: string[] = []

  // 各カタリストイベント（時限減衰あり）
  for (const ev of catalyst_events) {
    const base = CATALYST_BASE_SCORES[ev.catalyst_type]
    const decayed = decayCatalystScore(base, ev.days_ago, decay_days)
    if (decayed > 0) {
      event_score += decayed
      event_details.push(
        `${ev.catalyst_type}（${ev.days_ago}日前、${decayed}pt）`
      )
    }
  }

  // 自社株買い実績トレンド
  const shares_score = shares_decreasing ? 25 : 0

  // 大量保有報告書（直近180日以内）
  const holder_score = has_large_holder ? 30 : 0

  const score = Math.min(100, event_score + shares_score + holder_score)

  return {
    score,
    breakdown: {
      catalyst_events: {
        score: Math.min(event_score, 70),
        detail: event_details.length > 0
          ? event_details.join(' / ')
          : 'カタリストイベントなし',
      },
      shares_trend: {
        score: shares_score,
        detail: shares_decreasing ? '自己株買いによる株数減少トレンドあり' : '株数変動なし',
      },
      large_holder: {
        score: holder_score,
        detail: has_large_holder ? '大量保有報告書（直近180日以内）' : 'なし',
      },
    },
  }
}

// 総合スコア算出
export function calcHakkutsuScore(
  axisA: ScoreAxisAInput,
  axisB: ScoreAxisBInput,
  axisC: ScoreAxisCInput,
  axisD: ScoreAxisDInput,
  axisE: ScoreAxisEInput,
  weights: HakkutsuWeights = DEFAULT_WEIGHTS
): HakkutsuScoreResult {
  const a = scoreA(axisA)
  const b = scoreB(axisB)
  const c = scoreC(axisC)
  const d = scoreD(axisD)
  const e = scoreE(axisE)

  const totalWeight = weights.a + weights.b + weights.c + weights.d + weights.e
  const total_score = Math.round(
    (a.score * weights.a +
      b.score * weights.b +
      c.score * weights.c +
      d.score * weights.d +
      e.score * weights.e) /
    totalWeight
  )

  return {
    total_score,
    score_a: a.score,
    score_b: b.score,
    score_c: c.score,
    score_d: d.score,
    score_e: e.score,
    breakdown: { a, b, c, d, e },
    weights,
  }
}

// BPS 5年CAGRの算出
export function calcBps5yrCagr(bpsHistory: { fiscal_year: number; bps: number | null }[]): number | null {
  const valid = bpsHistory
    .filter((v) => v.bps !== null && v.bps > 0)
    .sort((a, b) => a.fiscal_year - b.fiscal_year)

  if (valid.length < 2) return null

  const oldest = valid[0]
  const newest = valid[valid.length - 1]
  const years = newest.fiscal_year - oldest.fiscal_year

  if (years <= 0) return null

  const cagr = Math.pow(newest.bps! / oldest.bps!, 1 / years) - 1
  return cagr
}

// 発行済株式数の減少トレンド判定（最新3期で一貫して減少）
export function detectSharesDecreasing(
  history: { fiscal_year: number; shares: number | null }[]
): boolean {
  const valid = history
    .filter((v) => v.shares !== null && v.shares > 0)
    .sort((a, b) => a.fiscal_year - b.fiscal_year)
    .slice(-4)  // 直近4期

  if (valid.length < 3) return false

  for (let i = 1; i < valid.length; i++) {
    if (valid[i].shares! >= valid[i - 1].shares!) return false
  }
  return true
}
