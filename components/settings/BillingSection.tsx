'use client'

// 販売しない方針により無効化（設定ページから呼び出していない）。
// 将来課金を再開する場合に備えてコードは削除せず残している。
import { useState } from 'react'

export function BillingSection({ plan }: { plan: 'free' | 'pro' }) {
  const [loading, setLoading] = useState(false)

  const handleCheckout = async () => {
    setLoading(true)
    const res = await fetch('/api/stripe/checkout', { method: 'POST' })
    const { url, error } = await res.json()
    if (error) { alert(error); setLoading(false); return }
    window.location.href = url
  }

  const handlePortal = async () => {
    setLoading(true)
    const res = await fetch('/api/stripe/portal', { method: 'POST' })
    const { url, error } = await res.json()
    if (error) { alert(error); setLoading(false); return }
    window.location.href = url
  }

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold text-gray-800">プラン</h2>
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium text-gray-900">
            {plan === 'pro' ? 'プロプラン' : '無料プラン'}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            {plan === 'pro'
              ? '全件ランキング・通知・掛け目変更が使えます'
              : 'ランキング上位10件のみ表示'}
          </p>
        </div>
        {plan === 'pro' ? (
          <button
            onClick={handlePortal}
            disabled={loading}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {loading ? '...' : '契約管理'}
          </button>
        ) : (
          <button
            onClick={handleCheckout}
            disabled={loading}
            className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? '...' : 'プロプランへ'}
          </button>
        )}
      </div>
    </section>
  )
}
