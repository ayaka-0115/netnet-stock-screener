'use client'

import Link from 'next/link'
import { CATALYST_TYPE_LABELS } from '@/lib/hakkutsu/keyword-classifier'

interface NewEntry {
  company_id: string
  securities_code: string | null
  company_name: string
  total_score: number
  latest_catalyst: { type: string; date: string } | null
}

interface Props {
  entries: NewEntry[]
  date: string
}

export function NewEntryList({ entries, date }: Props) {
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-center text-sm text-gray-500">
        本日の新規浮上銘柄はありません
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-3">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-sm font-semibold text-red-800">新規浮上リスト</span>
        <span className="text-xs text-red-600">{date} — 昨日まで圏外→今日スコア上位</span>
      </div>
      <div className="space-y-1.5">
        {entries.map((e) => (
          <div key={e.company_id} className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Link
                href={`/stock/${e.securities_code || e.company_id}`}
                className="text-sm font-medium text-red-900 hover:underline"
              >
                {e.company_name}
              </Link>
              {e.securities_code && (
                <span className="text-xs text-red-500 font-mono">{e.securities_code}</span>
              )}
              {e.latest_catalyst && (
                <span className="text-xs bg-amber-100 text-amber-700 rounded px-1.5 py-0.5">
                  {CATALYST_TYPE_LABELS[e.latest_catalyst.type as keyof typeof CATALYST_TYPE_LABELS] ??
                    e.latest_catalyst.type}
                </span>
              )}
            </div>
            <span className="text-sm font-bold text-red-700 font-mono shrink-0">
              {e.total_score}pt
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-red-400">
        暴落局面での新規発掘銘柄。事実のみ表示。投資判断は有報精読と自己責任で。
      </p>
    </div>
  )
}
