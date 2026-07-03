// TDnet（適時開示情報閲覧サービス）クライアント
// 公式公開ページの通常利用。スクレイピングではなく公式データの参照。
// https://www.release.tdnet.info/

export interface TdnetDisclosure {
  securities_code: string
  company_name: string
  doc_id: string | null
  doc_title: string
  disclosure_date: string  // YYYY-MM-DD
  disclosure_time: string | null  // HH:MM
}

const TDNET_BASE = 'https://www.release.tdnet.info/inbs'

// TDnetの1日分の適時開示リストを取得
// type=2 は全開示
export async function fetchTdnetDailyList(date: string): Promise<TdnetDisclosure[]> {
  const dateStr = date.replace(/-/g, '')  // YYYYMMDD

  // TDnetはHTML形式で提供。公式サービスの通常利用として取得する。
  const url = `${TDNET_BASE}/I_list_001_${dateStr}.html`

  try {
    const res = await fetch(url, {
      headers: {
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'ja,en;q=0.9',
      },
      next: { revalidate: 0 },
    })

    if (!res.ok) {
      if (res.status === 404) {
        // 休日・非営業日は404になる
        return []
      }
      throw new Error(`TDnet fetch error: ${res.status} for ${url}`)
    }

    const html = await res.text()
    return parseTdnetHtml(html, date)
  } catch (err) {
    console.warn(`TDnet fetch failed for ${date}:`, err instanceof Error ? err.message : err)
    return []
  }
}

function parseTdnetHtml(html: string, date: string): TdnetDisclosure[] {
  const results: TdnetDisclosure[] = []

  // TDnetのHTMLテーブル行を正規表現でパース
  // 行パターン: <td class="...">コード</td><td>企業名</td>...<td>タイトル</td><td>HH:MM</td>
  // 実際のTDnet HTMLに合わせた汎用的なパターン
  const rowPattern = /<tr[^>]*class="[^"]*mTDshowList[^"]*"[^>]*>([\s\S]*?)<\/tr>/gi
  const tdPattern = /<td[^>]*>([\s\S]*?)<\/td>/gi

  let rowMatch: RegExpExecArray | null
  while ((rowMatch = rowPattern.exec(html)) !== null) {
    const rowContent = rowMatch[1]
    const cells: string[] = []

    let tdMatch: RegExpExecArray | null
    tdPattern.lastIndex = 0
    while ((tdMatch = tdPattern.exec(rowContent)) !== null) {
      // HTMLタグを除去してテキストのみ取得
      cells.push(tdMatch[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim())
    }

    if (cells.length >= 3) {
      const code = cells[0]?.replace(/\D/g, '').substring(0, 6)
      const company = cells[1] || ''
      const title = cells[cells.length - 2] || ''
      const time = cells[cells.length - 1] || null

      if (code && code.length >= 4 && title) {
        // doc_id はURLから抽出試行
        const docIdMatch = rowContent.match(/docID=([A-Z0-9]+)/i)

        results.push({
          securities_code: code.substring(0, 6),
          company_name: company,
          doc_id: docIdMatch ? docIdMatch[1] : null,
          doc_title: title,
          disclosure_date: date,
          disclosure_time: time && /^\d{1,2}:\d{2}$/.test(time) ? time : null,
        })
      }
    }
  }

  // パースできなかった場合のフォールバック：シンプルなパターンで再試行
  if (results.length === 0) {
    return parseTdnetHtmlFallback(html, date)
  }

  return results
}

function parseTdnetHtmlFallback(html: string, date: string): TdnetDisclosure[] {
  const results: TdnetDisclosure[] = []

  // より緩いパターン：4桁数字のコードとそれに続くテキストを抽出
  // TDnet HTML の一般的な構造に対応
  const pattern = /(\d{4})[A-Z0-9]*\s*<\/td>\s*<td[^>]*>([^<]{2,50})<\/td>[\s\S]{0,300}?<td[^>]*>([^<]{5,200})<\/td>/g

  let match: RegExpExecArray | null
  while ((match = pattern.exec(html)) !== null) {
    const [, code, company, title] = match
    if (code && company && title && title.length > 5) {
      results.push({
        securities_code: code,
        company_name: company.trim(),
        doc_id: null,
        doc_title: title.trim(),
        disclosure_date: date,
        disclosure_time: null,
      })
    }
  }

  return results
}

// 過去N日分を取得
export async function fetchRecentTdnetDisclosures(
  days = 5
): Promise<TdnetDisclosure[]> {
  const results: TdnetDisclosure[] = []
  const today = new Date()

  for (let i = 0; i < days; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const dateStr = d.toISOString().split('T')[0]

    const disclosures = await fetchTdnetDailyList(dateStr)
    results.push(...disclosures)
  }

  return results
}
