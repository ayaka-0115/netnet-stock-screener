import AdmZip from 'adm-zip'
import { parseXbrlFromZip, parseXbrlV2FromZip } from '@/lib/edinet/xbrl-parser'

function makeXbrlZip(xbrlContent: string): Buffer {
  const zip = new AdmZip()
  zip.addFile('test.xbrl', Buffer.from(xbrlContent, 'utf-8'))
  return zip.toBuffer()
}

const SAMPLE_JGAAP_XBRL = `<?xml version="1.0" encoding="UTF-8"?>
<xbrl xmlns="http://www.xbrl.org/2003/instance"
      xmlns:jppfs_cor="http://xbrl.ifrs.org/taxonomy/2014-03-05/jppfs_cor"
      xmlns:iso4217="http://www.xbrl.org/2003/iso4217"
      xmlns:xbrli="http://www.xbrl.org/2003/instance">
  <context id="CurrentYearInstant">
    <entity><identifier>0001</identifier></entity>
    <period><instant>2024-03-31</instant></period>
  </context>
  <context id="CurrentYearInstant_NonConsolidatedMember">
    <entity><identifier>0001</identifier></entity>
    <period><instant>2024-03-31</instant></period>
  </context>
  <jppfs_cor:CashAndDeposits contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">5000000</jppfs_cor:CashAndDeposits>
  <jppfs_cor:NotesAndAccountsReceivableTrade contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">3000000</jppfs_cor:NotesAndAccountsReceivableTrade>
  <jppfs_cor:InventoriesTotal contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">2000000</jppfs_cor:InventoriesTotal>
  <jppfs_cor:OtherCurrentAssets contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">1000000</jppfs_cor:OtherCurrentAssets>
  <jppfs_cor:InvestmentSecurities contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">500000</jppfs_cor:InvestmentSecurities>
  <jppfs_cor:Liabilities contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">4000000</jppfs_cor:Liabilities>
  <jppfs_cor:Assets contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">12000000</jppfs_cor:Assets>
  <jppfs_cor:NetAssets contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">8000000</jppfs_cor:NetAssets>
</xbrl>`

describe('parseXbrlFromZip', () => {
  it('J-GAAPのXBRLから財務データを正しく抽出する', () => {
    const buffer = makeXbrlZip(SAMPLE_JGAAP_XBRL)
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

  it('XBRLファイルがない場合は算出不能フラグが立つ', () => {
    const zip = new AdmZip()
    zip.addFile('readme.txt', Buffer.from('no xbrl here'))
    const buffer = zip.toBuffer()

    const result = parseXbrlFromZip(buffer)
    expect(result.is_calculation_possible).toBe(false)
    expect(result.calculation_impossible_reason).toContain('XBRLファイルが見つからない')
  })

  it('必須項目（総負債）が欠損している場合は算出不能フラグが立つ', () => {
    const xbrl = `<?xml version="1.0" encoding="UTF-8"?>
<xbrl xmlns="http://www.xbrl.org/2003/instance"
      xmlns:jppfs_cor="http://xbrl.ifrs.org/taxonomy/2014-03-05/jppfs_cor">
  <context id="CurrentYearInstant">
    <entity><identifier>0001</identifier></entity>
    <period><instant>2024-03-31</instant></period>
  </context>
  <jppfs_cor:CashAndDeposits contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">1000000</jppfs_cor:CashAndDeposits>
</xbrl>`
    const buffer = makeXbrlZip(xbrl)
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
})

// v2フィールドを含むサンプルXBRL
const SAMPLE_JGAAP_V2_XBRL = `<?xml version="1.0" encoding="UTF-8"?>
<xbrl xmlns="http://www.xbrl.org/2003/instance"
      xmlns:jppfs_cor="http://xbrl.ifrs.org/taxonomy/2014-03-05/jppfs_cor"
      xmlns:iso4217="http://www.xbrl.org/2003/iso4217">
  <context id="CurrentYearInstant">
    <entity><identifier>0001</identifier></entity>
    <period><instant>2024-03-31</instant></period>
  </context>
  <context id="CurrentYearDuration">
    <entity><identifier>0001</identifier></entity>
    <period><startDate>2023-04-01</startDate><endDate>2024-03-31</endDate></period>
  </context>
  <!-- v1フィールド -->
  <jppfs_cor:CashAndDeposits contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">10000000</jppfs_cor:CashAndDeposits>
  <jppfs_cor:InvestmentSecurities contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">3000000</jppfs_cor:InvestmentSecurities>
  <jppfs_cor:Liabilities contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">5000000</jppfs_cor:Liabilities>
  <jppfs_cor:Assets contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">20000000</jppfs_cor:Assets>
  <jppfs_cor:NetAssets contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">15000000</jppfs_cor:NetAssets>
  <!-- v2フィールド -->
  <jppfs_cor:SecuritiesHeld contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">2000000</jppfs_cor:SecuritiesHeld>
  <jppfs_cor:ShortTermLoansPayable contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">500000</jppfs_cor:ShortTermLoansPayable>
  <jppfs_cor:LongTermLoansPayable contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">1500000</jppfs_cor:LongTermLoansPayable>
  <jppfs_cor:BondsPayable contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">1000000</jppfs_cor:BondsPayable>
  <jppfs_cor:NoncontrollingInterests contextRef="CurrentYearInstant" unitRef="JPY" decimals="-3">300000</jppfs_cor:NoncontrollingInterests>
  <jppfs_cor:OperatingIncome contextRef="CurrentYearDuration" unitRef="JPY" decimals="-3">2000000</jppfs_cor:OperatingIncome>
  <jppfs_cor:NetSales contextRef="CurrentYearDuration" unitRef="JPY" decimals="-3">25000000</jppfs_cor:NetSales>
  <jppfs_cor:ProfitAttributableToOwnersOfParent contextRef="CurrentYearDuration" unitRef="JPY" decimals="-3">1200000</jppfs_cor:ProfitAttributableToOwnersOfParent>
  <jppfs_cor:BasicEarningsLossPerShare contextRef="CurrentYearDuration" unitRef="JPY" decimals="2">120.50</jppfs_cor:BasicEarningsLossPerShare>
  <jppfs_cor:BookValuePerShare contextRef="CurrentYearInstant" unitRef="JPY" decimals="2">850.00</jppfs_cor:BookValuePerShare>
  <jppfs_cor:DividendPaidPerShareOfCommonStock contextRef="CurrentYearDuration" unitRef="JPY" decimals="2">30.00</jppfs_cor:DividendPaidPerShareOfCommonStock>
</xbrl>`

describe('parseXbrlV2FromZip', () => {
  it('v2フィールドを正しく抽出する', () => {
    const buffer = makeXbrlZip(SAMPLE_JGAAP_V2_XBRL)
    const result = parseXbrlV2FromZip(buffer)

    expect(result.is_calculation_possible).toBe(true)
    expect(result.cash_and_equivalents).toBe(10000000)
    expect(result.securities_holdings).toBe(2000000)
    expect(result.short_term_loans).toBe(500000)
    expect(result.long_term_loans).toBe(1500000)
    expect(result.bonds_payable).toBe(1000000)
    expect(result.minority_interests).toBe(300000)
    expect(result.operating_income).toBe(2000000)
    expect(result.net_sales).toBe(25000000)
    expect(result.net_income_actual).toBe(1200000)
    expect(result.eps_actual).toBe(120.50)
    expect(result.bps_actual).toBe(850.00)
    expect(result.dividend_per_share).toBe(30.00)
  })

  it('欠損フィールドはnullを返しmissing_fieldsに記録される', () => {
    // commercial_paper, current_bonds_payable, current_long_term_loans がないXBRL
    const buffer = makeXbrlZip(SAMPLE_JGAAP_V2_XBRL)
    const result = parseXbrlV2FromZip(buffer)

    // 存在しないフィールドはnull
    expect(result.commercial_paper).toBeNull()
    expect(result.current_bonds_payable).toBeNull()
    expect(result.current_long_term_loans).toBeNull()
    // missing_fieldsに記録されている
    expect(result.missing_fields).toContain('commercial_paper')
    expect(result.missing_fields).toContain('current_bonds_payable')
    expect(result.missing_fields).toContain('current_long_term_loans')
  })

  it('壊れたZIPはv1同様に算出不能で返す', () => {
    const buffer = Buffer.from('not a zip')
    const result = parseXbrlV2FromZip(buffer)

    expect(result.is_calculation_possible).toBe(false)
    expect(result.missing_fields).toEqual([])
  })

  it('v1フィールドも同時に正しく返す（後方互換）', () => {
    const buffer = makeXbrlZip(SAMPLE_JGAAP_V2_XBRL)
    const result = parseXbrlV2FromZip(buffer)

    expect(result.investment_securities).toBe(3000000)
    expect(result.total_liabilities).toBe(5000000)
    expect(result.total_assets).toBe(20000000)
    expect(result.total_equity).toBe(15000000)
  })
})
