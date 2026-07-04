// J-Quants API クライアント（V2）
// https://jpx-jquants.com/ja/spec
// V1は2026-06-01廃止。認証はリフレッシュトークンではなくAPIキー（x-api-keyヘッダー）を使用する。
// 認証：JQUANTS_API_KEY（J-Quantsダッシュボードで発行したAPIキー）

const JQUANTS_BASE = 'https://api.jquants.com/v2'

export interface ListedCompany {
  Code: string
  CompanyName: string
  CompanyNameEnglish: string
  Sector17Code: string
  Sector17CodeName: string
  MarketCode: string
  MarketCodeName: string
}

export interface DailyQuote {
  Code: string
  Date: string
  Close: number | null
  Volume: number | null
  AdjustmentFactor: number | null
  AdjustmentClose: number | null
}

function apiKey(): string {
  const key = process.env.JQUANTS_API_KEY
  if (!key) throw new Error('JQUANTS_API_KEY is not set')
  return key
}

async function jquantsGet<T>(path: string, params: Record<string, string> = {}): Promise<T[]> {
  const results: T[] = []
  let paginationKey: string | undefined

  do {
    const query = new URLSearchParams(params)
    if (paginationKey) query.set('pagination_key', paginationKey)

    const res = await fetch(`${JQUANTS_BASE}${path}?${query.toString()}`, {
      headers: { 'x-api-key': apiKey() },
      next: { revalidate: 0 },
    })

    if (!res.ok) throw new Error(`J-Quants GET ${path} failed: ${res.status}`)
    const body = await res.json()
    results.push(...(body.data ?? []))
    paginationKey = body.pagination_key || undefined
  } while (paginationKey)

  return results
}

interface MasterRow {
  Code: string
  CoName: string
  CoNameEn: string
  S17: string
  S17Nm: string
  Mkt: string
  MktNm: string
}

export async function fetchListedCompanies(): Promise<ListedCompany[]> {
  const rows = await jquantsGet<MasterRow>('/equities/master')
  return rows.map((r) => ({
    Code: r.Code,
    CompanyName: r.CoName,
    CompanyNameEnglish: r.CoNameEn,
    Sector17Code: r.S17,
    Sector17CodeName: r.S17Nm,
    MarketCode: r.Mkt,
    MarketCodeName: r.MktNm,
  }))
}

interface BarsDailyRow {
  Date: string
  Code: string
  C: number | null
  Vo: number | null
  AdjFactor: number | null
  AdjC: number | null
}

function toDailyQuote(r: BarsDailyRow): DailyQuote {
  return {
    Code: r.Code,
    Date: r.Date,
    Close: r.C,
    Volume: r.Vo,
    AdjustmentFactor: r.AdjFactor,
    AdjustmentClose: r.AdjC,
  }
}

// 指定日の全銘柄株価を取得
export async function fetchDailyQuotes(date: string): Promise<DailyQuote[]> {
  const rows = await jquantsGet<BarsDailyRow>('/equities/bars/daily', { date })
  return rows.map(toDailyQuote)
}

// 指定銘柄の期間株価を取得
export async function fetchQuotesByCode(
  code: string,
  from: string,
  to: string
): Promise<DailyQuote[]> {
  const rows = await jquantsGet<BarsDailyRow>('/equities/bars/daily', { code, from, to })
  return rows.map(toDailyQuote)
}

// 時価総額を計算（終値 × 発行済株式数）
export function calcMarketCap(closePrice: number, sharesOutstanding: number): number {
  return Math.round(closePrice * sharesOutstanding)
}
