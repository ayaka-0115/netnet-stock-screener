// 発掘スコア日次算出バッチ
// Vercel Cron: 10:00 UTC 平日（calc-screening完了後）

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import {
  calcHakkutsuScore,
  calcBps5yrCagr,
  detectSharesDecreasing,
  DEFAULT_WEIGHTS,
  type HakkutsuWeights,
  type CatalystEvent,
  type ScoreAxisCInput,
} from '@/lib/hakkutsu/score-engine'
import type { CatalystType } from '@/lib/hakkutsu/keyword-classifier'

export const maxDuration = 300

// 発掘スコアの「上位」に入る基準（新規浮上判定用）
const NEW_ENTRY_SCORE_THRESHOLD = 50

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { processed: 0, upserted: 0, new_entries: 0, errors: 0 }

  try {
    const url = new URL(request.url)
    const testMode = url.searchParams.get('test') === '1'
    const targetDate = url.searchParams.get('date') || new Date().toISOString().split('T')[0]

    // --- 全銘柄のv2スクリーニング結果取得（フィルタ通過のみ、PostgRESTのデフォルト行数上限を超えるためページング）---
    type ScreeningRow = {
      company_id: string
      discount_ratio: number | null
      real_per: number | null
      market_cap: number | null
      companies: { id: string; securities_code: string | null } | { id: string; securities_code: string | null }[]
    }
    let screenings: ScreeningRow[] = []

    if (testMode) {
      const { data, error: scrErr } = await supabase
        .from('screening_results')
        .select(`company_id, discount_ratio, real_per, market_cap, companies!inner (id, securities_code)`)
        .eq('date', targetDate)
        .eq('preset_name', 'v2')
        .eq('is_filter_pass', true)
        .eq('is_calculation_possible', true)
        .not('discount_ratio', 'is', null)
        .limit(20)
      if (scrErr) throw scrErr
      screenings = data ?? []
    } else {
      const PAGE_SIZE = 1000
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error: scrErr } = await supabase
          .from('screening_results')
          .select(`company_id, discount_ratio, real_per, market_cap, companies!inner (id, securities_code)`)
          .eq('date', targetDate)
          .eq('preset_name', 'v2')
          .eq('is_filter_pass', true)
          .eq('is_calculation_possible', true)
          .not('discount_ratio', 'is', null)
          .range(offset, offset + PAGE_SIZE - 1)
        if (scrErr) throw scrErr
        screenings = screenings.concat(data ?? [])
        if (!data || data.length < PAGE_SIZE) break
      }
    }

    if (screenings.length === 0) {
      return NextResponse.json({ message: 'No screening data', date: targetDate })
    }

    // --- 割安度パーセンタイル計算 ---
    const sortedByDr = [...screenings].sort(
      (a, b) => (a.discount_ratio ?? 0) - (b.discount_ratio ?? 0)
    )
    const drPercentileMap = new Map(
      sortedByDr.map((s, i) => [
        s.company_id,
        (i / sortedByDr.length) * 100,
      ])
    )

    // --- デフォルト重み（今回はシステム共通） ---
    const weights: HakkutsuWeights = DEFAULT_WEIGHTS
    const decayDays = 180

    // --- 前日スコアの上位判定（新規浮上フラグ用） ---
    const yesterday = new Date(targetDate)
    yesterday.setDate(yesterday.getDate() - 1)
    const { data: prevScores } = await supabase
      .from('hakkutsu_scores')
      .select('company_id, total_score')
      .eq('date', yesterday.toISOString().split('T')[0])
      .gte('total_score', NEW_ENTRY_SCORE_THRESHOLD)

    const prevInTopSet = new Set(prevScores?.map((s) => s.company_id) ?? [])

    for (const scr of screenings) {
      results.processed++
      const companyId = scr.company_id

      try {
        const co = (Array.isArray(scr.companies) ? scr.companies[0] : scr.companies) as {
          securities_code: string | null
        }

        // --- 年次財務履歴（軸B・C用） ---
        const { data: annuals } = await supabase
          .from('annual_financials')
          .select('fiscal_year, equity_per_share, earnings_per_share, operating_income, net_sales, shares_outstanding, total_equity, total_assets')
          .eq('company_id', companyId)
          .order('fiscal_year', { ascending: true })
          .limit(10)

        // 自己資本比率（最新期）
        const latestAnnual = annuals && annuals.length > 0 ? annuals[annuals.length - 1] : null
        const equity_ratio =
          latestAnnual?.total_equity && latestAnnual?.total_assets && latestAnnual.total_assets > 0
            ? latestAnnual.total_equity / latestAnnual.total_assets
            : null

        // 過去10期の営業赤字回数
        const operating_loss_periods = (annuals ?? []).filter(
          (a) => a.operating_income !== null && a.operating_income < 0
        ).length

        // BPS 5年CAGR
        const bpsHistory = (annuals ?? []).map((a) => ({
          fiscal_year: a.fiscal_year,
          bps: a.equity_per_share,
        }))
        const bps_5yr_cagr = calcBps5yrCagr(bpsHistory)

        // EPS値（直近5期）
        const eps_values = (annuals ?? [])
          .slice(-5)
          .map((a) => a.earnings_per_share ?? 0)

        // 営業利益率（直近3期）
        const op_margins = (annuals ?? [])
          .slice(-3)
          .filter((a) => a.net_sales && a.net_sales > 0)
          .map((a) => (a.operating_income ?? 0) / a.net_sales!)

        // 発行済株式数の減少トレンド
        const sharesHistory = (annuals ?? []).map((a) => ({
          fiscal_year: a.fiscal_year,
          shares: a.shares_outstanding,
        }))
        const shares_decreasing = detectSharesDecreasing(sharesHistory)

        // --- 株価データ（軸D用） ---
        const { data: priceData } = await supabase
          .from('prices')
          .select('close_price, pbr')
          .eq('company_id', companyId)
          .eq('date', targetDate)
          .single()

        // 52週安値・1年下落率（直近1年の価格から計算）
        const oneYearAgo = new Date(targetDate)
        oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1)
        const { data: priceHistory } = await supabase
          .from('prices')
          .select('close_price, date')
          .eq('company_id', companyId)
          .gte('date', oneYearAgo.toISOString().split('T')[0])
          .lte('date', targetDate)
          .order('date', { ascending: true })

        let price_to_52w_low: number | null = null
        let decline_1y: number | null = null

        if (priceHistory && priceHistory.length > 0 && priceData?.close_price) {
          const prices = priceHistory.map((p) => p.close_price).filter((p) => p !== null) as number[]
          const low52w = Math.min(...prices)
          const firstPrice = prices[0]

          if (low52w > 0) {
            price_to_52w_low = priceData.close_price / low52w
          }
          if (firstPrice > 0) {
            decline_1y = (priceData.close_price - firstPrice) / firstPrice
          }
        }

        // --- カタリストイベント（軸E用） ---
        const catalystWindowDate = new Date(targetDate)
        catalystWindowDate.setDate(catalystWindowDate.getDate() - decayDays)

        const { data: tdnetRows } = await supabase
          .from('tdnet_disclosures')
          .select('catalyst_type, disclosure_date')
          .eq('company_id', companyId)
          .not('catalyst_type', 'is', null)
          .gte('disclosure_date', catalystWindowDate.toISOString().split('T')[0])
          .lte('disclosure_date', targetDate)

        const catalyst_events: CatalystEvent[] = (tdnetRows ?? []).map((r) => ({
          catalyst_type: r.catalyst_type as NonNullable<CatalystType>,
          days_ago: Math.floor(
            (new Date(targetDate).getTime() - new Date(r.disclosure_date).getTime()) / 86400000
          ),
        }))

        // 大量保有報告書（直近decayDays日以内）
        const { data: holderRows } = await supabase
          .from('large_holder_reports')
          .select('report_date')
          .eq('company_id', companyId)
          .gte('report_date', catalystWindowDate.toISOString().split('T')[0])
          .lte('report_date', targetDate)
          .limit(1)

        const has_large_holder = (holderRows ?? []).length > 0

        // --- スコア算出 ---
        const axisCInput: ScoreAxisCInput = {
          bps_5yr_cagr,
          eps_values,
          op_margins,
        }

        const scoreResult = calcHakkutsuScore(
          {
            discount_ratio: scr.discount_ratio,
            real_per: scr.real_per,
            discount_ratio_percentile: drPercentileMap.get(companyId) ?? 50,
          },
          {
            discount_ratio: scr.discount_ratio,
            equity_ratio,
            operating_loss_periods,
          },
          axisCInput,
          {
            pbr: priceData?.pbr ?? null,
            price_to_52w_low,
            decline_1y,
          },
          {
            catalyst_events,
            shares_decreasing,
            has_large_holder,
            decay_days: decayDays,
          },
          weights
        )

        const is_new_entry =
          scoreResult.total_score >= NEW_ENTRY_SCORE_THRESHOLD &&
          !prevInTopSet.has(companyId)

        if (is_new_entry) results.new_entries++

        const { error } = await supabase.from('hakkutsu_scores').upsert(
          {
            company_id: companyId,
            date: targetDate,
            total_score: scoreResult.total_score,
            score_a: scoreResult.score_a,
            score_b: scoreResult.score_b,
            score_c: scoreResult.score_c,
            score_d: scoreResult.score_d,
            score_e: scoreResult.score_e,
            breakdown: scoreResult.breakdown,
            weights: scoreResult.weights,
            is_new_entry,
          },
          { onConflict: 'company_id,date' }
        )

        if (error) {
          results.errors++
          console.error(`Hakkutsu upsert error for ${companyId}:`, error.message)
        } else {
          results.upserted++
        }
      } catch (err) {
        results.errors++
        console.error(`Error for company ${companyId}:`, err)
      }
    }

    console.log('Hakkutsu score batch complete:', results)
    return NextResponse.json({ success: true, date: targetDate, ...results })
  } catch (err) {
    console.error('Hakkutsu batch fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
