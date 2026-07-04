// docs/test_cases_v2.md で2ソース以上検証済みの5社を companies/financials に投入する
// 実行: node --env-file=.env.local scripts/seed-verified-companies.js
// Supabase REST 経由（SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY のみで実行可、DB直接接続は不要）
const { createClient } = require('@supabase/supabase-js')

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

// docs/test_cases_v2.md の確定値（千円単位）。出典URLはtest_cases_v2.md参照。
const COMPANIES = [
  {
    edinet_code: 'E00133',
    securities_code: '1897',
    company_name: '金下建設',
    fiscal_year_end: '12',
    period_end: '2025-12-31',
    period_start: '2025-01-01',
    data_source_url: 'https://www.kaneshita.co.jp/file/d95affa6ff7f7acb60ccaffec8c9e87e.pdf',
    shares_outstanding: 3806660,
    financial: {
      cash_and_equivalents: 8925000,
      securities_holdings: 600000,
      investment_securities: 8378000,
      short_term_loans: 0,
      current_long_term_loans: 0,
      current_bonds_payable: 0,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 0,
      minority_interests: 366000,
      operating_income: 99000,
      net_income_actual: 236000,
      net_income_forecast: 200000,
      bps_actual: 9222.30, // IR BANK（https://irbank.net/E00133/bs）2025年12月期末。close3310/BPSでPBR0.359を逆算確認済み
    },
  },
  {
    edinet_code: 'E02534',
    securities_code: '8018',
    company_name: '三共生興',
    fiscal_year_end: '03',
    period_end: '2026-03-31',
    period_start: '2025-04-01',
    data_source_url: 'https://f.irbank.net/pdf/E02534/ir/S100YBCW.pdf',
    shares_outstanding: 46000000,
    financial: {
      cash_and_equivalents: 10786000,
      securities_holdings: 999000,
      investment_securities: 38103000,
      short_term_loans: 3620000,
      current_long_term_loans: 666000,
      current_bonds_payable: 0,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 1570000,
      minority_interests: 362000,
      operating_income: 750000,
      net_income_actual: 2069000,
      net_income_forecast: 2000000,
      bps_actual: 1463.69, // IR BANK（https://irbank.net/E02534/bs）2026年3月期。close800/BPSでPBR0.547を逆算確認済み
    },
  },
  {
    edinet_code: 'E04603',
    securities_code: '9672',
    company_name: '東京都競馬',
    fiscal_year_end: '12',
    period_end: '2025-12-31',
    period_start: '2025-01-01',
    data_source_url:
      'https://finance-frontend-pc-dist.west.edge.storage-yahoo.jp/disclosure/20260213/20260212557697.pdf',
    shares_outstanding: 28084854,
    financial: {
      cash_and_equivalents: 17466665,
      securities_holdings: 4400000,
      investment_securities: 2665683,
      short_term_loans: 16600,
      current_long_term_loans: 1700000,
      current_bonds_payable: 10000000,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 5750000,
      minority_interests: 141233,
      operating_income: 15414135,
      net_income_actual: 10461646,
      net_income_forecast: 10792000,
      bps_actual: 3552.70, // IR BANK（https://irbank.net/E04603/bs）2025年12月期末。close4790/BPSでPBR1.348を逆算確認済み
    },
  },
  {
    edinet_code: 'E00221',
    securities_code: '1879',
    company_name: '新日本建設',
    fiscal_year_end: '03',
    period_end: '2026-03-31',
    period_start: '2025-04-01',
    data_source_url: 'https://www.shinnihon-c.co.jp/common/img/ir/library/2026/20260512_01.pdf',
    shares_outstanding: 61360720,
    financial: {
      cash_and_equivalents: 95824000,
      securities_holdings: 0,
      investment_securities: 1972000,
      short_term_loans: 0,
      current_long_term_loans: 0,
      current_bonds_payable: 0,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 0,
      minority_interests: 0,
      operating_income: 20405000,
      net_income_actual: 15224000,
      net_income_forecast: 17500000,
      bps_actual: 2300.36, // IR BANK（https://irbank.net/E00221/bs）2026年3月期。close2112/BPSでPBR0.918を逆算確認済み
    },
  },
  {
    edinet_code: 'E02553',
    securities_code: '7485',
    company_name: '岡谷鋼機',
    fiscal_year_end: '02',
    period_end: '2026-02-28',
    period_start: '2025-03-01',
    data_source_url: 'https://www.okaya.co.jp/storage/reports/tzVmXHvgpMBgSShVmr7ZPho4WMyYNMIFz47To77N.pdf',
    shares_outstanding: 38880000,
    financial: {
      cash_and_equivalents: 23467000,
      securities_holdings: 0,
      investment_securities: 321926000,
      short_term_loans: 124998000,
      current_long_term_loans: 0,
      current_bonds_payable: 0,
      commercial_paper: 0,
      bonds_payable: 0,
      long_term_loans: 36032000,
      minority_interests: 21417000,
      operating_income: 40457000,
      net_income_actual: 30506000,
      net_income_forecast: 28000000,
      bps_actual: 12895.63, // IR BANK（https://irbank.net/E02553/bs）2026年2月期。close4835/BPSでPBR0.375を逆算確認済み
    },
  },
]

async function main() {
  for (const c of COMPANIES) {
    console.log(`--- ${c.company_name} (${c.securities_code}) ---`)

    const { data: company, error: companyErr } = await supabase
      .from('companies')
      .upsert(
        {
          edinet_code: c.edinet_code,
          securities_code: c.securities_code,
          company_name: c.company_name,
          fiscal_year_end: c.fiscal_year_end,
        },
        { onConflict: 'edinet_code' }
      )
      .select('id')
      .single()

    if (companyErr) {
      console.error('  company upsert failed:', companyErr.message)
      continue
    }

    const edinetDocumentId = `MANUAL-${c.securities_code}-${c.period_end}`

    const { error: finErr } = await supabase.from('financials').upsert(
      {
        company_id: company.id,
        edinet_document_id: edinetDocumentId,
        period_start: c.period_start,
        period_end: c.period_end,
        report_type: 'annual',
        shares_outstanding: c.shares_outstanding,
        data_source_url: c.data_source_url,
        is_calculation_possible: true,
        ...c.financial,
      },
      { onConflict: 'company_id,edinet_document_id' }
    )

    if (finErr) {
      console.error('  financials upsert failed:', finErr.message)
      continue
    }

    console.log('  OK')
  }

  console.log('Done seeding 5 verified companies.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
