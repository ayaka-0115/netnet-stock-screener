// TDnet 適時開示日次取込バッチ
// Vercel Cron: 18:00 UTC 平日（東京時間 03:00 = 当日分の開示が確定後）

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { fetchTdnetDailyList } from '@/lib/tdnet/api'
import { classifyDisclosure } from '@/lib/hakkutsu/keyword-classifier'

export const maxDuration = 120

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { fetched: 0, inserted: 0, catalyst: 0, errors: 0 }

  try {
    const url = new URL(request.url)
    const targetDate = url.searchParams.get('date') || new Date().toISOString().split('T')[0]

    const disclosures = await fetchTdnetDailyList(targetDate)
    results.fetched = disclosures.length

    if (disclosures.length === 0) {
      console.log(`TDnet: no disclosures for ${targetDate} (holiday or no data)`)
      return NextResponse.json({ success: true, date: targetDate, ...results })
    }

    // 証券コードで会社IDをまとめて引く
    const codes = [...new Set(disclosures.map((d) => d.securities_code))]
    const { data: companies } = await supabase
      .from('companies')
      .select('id, securities_code')
      .in('securities_code', codes)

    const codeToId = new Map(companies?.map((c) => [c.securities_code, c.id]) ?? [])

    for (const d of disclosures) {
      const catalyst_type = classifyDisclosure(d.doc_title)
      if (catalyst_type) results.catalyst++

      const row = {
        securities_code: d.securities_code,
        company_name: d.company_name,
        company_id: codeToId.get(d.securities_code) ?? null,
        doc_id: d.doc_id,
        doc_title: d.doc_title,
        disclosure_date: d.disclosure_date,
        disclosure_time: d.disclosure_time,
        catalyst_type,
        raw_data: { source: 'tdnet', parsed: true },
      }

      const { error } = await supabase
        .from('tdnet_disclosures')
        .upsert(row, {
          onConflict: 'securities_code,disclosure_date,doc_id',
          ignoreDuplicates: true,
        })

      if (error) {
        results.errors++
        console.error('TDnet upsert error:', error.message)
      } else {
        results.inserted++
      }
    }

    console.log(`TDnet batch complete for ${targetDate}:`, results)
    return NextResponse.json({ success: true, date: targetDate, ...results })
  } catch (err) {
    console.error('TDnet batch fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
