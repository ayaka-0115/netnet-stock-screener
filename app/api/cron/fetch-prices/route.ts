// J-Quants株価・時価総額取得バッチ
// Vercel Cron: 毎日 17:30 JST (08:30 UTC) → 大引け後に取得

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { fetchDailyQuotes, fetchListedCompanies } from '@/lib/jquants/api'

export const maxDuration = 300

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { processed: 0, upserted: 0, errors: 0 }

  try {
    const url = new URL(request.url)
    const testMode = url.searchParams.get('test') === '1'

    // 取得日（未指定時は直近営業日）
    const targetDate = url.searchParams.get('date') || getLatestBusinessDay()
    console.log(`Fetching prices for date: ${targetDate}`)

    // 全銘柄の株価を取得
    const quotes = await fetchDailyQuotes(targetDate)
    console.log(`J-Quants: ${quotes.length} quotes received`)

    const targets = testMode ? quotes.slice(0, 10) : quotes

    for (const quote of targets) {
      results.processed++

      if (!quote.Close) {
        results.errors++
        continue
      }

      try {
        // securities_codeで会社を検索
        const { data: company } = await supabase
          .from('companies')
          .select('id, securities_code')
          .eq('securities_code', quote.Code.substring(0, 4))
          .single()

        if (!company) continue

        // 時価総額計算のために発行済株式数を取得
        const { data: latestFinancial } = await supabase
          .from('financials')
          .select('shares_outstanding')
          .eq('company_id', company.id)
          .eq('is_calculation_possible', true)
          .not('shares_outstanding', 'is', null)
          .order('period_end', { ascending: false })
          .limit(1)
          .single()

        // financials/screening_resultsは千円単位のため、時価総額も千円に揃える
        const sharesOutstanding = latestFinancial?.shares_outstanding ?? null
        const marketCap = sharesOutstanding && quote.Close
          ? Math.round((quote.Close * sharesOutstanding) / 1000)
          : null

        const { error } = await supabase.from('prices').upsert(
          {
            company_id: company.id,
            date: targetDate,
            close_price: quote.Close,
            market_cap: marketCap,
          },
          { onConflict: 'company_id,date' }
        )

        if (error) {
          results.errors++
          console.error(`Price upsert error for ${quote.Code}:`, error)
        } else {
          results.upserted++
        }
      } catch (err) {
        results.errors++
        console.error(`Error processing quote ${quote.Code}:`, err)
      }
    }

    console.log('Prices batch complete:', results)
    return NextResponse.json({ success: true, date: targetDate, ...results })
  } catch (err) {
    console.error('Prices batch fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

function getLatestBusinessDay(): string {
  const d = new Date()
  // 土日は前の金曜日
  const day = d.getDay()
  if (day === 0) d.setDate(d.getDate() - 2)
  else if (day === 6) d.setDate(d.getDate() - 1)
  return d.toISOString().split('T')[0]
}
