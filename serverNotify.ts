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

  // 1. Try Direct Gmail SMTP (Free 500/day, full Google SPF/DKIM/DMARC, zero domain needed)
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

  // 2. Fallback: Try Brevo Free Tier (300 emails/day = 9,000/mo free)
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

  // 3. Fallback: Try Resend Free Tier (3,000 emails/mo, 100/day free)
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

export function buildOtpEmailHtml(params: {
  code: string;
  purpose: 'register' | 'reset-password';
}) {
  const heading =
    params.purpose === 'reset-password'
      ? 'Reset Your Belika Password'
      : 'Verify Your Belika Account';
  const subtitle =
    params.purpose === 'reset-password'
      ? 'Use the 6-digit verification code below to set a new password:'
      : 'Use the 6-digit verification code below to finish creating your Belika Store account:';
  return `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#F7F7F5;color:#111111;border:1px solid #E6E6E2;">
    <p style="margin:0 0 8px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#666664;">BELIKA STORE · ADDIS ABABA</p>
    <h2 style="margin:0 0 12px;font-size:20px;color:#111111;">${heading}</h2>
    <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#4A4A48;">${subtitle}</p>
    <div style="background:#FFFFFF;border:1px solid #DCDCD7;padding:16px;text-align:center;margin-bottom:18px;">
      <span style="font-size:28px;font-weight:700;letter-spacing:6px;color:#C83228;">${params.code}</span>
    </div>
    <p style="margin:0;font-size:12px;color:#666664;">This code expires in 10 minutes. If you did not request this, you can safely ignore this email.</p>
  </div>`;
}
