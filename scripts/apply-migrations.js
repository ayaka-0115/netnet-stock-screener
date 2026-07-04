// supabase/migrations/*.sql を DATABASE_URL に直接適用するワンショットスクリプト
// 実行: node --env-file=.env.local scripts/apply-migrations.js
const fs = require('fs')
const path = require('path')
const { Client } = require('pg')

async function main() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    console.error('DATABASE_URL is not set in .env.local')
    process.exit(1)
  }

  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } })
  await client.connect()
  console.log('Connected to database.')

  const dir = path.join(__dirname, '..', 'supabase', 'migrations')
  const only = process.argv[2]
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .filter((f) => !only || f === only)
    .sort()

  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), 'utf8')
    process.stdout.write(`Applying ${file} ... `)
    try {
      await client.query(sql)
      console.log('OK')
    } catch (err) {
      console.log('FAILED')
      console.error(err.message)
      await client.end()
      process.exit(1)
    }
  }

  await client.end()
  console.log('All migrations applied successfully.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
