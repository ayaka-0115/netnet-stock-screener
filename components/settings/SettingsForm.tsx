'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

interface Settings {
  preset_name: string
  multiplier_cash: number
  multiplier_receivables: number
  multiplier_inventories: number
  multiplier_other_current: number
  multiplier_investment_securities: number
  notification_threshold: number
  notification_enabled: boolean
  notification_email: string
}

export function SettingsForm({
  userId,
  initialSettings,
  isPro = false,
}: {
  userId: string
  initialSettings: Settings
  isPro?: boolean
}) {
  const [settings, setSettings] = useState(initialSettings)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  void isPro // プロプランで設定変更を将来的に制限する場合に使用

  const update = (key: keyof Settings, value: string | number | boolean) => {
    setSettings((prev) => ({ ...prev, [key]: value }))
    setSaved(false)
  }

  const applyPreset = (preset: string) => {
    const presets: Record<string, Partial<Settings>> = {
      shikemoku: {
        multiplier_cash: 1.0,
        multiplier_receivables: 0.85,
        multiplier_inventories: 0.5,
        multiplier_other_current: 0.5,
        multiplier_investment_securities: 1.0,
      },
      graham: {
        multiplier_cash: 1.0,
        multiplier_receivables: 0.75,
        multiplier_inventories: 0.5,
        multiplier_other_current: 0.5,
        multiplier_investment_securities: 0.75,
      },
    }
    setSettings((prev) => ({ ...prev, preset_name: preset, ...(presets[preset] ?? {}) }))
    setSaved(false)
  }

  const save = async () => {
    setSaving(true)
    const supabase = createClient()
    await supabase.from('user_settings').upsert({
      user_id: userId,
      ...settings,
      updated_at: new Date().toISOString(),
    })
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="space-y-6">
      {/* プリセット選択 */}
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">掛け目プリセット</h2>
        <div className="flex gap-2">
          {['shikemoku', 'graham'].map((preset) => (
            <button
              key={preset}
              onClick={() => applyPreset(preset)}
              className={`rounded-md border px-4 py-2 text-sm font-medium transition-colors ${
                settings.preset_name === preset
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {preset === 'shikemoku' ? 'シケモク流' : 'グレアム流'}
            </button>
          ))}
        </div>
      </section>

      {/* 掛け目カスタマイズ */}
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">掛け目（カスタム）</h2>
        <div className="space-y-3">
          {[
            { key: 'multiplier_cash', label: '現預金' },
            { key: 'multiplier_receivables', label: '売掛債権' },
            { key: 'multiplier_inventories', label: '棚卸資産' },
            { key: 'multiplier_other_current', label: 'その他流動資産' },
            { key: 'multiplier_investment_securities', label: '投資有価証券' },
          ].map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <label className="text-sm text-gray-700 w-36">{label}</label>
              <input
                type="number"
                min="0"
                max="1"
                step="0.05"
                value={settings[key as keyof Settings] as number}
                onChange={(e) => update(key as keyof Settings, parseFloat(e.target.value))}
                className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm text-right focus:border-blue-500 focus:outline-none"
              />
            </div>
          ))}
        </div>
      </section>

      {/* 通知設定 */}
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">通知設定</h2>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="notification_enabled"
              checked={settings.notification_enabled}
              onChange={(e) => update('notification_enabled', e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600"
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
                  className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-700 mb-1">
                  通知閾値（指数がこの値以下で通知）
                </label>
                <input
                  type="number"
                  min="0.1"
                  max="2.0"
                  step="0.1"
                  value={settings.notification_threshold}
                  onChange={(e) => update('notification_threshold', parseFloat(e.target.value))}
                  className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm text-right focus:border-blue-500 focus:outline-none"
                />
              </div>
            </>
          )}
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
