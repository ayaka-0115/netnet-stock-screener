import { createAdminClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { formatDate } from '@/lib/utils/format'
import Link from 'next/link'
import { CatalystMemoEditor } from '@/components/watchlist/CatalystMemoEditor'

export const revalidate = 0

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

export default async function WatchlistPage() {
  const userId = await getCurrentUserId()
  if (!userId) return null

  const supabase = createAdminClient()
  const { data: items } = await supabase
    .from('watchlist')
    .select(`
      id,
      catalyst_memo,
      created_at,
      companies!inner (
        id,
        securities_code,
        company_name,
        market
      )
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  type CompanyRow = { id: string; securities_code: string | null; company_name: string; market: string | null }
  const getCompany = (companies: unknown): CompanyRow => {
    const co = (Array.isArray(companies) ? companies[0] : companies) as CompanyRow
    return co
  }

  // 各銘柄の最新スクリーニング結果を取得
  const companyIds = (items ?? []).map((i) => getCompany(i.companies).id)
  let screeningMap: Record<string, { discount_ratio: number | null; real_per: number | null; date: string }> = {}

  if (companyIds.length > 0) {
    const { data: latestDate } = await supabase
      .from('screening_results')
      .select('date')
      .eq('preset_name', 'v2')
      .order('date', { ascending: false })
      .limit(1)
      .single()

    if (latestDate) {
      const { data: screenings } = await supabase
        .from('screening_results')
        .select('company_id, discount_ratio, real_per, date')
        .in('company_id', companyIds)
        .eq('date', latestDate.date)
        .eq('preset_name', 'v2')

      screeningMap = Object.fromEntries(
        (screenings ?? []).map((s) => [s.company_id, s])
      )
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="mb-4 text-xl font-bold text-gray-900">ウォッチリスト</h1>

      {(!items || items.length === 0) && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
          <p>ウォッチリストに銘柄がありません。</p>
          <Link href="/ranking" className="mt-2 block text-blue-600 hover:underline">
            ランキングから追加する
          </Link>
        </div>
      )}

      <div className="space-y-4">
        {(items ?? []).map((item) => {
          const co = getCompany(item.companies)
          const screening = screeningMap[co.id]

          return (
            <div
              key={item.id}
              className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    {co.securities_code && (
                      <span className="font-mono">{co.securities_code}</span>
                    )}
                    {co.market && <span>{co.market}</span>}
                  </div>
                  <Link
                    href={`/stock/${co.securities_code || co.id}`}
                    className="font-semibold text-gray-900 hover:text-blue-600"
                  >
                    {co.company_name}
                  </Link>
                </div>
                {screening && (
                  <div className="text-right shrink-0">
                    <p className="text-xs text-gray-400">割安度</p>
                    <p className="text-lg font-bold text-blue-700">
                      {screening.discount_ratio !== null
                        ? screening.discount_ratio.toFixed(2)
                        : '—'}
                    </p>
                    <p className="text-xs text-gray-400">{formatDate(screening.date)}</p>
                  </div>
                )}
              </div>
              <CatalystMemoEditor
                watchlistId={item.id}
                initialMemo={item.catalyst_memo ?? ''}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
