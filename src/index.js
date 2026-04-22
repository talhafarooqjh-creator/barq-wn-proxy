'use strict';
const express = require('express');
const puppeteer = require('puppeteer');
const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3001;
const AUTH_KEY = process.env.AUTH_KEY || 'barq-secret-2026';

// ── WN Accounts ───────────────────────────────────────────────────────────────
const WN_ACCOUNTS = [
  { email: 'telcopanel@gmail.com',     pass: '12332155' },
  { email: 'azharkamran237@gmail.com', pass: '12332155' },
  { email: 'noyanbaby805@gmail.com',   pass: '12332155' },
  { email: 'testerthree555@gmail.com', pass: '12332155' },
  { email: 'testernew683@gmail.com',   pass: '12332155' },
  { email: 'haiindm0@gmail.com',       pass: '12332155' },
  { email: 'newclaud910@gmail.com',    pass: '12332155' },
  { email: 'h09529097@gmail.com',      pass: '12332155' }
];

// ── Session store ─────────────────────────────────────────────────────────────
// { email: { cookie, browser, page, lastLogin, busy } }
const sessions = {};
let browser = null;

// ── Browser init ──────────────────────────────────────────────────────────────
async function getBrowser() {
  if (browser && browser.isConnected()) return browser;
  browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
           '--disable-gpu', '--no-zygote', '--single-process']
  });
  return browser;
}

// ── Login to WN account ───────────────────────────────────────────────────────
async function loginAccount(email, pass) {
  console.log('[WN] Logging in:', email);
  const b = await getBrowser();
  const page = await b.newPage();
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0');

  try {
    await page.goto('https://whitenoise.one/user/login', { waitUntil: 'networkidle2', timeout: 30000 });
    await page.type('input[name="email"]', email, { delay: 50 });
    await page.type('input[name="password"]', pass, { delay: 50 });
    await Promise.all([
      page.click('button[type="submit"]'),
      page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 })
    ]);

    const cookies = await page.cookies();
    const appsid = cookies.find(c => c.name === 'APPSID');
    if (!appsid) throw new Error('Login failed — no APPSID cookie');

    const cookieStr = `APPSID=${appsid.value}; TZ=-300,0; TZM=Asia/Karachi`;
    sessions[email] = {
      cookie: cookieStr,
      lastLogin: Date.now(),
      page,
      valid: true
    };
    console.log('[WN] Login OK:', email, '→', cookieStr.slice(0, 40));
    return cookieStr;
  } catch(e) {
    await page.close().catch(()=>{});
    console.error('[WN] Login error:', email, e.message);
    sessions[email] = { cookie: null, lastLogin: Date.now(), valid: false };
    return null;
  }
}

// ── Get valid cookie for email ────────────────────────────────────────────────
async function getCookie(email) {
  const sess = sessions[email];
  const TTL = 45 * 60 * 1000; // 45 min
  if (sess && sess.valid && sess.cookie && (Date.now() - sess.lastLogin) < TTL) {
    return sess.cookie;
  }
  const acc = WN_ACCOUNTS.find(a => a.email === email);
  if (!acc) return null;
  return await loginAccount(acc.email, acc.pass);
}

// ── Auth middleware ───────────────────────────────────────────────────────────
function authCheck(req, res, next) {
  const key = req.headers['x-auth-key'];
  if (key !== AUTH_KEY) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /cookie?email=xxx — get cookie for account
app.get('/cookie', authCheck, async (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: 'email required' });
  const cookie = await getCookie(email);
  if (!cookie) return res.status(503).json({ error: 'Login failed for ' + email });
  res.json({ cookie, email });
});

// GET /cookies — get all valid cookies
app.get('/cookies', authCheck, async (req, res) => {
  const result = {};
  for (const acc of WN_ACCOUNTS) {
    const cookie = await getCookie(acc.email);
    result[acc.email] = cookie || null;
  }
  res.json(result);
});

// POST /lookup — proxy WN SMS lookup
app.post('/lookup', authCheck, async (req, res) => {
  const { email, path } = req.body;
  if (!email || !path) return res.status(400).json({ error: 'email and path required' });
  try {
    const cookie = await getCookie(email);
    if (!cookie) return res.status(503).json({ error: 'No valid session for ' + email });

    const url = 'https://whitenoise.one' + path;
    const resp = await fetch(url, {
      headers: {
        'Cookie': cookie,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0',
        'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'
      }
    });
    const body = await resp.text();

    // Cookie expired — re-login
    if (resp.status === 444 || body.includes('name="password"')) {
      sessions[email] = { cookie: null, lastLogin: 0, valid: false };
      return res.status(503).json({ error: 'Cookie expired — re-login needed', retry: true });
    }

    res.json({ status: resp.status, body });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /status — health check
app.get('/status', (req, res) => {
  const status = WN_ACCOUNTS.map(acc => ({
    email: acc.email,
    valid: sessions[acc.email]?.valid || false,
    lastLogin: sessions[acc.email]?.lastLogin || null,
    age: sessions[acc.email]?.lastLogin
      ? Math.round((Date.now() - sessions[acc.email].lastLogin) / 60000) + 'm ago'
      : 'never'
  }));
  res.json({ status, total: WN_ACCOUNTS.length });
});

// ── Auto refresh sessions every 40 min ───────────────────────────────────────
async function refreshAll() {
  console.log('[REFRESH] Refreshing all sessions...');
  for (const acc of WN_ACCOUNTS) {
    await loginAccount(acc.email, acc.pass);
    await new Promise(r => setTimeout(r, 5000)); // 5s between logins
  }
  console.log('[REFRESH] Done');
}

// Start server
app.listen(PORT, async () => {
  console.log(`[WN Proxy] Running on port ${PORT}`);
  // Initial login for all accounts
  setTimeout(refreshAll, 2000);
  // Refresh every 40 min
  setInterval(refreshAll, 40 * 60 * 1000);
});
