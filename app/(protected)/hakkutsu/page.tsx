// 発掘スクリーニング（v3）
// ランキングページとは独立したページとして実装

import { createAdminClient } from '@/lib/supabase/server'
import { HakkutsuTable, type HakkutsuRow } from '@/components/hakkutsu/HakkutsuTable'
import { NewEntryList } from '@/components/hakkutsu/NewEntryList'
import { formatDate } from '@/lib/utils/format'
import Link from 'next/link'
import { getUserPlan, FREE_PLAN_LIMITS } from '@/lib/stripe/subscription'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'

export const revalidate = 3600

async function getCurrentUserId(): Promise<string | null> {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}

type CoJoin = { securities_code: string | null; company_name: string; market: string | null }

async function getHakkutsuScores(limit: number): Promise<{
  scores: HakkutsuRow[]
  newEntries: HakkutsuRow[]
  date: string | null
}> {
  const supabase = createAdminClient()

  // 最新日付
  const { data: latest } = await supabase
    .from('hakkutsu_scores')
    .select('date')
    .order('date', { ascending: false })
    .limit(1)
    .single()

  const targetDate = latest?.date
  if (!targetDate) return { scores: [], newEntries: [], date: null }

  // カタリスト情報
  const catalystWindowDate = new Date(targetDate)
  catalystWindowDate.setDate(catalystWindowDate.getDate() - 180)

  const { data, error } = await supabase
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
    .limit(limit)

  if (error || !data) return { scores: [], newEntries: [], date: targetDate }

  // 最新カタリスト
  const companyIds = data.map((r) => r.company_id)
  const { data: catalysts } = companyIds.length > 0
    ? await supabase
        .from('tdnet_disclosures')
        .select('company_id, catalyst_type, disclosure_date, doc_title')
        .in('company_id', companyIds)
        .not('catalyst_type', 'is', null)
        .gte('disclosure_date', catalystWindowDate.toISOString().split('T')[0])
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

  const scores: HakkutsuRow[] = data.map((row) => {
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
      is_new_entry: row.is_new_entry,
      latest_catalyst: catalystMap.get(row.company_id) ?? null,
    }
  })

  const newEntries = scores.filter((s) => s.is_new_entry)

  return { scores, newEntries, date: targetDate }
}

export default async function HakkutsuPage() {
  const userId = await getCurrentUserId()
  const plan = userId ? await getUserPlan(userId) : 'free'
  const isPro = plan === 'pro'
  const limit = isPro ? 100 : FREE_PLAN_LIMITS.rankingLimit

  const { scores, newEntries, date } = await getHakkutsuScores(limit)

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* ヘッダー */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/ranking" className="text-sm text-gray-500 hover:text-blue-600">
              ランキング
            </Link>
            <span className="text-gray-300">/</span>
            <h1 className="text-xl font-bold text-gray-900">発掘スクリーニング</h1>
          </div>
          <p className="text-sm text-gray-500">
            {date ? formatDate(date) : 'データなし'} ／ 発掘スコア降順
          </p>
        </div>
        {!isPro && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 whitespace-nowrap">
            無料プランは上位{FREE_PLAN_LIMITS.rankingLimit}件表示。
            <Link href="/settings" className="ml-1 font-medium underline">プロプランへ</Link>
          </div>
        )}
      </div>

      {/* 仕様上の限界説明文（免責フッターとは別） */}
      <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3">
        <p className="text-xs text-blue-800 font-medium mb-1">このスクリーニングについて</p>
        <p className="text-xs text-blue-700">
          本スコアは「割安 × 下がらない × 育っている × 不人気 × カタリスト」の5軸で機械的に採点した候補抽出です。
          本書のメソッドの定量部分をなぞったものであり、上昇の保証ではありません。
          最終的な投資判断（定性分析・有報精読）は必ず人間が行ってください。
          過去のデータから算出した成長率は将来を保証しません。
        </p>
      </div>

      {/* 新規浮上リスト */}
      {newEntries.length > 0 && (
        <div className="mb-4">
          <NewEntryList entries={newEntries} date={date ?? ''} />
        </div>
      )}

      {/* 発掘テーブル */}
      <HakkutsuTable rows={scores} />

      {/* 免責フッター */}
      <p className="mt-8 text-center text-xs text-gray-400">
        本アプリはデータの表示ツールです。投資判断は自己責任で行ってください。
      </p>
    </div>
  )
}
