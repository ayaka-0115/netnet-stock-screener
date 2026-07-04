import Link from 'next/link'
import type { RankingRow } from '@/lib/supabase/queries'
import { formatBillion } from '@/lib/utils/format'

function fmtDiscount(v: number | null): string {
  if (v === null) return '—'
  return v.toFixed(2)
}

// 予想純利益を開示していない企業が大半のため、real_per（予想ベース）がnullの場合は
// real_per_actual（実績ベース）にフォールバックする
function fmtRealPer(row: RankingRow): string {
  if (row.real_per !== null) return row.real_per.toFixed(1) + '倍'
  if (row.real_per_actual !== null) return row.real_per_actual.toFixed(1) + '倍（実績）'
  return '—'
}

export function StockCard({ row, rank }: { row: RankingRow; rank: number }) {
  const code = row.securities_code || row.company_id

  return (
    <Link
      href={`/stock/${code}`}
      className="block rounded-lg border border-gray-200 bg-white p-4 shadow-sm hover:border-blue-300 hover:shadow transition-all"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-gray-400">#{rank}</span>
            {row.securities_code && (
              <span className="text-xs font-mono text-gray-500">{row.securities_code}</span>
            )}
            {row.is_new_filter_pass && (
              <span className="rounded bg-orange-100 px-1 py-0.5 text-xs text-orange-700">NEW</span>
            )}
            {row.is_low_precision && (
              <span className="rounded bg-yellow-100 px-1 py-0.5 text-xs text-yellow-700">低精度</span>
            )}
          </div>
          <p className="mt-1 font-semibold text-gray-900 truncate text-sm">
            {row.company_name}
          </p>
          {row.market && (
            <p className="text-xs text-gray-500">{row.market}</p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className="text-xl font-bold text-blue-700">
            {fmtDiscount(row.discount_ratio)}
          </p>
          <p className="text-xs text-gray-400">割安度</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-600">
        <div>
          <span className="text-gray-400">実質的PER </span>
          {fmtRealPer(row)}
        </div>
        <div>
          <span className="text-gray-400">時価総額 </span>
          {row.market_cap !== null ? formatBillion(row.market_cap) : '—'}
        </div>
      </div>
    </Link>
  )
}
