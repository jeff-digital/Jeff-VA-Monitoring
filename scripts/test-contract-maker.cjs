const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../android/design-preview/node_modules/@playwright/test');

const root = path.resolve(__dirname, '../src/frontend');
const origin = 'https://contract-maker.test';
const pdfFixture = process.env.JEFF_VA_JSPDF_PATH || path.resolve(__dirname, '../.codex-remote-attachments/invoice-review/node_modules/.pnpm/jspdf@4.2.1/node_modules/jspdf/dist/jspdf.umd.min.js');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    await page.addInitScript(() => {
      const id = sessionStorage.getItem('contract-test-user') || 'contract-test-owner';
      const session = { user: { id, email: 'owner@example.test', app_metadata: { provider: 'email' }, user_metadata: {} }, access_token: 'test-session' };
      window.supabase = { createClient: () => ({
        auth: { getSession: async () => ({ data: { session } }), onAuthStateChange() {} },
        channel() { return { on() { return this; }, subscribe() { return this; } }; },
        removeChannel() {}
      }) };
    });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === 'https://cdn.jsdelivr.net' && url.pathname === '/npm/jspdf@4.2.1/dist/jspdf.umd.min.js') {
        return fs.existsSync(pdfFixture) ? route.fulfill({ path: pdfFixture, contentType: 'text/javascript', headers: { 'access-control-allow-origin': origin } }) : route.continue();
      }
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/api/workspace') return route.fulfill({ json: { backend: 'd1', data: {}, revision: 'test' } });
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { configured: false } });
      const asset = url.pathname === '/documents' ? path.join(root, 'index.html') : path.resolve(root, '.' + url.pathname);
      if (!fs.existsSync(asset) || !fs.statSync(asset).isFile()) return route.abort();
      return route.fulfill({ path: asset, contentType: types[path.extname(asset)] || 'application/octet-stream' });
    });
    const openMaker = async () => {
      await page.goto(origin + '/documents');
      await page.waitForSelector('body.authenticated:not(.workspace-starting)');
      if (await page.locator('#careerToolSelect').isVisible()) await page.locator('#careerToolSelect').selectOption('contract-maker');
      else await page.locator('[data-documents-tab="contract-maker"]').click();
      await page.waitForFunction(() => Boolean(window.jspdf?.jsPDF));
    };
    const downloadPdf = async (name, sampleName = name) => {
      const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#contractMakerDownload').click()]);
      assert.equal(download.suggestedFilename(), name);
      const data = fs.readFileSync(await download.path());
      assert.equal(data.subarray(0, 4).toString(), '%PDF');
      if (process.env.JEFF_VA_CONTRACT_TEST_OUTPUT) await download.saveAs(path.join(process.env.JEFF_VA_CONTRACT_TEST_OUTPUT, sampleName));
      return data.toString('latin1');
    };
    const field = name => page.locator(`#contractMakerForm [name="${name}"]`);
    const openFields = async name => field(name).evaluate(input => { input.closest('details').open = true; });

    await openMaker();
    await page.locator('#saveContractMakerDraft').click();
    assert.match(await page.locator('#contractMakerStatus').textContent(), /still download a blank template/);
    const blank = await downloadPdf('contract-template.pdf');
    assert.match(blank, /Client legal name or company/);
    assert.match(blank, /\/Subtype \/Image/);
    assert.ok(blank.indexOf('Jeffrey S. Almocera') < blank.indexOf('INDEPENDENT CONTRACTOR AGREEMENT'));

    await field('clientName').fill('Acme Studio');
    await field('contractorName').fill('José Muñoz');
    await field('contractorLocation').fill('Manila, Philippines');
    await openFields('services');
    await field('services').fill('Scope start.\n\n' + 'Design content and coordinate weekly reporting. '.repeat(75) + '\n\nScope end.');
    await field('additional').fill('<strong>Keep this literal.</strong>');
    await page.locator('#contractMakerLogoMode').selectOption('custom');
    await page.locator('#contractMakerLogoFile').setInputFiles({ name: 'wrong.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
    await page.waitForFunction(() => document.querySelector('#contractMakerStatus').textContent === 'Choose a PNG or JPG up to 5 MB.');
    await page.locator('#contractMakerLogoFile').setInputFiles({ name: 'oversized.png', mimeType: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
    await page.waitForFunction(() => document.querySelector('#contractMakerStatus').textContent === 'Choose a PNG or JPG up to 5 MB.');
    await page.locator('#contractMakerLogoFile').setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('invalid PNG') });
    await page.waitForFunction(() => document.querySelector('#contractMakerStatus').textContent === 'This logo could not be opened.');
    await page.locator('#contractMakerLogoFile').setInputFiles(path.join(root, 'images/tab.png'));
    await page.waitForSelector('#contractMakerPreview img[src^="data:image/png"]');
    await page.locator('#saveContractMakerDraft').click();
    await openMaker();
    await page.locator('#contractMakerDraft').selectOption({ label: 'Acme Studio' });
    assert.equal(await page.locator('#contractMakerPreview h4').textContent(), 'José Muñoz');
    assert.match(await page.locator('.contract-maker-letterhead-contact').textContent(), /Manila, Philippines/);
    assert.match(await page.locator('#contractMakerPreview').textContent(), /Scope end\./);
    assert.match(await page.locator('#contractMakerPreview').textContent(), /<strong>Keep this literal\.<\/strong>/);
    assert.equal(await page.locator('#contractMakerPreview strong').count(), 0);
    const filled = await downloadPdf('contract-Acme Studio.pdf');
    for (const value of ['José Muñoz', 'Manila, Philippines', 'Scope start.', 'Scope end.']) assert.ok(filled.includes(value), value);
    assert.match(filled, /\/Subtype \/Image/);
    assert.match(filled, /Page 1 of [2-9]/);
    const signatures = filled.split('endstream').find(segment => segment.includes('(SIGNATURES)'));
    assert.match(signatures, /\(CLIENT\)/);
    assert.match(signatures, /\(CONTRACTOR\)/);
    await page.locator('#contractMakerLogoMode').selectOption('none');
    assert.equal(await page.locator('#contractMakerPreview img').count(), 0);
    assert.doesNotMatch(await downloadPdf('contract-Acme Studio.pdf', 'contract-no-logo.pdf'), /\/Subtype \/Image/);

    for (const width of [1440, 1024, 768, 360]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.locator('#contractMakerPanel').evaluate(panel => panel.scrollWidth <= panel.clientWidth), `Contract Maker fits at ${width}px`);
      assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), `Page fits at ${width}px`);
    }
    await page.evaluate(() => sessionStorage.setItem('contract-test-user', 'contract-test-other'));
    await openMaker();
    assert.deepEqual(await page.locator('#contractMakerDraft option').allTextContents(), ['New contract']);
    assert.equal(await field('clientName').inputValue(), '');
    const otherBlank = await downloadPdf('contract-template.pdf', 'contract-other-account.pdf');
    assert.doesNotMatch(otherBlank, /Acme Studio|Scope start\./);
    assert.deepEqual(errors, []);
    console.log('Contract Maker blank and populated PDF, saved draft, custom and no logo, and responsive widths passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
