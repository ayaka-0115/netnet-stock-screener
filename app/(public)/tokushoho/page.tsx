// 本ツールは販売しない方針のため、特定商取引法に基づく表記は現時点で対象外。
// ページ自体は削除せず、その旨のみ表示する。
export default function TokushohoPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="mb-6 text-xl font-bold text-gray-900">特定商取引法に基づく表記</h1>
      <p className="text-sm text-gray-600">
        本ツールは個人利用のためのデータ表示ツールであり、有償販売は行っておりません。
        そのため特定商取引法に基づく表記の対象となる取引はありません。
      </p>
      <p className="mt-8 text-xs text-gray-500">
        ※ 本サービスは投資の推奨・助言を行うものではありません。投資判断は自己責任でお願いします。
      </p>
    </div>
  )
}
