// J-Quants API クライアント
// https://api.jquants.com/v1/
// 無料プランは12週遅延のデータを提供

const JQUANTS_BASE = 'https://api.jquants.com/v1'

let cachedIdToken: string | null = null
let tokenExpiry: number = 0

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
  Open: number | null
  High: number | null
  Low: number | null
  Close: number | null
  Volume: number | null
  TurnoverValue: number | null
  AdjustmentFactor: number
  AdjustmentOpen: number | null
  AdjustmentHigh: number | null
  AdjustmentLow: number | null
  AdjustmentClose: number | null
  AdjustmentVolume: number | null
}

async function getRefreshToken(): Promise<string> {
  const mail = process.env.JQUANTS_MAIL
  const password = process.env.JQUANTS_PASSWORD
  if (!mail || !password) throw new Error('JQUANTS_MAIL or JQUANTS_PASSWORD is not set')

  const res = await fetch(`${JQUANTS_BASE}/token/auth_user`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mailaddress: mail, password }),
  })

  if (!res.ok) throw new Error(`J-Quants auth failed: ${res.status}`)
  const data = await res.json()
  return data.refreshToken
}

async function getIdToken(): Promise<string> {
  if (cachedIdToken && Date.now() < tokenExpiry) return cachedIdToken

  const refreshToken = await getRefreshToken()
  const res = await fetch(`${JQUANTS_BASE}/token/auth_refresh?refreshtoken=${refreshToken}`, {
    method: 'POST',
  })

  if (!res.ok) throw new Error(`J-Quants token refresh failed: ${res.status}`)
  const data = await res.json()

  cachedIdToken = data.idToken
  tokenExpiry = Date.now() + 23 * 60 * 60 * 1000 // 23時間後
  return cachedIdToken!
}

async function jquantsGet<T>(path: string): Promise<T> {
  const token = await getIdToken()
  const res = await fetch(`${JQUANTS_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    next: { revalidate: 0 },
  })

  if (!res.ok) throw new Error(`J-Quants GET ${path} failed: ${res.status}`)
  return res.json()
}

export async function fetchListedCompanies(): Promise<ListedCompany[]> {
  const data = await jquantsGet<{ info: ListedCompany[] }>('/listed/info')
  return data.info
}

// 指定日の全銘柄株価を取得
export async function fetchDailyQuotes(date: string): Promise<DailyQuote[]> {
  const data = await jquantsGet<{ daily_quotes: DailyQuote[] }>(
    `/prices/daily_quotes?date=${date}`
  )
  return data.daily_quotes
}

// 指定銘柄の期間株価を取得
export async function fetchQuotesByCode(
  code: string,
  from: string,
  to: string
): Promise<DailyQuote[]> {
  const data = await jquantsGet<{ daily_quotes: DailyQuote[] }>(
    `/prices/daily_quotes?code=${code}&from=${from}&to=${to}`
  )
  return data.daily_quotes
}

// 時価総額を計算（終値 × 発行済株式数）
export function calcMarketCap(closePrice: number, sharesOutstanding: number): number {
  return Math.round(closePrice * sharesOutstanding)
}
