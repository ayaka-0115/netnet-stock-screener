// プラン判定ユーティリティ
// 販売しない方針により無効化（呼び出し元なし）。将来課金を再開する場合に備えて残している。

import { createAdminClient } from '@/lib/supabase/server'

export type Plan = 'free' | 'pro'

export async function getUserPlan(userId: string): Promise<Plan> {
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('subscriptions')
    .select('plan, status, current_period_end')
    .eq('user_id', userId)
    .single()

  if (!data) return 'free'
  if (data.status !== 'active') return 'free'
  if (data.current_period_end && new Date(data.current_period_end) < new Date()) return 'free'
  return data.plan as Plan
}

// 無料プランの制限
export const FREE_PLAN_LIMITS = {
  rankingLimit: 10, // ランキング上位10件のみ表示
}
