# Stripe Webhook テスト手順

## 前提
- Stripe CLIインストール済み: https://docs.stripe.com/stripe-cli
- `.env.local` に `STRIPE_SECRET_KEY=sk_test_...` が設定済み

## 手順

### 1. ローカル開発サーバー起動
```bash
npm run dev
```

### 2. Stripe CLIでWebhookを転送
```bash
stripe login
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

CLIが表示する `whsec_...` を `.env.local` の `STRIPE_WEBHOOK_SECRET` に設定:
```
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxxx
```

### 3. テストイベントを送信

**checkout.session.completed のテスト:**
```bash
stripe trigger checkout.session.completed
```

**invoice.paid のテスト:**
```bash
stripe trigger invoice.paid
```

**invoice.payment_failed のテスト:**
```bash
stripe trigger invoice.payment_failed
```

**subscription.updated のテスト:**
```bash
stripe trigger customer.subscription.updated
```

**subscription.deleted のテスト:**
```bash
stripe trigger customer.subscription.deleted
```

### 4. 確認事項
- Supabaseの `subscriptions` テーブルにレコードが作成/更新されること
- `plan` が `'pro'` に変わること
- `status` が `'active'` になること

## 本番Webhook設定（デプロイ後・人間タスク）
1. Stripeダッシュボード → Webhooks → エンドポイントを追加
2. URL: `https://<本番ドメイン>/api/stripe/webhook`
3. リッスンするイベント:
   - checkout.session.completed
   - invoice.paid
   - invoice.payment_failed
   - customer.subscription.updated
   - customer.subscription.deleted
4. 署名シークレットをVercelの環境変数 `STRIPE_WEBHOOK_SECRET` に設定
