import { getRankingData, getLatestScreeningDate } from '@/lib/supabase/queries'
import { StockCard } from '@/components/ranking/StockCard'
import { formatDate, formatIndex, formatAmount } from '@/lib/utils/format'
import Link from 'next/link'

export const revalidate = 3600 // 1時間キャッシュ

export default async function RankingPage() {
  const latestDate = await getLatestScreeningDate()
  const allRows = latestDate ? await getRankingData(latestDate) : []
  const top50 = allRows.slice(0, 50)
  const netNetRows = allRows.filter((r) => r.is_net_net)

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* ヘッダーエリア */}
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">ネットネット指数ランキング</h1>
          <p className="text-sm text-gray-500">
            データ日付: {latestDate ? formatDate(latestDate) : 'データなし'} ／
            全{allRows.length}社 ／ NN該当:{netNetRows.length}社
          </p>
        </div>
      </div>

      {allRows.length === 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
          <p>スクリーニングデータがまだありません。</p>
          <p className="mt-1 text-sm">データ取得バッチの完了後にご確認ください。</p>
        </div>
      )}

      {/* 上位50件カード（スマホ優先） */}
      {top50.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-base font-semibold text-gray-800">
            上位50件
            <span className="ml-2 text-xs text-gray-500">（指数昇順）</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {top50.map((row, i) => (
              <StockCard key={row.company_id} row={row} rank={i + 1} />
            ))}
          </div>
        </section>
      )}

      {/* 全件テーブル */}
      {allRows.length > 0 && (
        <section>
          <h2 className="mb-3 text-base font-semibold text-gray-800">
            全件一覧
            <span className="ml-2 text-xs text-gray-500">（{allRows.length}社）</span>
          </h2>
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-3 py-3 text-right font-medium">#</th>
                  <th className="px-3 py-3 text-left font-medium">コード</th>
                  <th className="px-3 py-3 text-left font-medium">銘柄名</th>
                  <th className="px-3 py-3 text-left font-medium hidden md:table-cell">市場</th>
                  <th className="px-3 py-3 text-right font-medium">指数</th>
                  <th className="px-3 py-3 text-right font-medium hidden sm:table-cell">NCAV</th>
                  <th className="px-3 py-3 text-right font-medium hidden sm:table-cell">時価総額</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {allRows.map((row, i) => (
                  <tr
                    key={row.company_id}
                    className={`hover:bg-blue-50 ${row.is_net_net ? 'bg-green-50' : ''}`}
                  >
                    <td className="px-3 py-2 text-right text-gray-400 text-xs">{i + 1}</td>
                    <td className="px-3 py-2 font-mono text-xs text-gray-600">
                      {row.securities_code || '—'}
                    </td>
                    <td className="px-3 py-2">
                      <Link
                        href={`/stock/${row.securities_code || row.company_id}`}
                        className="font-medium text-gray-900 hover:text-blue-600"
                      >
                        {row.company_name}
                      </Link>
                      {row.is_new_entry && (
                        <span className="ml-1 rounded bg-orange-100 px-1 py-0.5 text-xs text-orange-700">
                          NEW
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-500 hidden md:table-cell">
                      {row.market || '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-blue-700">
                      {row.net_net_index !== null ? formatIndex(row.net_net_index) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-xs text-gray-600 hidden sm:table-cell">
                      {formatAmount(row.net_current_asset_value)}
                    </td>
                    <td className="px-3 py-2 text-right text-xs text-gray-600 hidden sm:table-cell">
                      {formatAmount(row.market_cap)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
