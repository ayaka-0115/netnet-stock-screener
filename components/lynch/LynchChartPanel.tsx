'use client'

import { useState, useEffect } from 'react'
import { LynchChart } from './LynchChart'
import { LynchChartSettings } from './LynchChartSettings'
import { buildLynchChartData, calcTargetPrice, calcAutoMultipliers } from '@/lib/lynch/calculator'
import type {
  AnnualFinancial,
  MonthlyPrice,
  LineSettings,
  ForecastEntry,
  LineType,
  LineLevel,
  TargetPriceResult,
} from '@/lib/lynch/types'
import { DEFAULT_LINE_SETTINGS } from '@/lib/lynch/types'

interface Props {
  companyId: string
  companyName: string
  currentPrice: number | null
}

interface SavedSettings {
  line_settings: LineSettings
  forecast_eps: { year: number; eps: number | null }[]
  forecast_bps: { year: number; bps: number | null }[]
  target_line_type: LineType
  target_line_level: LineLevel
  target_years: number
}

export function LynchChartPanel({ companyId, companyName, currentPrice }: Props) {
  const [annuals, setAnnuals] = useState<AnnualFinancial[]>([])
  const [prices, setPrices] = useState<MonthlyPrice[]>([])
  const [priceRange, setPriceRange] = useState<{ earliest: string | null; latest: string | null } | null>(null)
  const [lineSettings, setLineSettings] = useState<LineSettings>(DEFAULT_LINE_SETTINGS)
  const [forecasts, setForecasts] = useState<ForecastEntry[]>([])
  const [targetLineType, setTargetLineType] = useState<LineType>('per')
  const [targetLineLevel, setTargetLineLevel] = useState<LineLevel>('avg')
  const [targetYears, setTargetYears] = useState(3)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const [annualRes, priceRes, settingsRes] = await Promise.all([
          fetch(`/api/lynch/annual?companyId=${companyId}`),
          fetch(`/api/lynch/prices?companyId=${companyId}`),
          fetch(`/api/lynch/settings?companyId=${companyId}`),
        ])

        const [annualJson, priceJson, settingsJson] = await Promise.all([
          annualRes.json(),
          priceRes.json(),
          settingsRes.json(),
        ])

        if (cancelled) return

        const annualData: AnnualFinancial[] = annualJson.data ?? []
        const priceData: MonthlyPrice[] = priceJson.data ?? []
        const range = priceJson.range ?? null
        const savedSettings: SavedSettings | null = settingsJson.data

        setAnnuals(annualData)
        setPrices(priceData)
        setPriceRange(range)

        if (savedSettings) {
          setLineSettings(savedSettings.line_settings ?? DEFAULT_LINE_SETTINGS)
          const eps = savedSettings.forecast_eps ?? []
          const bps = savedSettings.forecast_bps ?? []
          const mergedYears = new Set([...eps.map((e) => e.year), ...bps.map((b) => b.year)])
          const merged: ForecastEntry[] = Array.from(mergedYears).map((y) => ({
            year: y,
            eps: eps.find((e) => e.year === y)?.eps ?? null,
            bps: bps.find((b) => b.year === y)?.bps ?? null,
          }))
          setForecasts(merged.sort((a, b) => a.year - b.year))
          setTargetLineType(savedSettings.target_line_type ?? 'per')
          setTargetLineLevel(savedSettings.target_line_level ?? 'avg')
          setTargetYears(savedSettings.target_years ?? 3)
        } else if (annualData.length > 0 && priceData.length > 0) {
          // 自動倍率計算
          const autoSettings = { ...DEFAULT_LINE_SETTINGS }
          const perMults = calcAutoMultipliers(annualData, priceData, 'per')
          if (perMults) {
            autoSettings.per = { enabled: true, ...perMults }
          }
          const pbrMults = calcAutoMultipliers(annualData, priceData, 'pbr')
          if (pbrMults) {
            autoSettings.pbr = { enabled: true, ...pbrMults }
          }
          setLineSettings(autoSettings)
        }
      } catch (e) {
        if (!cancelled) setError('データ読み込みに失敗しました')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [companyId])

  const chartData = buildLynchChartData(annuals, prices, lineSettings, forecasts)

  const targetPrice: TargetPriceResult | null = annuals.length > 0
    ? calcTargetPrice(annuals, forecasts, lineSettings, targetLineType, targetLineLevel, targetYears)
    : null

  const handleTargetChange = (type: LineType, level: LineLevel, years: number) => {
    setTargetLineType(type)
    setTargetLineLevel(level)
    setTargetYears(years)
  }

  // 現在株価が買いライン以下かどうかのバッジ
  const buyLineBadge = targetPrice?.buyLine !== null && currentPrice !== null
    ? currentPrice <= targetPrice!.buyLine!
    : null

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-gray-500">
        チャートデータ読み込み中...
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 買いライン到達バッジ（事実表示のみ。推奨表現禁止） */}
      {buyLineBadge !== null && (
        <div className={`rounded px-3 py-2 text-sm font-medium ${
          buyLineBadge
            ? 'bg-green-50 text-green-800 border border-green-200'
            : 'bg-gray-50 text-gray-600 border border-gray-200'
        }`}>
          現在株価 ¥{currentPrice!.toLocaleString()} は買いライン（¥{targetPrice!.buyLine!.toLocaleString()}）
          {buyLineBadge ? 'に到達しています' : 'に未到達です'}
        </div>
      )}

      {/* チャート */}
      <LynchChart
        data={chartData}
        settings={lineSettings}
        targetPrice={targetPrice}
        priceRange={priceRange}
        companyName={companyName}
      />

      {/* 設定パネル */}
      <LynchChartSettings
        companyId={companyId}
        annuals={annuals}
        settings={lineSettings}
        forecasts={forecasts}
        targetLineType={targetLineType}
        targetLineLevel={targetLineLevel}
        targetYears={targetYears}
        onSettingsChange={setLineSettings}
        onForecastsChange={setForecasts}
        onTargetChange={handleTargetChange}
        targetPrice={targetPrice}
      />
    </div>
  )
}
