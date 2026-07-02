export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 text-sm text-gray-700">
      <h1 className="mb-6 text-xl font-bold text-gray-900">プライバシーポリシー</h1>
      <p className="mb-6 text-gray-500">最終更新日: [YYYY年MM月DD日]</p>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">1. 収集する情報</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>メールアドレス（アカウント登録・通知送信のため）</li>
          <li>利用履歴・ウォッチリスト・設定情報（サービス提供のため）</li>
          <li>Stripe決済情報（課金処理のため。カード情報はStripeが直接管理）</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">2. 情報の利用目的</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>アカウント管理・ログイン認証</li>
          <li>スクリーニング結果のメール通知</li>
          <li>課金・サブスクリプション管理</li>
          <li>サービス改善・不正利用の防止</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">3. 第三者提供</h2>
        <p>
          法令に基づく場合を除き、収集した個人情報を第三者に提供することはありません。
          ただし以下のサービスを利用しており、それぞれのプライバシーポリシーが適用されます：
        </p>
        <ul className="list-disc pl-5 space-y-1 mt-2">
          <li>Supabase（認証・データベース）</li>
          <li>Stripe（決済処理）</li>
          <li>Resend（メール送信）</li>
          <li>Vercel（ホスティング）</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">4. お問い合わせ</h2>
        <p>個人情報に関するお問い合わせ: [support@example.com]</p>
      </section>
    </div>
  )
}
