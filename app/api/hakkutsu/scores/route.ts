// 発掘スコアAPI
// GET /api/hakkutsu/scores?date=YYYY-MM-DD&limit=50&new_only=1

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function GET(request: Request) {
  const cookieStore = await cookies()
  const supabase = createAdminClient()

  // 認証確認
  const authClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await authClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const url = new URL(request.url)
  const limitParam = parseInt(url.searchParams.get('limit') ?? '50')
  const newOnly = url.searchParams.get('new_only') === '1'
  const companyId = url.searchParams.get('company_id')

  // 日付の決定
  let targetDate = url.searchParams.get('date')
  if (!targetDate) {
    const { data: latest } = await supabase
      .from('hakkutsu_scores')
      .select('date')
      .order('date', { ascending: false })
      .limit(1)
      .single()
    targetDate = latest?.date ?? null
  }
  if (!targetDate) return NextResponse.json({ scores: [], date: null })

  if (companyId) {
    // 単一銘柄の発掘スコア詳細
    const { data } = await supabase
      .from('hakkutsu_scores')
      .select('*')
      .eq('company_id', companyId)
      .eq('date', targetDate)
      .single()
    return NextResponse.json({ score: data, date: targetDate })
  }

  // ランキング一覧
  let query = supabase
    .from('hakkutsu_scores')
    .select(`
      company_id,
      total_score,
      score_a,
      score_b,
      score_c,
      score_d,
      score_e,
      breakdown,
      is_new_entry,
      date,
      companies!inner (
        securities_code,
        company_name,
        market
      )
    `)
    .eq('date', targetDate)
    .not('total_score', 'is', null)
    .order('total_score', { ascending: false })
    .limit(limitParam)

  if (newOnly) query = query.eq('is_new_entry', true)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // catalyst_typeの最新情報をまとめて取得
  const companyIds = (data ?? []).map((r) => r.company_id)
  const { data: catalysts } = companyIds.length > 0
    ? await supabase
        .from('tdnet_disclosures')
        .select('company_id, catalyst_type, disclosure_date, doc_title')
        .in('company_id', companyIds)
        .not('catalyst_type', 'is', null)
        .gte('disclosure_date', new Date(Date.now() - 180 * 86400000).toISOString().split('T')[0])
        .order('disclosure_date', { ascending: false })
    : { data: [] }

  const catalystMap = new Map<string, { type: string; date: string; title: string }>()
  for (const c of catalysts ?? []) {
    if (!catalystMap.has(c.company_id)) {
      catalystMap.set(c.company_id, {
        type: c.catalyst_type!,
        date: c.disclosure_date,
        title: c.doc_title,
      })
    }
  }

  type CoJoin = { securities_code: string | null; company_name: string; market: string | null }
  const scores = (data ?? []).map((row) => {
    const co = (Array.isArray(row.companies) ? row.companies[0] : row.companies) as unknown as CoJoin
    return {
      company_id: row.company_id,
      securities_code: co?.securities_code ?? null,
      company_name: co?.company_name ?? '',
      market: co?.market ?? null,
      total_score: row.total_score,
      score_a: row.score_a,
      score_b: row.score_b,
      score_c: row.score_c,
      score_d: row.score_d,
      score_e: row.score_e,
      breakdown: row.breakdown,
      is_new_entry: row.is_new_entry,
      latest_catalyst: catalystMap.get(row.company_id) ?? null,
    }
  })

  return NextResponse.json({ scores, date: targetDate })
}
