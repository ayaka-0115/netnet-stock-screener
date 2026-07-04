// 全上場銘柄の有価証券報告書（EDINET）をバックフィルするワンショットスクリプト
// 過去約400日分の書類一覧を日次で取得し、docTypeCode=120（有価証券報告書）のみ処理する
// 既に取り込み済みのdocIDはスキップするため、中断しても再実行で続きから進む
// 実行: node --env-file=.env.local scripts/backfill-edinet.js
const { createClient } = require('@supabase/supabase-js')
const AdmZip = require('adm-zip')

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const EDINET_BASE = 'https://api.edinet-fsa.go.jp/api/v2'
const API_KEY = process.env.EDINET_API_KEY
const LOOKBACK_DAYS = Number(process.argv[2]) || 400
const CONCURRENCY = 3
const RETRY_LIMIT = 3
const DOC_LIST_DELAY_MS = 300 // documents.json呼び出し間隔（連続リクエストでのスロットリング回避）

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`)
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function fetchWithRetry(url, opts = {}, label = '') {
  let lastErr
  for (let attempt = 1; attempt <= RETRY_LIMIT; attempt++) {
    try {
      const res = await fetch(url, opts)
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}`)
        await sleep(1000 * attempt)
        continue
      }
      return res
    } catch (err) {
      lastErr = err
      await sleep(1000 * attempt)
    }
  }
  throw new Error(`${label} failed after ${RETRY_LIMIT} attempts: ${lastErr?.message}`)
}

async function fetchDocumentList(date) {
  const url = `${EDINET_BASE}/documents.json?date=${date}&type=2&Subscription-Key=${API_KEY}`
  const res = await fetchWithRetry(url, {}, `documents.json ${date}`)
  if (!res.ok) {
    if (res.status === 404) return []
    throw new Error(`documents.json ${date} failed: ${res.status}`)
  }
  const data = await res.json()
  // docTypeCode=120は上場企業の有報だけでなく投資信託等のファンド決算報告も含むため、
  // secCode（証券コード）を持つ=個別上場銘柄のみに絞る
  return (data.results || []).filter((d) => d.docTypeCode === '120' && d.secCode)
}

async function downloadXbrlZip(docID) {
  const url = `${EDINET_BASE}/documents/${docID}?type=5&Subscription-Key=${API_KEY}`
  const res = await fetchWithRetry(url, {}, `download ${docID}`)
  if (!res.ok) throw new Error(`download ${docID} failed: ${res.status}`)
  const arrayBuffer = await res.arrayBuffer()
  return Buffer.from(arrayBuffer)
}

// ---- 財務データパーサー（lib/edinet/xbrl-parser.tsのロジックをNode CommonJS用に複製）----
// EDINET type=5 は展開済みCSV（UTF-16LE・タブ区切り）を返す（素のXBRLファイルではない）
const JGAAP_ELEMENTS = {
  cash_and_equivalents: ['jppfs_cor:CashAndDeposits', 'jpcrp_cor:CashAndDeposits'],
  trade_receivables: ['jppfs_cor:NotesAndAccountsReceivableTrade', 'jppfs_cor:AccountsReceivableTrade', 'jppfs_cor:NotesAndAccountsReceivableTradeAndContractAssets'],
  inventories: ['jppfs_cor:InventoriesTotal', 'jppfs_cor:Inventories'],
  other_current_assets: ['jppfs_cor:OtherCurrentAssets'],
  investment_securities: ['jppfs_cor:InvestmentSecurities'],
  total_liabilities: ['jppfs_cor:Liabilities'],
  total_assets: ['jppfs_cor:Assets'],
  total_equity: ['jppfs_cor:NetAssets'],
  shares_outstanding: ['jppfs_cor:NumberOfSharesIssuedAndOutstanding', 'jpcrp_cor:TotalNumberOfIssuedSharesSummaryOfBusinessResults'],
  securities_holdings: ['jppfs_cor:SecuritiesHeld', 'jppfs_cor:ShortTermInvestmentSecurities'],
  short_term_loans: ['jppfs_cor:ShortTermLoansPayable'],
  current_long_term_loans: ['jppfs_cor:CurrentPortionOfLongTermLoansPayable'],
  current_bonds_payable: ['jppfs_cor:CurrentPortionOfBondsPayable'],
  commercial_paper: ['jppfs_cor:CommercialPapers'],
  bonds_payable: ['jppfs_cor:BondsPayable'],
  long_term_loans: ['jppfs_cor:LongTermLoansPayable'],
  minority_interests: ['jppfs_cor:NoncontrollingInterests', 'jppfs_cor:MinorityInterests'],
  operating_income: ['jppfs_cor:OperatingIncome'],
  net_sales: ['jppfs_cor:NetSales', 'jppfs_cor:Revenues', 'jpcrp_cor:NetSalesSummaryOfBusinessResults'],
  net_income_actual: ['jppfs_cor:ProfitAttributableToOwnersOfParent', 'jppfs_cor:NetIncome', 'jpcrp_cor:ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults'],
  net_income_forecast: ['jpcrp_cor:ForecastProfitAttributableToOwnersOfParent', 'jpcrp_cor:NextYearForecastProfitAttributableToOwnersOfParent'],
  eps_actual: ['jppfs_cor:BasicEarningsLossPerShare', 'jpcrp_cor:BasicEarningsLossPerShareSummaryOfBusinessResults'],
  bps_actual: ['jppfs_cor:BookValuePerShare', 'jppfs_cor:NetAssetsPerShare', 'jpcrp_cor:NetAssetsPerShareSummaryOfBusinessResults'],
  dividend_per_share: ['jppfs_cor:DividendPaidPerShareOfCommonStock', 'jppfs_cor:DividendPerShare'],
}
const IFRS_ELEMENTS = {
  cash_and_equivalents: ['ifrs-full:CashAndCashEquivalents'],
  trade_receivables: ['ifrs-full:TradeAndOtherCurrentReceivables', 'ifrs-full:CurrentTradeReceivables'],
  inventories: ['ifrs-full:Inventories', 'ifrs-full:CurrentInventories'],
  other_current_assets: ['ifrs-full:OtherCurrentAssets'],
  investment_securities: ['ifrs-full:OtherNoncurrentFinancialAssets', 'ifrs-full:InvestmentsAccountedForUsingEquityMethod'],
  total_liabilities: ['ifrs-full:Liabilities'],
  total_assets: ['ifrs-full:Assets'],
  total_equity: ['ifrs-full:Equity'],
  shares_outstanding: ['ifrs-full:NumberOfSharesOutstanding', 'jpcrp_cor:TotalNumberOfIssuedSharesSummaryOfBusinessResults'],
  securities_holdings: ['ifrs-full:OtherCurrentFinancialAssets'],
  short_term_loans: ['ifrs-full:ShorttermBorrowings', 'ifrs-full:CurrentBorrowings'],
  current_long_term_loans: ['ifrs-full:CurrentPortionOfNoncurrentBorrowings'],
  current_bonds_payable: ['ifrs-full:CurrentPortionOfLongtermBorrowings'],
  commercial_paper: [],
  bonds_payable: ['ifrs-full:Debentures', 'ifrs-full:Bonds'],
  long_term_loans: ['ifrs-full:NoncurrentBorrowings', 'ifrs-full:LongtermBorrowings'],
  minority_interests: ['ifrs-full:NoncontrollingInterests'],
  operating_income: ['ifrs-full:ProfitLossFromOperatingActivities', 'ifrs-full:OperatingProfitLoss'],
  net_sales: ['ifrs-full:Revenue', 'jpcrp_cor:NetSalesSummaryOfBusinessResults'],
  net_income_actual: ['ifrs-full:ProfitLossAttributableToOwnersOfParent', 'ifrs-full:ProfitLoss', 'jpcrp_cor:ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults'],
  net_income_forecast: ['jpcrp_cor:ForecastProfitAttributableToOwnersOfParent', 'jpcrp_cor:NextYearForecastProfitAttributableToOwnersOfParent'],
  eps_actual: ['ifrs-full:BasicEarningsLossPerShare', 'jpcrp_cor:BasicEarningsLossPerShareSummaryOfBusinessResults'],
  bps_actual: ['jpcrp_cor:NetAssetsPerShareSummaryOfBusinessResults'],
  dividend_per_share: ['ifrs-full:DividendsPerShare', 'ifrs-full:DividendsPaidPerShare'],
}
const CONTEXT_PRIORITY = [
  'CurrentYearInstant',
  'CurrentYearDuration',
  'CurrentYearInstant_NonConsolidatedMember',
  'CurrentYearDuration_NonConsolidatedMember',
]

function parseCsvLine(line) {
  const cells = []
  const re = /"((?:[^"])*)"/g
  let m
  while ((m = re.exec(line)) !== null) cells.push(m[1])
  return cells
}

function parseCsv(text) {
  const map = new Map()
  const lines = text.split('\n')
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    const cells = parseCsvLine(line)
    if (cells.length < 9) continue
    const [elementId, , contextId, , , , unitId, , rawValue] = cells
    const num = Number(rawValue)
    if (rawValue === '' || isNaN(num)) continue
    if (!map.has(elementId)) map.set(elementId, new Map())
    map.get(elementId).set(contextId, { value: num, unitId })
  }
  return map
}

// financialsは千円単位が規約。EDINETのCSVはユニットID=JPYの金額を円の生値で返すため変換する。
// 1株指標（JPYPerShares）・株式数（shares）はそのまま。
function extractField(parsed, candidates) {
  for (const elementId of candidates) {
    const contexts = parsed.get(elementId)
    if (!contexts) continue
    for (const ctx of CONTEXT_PRIORITY) {
      const cell = contexts.get(ctx)
      if (cell) return cell.unitId === 'JPY' ? cell.value / 1000 : cell.value
    }
  }
  return null
}

function findCsvEntry(zip) {
  const entries = zip.getEntries().filter((e) => e.entryName.toLowerCase().endsWith('.csv'))
  return (
    entries.find((e) => /jpcrp.*-asr-/i.test(e.entryName)) ||
    entries.find((e) => !/jpaud/i.test(e.entryName)) ||
    entries[0]
  )
}

function emptyResult(reason, calculationPossible) {
  return {
    cash_and_equivalents: null, trade_receivables: null, inventories: null, other_current_assets: null,
    investment_securities: null, total_liabilities: null, total_assets: null, total_equity: null,
    shares_outstanding: null, securities_holdings: null, short_term_loans: null, current_long_term_loans: null,
    current_bonds_payable: null, commercial_paper: null, bonds_payable: null, long_term_loans: null,
    minority_interests: null, operating_income: null, net_sales: null, net_income_actual: null,
    net_income_forecast: null, eps_actual: null, bps_actual: null, dividend_per_share: null,
    missing_fields: [], is_calculation_possible: !!calculationPossible, calculation_impossible_reason: reason,
  }
}

function parseXbrlV2FromZip(zipBuffer) {
  let zip
  try {
    zip = new AdmZip(zipBuffer)
  } catch {
    return emptyResult('ZIPファイルの展開に失敗')
  }
  const csvEntry = findCsvEntry(zip)
  if (!csvEntry) return emptyResult('XBRLファイルが見つからない')

  let text
  try {
    text = csvEntry.getData().toString('utf16le')
  } catch {
    return emptyResult('CSVのデコードに失敗')
  }

  const parsed = parseCsv(text)
  const isIfrs = [...parsed.keys()].some((k) => k.startsWith('ifrs-full:'))
  const elementMap = isIfrs ? IFRS_ELEMENTS : JGAAP_ELEMENTS

  const result = emptyResult(null, true)
  const missingFields = []
  for (const [field, candidates] of Object.entries(elementMap)) {
    const value = extractField(parsed, candidates)
    result[field] = value
    if (value === null) missingFields.push(field)
  }
  result.missing_fields = missingFields

  const missing = []
  if (result.total_liabilities === null) missing.push('総負債')
  const hasAnyCurrentAsset = result.cash_and_equivalents !== null || result.trade_receivables !== null || result.inventories !== null
  if (!hasAnyCurrentAsset) missing.push('流動資産（現預金・売掛・棚卸のいずれか）')
  if (missing.length > 0) {
    result.is_calculation_possible = false
    result.calculation_impossible_reason = `必須項目が取得できなかった: ${missing.join('、')}`
  }
  return result
}

// ---- メイン処理 ----
async function processDoc(doc, stats) {
  try {
    const { data: existing } = await supabase
      .from('financials')
      .select('id')
      .eq('edinet_document_id', doc.docID)
      .maybeSingle()

    if (existing) {
      stats.skipped++
      return
    }

    const { data: company, error: companyError } = await supabase
      .from('companies')
      .upsert(
        {
          edinet_code: doc.edinetCode,
          securities_code: doc.secCode ? doc.secCode.substring(0, 4) : null,
          company_name: doc.filerName,
        },
        { onConflict: 'edinet_code' }
      )
      .select('id')
      .single()

    if (companyError || !company) {
      stats.errors++
      stats.errorSamples.push(`company upsert ${doc.edinetCode}: ${companyError?.message}`)
      return
    }

    const zipBuffer = await downloadXbrlZip(doc.docID)
    const financial = parseXbrlV2FromZip(zipBuffer)

    const { error: insertError } = await supabase.from('financials').insert({
      company_id: company.id,
      edinet_document_id: doc.docID,
      period_start: doc.periodStart || null,
      period_end: doc.periodEnd,
      report_type: 'annual',
      cash_and_equivalents: financial.cash_and_equivalents,
      trade_receivables: financial.trade_receivables,
      inventories: financial.inventories,
      other_current_assets: financial.other_current_assets,
      investment_securities: financial.investment_securities,
      total_liabilities: financial.total_liabilities,
      total_assets: financial.total_assets,
      total_equity: financial.total_equity,
      shares_outstanding: financial.shares_outstanding,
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
      data_source_url: `https://disclosure2.edinet-fsa.go.jp/${doc.docID}`,
      fetched_at: new Date().toISOString(),
      is_calculation_possible: financial.is_calculation_possible,
      calculation_impossible_reason: financial.calculation_impossible_reason,
    })

    if (insertError) {
      stats.errors++
      stats.errorSamples.push(`financials insert ${doc.docID}: ${insertError.message}`)
    } else {
      stats.upserted++
      if (financial.net_income_forecast !== null) stats.hasForecast++
    }
  } catch (err) {
    stats.errors++
    stats.errorSamples.push(`${doc.docID}: ${err.message}`)
  }
}

async function runPool(items, worker, concurrency) {
  let idx = 0
  async function next() {
    while (idx < items.length) {
      const i = idx++
      await worker(items[i])
    }
  }
  await Promise.all(Array.from({ length: concurrency }, next))
}

async function main() {
  const stats = { days: 0, processed: 0, upserted: 0, skipped: 0, errors: 0, hasForecast: 0, errorSamples: [] }

  const today = new Date()
  const dates = []
  for (let i = 0; i < LOOKBACK_DAYS; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const dow = d.getDay()
    if (dow === 0 || dow === 6) continue // 土日スキップ
    dates.push(d.toISOString().split('T')[0])
  }
  dates.reverse() // 古い日付から処理

  log(`Backfill start: ${dates.length} business days to scan (${dates[0]} 〜 ${dates[dates.length - 1]})`)

  let consecutiveEmptyDays = 0

  for (const date of dates) {
    stats.days++
    let docs
    try {
      docs = await fetchDocumentList(date)
    } catch (err) {
      log(`documents.json ${date} failed, skipping day: ${err.message}`)
      stats.errorSamples.push(`documents.json ${date}: ${err.message}`)
      await sleep(DOC_LIST_DELAY_MS)
      continue
    }

    await sleep(DOC_LIST_DELAY_MS)

    if (docs.length === 0) {
      consecutiveEmptyDays++
      // 日本の祝日は数日程度しか連続しないため、大量の連続空振りはスロットリング等の異常を疑う
      if (consecutiveEmptyDays === 15) {
        log(`WARNING: ${consecutiveEmptyDays} consecutive empty days up to ${date} — possible throttling, not just holidays`)
      }
      continue
    }
    consecutiveEmptyDays = 0

    stats.processed += docs.length
    await runPool(docs, (doc) => processDoc(doc, stats), CONCURRENCY)

    log(
      `[${date}] docs=${docs.length} | cumulative: processed=${stats.processed} upserted=${stats.upserted} skipped=${stats.skipped} errors=${stats.errors} hasForecast=${stats.hasForecast}`
    )
  }

  log('=== Backfill complete ===')
  log(JSON.stringify({ ...stats, errorSamples: stats.errorSamples.slice(0, 20) }, null, 2))
}

main().catch((err) => {
  console.error('FATAL:', err)
  process.exit(1)
})
