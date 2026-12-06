// Demo talebi formu: bilgileri e-posta ile info@serenus.com.tr adresine iletir (Resend).
// Veritabanına kayıt yapılmaz. Vercel ortam değişkeni: RESEND_API_KEY
const ALLOWED = ['https://serenus.com.tr', 'https://www.serenus.com.tr'];
const hits = new Map(); // IP başına basit hız sınırı (en iyi çaba)

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const one = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
const multi = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]+/g, ' ').trim().slice(0, n);

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { ok: false });
  const origin = req.headers.origin;
  if (origin && !ALLOWED.includes(origin) && !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin)) return send(res, 403, { ok: false });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  if (b.web) return send(res, 200, { ok: true }); // bot tuzağı: sessizce kabul et, gönderme

  const ip = String((req.headers['x-forwarded-for'] || '').split(',')[0] || 'x').trim();
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (list.length >= 5) return send(res, 429, { ok: false });
  list.push(now); hits.set(ip, list);

  const d = {
    ad: one(b.ad, 80), tel: one(b.tel, 30), merkez: one(b.merkez, 120),
    uzman: one(b.uzman, 20), yontem: one(b.yontem, 40), not: multi(b.not, 1000),
  };
  if (!d.ad || !d.merkez || d.tel.replace(/\D/g, '').length < 7) return send(res, 400, { ok: false });

  const key = process.env.RESEND_API_KEY;
  if (!key) return send(res, 503, { ok: false });

  const rows = [['Ad soyad', d.ad], ['Telefon', d.tel], ['Merkez', d.merkez], ['Uzman sayısı', d.uzman], ['Şu anki yöntem', d.yontem], ['Not', d.not || '-']];
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#0B2A3F"><h2 style="margin:0 0 12px">Yeni demo talebi</h2><table cellpadding="6" style="border-collapse:collapse">'
    + rows.map(([k, v]) => `<tr><td style="color:#4A6574;vertical-align:top">${esc(k)}</td><td><b>${esc(v).replace(/\n/g, '<br>')}</b></td></tr>`).join('')
    + '</table><p style="color:#4A6574;font-size:13px;margin-top:18px">serenus.com.tr demo formundan gönderildi.</p></div>';
  const text = 'Yeni demo talebi\n\n' + rows.map(([k, v]) => `${k}: ${v}`).join('\n');

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Serenus <noreply@serenus.com.tr>', to: ['info@serenus.com.tr'], subject: 'Demo talebi: ' + d.merkez, html, text }),
    });
    if (!r.ok) return send(res, 502, { ok: false });
    return send(res, 200, { ok: true });
  } catch (e) {
    return send(res, 502, { ok: false });
  }
};
