// EDINET財務データ取得バッチ
// Vercel Cron: 毎日 02:00 JST (17:00 UTC)

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { fetchRecentDocuments, downloadXbrlZip } from '@/lib/edinet/api'
import { parseXbrlV2FromZip } from '@/lib/edinet/xbrl-parser'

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
              // EDINETのsecCodeは5桁（末尾0埋め）。J-Quantsは4桁で照合するため揃える
              securities_code: doc.secCode ? doc.secCode.substring(0, 4) : null,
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

        // XBRLダウンロード＆パース（v2）
        const zipBuffer = await downloadXbrlZip(doc.docID)
        const financial = parseXbrlV2FromZip(zipBuffer)

        // DBに保存
        const reportType = doc.docTypeCode === '120' ? 'annual' : 'quarterly'
        const { error: insertError } = await supabase.from('financials').insert({
          company_id: company.id,
          edinet_document_id: doc.docID,
          period_start: doc.periodStart || null,
          period_end: doc.periodEnd,
          report_type: reportType,
          // v1フィールド
          cash_and_equivalents: financial.cash_and_equivalents,
          trade_receivables: financial.trade_receivables,
          inventories: financial.inventories,
          other_current_assets: financial.other_current_assets,
          investment_securities: financial.investment_securities,
          total_liabilities: financial.total_liabilities,
          total_assets: financial.total_assets,
          total_equity: financial.total_equity,
          shares_outstanding: financial.shares_outstanding,
          // v2フィールド
          securities_holdings: financial.securities_holdings,
          short_term_loans: financial.short_term_loans,
          current_long_term_loans: financial.current_long_term_loans,
          current_bonds_payable: financial.current_bonds_payable,
          commercial_paper: financial.commercial_paper,
          bonds_payable: financial.bonds_payable,
          long_term_loans: financial.long_term_loans,
          minority_interests: financial.minority_interests,
          operating_income: financial.operating_income,
          net_sales: financial.net_sales,
          net_income_actual: financial.net_income_actual,
          net_income_forecast: financial.net_income_forecast,
          eps_actual: financial.eps_actual,
          bps_actual: financial.bps_actual,
          dividend_per_share: financial.dividend_per_share,
          missing_fields: financial.missing_fields,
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
