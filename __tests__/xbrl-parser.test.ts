import AdmZip from 'adm-zip'
import { parseXbrlFromZip } from '@/lib/edinet/xbrl-parser'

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
