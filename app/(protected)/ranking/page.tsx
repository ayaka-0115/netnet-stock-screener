import { getRankingData, getLatestScreeningDate, type RankingTab } from '@/lib/supabase/queries'
import { RankingTable } from '@/components/ranking/RankingTable'
import { RankingTabNav } from '@/components/ranking/RankingTabNav'
import { formatDate, formatBillion } from '@/lib/utils/format'

export const revalidate = 3600

const TAB_LABELS: Record<RankingTab, string> = {
  discount_ratio: '割安度',
  real_per: '実質的PER',
  normal_per: '低PER',
  pbr: '低PBR',
  ytd_low: '年初来安値',
  w52_low: '52週安値',
  decline_1y: '1年下落率',
}

const TAB_DESC: Record<RankingTab, string> = {
  discount_ratio: '（現金等 - 有利子負債 - 少数株主持分）÷ 時価総額　降順',
  real_per: '（時価総額 + 純有利子負債）÷ 純利益　昇順',
  normal_per: '時価総額 ÷ 純利益（通常PER）昇順',
  pbr: '株価純資産倍率（PBR）昇順',
  ytd_low: '年初来安値更新銘柄',
  w52_low: '52週安値更新銘柄',
  decline_1y: '過去1年下落率（降下幅）上位',
}

export default async function RankingPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab: tabParam } = await searchParams
  const tab = (tabParam as RankingTab) ?? 'discount_ratio'

  const latestDate = await getLatestScreeningDate()
  const allRows = latestDate ? await getRankingData(latestDate, tab) : []

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* ヘッダー */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">スクリーニング・ランキング</h1>
          <p className="text-sm text-gray-500">
            {latestDate ? formatDate(latestDate) : 'データなし'} ／
            フィルタ通過 {allRows.length} 社（時価総額100億以上 ∧ PBR0.4倍以下）
          </p>
        </div>
      </div>

      {/* タブ */}
      <RankingTabNav activeTab={tab} labels={TAB_LABELS} />

      {/* タブ説明 */}
      <p className="mb-4 text-xs text-gray-400">{TAB_DESC[tab]}</p>

      {/* データなし */}
      {allRows.length === 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center text-gray-500">
          <p>スクリーニングデータがまだありません。</p>
          <p className="mt-1 text-sm">データ取得バッチ完了後にご確認ください。</p>
        </div>
      )}

      {/* ランキングテーブル */}
      {allRows.length > 0 && <RankingTable rows={allRows} tab={tab} />}

      {/* 免責フッター */}
      <p className="mt-8 text-center text-xs text-gray-400">
        本アプリはデータの表示ツールです。投資判断は自己責任で行ってください。
      </p>
    </div>
  )
}
