// EDINET API v2 クライアント
// https://api.edinet-fsa.go.jp/api/v2/
// 旧URL（disclosure2dl.edinet-fsa.go.jp/api/v1）は404になり廃止されている

const EDINET_BASE = 'https://api.edinet-fsa.go.jp/api/v2'

export interface EdinetDocument {
  docID: string
  edinetCode: string
  periodStart: string | null
  periodEnd: string | null
  docTypeCode: string
  docDescription: string
  submitDateTime: string
  filerName: string
  secCode: string | null
}

export interface EdinetDocumentListResponse {
  metadata: {
    title: string
    parameter: { date: string; type: string }
    resultset: { count: number }
    processDateTime: string
    status: string
    message: string
  }
  results: EdinetDocument[]
}

// 書類種別コード（対象のみ）
const TARGET_DOC_TYPES = new Set([
  '120', // 有価証券報告書
  '140', // 四半期報告書
])

export async function fetchDocumentList(
  date: string
): Promise<EdinetDocument[]> {
  const apiKey = process.env.EDINET_API_KEY
  if (!apiKey) throw new Error('EDINET_API_KEY is not set')

  const url = `${EDINET_BASE}/documents.json?date=${date}&type=2&Subscription-Key=${apiKey}`
  const res = await fetch(url, { next: { revalidate: 0 } })

  if (!res.ok) {
    throw new Error(`EDINET API error: ${res.status} ${res.statusText}`)
  }

  const data: EdinetDocumentListResponse = await res.json()
  // docTypeCode 120/140 は投資信託等のファンド決算報告も含むため、
  // secCode（証券コード）を持つ=個別上場銘柄のみに絞る
  return data.results.filter(
    (d) => d.docTypeCode && TARGET_DOC_TYPES.has(d.docTypeCode) && d.secCode
  )
}

export async function downloadXbrlZip(docID: string): Promise<Buffer> {
  const apiKey = process.env.EDINET_API_KEY
  if (!apiKey) throw new Error('EDINET_API_KEY is not set')

  // type=5 → XBRLのZIPファイル
  const url = `${EDINET_BASE}/documents/${docID}?type=5&Subscription-Key=${apiKey}`
  const res = await fetch(url, { next: { revalidate: 0 } })

  if (!res.ok) {
    throw new Error(
      `EDINET download error docID=${docID}: ${res.status} ${res.statusText}`
    )
  }

  const arrayBuffer = await res.arrayBuffer()
  return Buffer.from(arrayBuffer)
}

// 過去N日分の書類一覧をまとめて取得（差分バッチ用）
export async function fetchRecentDocuments(
  days = 5
): Promise<EdinetDocument[]> {
  const results: EdinetDocument[] = []
  const today = new Date()

  for (let i = 0; i < days; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const dateStr = d.toISOString().split('T')[0]

    try {
      const docs = await fetchDocumentList(dateStr)
      results.push(...docs)
    } catch {
      // 営業日以外は空の場合があるため無視
    }
  }

  return results
}
