// annual_financialsのバックフィルバッチ
// 既存のfinancials（annual）からannual_financialsへデータを移送する
// 手動実行 or Vercel Cron週1回で可

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { calcNOPAT } from '@/lib/screening/v2-calculator'

export const maxDuration = 300

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { processed: 0, upserted: 0, errors: 0, skipped: 0 }

  try {
    const url = new URL(request.url)
    const testMode = url.searchParams.get('test') === '1'

    // 年次報告書のfinancials（report_type = 'annual'）を全件取得
    let query = supabase
      .from('financials')
      .select(`
        id, company_id, period_end, period_start,
        operating_income, net_sales, net_income_actual,
        equity_per_share, earnings_per_share, dividend_per_share,
        nopat, effective_tax_rate, shares_outstanding,
        cash_and_equivalents, bps_actual, eps_actual
      `)
      .eq('report_type', 'annual')
      .not('period_end', 'is', null)
      .order('period_end', { ascending: true })

    if (testMode) query = query.limit(50)

    const { data: financials, error: fetchError } = await query
    if (fetchError) throw fetchError

    console.log(`Backfill: ${financials?.length} annual records to process`)

    for (const f of financials ?? []) {
      results.processed++
      try {
        const periodEnd = new Date(f.period_end)
        const fiscalYear = periodEnd.getFullYear()

        // NOPAT計算
        const { nopat } = calcNOPAT(f.operating_income ?? null)

        const { error } = await supabase
          .from('annual_financials')
          .upsert(
            {
              company_id: f.company_id,
              fiscal_year: fiscalYear,
              period_end: f.period_end,
              operating_income: f.operating_income ?? null,
              net_sales: f.net_sales ?? null,
              net_income: f.net_income_actual ?? null,
              equity_per_share: f.bps_actual ?? null,
              earnings_per_share: f.eps_actual ?? null,
              dividend_per_share: f.dividend_per_share ?? null,
              nopat,
              effective_tax_rate: 0.3062,
              shares_outstanding: f.shares_outstanding ?? null,
              cash_and_equivalents: f.cash_and_equivalents ?? null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'company_id,fiscal_year' }
          )

        if (error) {
          results.errors++
          console.error(`Upsert error for company ${f.company_id} year ${fiscalYear}:`, error)
        } else {
          results.upserted++
        }
      } catch (err) {
        results.errors++
        console.error(`Error processing financial ${f.id}:`, err)
      }
    }

    console.log('Backfill annual_financials complete:', results)
    return NextResponse.json({ success: true, ...results })
  } catch (err) {
    console.error('Backfill fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
