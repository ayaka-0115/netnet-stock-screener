'use client'

import { useState } from 'react'
import type { LineSettings, LineType, LineLevel, ForecastEntry, TargetPriceResult } from '@/lib/lynch/types'
import { calcTargetPrice } from '@/lib/lynch/calculator'
import type { AnnualFinancial } from '@/lib/lynch/types'

interface Props {
  companyId: string
  annuals: AnnualFinancial[]
  settings: LineSettings
  forecasts: ForecastEntry[]
  targetLineType: LineType
  targetLineLevel: LineLevel
  targetYears: number
  onSettingsChange: (settings: LineSettings) => void
  onForecastsChange: (forecasts: ForecastEntry[]) => void
  onTargetChange: (type: LineType, level: LineLevel, years: number) => void
  targetPrice: TargetPriceResult | null
}

const LINE_LABELS: Record<LineType, string> = {
  per:      'PER',
  pbr:      'PBR',
  nopat:    'NOPAT倍率',
  psr:      'PSR',
  dividend: '配当利回り',
  cash:     '現預金',
}

export function LynchChartSettings({
  companyId,
  annuals,
  settings,
  forecasts,
  targetLineType,
  targetLineLevel,
  targetYears,
  onSettingsChange,
  onForecastsChange,
  onTargetChange,
  targetPrice,
}: Props) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const toggleLine = (lineType: LineType) => {
    const next = { ...settings }
    if (lineType === 'cash') {
      ;(next.cash as { enabled: boolean }).enabled = !next.cash.enabled
    } else {
      const ls = next[lineType] as { enabled: boolean }
      ls.enabled = !ls.enabled
    }
    onSettingsChange(next)
  }

  const updateMultiplier = (lineType: Exclude<LineType, 'cash'>, level: LineLevel, value: string) => {
    const num = parseFloat(value)
    const next = { ...settings }
    ;(next[lineType] as unknown as Record<string, number | null>)[level] = isNaN(num) ? null : num
    onSettingsChange(next)
  }

  const updateCashMultiplier = (value: string) => {
    const num = parseFloat(value)
    const next = { ...settings, cash: { ...settings.cash, multiplier: isNaN(num) ? 1.0 : num } }
    onSettingsChange(next)
  }

  const addForecast = () => {
    const nextYear = new Date().getFullYear() + 1
    const existing = forecasts.find((f) => f.year === nextYear)
    if (!existing) {
      onForecastsChange([...forecasts, { year: nextYear, eps: null, bps: null }])
    }
  }

  const updateForecast = (year: number, field: 'eps' | 'bps', value: string) => {
    const num = parseFloat(value)
    const next = forecasts.map((f) =>
      f.year === year ? { ...f, [field]: isNaN(num) ? null : num } : f
    )
    onForecastsChange(next)
  }

  const removeForecast = (year: number) => {
    onForecastsChange(forecasts.filter((f) => f.year !== year))
  }

  const save = async () => {
    setSaving(true)
    try {
      await fetch('/api/lynch/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_id: companyId,
          line_settings: settings,
          forecast_eps: forecasts.map((f) => ({ year: f.year, eps: f.eps })),
          forecast_bps: forecasts.map((f) => ({ year: f.year, bps: f.bps })),
          target_line_type: targetLineType,
          target_line_level: targetLineLevel,
          target_years: targetYears,
        }),
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally {
      setSaving(false)
    }
  }

  const lineTypes: LineType[] = ['per', 'pbr', 'nopat', 'psr', 'dividend', 'cash']

  return (
    <div className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 text-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-800">リンチ・チャート設定</h3>
        <button
          onClick={save}
          disabled={saving}
          className="rounded bg-blue-600 px-3 py-1 text-xs text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {saved ? '保存済み' : saving ? '保存中...' : '設定を保存'}
        </button>
      </div>

      {/* ライン設定 */}
      <div>
        <h4 className="mb-2 text-xs font-medium text-gray-600">評価ライン（ON/OFF・倍率）</h4>
        <div className="space-y-2">
          {lineTypes.map((lt) => (
            <div key={lt} className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => toggleLine(lt)}
                className={[
                  'rounded px-2 py-1 text-xs font-medium transition-colors min-w-[80px]',
                  lt === 'cash'
                    ? (settings.cash.enabled ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-400')
                    : ((settings[lt] as { enabled: boolean }).enabled ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-400'),
                ].join(' ')}
              >
                {LINE_LABELS[lt]}
              </button>

              {lt === 'cash' ? (
                <div className="flex items-center gap-1">
                  <span className="text-xs text-gray-500">×</span>
                  <input
                    type="number"
                    step="0.1"
                    value={settings.cash.multiplier}
                    onChange={(e) => updateCashMultiplier(e.target.value)}
                    className="w-16 rounded border border-gray-300 px-1 py-0.5 text-xs"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  {(['low', 'avg', 'high'] as LineLevel[]).map((lvl) => (
                    <div key={lvl} className="flex items-center gap-0.5">
                      <span className="text-xs text-gray-400">{lvl === 'low' ? '安' : lvl === 'avg' ? '平' : '高'}×</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        placeholder="—"
                        value={(settings[lt] as unknown as Record<string, number | null>)[lvl] ?? ''}
                        onChange={(e) => updateMultiplier(lt as Exclude<LineType, 'cash'>, lvl, e.target.value)}
                        className="w-14 rounded border border-gray-300 px-1 py-0.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 予想EPS/BPS入力 */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-medium text-gray-600">予想EPS/BPS（四季報等から手入力）</h4>
          <button
            onClick={addForecast}
            className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-200"
          >
            + 年追加
          </button>
        </div>
        {forecasts.length === 0 && (
          <p className="text-xs text-gray-400">「＋年追加」で将来EPSを入力するとラインが延長されます</p>
        )}
        {forecasts.map((f) => (
          <div key={f.year} className="flex items-center gap-2 mb-1">
            <span className="text-xs text-gray-600 w-12">{f.year}年</span>
            <span className="text-xs text-gray-400">EPS</span>
            <input
              type="number"
              step="1"
              placeholder="未入力"
              value={f.eps ?? ''}
              onChange={(e) => updateForecast(f.year, 'eps', e.target.value)}
              className="w-20 rounded border border-gray-300 px-1 py-0.5 text-xs"
            />
            <span className="text-xs text-gray-400">BPS</span>
            <input
              type="number"
              step="1"
              placeholder="未入力"
              value={f.bps ?? ''}
              onChange={(e) => updateForecast(f.year, 'bps', e.target.value)}
              className="w-20 rounded border border-gray-300 px-1 py-0.5 text-xs"
            />
            <button
              onClick={() => removeForecast(f.year)}
              className="text-xs text-red-400 hover:text-red-600"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      {/* 目標ライン設定 */}
      <div>
        <h4 className="mb-2 text-xs font-medium text-gray-600">目標株価ライン</h4>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={targetLineType}
            onChange={(e) => onTargetChange(e.target.value as LineType, targetLineLevel, targetYears)}
            className="rounded border border-gray-300 px-2 py-1 text-xs"
          >
            {lineTypes.map((lt) => (
              <option key={lt} value={lt}>{LINE_LABELS[lt]}</option>
            ))}
          </select>
          <select
            value={targetLineLevel}
            onChange={(e) => onTargetChange(targetLineType, e.target.value as LineLevel, targetYears)}
            className="rounded border border-gray-300 px-2 py-1 text-xs"
          >
            <option value="low">安値</option>
            <option value="avg">平均</option>
            <option value="high">高値</option>
          </select>
          <select
            value={targetYears}
            onChange={(e) => onTargetChange(targetLineType, targetLineLevel, parseInt(e.target.value))}
            className="rounded border border-gray-300 px-2 py-1 text-xs"
          >
            <option value={3}>3年後</option>
            <option value={4}>4年後</option>
            <option value={5}>5年後</option>
          </select>
        </div>
        {targetPrice?.targetPrice && (
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded bg-gray-50 p-2">
              <p className="text-xs text-gray-500">目標株価（{targetPrice.targetYear}年）</p>
              <p className="font-bold text-gray-800">¥{targetPrice.targetPrice.toLocaleString()}</p>
            </div>
            <div className="rounded bg-green-50 p-2">
              <p className="text-xs text-green-700">買いライン（×0.66）</p>
              <p className="font-bold text-green-800">¥{targetPrice.buyLine!.toLocaleString()}</p>
            </div>
            <div className="rounded bg-red-50 p-2">
              <p className="text-xs text-red-700">売りライン（÷1.5）</p>
              <p className="font-bold text-red-800">¥{targetPrice.sellLine!.toLocaleString()}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
