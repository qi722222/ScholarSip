/**
 * Email notifications via Resend.
 *
 * All functions return `false` (no-op) when RESEND_API_KEY is not configured,
 * so the cron job works fine without email being set up.
 *
 * Install the SDK:  pnpm --filter web add resend
 */

import type { RecommendationFull } from './recommendations'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
const EMAIL_FROM = process.env.EMAIL_FROM ?? 'ScholarSip <noreply@papertrail.app>'

// ─── Public API ───────────────────────────────────────────────────────────────

interface SendRecommendationEmailParams {
  to: string
  userName?: string
  recommendations: RecommendationFull[]
}

/**
 * Send the daily recommendation digest email.
 * Returns true if the email was accepted by Resend, false otherwise.
 */
export async function sendRecommendationEmail({
  to,
  userName,
  recommendations,
}: SendRecommendationEmailParams): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false
  if (!to) return false

  const { Resend } = await import('resend')
  const resend = new Resend(process.env.RESEND_API_KEY)

  const subject = `📚 ScholarSip · 今日推荐已就绪（${recommendations.length} 篇）`
  const html = buildEmailHtml({ userName, recommendations })

  const { error } = await resend.emails.send({
    from: EMAIL_FROM,
    to,
    subject,
    html,
  })

  if (error) {
    console.error('[email] Resend error:', error)
    return false
  }

  return true
}

// ─── HTML builder ─────────────────────────────────────────────────────────────

function buildEmailHtml({
  userName,
  recommendations,
}: {
  userName?: string
  recommendations: RecommendationFull[]
}): string {
  const greeting = userName ? `你好，${userName}` : '你好'
  const recUrl = `${APP_URL}/recommend`

  const paperItems = recommendations
    .map((rec: RecommendationFull) => {
      const { paper, topic } = rec
      const authors = (paper.authors as string[]).slice(0, 3).join(', ') +
        ((paper.authors as string[]).length > 3 ? ' 等' : '')
      const abstract =
        paper.abstract.length > 200 ? paper.abstract.slice(0, 200) + '…' : paper.abstract
      const scorePercent = Math.round(rec.score * 100)
      const year = paper.publishedAt
        ? new Date(paper.publishedAt).getFullYear()
        : null

      return `
        <tr>
          <td style="padding: 16px 0; border-bottom: 1px solid #f0f0f0;">
            <div style="margin-bottom: 4px;">
              <span style="
                display: inline-block;
                background: #f1f5f9;
                color: #475569;
                font-size: 11px;
                font-family: monospace;
                padding: 2px 8px;
                border-radius: 9999px;
                margin-right: 6px;
              ">${escHtml(topic.arxivCategory)}</span>
              <span style="color: #64748b; font-size: 12px;">${escHtml(topic.name)}</span>
              ${year ? `<span style="color: #94a3b8; font-size: 12px; margin-left: 8px;">${year}</span>` : ''}
              <span style="color: #94a3b8; font-size: 12px; margin-left: 8px;">相关度 ${scorePercent}%</span>
            </div>
            <a href="${escHtml(paper.url)}" style="
              color: #0f172a;
              font-size: 15px;
              font-weight: 600;
              text-decoration: none;
              line-height: 1.4;
            ">${escHtml(paper.title)}</a>
            ${authors ? `<p style="margin: 4px 0 6px; color: #64748b; font-size: 13px;">${escHtml(authors)}</p>` : ''}
            <p style="margin: 0; color: #475569; font-size: 13px; line-height: 1.6;">${escHtml(abstract)}</p>
          </td>
        </tr>
      `
    })
    .join('')

  return `<!DOCTYPE html>
<html lang="zh">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ScholarSip 今日推荐</title>
</head>
<body style="margin: 0; padding: 0; background: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background: #f8fafc; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">

          <!-- Header -->
          <tr>
            <td style="background: #0f172a; padding: 24px 32px; border-radius: 12px 12px 0 0;">
              <p style="margin: 0; color: #fff; font-size: 20px; font-weight: 700; letter-spacing: -0.3px;">
                📚 ScholarSip
              </p>
              <p style="margin: 4px 0 0; color: #94a3b8; font-size: 13px;">每日论文推荐</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background: #ffffff; padding: 28px 32px; border-radius: 0 0 12px 12px;">
              <p style="margin: 0 0 4px; font-size: 16px; font-weight: 600; color: #0f172a;">${escHtml(greeting)}</p>
              <p style="margin: 0 0 24px; font-size: 14px; color: #475569; line-height: 1.6;">
                今日为你在 ${recommendations.length} 个关注领域各推荐了 1 篇最新论文，快来看看吧。
              </p>

              <!-- Paper list -->
              <table width="100%" cellpadding="0" cellspacing="0">
                ${paperItems}
              </table>

              <!-- CTA -->
              <div style="text-align: center; margin-top: 28px;">
                <a href="${recUrl}" style="
                  display: inline-block;
                  background: #0f172a;
                  color: #ffffff;
                  text-decoration: none;
                  padding: 12px 28px;
                  border-radius: 8px;
                  font-size: 14px;
                  font-weight: 600;
                ">查看今日推荐 →</a>
              </div>

              <!-- Footer -->
              <p style="margin: 28px 0 0; color: #94a3b8; font-size: 12px; text-align: center; border-top: 1px solid #f1f5f9; padding-top: 20px;">
                你收到这封邮件是因为你在 ScholarSip 中设置了关注领域。<br />
                如需退订，请前往 <a href="${APP_URL}/settings/topics" style="color: #64748b;">设置 → 关注领域</a> 删除所有领域。
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
