// 朝の通知送信バッチ v2
// Vercel Cron: 毎日 00:00 UTC（09:00 JST）

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { sendDailyNotification, type NotificationStock } from '@/lib/notification/email'
import { CATALYST_TYPE_LABELS } from '@/lib/hakkutsu/keyword-classifier'

export const maxDuration = 60

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

type CoJoin = { securities_code: string | null; company_name: string }

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { notified: 0, skipped: 0, errors: 0 }

  try {
    // 最新スクリーニング日付
    const { data: latestData } = await supabase
      .from('screening_results')
      .select('date')
      .eq('preset_name', 'v2')
      .order('date', { ascending: false })
      .limit(1)
      .single()

    const targetDate = latestData?.date
    if (!targetDate) {
      return NextResponse.json({ message: 'No screening data' })
    }

    // 通知有効ユーザー
    const { data: usersSettings } = await supabase
      .from('user_settings')
      .select('user_id, notification_email, discount_ratio_threshold')
      .eq('notification_enabled', true)
      .not('notification_email', 'is', null)

    if (!usersSettings || usersSettings.length === 0) {
      return NextResponse.json({ message: 'No users with notifications enabled' })
    }

    for (const userSetting of usersSettings) {
      const { notification_email: email, discount_ratio_threshold: threshold } = userSetting
      const discountThreshold = threshold ?? 1.0

      // 新規フィルタ通過銘柄
      const { data: newPassRows } = await supabase
        .from('screening_results')
        .select(`
          company_id,
          discount_ratio,
          real_per,
          is_new_filter_pass,
          companies!inner (
            securities_code,
            company_name
          )
        `)
        .eq('date', targetDate)
        .eq('preset_name', 'v2')
        .eq('is_new_filter_pass', true)
        .eq('is_calculation_possible', true)
        .order('discount_ratio', { ascending: false })

      // 割安度閾値超え（新規フィルタ通過を除く）
      const { data: discountRows } = await supabase
        .from('screening_results')
        .select(`
          company_id,
          discount_ratio,
          real_per,
          is_new_filter_pass,
          companies!inner (
            securities_code,
            company_name
          )
        `)
        .eq('date', targetDate)
        .eq('preset_name', 'v2')
        .eq('is_filter_pass', true)
        .eq('is_new_filter_pass', false)
        .gte('discount_ratio', discountThreshold)
        .not('discount_ratio', 'is', null)
        .eq('is_calculation_possible', true)
        .order('discount_ratio', { ascending: false })

      const toStock = (row: {
        company_id: string
        discount_ratio: number | null
        real_per: number | null
        is_new_filter_pass: boolean
        companies: unknown
      }): NotificationStock => {
        const co = (Array.isArray(row.companies) ? row.companies[0] : row.companies) as CoJoin
        return {
          securitiesCode: co?.securities_code ?? null,
          companyName: co?.company_name ?? '',
          discountRatio: row.discount_ratio ?? 0,
          realPer: row.real_per ?? null,
          detailUrl: `${APP_URL}/stock/${co?.securities_code || row.company_id}`,
          isNewFilterPass: row.is_new_filter_pass,
        }
      }

      const newPass = (newPassRows ?? []).map(toStock)
      const discountAlerts = (discountRows ?? []).map(toStock)

      // ウォッチリスト銘柄 or 発掘スコア上位でカタリストが発生した銘柄を取得
      const catalystWindowDate = new Date(targetDate)
      catalystWindowDate.setDate(catalystWindowDate.getDate() - 1)  // 昨日以降の新規開示

      const { data: watchlistItems } = await supabase
        .from('watchlist')
        .select('company_id')
        .eq('user_id', userSetting.user_id)

      const watchlistCompanyIds = (watchlistItems ?? []).map((w: { company_id: string }) => w.company_id)

      // ウォッチリスト銘柄の直近カタリスト（昨日以降）
      const catalystLines: string[] = []
      if (watchlistCompanyIds.length > 0) {
        const { data: catalystRows } = await supabase
          .from('tdnet_disclosures')
          .select(`
            doc_title,
            catalyst_type,
            disclosure_date,
            companies (company_name, securities_code)
          `)
          .in('company_id', watchlistCompanyIds)
          .not('catalyst_type', 'is', null)
          .gte('disclosure_date', catalystWindowDate.toISOString().split('T')[0])

        for (const cr of catalystRows ?? []) {
          const co = (Array.isArray(cr.companies) ? cr.companies[0] : cr.companies) as { company_name: string; securities_code: string | null } | null
          const labelKey = cr.catalyst_type as keyof typeof CATALYST_TYPE_LABELS
          const label = CATALYST_TYPE_LABELS[labelKey] ?? cr.catalyst_type ?? ''
          catalystLines.push(
            `${co?.company_name ?? ''}（${co?.securities_code ?? ''}）: ${label} — ${cr.doc_title}`
          )
        }
      }

      const { success, error } = await sendDailyNotification(
        email!,
        targetDate,
        newPass,
        discountAlerts,
        catalystLines
      )

      if (success) {
        results.notified++
      } else {
        results.errors++
        console.error(`Notification failed for ${email}:`, error)
      }
    }

    console.log('Notification batch v2 complete:', results)
    return NextResponse.json({ success: true, date: targetDate, ...results })
  } catch (err) {
    console.error('Notification batch fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
