import nodemailer, { type Transporter } from 'nodemailer';

export type EmailSendResult = {
  sent: boolean;
  provider?: 'gmail' | 'brevo' | 'resend';
  demoMode: boolean;
};

let cachedGmailKey = '';
let cachedGmailTransporter: Transporter | null = null;

function getGmailTransporter(): { transporter: Transporter; user: string } | null {
  const user = (process.env.GMAIL_SMTP_USER || process.env.BELIKA_FROM_EMAIL || '').trim();
  const appPassword = (process.env.GMAIL_SMTP_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  if (!user || !user.includes('@') || !appPassword) {
    return null;
  }
  const cacheKey = `${user}:${appPassword}`;
  if (!cachedGmailTransporter || cachedGmailKey !== cacheKey) {
    cachedGmailKey = cacheKey;
    cachedGmailTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user,
        pass: appPassword,
      },
    });
  }
  return { transporter: cachedGmailTransporter, user };
}

export function hasFreeEmailProviderConfigured(): boolean {
  return Boolean(
    getGmailTransporter() ||
      process.env.BREVO_API_KEY?.trim() ||
      process.env.RESEND_API_KEY?.trim(),
  );
}

export async function sendFreeTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<EmailSendResult> {
  const toEmail = params.to.trim();
  if (!toEmail || !toEmail.includes('@')) {
    return { sent: false, demoMode: !hasFreeEmailProviderConfigured() };
  }

  // 1. Direct Gmail SMTP
  const gmail = getGmailTransporter();
  if (gmail) {
    try {
      await gmail.transporter.sendMail({
        from: `"Belika Online Store" <${gmail.user}>`,
        to: toEmail,
        subject: params.subject,
        html: params.html,
      });
      return { sent: true, provider: 'gmail', demoMode: false };
    } catch (err) {
      console.warn('Gmail SMTP error:', err);
    }
  }

  const fromEmail =
    process.env.BELIKA_FROM_EMAIL?.trim() || 'onboarding@resend.dev';

  // 2. Fallback: Brevo
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    try {
      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': brevoKey,
        },
        body: JSON.stringify({
          sender: {
            name: 'Belika Store',
            email: process.env.BELIKA_FROM_EMAIL?.trim() || 'no-reply@belikastore.com',
          },
          to: [{ email: toEmail }],
          subject: params.subject,
          htmlContent: params.html,
        }),
      });
      if (brevoRes.ok) {
        return { sent: true, provider: 'brevo', demoMode: false };
      }
      console.warn('Brevo email failed with status:', brevoRes.status);
    } catch (err) {
      console.warn('Brevo email error:', err);
    }
  }

  // 3. Fallback: Resend
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: `Belika Store <${fromEmail}>`,
          to: [toEmail],
          subject: params.subject,
          html: params.html,
        }),
      });
      if (resendRes.ok) {
        return { sent: true, provider: 'resend', demoMode: false };
      }
      console.warn('Resend email failed with status:', resendRes.status);
    } catch (err) {
      console.warn('Resend email error:', err);
    }
  }

  return { sent: false, demoMode: !hasFreeEmailProviderConfigured() };
}

export async function sendFreeExpoPushNotification(params: {
  expoPushToken?: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<boolean> {
  const token = params.expoPushToken?.trim();
  if (!token || !token.startsWith('ExponentPushToken[')) {
    return false;
  }
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: token,
        sound: 'default',
        title: params.title,
        body: params.body,
        data: params.data ?? {},
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function escapeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function sendFreeTelegramAlert(params: {
  heading: string;
  lines: string[];
}): Promise<boolean> {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) {
    return false;
  }

  const text = [
    `<b>${escapeTelegramHtml(params.heading)}</b>`,
    ...params.lines.map((line) => escapeTelegramHtml(line)),
  ].join('\n');

  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function buildBoutiqueEmailHtml(params: {
  eyebrow?: string;
  heading: string;
  bodyHtml: string;
  footerNote?: string;
}) {
  return `<div style="font-family:'Plus Jakarta Sans',Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:28px;background:#F7F5F0;color:#0B0B0A;border:1px solid #E3DFD8;">
    <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:2.4px;text-transform:uppercase;color:#C5A059;">${params.eyebrow || 'BELIKA BOUTIQUE · ADDIS ABABA'}</p>
    <h2 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;color:#0B0B0A;">${params.heading}</h2>
    <div style="font-size:14px;line-height:1.6;color:#57534E;">${params.bodyHtml}</div>
    ${params.footerNote ? `<p style="margin:20px 0 0;padding-top:16px;border-top:1px solid #E3DFD8;font-size:12px;color:#57534E;">${params.footerNote}</p>` : ''}
  </div>`;
}

export function buildOtpEmailHtml(params: {
  code: string;
  purpose: 'register' | 'reset-password' | 'owner-verify-email';
}) {
  const heading =
    params.purpose === 'reset-password'
      ? 'Reset Your Belika Password'
      : params.purpose === 'owner-verify-email'
        ? 'Verify Your Belika Owner Email'
        : 'Verify Your Belika Account';
  const subtitle =
    params.purpose === 'reset-password'
      ? 'Use the 6-digit verification code below to set a new password:'
      : params.purpose === 'owner-verify-email'
        ? 'Use the 6-digit verification code below to confirm your Belika Store Owner email address:'
        : 'Use the 6-digit verification code below to finish creating your Belika Store account:';
  const expiryText =
    params.purpose === 'owner-verify-email'
      ? 'This code expires in 15 minutes. If you did not request this, you can safely ignore this email.'
      : 'This code expires in 10 minutes. If you did not request this, you can safely ignore this email.';
  return buildBoutiqueEmailHtml({
    heading,
    bodyHtml: `
      <p style="margin:0 0 18px;">${subtitle}</p>
      <div style="background:#FFFFFF;border:1px solid #E3DFD8;padding:18px;text-align:center;margin-bottom:8px;">
        <span style="font-size:30px;font-weight:700;letter-spacing:7px;color:#0B0B0A;">${params.code}</span>
      </div>
    `,
    footerNote: expiryText,
  });
}
