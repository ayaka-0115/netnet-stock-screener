import { getStockDetailV2, getStockHakkutsuScore } from '@/lib/supabase/queries'
import { formatAmount, formatDate } from '@/lib/utils/format'
import { WatchlistButton } from '@/components/watchlist/WatchlistButton'
import { LynchChartPanel } from '@/components/lynch/LynchChartPanel'
import { ScoreBreakdownCard } from '@/components/hakkutsu/ScoreBreakdownCard'
import { notFound } from 'next/navigation'
import Link from 'next/link'

export const revalidate = 3600

function fmt(v: number | null, decimals = 2, suffix = ''): string {
  if (v === null) return '—'
  return v.toFixed(decimals) + suffix
}

function fmtBillion(v: number | null): string {
  if (v === null) return '—'
  return formatAmount(v)
}

export default async function StockDetailPage({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = await params
  const stock = await getStockDetailV2(code)
  if (!stock) notFound()

  const hakkutsuScore = await getStockHakkutsuScore(stock.company_id)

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
            {stock.is_filter_pass && (
              <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                フィルタ通過
              </span>
            )}
            {stock.is_low_precision && (
              <span className="rounded bg-yellow-100 px-2 py-0.5 text-xs text-yellow-700">
                低精度（欠損あり）
              </span>
            )}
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
          label="割安度"
          value={fmt(stock.discount_ratio, 2)}
          highlight={stock.discount_ratio !== null && stock.discount_ratio >= 1}
          note="≧1.0 で保有現金が時価総額超"
        />
        <MetricCard
          label={stock.real_per !== null ? '実質的PER（予想）' : '実質的PER（実績）'}
          value={fmt(stock.real_per ?? stock.real_per_actual, 1, '倍')}
        />
        <MetricCard
          label="通常PER"
          value={fmt(stock.normal_per, 1, '倍')}
        />
        <MetricCard
          label="PBR"
          value={stock.pbr !== null ? `${stock.pbr}倍` : '—'}
        />
        <MetricCard
          label="時価総額"
          value={fmtBillion(stock.market_cap)}
        />
        <MetricCard
          label="自己資本比率"
          value={equityRatio !== null ? `${(equityRatio * 100).toFixed(1)}%` : '—'}
        />
      </div>

      {/* 割安度内訳 */}
      {stock.discount_ratio_breakdown && (
        <section className="mb-6 rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-gray-800">割安度の内訳</h2>
          <div className="space-y-1.5 text-sm">
            <BreakdownRow label="現金及び預金" value={stock.discount_ratio_breakdown.cash_and_equivalents as number | null} />
            <BreakdownRow label="有価証券" value={stock.discount_ratio_breakdown.securities_holdings as number | null} />
            <BreakdownRow label="投資有価証券" value={stock.discount_ratio_breakdown.investment_securities as number | null} />
            <BreakdownRow
              label="有利子負債合計"
              value={stock.discount_ratio_breakdown.interest_bearing_debt as number | null}
              negative
            />
            <BreakdownRow
              label="非支配株主持分"
              value={stock.discount_ratio_breakdown.minority_interests as number | null}
              negative
            />
            <div className="border-t border-gray-200 pt-1.5 font-semibold">
              <BreakdownRow
                label="正味流動資産相当額"
                value={stock.discount_ratio_breakdown.net_liquid_assets as number | null}
                bold
              />
            </div>
            <div className="border-t-2 border-gray-300 pt-1.5">
              <div className="flex justify-between text-base font-bold">
                <span className="text-gray-700">割安度（÷時価総額）</span>
                <span className="text-blue-700">{fmt(stock.discount_ratio, 2)}</span>
              </div>
            </div>
          </div>
          {stock.is_low_precision && stock.low_precision_fields.length > 0 && (
            <p className="mt-2 text-xs text-yellow-700">
              ※ 欠損項目（0として算出）: {stock.low_precision_fields.join('、')}
            </p>
          )}
        </section>
      )}

      {/* 実質的PER説明 */}
      <section className="mb-6 rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">実質的PER</h2>
        <div className="space-y-1.5 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-600">時価総額</span>
            <span>{fmtBillion(stock.market_cap)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">純有利子負債</span>
            <span className={stock.net_interest_bearing_debt !== null && stock.net_interest_bearing_debt < 0 ? 'text-green-600' : ''}>
              {fmtBillion(stock.net_interest_bearing_debt)}
            </span>
          </div>
          <div className="flex justify-between font-medium border-t border-gray-200 pt-1.5">
            <span className="text-gray-700">実質的EV（≈分子）</span>
            <span>
              {stock.market_cap !== null && stock.net_interest_bearing_debt !== null
                ? fmtBillion(stock.market_cap + stock.net_interest_bearing_debt)
                : '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">純利益（実績）</span>
            <span>{fmtBillion(stock.net_income_actual)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-2 pt-2 border-t border-gray-200">
            <div className="rounded bg-blue-50 p-2 text-center">
              <p className="text-xs text-gray-500">実質的PER（予想）</p>
              <p className="text-lg font-bold text-blue-700">{fmt(stock.real_per, 1, '倍')}</p>
            </div>
            <div className="rounded bg-gray-50 p-2 text-center">
              <p className="text-xs text-gray-500">通常PER（予想）</p>
              <p className="text-lg font-bold text-gray-700">{fmt(stock.normal_per, 1, '倍')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 1株指標 */}
      <section className="mb-6 rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">1株指標</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-center text-sm">
          <div>
            <p className="text-xs text-gray-500">EPS（実績）</p>
            <p className="font-bold text-gray-900">{stock.eps_actual !== null ? `¥${stock.eps_actual.toFixed(2)}` : '—'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">BPS（実績）</p>
            <p className="font-bold text-gray-900">{stock.bps_actual !== null ? `¥${stock.bps_actual.toFixed(2)}` : '—'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">配当（実績）</p>
            <p className="font-bold text-gray-900">{stock.dividend_per_share !== null ? `¥${stock.dividend_per_share.toFixed(2)}` : '—'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">NOPAT</p>
            <p className="font-bold text-gray-900">{fmtBillion(stock.nopat)}</p>
          </div>
        </div>
      </section>

      {/* 発掘スコア内訳（v3） */}
      {hakkutsuScore && (
        <section className="mb-6">
          <ScoreBreakdownCard
            totalScore={hakkutsuScore.total_score}
            scoreA={hakkutsuScore.score_a}
            scoreB={hakkutsuScore.score_b}
            scoreC={hakkutsuScore.score_c}
            scoreD={hakkutsuScore.score_d}
            scoreE={hakkutsuScore.score_e}
            breakdown={hakkutsuScore.breakdown}
            latestCatalyst={hakkutsuScore.latest_catalyst}
          />
        </section>
      )}

      {/* リンチ・チャート */}
      <section className="mb-6">
        <h2 className="mb-3 text-sm font-semibold text-gray-800">リンチ・チャート</h2>
        <LynchChartPanel
          companyId={stock.company_id}
          companyName={stock.company_name}
          currentPrice={stock.close_price}
        />
      </section>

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
            <dt className="shrink-0 text-gray-400">スクリーニング日</dt>
            <dd>{formatDate(stock.screening_date)}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="shrink-0 text-gray-400">株価データ</dt>
            <dd>J-Quants API</dd>
          </div>
        </dl>
      </section>

      {/* 免責 */}
      <p className="mt-6 text-center text-xs text-gray-400">
        本アプリはデータの表示ツールです。投資判断は自己責任で行ってください。
      </p>
    </div>
  )
}

function MetricCard({
  label,
  value,
  highlight = false,
  note,
}: {
  label: string
  value: string
  highlight?: boolean
  note?: string
}) {
  return (
    <div className={`rounded-lg border p-3 ${highlight ? 'border-blue-200 bg-blue-50' : 'border-gray-200 bg-white'}`}>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${highlight ? 'text-blue-700' : 'text-gray-900'}`}>
        {value}
      </p>
      {note && <p className="mt-0.5 text-xs text-gray-400">{note}</p>}
    </div>
  )
}

function BreakdownRow({
  label,
  value,
  negative = false,
  bold = false,
}: {
  label: string
  value: number | null
  negative?: boolean
  bold?: boolean
}) {
  const displayVal = value !== null
    ? `${negative && value > 0 ? '▲ ' : ''}${formatAmount(negative && value > 0 ? -value : value)}`
    : '—'
  return (
    <div className={`flex justify-between ${bold ? 'font-semibold' : ''}`}>
      <span className="text-gray-600">{label}</span>
      <span className={negative && value !== null && value > 0 ? 'text-red-600' : 'text-gray-900'}>
        {displayVal}
      </span>
    </div>
  )
}
