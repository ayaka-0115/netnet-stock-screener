// Resendを使ったメール通知
// 無料プラン: 100通/日, 3,000通/月

import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)

export interface NotificationStock {
  securitiesCode: string | null
  companyName: string
  discountRatio: number
  realPer: number | null
  detailUrl: string
  isNewFilterPass: boolean
}

export async function sendDailyNotification(
  to: string,
  date: string,
  newFilterPass: NotificationStock[],
  discountAlerts: NotificationStock[],
  catalystLines: string[] = []
): Promise<{ success: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { success: false, error: 'RESEND_API_KEY is not set' }

  if (newFilterPass.length === 0 && discountAlerts.length === 0 && catalystLines.length === 0) {
    return { success: true }
  }

  const subject = buildSubject(date, newFilterPass.length, discountAlerts.length, catalystLines.length)
  const html = buildEmailHtml(date, newFilterPass, discountAlerts, catalystLines)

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

function buildSubject(date: string, newCount: number, alertCount: number, catalystCount: number): string {
  const parts: string[] = []
  if (newCount > 0) parts.push(`新規通過${newCount}銘柄`)
  if (alertCount > 0) parts.push(`割安度閾値超え${alertCount}銘柄`)
  if (catalystCount > 0) parts.push(`カタリスト${catalystCount}件`)
  return `【株スクリーナー】${date} ${parts.join('・')}`
}

function buildEmailHtml(
  date: string,
  newFilterPass: NotificationStock[],
  discountAlerts: NotificationStock[],
  catalystLines: string[] = []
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
        割安度 ${s.discountRatio.toFixed(2)}
      </td>
      <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;text-align:right;font-size:12px;color:#666;">
        実質的PER ${s.realPer !== null ? s.realPer.toFixed(1) + '倍' : '—'}
      </td>
    </tr>`

  let body = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;">
      <h2 style="font-size:18px;color:#111;margin-bottom:4px;">株スクリーナー（シケモク投資）</h2>
      <p style="font-size:13px;color:#666;margin-bottom:24px;">${date} 集計分 / フィルタ: 時価総額100億以上 ∧ PBR0.4倍以下</p>`

  if (newFilterPass.length > 0) {
    body += `
      <h3 style="font-size:14px;color:#111;margin-bottom:8px;">新規フィルタ通過 (${newFilterPass.length}銘柄)</h3>
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <thead>
          <tr style="background:#f8f9fa;">
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#666;">銘柄</th>
            <th style="padding:8px 12px;text-align:right;font-size:12px;color:#666;">割安度</th>
            <th style="padding:8px 12px;text-align:right;font-size:12px;color:#666;">実質的PER</th>
          </tr>
        </thead>
        <tbody>${newFilterPass.map(stockRow).join('')}</tbody>
      </table>`
  }

  if (discountAlerts.length > 0) {
    body += `
      <h3 style="font-size:14px;color:#111;margin-bottom:8px;">割安度閾値超え (${discountAlerts.length}銘柄)</h3>
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        <thead>
          <tr style="background:#f8f9fa;">
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#666;">銘柄</th>
            <th style="padding:8px 12px;text-align:right;font-size:12px;color:#666;">割安度</th>
            <th style="padding:8px 12px;text-align:right;font-size:12px;color:#666;">実質的PER</th>
          </tr>
        </thead>
        <tbody>${discountAlerts.map(stockRow).join('')}</tbody>
      </table>`
  }

  // カタリスト通知（ウォッチリスト銘柄）
  if (catalystLines.length > 0) {
    body += `
      <h3 style="font-size:14px;color:#111;margin-bottom:8px;">ウォッチリスト銘柄のカタリスト情報 (${catalystLines.length}件)</h3>
      <div style="margin-bottom:24px;border:1px solid #f0a000;border-radius:4px;padding:12px;background:#fffbeb;">
        <p style="font-size:11px;color:#856404;margin-bottom:8px;">
          以下は適時開示の事実のみです。投資の推奨・助言ではありません。
        </p>
        ${catalystLines.map((line) => `<p style="font-size:12px;color:#333;margin:4px 0;">${line}</p>`).join('')}
      </div>`
  }

  body += disclaimer + '</div>'
  return body
}
