// Resendを使ったメール通知
// 無料プラン: 100通/日, 3,000通/月

import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)

export interface NotificationStock {
  securitiesCode: string | null
  companyName: string
  netNetIndex: number
  detailUrl: string
  isNewEntry: boolean
}

export async function sendDailyNotification(
  to: string,
  date: string,
  newEntries: NotificationStock[],
  thresholdAlerts: NotificationStock[]
): Promise<{ success: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { success: false, error: 'RESEND_API_KEY is not set' }

  if (newEntries.length === 0 && thresholdAlerts.length === 0) {
    return { success: true } // 通知なし
  }

  const subject = buildSubject(date, newEntries.length, thresholdAlerts.length)
  const html = buildEmailHtml(date, newEntries, thresholdAlerts)

  const { error } = await resend.emails.send({
    from: 'netnet-screener <noreply@resend.dev>',
    to,
    subject,
    html,
  })

  if (error) {
    console.error('Resend error:', error)
    return { success: false, error: error.message }
  }

  return { success: true }
}

function buildSubject(date: string, newCount: number, alertCount: number): string {
  const parts: string[] = []
  if (newCount > 0) parts.push(`新規${newCount}銘柄`)
  if (alertCount > 0) parts.push(`閾値割れ${alertCount}銘柄`)
  return `【ネットネット株】${date} ${parts.join('・')}`
}

function buildEmailHtml(
  date: string,
  newEntries: NotificationStock[],
  thresholdAlerts: NotificationStock[]
): string {
  const disclaimer = `
    <p style="font-size:11px;color:#888;border-top:1px solid #eee;padding-top:12px;margin-top:24px;">
      本メールはデータ表示ツールからの自動通知です。
      掲載内容は投資の推奨・助言ではありません。投資判断は自己責任でお願いします。
      データはEDINET・J-Quantsから取得しており、正確性・完全性を保証するものではありません。
    </p>`

  const stockRow = (s: NotificationStock) => `
    <tr>
      <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;font-size:13px;">
        ${s.securitiesCode ? `<span style="font-family:monospace;color:#666;">${s.securitiesCode}</span> ` : ''}
        <a href="${s.detailUrl}" style="color:#1a56db;text-decoration:none;">${s.companyName}</a>
      </td>
      <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;text-align:right;font-size:13px;font-weight:bold;color:#1a56db;">
        ${s.netNetIndex.toFixed(4)}
      </td>
    </tr>`

  let body = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;">
      <h2 style="font-size:18px;color:#111;margin-bottom:4px;">ネットネット株スクリーナー</h2>
      <p style="font-size:13px;color:#666;margin-bottom:24px;">${date} 集計分</p>`

  if (newEntries.length > 0) {
    body += `
      <h3 style="font-size:14px;color:#111;margin-bottom:8px;">新規ネットネット化 (${newEntries.length}銘柄)</h3>
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <thead>
          <tr style="background:#f8f9fa;">
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#666;">銘柄</th>
            <th style="padding:8px 12px;text-align:right;font-size:12px;color:#666;">NN指数</th>
          </tr>
        </thead>
        <tbody>${newEntries.map(stockRow).join('')}</tbody>
      </table>`
  }

  if (thresholdAlerts.length > 0) {
    body += `
      <h3 style="font-size:14px;color:#111;margin-bottom:8px;">通知閾値割れ (${thresholdAlerts.length}銘柄)</h3>
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <thead>
          <tr style="background:#f8f9fa;">
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#666;">銘柄</th>
            <th style="padding:8px 12px;text-align:right;font-size:12px;color:#666;">NN指数</th>
          </tr>
        </thead>
        <tbody>${thresholdAlerts.map(stockRow).join('')}</tbody>
      </table>`
  }

  body += disclaimer + '</div>'
  return body
}
