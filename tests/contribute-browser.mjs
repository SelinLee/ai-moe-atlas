import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { forms, issueURL } from '../src/lib/contribution.mjs';
const origin = process.env.ATLAS_TEST_URL ?? 'http://127.0.0.1:4322/ai-moe-atlas';
const repo = 'https://github.com/SelinLee/ai-moe-atlas';
await mkdir('.qa', { recursive: true });
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }), headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
const page = await context.newPage();
const errors = [], external = [];
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => { if (r.url().startsWith(origin) && r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
page.on('request', r => { if (!r.url().startsWith(origin) && !r.url().startsWith('data:')) external.push(r.url()); });
// The page only composes a GitHub issue link; window.open is stubbed so the
// test never contacts github.com and can read the exact composed URL.
await page.addInitScript(() => {
  window.__opened = [];
  window.open = url => { window.__opened.push(String(url)); return null; };
});
const opened = async index => new URL((await page.evaluate(() => window.__opened))[index]);
const review = JSON.parse(await readFile('content/research/2026-12-29/notebooklm-image-rights.json', 'utf8'));
try {
  for (const lang of ['zh', 'en', 'ja']) {
    console.log(`Contribute ${lang}: lead, correction and rights forms`);
    await page.goto(`${origin}/${lang}/contribute/`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { window.__opened = []; });
    // Required fields gate the link; an empty submission composes nothing.
    await page.locator('#lead-form button[type=submit]').click();
    assert.equal((await page.evaluate(() => window.__opened)).length, 0);
    await page.fill('#lead-source', 'https://www.bilibili.com/video/BV1tE9XBbErS/');
    await page.selectOption('#lead-ai', 'DeepSeek');
    await page.locator('#lead-known').evaluate(e => e.open = true);
    await page.fill('#lead-creator', '未知');
    await page.locator('#lead-form button[type=submit]').click();
    const leadURL = await opened(0);
    assert.ok(leadURL.href.startsWith(`${repo}/issues/new?template=source.yml`));
    assert.equal(leadURL.searchParams.get('source'), 'https://www.bilibili.com/video/BV1tE9XBbErS/');
    assert.equal(leadURL.searchParams.get('ai'), 'DeepSeek');
    assert.equal(leadURL.searchParams.get('creator'), '未知');
    assert.equal(leadURL.searchParams.get('rights'), null);
    assert.ok((await page.locator('#lead-status').textContent()).length > 0);

    await page.selectOption('#correction-entry', { index: 1 });
    await page.fill('#correction-details', 'Creator attribution is wrong.');
    await page.locator('#correction-form button[type=submit]').click();
    const correctionURL = await opened(1);
    assert.equal(correctionURL.searchParams.get('template'), 'correction.yml');
    assert.match(correctionURL.searchParams.get('entry'), /^https:\/\/selinlee\.github\.io\/ai-moe-atlas\//);
    assert.equal(correctionURL.searchParams.get('details'), 'Creator attribution is wrong.');
    assert.ok((await page.locator('#correction-status').textContent()).length > 0);

    await page.selectOption('#rights-entry', { index: 1 });
    await page.selectOption('#rights-role', 'creator');
    await page.check('#rights-form input[value="featured"]');
    await page.check('#rights-form input[value="intro-card"]');
    await page.selectOption('#rights-decision', 'allowed');
    await page.fill('#rights-evidence', 'LICENSE-ARTWORK in my repository');
    await page.locator('#rights-form button[type=submit]').click();
    const rightsURL = await opened(2);
    assert.equal(rightsURL.searchParams.get('template'), 'rights.yml');
    assert.equal(rightsURL.searchParams.get('role'), 'creator');
    assert.equal(rightsURL.searchParams.get('scope'), 'featured, intro-card');
    assert.equal(rightsURL.searchParams.get('decision'), 'allowed');
    assert.equal(rightsURL.searchParams.get('evidence'), 'LICENSE-ARTWORK in my repository');
    assert.equal(rightsURL.searchParams.get('contact'), null);
    assert.ok((await page.locator('#rights-status').textContent()).length > 0);
    // Unselected uses are never implied by a confirmation.
    assert.equal(await page.locator('#rights-form input[value="lineup-card"]').isChecked(), false);
    // Every purpose the atlas reviews is offered in the confirmation form.
    assert.equal(await page.locator('#rights-form input[name=scope]:enabled').count(), 8);
    assert.equal(await page.locator('#picture-uses input:disabled').count(), 2);
    await page.screenshot({ path: `.qa/contribute-${lang}.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${origin}/${lang}/contribute/`, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `Mobile overflow: ${lang}/contribute/`);
    await page.screenshot({ path: `.qa/contribute-${lang}-mobile.png`, fullPage: false });
    const file = review.files.at(-1);
    const entry = `https://selinlee.github.io/ai-moe-atlas/${lang}/characters/hiro3-gemini-notebook/`;
    const entryForm = `${origin}/${lang}/contribute/?artwork=`;
    await page.goto(entryForm + file.key + '&role=creator&scope=featured&decision=allowed&evidence=forged#rights-title');
    assert.equal(page.url(), entryForm + file.key + '#rights-title');
    assert.equal(await page.inputValue('#rights-entry'), entry);
    assert.equal(await page.inputValue('#rights-artwork'), file.key);
    assert.equal(await page.locator('#rights-artwork option').count(), 12);
    assert.equal(await page.locator('[data-inspect-artwork]').getAttribute('href'), entry + '#creator-file-11');
    assert.equal(await page.locator('[data-file-label]').textContent(), review.subjects[0].images.at(-1).label[lang] + ' · 1983 × 793');
    await page.locator('[data-artwork-summary] summary').click();
    assert.equal(await page.locator('[data-file-hash]').innerText(), file.sha256);
    assert.equal(await page.locator('#picture-uses input:enabled').count(), 2);
    assert.equal(await page.locator('#rights-form input:checked').count(), 0);
    for (const key of ['role', 'decision', 'evidence']) assert.equal(await page.inputValue('#rights-' + key), '');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.selectOption('#rights-role', 'creator');
    await page.selectOption('#rights-decision', 'allowed');
    await page.fill('#rights-evidence', 'Example for local tests only.');
    await page.click('#rights-form [type=submit]');
    assert.equal(await page.evaluate(() => window.__opened.length), 0);
    await page.check('#rights-form input[value="avatar-detail-only"]');
    await page.click('#rights-form [type=submit]');
    const draft = await opened(0);
    assert.equal(draft.searchParams.get('scope'), 'avatar-detail-only');
    assert.equal(draft.searchParams.get('entry'), entry + '#creator-file-11');
    assert.equal(draft.searchParams.get('artwork'), [file.key, file.coverPost, 'SHA-256 ' + file.sha256].join(' · '));
    await page.selectOption('#rights-artwork', review.files[0].key);
    assert.equal(await page.inputValue('#rights-decision'), '');
    assert.equal(await page.inputValue('#rights-evidence'), '');
    assert.equal(await page.locator('#rights-form input:checked').count(), 0);
    const first = review.files[0];
    assert.equal(page.url(), entryForm + first.key + '#rights-title');
    const languages = page.locator('.language-switch a');
    assert.deepEqual(await languages.evaluateAll(links => links.map(a => a.search + a.hash)),
      ['zh','en','ja'].map(() => '?artwork=' + first.key + '#rights-title'));
    const next = lang === 'zh' ? 'ja' : 'zh';
    const switchLink = page.locator(`.language-switch a[href*="/${next}/contribute/"]`);
    await switchLink.click();
    await page.waitForURL(`${origin}/${next}/contribute/?artwork=${first.key}#rights-title`);
    assert.equal(await page.inputValue('#rights-artwork'), first.key);
    assert.equal(await page.locator('[data-file-hash]').textContent(), first.sha256);
    assert.equal(await page.inputValue('#rights-role'), '');
    assert.equal(await page.locator('#rights-form input:checked').count(), 0);
    await page.selectOption('#rights-entry', {index:1});
    assert.equal(new URL(page.url()).search, '');
    assert.deepEqual(await languages.evaluateAll(links => links.map(a => a.search)), ['', '', '']);
    assert.equal(await page.locator('#picture-uses input:disabled').count(), 2);
    assert.equal(await page.locator('[data-file-hash]').textContent(), '');
    await page.goto(entryForm + 'invalid&entry=' + encodeURIComponent(entry) + '#rights-title');
    assert.equal(await page.inputValue('#rights-entry'), '');
    assert(await page.locator('#artwork-missing').isVisible());
    await page.setViewportSize({ width: 1440, height: 1100 });
  }
  // Templates carry every field the page composes.
  for (const spec of Object.values(forms)) {
    const body = await readFile(new URL(`../.github/ISSUE_TEMPLATE/${spec.template}.yml`, import.meta.url), 'utf8');
    for (const field of spec.fields) assert.match(body, new RegExp(`^\\s+id: ${field}$`, 'm'), `${spec.template}.yml missing ${field}`);
  }
  assert.equal(new URL(issueURL('source', { source: 'https://x.test/', ai: 'Claude' })).searchParams.get('template'), 'source.yml');
  // Only the declared webfont hosts are contacted; nothing posts form contents.
  assert.deepEqual(external.filter(u => !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)), [], 'no request leaves the page');
  assert.deepEqual(errors, []);
  console.log('Chrome QA passed: contribution forms compose correct GitHub issue links and send nothing.');
} finally { await browser.close(); }
