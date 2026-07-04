// /ranking・/hakkutsu・銘柄詳細・リンチチャートが実際に呼び出すクエリロジックを
// 全市場データに対して直接実行し、正しい値が返るかを検証する
// 実行: node --env-file=.env.local scripts/verify-api-data.js
const { createClient } = require('@supabase/supabase-js')
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const DATE = '2026-07-02'

async function checkRankingDiscountRatio() {
  const { data, error } = await supabase
    .from('screening_results')
    .select('discount_ratio, real_per, real_per_actual, companies!inner(securities_code, company_name)')
    .eq('date', DATE)
    .eq('preset_name', 'v2')
    .eq('is_calculation_possible', true)
    .eq('is_filter_pass', true)
    .not('discount_ratio', 'is', null)
    .order('discount_ratio', { ascending: false })
    .limit(5)
  if (error) throw error
  console.log('[/ranking 割安度タブ] top5:', data.map((d) => `${d.companies.securities_code} ${d.discount_ratio}`).join(', '))
  return data.length > 0
}

async function checkRankingRealPerFallback() {
  const { data, error } = await supabase
    .from('screening_results')
    .select('real_per, real_per_actual, companies!inner(securities_code, company_name)')
    .eq('date', DATE)
    .eq('preset_name', 'v2')
    .eq('is_filter_pass', true)
    .or('real_per.not.is.null,real_per_actual.not.is.null')
  if (error) throw error
  const sorted = data
    .map((d) => ({ ...d, effective: d.real_per ?? d.real_per_actual }))
    .sort((a, b) => a.effective - b.effective)
    .slice(0, 5)
  console.log('[/ranking 実質的PERタブ・フォールバック込み] 件数:', data.length, 'top5:', sorted.map((d) => `${d.companies.securities_code} ${d.effective}${d.real_per === null ? '(実績)' : ''}`).join(', '))
  return data.length > 0
}

async function checkHakkutsu() {
  const { data, error } = await supabase
    .from('hakkutsu_scores')
    .select('total_score, companies!inner(securities_code, company_name)')
    .eq('date', DATE)
    .order('total_score', { ascending: false })
    .limit(5)
  if (error) throw error
  console.log('[/hakkutsu] top5:', data.map((d) => `${d.companies.securities_code} ${d.total_score}`).join(', '))
  return data.length > 0
}

async function checkStockDetail(code) {
  const { data: company, error: coErr } = await supabase.from('companies').select('*').eq('securities_code', code).single()
  if (coErr) throw coErr
  const { data: screening, error: scrErr } = await supabase
    .from('screening_results')
    .select('*')
    .eq('company_id', company.id)
    .eq('preset_name', 'v2')
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (scrErr) throw scrErr
  console.log(
    `[/stock/${code}] ${company.company_name}: discount_ratio=${screening?.discount_ratio} real_per=${screening?.real_per} real_per_actual=${screening?.real_per_actual} market_cap=${screening?.market_cap}`
  )
  return !!screening
}

async function checkLynchPrices(code) {
  const { data: company } = await supabase.from('companies').select('id').eq('securities_code', code).single()
  const data = []
  for (let offset = 0; ; offset += 1000) {
    const { data: page, error } = await supabase
      .from('prices')
      .select('date, close_price')
      .eq('company_id', company.id)
      .not('close_price', 'is', null)
      .order('date', { ascending: true })
      .range(offset, offset + 999)
    if (error) throw error
    data.push(...page)
    if (page.length < 1000) break
  }
  const earliest = data[0]?.date
  const latest = data[data.length - 1]?.date
  console.log(`[リンチチャート /api/lynch/prices ${code}] 件数=${data.length} 期間=${earliest}〜${latest}`)
  return data.length > 0
}

async function main() {
  const results = {}
  results.ranking_discount = await checkRankingDiscountRatio()
  results.ranking_real_per_fallback = await checkRankingRealPerFallback()
  results.hakkutsu = await checkHakkutsu()
  results.stock_1897 = await checkStockDetail('1897')
  results.stock_6619 = await checkStockDetail('6619')
  results.lynch_1897 = await checkLynchPrices('1897')
  results.lynch_6619 = await checkLynchPrices('6619')

  console.log('\n=== 検証結果サマリー ===')
  console.log(JSON.stringify(results, null, 2))
  const allOk = Object.values(results).every(Boolean)
  console.log(allOk ? 'ALL CHECKS PASSED' : 'SOME CHECKS FAILED')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
