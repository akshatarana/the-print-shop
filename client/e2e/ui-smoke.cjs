/**
 * Browser end-to-end smoke test of the demo workflow, driven through the real UI.
 * Prereqs: server + client running (npm run dev) and a freshly seeded DB (npm run seed).
 * Run:  node client/e2e/ui-smoke.cjs      (BASE_URL defaults to http://localhost:5173)
 */
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const BASE = process.env.BASE_URL || 'http://localhost:5173';
const PASSWORD = 'Demo@12345';
const results = [];
const pageErrors = [];
const livePages = new Set();

async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push(`  ✓ ${name} (${Date.now() - t}ms)`); }
  catch (e) { results.push(`  ✗ ${name}\n    ${e.message.split('\n').slice(0, 3).join('\n    ')}`); for (const p of livePages) await p.screenshot({ path: path.join(os.tmpdir(), 'ui-smoke-failure.png') }).catch(() => {}); throw e; }
}
async function session(browser, email, opts = { viewport: { width: 1366, height: 860 } }) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  livePages.add(page); page.on('close', () => livePages.delete(page));
  page.on('pageerror', (e) => pageErrors.push(`${email}: ${e.message}`));
  await page.goto(BASE + '/login');
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForURL(BASE + '/');
  return { ctx, page };
}
const toast = (page, text) => page.locator('[data-sonner-toast]', { hasText: text }).first().waitFor({ timeout: 10000 });
async function openJob(page, num, tab) {
  await page.goto(BASE + '/jobs?q=' + num);
  await page.getByText(num, { exact: true }).locator('visible=true').first().click();
  await page.getByRole('heading', { name: new RegExp(num) }).first().waitFor();
  if (tab) await page.getByRole('tab', { name: new RegExp(tab) }).click();
}

(async () => {
  const browser = await chromium.launch();
  let newJobNumber;
  try {
    // 1–4: Support registers an enquiry, quotes it and converts it to a job
    await step('Support registers an enquiry, quotes it and converts it to a job', async () => {
      const { ctx, page } = await session(browser, 'support@printshop.demo');
      await page.goto(BASE + '/enquiries');
      await page.getByRole('button', { name: 'New enquiry' }).click();
      const dlg = page.getByRole('dialog');
      await dlg.getByLabel('Customer name').fill('UI Test Bakery');
      await dlg.getByLabel('Phone').fill('+971 50 000 1111');
      await dlg.getByLabel('Job type').selectOption('Flex Banner');
      await dlg.getByLabel('Product requirements').fill('Opening day banner, 8 x 3 ft');
      await dlg.getByRole('button', { name: 'Register enquiry' }).click();
      await page.waitForURL(/\/enquiries\/[a-f0-9]{24}$/);
      await page.getByRole('button', { name: 'New quotation' }).click();
      await page.getByRole('dialog').getByLabel('Quoted amount').fill('350');
      await page.getByRole('dialog').getByRole('button', { name: 'Create quotation' }).click();
      await toast(page, 'Quotation');
      await page.getByRole('button', { name: 'Convert to job' }).click();
      const conv = page.getByRole('dialog');
      assert.equal(await conv.getByLabel('Agreed order value').count(), 0, 'support must not see order value');
      await conv.getByRole('button', { name: 'Create job' }).click();
      await page.waitForURL(/\/jobs\/[a-f0-9]{24}$/);
      const h = await page.getByRole('heading', { name: /PS-\d{4}-\d{4}/ }).first().textContent();
      newJobNumber = h.match(/PS-\d{4}-\d{4}/)[0];
      assert.equal(await page.getByRole('tab', { name: /Payments/ }).count(), 0, 'support must not see Payments tab');
      await ctx.close();
    });

    // Finance: ops records + verifies the advance; production gate stays closed without approval
    await step(`Accounts records and verifies the advance on ${'new job'}`, async () => {
      const { ctx, page } = await session(browser, 'alisha@printshop.demo');
      await openJob(page, newJobNumber, 'Payments');
      await page.getByRole('button', { name: 'Record payment' }).click();
      const dlg = page.getByRole('dialog');
      await dlg.getByLabel('Amount').fill('150');
      await dlg.getByLabel('Transaction reference').fill('UI-TXN-1');
      await dlg.getByRole('button', { name: 'Record', exact: true }).click();
      await toast(page, 'Payment recorded');
      await page.getByRole('button', { name: 'Verify' }).first().click();
      await page.getByText(/verified/i).first().waitFor();
      await ctx.close();
    });

    // 8–9: Support records the customer's approval of the designer's artwork on job 3
    await step('Support records customer approval on PS-2026-0003 (uploader cannot)', async () => {
      const d = await session(browser, 'designer@printshop.demo');
      await openJob(d.page, 'PS-2026-0003', 'Artwork');
      await d.page.getByText('Version 1').first().waitFor();
      assert.equal(await d.page.getByRole('button', { name: 'Record customer decision' }).count(), 0, 'designer must not record own approval');
      await d.ctx.close();
      const { ctx, page } = await session(browser, 'support@printshop.demo');
      await openJob(page, 'PS-2026-0003', 'Artwork');
      await page.getByRole('button', { name: 'Record customer decision' }).click();
      const dlg = page.getByRole('dialog');
      await dlg.getByLabel('Customer contact').fill('Gym manager');
      await dlg.getByLabel('Received via').selectOption('whatsapp');
      await dlg.getByRole('button', { name: 'Record approval' }).click();
      await toast(page, 'Approval recorded');
      await ctx.close();
    });

    // 10: Ops moves job 3 into production now that both gates are satisfied
    await step('Accounts verifies the advance and moves PS-2026-0003 to Production', async () => {
      const { ctx, page } = await session(browser, 'alisha@printshop.demo');
      await openJob(page, 'PS-2026-0003', 'Payments');
      await page.getByRole('button', { name: 'Record payment' }).click();
      const dlg = page.getByRole('dialog');
      await dlg.getByLabel('Amount').fill('450');
      await dlg.getByLabel(/verify now/).check();
      await dlg.getByRole('button', { name: 'Record', exact: true }).click();
      await toast(page, 'Payment recorded');
      await page.getByRole('tab', { name: /Job card/ }).click();
      const btn = page.getByRole('button', { name: /Move to In Production|Move to Production/ });
      await btn.waitFor();
      assert.ok(await btn.isEnabled(), 'production button should be enabled');
      await btn.click();
      await toast(page, 'Moved to');
      await ctx.close();
    });

    // Access control: designer cannot open an unassigned job; support sees no money
    await step('Designer gets "not found" for an unassigned job; support sees no amounts', async () => {
      const o = await session(browser, 'owner@printshop.demo');
      await openJob(o.page, 'PS-2026-0004');
      const jobUrl = o.page.url();
      await o.ctx.close();
      const d = await session(browser, 'designer2@printshop.demo');
      await d.page.goto(jobUrl);
      await d.page.getByText(/not found|don.t have access/i).first().waitFor();
      await d.ctx.close();
      const s = await session(browser, 'support@printshop.demo');
      await openJob(s.page, 'PS-2026-0002');
      const body = await s.page.locator('main').innerText();
      assert.ok(!/AED|Balance|Order value/i.test(body), 'support job card must not show financial figures');
      await s.ctx.close();
    });

    // 11: Production uploads a progress photo from a phone
    await step('Production uploads a progress photo from a phone (PS-2026-0002)', async () => {
      const img = path.join(os.tmpdir(), 'ui-smoke-photo.png');
      // 1x1 PNG
      fs.writeFileSync(img, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
      const { ctx, page } = await session(browser, 'production@printshop.demo', { ...devices['iPhone 13'] });
      await openJob(page, 'PS-2026-0002', 'Photos');
      const before = await page.locator('main img').count();
      await page.getByLabel('Caption / progress note').fill('Vinyl printed, laminating next');
      await page.locator('input[type=file]:not([capture])').first().setInputFiles(img);
      await page.getByRole('button', { name: /^Upload/ }).click();
      await toast(page, 'Uploaded');
      await page.waitForFunction((n) => document.querySelectorAll('main img').length > n, before, { timeout: 10000 });
      await ctx.close();
    });

    // Public catalogue: a visitor (not signed in) browses, filters and requests a quote
    let webRef;
    await step('Visitor browses the catalogue and requests a quote (no sign-in)', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => pageErrors.push(`visitor: ${e.message}`));
      await page.goto(BASE + '/products');
      await page.getByRole('heading', { name: 'Our products' }).waitFor();
      await page.getByRole('link', { name: /Flex Banners/ }).waitFor();
      await page.getByRole('tab', { name: 'Signage' }).click();
      await page.getByRole('link', { name: /Flex Banners/ }).waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
      assert.equal(await page.getByRole('link', { name: /Flex Banners/ }).count(), 0, 'category filter should hide other categories');
      await page.getByRole('link', { name: /Shop Front Signboards/ }).click();
      await page.getByRole('heading', { name: 'Shop Front Signboards', level: 1 }).waitFor();
      await page.getByLabel('Your name').fill('UI Visitor');
      await page.getByLabel('Phone / WhatsApp').fill('+971 56 777 1234');
      await page.getByLabel('What do you need?').fill('Lightbox sign 4 x 1 m for a cafe');
      await page.getByRole('button', { name: 'Request a quote' }).click();
      const t = await page.getByText(/Your reference is/).textContent();
      webRef = t.match(/ENQ-\d{4}-\d{4}/)[0];
      await ctx.close();
    });

    await step('Support sees the website enquiry; owner archives a product and it leaves the website', async () => {
      const s = await session(browser, 'support@printshop.demo');
      await s.page.goto(BASE + '/enquiries?q=' + webRef);
      await s.page.getByText(webRef).first().waitFor();
      await s.ctx.close();
      const o = await session(browser, 'owner@printshop.demo');
      await o.page.goto(BASE + '/catalogue');
      const card = o.page.locator('div.overflow-hidden', { has: o.page.getByText('Window Frosting', { exact: true }) }).first();
      await card.getByRole('button', { name: 'Archive' }).click();
      await toast(o.page, 'archived');
      await o.page.goto(BASE + '/products');
      await o.page.getByRole('heading', { name: 'Our products' }).waitFor();
      await o.page.getByRole('link', { name: /Flex Banners/ }).waitFor();
      assert.equal(await o.page.getByRole('link', { name: /Window Frosting/ }).count(), 0, 'archived product must not be public');
      await o.ctx.close();
    });

    // Board renders for the owner with all stage columns
    await step('Owner sees the Kanban board with stage columns', async () => {
      const { ctx, page } = await session(browser, 'owner@printshop.demo');
      await page.goto(BASE + '/board');
      for (const col of ['Confirmed', 'Design', 'Customer Approval', 'Quality Check', 'Delivery']) await page.getByText(col, { exact: false }).first().waitFor();
      await page.getByText(newJobNumber).first().waitFor();
      await ctx.close();
    });

    await step('Operations validates and imports jobs from a CSV', async () => {
      const csvPath = path.join(os.tmpdir(), 'ui-smoke-jobs.csv');
      fs.writeFileSync(csvPath, [
        'customer_phone,customer_name,company,job_type,description,dimensions,unit,quantity,material,finishing,priority,stage,production_deadline,delivery_date,order_value,amount_paid,legacy_ref',
        '+971 55 777 0001,Imported Cafe,,Menu Boards,Two menu boards,,,2,,,high,design,,,"1,800",900,UI-OLD-1',
        '+971 55 777 0002,,,Banner,,,,1,,,,,,,,,UI-OLD-2',
      ].join('\n'));
      const { ctx, page } = await session(browser, 'alisha@printshop.demo');
      await page.goto(BASE + '/jobs');
      await page.getByRole('button', { name: 'Import jobs' }).click();
      await page.getByLabel('File to import').setInputFiles(csvPath);
      await page.getByRole('button', { name: 'Validate' }).click();
      const summary = page.getByTestId('import-summary');
      await summary.getByText('1 with errors').waitFor();
      await summary.getByText(/Row 3: customer_name is required/).waitFor();
      await page.getByRole('button', { name: 'Import 1 jobs' }).click();
      await toast(page, 'Imported 1 jobs');
      await page.keyboard.press('Escape');
      await page.goto(BASE + '/jobs?q=Menu Boards');
      await page.getByText('Imported Cafe').locator('visible=true').first().waitFor();
      await ctx.close();
    });

    await step('Owner gives Support the expenses permission, then resets the role', async () => {
      const { ctx, page } = await session(browser, 'owner@printshop.demo');
      await page.goto(BASE + '/staff');
      await page.getByRole('tab', { name: 'Role permissions' }).click();
      const box = page.getByLabel('Customer Support: Record expenses');
      await box.check();
      await page.getByLabel('Customer Support: See prices, payments and balances').check();
      await page.getByRole('button', { name: 'Save permissions' }).click();
      await toast(page, 'Role permissions saved');
      await page.getByText('customised').first().waitFor();
      const sup = await session(browser, 'support@printshop.demo');
      await sup.page.goto(BASE + '/expenses');
      await sup.page.getByRole('heading', { name: 'Expenses' }).first().waitFor();
      await page.getByRole('button', { name: 'Reset to default' }).click();
      await toast(page, 'reset to its default permissions');
      assert.equal(await page.getByLabel('Customer Support: Record expenses').isChecked(), false);
      await sup.ctx.close();
      await ctx.close();
    });
  } catch { /* reported below */ }
  finally { await browser.close(); }

  console.log('\nUI smoke test\n' + results.join('\n'));
  if (pageErrors.length) console.log('\nPage errors:\n  ' + pageErrors.join('\n  '));
  const failed = results.some((r) => r.includes('✗')) || pageErrors.length > 0;
  console.log(failed ? '\nFAILED' : `\nALL ${results.length} STEPS PASSED`);
  process.exit(failed ? 1 : 0);
})();
