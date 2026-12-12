const nodemailer = require('nodemailer');
const { httpError } = require('./validators');

let cachedTransporter = null;

function hasSmtpConfig() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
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

async function sendOtpEmail({ to, code, purpose }) {
  const subject =
    purpose === 'reset'
      ? 'Kode Reset Kata Sandi — Prelove Campus'
      : 'Kode Verifikasi Email Kampus — Prelove Campus';
  const text =
    purpose === 'reset'
      ? `Kode OTP untuk reset kata sandi Prelove Campus Anda adalah: ${code}. Berlaku selama 10 menit.`
      : `Kode OTP verifikasi akun Prelove Campus Anda adalah: ${code}. Berlaku selama 10 menit.`;

  const transporter = getTransporter();
  if (transporter) {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'Prelove Campus <noreply@prelovecampus.id>',
      to,
      subject,
      text,
    });
    return { sent: true, mode: 'smtp' };
  }

  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_OTP !== 'true') {
    throw httpError(503, 'Layanan pengiriman email OTP belum dikonfigurasi di server produksi.');
  }

  console.log(`[Prelove Campus OTP | ${purpose}] ${to} -> ${code}`);
  return { sent: true, mode: 'dev', devOtp: code };
}

module.exports = { sendOtpEmail };
