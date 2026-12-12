const nodemailer = require('nodemailer');
const { httpError } = require('./validators');

let cachedTransporter = null;

function hasSmtpConfig() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function hasGasWebhookConfig() {
  return Boolean(process.env.GAS_MAIL_WEBHOOK_URL && process.env.GAS_MAIL_WEBHOOK_URL.trim());
}

function getTransporter() {
  if (!hasSmtpConfig()) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return cachedTransporter;
}

function buildOtpEmailContent({ code, purpose }) {
  const isReset = purpose === 'reset';
  const subject = isReset
    ? 'Kode Reset Kata Sandi — Prelove Campus'
    : 'Kode Verifikasi Email Kampus — Prelove Campus';
  const heading = isReset ? 'Reset Kata Sandi' : 'Verifikasi Email Kampus';
  const intro = isReset
    ? 'Kami menerima permintaan untuk mengatur ulang kata sandi akun Prelove Campus Anda. Gunakan kode OTP 6 digit di bawah ini:'
    : 'Terima kasih telah mendaftar di Prelove Campus! Masukkan kode OTP 6 digit di bawah ini untuk memverifikasi email kampus Anda:';

  const text = isReset
    ? `Kode OTP untuk reset kata sandi Prelove Campus Anda adalah: ${code}. Berlaku selama 10 menit. Jangan bagikan kode ini kepada siapapun.`
    : `Kode OTP verifikasi akun Prelove Campus Anda adalah: ${code}. Berlaku selama 10 menit. Jangan bagikan kode ini kepada siapapun.`;

  const html = `
<!doctype html>
<html lang="id">
<body style="margin:0;padding:24px;background:#FAF8F3;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#1D2420;">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #E6E2D6;border-radius:16px;overflow:hidden;">
    <div style="background:#1F6F4A;padding:20px 24px;color:#FFFFFF;">
      <div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;">Prelove Campus</div>
      <div style="font-size:13px;opacity:.9;margin-top:4px;">Marketplace Barang Preloved Mahasiswa</div>
    </div>
    <div style="padding:24px;">
      <h2 style="margin:0 0 10px;font-size:20px;color:#1D2420;">${heading}</h2>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#66706A;">${intro}</p>
      <div style="background:#E7F2EC;border:1.5px dashed #1F6F4A;border-radius:12px;padding:18px;text-align:center;margin:0 0 20px;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:#1F6F4A;font-weight:700;margin-bottom:6px;">Kode OTP Anda</div>
        <div style="font-size:28px;font-weight:800;letter-spacing:8px;color:#1F6F4A;">${code}</div>
      </div>
      <p style="margin:0 0 8px;font-size:13px;color:#66706A;">Kode ini berlaku selama <strong>10 menit</strong>.</p>
      <p style="margin:0;font-size:12px;color:#C2412D;">Jangan bagikan kode ini kepada siapapun termasuk pihak yang mengaku admin.</p>
    </div>
    <div style="background:#F3F1EA;padding:14px 24px;font-size:12px;color:#66706A;border-top:1px solid #E6E2D6;">
      Email ini dikirim otomatis oleh sistem Prelove Campus. Abaikan jika Anda tidak merasa melakukan permintaan ini.
    </div>
  </div>
</body>
</html>`.trim();

  return { subject, text, html };
}

async function sendViaGasWebhook({ to, subject, text, html }) {
  const url = String(process.env.GAS_MAIL_WEBHOOK_URL || '').trim();
  const secret = String(process.env.GAS_MAIL_SECRET || '').trim();

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, to, subject, text, html }),
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    console.error('[Prelove Campus GAS Mail] Network error:', err.message);
    throw httpError(502, 'Gagal mengirim email OTP melalui layanan email. Periksa konfigurasi Google Apps Script.');
  }

  const rawText = await res.text();
  let data = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = null;
  }

  if (!res.ok || !data || data.ok !== true) {
    const contentType = res.headers.get('content-type') || '';
    if (!data && contentType.includes('text/html')) {
      console.error('[Prelove Campus GAS Mail] Received HTML login/error page instead of JSON (pastikan akses Web App diset "Anyone").');
    } else {
      console.error('[Prelove Campus GAS Mail] Failure:', res.status, data?.error || rawText.slice(0, 160));
    }
    throw httpError(502, 'Gagal mengirim email OTP melalui layanan email. Periksa konfigurasi Google Apps Script.');
  }

  return { sent: true, mode: 'gas' };
}

async function sendOtpEmail({ to, code, purpose }) {
  const { subject, text, html } = buildOtpEmailContent({ code, purpose });

  if (hasGasWebhookConfig()) {
    return sendViaGasWebhook({ to, subject, text, html });
  }

  const transporter = getTransporter();
  if (transporter) {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'Prelove Campus <noreply@prelovecampus.id>',
      to,
      subject,
      text,
      html,
    });
    return { sent: true, mode: 'smtp' };
  }

  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_OTP !== 'true') {
    throw httpError(503, 'Layanan pengiriman email OTP belum dikonfigurasi di server produksi.');
  }

  console.log(`[Prelove Campus OTP | ${purpose}] ${to} -> ${code}`);
  return { sent: true, mode: 'dev', devOtp: code };
}

module.exports = { sendOtpEmail, buildOtpEmailContent };
