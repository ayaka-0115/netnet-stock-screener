// EDINET XBRLパーサー
// J-GAAP・IFRSの両方に対応

import AdmZip from 'adm-zip'
import { XMLParser } from 'fast-xml-parser'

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

// XBRL要素名のマッピング（J-GAAP）
// contextRef の優先順位: CurrentYearInstant_NonConsolidatedMember > CurrentYearInstant
const JGAAP_ELEMENTS: Record<keyof Omit<FinancialData, 'is_calculation_possible' | 'calculation_impossible_reason'>, string[]> = {
  cash_and_equivalents: [
    'jppfs_cor:CashAndDeposits',
    'jpcrp_cor:CashAndDeposits',
    'CashAndDeposits',
  ],
  trade_receivables: [
    'jppfs_cor:NotesAndAccountsReceivableTrade',
    'jpcrp_cor:NotesAndAccountsReceivableTrade',
    'jppfs_cor:AccountsReceivableTrade',
    'NotesAndAccountsReceivableTrade',
    'AccountsReceivableTrade',
  ],
  inventories: [
    'jppfs_cor:InventoriesTotal',
    'jpcrp_cor:InventoriesTotal',
    'jppfs_cor:Inventories',
    'InventoriesTotal',
    'Inventories',
  ],
  other_current_assets: [
    'jppfs_cor:OtherCurrentAssets',
    'jpcrp_cor:OtherCurrentAssets',
    'OtherCurrentAssets',
  ],
  investment_securities: [
    'jppfs_cor:InvestmentSecurities',
    'jpcrp_cor:InvestmentSecurities',
    'InvestmentSecurities',
  ],
  total_liabilities: [
    'jppfs_cor:Liabilities',
    'jpcrp_cor:Liabilities',
    'Liabilities',
  ],
  total_assets: [
    'jppfs_cor:Assets',
    'jpcrp_cor:Assets',
    'Assets',
  ],
  total_equity: [
    'jppfs_cor:NetAssets',
    'jpcrp_cor:NetAssets',
    'NetAssets',
  ],
  shares_outstanding: [
    'jppfs_cor:NumberOfSharesIssuedAndOutstanding',
    'jpcrp_cor:NumberOfSharesIssuedAndOutstanding',
    'NumberOfSharesIssuedAndOutstanding',
  ],
}

// IFRS要素名マッピング
const IFRS_ELEMENTS: Record<keyof Omit<FinancialData, 'is_calculation_possible' | 'calculation_impossible_reason'>, string[]> = {
  cash_and_equivalents: ['ifrs-full:CashAndCashEquivalents'],
  trade_receivables: ['ifrs-full:TradeAndOtherCurrentReceivables', 'ifrs-full:CurrentTradeReceivables'],
  inventories: ['ifrs-full:Inventories', 'ifrs-full:CurrentInventories'],
  other_current_assets: ['ifrs-full:OtherCurrentAssets'],
  investment_securities: ['ifrs-full:OtherNoncurrentFinancialAssets', 'ifrs-full:InvestmentsAccountedForUsingEquityMethod'],
  total_liabilities: ['ifrs-full:Liabilities'],
  total_assets: ['ifrs-full:Assets'],
  total_equity: ['ifrs-full:Equity'],
  shares_outstanding: ['ifrs-full:NumberOfSharesOutstanding'],
}

// currentYear系のcontextRefにマッチするか判定
function isCurrentYearContext(contextRef: string): boolean {
  return (
    contextRef.includes('CurrentYear') ||
    contextRef.includes('CurrentPeriod') ||
    contextRef.includes('FilingDate') ||
    contextRef === 'instant'
  )
}

function isConsolidated(contextRef: string): boolean {
  return !contextRef.includes('NonConsolidated')
}

type XbrlValue = {
  value: number
  contextRef: string
  isConsolidated: boolean
}

function extractValues(flatElements: Record<string, unknown>, elementNames: string[]): number | null {
  const candidates: XbrlValue[] = []

  for (const name of elementNames) {
    const raw = flatElements[name]
    if (!raw) continue

    const items = Array.isArray(raw) ? raw : [raw]
    for (const item of items) {
      if (typeof item === 'object' && item !== null) {
        const obj = item as Record<string, unknown>
        const contextRef = (obj['@_contextRef'] as string) || ''
        const val = obj['#text'] ?? obj['@_value'] ?? item

        if (isCurrentYearContext(contextRef) && val !== undefined) {
          const num = Number(val)
          if (!isNaN(num)) {
            candidates.push({ value: num, contextRef, isConsolidated: isConsolidated(contextRef) })
          }
        }
      } else if (typeof item === 'number') {
        candidates.push({ value: item, contextRef: '', isConsolidated: true })
      }
    }
  }

  if (candidates.length === 0) return null

  // 連結優先、次に単体
  const consolidated = candidates.filter((c) => c.isConsolidated)
  return consolidated.length > 0 ? consolidated[0].value : candidates[0].value
}

function flattenXml(obj: unknown, result: Record<string, unknown> = {}): Record<string, unknown> {
  if (typeof obj !== 'object' || obj === null) return result

  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (key === '#text' || key.startsWith('@_')) continue
    if (Array.isArray(value)) {
      result[key] = value
    } else if (typeof value === 'object' && value !== null) {
      result[key] = value
      flattenXml(value, result)
    } else {
      result[key] = value
    }
  }
  return result
}

export function parseXbrlFromZip(zipBuffer: Buffer): FinancialData {
  let zip: AdmZip
  try {
    zip = new AdmZip(zipBuffer)
  } catch {
    return notParseable('ZIPファイルの展開に失敗')
  }

  // XBRLファイルを探す（.xbrl 拡張子）
  const xbrlEntry = zip
    .getEntries()
    .find((e) => e.entryName.endsWith('.xbrl') && !e.isDirectory)

  if (!xbrlEntry) {
    return notParseable('XBRLファイルが見つからない')
  }

  const xmlContent = xbrlEntry.getData().toString('utf-8')

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    textNodeName: '#text',
    allowBooleanAttributes: true,
    parseAttributeValue: true,
    parseTagValue: true,
    isArray: (name) => {
      // 同名要素が複数存在する可能性のある要素は配列として扱う
      return name.includes('jppfs_cor:') || name.includes('jpcrp_cor:') || name.includes('ifrs-full:')
    },
  })

  let parsed: Record<string, unknown>
  try {
    parsed = parser.parse(xmlContent)
  } catch {
    return notParseable('XBRLのXMLパースに失敗')
  }

  const flat = flattenXml(parsed)

  // IFRS かどうかを判定（名前空間の存在で判定）
  const isIfrs = xmlContent.includes('ifrs-full:') || xmlContent.includes('xmlns:ifrs')
  const elementMap = isIfrs ? IFRS_ELEMENTS : JGAAP_ELEMENTS

  const result: FinancialData = {
    cash_and_equivalents: null,
    trade_receivables: null,
    inventories: null,
    other_current_assets: null,
    investment_securities: null,
    total_liabilities: null,
    total_assets: null,
    total_equity: null,
    shares_outstanding: null,
    is_calculation_possible: true,
    calculation_impossible_reason: null,
  }

  for (const [field, names] of Object.entries(elementMap)) {
    const key = field as keyof typeof elementMap
    result[key] = extractValues(flat, names)
  }

  // 算出に必須な項目が揃っているか確認
  const missing: string[] = []
  if (result.total_liabilities === null) missing.push('総負債')

  const hasAnyCurrentAsset =
    result.cash_and_equivalents !== null ||
    result.trade_receivables !== null ||
    result.inventories !== null

  if (!hasAnyCurrentAsset) missing.push('流動資産（現預金・売掛・棚卸のいずれか）')

  if (missing.length > 0) {
    result.is_calculation_possible = false
    result.calculation_impossible_reason = `必須項目が取得できなかった: ${missing.join('、')}`
  }

  return result
}

function notParseable(reason: string): FinancialData {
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
    is_calculation_possible: false,
    calculation_impossible_reason: reason,
  }
}

// ======= v2 拡張フィールド =======

export interface FinancialDataV2 extends FinancialData {
  securities_holdings: number | null         // 有価証券
  short_term_loans: number | null            // 短期借入金
  current_long_term_loans: number | null     // 1年内返済予定の長期借入金
  current_bonds_payable: number | null       // 1年内償還予定の社債
  commercial_paper: number | null            // コマーシャル・ペーパー
  bonds_payable: number | null               // 社債
  long_term_loans: number | null             // 長期借入金
  minority_interests: number | null          // 非支配株主持分
  operating_income: number | null            // 営業利益
  net_sales: number | null                   // 売上高
  net_income_actual: number | null           // 当期純利益（実績）
  eps_actual: number | null                  // 基本的1株当たり当期純利益
  bps_actual: number | null                  // 1株当たり純資産
  dividend_per_share: number | null          // 1株当たり配当金
  missing_fields: string[]
}

const JGAAP_V2_ELEMENTS: Record<string, string[]> = {
  securities_holdings: [
    'jppfs_cor:SecuritiesHeld',
    'jpcrp_cor:SecuritiesHeld',
    'jppfs_cor:ShortTermInvestmentSecurities',
    'jpcrp_cor:ShortTermInvestmentSecurities',
  ],
  short_term_loans: [
    'jppfs_cor:ShortTermLoansPayable',
    'jpcrp_cor:ShortTermLoansPayable',
    'ShortTermLoansPayable',
  ],
  current_long_term_loans: [
    'jppfs_cor:CurrentPortionOfLongTermLoansPayable',
    'jpcrp_cor:CurrentPortionOfLongTermLoansPayable',
    'CurrentPortionOfLongTermLoansPayable',
  ],
  current_bonds_payable: [
    'jppfs_cor:CurrentPortionOfBondsPayable',
    'jpcrp_cor:CurrentPortionOfBondsPayable',
    'CurrentPortionOfBondsPayable',
  ],
  commercial_paper: [
    'jppfs_cor:CommercialPapers',
    'jpcrp_cor:CommercialPapers',
    'CommercialPapers',
  ],
  bonds_payable: [
    'jppfs_cor:BondsPayable',
    'jpcrp_cor:BondsPayable',
    'BondsPayable',
  ],
  long_term_loans: [
    'jppfs_cor:LongTermLoansPayable',
    'jpcrp_cor:LongTermLoansPayable',
    'LongTermLoansPayable',
  ],
  minority_interests: [
    'jppfs_cor:NoncontrollingInterests',
    'jpcrp_cor:NoncontrollingInterests',
    'jppfs_cor:MinorityInterests',
    'NoncontrollingInterests',
    'MinorityInterests',
  ],
  operating_income: [
    'jppfs_cor:OperatingIncome',
    'jpcrp_cor:OperatingIncome',
    'OperatingIncome',
  ],
  net_sales: [
    'jppfs_cor:NetSales',
    'jpcrp_cor:NetSales',
    'jppfs_cor:Revenues',
    'NetSales',
    'Revenues',
  ],
  net_income_actual: [
    'jppfs_cor:ProfitAttributableToOwnersOfParent',
    'jpcrp_cor:ProfitAttributableToOwnersOfParent',
    'jppfs_cor:NetIncome',
    'jpcrp_cor:NetIncome',
    'ProfitAttributableToOwnersOfParent',
  ],
  eps_actual: [
    'jppfs_cor:BasicEarningsLossPerShare',
    'jpcrp_cor:BasicEarningsLossPerShare',
    'jppfs_cor:NetIncomePerShare',
    'BasicEarningsLossPerShare',
  ],
  bps_actual: [
    'jppfs_cor:BookValuePerShare',
    'jpcrp_cor:BookValuePerShare',
    'jppfs_cor:NetAssetsPerShare',
    'BookValuePerShare',
  ],
  dividend_per_share: [
    'jppfs_cor:DividendPaidPerShareOfCommonStock',
    'jpcrp_cor:DividendPaidPerShareOfCommonStock',
    'jppfs_cor:DividendPerShare',
    'DividendPaidPerShareOfCommonStock',
    'DividendPerShare',
  ],
}

const IFRS_V2_ELEMENTS: Record<string, string[]> = {
  securities_holdings: ['ifrs-full:OtherCurrentFinancialAssets'],
  short_term_loans: ['ifrs-full:ShorttermBorrowings', 'ifrs-full:CurrentBorrowings'],
  current_long_term_loans: ['ifrs-full:CurrentPortionOfNoncurrentBorrowings'],
  current_bonds_payable: ['ifrs-full:CurrentPortionOfLongtermBorrowings'],
  commercial_paper: [],
  bonds_payable: ['ifrs-full:Debentures', 'ifrs-full:Bonds'],
  long_term_loans: ['ifrs-full:NoncurrentBorrowings', 'ifrs-full:LongtermBorrowings'],
  minority_interests: ['ifrs-full:NoncontrollingInterests'],
  operating_income: ['ifrs-full:ProfitLossFromOperatingActivities', 'ifrs-full:OperatingProfitLoss'],
  net_sales: ['ifrs-full:Revenue'],
  net_income_actual: ['ifrs-full:ProfitLossAttributableToOwnersOfParent', 'ifrs-full:ProfitLoss'],
  eps_actual: ['ifrs-full:BasicEarningsLossPerShare'],
  bps_actual: ['ifrs-full:BookValuePerShare'],
  dividend_per_share: ['ifrs-full:DividendsPerShare', 'ifrs-full:DividendsPaidPerShare'],
}

export function parseXbrlV2FromZip(zipBuffer: Buffer): FinancialDataV2 {
  const base = parseXbrlFromZip(zipBuffer)

  let zip: AdmZip
  try {
    zip = new AdmZip(zipBuffer)
  } catch {
    return { ...base, ...emptyV2Fields([]) }
  }

  const xbrlEntry = zip
    .getEntries()
    .find((e) => e.entryName.endsWith('.xbrl') && !e.isDirectory)

  if (!xbrlEntry) {
    return { ...base, ...emptyV2Fields([]) }
  }

  const xmlContent = xbrlEntry.getData().toString('utf-8')
  const isIfrs = xmlContent.includes('ifrs-full:') || xmlContent.includes('xmlns:ifrs')
  const v2Map = isIfrs ? IFRS_V2_ELEMENTS : JGAAP_V2_ELEMENTS

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    textNodeName: '#text',
    allowBooleanAttributes: true,
    parseAttributeValue: true,
    parseTagValue: true,
    isArray: (name) => {
      return name.includes('jppfs_cor:') || name.includes('jpcrp_cor:') || name.includes('ifrs-full:')
    },
  })

  let parsed: Record<string, unknown>
  try {
    parsed = parser.parse(xmlContent)
  } catch {
    return { ...base, ...emptyV2Fields([]) }
  }

  const flat = flattenXml(parsed)
  const missingFields: string[] = []

  const v2Result: Partial<FinancialDataV2> = {}
  for (const [field, names] of Object.entries(v2Map)) {
    const val = extractValues(flat, names)
    if (val === null) missingFields.push(field)
    ;(v2Result as Record<string, unknown>)[field] = val
  }

  return {
    ...base,
    securities_holdings: v2Result.securities_holdings ?? null,
    short_term_loans: v2Result.short_term_loans ?? null,
    current_long_term_loans: v2Result.current_long_term_loans ?? null,
    current_bonds_payable: v2Result.current_bonds_payable ?? null,
    commercial_paper: v2Result.commercial_paper ?? null,
    bonds_payable: v2Result.bonds_payable ?? null,
    long_term_loans: v2Result.long_term_loans ?? null,
    minority_interests: v2Result.minority_interests ?? null,
    operating_income: v2Result.operating_income ?? null,
    net_sales: v2Result.net_sales ?? null,
    net_income_actual: v2Result.net_income_actual ?? null,
    eps_actual: v2Result.eps_actual ?? null,
    bps_actual: v2Result.bps_actual ?? null,
    dividend_per_share: v2Result.dividend_per_share ?? null,
    missing_fields: missingFields,
  }
}

function emptyV2Fields(missing: string[]): Omit<FinancialDataV2, keyof FinancialData> {
  return {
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
    eps_actual: null,
    bps_actual: null,
    dividend_per_share: null,
    missing_fields: missing,
  }
}
