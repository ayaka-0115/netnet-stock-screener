'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

interface Settings {
  filter_min_market_cap: number        // 円単位、デフォルト10_000_000_000
  filter_max_pbr: number               // デフォルト0.4
  effective_tax_rate: number           // デフォルト0.3062
  use_forecast_income: boolean         // 予想/実績切替
  discount_ratio_threshold: number     // 通知閾値（デフォルト1.0）
  notification_enabled: boolean
  notification_email: string
  // v3 発掘スコア重み
  v3_weight_a: number
  v3_weight_b: number
  v3_weight_c: number
  v3_weight_d: number
  v3_weight_e: number
  v3_catalyst_decay_days: number
}

const DEFAULTS: Settings = {
  filter_min_market_cap: 10_000_000_000,
  filter_max_pbr: 0.4,
  effective_tax_rate: 0.3062,
  use_forecast_income: true,
  discount_ratio_threshold: 1.0,
  notification_enabled: true,
  notification_email: '',
  v3_weight_a: 30,
  v3_weight_b: 20,
  v3_weight_c: 20,
  v3_weight_d: 15,
  v3_weight_e: 15,
  v3_catalyst_decay_days: 180,
}

export function SettingsForm({
  userId,
  initialSettings,
  isPro = false,
}: {
  userId: string
  initialSettings: Partial<Settings>
  isPro?: boolean
}) {
  const [settings, setSettings] = useState<Settings>({ ...DEFAULTS, ...initialSettings })
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  const update = (key: keyof Settings, value: string | number | boolean) => {
    setSettings((prev) => ({ ...prev, [key]: value }))
    setSaved(false)
  }

  const save = async () => {
    setSaving(true)
    const supabase = createClient()
    await supabase.from('user_settings').upsert({
      user_id: userId,
      filter_min_market_cap: settings.filter_min_market_cap,
      filter_max_pbr: settings.filter_max_pbr,
      effective_tax_rate: settings.effective_tax_rate,
      use_forecast_income: settings.use_forecast_income,
      discount_ratio_threshold: settings.discount_ratio_threshold,
      notification_enabled: settings.notification_enabled,
      notification_email: settings.notification_email || null,
      v3_weight_a: settings.v3_weight_a,
      v3_weight_b: settings.v3_weight_b,
      v3_weight_c: settings.v3_weight_c,
      v3_weight_d: settings.v3_weight_d,
      v3_weight_e: settings.v3_weight_e,
      v3_catalyst_decay_days: settings.v3_catalyst_decay_days,
      updated_at: new Date().toISOString(),
    })
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const minCapBillion = settings.filter_min_market_cap / 100_000_000  // 億円表示

  return (
    <div className="space-y-6">
      {/* スクリーニングフィルタ */}
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">スクリーニングフィルタ</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <label className="text-sm text-gray-700">時価総額下限（億円）</label>
            <input
              type="number"
              min="0"
              step="10"
              value={minCapBillion}
              onChange={(e) => update('filter_min_market_cap', parseFloat(e.target.value) * 100_000_000)}
              className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm text-right focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <label className="text-sm text-gray-700">PBR上限</label>
            <input
              type="number"
              min="0"
              max="5"
              step="0.1"
              value={settings.filter_max_pbr}
              onChange={(e) => update('filter_max_pbr', parseFloat(e.target.value))}
              className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm text-right focus:border-blue-500 focus:outline-none"
            />
          </div>
          <p className="text-xs text-gray-400">
            デフォルト: 時価総額100億円以上 ∧ PBR0.4倍以下（書籍の粗選定基準）
          </p>
        </div>
      </section>

      {/* 計算設定 */}
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">計算設定</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <label className="text-sm text-gray-700">実効税率</label>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min="0"
                max="0.6"
                step="0.001"
                value={settings.effective_tax_rate}
                onChange={(e) => update('effective_tax_rate', parseFloat(e.target.value))}
                className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm text-right focus:border-blue-500 focus:outline-none"
              />
              <span className="text-xs text-gray-500">（デフォルト: 30.62%）</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="use_forecast_income"
              checked={settings.use_forecast_income}
              onChange={(e) => update('use_forecast_income', e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600"
            />
            <label htmlFor="use_forecast_income" className="text-sm text-gray-700">
              実質的PERの計算に予想純利益を使用（OFFで実績利益を使用）
            </label>
          </div>
        </div>
      </section>

      {/* 通知設定 */}
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">通知設定</h2>
        {!isPro && (
          <p className="mb-3 rounded bg-amber-50 px-3 py-2 text-xs text-amber-700 border border-amber-200">
            メール通知はプロプランの機能です。
          </p>
        )}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="notification_enabled"
              checked={settings.notification_enabled}
              onChange={(e) => update('notification_enabled', e.target.checked)}
              disabled={!isPro}
              className="h-4 w-4 rounded border-gray-300 text-blue-600 disabled:opacity-50"
            />
            <label htmlFor="notification_enabled" className="text-sm text-gray-700">
              メール通知を有効にする
            </label>
          </div>

          {settings.notification_enabled && (
            <>
              <div>
                <label className="block text-sm text-gray-700 mb-1">通知メールアドレス</label>
                <input
                  type="email"
                  value={settings.notification_email}
                  onChange={(e) => update('notification_email', e.target.value)}
                  placeholder="example@mail.com"
                  disabled={!isPro}
                  className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-700 mb-1">
                  割安度通知閾値（この値以上で通知）
                </label>
                <input
                  type="number"
                  min="0.5"
                  max="5.0"
                  step="0.1"
                  value={settings.discount_ratio_threshold}
                  onChange={(e) => update('discount_ratio_threshold', parseFloat(e.target.value))}
                  disabled={!isPro}
                  className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm text-right focus:border-blue-500 focus:outline-none disabled:opacity-50"
                />
                <p className="mt-1 text-xs text-gray-400">デフォルト: 1.0（現金が時価総額を超えた銘柄）</p>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 発掘スコア設定（v3） */}
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">発掘スコア重み設定（v3）</h2>
        <p className="mb-3 text-xs text-gray-500">
          5軸の重みを変更できます（合計が100になるよう設定してください）。
        </p>
        <div className="space-y-3">
          {([
            { key: 'v3_weight_a', label: '軸A: 割安', default: 30 },
            { key: 'v3_weight_b', label: '軸B: 下がらない', default: 20 },
            { key: 'v3_weight_c', label: '軸C: 育っている', default: 20 },
            { key: 'v3_weight_d', label: '軸D: 不人気', default: 15 },
            { key: 'v3_weight_e', label: '軸E: カタリスト', default: 15 },
          ] as const).map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <label className="text-sm text-gray-700">{label}</label>
              <input
                type="number"
                min="0"
                max="100"
                step="5"
                value={settings[key]}
                onChange={(e) => update(key, parseInt(e.target.value) || 0)}
                className="w-20 rounded-md border border-gray-300 px-2 py-1 text-sm text-right focus:border-blue-500 focus:outline-none"
              />
            </div>
          ))}
          <div className="flex items-center justify-between gap-4">
            <label className="text-sm text-gray-700">カタリスト減衰期間（日）</label>
            <input
              type="number"
              min="30"
              max="365"
              step="30"
              value={settings.v3_catalyst_decay_days}
              onChange={(e) => update('v3_catalyst_decay_days', parseInt(e.target.value) || 180)}
              className="w-20 rounded-md border border-gray-300 px-2 py-1 text-sm text-right focus:border-blue-500 focus:outline-none"
            />
          </div>
          <p className="text-xs text-gray-400">
            デフォルト: A=30, B=20, C=20, D=15, E=15 / 減衰180日（本書標準設定）
          </p>
        </div>
      </section>

      {/* 保存ボタン */}
      <button
        onClick={save}
        disabled={saving}
        className="w-full rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {saved ? '設定を保存しました' : saving ? '保存中...' : '設定を保存する'}
      </button>
    </div>
  )
}
