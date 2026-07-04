// 全銘柄（companiesテーブル）のJ-Quants株価5年分をバックフィルするワンショットスクリプト
// 実行: node --env-file=.env.local scripts/backfill-prices.js
const { createClient } = require('@supabase/supabase-js')

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const JQUANTS_BASE = 'https://api.jquants.com/v2'
const API_KEY = process.env.JQUANTS_API_KEY
const CONCURRENCY = 2
const RETRY_LIMIT = 4
const YEARS_BACK = 5
const REQUEST_SPACING_MS = 400 // 1リクエストごとの最低間隔（レート制限対策）

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`)
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

// 全ワーカー共通のリクエスト間隔を強制するシンプルなスロットラー
let lastRequestAt = 0
async function throttle() {
  const now = Date.now()
  const wait = lastRequestAt + REQUEST_SPACING_MS - now
  lastRequestAt = Math.max(now, lastRequestAt + REQUEST_SPACING_MS)
  if (wait > 0) await sleep(wait)
}

async function fetchWithRetry(url, label) {
  let lastErr
  for (let attempt = 1; attempt <= RETRY_LIMIT; attempt++) {
    await throttle()
    try {
      const res = await fetch(url, { headers: { 'x-api-key': API_KEY } })
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}`)
        await sleep(5000 * attempt) // 429は長めにバックオフ
        continue
      }
      return res
    } catch (err) {
      lastErr = err
      await sleep(2000 * attempt)
    }
  }
  throw new Error(`${label} failed after ${RETRY_LIMIT} attempts: ${lastErr?.message}`)
}

async function fetchQuotesByCode(code, from, to) {
  const results = []
  let paginationKey
  do {
    const q = new URLSearchParams({ code, from, to })
    if (paginationKey) q.set('pagination_key', paginationKey)
    const res = await fetchWithRetry(`${JQUANTS_BASE}/equities/bars/daily?${q.toString()}`, `bars/daily ${code}`)
    if (!res.ok) {
      const body = await res.text()
      throw new Error(`bars/daily ${code} failed: ${res.status} ${body.slice(0, 200)}`)
    }
    const body = await res.json()
    results.push(...(body.data || []))
    paginationKey = body.pagination_key || undefined
  } while (paginationKey)
  return results
}

async function runPool(items, worker, concurrency) {
  let idx = 0
  async function next() {
    while (idx < items.length) {
      const i = idx++
      await worker(items[i])
    }
  }
  await Promise.all(Array.from({ length: concurrency }, next))
}

async function main() {
  const today = new Date()
  const from = new Date(today)
  from.setFullYear(from.getFullYear() - YEARS_BACK)
  from.setDate(from.getDate() + 2) // プラン開始日ちょうどで400が出ないよう2日マージン
  const fromStr = from.toISOString().split('T')[0]
  const toStr = today.toISOString().split('T')[0]

  // PostgRESTのデフォルト1000件制限を超えるためページネーションで全件取得
  const companies = []
  const PAGE_SIZE = 1000
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data: page, error } = await supabase
      .from('companies')
      .select('id, securities_code')
      .not('securities_code', 'is', null)
      .range(offset, offset + PAGE_SIZE - 1)

    if (error) throw error
    companies.push(...page)
    if (page.length < PAGE_SIZE) break
  }
  // 既に5年分バックフィル済み（2021年中の株価を持つ）の銘柄はスキップして再開を高速化
  const alreadyDone = new Set()
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data: page, error } = await supabase
      .from('prices')
      .select('company_id')
      .lt('date', '2021-09-01')
      .range(offset, offset + PAGE_SIZE - 1)
    if (error) throw error
    page.forEach((p) => alreadyDone.add(p.company_id))
    if (page.length < PAGE_SIZE) break
  }
  const targets = companies.filter((c) => !alreadyDone.has(c.id))
  log(`Backfilling prices for ${targets.length}/${companies.length} companies (${alreadyDone.size} already done), range ${fromStr} 〜 ${toStr}`)

  const stats = { processed: 0, upserted: 0, errors: 0, noData: 0, errorSamples: [] }
  let earliestDate = null
  let latestDate = null

  await runPool(
    targets,
    async (company) => {
      stats.processed++
      try {
        const jqCode = `${company.securities_code}0`
        const quotes = await fetchQuotesByCode(jqCode, fromStr, toStr)

        if (quotes.length === 0) {
          stats.noData++
          return
        }

        const { data: latestFinancial } = await supabase
          .from('financials')
          .select('shares_outstanding')
          .eq('company_id', company.id)
          .eq('is_calculation_possible', true)
          .not('shares_outstanding', 'is', null)
          .order('period_end', { ascending: false })
          .limit(1)
          .maybeSingle()

        const sharesOutstanding = latestFinancial?.shares_outstanding ?? null

        const rows = quotes
          .filter((q) => q.C !== null && q.C !== undefined)
          .map((q) => {
            if (!earliestDate || q.Date < earliestDate) earliestDate = q.Date
            if (!latestDate || q.Date > latestDate) latestDate = q.Date
            const marketCap = sharesOutstanding ? Math.round((q.C * sharesOutstanding) / 1000) : null
            return {
              company_id: company.id,
              date: q.Date,
              close_price: q.C,
              market_cap: marketCap,
            }
          })

        if (rows.length === 0) {
          stats.noData++
          return
        }

        // 1000件超は分割upsert（PostgREST/Supabaseの1リクエストあたりの実用上限を考慮）
        for (let i = 0; i < rows.length; i += 1000) {
          const chunk = rows.slice(i, i + 1000)
          const { error: upsertError } = await supabase
            .from('prices')
            .upsert(chunk, { onConflict: 'company_id,date' })
          if (upsertError) throw upsertError
        }

        stats.upserted += rows.length
      } catch (err) {
        stats.errors++
        stats.errorSamples.push(`${company.securities_code}: ${err.message}`)
      }

      if (stats.processed % 100 === 0) {
        log(
          `progress: ${stats.processed}/${targets.length} companies | rows upserted=${stats.upserted} noData=${stats.noData} errors=${stats.errors}`
        )
      }
    },
    CONCURRENCY
  )

  log('=== Price backfill complete ===')
  log(
    JSON.stringify(
      { ...stats, earliestDate, latestDate, errorSamples: stats.errorSamples.slice(0, 30) },
      null,
      2
    )
  )
}

main().catch((err) => {
  console.error('FATAL:', err)
  process.exit(1)
})
