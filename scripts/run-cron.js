// ローカルdevサーバーのcron APIをCRON_SECRET付きで叩くヘルパー（curlの代替）
// fetch()はundiciのheaders timeout(既定300秒)に引っかかるため、Node標準のhttpモジュールで
// タイムアウトなしのリクエストを行う（全銘柄処理のような長時間バッチ向け）
// 実行: node --env-file=.env.local scripts/run-cron.js <path> [query]
// 例  : node --env-file=.env.local scripts/run-cron.js fetch-prices "date=2026-04-10"
const http = require('http')
const { URL } = require('url')

const path = process.argv[2]
const query = process.argv[3] ? `?${process.argv[3]}` : ''
const base = process.env.APP_BASE_URL || 'http://localhost:3000'

if (!path) {
  console.error('Usage: node scripts/run-cron.js <cron-path> [query]')
  process.exit(1)
}

const url = new URL(`${base}/api/cron/${path}${query}`)
console.log(`GET ${url.toString()}`)

const req = http.get(
  {
    hostname: url.hostname,
    port: url.port || 80,
    path: url.pathname + url.search,
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    timeout: 0, // タイムアウト無効化
  },
  (res) => {
    let body = ''
    res.on('data', (chunk) => (body += chunk))
    res.on('end', () => {
      console.log(`Status: ${res.statusCode}`)
      console.log(body)
      process.exit(res.statusCode && res.statusCode < 400 ? 0 : 1)
    })
  }
)

req.on('error', (err) => {
  console.error(err)
  process.exit(1)
})
