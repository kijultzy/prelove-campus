const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { sendOtpEmail, buildOtpEmailContent } = require('../server/services/email');

describe('Google Apps Script HTTPS Webhook OTP Mailer', () => {
  const prevUrl = process.env.GAS_MAIL_WEBHOOK_URL;
  const prevSecret = process.env.GAS_MAIL_SECRET;
  const prevEnv = process.env.NODE_ENV;
  const prevAllow = process.env.ALLOW_DEV_OTP;
  let server;

  afterEach(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      server = null;
    }
    for (const [k, v] of [
      ['GAS_MAIL_WEBHOOK_URL', prevUrl],
      ['GAS_MAIL_SECRET', prevSecret],
      ['NODE_ENV', prevEnv],
      ['ALLOW_DEV_OTP', prevAllow],
    ]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it('builds branded Indonesian HTML and text email content for register & reset', () => {
    const reg = buildOtpEmailContent({ code: '482910', purpose: 'register' });
    assert.match(reg.subject, /Verifikasi Email Kampus/i);
    assert.match(reg.text, /482910/);
    assert.match(reg.html, /Prelove Campus/);
    assert.match(reg.html, /482910/);

    const rst = buildOtpEmailContent({ code: '993102', purpose: 'reset' });
    assert.match(rst.subject, /Reset Kata Sandi/i);
    assert.match(rst.html, /993102/);
  });

  it('delivers OTP via Google Apps Script HTTPS webhook including 302 redirect follow', async () => {
    let captured = null;
    server = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/exec') {
        let raw = '';
        req.on('data', (chunk) => { raw += chunk; });
        req.on('end', () => {
          captured = JSON.parse(raw);
          // Google Apps Script commonly responds to POST /exec with a 302 redirect to a GET echo URL
          res.writeHead(302, { Location: '/echo' });
          res.end();
        });
        return;
      }
      if (req.method === 'GET' && req.url === '/echo') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      res.writeHead(404).end();
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    process.env.NODE_ENV = 'production';
    process.env.ALLOW_DEV_OTP = 'false';
    process.env.GAS_MAIL_WEBHOOK_URL = `http://127.0.0.1:${port}/exec`;
    process.env.GAS_MAIL_SECRET = 'super-secret-gas-token-2026';

    const result = await sendOtpEmail({
      to: 'mahasiswa@student.telkomuniversity.ac.id',
      code: '731904',
      purpose: 'register',
    });

    assert.deepEqual(result, { sent: true, mode: 'gas' });
    assert.equal(result.devOtp, undefined);
    assert.equal(captured.secret, 'super-secret-gas-token-2026');
    assert.equal(captured.to, 'mahasiswa@student.telkomuniversity.ac.id');
    assert.match(captured.text, /731904/);
    assert.match(captured.html, /731904/);
  });

  it('fails cleanly (502) on unauthorized secret or HTML login page instead of silent success', async () => {
    let mode = 'unauthorized';
    server = http.createServer((_req, res) => {
      if (mode === 'unauthorized') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }));
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body>Sign in - Google Accounts</body></html>');
      }
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    process.env.GAS_MAIL_WEBHOOK_URL = `http://127.0.0.1:${port}/exec`;
    process.env.GAS_MAIL_SECRET = 'wrong-secret';

    await assert.rejects(
      () => sendOtpEmail({ to: 'a@telkomuniversity.ac.id', code: '123456', purpose: 'register' }),
      (err) => err.status === 502
    );

    mode = 'html';
    await assert.rejects(
      () => sendOtpEmail({ to: 'a@telkomuniversity.ac.id', code: '123456', purpose: 'register' }),
      (err) => err.status === 502
    );
  });
});
