// 朝の通知送信バッチ
// Vercel Cron: 毎日 00:00 UTC（09:00 JST）

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { sendDailyNotification, type NotificationStock } from '@/lib/notification/email'

export const maxDuration = 60

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { notified: 0, skipped: 0, errors: 0 }

  try {
    // 最新スクリーニング日付を取得
    const { data: latestData } = await supabase
      .from('screening_results')
      .select('date')
      .order('date', { ascending: false })
      .limit(1)
      .single()

    const targetDate = latestData?.date
    if (!targetDate) {
      return NextResponse.json({ message: 'No screening data' })
    }

    // 通知有効なユーザーを取得
    const { data: usersSettings } = await supabase
      .from('user_settings')
      .select('user_id, notification_email, notification_threshold')
      .eq('notification_enabled', true)
      .not('notification_email', 'is', null)

    if (!usersSettings || usersSettings.length === 0) {
      return NextResponse.json({ message: 'No users with notifications enabled' })
    }

    for (const userSetting of usersSettings) {
      const { notification_email: email, notification_threshold: threshold } = userSetting

      // 新規ネットネット化銘柄
      const { data: newEntries } = await supabase
        .from('screening_results')
        .select(`
          company_id,
          net_net_index,
          is_new_entry,
          companies!inner (
            securities_code,
            company_name
          )
        `)
        .eq('date', targetDate)
        .eq('preset_name', 'shikemoku')
        .eq('is_net_net', true)
        .eq('is_new_entry', true)
        .order('net_net_index', { ascending: true })

      // 閾値割れ銘柄（新規エントリ除く）
      const { data: thresholdAlerts } = await supabase
        .from('screening_results')
        .select(`
          company_id,
          net_net_index,
          is_new_entry,
          companies!inner (
            securities_code,
            company_name
          )
        `)
        .eq('date', targetDate)
        .eq('preset_name', 'shikemoku')
        .eq('is_net_net', false)
        .lte('net_net_index', threshold)
        .not('net_net_index', 'is', null)
        .order('net_net_index', { ascending: true })

      type CoJoin = { securities_code: string | null; company_name: string }

      const toNotificationStock = (row: {
        company_id: string
        net_net_index: number | null
        companies: unknown
      }): NotificationStock => {
        const co = (Array.isArray(row.companies) ? row.companies[0] : row.companies) as CoJoin
        return {
          securitiesCode: co?.securities_code ?? null,
          companyName: co?.company_name ?? '',
          netNetIndex: row.net_net_index ?? 0,
          detailUrl: `${APP_URL}/stock/${co?.securities_code || row.company_id}`,
          isNewEntry: true,
        }
      }

      const newEntriesFormatted = (newEntries ?? []).map(toNotificationStock)
      const thresholdAlertsFormatted = (thresholdAlerts ?? []).map(toNotificationStock)

      const { success, error } = await sendDailyNotification(
        email!,
        targetDate,
        newEntriesFormatted,
        thresholdAlertsFormatted
      )

      if (success) {
        results.notified++
      } else {
        results.errors++
        console.error(`Notification failed for ${email}:`, error)
      }
    }

    console.log('Notification batch complete:', results)
    return NextResponse.json({ success: true, date: targetDate, ...results })
  } catch (err) {
    console.error('Notification batch fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
