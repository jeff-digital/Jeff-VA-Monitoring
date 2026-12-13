const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../android/design-preview/node_modules/@playwright/test');

const frontend = path.resolve(__dirname, '../src/frontend');
const markup = fs.readFileSync(path.join(frontend, 'index.html'), 'utf8').match(/<dialog[^>]+id="emailDetailModal"[\s\S]+?<\/dialog>/)[0];
const source = fs.readFileSync(path.join(frontend, 'js/modules/04-gmail.js'), 'utf8');
const viewer = source.slice(source.indexOf('  function openEmailDetail('), source.indexOf('  function applyEmailTemplate('));
const textRenderer = source.slice(source.indexOf('  function emailContentText('), source.indexOf('  function collectGmailMessageBodies('));

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 750 } });
    await page.setContent('<dialog id="applicationEmailsModal"></dialog><dialog id="clientModal"></dialog>' + markup);
    await page.addStyleTag({ path: path.join(frontend, 'css/styles.css') });
    await page.addScriptTag({ content: `
      const $ = selector => document.querySelector(selector);
      const data = { applications: [], emails: [
        {id:'newsletter', gmailId:'gmail-example', source:'gmail', from:'News <noreply@example.test>', to:'Reader <reader@example.test>', subject:'December update', date:'2026-12-13', body:'  First paragraph.\\r\\n\\r\\n   \\r\\n\\r\\nSecond paragraph.  '},
        {id:'received', from:'Client <client@example.test>', subject:'Project update', date:'2026-12-13', body:'Plain text only.'},
        {id:'sent', direction:'sent', to:'client@example.test', subject:'Sent update', date:'2026-12-13', body:'Sent text.'},
        {id:'long', from:'Client <client@example.test>', to:'Reader <' + 'long'.repeat(20) + '@example.test>', subject:'Long update', body:'A line of the message.\\n'.repeat(125)}
      ] };
      const emailDate = date => date, emailTime = () => '5:01 PM';
      const extractEmailAddress = value => /<([^>]+)>/.exec(value || '')?.[1] || value || '';
      const isEmailAddress = value => value.includes('@'), isSentEmail = email => email.direction === 'sent';
      const markInboxEmailOpened = () => {};
      ${textRenderer}
      ${viewer}
      window.openFixture = openEmailDetail;
    ` });
    const open = id => page.evaluate(id => window.openFixture(id), id);
    const close = () => page.getByRole('button', { name: 'Close message' }).click();
    const body = page.locator('#emailDetailBody');
    await open('newsletter');
    assert.equal(await page.locator('#emailDetailTo').textContent(), 'Reader <reader@example.test>');
    assert.equal(await page.locator('#emailDetailDate').textContent(), '2026-12-13 · 5:01 PM');
    assert.equal(await page.getByRole('button', { name: 'Reply' }).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Show formatting' }).count(), 0);
    assert.equal(await body.textContent(), 'First paragraph.\n\nSecond paragraph.');
    assert.ok((await body.boundingBox()).height < 100, 'Short messages have no minimum-height box');
    assert.equal(await page.locator('#emailDetailModal .modal-actions').isVisible(), false);
    assert.ok(await page.locator('#emailDetailModal').evaluate(modal => {
      const bounds = modal.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight;
    }), 'The message dialog fits the mobile viewport');
    await close();
    await open('received');
    assert.equal(await body.textContent(), 'Plain text only.');
    assert.equal(await page.locator('#emailDetailTo').textContent(), 'Not available');
    assert.equal(await page.getByRole('button', { name: 'Reply' }).count(), 1);
    await close();
    await open('sent');
    assert.equal(await page.locator('#emailDetailTo').textContent(), 'client@example.test');
    assert.equal(await page.getByRole('button', { name: 'Reply' }).count(), 0);
    await close();
    await open('long');
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 750 });
      const metaFits = await page.locator('.email-detail-meta').evaluate(meta => {
        const labels = [...meta.querySelectorAll('dt')].map(label => label.getBoundingClientRect());
        const values = [...meta.querySelectorAll('dd')].map(value => value.getBoundingClientRect());
        return values.every((value, index) => value.left === values[0].left
          && value.top === labels[index].top && value.left - labels[index].right >= 12
          && value.right <= meta.getBoundingClientRect().right);
      });
      assert.ok(metaFits, `Email details align and wrap at ${width}px`);
    }
    assert.ok(await body.evaluate(element => element.scrollHeight > element.clientHeight));
    await body.evaluate(element => { element.scrollTop = element.scrollHeight; });
    assert.ok(await body.evaluate(element => element.scrollTop > 0));
    await close();
    console.log('Email viewer passed: plain text, compact spacing, long-message scrolling, recipients, and reply availability.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
