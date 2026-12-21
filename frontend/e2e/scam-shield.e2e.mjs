// End-to-end UI test of SecureBank in a real, locally installed browser (via playwright-core).
// Run it against a FRESHLY SEEDED backend (dev profile), because it asserts exact demo amounts:
//   npm run e2e                                   (defaults: http://localhost:4200, ./e2e/shots, Chrome)
//   BROWSER_CHANNEL=msedge node e2e/scam-shield.e2e.mjs http://localhost:4300 ./e2e/shots
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
process.on('unhandledRejection', e => { if (!String(e).includes('Target page, context or browser has been closed')) console.error(e); });

const BASE = process.argv[2] ?? 'http://localhost:4200';
const SHOTS = process.argv[3] ?? './e2e/shots';
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const consoleErrors = [];
const check = (label, ok, detail = '') => { results.push({ label, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : '  -> ' + detail}`); };
const shot = async (page, name, fullPage = false) => page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage });

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const page = await context.newPage();
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(`${page.url()} :: ${m.text()}`); });
page.on('pageerror', e => consoleErrors.push(`${page.url()} :: pageerror ${e.message}`));

async function step(label, fn) {
  try { await fn(); } catch (e) { check(label, false, e.message.split('\n')[0]); await shot(page, 'error-' + label.replace(/\W+/g, '-').toLowerCase()); }
}

async function login(email, password) {
  await page.goto(`${BASE}/login`);
  await page.fill('input[formcontrolname=email]', email);
  await page.fill('input[formcontrolname=password]', password);
  await page.click('button[type=submit]');
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15000 });
}

async function sendViaWizard({ to, amount }) {
  await page.goto(`${BASE}/transfers?to=${to}`);
  await page.waitForSelector('input[formcontrolname=amount]');
  await page.fill('input[formcontrolname=amount]', String(amount));
  await page.click('button:has-text("Continue")');
  await page.click('button:has-text("Send ₹")');
}

// ------------------------------------------------------------------ auth
await step('login page renders', async () => {
  await page.goto(`${BASE}/login`);
  await page.waitForSelector('h1:has-text("Welcome back")');
  await shot(page, '01-login');
  check('login page renders', true);
});

await step('wrong password shows inline error', async () => {
  await page.fill('input[formcontrolname=email]', 'priya@securebank.dev');
  await page.fill('input[formcontrolname=password]', 'wrong-password');
  await page.click('button[type=submit]');
  await page.waitForSelector('.alert.danger:has-text("Invalid email or password")', { timeout: 10000 });
  check('wrong password shows inline error', true);
});

await step('register validation + strength meter', async () => {
  await page.goto(`${BASE}/register`);
  await page.fill('input[formcontrolname=password]', 'abcdefgh');
  await page.click('button[type=submit]');
  const weak = await page.locator('app-password-strength .label').innerText();
  await page.fill('input[formcontrolname=password]', 'Str0ng!Pass');
  const strong = await page.locator('app-password-strength .label').innerText();
  check('register validation + strength meter', weak === 'Weak' && strong === 'Strong', `${weak} / ${strong}`);
});

await step('customer login (demo button) -> dashboard', async () => {
  await page.goto(`${BASE}/login`);
  await page.click('button.demo-btn:has-text("Customer")');
  await page.click('button[type=submit]');
  await page.waitForURL('**/dashboard');
  await page.waitForSelector('.balance-hero .big');
  await page.waitForSelector('app-grouped-bar-chart svg');
  await page.waitForTimeout(400);
  await shot(page, '02-dashboard', true);
  check('customer login (demo button) -> dashboard', true);
});

await step('balance hide/show toggle', async () => {
  await page.click('.balance-hero button[aria-label="Hide balances"]');
  await page.waitForTimeout(300);
  const hidden = await page.locator('.balance-hero .big').innerText();
  await page.click('.balance-hero button[aria-label="Show balances"]');
  await page.waitForTimeout(300);
  const shown = await page.locator('.balance-hero .big').innerText();
  check('balance hide/show toggle', hidden.includes('••') && shown.includes('₹') && !shown.includes('••'), `${hidden} / ${shown}`);
});

await step('chart tooltip on hover', async () => {
  await page.locator('app-grouped-bar-chart rect.hit').last().hover();
  await page.waitForSelector('app-grouped-bar-chart .tip', { timeout: 3000 });
  check('chart tooltip on hover', (await page.locator('app-grouped-bar-chart .tip').innerText()).includes('Money in'));
});

// ------------------------------------------------------------------ LOW risk
await step('LOW: ₹500 to known payee completes instantly', async () => {
  await page.goto(`${BASE}/transfers`);
  await page.click('button:has-text("Continue")');
  await page.click('button.option:has-text("Rahul (flatmate)")');
  await page.click('button:has-text("Continue")');
  await page.fill('input[formcontrolname=amount]', '500');
  await page.fill('input[formcontrolname=description]', 'Chai and snacks');
  await page.click('button:has-text("Continue")');
  await shot(page, '03-transfer-review');
  await page.click('button:has-text("Send ₹")');
  await page.waitForSelector('text=Payment sent', { timeout: 15000 });
  await page.waitForTimeout(700);
  await shot(page, '04-transfer-success');
  check('LOW: ₹500 to known payee completes instantly', await page.locator('app-risk-badge:has-text("Low risk")').count() > 0);
});

// ------------------------------------------------------------------ payee with masked name
await step('add payee shows masked verified name', async () => {
  await page.goto(`${BASE}/payees`);
  await page.click('button:has-text("Add payee")');
  await page.fill('mat-dialog-container input[name=acct]', '502100003001');
  await page.click('mat-dialog-container button:has-text("Verify account holder")');
  await page.waitForSelector('mat-dialog-container .name');
  const name = await page.locator('mat-dialog-container .name').innerText();
  await page.fill('mat-dialog-container input[name=nick]', 'Kavya');
  await page.click('mat-dialog-container mat-checkbox label');
  await shot(page, '05-add-payee');
  await page.click('mat-dialog-container button:has-text("Save payee")');
  await page.waitForSelector('li.payee:has-text("Kavya")');
  check('add payee shows masked verified name', name.trim() === 'K****a I****r', name);
});

// ------------------------------------------------------------------ MEDIUM risk
await step('MEDIUM: ₹45,000 to new payee needs step-up confirmation', async () => {
  await sendViaWizard({ to: '502100003001', amount: 45000 });
  await page.waitForSelector('app-risk-warning-dialog h2:has-text("This payment looks unusual")', { timeout: 15000 });
  await page.waitForTimeout(1000);
  await shot(page, '06-medium-risk-warning');
  const confirmDisabled = await page.locator('app-risk-warning-dialog button:has-text("Confirm and send")').isDisabled();
  const reasons = await page.locator('app-risk-warning-dialog app-risk-rules li').count();
  await page.click('app-risk-warning-dialog .ack mat-checkbox label');
  await page.click('app-risk-warning-dialog button:has-text("Confirm and send")');
  await page.waitForSelector('text=Payment sent', { timeout: 15000 });
  check('MEDIUM: ₹45,000 to new payee needs step-up confirmation', confirmDisabled && reasons >= 2, `disabled=${confirmDisabled} reasons=${reasons}`);
});

// ------------------------------------------------------------------ HIGH risk
await step('HIGH: ₹95,000 to reported account is held, then cancelled', async () => {
  await page.goto(`${BASE}/payees`);
  await page.click('button:has-text("Add payee")');
  await page.fill('mat-dialog-container input[name=acct]', '502100009001');
  await page.click('mat-dialog-container button:has-text("Verify account holder")');
  await page.waitForSelector('mat-dialog-container .alert.danger:has-text("reported")');
  await shot(page, '07-add-payee-flagged');
  await page.fill('mat-dialog-container input[name=nick]', 'Job agent');
  await page.click('mat-dialog-container mat-checkbox label');
  await page.click('mat-dialog-container button:has-text("Save payee")');
  await page.waitForSelector('li.payee:has-text("Job agent")');

  await sendViaWizard({ to: '502100009001', amount: 95000 });
  await page.waitForSelector('h1:has-text("paused this payment")', { timeout: 15000 });
  await page.waitForTimeout(1500);
  const timer = await page.locator('app-countdown .time').innerText();
  await shot(page, '08-high-risk-hold', true);
  await page.click('button:has-text("Cancel this payment")');
  await page.waitForSelector('text=Scam prevented', { timeout: 15000 });
  await shot(page, '09-scam-prevented');
  check('HIGH: ₹95,000 to reported account is held, then cancelled', /^(29|30):\d\d$/.test(timer), `timer=${timer}`);
});

// ------------------------------------------------------------------ other customer screens
for (const [route, name, waitFor] of [
  ['/scam-shield', '10-scam-shield', '.rules-grid .rule'],
  ['/transactions', '11-transactions', 'table.mat-mdc-table tr.mat-mdc-row'],
  ['/accounts', '12-accounts', 'app-account-card'],
  ['/security', '13-security-center', '.status-tile'],
  ['/report-scam', '14-report-scam', '.cats'],
  ['/settings', '15-settings', '.pref'],
]) {
  await step(`page ${route} renders`, async () => {
    await page.goto(BASE + route);
    await page.waitForSelector(waitFor, { timeout: 15000 });
    await page.waitForTimeout(500);
    await shot(page, name, true);
    check(`page ${route} renders`, true);
  });
}

await step('history filter + sort', async () => {
  await page.goto(`${BASE}/transactions`);
  await page.waitForSelector('tr.mat-mdc-row');
  await page.click('th:has-text("Amount")');
  await page.waitForTimeout(800);
  const first = await page.locator('tr.mat-mdc-row').first().innerText();
  check('history filter + sort', first.length > 0);
});

await step('PDF statement downloads', async () => {
  await page.goto(`${BASE}/transactions`);
  await page.waitForSelector('tr.mat-mdc-row');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('button:has-text("Download PDF statement")')]);
  const file = path.join(SHOTS, '..', 'statement.pdf');
  await download.saveAs(file);
  const head = fs.readFileSync(file).subarray(0, 4).toString();
  check('PDF statement downloads', head === '%PDF', head);
});

await step('report a scam returns reference', async () => {
  await page.goto(`${BASE}/report-scam`);
  await page.fill('input[formcontrolname=accountNumber]', '502100009002');
  await page.click('button.cat:has-text("Investment scam")');
  await page.fill('textarea[formcontrolname=description]', 'Telegram group promised 40% weekly returns and asked me to deposit here.');
  await page.click('button:has-text("Submit report")');
  await page.waitForSelector('text=Report received', { timeout: 10000 });
  check('report a scam returns reference', /SR-\d{6}/.test(await page.locator('.ref').innerText()));
});

// ------------------------------------------------------------------ Panic Freeze
await step('Panic Freeze freezes accounts and shows helpline', async () => {
  await page.goto(`${BASE}/dashboard`);
  await page.click('button.panic-btn');
  await page.waitForSelector('app-panic-freeze-dialog');
  const disabled = await page.locator('app-panic-freeze-dialog button:has-text("Freeze everything")').isDisabled();
  await shot(page, '16-panic-freeze-dialog');
  await page.click('app-panic-freeze-dialog mat-checkbox label');
  await page.click('app-panic-freeze-dialog button:has-text("Freeze everything")');
  await page.waitForSelector('h1:has-text("YOUR ACCOUNTS ARE FROZEN")', { timeout: 15000 });
  await page.waitForTimeout(500);
  await shot(page, '17-accounts-frozen', true);
  const text = await page.locator('section.frozen').innerText();
  check('Panic Freeze freezes accounts and shows helpline', disabled && text.includes('1930') && text.includes('cybercrime.gov.in'), `disabled=${disabled}`);
});

await step('transfer blocked while frozen (wizard shows no active account)', async () => {
  await page.goto(`${BASE}/transfers`);
  await page.waitForSelector('text=No account can send money right now', { timeout: 10000 });
  check('transfer blocked while frozen (wizard shows no active account)', true);
});

await step('unfreeze needs password', async () => {
  await page.goto(`${BASE}/security/frozen`);
  await page.click('button:has-text("Lift Panic Freeze")');
  await page.fill('app-unfreeze-dialog input[name=password]', 'wrong');
  await page.click('app-unfreeze-dialog mat-checkbox label');
  await page.click('app-unfreeze-dialog button[type=submit]');
  await page.waitForSelector('app-unfreeze-dialog .alert.danger', { timeout: 10000 });
  await page.fill('app-unfreeze-dialog input[name=password]', 'Customer@123');
  await page.click('app-unfreeze-dialog button[type=submit]');
  await page.waitForURL('**/security', { timeout: 10000 });
  await page.waitForSelector('.status-tile');
  check('unfreeze needs password', (await page.locator('.frozen-banner').count()) === 0);
});

await step('customer cannot open admin routes', async () => {
  await page.goto(`${BASE}/admin/fraud`);
  await page.waitForURL('**/dashboard', { timeout: 10000 });
  check('customer cannot open admin routes', true);
});

// ------------------------------------------------------------------ responsive checks (customer)
const widths = [1440, 1280, 1024, 768, 390, 360];
for (const w of widths) {
  await page.setViewportSize({ width: w, height: w < 500 ? 844 : 900 });
  for (const route of ['/dashboard', '/transfers', '/transactions', '/scam-shield', '/payees', '/security']) {
    await page.goto(BASE + route);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) check(`no horizontal overflow ${route} @${w}px`, false, `${overflow}px wider`);
  }
}
check(`no horizontal overflow on 6 customer pages at ${widths.join('/')}px`, !results.some(r => r.label.startsWith('no horizontal overflow /') && !r.ok));

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${BASE}/dashboard`); await page.waitForSelector('.balance-hero'); await page.waitForTimeout(400);
await shot(page, '18-mobile-dashboard', true);
await page.click('button[aria-label="Open menu"]'); await page.waitForTimeout(400);
await shot(page, '19-mobile-menu');
await page.keyboard.press('Escape');
await page.goto(`${BASE}/scam-shield`); await page.waitForSelector('.rules-grid'); await page.waitForTimeout(300);
await shot(page, '20-mobile-scam-shield', true);

// ------------------------------------------------------------------ admin
await page.setViewportSize({ width: 1440, height: 900 });
await step('admin login -> fraud dashboard', async () => {
  await page.goto(`${BASE}/settings`);
  await page.click('button:has-text("Sign out")');
  await page.waitForURL('**/login');
  await login('admin@securebank.dev', 'Admin@123');
  await page.waitForURL('**/admin');
  await page.goto(`${BASE}/admin/fraud`);
  await page.waitForSelector('.protected .amt');
  await page.waitForSelector('app-flags-table table');
  await page.waitForTimeout(800);
  const amount = await page.locator('.protected .amt').innerText();
  await shot(page, '21-admin-fraud-dashboard', true);
  // Seed protects ₹98,000; the cancelled ₹95,000 hold above adds to it.
  check('admin login -> fraud dashboard', amount.replace(/[^\d]/g, '') === '193000', amount);
});

for (const [route, name, waitFor] of [
  ['/admin', '22-admin-overview', 'app-metric-card'],
  ['/admin/accounts', '23-admin-accounts', 'table.admin-table tbody tr'],
  ['/admin/audit-logs', '24-admin-audit-logs', 'table.admin-table tbody tr'],
  ['/admin/mule-detection', '25-admin-mule-detection', 'app-flags-table table'],
  ['/admin/users', '26-admin-users', 'table.admin-table tbody tr'],
  ['/admin/transactions', '27-admin-transactions', 'table.admin-table tbody tr'],
  ['/admin/held-transfers', '28-admin-held', '.page-head'],
  ['/admin/reports', '29-admin-reports', 'table.admin-table tbody tr'],
]) {
  await step(`admin page ${route} renders`, async () => {
    await page.goto(BASE + route);
    await page.waitForSelector(waitFor, { timeout: 15000 });
    await page.waitForTimeout(400);
    await shot(page, name, true);
    check(`admin page ${route} renders`, true);
  });
}

await step('admin confirms mule flag (account frozen)', async () => {
  await page.goto(`${BASE}/admin/mule-detection`);
  await page.waitForSelector('app-flags-table tbody tr');
  await page.click('app-flags-table button:has-text("Confirm")');
  await page.fill('app-confirm-dialog textarea', 'Verified fan-in / fast-out pattern');
  await page.click('app-confirm-dialog button:has-text("Confirm and freeze")');
  await page.waitForSelector('text=Flag confirmed', { timeout: 10000 });
  check('admin confirms mule flag (account frozen)', true);
});

await step('admin freezes and unfreezes an account', async () => {
  await page.goto(`${BASE}/admin/accounts?`);
  await page.waitForSelector('table.admin-table tbody tr');
  await page.fill('.toolbar input', '502100002001');
  await page.waitForTimeout(900);
  await page.click('table.admin-table button:has-text("Freeze")');
  await page.click('app-confirm-dialog button:has-text("Freeze account")');
  await page.waitForSelector('table.admin-table button:has-text("Unfreeze")', { timeout: 10000 });
  await page.click('table.admin-table button:has-text("Unfreeze")');
  await page.click('app-confirm-dialog button:has-text("Unfreeze account")');
  await page.waitForSelector('table.admin-table button:has-text("Freeze")', { timeout: 10000 });
  check('admin freezes and unfreezes an account', true);
});

await page.setViewportSize({ width: 390, height: 844 });
for (const route of ['/admin/fraud', '/admin/accounts', '/admin/audit-logs']) {
  await page.goto(BASE + route); await page.waitForLoadState('networkidle'); await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(`no page-level horizontal overflow ${route} @390px`, overflow <= 1, `${overflow}px`);
}

await step('404 page', async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/does-not-exist`);
  await page.waitForSelector('text=This page doesn\'t exist');
  check('404 page', true);
});

const relevantErrors = consoleErrors.filter(e => !/status of (401|403|404|409|422)/.test(e));
check('no unexpected browser console errors', relevantErrors.length === 0, relevantErrors.slice(0, 5).join(' | '));
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (consoleErrors.length) console.log('console (incl. expected 4xx):\n  ' + consoleErrors.slice(0, 12).join('\n  '));
await browser.close().catch(() => undefined);
process.exit(failed.length ? 1 : 0);
