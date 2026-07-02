// よく使うSupabaseクエリをまとめたユーティリティ

import { createAdminClient } from './server'

export interface RankingRow {
  company_id: string
  securities_code: string | null
  company_name: string
  market: string | null
  net_net_index: number | null
  net_current_asset_value: number | null
  market_cap: number | null
  is_net_net: boolean
  is_new_entry: boolean
  date: string
}

export interface StockDetail {
  company_id: string
  edinet_code: string
  securities_code: string | null
  company_name: string
  market: string | null
  industry: string | null
  fiscal_year_end: string | null
  // スクリーニング結果
  net_net_index: number | null
  net_current_asset_value: number | null
  ncav_breakdown: Record<string, number | null> | null
  market_cap: number | null
  is_net_net: boolean
  preset_name: string
  multiplier_params: Record<string, number> | null
  screening_date: string
  // 財務データ
  cash_and_equivalents: number | null
  trade_receivables: number | null
  inventories: number | null
  other_current_assets: number | null
  investment_securities: number | null
  total_liabilities: number | null
  total_assets: number | null
  total_equity: number | null
  period_end: string | null
  edinet_document_id: string | null
  data_source_url: string | null
  fetched_at: string | null
  // 株価
  close_price: number | null
  pbr: number | null
  per: number | null
}

export async function getRankingData(
  date?: string,
  presetName = 'shikemoku',
  limit?: number
): Promise<RankingRow[]> {
  const supabase = createAdminClient()

  // 最新のスクリーニング日付を取得
  const targetDate = date || (await getLatestScreeningDate())
  if (!targetDate) return []

  let query = supabase
    .from('screening_results')
    .select(`
      company_id,
      net_net_index,
      net_current_asset_value,
      market_cap,
      is_net_net,
      is_new_entry,
      date,
      companies!inner (
        securities_code,
        company_name,
        market
      )
    `)
    .eq('date', targetDate)
    .eq('preset_name', presetName)
    .eq('is_calculation_possible', true)
    .not('net_net_index', 'is', null)
    .order('net_net_index', { ascending: true })

  if (limit) query = query.limit(limit)

  const { data, error } = await query
  if (error) throw error

  type CompanyJoin = { securities_code: string | null; company_name: string; market: string | null }
  return (data ?? []).map((row) => {
    const co = (Array.isArray(row.companies) ? row.companies[0] : row.companies) as unknown as CompanyJoin
    return {
      company_id: row.company_id,
      securities_code: co?.securities_code ?? null,
      company_name: co?.company_name ?? '',
      market: co?.market ?? null,
      net_net_index: row.net_net_index,
      net_current_asset_value: row.net_current_asset_value,
      market_cap: row.market_cap,
      is_net_net: row.is_net_net,
      is_new_entry: row.is_new_entry,
      date: row.date,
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

export async function getStockDetail(
  code: string,
  presetName = 'shikemoku'
): Promise<StockDetail | null> {
  const supabase = createAdminClient()

  // 会社情報を取得
  const { data: company } = await supabase
    .from('companies')
    .select('*')
    .eq('securities_code', code)
    .single()

  if (!company) return null

  // 最新スクリーニング結果
  const { data: screening } = await supabase
    .from('screening_results')
    .select('*')
    .eq('company_id', company.id)
    .eq('preset_name', presetName)
    .order('date', { ascending: false })
    .limit(1)
    .single()

  // 最新財務データ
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
    net_net_index: screening?.net_net_index ?? null,
    net_current_asset_value: screening?.net_current_asset_value ?? null,
    ncav_breakdown: screening?.ncav_breakdown ?? null,
    market_cap: screening?.market_cap ?? null,
    is_net_net: screening?.is_net_net ?? false,
    preset_name: presetName,
    multiplier_params: screening?.multiplier_params ?? null,
    screening_date: screening?.date ?? '',
    cash_and_equivalents: financial?.cash_and_equivalents ?? null,
    trade_receivables: financial?.trade_receivables ?? null,
    inventories: financial?.inventories ?? null,
    other_current_assets: financial?.other_current_assets ?? null,
    investment_securities: financial?.investment_securities ?? null,
    total_liabilities: financial?.total_liabilities ?? null,
    total_assets: financial?.total_assets ?? null,
    total_equity: financial?.total_equity ?? null,
    period_end: financial?.period_end ?? null,
    edinet_document_id: financial?.edinet_document_id ?? null,
    data_source_url: financial?.data_source_url ?? null,
    fetched_at: financial?.fetched_at ?? null,
    close_price: price?.close_price ?? null,
    pbr: price?.pbr ?? null,
    per: price?.per ?? null,
  }
}
