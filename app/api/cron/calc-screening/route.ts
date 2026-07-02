// スクリーニング計算バッチ
// 株価取得後に実行: Vercel Cron 09:00 UTC 平日

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { calcScreening, PRESETS, MultiplierParams } from '@/lib/screening/calculator'

export const maxDuration = 300

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { processed: 0, upserted: 0, errors: 0, new_entries: 0 }

  try {
    const url = new URL(request.url)
    const testMode = url.searchParams.get('test') === '1'
    const targetDate = url.searchParams.get('date') || new Date().toISOString().split('T')[0]

    // 当日の株価データが存在する全銘柄を取得
    let priceQuery = supabase
      .from('prices')
      .select('company_id, close_price, market_cap, date')
      .eq('date', targetDate)
      .not('market_cap', 'is', null)

    if (testMode) priceQuery = priceQuery.limit(10)

    const { data: priceData, error: priceError } = await priceQuery
    if (priceError) throw priceError

    console.log(`Screening: ${priceData?.length} companies with prices for ${targetDate}`)

    for (const price of priceData ?? []) {
      results.processed++

      try {
        // 最新の財務データを取得
        const { data: financial } = await supabase
          .from('financials')
          .select(
            'id, cash_and_equivalents, trade_receivables, inventories, other_current_assets, investment_securities, total_liabilities, is_calculation_possible, calculation_impossible_reason'
          )
          .eq('company_id', price.company_id)
          .eq('is_calculation_possible', true)
          .order('period_end', { ascending: false })
          .limit(1)
          .single()

        // 前日のスクリーニング結果を取得（新規エントリ判定用）
        const yesterday = new Date(targetDate)
        yesterday.setDate(yesterday.getDate() - 1)
        const { data: prevResult } = await supabase
          .from('screening_results')
          .select('is_net_net')
          .eq('company_id', price.company_id)
          .eq('date', yesterday.toISOString().split('T')[0])
          .eq('preset_name', 'shikemoku')
          .single()

        for (const [presetName, params] of Object.entries(PRESETS) as [string, MultiplierParams][]) {
          const screening = calcScreening(
            financial ?? {
              cash_and_equivalents: null,
              trade_receivables: null,
              inventories: null,
              other_current_assets: null,
              investment_securities: null,
              total_liabilities: null,
            },
            price.market_cap,
            params
          )

          // 新規ネットネット化フラグ（前日はネットネットでなかった→本日ネットネット）
          const isNewEntry =
            presetName === 'shikemoku' &&
            screening.is_net_net &&
            prevResult !== null &&
            !prevResult.is_net_net

          const { error } = await supabase.from('screening_results').upsert(
            {
              company_id: price.company_id,
              date: targetDate,
              financial_id: financial?.id ?? null,
              net_current_asset_value: screening.net_current_asset_value,
              ncav_breakdown: screening.ncav_breakdown,
              market_cap: price.market_cap,
              net_net_index: screening.net_net_index,
              is_net_net: screening.is_net_net,
              preset_name: presetName,
              multiplier_params: params,
              is_new_entry: isNewEntry,
              is_calculation_possible: screening.is_calculation_possible,
              calculation_impossible_reason: screening.calculation_impossible_reason,
            },
            { onConflict: 'company_id,date,preset_name' }
          )

          if (error) {
            results.errors++
          } else {
            results.upserted++
            if (isNewEntry) results.new_entries++
          }
        }
      } catch (err) {
        results.errors++
        console.error(`Error for company ${price.company_id}:`, err)
      }
    }

    console.log('Screening batch complete:', results)
    return NextResponse.json({ success: true, date: targetDate, ...results })
  } catch (err) {
    console.error('Screening batch fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
