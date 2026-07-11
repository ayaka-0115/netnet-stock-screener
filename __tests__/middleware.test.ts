import { NextRequest } from 'next/server'

// Supabase未設定（=ネットワーク呼び出しなし）の分岐だけで、保護対象パス判定の
// リグレッション（/ranking, /stock が保護から漏れる等）を検知する

describe('middleware 保護対象パス判定', () => {
  const originalEnv = process.env

  beforeEach(() => {
    jest.resetModules()
    process.env = { ...originalEnv }
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    delete process.env.SUPABASE_ANON_KEY
    delete process.env.BASIC_AUTH_USER
    delete process.env.BASIC_AUTH_PASS
  })

  afterAll(() => {
    process.env = originalEnv
  })

  const protectedPaths = ['/ranking', '/stock/1234', '/watchlist', '/settings', '/hakkutsu']
  const publicPaths = ['/', '/login', '/lp', '/terms', '/privacy', '/tokushoho']

  it.each(protectedPaths)('%s は未ログイン時に/loginへリダイレクトされる', async (path) => {
    const { middleware } = await import('@/middleware')
    const request = new NextRequest(new URL(`http://localhost:3000${path}`))
    const response = await middleware(request)
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toContain('/login')
  })

  it.each(publicPaths)('%s は未ログインでもリダイレクトされない', async (path) => {
    const { middleware } = await import('@/middleware')
    const request = new NextRequest(new URL(`http://localhost:3000${path}`))
    const response = await middleware(request)
    expect(response.status).not.toBe(307)
  })
})

describe('middleware Basic認証ゲート', () => {
  const originalEnv = process.env

  beforeEach(() => {
    jest.resetModules()
    process.env = { ...originalEnv }
    process.env.BASIC_AUTH_USER = 'testuser'
    process.env.BASIC_AUTH_PASS = 'testpass'
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it('認証ヘッダーがない場合は401を返す', async () => {
    const { middleware } = await import('@/middleware')
    const request = new NextRequest(new URL('http://localhost:3000/lp'))
    const response = await middleware(request)
    expect(response.status).toBe(401)
    expect(response.headers.get('www-authenticate')).toContain('Basic')
  })

  it('誤った認証情報の場合は401を返す', async () => {
    const { middleware } = await import('@/middleware')
    const encoded = Buffer.from('testuser:wrongpass').toString('base64')
    const request = new NextRequest(new URL('http://localhost:3000/lp'), {
      headers: { authorization: `Basic ${encoded}` },
    })
    const response = await middleware(request)
    expect(response.status).toBe(401)
  })

  it('正しい認証情報の場合は401にならない', async () => {
    const { middleware } = await import('@/middleware')
    const encoded = Buffer.from('testuser:testpass').toString('base64')
    const request = new NextRequest(new URL('http://localhost:3000/lp'), {
      headers: { authorization: `Basic ${encoded}` },
    })
    const response = await middleware(request)
    expect(response.status).not.toBe(401)
  })
})
