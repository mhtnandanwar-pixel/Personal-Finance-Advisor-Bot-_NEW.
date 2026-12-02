const form = document.querySelector('#budget-form');
const chatForm = document.querySelector('#chat-form');
const chatInput = document.querySelector('#chat-input');
const chatMessages = document.querySelector('#chat-messages');
const sendButton = document.querySelector('#send-button');
const toast = document.querySelector('#toast');
const money = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const spendCategories = [
  { key: 'housing', label: 'Home & rent', color: '#52745b' },
  { key: 'food', label: 'Food & groceries', color: '#c98a63' },
  { key: 'transport', label: 'Transport', color: '#d3b866' },
  { key: 'utilities', label: 'Bills & utilities', color: '#91a994' },
  { key: 'debt', label: 'Debt payments', color: '#ad715e' },
  { key: 'lifestyle', label: 'Lifestyle & other', color: '#bec6a1' }
];
let latestSummary = null;
let calcTimer;
let toastTimer;

const formatMoney = value => `₹ ${money.format(Math.round(Number(value) || 0))}`;

function readBudget() {
  const values = Object.fromEntries(new FormData(form).entries());
  const numeric = {};
  for (const [key, value] of Object.entries(values)) {
    const parsed = value === '' ? 0 : Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error('Use zero or a positive amount for each budget figure.');
    numeric[key] = parsed;
  }
  if (!numeric.income) throw new Error('Add a monthly take-home income above zero.');
  return numeric;
}

function setText(selector, value) { document.querySelector(selector).textContent = value; }

async function updateSummary() {
  let budget;
  try { budget = readBudget(); }
  catch (error) { showToast(error.message); return; }
  try {
    const response = await fetch('/api/summary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(budget) });
    const summary = await response.json();
    if (!response.ok) throw new Error(summary.error || 'Could not update this estimate.');
    latestSummary = summary;
    renderSummary(summary);
  } catch (error) {
    showToast(error.message || 'The budget calculator is unavailable.');
  }
}

function renderSummary(s) {
  setText('#remaining-total', formatMoney(s.remaining));
  setText('#income-total', formatMoney(s.income));
  setText('#expense-total', formatMoney(s.expenses));
  setText('#donut-total', formatMoney(s.expenses));
  setText('#yearly-pace', formatMoney(s.annualSurplus));
  const rate = Math.round(s.savingsRate);
  setText('#savings-rate', `${rate}%`);
  setText('#rate-status', s.remaining < 0 ? 'Over budget' : rate >= 20 ? 'On a steady path' : rate > 0 ? 'Room to grow' : 'At the edge');
  document.querySelector('#rate-meter').style.width = `${Math.min(100, Math.max(0, rate))}%`;
  const remaining = document.querySelector('#remaining-total');
  remaining.classList.toggle('negative', s.remaining < 0);
  const note = s.remaining < 0
    ? `${formatMoney(Math.abs(s.remaining))} more is listed than comes in this month.`
    : s.remaining > 0 ? `${formatMoney(s.remaining)} is left after the spending listed here.` : 'The figures entered balance this month.';
  setText('#balance-note', note);

  const goalRate = Math.round(s.goalProgress);
  setText('#goal-progress-label', `${goalRate}%`);
  setText('#goal-caption', s.savingsGoal ? `${formatMoney(s.currentSavings)} of ${formatMoney(s.savingsGoal)}` : 'Enter your goal below');
  setText('#goal-saved', `${formatMoney(s.currentSavings)} saved`);
  setText('#goal-total', `of ${formatMoney(s.savingsGoal)}`);
  document.querySelector('#goal-arc').style.setProperty('--progress', `${goalRate}%`);
  document.querySelector('#goal-bar').style.width = `${goalRate}%`;

  let running = 0;
  const total = Math.max(0, s.expenses);
  const slices = spendCategories.map(item => {
    const amount = Math.max(0, Number(form.elements[item.key].value) || 0);
    const start = running;
    running += total ? amount / total * 100 : 0;
    return { ...item, amount, start, end: running };
  });
  const gradient = slices.map(item => `${item.color} ${item.start}% ${item.end}%`).join(', ');
  document.querySelector('#spending-donut').style.background = total ? `conic-gradient(${gradient})` : '#ebe8df';
  document.querySelector('#spending-legend').innerHTML = slices.map(item => `<div class="legend-row"><span class="legend-dot" style="--dot:${item.color}"></span><span class="legend-name">${item.label}</span><strong>${formatMoney(item.amount)}</strong></div>`).join('');
  const largest = [...slices].sort((a, b) => b.amount - a.amount)[0];
  setText('#spending-insight', total > 0 && largest.amount > 0 ? `${largest.label} is your largest listed category at ${Math.round(largest.amount / total * 100)}% of spending.` : 'Add spending figures to see your monthly mix.');
}

function pdfEscape(value) {
  return String(value).replace(/[^\x20-\x7e]/g, '?').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function makePdf(lines) {
  let y = 748;
  const content = lines.map(line => {
    const command = `BT /F1 ${line.size || 10} Tf 52 ${y} Td (${pdfEscape(line.text)}) Tj ET\n`;
    y -= line.gap || 20;
    return command;
  }).join('');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}endstream`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach(offset => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

function wrapPdf(text, maxLength = 88) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';
  words.forEach(word => {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxLength && current) { lines.push(current); current = word; }
    else current = candidate;
  });
  if (current) lines.push(current);
  return lines;
}

async function exportBudgetPdf() {
  const button = document.querySelector('#export-pdf');
  button.disabled = true;
  try {
    const budget = readBudget();
    const response = await fetch('/api/summary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(budget) });
    const summary = await response.json();
    if (!response.ok) throw new Error(summary.error || 'Could not prepare your budget report.');
    latestSummary = summary;
    renderSummary(summary);
    const asINR = value => `INR ${money.format(Math.round(Number(value) || 0))}`;
    const report = [
      { text: 'Pennywise | Monthly Budget Report', size: 20, gap: 30 },
      { text: `Generated ${new Date().toLocaleDateString('en-IN')} | Currency: Indian rupees (INR)`, size: 9, gap: 28 },
      { text: 'MONTHLY SNAPSHOT', size: 13, gap: 22 },
      { text: `Take-home income: ${asINR(summary.income)}` },
      { text: `Total listed spending: ${asINR(summary.expenses)}` },
      { text: `Amount remaining: ${asINR(summary.remaining)}` },
      { text: `Savings rate: ${Number(summary.savingsRate).toFixed(1)}%` },
      { text: `Yearly pace if this month repeats: ${asINR(summary.annualSurplus)}`, gap: 26 },
      { text: 'SAVINGS GOAL', size: 13, gap: 22 },
      { text: `Current savings: ${asINR(summary.currentSavings)}` },
      { text: `Goal amount: ${asINR(summary.savingsGoal)}` },
      { text: `Goal progress: ${Number(summary.goalProgress).toFixed(1)}%`, gap: 26 },
      { text: 'SPENDING BREAKDOWN', size: 13, gap: 22 },
      ...spendCategories.map(category => ({ text: `${category.label}: ${asINR(budget[category.key])}` })),
      { text: '', gap: 12 },
      ...wrapPdf('Estimates are based only on figures entered and are not regulated financial, investment, tax, or legal advice.'),
      ...wrapPdf('Yearly pace assumes the same monthly surplus repeats for 12 months. This PDF is generated in your browser and is not uploaded to a PDF service.')
    ];
    const blob = makePdf(report);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pennywise-monthly-budget-${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    showToast(error.message || 'Could not export the PDF report.');
  } finally {
    button.disabled = false;
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3600);
}

function addMessage(text, role, timeLabel) {
  const row = document.createElement('div');
  row.className = `message ${role === 'user' ? 'user-message' : 'assistant-message'}`;
  if (role !== 'user') {
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    const image = document.createElement('img');
    image.src = '/leaf.svg'; image.alt = '';
    avatar.append(image); row.append(avatar);
  }
  const bubble = document.createElement('div'); bubble.className = 'bubble';
  const p = document.createElement('p'); p.textContent = text; bubble.append(p);
  if (timeLabel) { const small = document.createElement('span'); small.className = 'message-time'; small.textContent = timeLabel; bubble.append(small); }
  row.append(bubble); chatMessages.append(row); chatMessages.scrollTop = chatMessages.scrollHeight;
  return row;
}

async function askPenny(question) {
  if (sendButton.disabled) return;
  sendButton.disabled = true;
  addMessage(question, 'user');
  const thinking = addMessage('Taking a thoughtful look at your budget…', 'assistant', 'PENNY IS THINKING');
  thinking.classList.add('thinking-message');
  try {
    if (!latestSummary) await updateSummary();
    const response = await fetch('/api/advisor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, summary: latestSummary }) });
    const result = await response.json();
    thinking.remove();
    if (!response.ok) throw new Error(result.error || 'Penny could not reply right now.');
    addMessage(result.reply, 'assistant', 'GENERAL EDUCATIONAL GUIDANCE');
  } catch (error) {
    thinking.remove();
    addMessage(error.message || 'Penny could not reply right now. Your budget figures and dashboard are still available.', 'assistant', 'CONNECTION NOTE');
  } finally {
    sendButton.disabled = false;
    chatInput.focus();
  }
}

form.addEventListener('input', () => {
  clearTimeout(calcTimer);
  calcTimer = setTimeout(updateSummary, 140);
});
form.addEventListener('submit', event => { event.preventDefault(); updateSummary(); });
chatForm.addEventListener('submit', event => {
  event.preventDefault();
  const question = chatInput.value.trim();
  if (!question) return;
  chatInput.value = '';
  askPenny(question);
});
document.querySelectorAll('.prompt-chip').forEach(button => button.addEventListener('click', () => askPenny(button.dataset.prompt)));

document.querySelectorAll('.nav-link').forEach(link => link.addEventListener('click', () => {
  document.querySelectorAll('.nav-link').forEach(item => item.classList.remove('active'));
  link.classList.add('active');
}));
document.querySelector('#export-pdf').addEventListener('click', exportBudgetPdf);

updateSummary();
