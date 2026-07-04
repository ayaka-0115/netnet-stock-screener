// ローカル確認用のログインユーザーをSupabase Authに作成する
// 実行: node --env-file=.env.local scripts/create-login-user.js <email> <password>
const { createClient } = require('@supabase/supabase-js')

const email = process.argv[2]
const password = process.argv[3]

if (!email || !password) {
  console.error('Usage: node scripts/create-login-user.js <email> <password>')
  process.exit(1)
}

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function main() {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })

  if (error) {
    console.error('createUser failed:', error.message)
    process.exit(1)
  }

  console.log('User created:', data.user.id, data.user.email)
}

main()
