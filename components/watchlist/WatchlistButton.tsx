'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export function WatchlistButton({ companyId }: { companyId: string }) {
  const [inWatchlist, setInWatchlist] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) { setLoading(false); return }

      supabase
        .from('watchlist')
        .select('id')
        .eq('company_id', companyId)
        .eq('user_id', user.id)
        .single()
        .then(({ data }) => {
          setInWatchlist(!!data)
          setLoading(false)
        })
    })
  }, [companyId])

  const toggle = async () => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    setLoading(true)
    if (inWatchlist) {
      await supabase
        .from('watchlist')
        .delete()
        .eq('company_id', companyId)
        .eq('user_id', user.id)
      setInWatchlist(false)
    } else {
      await supabase.from('watchlist').insert({ company_id: companyId, user_id: user.id })
      setInWatchlist(true)
    }
    setLoading(false)
  }

  return (
    <button
      onClick={toggle}
      disabled={loading}
      className={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 ${
        inWatchlist
          ? 'border-yellow-300 bg-yellow-50 text-yellow-700 hover:bg-yellow-100'
          : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'
      }`}
    >
      {inWatchlist ? '★ ウォッチ中' : '☆ ウォッチ'}
    </button>
  )
}
