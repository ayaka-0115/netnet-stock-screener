// スクリーニング計算バッチ v2
// 株価取得後に実行: Vercel Cron 09:00 UTC 平日

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { calcV2Screening, type V2FinancialInput } from '@/lib/screening/v2-calculator'

export const maxDuration = 300

const DEFAULT_FILTER_MIN_MARKET_CAP = 10_000_000_000 // 100億円（円単位）
const DEFAULT_FILTER_MAX_PBR = 0.4
const DEFAULT_EFFECTIVE_TAX_RATE = 0.3062

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { processed: 0, upserted: 0, errors: 0, filter_pass: 0, new_entries: 0 }

  try {
    const url = new URL(request.url)
    const testMode = url.searchParams.get('test') === '1'
    const targetDate = url.searchParams.get('date') || new Date().toISOString().split('T')[0]

    // 当日の株価データが存在する全銘柄を取得（PostgRESTのデフォルト行数上限を超えるためページング）
    let priceData: { company_id: string; close_price: number | null; market_cap: number | null; pbr: number | null; date: string }[] = []

    if (testMode) {
      const { data, error: priceError } = await supabase
        .from('prices')
        .select('company_id, close_price, market_cap, pbr, date')
        .eq('date', targetDate)
        .not('market_cap', 'is', null)
        .limit(10)
      if (priceError) throw priceError
      priceData = data ?? []
    } else {
      const PAGE_SIZE = 1000
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error: priceError } = await supabase
          .from('prices')
          .select('company_id, close_price, market_cap, pbr, date')
          .eq('date', targetDate)
          .not('market_cap', 'is', null)
          .range(offset, offset + PAGE_SIZE - 1)
        if (priceError) throw priceError
        priceData = priceData.concat(data ?? [])
        if (!data || data.length < PAGE_SIZE) break
      }
    }

    console.log(`Screening v2: ${priceData?.length} companies with prices for ${targetDate}`)

    for (const price of priceData ?? []) {
      results.processed++

      try {
        // 最新の財務データ（v2フィールド含む）を取得
        const { data: financial } = await supabase
          .from('financials')
          .select(`
            id,
            cash_and_equivalents, investment_securities,
            securities_holdings,
            short_term_loans, current_long_term_loans, current_bonds_payable,
            commercial_paper, bonds_payable, long_term_loans,
            minority_interests, operating_income, net_sales,
            net_income_actual, net_income_forecast, bps_actual,
            is_calculation_possible
          `)
          .eq('company_id', price.company_id)
          .eq('is_calculation_possible', true)
          .order('period_end', { ascending: false })
          .limit(1)
          .single()

        // PBR: pricesテーブルの値を優先、なければBPSから算出
        const pbr = derivePbr(price.pbr, price.close_price, financial?.bps_actual ?? null)

        const v2Input: V2FinancialInput = {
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
          net_income_actual: financial?.net_income_actual ?? null,
          net_income_forecast: financial?.net_income_forecast ?? null,
        }

        const screening = calcV2Screening(
          v2Input,
          price.market_cap,
          pbr,
          DEFAULT_FILTER_MIN_MARKET_CAP,
          DEFAULT_FILTER_MAX_PBR,
          DEFAULT_EFFECTIVE_TAX_RATE
        )

        // 前日比較（新規フィルタ通過フラグ）
        const yesterday = new Date(targetDate)
        yesterday.setDate(yesterday.getDate() - 1)
        const { data: prevResult } = await supabase
          .from('screening_results')
          .select('is_filter_pass')
          .eq('company_id', price.company_id)
          .eq('date', yesterday.toISOString().split('T')[0])
          .single()

        const isNewFilterPass =
          screening.is_filter_pass &&
          prevResult !== null &&
          !prevResult.is_filter_pass

        const { error } = await supabase.from('screening_results').upsert(
          {
            company_id: price.company_id,
            date: targetDate,
            financial_id: financial?.id ?? null,
            market_cap: price.market_cap,
            // v2指標
            discount_ratio: screening.discount_ratio,
            discount_ratio_breakdown: screening.discount_ratio_breakdown,
            is_low_precision: screening.is_low_precision,
            low_precision_fields: screening.low_precision_fields,
            real_per: screening.real_per,
            real_per_actual: screening.real_per_actual,
            normal_per: screening.normal_per,
            nopat: screening.nopat,
            effective_tax_rate: screening.effective_tax_rate,
            net_interest_bearing_debt: screening.net_interest_bearing_debt,
            is_filter_pass: screening.is_filter_pass,
            is_new_filter_pass: isNewFilterPass,
            is_calculation_possible: screening.is_calculation_possible,
            // legacy フィールドはnullで明示的に保持（後方互換）
            preset_name: 'v2',
          },
          { onConflict: 'company_id,date,preset_name' }
        )

        if (error) {
          results.errors++
          console.error(`Upsert error for ${price.company_id}:`, error)
        } else {
          results.upserted++
          if (screening.is_filter_pass) results.filter_pass++
          if (isNewFilterPass) results.new_entries++
        }
      } catch (err) {
        results.errors++
        console.error(`Error for company ${price.company_id}:`, err)
      }
    }

    console.log('Screening v2 batch complete:', results)
    return NextResponse.json({ success: true, date: targetDate, ...results })
  } catch (err) {
    console.error('Screening batch fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

function derivePbr(
  pbrFromDb: number | null,
  closePrice: number | null,
  bpsActual: number | null
): number | null {
  if (pbrFromDb !== null && pbrFromDb > 0) return pbrFromDb
  if (closePrice !== null && bpsActual !== null && bpsActual > 0) {
    return Math.round((closePrice / bpsActual) * 100) / 100
  }
  return null
}
