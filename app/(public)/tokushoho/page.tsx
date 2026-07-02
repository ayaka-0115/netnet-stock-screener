export default function TokushohoPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="mb-6 text-xl font-bold text-gray-900">特定商取引法に基づく表記</h1>
      <dl className="space-y-4 text-sm">
        {[
          { dt: '販売事業者', dd: '[事業者名（ペンネーム可）]' },
          { dt: '代表者名', dd: '[代表者名]' },
          { dt: '所在地', dd: '[請求があれば遅滞なく開示します]' },
          { dt: '電話番号', dd: '[請求があれば遅滞なく開示します]' },
          { dt: 'メールアドレス', dd: '[support@example.com]' },
          { dt: 'サービス名', dd: 'ネットネット株スクリーナー' },
          { dt: '販売価格', dd: 'プロプラン: 月額[PRICE]円（税込）' },
          { dt: '支払方法', dd: 'クレジットカード（Stripe決済）' },
          { dt: '支払時期', dd: '月次自動更新（毎月同日に自動請求）' },
          { dt: 'サービス提供時期', dd: '決済完了後すぐにご利用いただけます' },
          { dt: '解約について', dd: '契約管理画面からいつでも解約可能。解約後は当月末まで利用可能' },
          { dt: '返金について', dd: '月途中の解約による日割り返金は対応しておりません' },
          { dt: '動作環境', dd: '最新版のChrome・Safari・Firefox・Edge（スマートフォン含む）' },
        ].map(({ dt, dd }) => (
          <div key={dt} className="grid grid-cols-[8rem_1fr] gap-2">
            <dt className="font-medium text-gray-700">{dt}</dt>
            <dd className="text-gray-600">{dd}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 text-xs text-gray-500">
        ※ 本サービスは投資の推奨・助言を行うものではありません。投資判断は自己責任でお願いします。
      </p>
    </div>
  )
}
