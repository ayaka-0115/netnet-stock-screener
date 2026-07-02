import Link from 'next/link'
import type { RankingRow } from '@/lib/supabase/queries'
import { NetNetBadge } from './NetNetBadge'
import { formatBillion, formatIndex } from '@/lib/utils/format'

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
            <NetNetBadge isNetNet={row.is_net_net} isNew={row.is_new_entry} />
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
            {row.net_net_index !== null ? formatIndex(row.net_net_index) : '—'}
          </p>
          <p className="text-xs text-gray-400">指数</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-600">
        <div>
          <span className="text-gray-400">NCAV </span>
          {row.net_current_asset_value !== null
            ? formatBillion(row.net_current_asset_value)
            : '—'}
        </div>
        <div>
          <span className="text-gray-400">時価総額 </span>
          {row.market_cap !== null ? formatBillion(row.market_cap) : '—'}
        </div>
      </div>
    </Link>
  )
}
