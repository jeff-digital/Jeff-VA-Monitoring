// Exercise the built-in router and report view with sample workspace data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../android/design-preview/node_modules/@playwright/test');

const root = path.resolve(__dirname, '../src/frontend');
const origin = 'https://weekly-report.test';
const current = '/reports/weekly/2026-11-30';
const previous = '/reports/weekly/2026-11-23';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const pdfFixture = process.env.JEFF_VA_JSPDF_PATH || path.resolve(__dirname, '../.codex-remote-attachments/invoice-review/node_modules/.pnpm/jspdf@4.2.1/node_modules/jspdf/dist/jspdf.umd.min.js');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage({ timezoneId: 'Asia/Manila', reducedMotion: 'reduce' });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2026-12-04T02:00:00Z'));
    await page.addInitScript(() => {
      localStorage.setItem('jeff-va-weekly-report-seen-v1', '2026-11-30|2026-12-04');
      const user = { id: 'test-owner', email: 'owner@example.test', app_metadata: { provider: 'email' }, user_metadata: {} };
      const session = { user, access_token: 'test-session' };
      window.supabase = { createClient: () => ({
        auth: {
          getSession: async () => ({ data: { session } }),
          onAuthStateChange() {}
        },
        channel() { return { on() { return this; }, subscribe() { return this; } }; },
        removeChannel() {}
      }) };
    });
    let records = {};
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === 'https://cdn.jsdelivr.net' && url.pathname === '/npm/jspdf@4.2.1/dist/jspdf.umd.min.js' && fs.existsSync(pdfFixture)) {
        return route.fulfill({ path: pdfFixture, contentType: 'text/javascript', headers: { 'access-control-allow-origin': origin } });
      }
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/api/workspace') return route.fulfill({ json: { backend: 'd1', data: records, revision: 'test-revision' } });
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { configured: false } });
      const asset = url.pathname === '/' || url.pathname === '/dashboard' || url.pathname.startsWith('/reports/weekly')
        ? path.join(root, 'index.html') : path.resolve(root, '.' + url.pathname);
      if (!fs.existsSync(asset) || !fs.statSync(asset).isFile()) return route.abort();
      return route.fulfill({ path: asset, contentType: types[path.extname(asset)] || 'application/octet-stream' });
    });

    const go = async url => {
      await page.goto(origin + url);
      await page.waitForSelector('body.authenticated:not(.workspace-starting)');
    };
    // The annual review takes priority over the weekly prompt on the dashboard.
    await page.clock.setFixedTime(new Date('2027-01-01T02:00:00Z'));
    records = {
      applications: [{ id:'lead', appliedDate:'2026-12-31', clientName:'Studio', status:'Offer', platform:'Direct client' }],
      walletEntries: [
        {id:'earning',type:'income',cents:125000,account:'wise',date:'2026-12-30',description:'Project'},
        {id:'cost',type:'expense',cents:10000,account:'wise',date:'2026-12-31',description:'Software'},
        {id:'next',type:'income',cents:50000,account:'wise',date:'2027-01-01',description:'Other'}
      ]
    };
    await go('/dashboard');
    await page.waitForSelector('#yearReviewDialog[open]');
    assert.equal(await page.inputValue('#yearReviewYear'), '2026');
    assert.equal(await page.textContent('#yearReviewNet'), 'PHP 1,150.00');
    assert.equal(await page.locator('#yearReviewMonths tbody tr').count(), 12);
    assert.equal(await page.locator('#weeklyReportPreview[open]').count(), 0);
    if (fs.existsSync(pdfFixture)) {
      const download = page.waitForEvent('download');
      await page.click('#yearReviewDownload');
      const pdf = await download;
      assert.equal(pdf.suggestedFilename(),'Jeff-VA-Year-in-Review-2026.pdf');
      const raw = fs.readFileSync(await pdf.path()).toString('latin1');
      assert.ok(raw.startsWith('%PDF-') && raw.includes('/Subtype /Image'));
      if (process.env.JEFF_VA_REVIEW_SAMPLE) await pdf.saveAs(process.env.JEFF_VA_REVIEW_SAMPLE);
    }
    await page.click('#yearReviewLater');
    assert.equal(await page.evaluate(()=>Number(localStorage.getItem('jeff-va-review:test-owner:2026'))-Date.now()),86400000);
    await page.clock.setFixedTime(new Date('2027-01-02T02:01:00Z'));
    await go('/dashboard');
    await page.waitForSelector('#yearReviewDialog[open]');
    await page.selectOption('#yearReviewYear','2027');
    assert.equal(await page.locator('#yearReviewMonths tbody tr').count(),1);
    assert.equal(await page.textContent('#yearReviewNet'),'PHP 500.00');
    await page.setViewportSize({width:390,height:740});
    assert.ok(await page.locator('#yearReviewDialog').evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    await page.click('#yearReviewClose');
    await page.setViewportSize({width:1280,height:800});
    await page.clock.setFixedTime(new Date('2026-12-04T02:00:00Z'));
    await page.evaluate(()=>localStorage.setItem('jeff-va-review:test-owner:2025',String(Number.MAX_SAFE_INTEGER)));
    records = {};
    console.log('PASS yearly review, year boundaries, net, reminder, mobile layout and year-to-date.');
    await go('/reports/weekly');
    assert.equal(new URL(page.url()).pathname, current);
    assert.equal(await page.locator('#weeklyReportSummary').textContent(), 'No applications this week.');
    assert.equal(await page.locator('#weeklyReportDailyChart .weekly-report-day-track').first().evaluate(node => node.getBoundingClientRect().height), 4);
    assert.equal(await page.locator('#weeklyReportMetrics .weekly-report-stat-card').count(), 6);

    records = {
      weeklyActivityGoal: 6,
      applications: [
        { id: 'current', clientName: 'Current Studio', role: 'Designer', appliedDate: '2026-12-02', interviewDate: '2026-12-04', followUpDate: '2026-12-04', status: 'Offer', platform: 'Direct client', notes: 'Discuss handoff.' },
        { id: 'past', clientName: 'Earlier Studio', role: 'Assistant', appliedDate: '2026-11-24', status: 'Applied', platform: 'Direct client' }
      ]
    };
    await go('/reports/weekly/2026-11-31');
    assert.equal(new URL(page.url()).pathname, current);
    assert.match(await page.locator('#weeklyReportSummary').textContent(), /submitted 1 application/);
    assert.equal(await page.locator('#weeklyReportDailyChart .weekly-report-day-track').first().evaluate(node => node.getBoundingClientRect().height), 90);
    assert.match(await page.locator('#weeklyReportGoals').textContent(), /1 of 6 applications/);
    assert.equal(await page.locator('#weeklyReportMetrics svg[aria-hidden="true"]').count(), 6);
    assert.equal(await page.locator('#weeklyReportGoals .weekly-goal-percent').textContent(), '17%');
    assert.equal(await page.locator('#weeklyReportHistory').evaluate(el => getComputedStyle(el).color), 'rgb(255, 255, 255)');
    for (const [width, columns] of [[1440, 6], [1024, 3], [768, 3], [400, 2]]) {
      await page.setViewportSize({ width, height: 820 });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      const layout = await page.evaluate(() => {
        const nav = document.querySelector('.weekly-report-nav');
        const select = document.querySelector('#weeklyReportHistory');
        const canvas = document.createElement('canvas').getContext('2d');
        const style = getComputedStyle(select);
        canvas.font = style.font || '12px Inter';
        return {
          fits: document.scrollingElement.scrollWidth <= innerWidth,
          columns: getComputedStyle(document.querySelector('#weeklyReportMetrics')).gridTemplateColumns.split(' ').length,
          nav: getComputedStyle(nav).flexDirection,
          selectFits: select.clientWidth >= canvas.measureText(select.selectedOptions[0].text).width + 34
        };
      });
      assert.deepEqual(layout, { fits: true, columns, nav: width >= 1024 ? 'column' : 'row', selectFits: true }, `Layout at ${width}px`);
      await page.locator('.weekly-report-nav a[href="#weeklyReportEmails"]').click();
      await page.waitForFunction(() => document.querySelector('.weekly-report-nav [aria-current]').dataset.reportTarget === 'weeklyReportEmails').catch(async error => {
        const layout = await page.evaluate(() => ({
          y: scrollY, max: document.scrollingElement.scrollHeight - innerHeight,
          active: document.querySelector('.weekly-report-nav [aria-current]')?.dataset.reportTarget,
          section: document.querySelector('#weeklyReportEmails').getBoundingClientRect().top,
          nav: document.querySelector('.weekly-report-nav').getBoundingClientRect().top
        }));
        throw new Error(`Section highlight at ${width}px: ${JSON.stringify(layout)}`, { cause: error });
      });
      const sticky = await page.locator('.weekly-report-nav').evaluate(nav => nav.getBoundingClientRect().top);
      assert.ok(Math.abs(sticky - (width >= 1024 ? 12 : 0)) < 2, `Sticky navigation at ${width}px (${sticky})`);
    }
    await page.evaluate(() => window.scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' }));
    await page.waitForFunction(() => document.querySelector('.weekly-report-nav [aria-current]').dataset.reportTarget === 'weeklyReportNotes');
    const lightSurface = await page.locator('.weekly-report-nav').evaluate(node => getComputedStyle(node).backgroundColor);
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.waitForFunction(light => getComputedStyle(document.querySelector('.weekly-report-nav')).backgroundColor !== light, lightSurface);
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

    await page.locator('#previousWeeklyReport').click();
    assert.equal(new URL(page.url()).pathname, previous);
    assert.equal(await page.locator('#weeklyReportStatus').textContent(), 'Final');
    assert.match(await page.locator('#weeklyReportApplicationRows').textContent(), /Earlier Studio/);
    await page.locator('#nextWeeklyReport').click();
    assert.equal(new URL(page.url()).pathname, current);
    await page.goBack();
    assert.match(await page.locator('#weeklyReportApplicationRows').textContent(), /Earlier Studio/);
    await page.goForward();
    assert.match(await page.locator('#weeklyReportApplicationRows').textContent(), /Current Studio/);
    await go(previous);
    assert.equal(await page.locator('#weeklyReportHistory').inputValue(), '-1');
    await page.locator('#weeklyReportHistory').selectOption('0');
    assert.equal(new URL(page.url()).pathname, current);
    await page.locator('#previousWeeklyReport').click();
    await page.locator('#showCurrentWeeklyReport').click();
    assert.equal(new URL(page.url()).pathname, current);

    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('#mainSidebar').isVisible(), false);
    assert.equal(await page.locator('.weekly-report-nav').isVisible(), false);
    assert.equal(await page.locator('#weeklyReportDownloadMenuButton').isVisible(), false);
    assert.equal(await page.locator('#weeklyReportTitle').isVisible(), true);
    await page.emulateMedia({ media: 'screen' });
    await page.locator('#weeklyReportDownloadMenuButton').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-report-download="csv"]').click()
    ]);
    assert.match(download.suggestedFilename(), /2026-12-04\.csv$/);
    await page.locator('#emailActionResultAccept').click();
    if (fs.existsSync(pdfFixture)) {
      await page.locator('#weeklyReportDownloadMenuButton').click();
      const [pdf] = await Promise.all([
        page.waitForEvent('download', { timeout: 8000 }),
        page.locator('#downloadWeeklyReport').click()
      ]);
      assert.match(pdf.suggestedFilename(), /2026-12-04\.pdf$/);
      assert.equal(fs.readFileSync(await pdf.path()).subarray(0, 5).toString(), '%PDF-');
      await page.locator('#emailActionResultAccept').click();
      console.log('PASS existing weekly PDF export using the locally available jsPDF fixture.');
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('#weeklyReportDashboardLink').click();
    await page.locator('#applicationDashboardTab').click();
    const trigger = page.locator('#openWeeklyReport');
    const preview = page.locator('#weeklyReportPreview');
    await trigger.click();
    assert.equal(await preview.locator('.weekly-report-stat-card').count(), 6);
    assert.equal(await preview.locator('.weekly-report-stat-card svg[aria-hidden="true"]').count(), 6);
    assert.equal(await preview.locator('#weeklyReportPreviewEmpty').isVisible(), false);
    assert.equal(await preview.getByText('No change').count(), 0);
    assert.equal(await page.locator('#weeklyReportView').isVisible(), false);
    for (let index = 0; index < 4; index++) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement === document.body || document.activeElement.closest('dialog')?.id === 'weeklyReportPreview'), true);
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement.id === 'openWeeklyReport');
    await trigger.click();
    await preview.getByRole('button', { name: 'Close weekly report preview' }).click();
    await preview.waitFor({ state: 'hidden' });
    await trigger.click();
    await page.mouse.click(5, 5);
    await preview.waitFor({ state: 'hidden' });
    await trigger.click();
    await preview.getByRole('link', { name: 'View full report' }).click();
    assert.equal(new URL(page.url()).pathname, current);
    assert.equal(await page.locator('#weeklyReportTitle').isVisible(), true);
    records = {};
    await go('/dashboard');
    await page.locator('#applicationDashboardTab').click();
    await trigger.click();
    await preview.locator('#weeklyReportPreviewEmpty').waitFor();
    for (const [width, height] of [[1440, 739], [390, 844]]) {
      await page.setViewportSize({ width, height });
      assert.equal(await preview.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight), true);
    }
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS weekly report routes, sample data, responsive layout, sticky navigation, preview, print visibility and CSV download.');
})().catch(error => { console.error(error); process.exitCode = 1; });
