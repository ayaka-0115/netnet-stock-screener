'use client'

import {
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts'
import type { LynchChartPoint, TargetPriceResult, LineSettings } from '@/lib/lynch/types'
import { toLog2, fromLog2, generateLog2Ticks } from '@/lib/lynch/calculator'

interface Props {
  data: LynchChartPoint[]
  settings: LineSettings
  targetPrice: TargetPriceResult | null
  priceRange: { earliest: string | null; latest: string | null } | null
  companyName: string
}

const LINE_COLORS = {
  price:         '#1d4ed8',
  per_low:       '#ef4444',
  per_avg:       '#f97316',
  per_high:      '#fbbf24',
  pbr_low:       '#22c55e',
  pbr_avg:       '#16a34a',
  pbr_high:      '#15803d',
  nopat_low:     '#8b5cf6',
  nopat_avg:     '#7c3aed',
  nopat_high:    '#6d28d9',
  psr_low:       '#06b6d4',
  psr_avg:       '#0891b2',
  psr_high:      '#0e7490',
  dividend_low:  '#ec4899',
  dividend_avg:  '#db2777',
  dividend_high: '#be185d',
  cash_line:     '#6b7280',
}

// チャートデータを対数2スケールに変換
function transformToLog2(points: LynchChartPoint[]): Record<string, number | undefined>[] {
  return points.map((p) => {
    const out: Record<string, number | undefined> = {
      timestamp: p.timestamp,
    }
    const fields = [
      'price', 'per_low', 'per_avg', 'per_high',
      'pbr_low', 'pbr_avg', 'pbr_high',
      'nopat_low', 'nopat_avg', 'nopat_high',
      'psr_low', 'psr_avg', 'psr_high',
      'dividend_low', 'dividend_avg', 'dividend_high',
      'cash_line',
    ] as const
    for (const f of fields) {
      const v = (p as unknown as Record<string, unknown>)[f]
      if (typeof v === 'number' && v > 0) {
        out[f] = toLog2(v)
      }
    }
    return out
  })
}

function formatYTick(log2Val: number): string {
  const val = fromLog2(log2Val)
  if (val >= 10000) return `¥${(val / 10000).toFixed(1)}万`
  if (val >= 1000) return `¥${val.toLocaleString()}`
  return `¥${Math.round(val)}`
}

function formatXTick(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}`
}

// 年の境界となるタイムスタンプ（x軸の年グリッド用）
function getYearTimestamps(data: LynchChartPoint[]): number[] {
  if (data.length === 0) return []
  const minTs = data[0].timestamp
  const maxTs = data[data.length - 1].timestamp
  const minYear = new Date(minTs).getFullYear()
  const maxYear = new Date(maxTs).getFullYear()
  const ticks: number[] = []
  for (let y = minYear; y <= maxYear; y++) {
    ticks.push(new Date(`${y}-01-01`).getTime())
  }
  return ticks
}

export function LynchChart({ data, settings, targetPrice, priceRange, companyName }: Props) {
  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-gray-300 text-sm text-gray-500">
        データがありません。EDINETの年次データ取得後に表示されます。
      </div>
    )
  }

  // y軸レンジ計算
  const allValues: number[] = []
  for (const p of data) {
    const candidates = [
      p.price, p.per_low, p.per_avg, p.per_high,
      p.pbr_low, p.pbr_avg, p.pbr_high,
    ]
    for (const v of candidates) {
      if (v !== undefined && v > 0) allValues.push(v)
    }
  }
  if (targetPrice?.buyLine) allValues.push(targetPrice.buyLine)
  if (targetPrice?.sellLine) allValues.push(targetPrice.sellLine)

  const minVal = allValues.length > 0 ? Math.min(...allValues) * 0.8 : 1
  const maxVal = allValues.length > 0 ? Math.max(...allValues) * 1.2 : 10000
  const log2Ticks = generateLog2Ticks(minVal, maxVal)
  const yDomain: [number, number] = [toLog2(minVal), toLog2(maxVal)]

  const transformed = transformToLog2(data)
  const xTicks = getYearTimestamps(data)

  const buyLog2 = targetPrice?.buyLine ? toLog2(targetPrice.buyLine) : undefined
  const sellLog2 = targetPrice?.sellLine ? toLog2(targetPrice.sellLine) : undefined

  return (
    <div className="w-full">
      {/* データ期間の注記 */}
      {priceRange?.earliest && (
        <p className="mb-1 text-xs text-gray-400">
          株価データ: {priceRange.earliest} 〜 {priceRange.latest ?? '最新'}
          （J-Quants無料プラン・約12週遅延）
        </p>
      )}

      <ResponsiveContainer width="100%" height={400}>
        <ComposedChart data={transformed} margin={{ top: 8, right: 16, bottom: 8, left: 56 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis
            dataKey="timestamp"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            ticks={xTicks}
            tickFormatter={formatXTick}
            tick={{ fontSize: 10 }}
          />
          <YAxis
            type="number"
            domain={yDomain}
            ticks={log2Ticks.map(toLog2)}
            tickFormatter={formatYTick}
            tick={{ fontSize: 10 }}
            width={56}
          />
          <Tooltip
            content={<CustomTooltip />}
          />
          <Legend wrapperStyle={{ fontSize: 10 }} />

          {/* 月次株価 */}
          <Line
            dataKey="price"
            name="株価"
            stroke={LINE_COLORS.price}
            dot={false}
            strokeWidth={1.5}
            connectNulls
          />

          {/* PERライン */}
          {settings.per.enabled && settings.per.low !== null && (
            <Line dataKey="per_low" name={`PER安値×${settings.per.low}`} stroke={LINE_COLORS.per_low} dot={false} strokeDasharray="4 2" strokeWidth={1} connectNulls />
          )}
          {settings.per.enabled && settings.per.avg !== null && (
            <Line dataKey="per_avg" name={`PER平均×${settings.per.avg}`} stroke={LINE_COLORS.per_avg} dot={false} strokeDasharray="4 2" strokeWidth={1.5} connectNulls />
          )}
          {settings.per.enabled && settings.per.high !== null && (
            <Line dataKey="per_high" name={`PER高値×${settings.per.high}`} stroke={LINE_COLORS.per_high} dot={false} strokeDasharray="4 2" strokeWidth={1} connectNulls />
          )}

          {/* PBRライン */}
          {settings.pbr.enabled && settings.pbr.low !== null && (
            <Line dataKey="pbr_low" name={`PBR安値×${settings.pbr.low}`} stroke={LINE_COLORS.pbr_low} dot={false} strokeDasharray="2 3" strokeWidth={1} connectNulls />
          )}
          {settings.pbr.enabled && settings.pbr.avg !== null && (
            <Line dataKey="pbr_avg" name={`PBR平均×${settings.pbr.avg}`} stroke={LINE_COLORS.pbr_avg} dot={false} strokeDasharray="2 3" strokeWidth={1.5} connectNulls />
          )}
          {settings.pbr.enabled && settings.pbr.high !== null && (
            <Line dataKey="pbr_high" name={`PBR高値×${settings.pbr.high}`} stroke={LINE_COLORS.pbr_high} dot={false} strokeDasharray="2 3" strokeWidth={1} connectNulls />
          )}

          {/* NOPATライン */}
          {settings.nopat.enabled && settings.nopat.avg !== null && (
            <Line dataKey="nopat_avg" name={`NOPAT平均×${settings.nopat.avg}`} stroke={LINE_COLORS.nopat_avg} dot={false} strokeDasharray="5 2" strokeWidth={1.5} connectNulls />
          )}

          {/* PSRライン */}
          {settings.psr.enabled && settings.psr.avg !== null && (
            <Line dataKey="psr_avg" name={`PSR平均×${settings.psr.avg}`} stroke={LINE_COLORS.psr_avg} dot={false} strokeDasharray="5 2" strokeWidth={1.5} connectNulls />
          )}

          {/* 配当ライン */}
          {settings.dividend.enabled && settings.dividend.avg !== null && (
            <Line dataKey="dividend_avg" name={`配当利回り${settings.dividend.avg}%`} stroke={LINE_COLORS.dividend_avg} dot={false} strokeDasharray="6 2" strokeWidth={1.5} connectNulls />
          )}

          {/* 現預金ライン */}
          {settings.cash.enabled && (
            <Line dataKey="cash_line" name={`現預金×${settings.cash.multiplier}`} stroke={LINE_COLORS.cash_line} dot={false} strokeDasharray="2 2" strokeWidth={1} connectNulls />
          )}

          {/* 目標株価ライン */}
          {buyLog2 !== undefined && (
            <ReferenceLine
              y={buyLog2}
              stroke="#16a34a"
              strokeWidth={2}
              strokeDasharray="none"
              label={{ value: `買いライン ¥${targetPrice!.buyLine!.toLocaleString()}`, position: 'right', fontSize: 10, fill: '#16a34a' }}
            />
          )}
          {sellLog2 !== undefined && (
            <ReferenceLine
              y={sellLog2}
              stroke="#dc2626"
              strokeWidth={2}
              strokeDasharray="none"
              label={{ value: `売りライン ¥${targetPrice!.sellLine!.toLocaleString()}`, position: 'right', fontSize: 10, fill: '#dc2626' }}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>

      <p className="mt-1 text-center text-xs text-gray-400">
        縦軸：対数スケール（基数2）　※本アプリはデータ表示ツールです。投資判断は自己責任で行ってください。
      </p>
    </div>
  )
}

function CustomTooltip({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: number
}) {
  if (!active || !payload || payload.length === 0) return null
  const date = label ? new Date(label).toLocaleDateString('ja-JP', { year: 'numeric', month: 'short' }) : ''
  return (
    <div className="rounded bg-white border border-gray-200 shadow p-2 text-xs">
      <p className="font-medium text-gray-700 mb-1">{date}</p>
      {payload.map((entry) => (
        <p key={entry.name} style={{ color: entry.color }}>
          {entry.name}: ¥{Math.round(fromLog2(entry.value)).toLocaleString()}
        </p>
      ))}
    </div>
  )
}
