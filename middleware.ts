import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

function checkBasicAuth(request: NextRequest): NextResponse | null {
  const user = process.env.BASIC_AUTH_USER
  const pass = process.env.BASIC_AUTH_PASS
  if (!user || !pass) return null

  const authHeader = request.headers.get('authorization')
  if (authHeader) {
    const [scheme, encoded] = authHeader.split(' ')
    if (scheme === 'Basic' && encoded) {
      const decoded = Buffer.from(encoded, 'base64').toString('utf-8')
      const separatorIndex = decoded.indexOf(':')
      const suppliedUser = decoded.slice(0, separatorIndex)
      const suppliedPass = decoded.slice(separatorIndex + 1)
      if (suppliedUser === user && suppliedPass === pass) {
        return null
      }
    }
  }

  return new NextResponse('Authentication required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="netnet-screener"' },
  })
}

export async function middleware(request: NextRequest) {
  const basicAuthResponse = checkBasicAuth(request)
  if (basicAuthResponse) return basicAuthResponse

  const pathname = request.nextUrl.pathname
  const isProtected =
    pathname.startsWith('/ranking') ||
    pathname.startsWith('/stock') ||
    pathname.startsWith('/watchlist') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/hakkutsu')

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    if (isProtected) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return NextResponse.next()
  }

  const response = NextResponse.next({ request })
  let user = null

  try {
    const supabase = createServerClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (cookiesToSet) => {
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            )
          },
        },
      }
    )

    const result = await supabase.auth.getUser()
    user = result.data.user
  } catch {
    if (!isProtected) {
      return response
    }
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (isProtected && !user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (pathname === '/login' && user) {
    return NextResponse.redirect(new URL('/ranking', request.url))
  }

  return response
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}
