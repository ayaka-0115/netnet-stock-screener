// EDINET財務データパーサー
// J-GAAP・IFRSの両方に対応
//
// EDINET APIのdocuments取得（type=5）はXBRLインスタンスファイルではなく、
// タグ・値を展開済みのCSV（UTF-16LE、タブ区切り、ZIP格納）を返す。
// type=1（提出書類一式）はインラインXBRL（.htmにXBRLタグが埋め込まれた形式）で
// 素の.xbrlファイルは含まれないため、構造化済みのCSVを直接パースする方式に統一する。

import AdmZip from 'adm-zip'

export interface FinancialData {
  cash_and_equivalents: number | null
  trade_receivables: number | null
  inventories: number | null
  other_current_assets: number | null
  investment_securities: number | null
  total_liabilities: number | null
  total_assets: number | null
  total_equity: number | null
  shares_outstanding: number | null
  is_calculation_possible: boolean
  calculation_impossible_reason: string | null
}

export interface FinancialDataV2 extends FinancialData {
  securities_holdings: number | null
  short_term_loans: number | null
  current_long_term_loans: number | null
  current_bonds_payable: number | null
  commercial_paper: number | null
  bonds_payable: number | null
  long_term_loans: number | null
  minority_interests: number | null
  operating_income: number | null
  net_sales: number | null
  net_income_actual: number | null
  net_income_forecast: number | null
  eps_actual: number | null
  bps_actual: number | null
  dividend_per_share: number | null
  missing_fields: string[]
}

type FieldKey = keyof Omit<FinancialDataV2, 'is_calculation_possible' | 'calculation_impossible_reason' | 'missing_fields'>

// 要素ID（タグ名）マッピング（J-GAAP）。同一フィールドに複数候補がある場合は先頭から優先。
const JGAAP_ELEMENTS: Record<FieldKey, string[]> = {
  cash_and_equivalents: ['jppfs_cor:CashAndDeposits', 'jpcrp_cor:CashAndDeposits'],
  trade_receivables: [
    'jppfs_cor:NotesAndAccountsReceivableTrade',
    'jppfs_cor:AccountsReceivableTrade',
    'jppfs_cor:NotesAndAccountsReceivableTradeAndContractAssets',
  ],
  inventories: ['jppfs_cor:InventoriesTotal', 'jppfs_cor:Inventories'],
  other_current_assets: ['jppfs_cor:OtherCurrentAssets'],
  investment_securities: ['jppfs_cor:InvestmentSecurities'],
  total_liabilities: ['jppfs_cor:Liabilities'],
  total_assets: ['jppfs_cor:Assets'],
  total_equity: ['jppfs_cor:NetAssets'],
  shares_outstanding: [
    'jppfs_cor:NumberOfSharesIssuedAndOutstanding',
    'jpcrp_cor:TotalNumberOfIssuedSharesSummaryOfBusinessResults',
  ],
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
  net_income_actual: [
    'jppfs_cor:ProfitAttributableToOwnersOfParent',
    'jppfs_cor:NetIncome',
    'jpcrp_cor:ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults',
  ],
  // 業績予想は有価証券報告書のXBRLタグとしては通常開示されない（決算短信＝TDnet側の情報）。
  // 稀に開示されるケース向けに候補を残すが、多くの銘柄でnullになる想定。
  net_income_forecast: [
    'jpcrp_cor:ForecastProfitAttributableToOwnersOfParent',
    'jpcrp_cor:NextYearForecastProfitAttributableToOwnersOfParent',
  ],
  eps_actual: ['jppfs_cor:BasicEarningsLossPerShare', 'jpcrp_cor:BasicEarningsLossPerShareSummaryOfBusinessResults'],
  bps_actual: ['jppfs_cor:BookValuePerShare', 'jppfs_cor:NetAssetsPerShare', 'jpcrp_cor:NetAssetsPerShareSummaryOfBusinessResults'],
  dividend_per_share: ['jppfs_cor:DividendPaidPerShareOfCommonStock', 'jppfs_cor:DividendPerShare'],
}

// IFRS要素マッピング（業績予想はIFRS採用企業もjpcrp_cor側で開示される）
const IFRS_ELEMENTS: Record<FieldKey, string[]> = {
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
  net_income_actual: [
    'ifrs-full:ProfitLossAttributableToOwnersOfParent',
    'ifrs-full:ProfitLoss',
    'jpcrp_cor:ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults',
  ],
  net_income_forecast: [
    'jpcrp_cor:ForecastProfitAttributableToOwnersOfParent',
    'jpcrp_cor:NextYearForecastProfitAttributableToOwnersOfParent',
  ],
  eps_actual: ['ifrs-full:BasicEarningsLossPerShare', 'jpcrp_cor:BasicEarningsLossPerShareSummaryOfBusinessResults'],
  bps_actual: ['jpcrp_cor:NetAssetsPerShareSummaryOfBusinessResults'],
  dividend_per_share: ['ifrs-full:DividendsPerShare', 'ifrs-full:DividendsPaidPerShare'],
}

// コンテキストIDの優先順位（連結・当期を最優先。会社によっては個別のみのケースもある）
const CONTEXT_PRIORITY = [
  'CurrentYearInstant',
  'CurrentYearDuration',
  'CurrentYearInstant_NonConsolidatedMember',
  'CurrentYearDuration_NonConsolidatedMember',
]

type CsvValue = { value: number; unitId: string }
type ParsedCsv = Map<string, Map<string, CsvValue>>

function emptyResult(reason: string | null, calculationPossible = false): FinancialDataV2 {
  return {
    cash_and_equivalents: null,
    trade_receivables: null,
    inventories: null,
    other_current_assets: null,
    investment_securities: null,
    total_liabilities: null,
    total_assets: null,
    total_equity: null,
    shares_outstanding: null,
    securities_holdings: null,
    short_term_loans: null,
    current_long_term_loans: null,
    current_bonds_payable: null,
    commercial_paper: null,
    bonds_payable: null,
    long_term_loans: null,
    minority_interests: null,
    operating_income: null,
    net_sales: null,
    net_income_actual: null,
    net_income_forecast: null,
    eps_actual: null,
    bps_actual: null,
    dividend_per_share: null,
    missing_fields: [],
    is_calculation_possible: calculationPossible,
    calculation_impossible_reason: reason,
  }
}

// EDINETのCSVは "値1"\t"値2"\t... の形式（ダブルクォート囲み・タブ区切り）
function parseCsvLine(line: string): string[] {
  const cells: string[] = []
  const re = /"((?:[^"])*)"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(line)) !== null) {
    cells.push(m[1])
  }
  return cells
}

function parseCsv(text: string): ParsedCsv {
  const map: ParsedCsv = new Map()
  const lines = text.split('\n')

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    const cells = parseCsvLine(line)
    // 要素ID, 項目名, コンテキストID, 相対年度, 連結・個別, 期間・時点, ユニットID, 単位, 値
    if (cells.length < 9) continue
    const [elementId, , contextId, , , , unitId, , rawValue] = cells

    const num = Number(rawValue)
    if (rawValue === '' || isNaN(num)) continue

    if (!map.has(elementId)) map.set(elementId, new Map())
    map.get(elementId)!.set(contextId, { value: num, unitId })
  }

  return map
}

// financials テーブルは金額項目を千円単位で保持する規約（schema・calc-screening双方が前提）。
// EDINETのCSVはユニットID=JPYの金額を「円」の生値で返すため、千円に変換する。
// 1株当たり指標（JPYPerShares）・株式数（shares）はそのままの値を使う。
function extractField(parsed: ParsedCsv, candidates: string[]): number | null {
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

function findCsvEntry(zip: AdmZip) {
  const entries = zip.getEntries().filter((e) => e.entryName.toLowerCase().endsWith('.csv'))
  // 監査報告書（jpaud-）ではなく本表（jpcrp-...-asr-等）のCSVを優先する
  return (
    entries.find((e) => /jpcrp.*-asr-/i.test(e.entryName)) ??
    entries.find((e) => !/jpaud/i.test(e.entryName)) ??
    entries[0]
  )
}

function extractFinancials(zipBuffer: Buffer): FinancialDataV2 {
  let zip: AdmZip
  try {
    zip = new AdmZip(zipBuffer)
  } catch {
    return emptyResult('ZIPファイルの展開に失敗')
  }

  const csvEntry = findCsvEntry(zip)
  if (!csvEntry) {
    return emptyResult('XBRLファイルが見つからない')
  }

  let text: string
  try {
    text = csvEntry.getData().toString('utf16le')
  } catch {
    return emptyResult('CSVのデコードに失敗')
  }

  const parsed = parseCsv(text)
  const isIfrs = [...parsed.keys()].some((k) => k.startsWith('ifrs-full:'))
  const elementMap = isIfrs ? IFRS_ELEMENTS : JGAAP_ELEMENTS

  const result = emptyResult(null, true)
  const missingFields: string[] = []

  for (const [field, candidates] of Object.entries(elementMap) as [FieldKey, string[]][]) {
    const value = extractField(parsed, candidates)
    ;(result as unknown as Record<string, number | null>)[field] = value
    if (value === null) missingFields.push(field)
  }
  result.missing_fields = missingFields

  const missing: string[] = []
  if (result.total_liabilities === null) missing.push('総負債')
  const hasAnyCurrentAsset =
    result.cash_and_equivalents !== null || result.trade_receivables !== null || result.inventories !== null
  if (!hasAnyCurrentAsset) missing.push('流動資産（現預金・売掛・棚卸のいずれか）')

  if (missing.length > 0) {
    result.is_calculation_possible = false
    result.calculation_impossible_reason = `必須項目が取得できなかった: ${missing.join('、')}`
  }

  return result
}

export function parseXbrlFromZip(zipBuffer: Buffer): FinancialData {
  const full = extractFinancials(zipBuffer)
  return {
    cash_and_equivalents: full.cash_and_equivalents,
    trade_receivables: full.trade_receivables,
    inventories: full.inventories,
    other_current_assets: full.other_current_assets,
    investment_securities: full.investment_securities,
    total_liabilities: full.total_liabilities,
    total_assets: full.total_assets,
    total_equity: full.total_equity,
    shares_outstanding: full.shares_outstanding,
    is_calculation_possible: full.is_calculation_possible,
    calculation_impossible_reason: full.calculation_impossible_reason,
  }
}

export function parseXbrlV2FromZip(zipBuffer: Buffer): FinancialDataV2 {
  return extractFinancials(zipBuffer)
}
