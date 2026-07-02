import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'ネットネット株スクリーナー',
  description: '東証全上場銘柄からネットネット株を毎日自動発掘するデータ表示ツール',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-gray-50 text-gray-900">
        {children}
      </body>
    </html>
  )
}
