'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export function CatalystMemoEditor({
  watchlistId,
  initialMemo,
}: {
  watchlistId: string
  initialMemo: string
}) {
  const [memo, setMemo] = useState(initialMemo)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    const supabase = createClient()
    await supabase
      .from('watchlist')
      .update({ catalyst_memo: memo, updated_at: new Date().toISOString() })
      .eq('id', watchlistId)
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="mt-3">
      <label className="text-xs font-medium text-gray-500">カタリストメモ</label>
      <div className="mt-1 flex gap-2">
        <textarea
          value={memo}
          onChange={(e) => { setMemo(e.target.value); setSaved(false) }}
          rows={2}
          placeholder="カタリスト・投資理由などのメモ（自分だけに見えます）"
          className="flex-1 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
        />
        <button
          onClick={save}
          disabled={saving}
          className="self-end rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {saved ? '保存済' : saving ? '...' : '保存'}
        </button>
      </div>
    </div>
  )
}
