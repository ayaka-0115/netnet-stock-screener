// EDINET 大量保有報告書 日次取込バッチ
// 書類種別コード: 9004（大量保有報告書）、9006（変更報告書）
// Vercel Cron: 19:00 UTC 平日

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { fetchDocumentList } from '@/lib/edinet/api'

export const maxDuration = 120

// 大量保有関連の書類種別
const LARGE_HOLDER_DOC_TYPES = new Set(['9004', '9006'])

// 新規提出（9004）か変更（9006）かを判定
function getChangeType(docTypeCode: string): 'new' | 'increase' | 'decrease' {
  if (docTypeCode === '9004') return 'new'
  return 'increase'  // 変更報告書は保有比率の変化を示すが詳細はPDFから判断
}

// EDINET書類情報から証券コードを取得
function extractSecCode(secCode: string | null): string | null {
  if (!secCode) return null
  return secCode.replace(/\D/g, '').substring(0, 6) || null
}

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { fetched: 0, inserted: 0, errors: 0 }

  try {
    const url = new URL(request.url)
    const targetDate = url.searchParams.get('date') || new Date().toISOString().split('T')[0]

    // EDINET書類一覧取得（全書類種別で取得してフィルタ）
    const allDocs = await fetchDocumentList(targetDate)
    const holderDocs = allDocs.filter(
      (d) => d.docTypeCode && LARGE_HOLDER_DOC_TYPES.has(d.docTypeCode)
    )

    results.fetched = holderDocs.length

    if (holderDocs.length === 0) {
      return NextResponse.json({ success: true, date: targetDate, ...results })
    }

    for (const doc of holderDocs) {
      const secCode = extractSecCode(doc.secCode)

      // 会社IDを取得（対象発行会社のコードで検索）
      let companyId: string | null = null
      if (secCode) {
        const { data: co } = await supabase
          .from('companies')
          .select('id')
          .eq('securities_code', secCode)
          .single()
        companyId = co?.id ?? null
      }

      const row = {
        securities_code: secCode,
        company_id: companyId,
        company_name: doc.filerName || null,
        holder_name: doc.filerName || '不明',
        holding_ratio: null,  // PDFからのみ取得可能。今回はタイトル検知のみ
        report_date: targetDate,
        edinet_doc_id: doc.docID,
        change_type: getChangeType(doc.docTypeCode || '9006'),
        raw_data: {
          docID: doc.docID,
          docDescription: doc.docDescription,
          submitDateTime: doc.submitDateTime,
          filerName: doc.filerName,
          secCode: doc.secCode,
        },
      }

      const { error } = await supabase
        .from('large_holder_reports')
        .upsert(row, { onConflict: 'edinet_doc_id', ignoreDuplicates: true })

      if (error) {
        results.errors++
        console.error('Large holder upsert error:', error.message)
      } else {
        results.inserted++
      }
    }

    console.log(`Large holder batch complete for ${targetDate}:`, results)
    return NextResponse.json({ success: true, date: targetDate, ...results })
  } catch (err) {
    console.error('Large holder batch fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
