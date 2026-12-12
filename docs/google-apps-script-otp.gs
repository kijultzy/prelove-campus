/**
 * Google Apps Script — Pengirim Email OTP Gratis via Gmail (HTTPS Webhook)
 *
 * Cara pakai (sekitar 2 menit):
 * 1. Buka https://script.google.com -> klik "New project"
 * 2. Hapus kode bawaan, lalu tempel seluruh kode di file ini.
 * 3. Ubah nilai SECRET_TOKEN di bawah menjadi token acak panjang (minimal 24 karakter).
 * 4. Klik "Deploy" -> "New deployment" -> ikon roda gigi (Select type) -> "Web app".
 *    - Description: Prelove Campus OTP Mailer
 *    - Execute as: Me (akun Gmail kamu)
 *    - Who has access: Anyone   <-- WAJIB pilih "Anyone" (bukan "Only myself")!
 * 5. Klik "Deploy" -> klik "Authorize access" -> izinkan akses Gmail ("Advanced" -> "Go to ... (unsafe)" jika muncul peringatan unverified app).
 * 6. Salin "Web app URL" (berakhiran /exec) lalu masukkan ke Environment Variables Render:
 *    - GAS_MAIL_WEBHOOK_URL = <Web app URL tersebut>
 *    - GAS_MAIL_SECRET      = <SECRET_TOKEN yang sama persis>
 *    - ALLOW_DEV_OTP        = false  (agar kode OTP tidak ditampilkan di layar web)
 */

const SECRET_TOKEN = 'GANTI_DENGAN_TOKEN_RAHASIA_MIN_24_KARAKTER';

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonOut({ ok: true, service: 'prelove-campus-otp-mailer' });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    if (!SECRET_TOKEN || SECRET_TOKEN === 'GANTI_DENGAN_TOKEN_RAHASIA_MIN_24_KARAKTER') {
      return jsonOut({ ok: false, error: 'SECRET_TOKEN belum diganti di Apps Script.' });
    }
    if (!data.secret || data.secret !== SECRET_TOKEN) {
      return jsonOut({ ok: false, error: 'Unauthorized' });
    }
    if (!data.to || !data.subject || !data.text) {
      return jsonOut({ ok: false, error: 'Payload tidak lengkap (wajib to, subject, text).' });
    }

    MailApp.sendEmail({
      to: String(data.to).trim(),
      subject: String(data.subject),
      body: String(data.text),
      htmlBody: data.html ? String(data.html) : undefined,
      name: 'Prelove Campus',
    });

    return jsonOut({ ok: true });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
