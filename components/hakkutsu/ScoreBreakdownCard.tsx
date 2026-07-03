'use client'

import { CATALYST_TYPE_LABELS } from '@/lib/hakkutsu/keyword-classifier'

interface AxisScore {
  score: number
  breakdown: Record<string, { score: number; detail: string }>
}

interface HakkutsuBreakdown {
  a: AxisScore
  b: AxisScore
  c: AxisScore
  d: AxisScore
  e: AxisScore
}

interface Props {
  totalScore: number
  scoreA: number
  scoreB: number
  scoreC: number
  scoreD: number
  scoreE: number
  breakdown: Record<string, unknown> | null
  latestCatalyst?: { type: string; date: string; title: string } | null
}

const AXIS_LABELS = {
  a: { label: '割安', weight: 30, color: 'bg-blue-500' },
  b: { label: '下がらない', weight: 20, color: 'bg-green-500' },
  c: { label: '育っている', weight: 20, color: 'bg-purple-500' },
  d: { label: '不人気', weight: 15, color: 'bg-orange-500' },
  e: { label: 'カタリスト', weight: 15, color: 'bg-red-500' },
} as const

type AxisKey = keyof typeof AXIS_LABELS

function ScoreBar({ score, color }: { score: number; color: string }) {
  return (
    <div className="w-full bg-gray-100 rounded-full h-1.5">
      <div
        className={`h-1.5 rounded-full ${color}`}
        style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
      />
    </div>
  )
}

function AxisRow({
  axisKey,
  score,
  breakdown,
}: {
  axisKey: AxisKey
  score: number
  breakdown: AxisScore | null
}) {
  const { label, weight, color } = AXIS_LABELS[axisKey]

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-2">
          <span className="text-gray-700 font-medium">軸{axisKey.toUpperCase()}：{label}</span>
          <span className="text-xs text-gray-400">（重み{weight}%）</span>
        </div>
        <span className="font-mono font-bold text-gray-900">{score}pt</span>
      </div>
      <ScoreBar score={score} color={color} />
      {breakdown && (
        <div className="pl-2 space-y-0.5">
          {Object.entries(breakdown.breakdown).map(([key, item]) => (
            <p key={key} className="text-xs text-gray-500">
              {item.detail}（{item.score}pt）
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

export function ScoreBreakdownCard({
  totalScore,
  scoreA,
  scoreB,
  scoreC,
  scoreD,
  scoreE,
  breakdown,
  latestCatalyst,
}: Props) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-800">発掘スコア内訳</h3>
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-gray-900">{totalScore}</span>
          <span className="text-sm text-gray-500">/ 100</span>
        </div>
      </div>

      {/* 5軸ミニバー */}
      <div className="mb-4 flex gap-1">
        {(Object.entries(AXIS_LABELS) as [AxisKey, (typeof AXIS_LABELS)[AxisKey]][]).map(
          ([key, { color }]) => {
            const score = key === 'a' ? scoreA : key === 'b' ? scoreB : key === 'c' ? scoreC : key === 'd' ? scoreD : scoreE
            return (
              <div key={key} className="flex-1 text-center">
                <div className="text-xs text-gray-400 mb-0.5">{key.toUpperCase()}</div>
                <div className="h-12 bg-gray-100 rounded relative overflow-hidden">
                  <div
                    className={`absolute bottom-0 w-full ${color}`}
                    style={{ height: `${Math.min(100, Math.max(0, score))}%` }}
                  />
                </div>
                <div className="text-xs font-mono mt-0.5">{score}</div>
              </div>
            )
          }
        )}
      </div>

      {/* 各軸詳細 */}
      <div className="space-y-3">
        <AxisRow axisKey="a" score={scoreA} breakdown={(breakdown?.a as AxisScore) ?? null} />
        <AxisRow axisKey="b" score={scoreB} breakdown={(breakdown?.b as AxisScore) ?? null} />
        <AxisRow axisKey="c" score={scoreC} breakdown={(breakdown?.c as AxisScore) ?? null} />
        <AxisRow axisKey="d" score={scoreD} breakdown={(breakdown?.d as AxisScore) ?? null} />
        <AxisRow axisKey="e" score={scoreE} breakdown={(breakdown?.e as AxisScore) ?? null} />
      </div>

      {/* 直近カタリスト */}
      {latestCatalyst && (
        <div className="mt-3 rounded bg-amber-50 border border-amber-200 px-3 py-2">
          <p className="text-xs font-medium text-amber-800">
            直近カタリスト：{CATALYST_TYPE_LABELS[latestCatalyst.type as keyof typeof CATALYST_TYPE_LABELS] ?? latestCatalyst.type}
          </p>
          <p className="text-xs text-amber-700 mt-0.5">
            {latestCatalyst.date} — {latestCatalyst.title}
          </p>
        </div>
      )}

      {/* 限界の説明（免責フッターとは別） */}
      <p className="mt-3 text-xs text-gray-400 border-t border-gray-100 pt-2">
        このスコアは本書の思考をなぞった候補抽出であり、上昇の保証ではありません。
        最終判断（定性分析・有報精読）は人間の仕事です。
      </p>
    </div>
  )
}
