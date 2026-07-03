'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { RankingTab } from '@/lib/supabase/queries'

interface Props {
  activeTab: RankingTab
  labels: Record<RankingTab, string>
}

export function RankingTabNav({ activeTab, labels }: Props) {
  const pathname = usePathname()

  return (
    <div className="mb-2 flex gap-1 overflow-x-auto border-b border-gray-200 pb-0">
      {(Object.entries(labels) as [RankingTab, string][]).map(([tab, label]) => {
        const isActive = tab === activeTab
        return (
          <Link
            key={tab}
            href={`${pathname}?tab=${tab}`}
            className={[
              'shrink-0 rounded-t px-3 py-2 text-xs font-medium transition-colors',
              isActive
                ? 'border-b-2 border-blue-600 bg-white text-blue-700'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700',
            ].join(' ')}
          >
            {label}
          </Link>
        )
      })}
      {/* 発掘タブ（v3）：別ページへのリンク */}
      <Link
        href="/hakkutsu"
        className="shrink-0 rounded-t px-3 py-2 text-xs font-medium transition-colors text-red-500 hover:bg-red-50 hover:text-red-700 border-b-2 border-transparent"
      >
        発掘 ✦
      </Link>
    </div>
  )
}
