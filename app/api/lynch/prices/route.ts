// 月次株価取得（リンチ・チャート用）
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const companyId = searchParams.get('companyId')

  if (!companyId) {
    return NextResponse.json({ error: 'companyId is required' }, { status: 400 })
  }

  const supabase = createAdminClient()

  // 月末終値のみ取得（月次ダウンサンプリング：各月の最終営業日）
  // 5年分だと1000件を超えるため、PostgRESTのデフォルト行数制限を超えてページングする
  type PriceRow = { date: string; close_price: number; market_cap: number | null }
  const data: PriceRow[] = []
  const PAGE_SIZE = 1000
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data: page, error } = await supabase
      .from('prices')
      .select('date, close_price, market_cap')
      .eq('company_id', companyId)
      .not('close_price', 'is', null)
      .order('date', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    data.push(...(page ?? []))
    if (!page || page.length < PAGE_SIZE) break
  }

  // 月次ダウンサンプリング（各月の最終レコード）
  const monthlyMap = new Map<string, { date: string; close_price: number; market_cap: number | null }>()
  for (const row of data) {
    const monthKey = row.date.slice(0, 7) // YYYY-MM
    monthlyMap.set(monthKey, row)
  }

  const monthly = Array.from(monthlyMap.values()).sort((a, b) => a.date.localeCompare(b.date))
  const earliest = monthly[0]?.date ?? null
  const latest = monthly[monthly.length - 1]?.date ?? null

  return NextResponse.json({
    data: monthly,
    range: { earliest, latest },
    note: 'J-Quants API（取得済み範囲を表示）',
  })
}
