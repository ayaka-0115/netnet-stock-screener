// EDINET財務データ取得バッチ
// Vercel Cron: 毎日 02:00 JST (17:00 UTC)

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { fetchRecentDocuments, downloadXbrlZip } from '@/lib/edinet/api'
import { parseXbrlFromZip } from '@/lib/edinet/xbrl-parser'

export const maxDuration = 300 // 5分

export async function GET(request: Request) {
  // Cronジョブ認証（Vercel Cronはヘッダーでシークレットを渡す）
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const results = { processed: 0, upserted: 0, errors: 0, skipped: 0 }

  try {
    const url = new URL(request.url)
    const testMode = url.searchParams.get('test') === '1'
    const days = testMode ? 1 : 5

    const docs = await fetchRecentDocuments(days)
    console.log(`EDINET: ${docs.length} documents found`)

    // テストモードは最初の10件のみ
    const targets = testMode ? docs.slice(0, 10) : docs

    for (const doc of targets) {
      results.processed++

      try {
        // 既に処理済みか確認
        const { data: existing } = await supabase
          .from('financials')
          .select('id')
          .eq('edinet_document_id', doc.docID)
          .single()

        if (existing) {
          results.skipped++
          continue
        }

        // companyを取得またはupsert
        const { data: company, error: companyError } = await supabase
          .from('companies')
          .upsert(
            {
              edinet_code: doc.edinetCode,
              securities_code: doc.secCode || null,
              company_name: doc.filerName,
            },
            { onConflict: 'edinet_code' }
          )
          .select('id')
          .single()

        if (companyError || !company) {
          console.error(`Company upsert error for ${doc.edinetCode}:`, companyError)
          results.errors++
          continue
        }

        // XBRLダウンロード＆パース
        const zipBuffer = await downloadXbrlZip(doc.docID)
        const financial = parseXbrlFromZip(zipBuffer)

        // DBに保存
        const reportType = doc.docTypeCode === '120' ? 'annual' : 'quarterly'
        const { error: insertError } = await supabase.from('financials').insert({
          company_id: company.id,
          edinet_document_id: doc.docID,
          period_start: doc.periodStart || null,
          period_end: doc.periodEnd,
          report_type: reportType,
          cash_and_equivalents: financial.cash_and_equivalents,
          trade_receivables: financial.trade_receivables,
          inventories: financial.inventories,
          other_current_assets: financial.other_current_assets,
          investment_securities: financial.investment_securities,
          total_liabilities: financial.total_liabilities,
          total_assets: financial.total_assets,
          total_equity: financial.total_equity,
          shares_outstanding: financial.shares_outstanding,
          data_source_url: `https://disclosure2.edinet-fsa.go.jp/E01EW/BLMainController.jsp?uji.verb=W1E63011CXP01007Action&uji.bean=ee.bean.parent.EEParentBean&TID=W1E63011&PID=W1E63011&SESSIONKEY=&lgKbn=2&dcdFlg=0&iFlg=0&mFlg=&ROWNO=&backURL=null&DOCID=${doc.docID}`,
          fetched_at: new Date().toISOString(),
          is_calculation_possible: financial.is_calculation_possible,
          calculation_impossible_reason: financial.calculation_impossible_reason,
        })

        if (insertError) {
          console.error(`Financial insert error for ${doc.docID}:`, insertError)
          results.errors++
        } else {
          results.upserted++
        }
      } catch (err) {
        console.error(`Error processing doc ${doc.docID}:`, err)
        results.errors++
      }
    }

    console.log('EDINET batch complete:', results)
    return NextResponse.json({ success: true, ...results })
  } catch (err) {
    console.error('EDINET batch fatal error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
