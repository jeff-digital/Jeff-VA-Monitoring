// Use the complete browser bundle with synthetic data. All service requests stay in the test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../android/design-preview/node_modules/@playwright/test');

const root = path.resolve(__dirname, '../src/frontend');
const origin = 'https://workspace-qa.test';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const records = {
  applications: [
    { id: 'app', clientName: 'QA Studio', role: 'Assistant', appliedDate: '2026-12-02', status: 'Applied', platform: 'Direct client' },
    { id: 'client', clientName: 'QA Client', role: 'Assistant', appliedDate: '2026-12-01', status: 'Active client', contractStatus: 'Active' }
  ],
  walletEntries: [{ id: 'income', type: 'income', date: '2026-12-02', description: 'QA payment', account: 'wise', cents: 50000 }],
  subscriptions: [{ id: 'sub', name: 'QA subscription', account: 'qa@example.test', expiryDate: '2026-12-16' }]
};
const routes = {
  dashboard: '/dashboard', 'weekly-report': '/reports/weekly/2026-11-30', 'daily-task': '/daily-task',
  applications: '/applications', 'to-apply': '/to-apply', news: '/news', 'social-trends': '/social-trends',
  hired: '/hired', inbox: '/inbox', documents: '/documents', subscriptions: '/subscriptions', wallet: '/wallet', account: '/account'
};

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage({ timezoneId: 'Asia/Manila', reducedMotion: 'reduce' });
    const errors = [];
    const failures = [];
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(`${new URL(page.url()).pathname}: ${error.message}`));
    await page.clock.setFixedTime(new Date('2026-12-06T07:00:00Z'));
    await page.addInitScript(() => {
      localStorage.setItem('jeff-va-weekly-report-seen-v1', '2026-11-30|2026-12-06');
      const user = { id: 'qa-owner', email: 'qa@example.test', app_metadata: { provider: 'email' }, user_metadata: {} };
      const session = { user, access_token: 'synthetic-session' };
      window.supabase = { createClient: () => ({
        auth: {
          getSession: async () => ({ data: { session } }),
          refreshSession: async () => ({ data: { session } }),
          onAuthStateChange() {}
        },
        channel() { return { on() { return this; }, subscribe() { return this; } }; },
        removeChannel() {}
      }) };
    });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/api/workspace') return route.fulfill({ json: { backend: 'd1', data: records, revision: 'qa' } });
      if (url.pathname === '/api/news') return route.fulfill({ json: { articles: [] } });
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { configured: false } });
      const isPage = Object.values(routes).includes(url.pathname) || url.pathname.startsWith('/reports/weekly/');
      const asset = isPage ? path.join(root, 'index.html') : path.resolve(root, '.' + url.pathname);
      if (!fs.existsSync(asset) || !fs.statSync(asset).isFile()) return route.abort();
      return route.fulfill({ path: asset, contentType: types[path.extname(asset)] || 'application/octet-stream' });
    });
    async function go(view) {
      await page.goto(origin + routes[view], { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('body.authenticated:not(.workspace-starting)');
      await page.locator(`[data-view-panel="${view}"].active`).waitFor();
    }
    async function check(name, action) {
      try { await action(); } catch (error) { failures.push(`${name}: ${error.message.split('\n')[0]}`); }
    }
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const view of Object.keys(routes)) await check(`${view} (${width}px)`, async () => {
        await go(view);
        assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), 'Page overflows horizontally');
      });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await check('Dashboard, report preview, global search and notifications', async () => {
      await go('dashboard');
      await page.locator('#applicationDashboardTab').click();
      assert.equal(await page.locator('#applicationDashboardTab').getAttribute('aria-selected'), 'true');
      await page.locator('#openWeeklyReport').click();
      assert.equal(await page.locator('#weeklyReportPreviewStatus').textContent(), 'In progress');
      await page.keyboard.press('Escape');
      await page.locator('#openQuickSearch').click();
      await page.locator('#quickSearchInput').fill('QA Studio');
      await page.keyboard.press('Escape');
      await page.locator('#notificationButton').click();
      await page.locator('#notificationPanel').waitFor();
    });
    await check('Weekly report Sunday cutoff', async () => {
      await go('weekly-report');
      assert.equal(await page.locator('#weeklyReportStatus').textContent(), 'In progress');
      await page.locator('#previousWeeklyReport').click();
      assert.equal(await page.locator('#weeklyReportStatus').textContent(), 'Final');
    });
    await check('Applications search', async () => {
      await go('applications');
      assert.match(await page.locator('#applicationList').textContent(), /QA Studio/);
      await page.locator('#applicationSearch').fill('something absent');
      assert.doesNotMatch(await page.locator('#applicationList').textContent(), /QA Studio/);
    });
    await check('Daily tasks date and filter', async () => {
      await go('daily-task');
      await page.locator('[data-task-date-step="-1"]').click();
      assert.equal(await page.locator('#dailyTaskDate').inputValue(), '2026-12-05');
      await page.locator('#dailyTaskToday').click();
      assert.equal(await page.locator('#dailyTaskDate').inputValue(), '2026-12-06');
      await page.locator('[data-task-filter="completed"]').click();
      assert.equal(await page.locator('[data-task-filter="completed"]').getAttribute('aria-pressed'), 'true');
    });
    for (const [view, selector, option] of [
      ['to-apply', '#toApplySort', 'title-asc'], ['news', '#newsCategory', 'remote-work'],
      ['social-trends', '#socialTrendPlatformFilter', 'TikTok'], ['hired', '#hiredStatusFilter', 'Active'],
      ['inbox', '#emailDateSort', 'all']
    ]) await check(`${view} filter`, async () => {
      await go(view);
      const select = page.locator(selector);
      const trigger = page.locator(`${selector} + .application-select-trigger`);
      if (await trigger.isVisible()) {
        const label = await select.locator(`option[value="${option}"]`).textContent();
        await trigger.click();
        await page.getByRole('option', { name: label.trim(), exact: true }).click();
      } else {
        await select.selectOption(option);
      }
      assert.equal(await page.locator(selector).inputValue(), option);
    });
    await check('Active client details', async () => {
      await go('hired');
      await page.locator('[data-hired-select="client"]').first().click();
      await page.locator('#hiredView.client-focused #hiredDetailPanel').waitFor();
      assert.match(await page.locator('#hiredDetailPanel').textContent(), /QA Client/);
      assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
    });
    await check('Wallet period and type filters', async () => {
      await go('wallet');
      await page.locator('#walletReportPeriod').selectOption('week');
      assert.ok(await page.locator('#walletReportWeek').isVisible());
      await page.locator('[data-wallet-type="expense"]').click();
      assert.equal(await page.locator('[data-wallet-type="expense"]').getAttribute('aria-pressed'), 'true');
    });
    await check('Subscriptions search', async () => {
      await go('subscriptions');
      assert.match(await page.locator('#subscriptionList').textContent(), /QA subscription/);
      await page.locator('#subscriptionSearch').fill('something absent');
      assert.doesNotMatch(await page.locator('#subscriptionList').textContent(), /QA subscription/);
    });
    await check('Career Tools switching', async () => {
      await go('documents');
      for (const tab of await page.locator('[data-documents-tab]').all()) {
        const key = await tab.getAttribute('data-documents-tab');
        await tab.click();
        await page.locator(`[data-documents-panel="${key}"]`).waitFor();
      }
    });
    await check('Settings sections', async () => {
      await go('dashboard');
      await page.locator('#utilityMenuButton').click();
      await page.locator('#settingsButton').click();
      for (const section of await page.locator('[data-settings-section]').all()) {
        await section.click();
        assert.equal(await section.getAttribute('aria-pressed'), 'true');
      }
    });
    assert.deepEqual([...new Set([...failures, ...errors])], []);
    console.log(`PASS: ${Object.keys(routes).length} workspace views at desktop and mobile widths, plus workflow interactions.`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
