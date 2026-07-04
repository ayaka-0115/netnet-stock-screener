import AdmZip from 'adm-zip'
import { parseXbrlFromZip, parseXbrlV2FromZip } from '@/lib/edinet/xbrl-parser'

interface CsvRow {
  elementId: string
  contextId: string
  value: string
  unitId?: string // 既定は'JPY'（金額・円）。1株指標は'JPYPerShares'、株式数は'shares'
}

// EDINET実データ形式（UTF-16LE・タブ区切り・ダブルクォート囲み）を再現するヘルパー
// ユニットID=JPYの金額は生の円単位（パーサー側で千円に変換される想定）
function makeCsvZip(rows: CsvRow[], fileName = 'XBRL_TO_CSV/jpcrp030000-asr-001_E00000-000_test.csv'): Buffer {
  const header = '"要素ID"\t"項目名"\t"コンテキストID"\t"相対年度"\t"連結・個別"\t"期間・時点"\t"ユニットID"\t"単位"\t"値"'
  const lines = rows.map(
    (r) => `"${r.elementId}"\t"項目名"\t"${r.contextId}"\t"当期"\t"連結"\t"期間"\t"${r.unitId ?? 'JPY'}"\t"円"\t"${r.value}"`
  )
  const csvText = '﻿' + [header, ...lines].join('\n')
  const zip = new AdmZip()
  zip.addFile(fileName, Buffer.from(csvText, 'utf16le'))
  return zip.toBuffer()
}

// 値は生の円単位（EDINET実データに準拠）。パーサーは千円に変換して返す想定なので、
// 例えば'5000000000'（50億円）→期待値は5000000（千円）
const SAMPLE_JGAAP_ROWS: CsvRow[] = [
  { elementId: 'jppfs_cor:CashAndDeposits', contextId: 'CurrentYearInstant', value: '5000000000' },
  { elementId: 'jppfs_cor:NotesAndAccountsReceivableTrade', contextId: 'CurrentYearInstant', value: '3000000000' },
  { elementId: 'jppfs_cor:InventoriesTotal', contextId: 'CurrentYearInstant', value: '2000000000' },
  { elementId: 'jppfs_cor:OtherCurrentAssets', contextId: 'CurrentYearInstant', value: '1000000000' },
  { elementId: 'jppfs_cor:InvestmentSecurities', contextId: 'CurrentYearInstant', value: '500000000' },
  { elementId: 'jppfs_cor:Liabilities', contextId: 'CurrentYearInstant', value: '4000000000' },
  { elementId: 'jppfs_cor:Assets', contextId: 'CurrentYearInstant', value: '12000000000' },
  { elementId: 'jppfs_cor:NetAssets', contextId: 'CurrentYearInstant', value: '8000000000' },
]

describe('parseXbrlFromZip', () => {
  it('J-GAAPのCSVから財務データを正しく抽出し、円単位を千円に変換する', () => {
    const buffer = makeCsvZip(SAMPLE_JGAAP_ROWS)
    const result = parseXbrlFromZip(buffer)

    expect(result.is_calculation_possible).toBe(true)
    expect(result.cash_and_equivalents).toBe(5000000)
    expect(result.trade_receivables).toBe(3000000)
    expect(result.inventories).toBe(2000000)
    expect(result.other_current_assets).toBe(1000000)
    expect(result.investment_securities).toBe(500000)
    expect(result.total_liabilities).toBe(4000000)
    expect(result.total_assets).toBe(12000000)
    expect(result.total_equity).toBe(8000000)
  })

  it('連結の値がある場合は個別より連結を優先する', () => {
    const rows: CsvRow[] = [
      { elementId: 'jppfs_cor:CashAndDeposits', contextId: 'CurrentYearInstant_NonConsolidatedMember', value: '1000000000' },
      { elementId: 'jppfs_cor:CashAndDeposits', contextId: 'CurrentYearInstant', value: '9000000000' },
      { elementId: 'jppfs_cor:Liabilities', contextId: 'CurrentYearInstant', value: '1000000000' },
    ]
    const buffer = makeCsvZip(rows)
    const result = parseXbrlFromZip(buffer)
    expect(result.cash_and_equivalents).toBe(9000000)
  })

  it('連結の値がなければ個別の値にフォールバックする', () => {
    const rows: CsvRow[] = [
      { elementId: 'jppfs_cor:CashAndDeposits', contextId: 'CurrentYearInstant_NonConsolidatedMember', value: '1000000000' },
      { elementId: 'jppfs_cor:Liabilities', contextId: 'CurrentYearInstant', value: '1000000000' },
    ]
    const buffer = makeCsvZip(rows)
    const result = parseXbrlFromZip(buffer)
    expect(result.cash_and_equivalents).toBe(1000000)
  })

  it('CSVファイルがない場合は算出不能フラグが立つ', () => {
    const zip = new AdmZip()
    zip.addFile('readme.txt', Buffer.from('no csv here'))
    const buffer = zip.toBuffer()

    const result = parseXbrlFromZip(buffer)
    expect(result.is_calculation_possible).toBe(false)
    expect(result.calculation_impossible_reason).toContain('XBRLファイルが見つからない')
  })

  it('必須項目（総負債）が欠損している場合は算出不能フラグが立つ', () => {
    const rows: CsvRow[] = [{ elementId: 'jppfs_cor:CashAndDeposits', contextId: 'CurrentYearInstant', value: '1000000000' }]
    const buffer = makeCsvZip(rows)
    const result = parseXbrlFromZip(buffer)

    expect(result.is_calculation_possible).toBe(false)
    expect(result.calculation_impossible_reason).toContain('総負債')
  })

  it('壊れたZIPは算出不能として返す', () => {
    const buffer = Buffer.from('this is not a zip file')
    const result = parseXbrlFromZip(buffer)

    expect(result.is_calculation_possible).toBe(false)
    expect(result.calculation_impossible_reason).toContain('ZIP')
  })

  it('監査報告書CSV(jpaud-)ではなく本表CSV(-asr-)を優先して読む', () => {
    const zip = new AdmZip()
    const header = '"要素ID"\t"項目名"\t"コンテキストID"\t"相対年度"\t"連結・個別"\t"期間・時点"\t"ユニットID"\t"単位"\t"値"'
    const auditCsv = '﻿' + [header, '"jppfs_cor:Assets"\t"x"\t"CurrentYearInstant"\t"当期"\t"連結"\t"期間"\t"JPY"\t"円"\t"999"'].join('\n')
    zip.addFile('XBRL_TO_CSV/jpaud-aai-cc-001_test.csv', Buffer.from(auditCsv, 'utf16le'))
    const mainRows = [...SAMPLE_JGAAP_ROWS]
    const mainCsvBuffer = makeCsvZip(mainRows)
    const mainZip = new AdmZip(mainCsvBuffer)
    for (const e of mainZip.getEntries()) {
      zip.addFile(e.entryName, e.getData())
    }

    const result = parseXbrlFromZip(zip.toBuffer())
    expect(result.total_assets).toBe(12000000)
  })
})

const SAMPLE_JGAAP_V2_ROWS: CsvRow[] = [
  ...SAMPLE_JGAAP_ROWS,
  { elementId: 'jppfs_cor:SecuritiesHeld', contextId: 'CurrentYearInstant', value: '2000000000' },
  { elementId: 'jppfs_cor:ShortTermLoansPayable', contextId: 'CurrentYearInstant', value: '500000000' },
  { elementId: 'jppfs_cor:LongTermLoansPayable', contextId: 'CurrentYearInstant', value: '1500000000' },
  { elementId: 'jppfs_cor:BondsPayable', contextId: 'CurrentYearInstant', value: '1000000000' },
  { elementId: 'jppfs_cor:NoncontrollingInterests', contextId: 'CurrentYearInstant', value: '300000000' },
  { elementId: 'jppfs_cor:OperatingIncome', contextId: 'CurrentYearDuration', value: '2000000000' },
  { elementId: 'jppfs_cor:NetSales', contextId: 'CurrentYearDuration', value: '25000000000' },
  { elementId: 'jppfs_cor:ProfitAttributableToOwnersOfParent', contextId: 'CurrentYearDuration', value: '1200000000' },
  { elementId: 'jppfs_cor:BasicEarningsLossPerShare', contextId: 'CurrentYearDuration', value: '120.5', unitId: 'JPYPerShares' },
  { elementId: 'jppfs_cor:BookValuePerShare', contextId: 'CurrentYearInstant', value: '850', unitId: 'JPYPerShares' },
  { elementId: 'jppfs_cor:DividendPaidPerShareOfCommonStock', contextId: 'CurrentYearDuration', value: '30', unitId: 'JPYPerShares' },
]

describe('parseXbrlV2FromZip', () => {
  it('v2フィールドを正しく抽出する（金額は千円に変換、1株指標はそのまま）', () => {
    const buffer = makeCsvZip(SAMPLE_JGAAP_V2_ROWS)
    const result = parseXbrlV2FromZip(buffer)

    expect(result.is_calculation_possible).toBe(true)
    expect(result.cash_and_equivalents).toBe(5000000)
    expect(result.securities_holdings).toBe(2000000)
    expect(result.short_term_loans).toBe(500000)
    expect(result.long_term_loans).toBe(1500000)
    expect(result.bonds_payable).toBe(1000000)
    expect(result.minority_interests).toBe(300000)
    expect(result.operating_income).toBe(2000000)
    expect(result.net_sales).toBe(25000000)
    expect(result.net_income_actual).toBe(1200000)
    expect(result.eps_actual).toBe(120.5)
    expect(result.bps_actual).toBe(850)
    expect(result.dividend_per_share).toBe(30)
  })

  it('欠損フィールドはnullを返しmissing_fieldsに記録される', () => {
    // commercial_paper, current_bonds_payable, current_long_term_loans, net_income_forecast がないCSV
    const buffer = makeCsvZip(SAMPLE_JGAAP_V2_ROWS)
    const result = parseXbrlV2FromZip(buffer)

    expect(result.commercial_paper).toBeNull()
    expect(result.current_bonds_payable).toBeNull()
    expect(result.current_long_term_loans).toBeNull()
    expect(result.net_income_forecast).toBeNull()
    expect(result.missing_fields).toContain('commercial_paper')
    expect(result.missing_fields).toContain('current_bonds_payable')
    expect(result.missing_fields).toContain('current_long_term_loans')
    expect(result.missing_fields).toContain('net_income_forecast')
  })

  it('壊れたZIPはv1同様に算出不能で返す', () => {
    const buffer = Buffer.from('not a zip')
    const result = parseXbrlV2FromZip(buffer)

    expect(result.is_calculation_possible).toBe(false)
    expect(result.missing_fields).toEqual([])
  })

  it('v1フィールドも同時に正しく返す（後方互換）', () => {
    const buffer = makeCsvZip(SAMPLE_JGAAP_V2_ROWS)
    const result = parseXbrlV2FromZip(buffer)

    expect(result.investment_securities).toBe(500000)
    expect(result.total_liabilities).toBe(4000000)
    expect(result.total_assets).toBe(12000000)
    expect(result.total_equity).toBe(8000000)
  })

  it('業績予想タグが存在すれば抽出する', () => {
    const rows: CsvRow[] = [
      ...SAMPLE_JGAAP_V2_ROWS,
      { elementId: 'jpcrp_cor:ForecastProfitAttributableToOwnersOfParent', contextId: 'CurrentYearDuration', value: '1500000000' },
    ]
    const buffer = makeCsvZip(rows)
    const result = parseXbrlV2FromZip(buffer)
    expect(result.net_income_forecast).toBe(1500000)
  })

  it('株式数（shares単位）は千株変換せずそのまま返す', () => {
    const rows: CsvRow[] = [
      ...SAMPLE_JGAAP_V2_ROWS,
      { elementId: 'jppfs_cor:NumberOfSharesIssuedAndOutstanding', contextId: 'CurrentYearInstant', value: '12345678', unitId: 'shares' },
    ]
    const buffer = makeCsvZip(rows)
    const result = parseXbrlV2FromZip(buffer)
    expect(result.shares_outstanding).toBe(12345678)
  })
})
