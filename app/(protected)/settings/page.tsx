import { createAdminClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { SettingsForm } from '@/components/settings/SettingsForm'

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
  preset_name: 'shikemoku',
  multiplier_cash: 1.0,
  multiplier_receivables: 0.85,
  multiplier_inventories: 0.5,
  multiplier_other_current: 0.5,
  multiplier_investment_securities: 1.0,
  notification_threshold: 1.0,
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
