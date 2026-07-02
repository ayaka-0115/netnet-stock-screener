// リンチ・チャート計算ロジック

import type {
  AnnualFinancial,
  MonthlyPrice,
  LineSettings,
  LynchChartPoint,
  LineType,
  LineLevel,
  ForecastEntry,
  TargetPriceResult,
} from './types'

// 各年のライン株価換算値を計算
// ラインは「1株当たり指標 × 倍率」で株価換算
function calcLineValuePerShare(
  annual: AnnualFinancial,
  lineType: LineType,
  multiplier: number
): number | null {
  switch (lineType) {
    case 'per':
      if (annual.earnings_per_share === null || annual.earnings_per_share <= 0) return null
      return annual.earnings_per_share * multiplier
    case 'pbr':
      if (annual.equity_per_share === null || annual.equity_per_share <= 0) return null
      return annual.equity_per_share * multiplier
    case 'nopat': {
      // NOPAT倍率: NOPAT ÷ 発行済株数 × 倍率
      if (annual.nopat === null || annual.shares_outstanding === null || annual.shares_outstanding <= 0) return null
      const nopatPerShare = (annual.nopat * 1000) / annual.shares_outstanding // 千円→円換算
      return nopatPerShare * multiplier
    }
    case 'psr': {
      // PSR: 売上高 ÷ 発行済株数 × 倍率
      if (annual.net_sales === null || annual.shares_outstanding === null || annual.shares_outstanding <= 0) return null
      const salesPerShare = (annual.net_sales * 1000) / annual.shares_outstanding
      return salesPerShare * multiplier
    }
    case 'dividend': {
      // 配当利回り逆数: 配当 ÷ 利回り = 配当 × (1/利回り倍率)
      // multiplierを利回り（%）として扱い: 株価 = 配当 / (利回り/100)
      if (annual.dividend_per_share === null || annual.dividend_per_share <= 0 || multiplier <= 0) return null
      return annual.dividend_per_share / (multiplier / 100)
    }
    case 'cash': {
      // 現預金 ÷ 発行済株数 × 倍率
      if (annual.cash_and_equivalents === null || annual.shares_outstanding === null || annual.shares_outstanding <= 0) return null
      const cashPerShare = (annual.cash_and_equivalents * 1000) / annual.shares_outstanding
      return cashPerShare * multiplier
    }
    default:
      return null
  }
}

// 倍率の自動算出（過去の株価を使った回帰）
// 仕様：下限=下値タッチ点の中央値、平均=期間平均、上限=平均÷下限×平均（本書148ページ式）
export function calcAutoMultipliers(
  annuals: AnnualFinancial[],
  prices: MonthlyPrice[],
  lineType: LineType
): { low: number; avg: number; high: number } | null {
  if (annuals.length === 0 || prices.length === 0) return null

  // 各月の株価に対して対応する年の指標値を求め、暗示的な倍率を算出
  const impliedMultipliers: number[] = []

  for (const price of prices) {
    const priceYear = parseInt(price.date.slice(0, 4))
    const priceMonth = parseInt(price.date.slice(5, 7))

    // 対応する決算年（3月末決算の場合、4月以降の価格は当年度の決算を使う）
    // 簡易: 直近の fiscal_year の annual を使用
    const annual = annuals
      .filter((a) => {
        const periodEnd = new Date(a.period_end)
        const periodDate = periodEnd.getTime()
        const priceDate = new Date(price.date).getTime()
        return periodDate <= priceDate
      })
      .sort((a, b) => b.fiscal_year - a.fiscal_year)[0]

    if (!annual) continue

    let indicatorVal: number | null = null
    switch (lineType) {
      case 'per':
        indicatorVal = annual.earnings_per_share
        break
      case 'pbr':
        indicatorVal = annual.equity_per_share
        break
      case 'nopat':
        if (annual.nopat && annual.shares_outstanding) {
          indicatorVal = (annual.nopat * 1000) / annual.shares_outstanding
        }
        break
      case 'psr':
        if (annual.net_sales && annual.shares_outstanding) {
          indicatorVal = (annual.net_sales * 1000) / annual.shares_outstanding
        }
        break
      case 'dividend':
        // dividend: implied yield = dividend / price
        if (annual.dividend_per_share && price.close_price > 0) {
          const yieldPct = (annual.dividend_per_share / price.close_price) * 100
          if (yieldPct > 0) impliedMultipliers.push(yieldPct)
        }
        continue
      case 'cash':
        if (annual.cash_and_equivalents && annual.shares_outstanding) {
          indicatorVal = (annual.cash_and_equivalents * 1000) / annual.shares_outstanding
        }
        break
    }

    if (indicatorVal !== null && indicatorVal > 0) {
      const implied = price.close_price / indicatorVal
      if (implied > 0 && isFinite(implied)) {
        impliedMultipliers.push(implied)
      }
    }
  }

  if (impliedMultipliers.length < 3) return null

  impliedMultipliers.sort((a, b) => a - b)
  const low = impliedMultipliers[Math.floor(impliedMultipliers.length * 0.25)]  // 下位25%中央値
  const avg = impliedMultipliers.reduce((s, v) => s + v, 0) / impliedMultipliers.length
  const high = avg * avg / low  // 本書148ページ式

  return {
    low: Math.round(low * 100) / 100,
    avg: Math.round(avg * 100) / 100,
    high: Math.round(high * 100) / 100,
  }
}

// リンチ・チャート描画用ポイントの生成
export function buildLynchChartData(
  annuals: AnnualFinancial[],
  prices: MonthlyPrice[],
  settings: LineSettings,
  forecasts?: ForecastEntry[]
): LynchChartPoint[] {
  if (prices.length === 0 && annuals.length === 0) return []

  // 年次データのマップ（period_end → annual）
  const annualByYear = new Map(annuals.map((a) => [a.fiscal_year, a]))

  // 予想データのマップ
  const forecastByYear = new Map((forecasts ?? []).map((f) => [f.year, f]))

  // 時間軸の範囲：月次株価の範囲を基準にする
  const allDates: string[] = prices.map((p) => p.date)

  // 未来延長：予想データがあれば最終株価日の翌年まで延長
  if (forecasts && forecasts.length > 0) {
    const lastPriceYear = prices.length > 0
      ? parseInt(prices[prices.length - 1].date.slice(0, 4))
      : new Date().getFullYear()
    for (const fc of forecasts) {
      if (fc.year > lastPriceYear) {
        allDates.push(`${fc.year}-03-31`)
      }
    }
  }

  const points: LynchChartPoint[] = []

  // 月次ポイントを生成（株価データ範囲）
  const priceMap = new Map(prices.map((p) => [p.date, p.close_price]))

  for (const date of allDates) {
    const ts = new Date(date).getTime()
    const priceYear = parseInt(date.slice(0, 4))

    // この日付に対応する年次データを探す（直近の決算）
    let annual: AnnualFinancial | undefined
    for (let y = priceYear; y >= priceYear - 2; y--) {
      if (annualByYear.has(y)) { annual = annualByYear.get(y)!; break }
    }

    // 予想データがあれば優先して使用
    const forecast = forecastByYear.get(priceYear)
    const effectiveAnnual: AnnualFinancial | null = annual
      ? {
          ...annual,
          earnings_per_share: forecast?.eps ?? annual.earnings_per_share,
          equity_per_share: forecast?.bps ?? annual.equity_per_share,
        }
      : null

    const point: LynchChartPoint = {
      timestamp: ts,
      dateLabel: date.slice(0, 7),
    }

    // 月次株価
    const closePrice = priceMap.get(date)
    if (closePrice !== undefined) {
      point.price = closePrice
    }

    if (effectiveAnnual) {
      // PERライン
      if (settings.per.enabled) {
        if (settings.per.low !== null) point.per_low = calcLineValuePerShare(effectiveAnnual, 'per', settings.per.low)!
        if (settings.per.avg !== null) point.per_avg = calcLineValuePerShare(effectiveAnnual, 'per', settings.per.avg)!
        if (settings.per.high !== null) point.per_high = calcLineValuePerShare(effectiveAnnual, 'per', settings.per.high)!
      }
      // PBRライン
      if (settings.pbr.enabled) {
        if (settings.pbr.low !== null) point.pbr_low = calcLineValuePerShare(effectiveAnnual, 'pbr', settings.pbr.low)!
        if (settings.pbr.avg !== null) point.pbr_avg = calcLineValuePerShare(effectiveAnnual, 'pbr', settings.pbr.avg)!
        if (settings.pbr.high !== null) point.pbr_high = calcLineValuePerShare(effectiveAnnual, 'pbr', settings.pbr.high)!
      }
      // NOPATライン
      if (settings.nopat.enabled) {
        if (settings.nopat.low !== null) point.nopat_low = calcLineValuePerShare(effectiveAnnual, 'nopat', settings.nopat.low)!
        if (settings.nopat.avg !== null) point.nopat_avg = calcLineValuePerShare(effectiveAnnual, 'nopat', settings.nopat.avg)!
        if (settings.nopat.high !== null) point.nopat_high = calcLineValuePerShare(effectiveAnnual, 'nopat', settings.nopat.high)!
      }
      // PSRライン
      if (settings.psr.enabled) {
        if (settings.psr.low !== null) point.psr_low = calcLineValuePerShare(effectiveAnnual, 'psr', settings.psr.low)!
        if (settings.psr.avg !== null) point.psr_avg = calcLineValuePerShare(effectiveAnnual, 'psr', settings.psr.avg)!
        if (settings.psr.high !== null) point.psr_high = calcLineValuePerShare(effectiveAnnual, 'psr', settings.psr.high)!
      }
      // 配当ライン
      if (settings.dividend.enabled) {
        if (settings.dividend.low !== null) point.dividend_low = calcLineValuePerShare(effectiveAnnual, 'dividend', settings.dividend.low)!
        if (settings.dividend.avg !== null) point.dividend_avg = calcLineValuePerShare(effectiveAnnual, 'dividend', settings.dividend.avg)!
        if (settings.dividend.high !== null) point.dividend_high = calcLineValuePerShare(effectiveAnnual, 'dividend', settings.dividend.high)!
      }
      // 現預金ライン
      if (settings.cash.enabled) {
        point.cash_line = calcLineValuePerShare(effectiveAnnual, 'cash', settings.cash.multiplier)!
      }
    }

    points.push(point)
  }

  return points.sort((a, b) => a.timestamp - b.timestamp)
}

// 目標株価・買いライン・売りラインの計算
// 買いライン = 目標株価 × 0.66（本書仕様）
// 売りライン = 目標株価 ÷ 1.5（本書仕様）
export function calcTargetPrice(
  annuals: AnnualFinancial[],
  forecasts: ForecastEntry[],
  settings: LineSettings,
  targetLineType: LineType,
  targetLineLevel: LineLevel,
  targetYears: number  // 何年後の予想ラインを目標とするか
): TargetPriceResult {
  const currentYear = new Date().getFullYear()
  const targetYear = currentYear + targetYears

  // 対象年のライン値を取得
  const effectiveAnnuals = [...annuals]
  const forecastMap = new Map(forecasts.map((f) => [f.year, f]))

  // 目標年のデータ（予想 or 直近実績）
  let targetAnnual: AnnualFinancial | null = null
  const baseForecast = forecastMap.get(targetYear)

  if (baseForecast) {
    const lastActual = effectiveAnnuals.sort((a, b) => b.fiscal_year - a.fiscal_year)[0]
    if (lastActual) {
      targetAnnual = {
        ...lastActual,
        fiscal_year: targetYear,
        period_end: `${targetYear}-03-31`,
        earnings_per_share: baseForecast.eps ?? lastActual.earnings_per_share,
        equity_per_share: baseForecast.bps ?? lastActual.equity_per_share,
      }
    }
  } else {
    // 予想なし: 直近実績を使用
    targetAnnual = effectiveAnnuals.sort((a, b) => b.fiscal_year - a.fiscal_year)[0] ?? null
  }

  if (!targetAnnual) {
    return { targetPrice: null, buyLine: null, sellLine: null, targetYear: null, targetLineType, targetLineLevel }
  }

  const multiplierSetting = settings[targetLineType]
  const multiplier = targetLineType === 'cash'
    ? (multiplierSetting as { multiplier: number }).multiplier
    : (multiplierSetting as unknown as Record<string, number | null>)[targetLineLevel]

  if (multiplier === null || multiplier === undefined) {
    return { targetPrice: null, buyLine: null, sellLine: null, targetYear, targetLineType, targetLineLevel }
  }

  const targetPrice = calcLineValuePerShare(targetAnnual, targetLineType, multiplier)

  if (targetPrice === null) {
    return { targetPrice: null, buyLine: null, sellLine: null, targetYear, targetLineType, targetLineLevel }
  }

  return {
    targetPrice: Math.round(targetPrice),
    buyLine: Math.round(targetPrice * 0.66),      // 本書仕様
    sellLine: Math.round(targetPrice / 1.5),       // 本書仕様
    targetYear,
    targetLineType,
    targetLineLevel,
  }
}

// 対数2スケール変換（チャート描画用）
export function toLog2(value: number): number {
  if (value <= 0) return 0
  return Math.log2(value)
}

export function fromLog2(log2Value: number): number {
  return Math.pow(2, log2Value)
}

// 対数2軸のticksを生成（表示範囲内の2の冪乗）
export function generateLog2Ticks(minVal: number, maxVal: number): number[] {
  if (minVal <= 0 || maxVal <= 0) return []
  const minLog2 = Math.floor(Math.log2(minVal))
  const maxLog2 = Math.ceil(Math.log2(maxVal))
  const ticks: number[] = []
  for (let i = minLog2; i <= maxLog2; i++) {
    ticks.push(Math.pow(2, i))
  }
  return ticks
}
