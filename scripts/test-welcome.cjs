// Run the real sign-in UI offline with synthetic responses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../android/design-preview/node_modules/@playwright/test');
const root = path.resolve(__dirname, '../src/frontend');
const origin = 'https://welcome.test';

async function check(browser, scenario) {
  const saved = scenario === 'restore';
  const page = await browser.newPage({
    reducedMotion: scenario === 'reduced' ? 'reduce' : 'no-preference',
    viewport: { width: saved ? 390 : 1440, height: 800 }
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-06T07:00:00Z'));
  await page.addInitScript(saved => {
    const user = { id: 'qa-owner', email: 'qa@example.test', app_metadata: { provider: 'email' }, user_metadata: {} };
    const session = { user, access_token: 'synthetic' };
    const ready = new Promise(resolve => { window.resolveSession = resolve; });
    window.supabase = { createClient: () => ({
      auth: {
        async getSession() { await ready; return { data: { session: saved || window.loggedIn ? session : null } }; },
        async setSession() { window.loggedIn = true; return { data: { user, session } }; },
        onAuthStateChange() {}
      },
      channel() { return { on() { return this; }, subscribe() { return this; } }; },
      removeChannel() {}
    }) };
    window.earlyFrames = [];
    function observe() {
      const shell = document.querySelector('#workspaceShell');
      const welcome = document.querySelector('#welcomeTransition');
      if (shell && (document.body.classList.contains('workspace-starting') || !welcome.hidden)
          && shell.getClientRects().length && getComputedStyle(shell).opacity !== '0') {
        window.earlyFrames.push([document.readyState, document.body.className, welcome.className, shell.hidden]);
      }
      requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
  }, saved);
  const dataReady = Promise.withResolvers();
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/auth/login') return route.fulfill({ json: { access_token: 'synthetic', refresh_token: 'synthetic' } });
    if (url.pathname === '/api/workspace') {
      await dataReady.promise;
      if (scenario === 'failure') return route.fulfill({ status: 400, json: { error: 'Unavailable' } });
      return route.fulfill({ json: { backend: 'd1', data: {}, revision: 'qa' } });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { configured: false } });
    const file = path.join(root, url.pathname === '/dashboard' ? 'index.html' : url.pathname);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
    return route.fulfill({ path: file });
  });
  await page.goto(origin + '/dashboard', { waitUntil: 'domcontentloaded' });
  await page.locator('#workspaceStartup').waitFor();
  const shell = page.locator('#workspaceShell');
  assert.equal(await shell.isVisible(), false);
  // Make the exit longer than the old fixed timer and check the full fade.
  if (scenario === 'fast') {
    await page.addStyleTag({ content: '#welcomeTransition { transition-duration: 600ms !important }' });
    await page.locator('#welcomeTransition').evaluate(element => {
      let start;
      new MutationObserver(() => {
        if (element.classList.contains('is-leaving')) start = performance.now();
        if (element.hidden && start) window.fadeDuration = performance.now() - start;
      }).observe(element, { attributes: true });
    });
  }
  await page.evaluate(() => window.resolveSession());
  if (!saved) {
    await page.fill('#loginUsername', 'qa@example.test');
    await page.fill('#loginPassword', 'example-only');
    await page.click('.login-submit');
    await page.locator('#welcomeTransition.is-visible').waitFor();
    if (scenario === 'slow') await page.waitForTimeout(1200);
    assert.equal(await shell.isVisible(), false);
  } else {
    await page.getByText('Loading workspace data…', { exact: true }).waitFor();
    assert.equal(await shell.isVisible(), false);
  }
  dataReady.resolve();
  if (scenario === 'failure') {
    await page.getByText('Could not load workspace data', { exact: true }).waitFor();
    assert.equal(await shell.isVisible(), false);
  } else {
    await page.locator('body.authenticated:not(.workspace-starting) #dashboardView.active').waitFor();
    assert.ok(await page.locator('#welcomeTransition').isHidden());
  }
  assert.deepEqual(await page.evaluate(() => window.earlyFrames.slice(0, 3)), []);
  if (scenario === 'fast') {
    const duration = await page.evaluate(() => window.fadeDuration);
    assert.ok(duration > 550, 'Expected full exit fade, measured ' + duration + 'ms');
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS welcome screen:', scenario);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const scenario of ['fast', 'slow', 'restore', 'reduced', 'failure']) await check(browser, scenario);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
