// リンチ・チャート設定の取得・保存
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'

async function getAuthUserId(): Promise<string | null> {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const companyId = searchParams.get('companyId')
  const userId = await getAuthUserId()

  if (!companyId || !userId) {
    return NextResponse.json({ error: 'companyId and auth required' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data } = await supabase
    .from('lynch_chart_settings')
    .select('*')
    .eq('company_id', companyId)
    .eq('user_id', userId)
    .single()

  return NextResponse.json({ data: data ?? null })
}

export async function POST(request: Request) {
  const userId = await getAuthUserId()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const { company_id, line_settings, forecast_eps, forecast_bps, target_line_type, target_line_level, target_years } = body

  if (!company_id) {
    return NextResponse.json({ error: 'company_id is required' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('lynch_chart_settings')
    .upsert(
      {
        user_id: userId,
        company_id,
        line_settings,
        forecast_eps,
        forecast_bps,
        target_line_type,
        target_line_level,
        target_years,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,company_id' }
    )
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ data })
}
