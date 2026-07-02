import Link from 'next/link'

export default function LandingPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      {/* ヒーロー */}
      <section className="mb-16 text-center">
        <h1 className="text-3xl font-bold text-gray-900 sm:text-4xl">
          ネットネット株スクリーナー
        </h1>
        <p className="mt-4 text-lg text-gray-600">
          東証全上場銘柄（約3,900社）から「ネットネット株」を毎日自動発掘。
          <br />手動スクリーニング作業を自動化するデータ表示ツール。
        </p>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/login"
            className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
          >
            無料で始める
          </Link>
          <Link
            href="#features"
            className="rounded-lg border border-gray-300 px-6 py-3 font-semibold text-gray-700 hover:bg-gray-50"
          >
            機能を見る
          </Link>
        </div>
        <p className="mt-4 text-xs text-gray-500">
          ※ 本ツールは投資の推奨・助言を行うものではありません。投資判断は自己責任でお願いします。
        </p>
      </section>

      {/* 機能 */}
      <section id="features" className="mb-16">
        <h2 className="mb-8 text-center text-2xl font-bold text-gray-900">主な機能</h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { title: '毎日自動更新', desc: 'EDINET・J-Quantsから財務・株価データを取得し、毎日スクリーニングを実行' },
            { title: '割安度ランキング', desc: '（現金等 - 有利子負債 - 少数株主持分）÷ 時価総額で全銘柄を毎日スコアリング' },
            { title: '実質的PER表示', desc: '純有利子負債を考慮した実質的PER vs 通常PERを並記し、資産の歪みを可視化' },
            { title: 'リンチ・チャート', desc: 'EPS/BPS/NOPATの倍率ラインと株価推移を対数2軸で重ね、目標株価×0.66/÷1.5ラインを表示' },
            { title: 'ウォッチリスト', desc: '注目銘柄を登録し、カタリストメモを記録（本人のみ閲覧）' },
            { title: '7タブランキング', desc: '割安度・実質的PER・低PER・低PBR・年初来安値・52週安値・1年下落率で銘柄を絞り込み' },
            { title: '朝のメール通知', desc: '新規フィルタ通過銘柄・割安度閾値超え銘柄を毎朝自動通知（プロプラン）' },
          ].map((f) => (
            <div key={f.title} className="rounded-lg border border-gray-200 bg-white p-5">
              <h3 className="mb-2 font-semibold text-gray-900">{f.title}</h3>
              <p className="text-sm text-gray-600">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 料金 */}
      <section className="mb-16">
        <h2 className="mb-8 text-center text-2xl font-bold text-gray-900">料金プラン</h2>
        <div className="grid gap-6 sm:grid-cols-2 max-w-2xl mx-auto">
          <div className="rounded-lg border border-gray-200 bg-white p-6">
            <h3 className="text-lg font-semibold">無料プラン</h3>
            <p className="mt-1 text-3xl font-bold">¥0</p>
            <ul className="mt-4 space-y-2 text-sm text-gray-600">
              <li>✓ ランキング上位10件</li>
              <li>✓ 銘柄詳細ページ</li>
              <li>✓ ウォッチリスト</li>
              <li className="text-gray-400">✗ 全件ランキング</li>
              <li className="text-gray-400">✗ メール通知</li>
              <li className="text-gray-400">✗ 掛け目カスタマイズ</li>
            </ul>
          </div>
          <div className="rounded-lg border-2 border-blue-500 bg-blue-50 p-6">
            <h3 className="text-lg font-semibold text-blue-900">プロプラン</h3>
            <p className="mt-1 text-3xl font-bold text-blue-700">
              ¥<span className="text-4xl">[PRICE]</span>/月
            </p>
            <ul className="mt-4 space-y-2 text-sm text-blue-800">
              <li>✓ 全件ランキング（約3,900社）</li>
              <li>✓ 銘柄詳細ページ</li>
              <li>✓ ウォッチリスト</li>
              <li>✓ 朝のメール通知</li>
              <li>✓ 掛け目カスタマイズ</li>
              <li>✓ グレアム流プリセット</li>
            </ul>
          </div>
        </div>
      </section>

      {/* リンク */}
      <div className="text-center text-sm text-gray-500 space-x-4">
        <Link href="/tokushoho" className="hover:underline">特定商取引法に基づく表記</Link>
        <Link href="/privacy" className="hover:underline">プライバシーポリシー</Link>
        <Link href="/terms" className="hover:underline">利用規約</Link>
      </div>
    </div>
  )
}
