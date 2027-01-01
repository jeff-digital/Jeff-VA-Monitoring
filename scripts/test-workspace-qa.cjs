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
      if (url.pathname === '/api/news') {
        const articles = url.searchParams.get('category') === 'remote-work'
          ? Array.from({ length: 10 }, (_, index) => ({ title: `Sample news ${index + 1}`, url: `https://example.test/news-${index + 1}`, description: 'A sample article.' }))
          : [];
        return route.fulfill({ json: { articles } });
      }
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
    // Annual review has its own tests and otherwise blocks workspace controls.
    await page.addInitScript(() => localStorage.setItem('jeff-va-review:qa-owner:2025', String(Date.now() + 86400000)));
    if (process.argv.includes('--tablet-settings')) {
      const trigger = page.locator('#utilityMenuButton');
      const settings = page.locator('#settingsButton');
      const dialog = page.locator('#settingsModal');
      async function verifySettings(expanded) {
        if (expanded) await page.locator('#mobileMenu').click();
        await page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight);
          const nav = document.querySelector('#mainSidebar .main-nav');
          nav.scrollTop = nav.scrollHeight;
        });
        await trigger.locator('.sidebar-label').waitFor({ timeout: 2000 });
        const bounds = await trigger.boundingBox();
        assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= page.viewportSize().height, 'Settings outside viewport');
        await trigger.click({ timeout: 2500 });
        await settings.click({ timeout: 2500 });
        await dialog.waitFor({ timeout: 2500 });
        await page.locator('#closeSettingsModal').click();
        await dialog.waitFor({ state: 'hidden' });
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      for (const [width,height] of [[768,1024],[1024,640],[1180,768]]) {
        await page.setViewportSize({width,height});
        for (const view of Object.keys(routes)) await check(view + ' at ' + width, async () => {
          await go(view);
          if (view === 'account') {
            await dialog.waitFor();
            await page.locator('#closeSettingsModal').click();
          }
          await verifySettings(false);
          if (width <= 1100) await verifySettings(true);
        });
        console.log(width, 'checked', Object.keys(routes).length, 'routes', failures);
      }
      assert.deepEqual([...new Set([...failures, ...errors])], []);
      return;
    }
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const view of Object.keys(routes)) await check(`${view} (${width}px)`, async () => {
        await go(view);
        assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), 'Page overflows horizontally');
        if (view === 'news') {
          await page.locator('#newsLiveGrid[aria-busy="false"] .news-empty').waitFor();
          const centered = await page.locator('.news-empty').evaluate(card => {
            const feed = card.closest('.news-feed-scroll').getBoundingClientRect();
            const box = card.getBoundingClientRect();
            return Math.abs(box.left + box.width / 2 - feed.left - feed.width / 2) < 2
              && Math.abs(box.top + box.height / 2 - feed.top - feed.height / 2) < 2;
          });
          assert.ok(centered, 'Empty news card is centered within the feed');
        }
        if (view === 'daily-task') {
          const history = page.locator('.daily-task-history-panel');
          if (await history.getAttribute('open') === null) await history.locator('summary').click();
          const cardsFillWidth = await history.evaluate(panel => {
            const header = document.querySelector('.topbar').getBoundingClientRect();
            return [panel, document.querySelector('.daily-task-list-panel')].every(card => {
              const bounds = card.getBoundingClientRect();
              return Math.abs(bounds.left - header.left) < 2 && Math.abs(bounds.right - header.right) < 2;
            });
          });
          assert.ok(cardsFillWidth, 'Both Daily Tasks cards match the header width');
          for (const name of ['.daily-task-empty', '.daily-task-history-empty']) {
            const empty = page.locator(name);
            await empty.waitFor();
            assert.ok((await empty.boundingBox()).height < 90, `${name} remains compact`);
            const offset = await empty.evaluate(message => {
              const bounds = message.getBoundingClientRect();
              const list = message.parentElement;
              const card = list.closest('.panel').getBoundingClientRect();
              const controls = list.previousElementSibling.getBoundingClientRect();
              return {
                x: (bounds.left + bounds.right - card.left - card.right) / 2,
                y: (bounds.top + bounds.bottom - controls.bottom - card.bottom) / 2
              };
            });
            assert.ok(Math.abs(offset.x) < 2 && Math.abs(offset.y) < 12,
              `${name} centered below controls: ${JSON.stringify(offset)}`);
          }
          if (width >= 1001) {
            const historyEnd = await history.evaluate(panel => innerHeight - panel.getBoundingClientRect().bottom);
            assert.ok(historyEnd >= 0 && historyEnd < 40, 'Daily Tasks fills the desktop workspace');
            const tasks = page.locator('.daily-task-list-panel');
            const openHeight = (await tasks.boundingBox()).height;
            await history.locator('summary').click();
            assert.ok((await tasks.boundingBox()).height > openHeight, 'Tasks fills the space when History is collapsed');
          }
        }
      });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await check('Dashboard, report preview, global search and notifications', async () => {
      await go('dashboard');
      for (const [width, height] of [[1440, 739], [1366, 650], [1100, 720], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        const fits = await page.locator('#clientDashboardContent').evaluate(content => {
          const bounds = selector => content.querySelector(selector).getBoundingClientRect();
          const tasks = bounds('.client-dashboard-tasks');
          const attention = bounds('.client-dashboard-attention');
          return document.documentElement.scrollHeight <= innerHeight
            && content.scrollHeight <= content.clientHeight + 1
            && Math.abs(tasks.bottom - attention.bottom) < 2
            && attention.top >= bounds('[aria-labelledby="clientDashboardHoursTitle"]').bottom
            && [...content.querySelectorAll('.client-dashboard-panel')].every(panel => {
              const box = panel.getBoundingClientRect();
              return box.height >= 80 && box.bottom <= innerHeight && box.right <= innerWidth;
            });
        });
        assert.ok(fits, 'Client dashboard fits ' + width + 'x' + height);
      }
      await page.locator('#applicationDashboardTab').click();
      assert.equal(await page.locator('#applicationDashboardTab').getAttribute('aria-selected'), 'true');
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await page.waitForFunction(() => getComputedStyle(document.body).colorScheme === 'dark');
      await page.evaluate(() => Promise.all(document.querySelector('#applicationDashboardPanel').getAnimations({ subtree: true })
        .filter(animation => animation instanceof CSSTransition).map(animation => animation.finished.catch(() => {}))));
      const contrast = await page.evaluate(() => {
        function luminance(rgb) {
          return rgb.match(/\d+/g).slice(0, 3).reduce((sum, channel, i) => {
            const c = Number(channel) / 255;
            return sum + [0.2126, 0.7152, 0.0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
          }, 0);
        }
        const panel = document.querySelector('#applicationDashboardPanel');
        return ['#openWeeklyReport', '.dashboard-overview-tabs [aria-pressed="true"]', '.recent-panel .status-pill', '.stat-card svg'].map(selector => {
          const style = getComputedStyle(panel.querySelector(selector));
          const ratio = (luminance(style.color) + .05) / (luminance(style.backgroundColor) + .05);
          return [selector, Math.max(ratio, 1 / ratio)];
        });
      });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
      for (const [selector, ratio] of contrast) assert.ok(ratio >= 4.5, selector + ' dark contrast ' + ratio);
      for (const [width, height] of [[1440, 739], [1366, 650], [1100, 720], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        for (const section of [1, 0]) {
          await page.locator('[data-overview-section="' + section + '"]').click();
          const fits = await page.locator('#applicationDashboardPanel').evaluate(panel => {
            const cards = panel.querySelectorAll('.weekly-report-banner, .stat-grid, .recent-panel, .interview-calendar-panel, .application-progress-ai, #applicationOverviewCarousel');
            return document.documentElement.scrollHeight <= innerHeight && panel.scrollWidth <= panel.clientWidth
              && [...cards].every(card => card.getBoundingClientRect().bottom <= innerHeight && card.getBoundingClientRect().top >= 0);
          });
          assert.ok(fits, 'Application dashboard fits ' + width + 'x' + height + ' section ' + section);
        }
      }
      await page.locator('#openWeeklyReport').click();
      assert.equal(await page.locator('#weeklyReportPreviewStatus').textContent(), 'In progress');
      await page.keyboard.press('Escape');
      await page.locator('#openQuickSearch').click();
      for (const [view, icon] of Object.entries({ applications: 'file-lines', 'to-apply': 'clipboard-list', hired: 'user-check', subscriptions: 'arrows-rotate' })) {
        assert.equal(await page.locator(`#mainSidebar [data-view="${view}"] .fa-${icon}`).count(), 1);
        assert.equal(await page.locator(`[data-quick-page="${view}"] svg[data-icon="${icon}"][aria-hidden="true"]`).count(), 1);
      }
      await page.locator('#quickSearchInput').fill('QA Studio');
      const searchSize = () => page.locator('#quickSearchModal').evaluate(el => [el.offsetWidth, el.offsetHeight]);
      const initialSize = await searchSize();
      await page.locator('#researchModeTab').click();
      assert.deepEqual(await searchSize(), initialSize);
      await page.locator('#researchPrompt').fill('Unsent sample');
      await page.locator('#appSearchModeTab').click();
      assert.equal(await page.locator('#quickSearchInput').inputValue(), 'QA Studio');
      await page.locator('#researchModeTab').click();
      assert.equal(await page.locator('#researchPrompt').inputValue(), 'Unsent sample');
      await page.locator('#appSearchModeTab').click();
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
    await check('Workspace labels and application filters', async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await go('applications');
      assert.equal(await page.locator('#statusFilter').inputValue(), '');
      assert.equal(await page.locator('#applicationDateSort').inputValue(), 'all');
      await page.locator('[data-application-status-chip="Interview"]').click();
      assert.equal(await page.locator('#applicationListLabel').textContent(), '0 of 1');
      await page.locator('#mainSidebar [data-view="inbox"]').click();
      await page.getByText('No saved emails', { exact: true }).waitFor();
      assert.match(await page.title(), /Email inbox \| Jeff VA/);
      await page.locator('#mainSidebar [data-view="applications"]').click();
      assert.equal(await page.locator('#statusFilter').inputValue(), 'Interview');
      await page.locator('#clearApplicationFilters').click();
      assert.equal(await page.locator('#applicationListLabel').textContent(), '1 of 1');
      await go('news');
      await page.locator('#openTrendTracker').click();
      assert.match(await page.title(), /Social Trends \| Jeff VA/);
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
      if (view === 'news') {
        await page.getByText('Sample news 1', { exact: true }).waitFor();
        const startsAtTop = await page.locator('.news-lead-layout').evaluate(lead =>
          lead.getBoundingClientRect().top - lead.closest('.news-feed-scroll').getBoundingClientRect().top < 30);
        assert.ok(startsAtTop, 'Populated news begins at the top of the feed');
      }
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
      const active = page.locator('[data-subscription-status="active"]');
      const background = () => active.evaluate(card => getComputedStyle(card).backgroundImage);
      const navy = await background();
      assert.match(navy, /linear-gradient/);
      for (const filter of ['active', 'all']) {
        await active.click();
        assert.equal(await page.locator('#subscriptionFilter').inputValue(), filter);
        assert.equal(await background(), navy, 'Active card keeps its navy background');
        assert.equal(await active.locator('strong').evaluate(el => getComputedStyle(el).color), 'rgb(255, 255, 255)');
      }
      await page.locator('.subscription-card-menu summary').click();
      await page.locator('.subscription-card-menu [data-subscription-edit]').click();
      await page.locator('#subscriptionEditor').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('#subscriptionEditor').waitFor({ state: 'hidden' });
      await page.locator('#subscriptionSearch').fill('something absent');
      assert.doesNotMatch(await page.locator('#subscriptionList').textContent(), /QA subscription/);
    });
    await check('Career Tools switching', async () => {
      await go('documents');
      assert.equal(await page.locator('[data-documents-tab="invoices"] .fa-file-invoice[aria-hidden="true"]').count(), 1);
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
      assert.match(await page.title(), /Settings & account/);
      assert.equal(await page.locator('#accountSignInProvider').textContent(), 'Email and password');
      for (const section of await page.locator('[data-settings-section]').all()) {
        await section.click();
        assert.equal(await section.getAttribute('aria-pressed'), 'true');
      }
    });
    assert.deepEqual([...new Set([...failures, ...errors])], []);
    console.log(`PASS: ${Object.keys(routes).length} workspace views at desktop and mobile widths, plus workflow interactions.`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
