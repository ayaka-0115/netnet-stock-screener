import { createAdminClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { SettingsForm } from '@/components/settings/SettingsForm'
// BillingSection（Stripe課金UI）は「販売しない」方針により無効化。
// コードは削除せず保持（components/settings/BillingSection.tsx）。

export const revalidate = 0

async function getUserSettings(userId: string) {
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .single()
  return data
}

async function getCurrentUserId(): Promise<string | null> {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {},
      },
    }
  )
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}

const DEFAULT_SETTINGS = {
  filter_min_market_cap: 10_000_000_000,
  filter_max_pbr: 0.4,
  effective_tax_rate: 0.3062,
  use_forecast_income: true,
  discount_ratio_threshold: 1.0,
  notification_enabled: true,
  notification_email: '',
}

export default async function SettingsPage() {
  const userId = await getCurrentUserId()
  if (!userId) return null

  const settings = await getUserSettings(userId)

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <h1 className="mb-6 text-xl font-bold text-gray-900">設定</h1>
      <SettingsForm
        userId={userId}
        initialSettings={settings ?? DEFAULT_SETTINGS}
      />
    </div>
  )
}
