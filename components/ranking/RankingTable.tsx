import Link from 'next/link'
import type { RankingRow, RankingTab } from '@/lib/supabase/queries'
import { formatBillion, formatPercent } from '@/lib/utils/format'

interface Props {
  rows: RankingRow[]
  tab: RankingTab
  isPro: boolean
}

function fmtRatio(v: number | null): string {
  if (v === null) return '—'
  return v.toFixed(2) + '倍'
}

function fmtPer(v: number | null): string {
  if (v === null) return '—'
  return v.toFixed(1) + '倍'
}

// 予想純利益を開示していない企業が大半のため、real_per（予想ベース）がnullの場合は
// real_per_actual（実績ベース）を表示する。実績ベースの場合は「実績」と付記する。
function fmtRealPer(row: RankingRow): string {
  if (row.real_per !== null) return fmtPer(row.real_per)
  if (row.real_per_actual !== null) return `${fmtPer(row.real_per_actual)}（実績）`
  return '—'
}

function fmtDiscount(v: number | null): string {
  if (v === null) return '—'
  return v.toFixed(2)
}

function primaryValue(row: RankingRow, tab: RankingTab): string {
  switch (tab) {
    case 'discount_ratio': return fmtDiscount(row.discount_ratio)
    case 'real_per':       return fmtRealPer(row)
    case 'normal_per':     return fmtPer(row.normal_per)
    case 'pbr':            return fmtRatio(row.pbr)
    case 'ytd_low':
    case 'w52_low':
    case 'decline_1y':     return row.close_price ? `¥${row.close_price.toLocaleString()}` : '—'
    default:               return fmtDiscount(row.discount_ratio)
  }
}

function primaryLabel(tab: RankingTab): string {
  switch (tab) {
    case 'discount_ratio': return '割安度'
    case 'real_per':       return '実質的PER'
    case 'normal_per':     return '通常PER'
    case 'pbr':            return 'PBR'
    case 'ytd_low':
    case 'w52_low':
    case 'decline_1y':     return '株価'
    default:               return '割安度'
  }
}

export function RankingTable({ rows, tab, isPro }: Props) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-gray-50 text-xs text-gray-500">
          <tr>
            <th className="px-3 py-3 text-right font-medium">#</th>
            <th className="px-3 py-3 text-left font-medium">コード</th>
            <th className="px-3 py-3 text-left font-medium">銘柄名</th>
            <th className="px-3 py-3 text-left font-medium hidden md:table-cell">市場</th>
            <th className="px-3 py-3 text-right font-medium">{primaryLabel(tab)}</th>
            <th className="px-3 py-3 text-right font-medium hidden sm:table-cell">割安度</th>
            <th className="px-3 py-3 text-right font-medium hidden sm:table-cell">実質的PER</th>
            <th className="px-3 py-3 text-right font-medium hidden lg:table-cell">時価総額</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((row, i) => (
            <tr
              key={row.company_id}
              className="hover:bg-blue-50"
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
                {row.is_new_filter_pass && (
                  <span className="ml-1 rounded bg-orange-100 px-1 py-0.5 text-xs text-orange-700">
                    NEW
                  </span>
                )}
                {row.is_low_precision && (
                  <span className="ml-1 rounded bg-yellow-100 px-1 py-0.5 text-xs text-yellow-700">
                    低精度
                  </span>
                )}
              </td>
              <td className="px-3 py-2 text-xs text-gray-500 hidden md:table-cell">
                {row.market || '—'}
              </td>
              <td className="px-3 py-2 text-right font-bold text-blue-700">
                {primaryValue(row, tab)}
              </td>
              <td className="px-3 py-2 text-right text-xs text-gray-600 hidden sm:table-cell">
                {fmtDiscount(row.discount_ratio)}
              </td>
              <td className="px-3 py-2 text-right text-xs text-gray-600 hidden sm:table-cell">
                {fmtRealPer(row)}
              </td>
              <td className="px-3 py-2 text-right text-xs text-gray-600 hidden lg:table-cell">
                {row.market_cap ? formatBillion(row.market_cap) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
