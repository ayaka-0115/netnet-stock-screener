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
