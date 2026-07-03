'use client'

import Link from 'next/link'
import { CATALYST_TYPE_LABELS } from '@/lib/hakkutsu/keyword-classifier'

export interface HakkutsuRow {
  company_id: string
  securities_code: string | null
  company_name: string
  market: string | null
  total_score: number
  score_a: number
  score_b: number
  score_c: number
  score_d: number
  score_e: number
  is_new_entry: boolean
  latest_catalyst: { type: string; date: string; title: string } | null
}

interface Props {
  rows: HakkutsuRow[]
}

const AXIS_COLORS = {
  a: 'bg-blue-500',
  b: 'bg-green-500',
  c: 'bg-purple-500',
  d: 'bg-orange-500',
  e: 'bg-red-500',
} as const

function MiniScoreBar({ scores }: { scores: [number, number, number, number, number] }) {
  const axes = ['a', 'b', 'c', 'd', 'e'] as const
  return (
    <div className="flex gap-0.5 items-end h-5">
      {axes.map((ax, i) => (
        <div
          key={ax}
          title={`軸${ax.toUpperCase()}: ${scores[i]}pt`}
          className={`w-2.5 rounded-sm ${AXIS_COLORS[ax]}`}
          style={{ height: `${Math.max(4, scores[i] / 100 * 20)}px` }}
        />
      ))}
    </div>
  )
}

function ScoreBadge({ score }: { score: number }) {
  const color =
    score >= 70
      ? 'bg-red-100 text-red-700'
      : score >= 50
      ? 'bg-amber-100 text-amber-700'
      : 'bg-gray-100 text-gray-600'

  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-sm font-bold ${color}`}>
      {score}
    </span>
  )
}

export function HakkutsuTable({ rows }: Props) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
        <p>発掘スコアデータがまだありません。</p>
        <p className="mt-1 text-sm">データ取得バッチ完了後にご確認ください。</p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 border-b border-gray-200">
          <tr>
            <th className="px-3 py-2 text-left font-medium text-gray-600">#</th>
            <th className="px-3 py-2 text-left font-medium text-gray-600">銘柄</th>
            <th className="px-3 py-2 text-center font-medium text-gray-600">スコア</th>
            <th className="px-3 py-2 text-center font-medium text-gray-600">5軸</th>
            <th className="px-3 py-2 text-center font-medium text-gray-600">カタリスト</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((row, idx) => (
            <tr key={row.company_id} className="hover:bg-gray-50 transition-colors">
              <td className="px-3 py-2.5 text-gray-400 font-mono text-xs">{idx + 1}</td>
              <td className="px-3 py-2.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {row.is_new_entry && (
                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-700">
                      新規浮上
                    </span>
                  )}
                  <Link
                    href={`/stock/${row.securities_code || row.company_id}`}
                    className="font-medium text-gray-900 hover:text-blue-600 hover:underline"
                  >
                    {row.company_name}
                  </Link>
                  {row.securities_code && (
                    <span className="text-xs text-gray-400 font-mono">{row.securities_code}</span>
                  )}
                  {row.market && (
                    <span className="text-xs text-gray-400">{row.market}</span>
                  )}
                </div>
              </td>
              <td className="px-3 py-2.5 text-center">
                <ScoreBadge score={row.total_score} />
              </td>
              <td className="px-3 py-2.5">
                <div className="flex justify-center">
                  <MiniScoreBar
                    scores={[row.score_a, row.score_b, row.score_c, row.score_d, row.score_e]}
                  />
                </div>
              </td>
              <td className="px-3 py-2.5 text-center">
                {row.latest_catalyst ? (
                  <span
                    title={`${row.latest_catalyst.date}: ${row.latest_catalyst.title}`}
                    className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700"
                  >
                    {CATALYST_TYPE_LABELS[row.latest_catalyst.type as keyof typeof CATALYST_TYPE_LABELS] ??
                      row.latest_catalyst.type}
                  </span>
                ) : (
                  <span className="text-xs text-gray-300">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
