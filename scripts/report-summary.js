// 最終報告用の集計スクリプト
// 実行: node --env-file=.env.local scripts/report-summary.js <date>
const { createClient } = require('@supabase/supabase-js')

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const BOOK_COMPANIES = ['1897', '8018', '9672', '1879', '7485']

async function main() {
  const date = process.argv[2]
  if (!date) {
    console.error('Usage: node scripts/report-summary.js <date>')
    process.exit(1)
  }

  const { count: totalCompanies } = await supabase
    .from('companies')
    .select('*', { count: 'exact', head: true })

  const { count: filterPassCount } = await supabase
    .from('screening_results')
    .select('*', { count: 'exact', head: true })
    .eq('date', date)
    .eq('preset_name', 'v2')
    .eq('is_filter_pass', true)

  const { data: discountTop20 } = await supabase
    .from('screening_results')
    .select('discount_ratio, real_per, companies!inner(securities_code, company_name)')
    .eq('date', date)
    .eq('preset_name', 'v2')
    .eq('is_filter_pass', true)
    .not('discount_ratio', 'is', null)
    .order('discount_ratio', { ascending: false })
    .limit(20)

  const { data: hakkutsuTop20 } = await supabase
    .from('hakkutsu_scores')
    .select('total_score, score_a, score_b, score_c, score_d, score_e, companies!inner(securities_code, company_name)')
    .eq('date', date)
    .order('total_score', { ascending: false })
    .limit(20)

  // 本の5社の順位（フィルタ通過に限らず全体での割安度順位を確認）
  // 全銘柄規模（1000件超）になるためページングして全件取得する
  const allDiscount = []
  for (let offset = 0; ; offset += 1000) {
    const { data } = await supabase
      .from('screening_results')
      .select('discount_ratio, is_filter_pass, companies!inner(securities_code, company_name)')
      .eq('date', date)
      .eq('preset_name', 'v2')
      .not('discount_ratio', 'is', null)
      .order('discount_ratio', { ascending: false })
      .range(offset, offset + 999)
    if (!data || data.length === 0) break
    allDiscount.push(...data)
    if (data.length < 1000) break
  }

  const { data: allHakkutsu } = await supabase
    .from('hakkutsu_scores')
    .select('total_score, companies!inner(securities_code, company_name)')
    .eq('date', date)
    .order('total_score', { ascending: false })

  const bookRanks = BOOK_COMPANIES.map((code) => {
    const dIdx = (allDiscount ?? []).findIndex((r) => r.companies.securities_code === code)
    const hIdx = (allHakkutsu ?? []).findIndex((r) => r.companies.securities_code === code)
    return {
      code,
      discount_rank: dIdx >= 0 ? dIdx + 1 : null,
      discount_ratio: dIdx >= 0 ? allDiscount[dIdx].discount_ratio : null,
      is_filter_pass: dIdx >= 0 ? allDiscount[dIdx].is_filter_pass : null,
      hakkutsu_rank: hIdx >= 0 ? hIdx + 1 : null,
      hakkutsu_score: hIdx >= 0 ? allHakkutsu[hIdx].total_score : null,
    }
  })

  const { data: priceRange } = await supabase
    .from('prices')
    .select('date')
    .not('close_price', 'is', null)
    .order('date', { ascending: true })
    .limit(1)
  const { data: priceRangeLatest } = await supabase
    .from('prices')
    .select('date')
    .not('close_price', 'is', null)
    .order('date', { ascending: false })
    .limit(1)
  const { count: priceRowCount } = await supabase
    .from('prices')
    .select('*', { count: 'exact', head: true })

  console.log('=== 集計結果 ===')
  console.log('date:', date)
  console.log('total companies:', totalCompanies)
  console.log('filter pass count:', filterPassCount)
  console.log('price date range:', priceRange?.[0]?.date, '〜', priceRangeLatest?.[0]?.date, '(rows:', priceRowCount, ')')
  console.log('\n--- 割安度ランキング上位20（フィルタ通過） ---')
  ;(discountTop20 ?? []).forEach((r, i) =>
    console.log(`${i + 1}. ${r.companies.securities_code} ${r.companies.company_name} 割安度=${r.discount_ratio} 実質的PER=${r.real_per ?? '—'}`)
  )
  console.log('\n--- 発掘スコア上位20 ---')
  ;(hakkutsuTop20 ?? []).forEach((r, i) =>
    console.log(`${i + 1}. ${r.companies.securities_code} ${r.companies.company_name} score=${r.total_score} (A${r.score_a}/B${r.score_b}/C${r.score_c}/D${r.score_d}/E${r.score_e})`)
  )
  console.log('\n--- 本の5社の順位 ---')
  bookRanks.forEach((r) =>
    console.log(
      `${r.code}: 割安度順位=${r.discount_rank ?? '圏外'} (${r.discount_ratio ?? '-'}, filter_pass=${r.is_filter_pass}) / 発掘順位=${r.hakkutsu_rank ?? '圏外'} (score=${r.hakkutsu_score ?? '-'})`
    )
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
