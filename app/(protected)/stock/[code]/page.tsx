import { getStockDetail } from '@/lib/supabase/queries'
import { formatIndex, formatAmount, formatDate, formatPercent } from '@/lib/utils/format'
import { WatchlistButton } from '@/components/watchlist/WatchlistButton'
import { NetNetBadge } from '@/components/ranking/NetNetBadge'
import { notFound } from 'next/navigation'
import Link from 'next/link'

export const revalidate = 3600

export default async function StockDetailPage({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = await params
  const stock = await getStockDetail(code)
  if (!stock) notFound()

  const equityRatio =
    stock.total_equity !== null && stock.total_assets !== null && stock.total_assets > 0
      ? stock.total_equity / stock.total_assets
      : null

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      {/* パンくず */}
      <div className="mb-4 text-sm text-gray-500">
        <Link href="/ranking" className="hover:text-blue-600">ランキング</Link>
        <span className="mx-1">/</span>
        <span>{stock.company_name}</span>
      </div>

      {/* 銘柄ヘッダー */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            {stock.securities_code && (
              <span className="font-mono text-gray-500">{stock.securities_code}</span>
            )}
            <NetNetBadge isNetNet={stock.is_net_net} />
            {stock.market && (
              <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {stock.market}
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-gray-900">{stock.company_name}</h1>
          {stock.industry && (
            <p className="text-sm text-gray-500">{stock.industry}</p>
          )}
        </div>
        <WatchlistButton companyId={stock.company_id} />
      </div>

      {/* キーメトリクス */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <MetricCard
          label="ネットネット指数"
          value={stock.net_net_index !== null ? formatIndex(stock.net_net_index) : '—'}
          highlight={stock.is_net_net}
        />
        <MetricCard
          label="NCAV"
          value={formatAmount(stock.net_current_asset_value)}
        />
        <MetricCard
          label="時価総額"
          value={formatAmount(stock.market_cap)}
        />
        <MetricCard
          label="自己資本比率"
          value={formatPercent(equityRatio)}
        />
        <MetricCard
          label="PBR"
          value={stock.pbr !== null ? `${stock.pbr}倍` : '—'}
        />
        <MetricCard
          label="PER"
          value={stock.per !== null ? `${stock.per}倍` : '—'}
        />
      </div>

      {/* NCAV内訳 */}
      {stock.ncav_breakdown && (
        <section className="mb-6 rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-gray-800">
            正味流動資産（NCAV）内訳
            <span className="ml-1 text-xs text-gray-400">（{stock.preset_name}掛け目）</span>
          </h2>
          <div className="space-y-2 text-sm">
            <NcavRow label="現預金（×掛け目）" value={stock.ncav_breakdown.cash_adjusted} />
            <NcavRow label="売掛債権（×掛け目）" value={stock.ncav_breakdown.receivables_adjusted} />
            <NcavRow label="棚卸資産（×掛け目）" value={stock.ncav_breakdown.inventories_adjusted} />
            <NcavRow label="その他流動資産（×掛け目）" value={stock.ncav_breakdown.other_current_adjusted} />
            <NcavRow label="投資有価証券（×掛け目）" value={stock.ncav_breakdown.investment_securities_adjusted} />
            <div className="border-t border-gray-200 pt-2">
              <NcavRow label="▲ 総負債" value={stock.ncav_breakdown.total_liabilities} negative />
            </div>
            <div className="border-t-2 border-gray-300 pt-2 font-semibold">
              <NcavRow label="NCAV合計" value={stock.ncav_breakdown.ncav} bold />
            </div>
          </div>
        </section>
      )}

      {/* データ出典 */}
      <section className="rounded-lg border border-gray-100 bg-gray-50 p-4 text-xs text-gray-500">
        <h3 className="mb-2 text-xs font-semibold text-gray-600">データ出典</h3>
        <dl className="space-y-1">
          <div className="flex gap-2">
            <dt className="shrink-0 text-gray-400">財務データ</dt>
            <dd>
              EDINET（書類ID: {stock.edinet_document_id || '—'}）
              {stock.data_source_url && (
                <a
                  href={stock.data_source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-1 text-blue-500 underline"
                >
                  EDINET書類
                </a>
              )}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="shrink-0 text-gray-400">対象期間</dt>
            <dd>{formatDate(stock.period_end)} 時点</dd>
          </div>
          <div className="flex gap-2">
            <dt className="shrink-0 text-gray-400">取得日時</dt>
            <dd>{stock.fetched_at ? new Date(stock.fetched_at).toLocaleString('ja-JP') : '—'}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="shrink-0 text-gray-400">スクリーニング日</dt>
            <dd>{formatDate(stock.screening_date)}</dd>
          </div>
        </dl>
      </section>
    </div>
  )
}

function MetricCard({
  label,
  value,
  highlight = false,
}: {
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div className={`rounded-lg border p-3 ${highlight ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-white'}`}>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${highlight ? 'text-green-700' : 'text-gray-900'}`}>
        {value}
      </p>
    </div>
  )
}

function NcavRow({
  label,
  value,
  negative = false,
  bold = false,
}: {
  label: string
  value: number | null | undefined
  negative?: boolean
  bold?: boolean
}) {
  return (
    <div className={`flex justify-between ${bold ? 'font-semibold' : ''}`}>
      <span className="text-gray-600">{label}</span>
      <span className={negative && value !== null ? 'text-red-600' : 'text-gray-900'}>
        {value !== null && value !== undefined
          ? `${negative ? '▲ ' : ''}${formatAmount(negative ? -value : value)}`
          : '—'}
      </span>
    </div>
  )
}
