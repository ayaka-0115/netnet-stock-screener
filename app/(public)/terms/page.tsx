export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 text-sm text-gray-700">
      <h1 className="mb-6 text-xl font-bold text-gray-900">利用規約</h1>
      <p className="mb-6 text-gray-500">最終更新日: [YYYY年MM月DD日]</p>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">第1条（目的）</h2>
        <p>
          本規約は、ネットネット株スクリーナー（以下「本サービス」）の利用条件を定めるものです。
        </p>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">第2条（免責事項）</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>本サービスは金融商品取引法に基づく投資助言業・投資顧問業を行うものではありません</li>
          <li>掲載するデータ（NCAV・株価・ネットネット指数等）は参考情報であり、投資の推奨・助言ではありません</li>
          <li>投資判断はご自身の責任と判断のもとで行ってください</li>
          <li>データの正確性・完全性・適時性について保証するものではありません</li>
          <li>本サービスの利用により生じた損害について、当社は一切責任を負いません</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">第3条（禁止事項）</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>本サービスのデータを無断で転載・再配布すること</li>
          <li>自動化ツールによる大量アクセス</li>
          <li>不正アクセス・サービスの妨害</li>
          <li>法令・公序良俗に反する行為</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">第4条（サービスの変更・終了）</h2>
        <p>
          当社は事前通知なく本サービスの内容を変更・終了することがあります。
          これにより生じた損害について、当社は一切責任を負いません。
        </p>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">第5条（準拠法・管轄）</h2>
        <p>本規約は日本法に準拠し、東京地方裁判所を専属的合意管轄裁判所とします。</p>
      </section>
    </div>
  )
}
