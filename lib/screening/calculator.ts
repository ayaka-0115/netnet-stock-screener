// 正味流動資産（NCAV）・ネットネット指数 計算モジュール

export interface MultiplierParams {
  cash: number               // 現預金掛け目（デフォルト: 1.0）
  receivables: number        // 売掛債権掛け目（デフォルト: 0.85）
  inventories: number        // 棚卸資産掛け目（デフォルト: 0.5）
  other_current: number      // その他流動資産掛け目（デフォルト: 0.5）
  investment_securities: number // 投資有価証券掛け目（デフォルト: 1.0）
}

export interface NcavBreakdown {
  cash_adjusted: number | null
  receivables_adjusted: number | null
  inventories_adjusted: number | null
  other_current_adjusted: number | null
  investment_securities_adjusted: number | null
  total_liabilities: number | null
  ncav: number | null
}

export interface ScreeningResult {
  net_current_asset_value: number | null
  ncav_breakdown: NcavBreakdown
  net_net_index: number | null
  is_net_net: boolean
  is_calculation_possible: boolean
  calculation_impossible_reason: string | null
}

// デフォルトプリセット
export const PRESETS: Record<string, MultiplierParams> = {
  shikemoku: {
    cash: 1.0,
    receivables: 0.85,
    inventories: 0.5,
    other_current: 0.5,
    investment_securities: 1.0,
  },
  graham: {
    cash: 1.0,
    receivables: 0.75,
    inventories: 0.5,
    other_current: 0.5,
    investment_securities: 0.75,
  },
}

export interface FinancialInput {
  cash_and_equivalents: number | null
  trade_receivables: number | null
  inventories: number | null
  other_current_assets: number | null
  investment_securities: number | null
  total_liabilities: number | null
}

/**
 * 正味流動資産（NCAV）を計算する
 * NCAV = (現預金×掛け目 + 売掛債権×掛け目 + 棚卸×掛け目 + その他流動×掛け目 + 投資有価証券×掛け目) - 総負債
 */
export function calcNcav(
  financial: FinancialInput,
  params: MultiplierParams
): { ncav: number | null; breakdown: NcavBreakdown; reason: string | null } {
  if (financial.total_liabilities === null) {
    return {
      ncav: null,
      breakdown: emptyBreakdown(financial, params),
      reason: '総負債データが取得できなかった',
    }
  }

  const cashAdj = financial.cash_and_equivalents !== null
    ? financial.cash_and_equivalents * params.cash
    : null
  const receivablesAdj = financial.trade_receivables !== null
    ? financial.trade_receivables * params.receivables
    : null
  const inventoriesAdj = financial.inventories !== null
    ? financial.inventories * params.inventories
    : null
  const otherCurrentAdj = financial.other_current_assets !== null
    ? financial.other_current_assets * params.other_current
    : null
  const investmentAdj = financial.investment_securities !== null
    ? financial.investment_securities * params.investment_securities
    : null

  const hasAnyCurrent = [cashAdj, receivablesAdj, inventoriesAdj].some((v) => v !== null)
  if (!hasAnyCurrent) {
    return {
      ncav: null,
      breakdown: emptyBreakdown(financial, params),
      reason: '流動資産（現預金・売掛・棚卸）がいずれも取得できなかった',
    }
  }

  const sum =
    (cashAdj ?? 0) +
    (receivablesAdj ?? 0) +
    (inventoriesAdj ?? 0) +
    (otherCurrentAdj ?? 0) +
    (investmentAdj ?? 0)

  const ncav = sum - financial.total_liabilities

  return {
    ncav: Math.round(ncav),
    breakdown: {
      cash_adjusted: cashAdj !== null ? Math.round(cashAdj) : null,
      receivables_adjusted: receivablesAdj !== null ? Math.round(receivablesAdj) : null,
      inventories_adjusted: inventoriesAdj !== null ? Math.round(inventoriesAdj) : null,
      other_current_adjusted: otherCurrentAdj !== null ? Math.round(otherCurrentAdj) : null,
      investment_securities_adjusted: investmentAdj !== null ? Math.round(investmentAdj) : null,
      total_liabilities: financial.total_liabilities,
      ncav: Math.round(ncav),
    },
    reason: null,
  }
}

/**
 * ネットネット指数を計算する
 * 指数 = 時価総額 ÷ NCAV
 * 指数 < 1 → ネットネット株（時価総額 < 正味流動資産）
 */
export function calcNetNetIndex(marketCap: number, ncav: number): number | null {
  if (ncav <= 0) return null // NCCAVが0以下は除外（負の正味資産）
  return marketCap / ncav
}

/**
 * 完全なスクリーニング計算
 */
export function calcScreening(
  financial: FinancialInput,
  marketCap: number | null,
  params: MultiplierParams
): ScreeningResult {
  if (marketCap === null || marketCap <= 0) {
    return {
      net_current_asset_value: null,
      ncav_breakdown: emptyBreakdown(financial, params),
      net_net_index: null,
      is_net_net: false,
      is_calculation_possible: false,
      calculation_impossible_reason: '時価総額データが取得できなかった',
    }
  }

  const { ncav, breakdown, reason } = calcNcav(financial, params)

  if (ncav === null) {
    return {
      net_current_asset_value: null,
      ncav_breakdown: breakdown,
      net_net_index: null,
      is_net_net: false,
      is_calculation_possible: false,
      calculation_impossible_reason: reason,
    }
  }

  const index = calcNetNetIndex(marketCap, ncav)

  return {
    net_current_asset_value: ncav,
    ncav_breakdown: breakdown,
    net_net_index: index !== null ? Math.round(index * 10000) / 10000 : null,
    is_net_net: index !== null && index < 1,
    is_calculation_possible: true,
    calculation_impossible_reason: null,
  }
}

function emptyBreakdown(financial: FinancialInput, params: MultiplierParams): NcavBreakdown {
  return {
    cash_adjusted: financial.cash_and_equivalents !== null
      ? Math.round(financial.cash_and_equivalents * params.cash) : null,
    receivables_adjusted: financial.trade_receivables !== null
      ? Math.round(financial.trade_receivables * params.receivables) : null,
    inventories_adjusted: financial.inventories !== null
      ? Math.round(financial.inventories * params.inventories) : null,
    other_current_adjusted: financial.other_current_assets !== null
      ? Math.round(financial.other_current_assets * params.other_current) : null,
    investment_securities_adjusted: financial.investment_securities !== null
      ? Math.round(financial.investment_securities * params.investment_securities) : null,
    total_liabilities: financial.total_liabilities,
    ncav: null,
  }
}
