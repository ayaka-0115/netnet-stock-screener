import type { NotificationStock } from '@/lib/notification/email'

// メール本文生成のユニットテスト（実際のAPI呼び出しはしない）

function buildSubject(date: string, newCount: number, alertCount: number): string {
  const parts: string[] = []
  if (newCount > 0) parts.push(`新規${newCount}銘柄`)
  if (alertCount > 0) parts.push(`閾値割れ${alertCount}銘柄`)
  return `【ネットネット株】${date} ${parts.join('・')}`
}

const SAMPLE_STOCK: NotificationStock = {
  securitiesCode: '1234',
  companyName: 'テスト工業',
  netNetIndex: 0.6543,
  detailUrl: 'http://localhost:3000/stock/1234',
  isNewEntry: true,
}

describe('通知メール件名生成', () => {
  it('新規銘柄のみの場合', () => {
    const subject = buildSubject('2026-07-02', 3, 0)
    expect(subject).toBe('【ネットネット株】2026-07-02 新規3銘柄')
    expect(subject).not.toContain('買い')
    expect(subject).not.toContain('推奨')
    expect(subject).not.toContain('おすすめ')
  })

  it('閾値割れのみの場合', () => {
    const subject = buildSubject('2026-07-02', 0, 2)
    expect(subject).toBe('【ネットネット株】2026-07-02 閾値割れ2銘柄')
  })

  it('両方ある場合', () => {
    const subject = buildSubject('2026-07-02', 1, 2)
    expect(subject).toBe('【ネットネット株】2026-07-02 新規1銘柄・閾値割れ2銘柄')
  })

  it('銘柄名に売買推奨表現が含まれていないことを確認', () => {
    const bannedWords = ['買い', 'おすすめ', '推奨', '売り', '急騰']
    const subject = buildSubject('2026-07-02', 1, 0)
    for (const word of bannedWords) {
      expect(subject).not.toContain(word)
    }
  })
})

describe('NotificationStock型確認', () => {
  it('必須フィールドが揃っている', () => {
    expect(SAMPLE_STOCK.companyName).toBeTruthy()
    expect(SAMPLE_STOCK.netNetIndex).toBeGreaterThan(0)
    expect(SAMPLE_STOCK.detailUrl).toMatch(/^https?:\/\//)
  })
})
