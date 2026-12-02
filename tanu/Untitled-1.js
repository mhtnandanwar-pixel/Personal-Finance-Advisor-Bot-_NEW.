const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const CORE = path.join(ROOT, 'core', 'finance_core');
const PORT = Number(process.env.PORT || 3000);
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon' };

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function readBody(req, limit = 16_384) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      body += chunk;
      if (body.length > limit) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function runCore(json) {
  return new Promise((resolve, reject) => {
    const child = spawn(CORE, [], { stdio: ['pipe', 'pipe', 'pipe'], timeout: 2500 });
    let output = '';
    let errors = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
    child.on('error', reject);
    child.on('close', code => {
      if (code !== 0) {
        try { reject(Object.assign(new Error(JSON.parse(output).error), { status: 400 })); }
        catch { reject(Object.assign(new Error(errors || 'The C calculator could not process those figures.'), { status: 400 })); }
        return;
      }
      try { resolve(JSON.parse(output)); }
      catch { reject(new Error('The C calculator returned an invalid result.')); }
    });
    child.stdin.end(json);
  });
}

const indianNumber = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
function asRupees(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'not available';
  const formatted = `₹${indianNumber.format(Math.round(Math.abs(amount)))}`;
  return amount < 0 ? `-${formatted}` : formatted;
}

async function answerWithAI(question, summary) {
  const base = process.env.MANUS_API_URL;
  const key = process.env.MANUS_API_KEY;
  if (!base || !key) {
    const error = new Error('The AI advisor is not connected in this preview yet. Your budget calculations still work.');
    error.status = 503;
    throw error;
  }
  const formattedSummary = {
    monthlyIncome: asRupees(summary.income),
    monthlySpending: asRupees(summary.expenses),
    monthlyAmountRemaining: asRupees(summary.remaining),
    savingsRate: Number.isFinite(Number(summary.savingsRate)) ? `${Number(summary.savingsRate).toFixed(1)}%` : 'not available',
    yearlyPace: asRupees(summary.annualSurplus),
    savingsGoal: asRupees(summary.savingsGoal),
    currentSavings: asRupees(summary.currentSavings),
    goalProgress: Number.isFinite(Number(summary.goalProgress)) ? `${Number(summary.goalProgress).toFixed(1)}%` : 'not available'
  };
  const response = await fetch(`${base.replace(/\/$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(18_000),
    body: JSON.stringify({
      messages: [
        { role: 'system', content: 'You are Pennywise, a careful educational budgeting assistant. All amounts are Indian rupees, already formatted with the ₹ symbol and Indian digit grouping. If you mention an amount, copy it exactly from the summary; never recalculate, multiply, convert, round, or reinterpret any amount or percentage. Do not invent figures. Give practical, nonjudgmental budgeting explanations based only on the summary. Do not present yourself as a licensed or fiduciary professional. Do not recommend specific securities, trades, financial products, tax or legal actions. Do not ask for account numbers, passwords, or other sensitive identifiers. Keep replies concise and actionable, distinguish estimates from facts, and encourage a qualified professional for consequential decisions.' },
        { role: 'user', content: `These are the exact, user-entered INR estimates for one month. Copy all quoted amounts verbatim if you refer to them: ${JSON.stringify(formattedSummary)}\n\nQuestion: ${question}` }
      ],
      max_tokens: 350
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) {
    console.error('Advisor API returned an error:', response.status, data.error?.message || 'no detail');
    throw Object.assign(new Error('The advisor could not answer just now. Please try again shortly.'), { status: 502 });
  }
  const text = data.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) {
    throw Object.assign(new Error('The advisor returned no answer. Please try again.'), { status: 502 });
  }
  return text.trim();
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true });
  if (req.method === 'POST' && (url.pathname === '/api/summary' || url.pathname === '/api/advisor')) {
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw || '{}');
      if (url.pathname === '/api/summary') {
        const summary = await runCore(JSON.stringify(payload));
        return send(res, 200, summary);
      }
      const question = typeof payload.question === 'string' ? payload.question.trim().slice(0, 1000) : '';
      if (!question) return send(res, 400, { error: 'Type a question first.' });
      const summary = payload.summary && typeof payload.summary === 'object' ? payload.summary : {};
      const reply = await answerWithAI(question, summary);
      return send(res, 200, { reply });
    } catch (error) {
      return send(res, error.status || (error instanceof SyntaxError ? 400 : 500), { error: error.message || 'Something went wrong.' });
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed.' });

  const pathname = decodeURIComponent(url.pathname);
  const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(PUBLIC, requested);
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'Forbidden.' });
  fs.readFile(file, (error, contents) => {
    if (error) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : contents);
  });
}

http.createServer((req, res) => { handle(req, res).catch(() => send(res, 500, { error: 'Internal server error.' })); })
  .listen(PORT, '0.0.0.0', () => console.log(`Pennywise listening on ${PORT}`));
