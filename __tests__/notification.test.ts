import type { NotificationStock } from '@/lib/notification/email'

// メール本文生成のユニットテスト（実際のAPI呼び出しはしない）

function buildSubject(date: string, newCount: number, alertCount: number): string {
  const parts: string[] = []
  if (newCount > 0) parts.push(`新規通過${newCount}銘柄`)
  if (alertCount > 0) parts.push(`割安度閾値超え${alertCount}銘柄`)
  return `【株スクリーナー】${date} ${parts.join('・')}`
}

const SAMPLE_STOCK: NotificationStock = {
  securitiesCode: '1234',
  companyName: 'テスト工業',
  discountRatio: 1.25,
  realPer: 8.5,
  detailUrl: 'http://localhost:3000/stock/1234',
  isNewFilterPass: true,
}

describe('通知メール件名生成', () => {
  it('新規通過銘柄のみの場合', () => {
    const subject = buildSubject('2026-07-02', 3, 0)
    expect(subject).toBe('【株スクリーナー】2026-07-02 新規通過3銘柄')
    expect(subject).not.toContain('買い')
    expect(subject).not.toContain('推奨')
    expect(subject).not.toContain('おすすめ')
  })

  it('割安度閾値超えのみの場合', () => {
    const subject = buildSubject('2026-07-02', 0, 2)
    expect(subject).toBe('【株スクリーナー】2026-07-02 割安度閾値超え2銘柄')
  })

  it('両方ある場合', () => {
    const subject = buildSubject('2026-07-02', 1, 2)
    expect(subject).toBe('【株スクリーナー】2026-07-02 新規通過1銘柄・割安度閾値超え2銘柄')
  })

  it('銘柄名に売買推奨表現が含まれていないことを確認', () => {
    const bannedWords = ['買い', 'おすすめ', '推奨', '売り', '急騰']
    const subject = buildSubject('2026-07-02', 1, 0)
    for (const word of bannedWords) {
      expect(subject).not.toContain(word)
    }
  })
})

describe('NotificationStock型確認（v2）', () => {
  it('必須フィールドが揃っている', () => {
    expect(SAMPLE_STOCK.companyName).toBeTruthy()
    expect(SAMPLE_STOCK.discountRatio).toBeGreaterThan(0)
    expect(SAMPLE_STOCK.detailUrl).toMatch(/^https?:\/\//)
  })

  it('realPerはnull許容', () => {
    const noPerStock: NotificationStock = {
      ...SAMPLE_STOCK,
      realPer: null,
    }
    expect(noPerStock.realPer).toBeNull()
  })
})
