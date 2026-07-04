// よく使うSupabaseクエリをまとめたユーティリティ

import { createAdminClient } from './server'

export type RankingTab =
  | 'discount_ratio'    // 割安度降順
  | 'real_per'          // 実質的PER昇順
  | 'normal_per'        // 低PER昇順
  | 'pbr'               // 低PBR昇順
  | 'ytd_low'           // 年初来安値更新
  | 'w52_low'           // 52週安値更新
  | 'decline_1y'        // 過去1年下落率

export interface RankingRow {
  company_id: string
  securities_code: string | null
  company_name: string
  market: string | null
  // v2指標
  discount_ratio: number | null
  real_per: number | null           // 予想純利益ベース（未開示企業はnull）
  real_per_actual: number | null    // 実績純利益ベース（フォールバック表示用）
  normal_per: number | null
  nopat: number | null
  is_filter_pass: boolean
  is_new_filter_pass: boolean
  is_low_precision: boolean
  market_cap: number | null
  date: string
  // 株価
  pbr: number | null
  close_price: number | null
}

export interface StockDetailV2 {
  company_id: string
  edinet_code: string
  securities_code: string | null
  company_name: string
  market: string | null
  industry: string | null
  fiscal_year_end: string | null
  // v2スクリーニング結果
  discount_ratio: number | null
  discount_ratio_breakdown: Record<string, number | null> | null
  real_per: number | null
  real_per_actual: number | null
  normal_per: number | null
  nopat: number | null
  net_interest_bearing_debt: number | null
  effective_tax_rate: number | null
  is_filter_pass: boolean
  is_low_precision: boolean
  low_precision_fields: string[]
  market_cap: number | null
  screening_date: string
  // 財務データ（v1 + v2）
  cash_and_equivalents: number | null
  securities_holdings: number | null
  investment_securities: number | null
  short_term_loans: number | null
  current_long_term_loans: number | null
  current_bonds_payable: number | null
  commercial_paper: number | null
  bonds_payable: number | null
  long_term_loans: number | null
  minority_interests: number | null
  operating_income: number | null
  net_sales: number | null
  net_income_actual: number | null
  eps_actual: number | null
  bps_actual: number | null
  dividend_per_share: number | null
  total_assets: number | null
  total_equity: number | null
  missing_fields: string[]
  period_end: string | null
  edinet_document_id: string | null
  data_source_url: string | null
  // 株価
  close_price: number | null
  pbr: number | null
  per: number | null
}

type CompanyJoin = {
  securities_code: string | null
  company_name: string
  market: string | null
}

// タブに対応するソート設定
function getTabSortOptions(tab: RankingTab): {
  column: string
  ascending: boolean
  filterNotNull: string
} {
  switch (tab) {
    case 'discount_ratio': return { column: 'discount_ratio', ascending: false, filterNotNull: 'discount_ratio' }
    case 'real_per':       return { column: 'real_per',       ascending: true,  filterNotNull: 'real_per' }
    case 'normal_per':     return { column: 'normal_per',     ascending: true,  filterNotNull: 'normal_per' }
    case 'pbr':            return { column: 'market_cap',     ascending: true,  filterNotNull: 'market_cap' } // PBRはpricesから
    default:               return { column: 'discount_ratio', ascending: false, filterNotNull: 'discount_ratio' }
  }
}

export async function getRankingData(
  date?: string,
  tab: RankingTab = 'discount_ratio',
  limit?: number
): Promise<RankingRow[]> {
  const supabase = createAdminClient()

  const targetDate = date || (await getLatestScreeningDate())
  if (!targetDate) return []

  const { column, ascending, filterNotNull } = getTabSortOptions(tab)

  // 価格別タブ（pbr/ytd_low/w52_low/decline_1y）は別クエリ
  if (tab === 'pbr' || tab === 'ytd_low' || tab === 'w52_low' || tab === 'decline_1y') {
    return getRankingByPrice(targetDate, tab, limit)
  }

  // 実質的PERタブは予想純利益（real_per）が未開示の企業がほとんどのため、
  // 実績純利益ベース（real_per_actual）へのフォールバックを許容してDB側フィルタを緩める。
  // ソートは取得後にJS側で「予想優先・なければ実績」の実効値で行う。
  const isRealPerTab = tab === 'real_per'

  let query = supabase
    .from('screening_results')
    .select(`
      company_id,
      discount_ratio,
      real_per,
      real_per_actual,
      normal_per,
      nopat,
      is_filter_pass,
      is_new_filter_pass,
      is_low_precision,
      market_cap,
      date,
      companies!inner (
        securities_code,
        company_name,
        market
      )
    `)
    .eq('date', targetDate)
    .eq('preset_name', 'v2')
    .eq('is_calculation_possible', true)
    .eq('is_filter_pass', true)

  if (isRealPerTab) {
    query = query.or('real_per.not.is.null,real_per_actual.not.is.null')
  } else {
    query = query.not(filterNotNull, 'is', null).order(column, { ascending })
  }

  if (limit && !isRealPerTab) query = query.limit(limit)

  const { data, error } = await query
  if (error) throw error

  let rows = (data ?? []).map((row) => {
    const co = (Array.isArray(row.companies) ? row.companies[0] : row.companies) as unknown as CompanyJoin
    return {
      company_id: row.company_id,
      securities_code: co?.securities_code ?? null,
      company_name: co?.company_name ?? '',
      market: co?.market ?? null,
      discount_ratio: row.discount_ratio,
      real_per: row.real_per,
      real_per_actual: row.real_per_actual,
      normal_per: row.normal_per,
      nopat: row.nopat,
      is_filter_pass: row.is_filter_pass,
      is_new_filter_pass: row.is_new_filter_pass,
      is_low_precision: row.is_low_precision,
      market_cap: row.market_cap,
      date: row.date,
      pbr: null,
      close_price: null,
    }
  })

  if (isRealPerTab) {
    rows = rows.sort(
      (a, b) => (a.real_per ?? a.real_per_actual ?? Infinity) - (b.real_per ?? b.real_per_actual ?? Infinity)
    )
    if (limit) rows = rows.slice(0, limit)
  }

  return rows
}

async function getRankingByPrice(
  date: string,
  tab: RankingTab,
  limit?: number
): Promise<RankingRow[]> {
  const supabase = createAdminClient()

  // スクリーニング通過銘柄のIDを取得
  const { data: passIds } = await supabase
    .from('screening_results')
    .select('company_id')
    .eq('date', date)
    .eq('preset_name', 'v2')
    .eq('is_filter_pass', true)
    .eq('is_calculation_possible', true)

  if (!passIds || passIds.length === 0) return []

  const ids = passIds.map((r) => r.company_id)

  // 株価テーブルから当日分をソート
  let priceColumn = 'pbr'
  let ascending = true
  if (tab === 'ytd_low' || tab === 'w52_low' || tab === 'decline_1y') {
    priceColumn = 'close_price' // 将来: change_rate_ytd 等が追加されたらそちらを使用
    ascending = true
  }

  let query = supabase
    .from('prices')
    .select(`
      company_id,
      close_price,
      pbr,
      per,
      date,
      companies!inner (
        securities_code,
        company_name,
        market
      )
    `)
    .eq('date', date)
    .in('company_id', ids)
    .not(priceColumn, 'is', null)
    .order(priceColumn, { ascending })

  if (limit) query = query.limit(limit)

  const { data, error } = await query
  if (error) throw error

  // screening_resultsとのJOINは2回クエリで代替
  const { data: screenings } = await supabase
    .from('screening_results')
    .select('company_id, discount_ratio, real_per, real_per_actual, normal_per, nopat, is_filter_pass, is_new_filter_pass, is_low_precision, market_cap')
    .eq('date', date)
    .eq('preset_name', 'v2')
    .in('company_id', ids)

  const screeningMap = new Map(screenings?.map((s) => [s.company_id, s]) ?? [])

  return (data ?? []).map((row) => {
    const co = (Array.isArray(row.companies) ? row.companies[0] : row.companies) as unknown as CompanyJoin
    const scr = screeningMap.get(row.company_id)
    return {
      company_id: row.company_id,
      securities_code: co?.securities_code ?? null,
      company_name: co?.company_name ?? '',
      market: co?.market ?? null,
      discount_ratio: scr?.discount_ratio ?? null,
      real_per: scr?.real_per ?? null,
      real_per_actual: scr?.real_per_actual ?? null,
      normal_per: scr?.normal_per ?? null,
      nopat: scr?.nopat ?? null,
      is_filter_pass: scr?.is_filter_pass ?? true,
      is_new_filter_pass: scr?.is_new_filter_pass ?? false,
      is_low_precision: scr?.is_low_precision ?? false,
      market_cap: scr?.market_cap ?? null,
      date,
      pbr: row.pbr,
      close_price: row.close_price,
    }
  })
}

export async function getLatestScreeningDate(): Promise<string | null> {
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('screening_results')
    .select('date')
    .order('date', { ascending: false })
    .limit(1)
    .single()
  return data?.date ?? null
}

export async function getStockDetailV2(code: string): Promise<StockDetailV2 | null> {
  const supabase = createAdminClient()

  // 会社情報
  const { data: company } = await supabase
    .from('companies')
    .select('*')
    .eq('securities_code', code)
    .single()

  if (!company) return null

  // 最新v2スクリーニング結果
  const { data: screening } = await supabase
    .from('screening_results')
    .select('*')
    .eq('company_id', company.id)
    .eq('preset_name', 'v2')
    .order('date', { ascending: false })
    .limit(1)
    .single()

  // 最新財務データ（v2フィールド）
  const { data: financial } = await supabase
    .from('financials')
    .select('*')
    .eq('company_id', company.id)
    .order('period_end', { ascending: false })
    .limit(1)
    .single()

  // 最新株価
  const { data: price } = await supabase
    .from('prices')
    .select('*')
    .eq('company_id', company.id)
    .order('date', { ascending: false })
    .limit(1)
    .single()

  return {
    company_id: company.id,
    edinet_code: company.edinet_code,
    securities_code: company.securities_code,
    company_name: company.company_name,
    market: company.market,
    industry: company.industry,
    fiscal_year_end: company.fiscal_year_end,
    // v2スクリーニング結果
    discount_ratio: screening?.discount_ratio ?? null,
    discount_ratio_breakdown: screening?.discount_ratio_breakdown ?? null,
    real_per: screening?.real_per ?? null,
    real_per_actual: screening?.real_per_actual ?? null,
    normal_per: screening?.normal_per ?? null,
    nopat: screening?.nopat ?? null,
    net_interest_bearing_debt: screening?.net_interest_bearing_debt ?? null,
    effective_tax_rate: screening?.effective_tax_rate ?? null,
    is_filter_pass: screening?.is_filter_pass ?? false,
    is_low_precision: screening?.is_low_precision ?? false,
    low_precision_fields: screening?.low_precision_fields ?? [],
    market_cap: screening?.market_cap ?? null,
    screening_date: screening?.date ?? '',
    // 財務データ（v2）
    cash_and_equivalents: financial?.cash_and_equivalents ?? null,
    securities_holdings: financial?.securities_holdings ?? null,
    investment_securities: financial?.investment_securities ?? null,
    short_term_loans: financial?.short_term_loans ?? null,
    current_long_term_loans: financial?.current_long_term_loans ?? null,
    current_bonds_payable: financial?.current_bonds_payable ?? null,
    commercial_paper: financial?.commercial_paper ?? null,
    bonds_payable: financial?.bonds_payable ?? null,
    long_term_loans: financial?.long_term_loans ?? null,
    minority_interests: financial?.minority_interests ?? null,
    operating_income: financial?.operating_income ?? null,
    net_sales: financial?.net_sales ?? null,
    net_income_actual: financial?.net_income_actual ?? null,
    eps_actual: financial?.eps_actual ?? null,
    bps_actual: financial?.bps_actual ?? null,
    dividend_per_share: financial?.dividend_per_share ?? null,
    total_assets: financial?.total_assets ?? null,
    total_equity: financial?.total_equity ?? null,
    missing_fields: financial?.missing_fields ?? [],
    period_end: financial?.period_end ?? null,
    edinet_document_id: financial?.edinet_document_id ?? null,
    data_source_url: financial?.data_source_url ?? null,
    // 株価
    close_price: price?.close_price ?? null,
    pbr: price?.pbr ?? null,
    per: price?.per ?? null,
  }
}

// 後方互換: 旧ページが参照している可能性のある旧RankingRow型
/** @deprecated Use getRankingData with RankingTab instead */
export async function getStockDetail(
  code: string
): Promise<StockDetailV2 | null> {
  return getStockDetailV2(code)
}

// v3: 発掘スコア（銘柄詳細用）
export interface StockHakkutsuScore {
  total_score: number
  score_a: number
  score_b: number
  score_c: number
  score_d: number
  score_e: number
  breakdown: Record<string, unknown> | null
  latest_catalyst: { type: string; date: string; title: string } | null
  date: string
}

export async function getStockHakkutsuScore(
  companyId: string
): Promise<StockHakkutsuScore | null> {
  const supabase = createAdminClient()

  const { data: score } = await supabase
    .from('hakkutsu_scores')
    .select('*')
    .eq('company_id', companyId)
    .order('date', { ascending: false })
    .limit(1)
    .single()

  if (!score) return null

  // 最新カタリスト
  const catalystWindowDate = new Date()
  catalystWindowDate.setDate(catalystWindowDate.getDate() - 180)

  const { data: catalyst } = await supabase
    .from('tdnet_disclosures')
    .select('catalyst_type, disclosure_date, doc_title')
    .eq('company_id', companyId)
    .not('catalyst_type', 'is', null)
    .gte('disclosure_date', catalystWindowDate.toISOString().split('T')[0])
    .order('disclosure_date', { ascending: false })
    .limit(1)
    .single()

  return {
    total_score: score.total_score,
    score_a: score.score_a,
    score_b: score.score_b,
    score_c: score.score_c,
    score_d: score.score_d,
    score_e: score.score_e,
    breakdown: score.breakdown,
    latest_catalyst: catalyst
      ? { type: catalyst.catalyst_type!, date: catalyst.disclosure_date, title: catalyst.doc_title }
      : null,
    date: score.date,
  }
}
