import { Footer } from '@/components/layout/Footer'

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-gray-200 bg-white px-4 py-3">
        <a href="/login" className="text-lg font-bold text-gray-900">
          ネットネット株スクリーナー
        </a>
      </header>
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
