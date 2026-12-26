import { ready } from './resource-browser-helpers.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const atlas = process.env.ATLAS_TEST_URL ?? 'http://127.0.0.1:4322/ai-moe-atlas';
const index = JSON.parse(await readFile(new URL('../content/deepseek.json', import.meta.url), 'utf8'));
const characters = JSON.parse(await readFile(new URL('../content/characters.json', import.meta.url), 'utf8'));
const familyIds = characters.filter(c => c.entity === 'deepseek').map(c => c.id);
const browser = await chromium.launch({ channel: 'chrome', headless: true });

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  async function open(url) {
    const previous = page.url();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
    // A fragment-only navigation reuses the same HTML document.
    if (response) assert.equal(response.status(), 200, url);
    else assert.equal(previous.split('#')[0], url.split('#')[0]);
    if (url.includes('/resources/')) {
      await ready(page);
      await page.locator('[data-current-record]').filter({ visible: true }).waitFor();
      assert.equal(await page.locator('[data-current-record]').getAttribute('id'), new URL(url).hash.slice(1));
    }
  }

  for (const [lang, htmlLang, search] of [
    ['zh', 'zh-CN', '大肥鱼'],
    ['en', 'en', 'Blue Fat Fish'],
    ['ja', 'ja', 'クジラ娘'],
  ]) {
    const root = `${atlas}/${lang}/`;
    const family = root + 'families/deepseek/';
    const story = root + 'features/blue-fat-fish/';
    await open(root);
    const entry = page.locator('[data-whale-entrance] a').first();
    await entry.click();
    await page.waitForURL(family);
    assert.equal(await page.locator('html').getAttribute('lang'), htmlLang);

    for (const id of familyIds) {
      assert.ok(await page.locator(`main a[href$="/characters/${id}/"]`).count(), id);
    }
    const creatorLinks = await page.locator('[data-creator]').evaluateAll(nodes =>
      nodes.map(a => [a.dataset.creator, a.href]));
    assert.deepEqual(creatorLinks.map(([id]) => id), Object.keys(index.creators));

    const picks = await page.locator('#works [data-whale-work] strong a').evaluateAll(nodes =>
      nodes.map(a => a.href));
    assert.equal(picks.length, index.works.filter(w => w.pick).length);

    for (const [id, url] of creatorLinks) {
      await open(url);
      assert.ok(await page.locator('main a[href$="/families/deepseek/#people"]').count());
      assert.ok(await page.locator('main a[href*="/characters/"]').count(), id);
    }
    await open(root + 'creators/zipzippipe/');
    assert.ok(await page.locator('main a[href$="/characters/zipzippipe-chatgpt/"]').count());
    assert.ok(await page.locator('main a[href$="/characters/zipzippipe-claude/"]').count());
    await page.locator('[data-pixiv-index]').click();
    await page.waitForURL(root + 'creators/zipzippipe/gallery/');
    assert.equal(await page.locator('[data-album] article').count(), 57);
    assert.equal(await page.locator('[data-album] img').count(), 17);
    assert.equal(await page.locator('[data-terms="source-only"] img').count(), 0);
    assert.equal(await page.locator('[data-detail-source="Pixiv"]').count(), 4);
    assert.equal(await page.locator('[data-detail-source="Bilibili"]').count(), 7);
    assert((await page.locator('#pixiv-150718881-13 [data-detail-source]').getAttribute('href')).endsWith('/characters/zipzippipe-midjourney/#avatar-detail'));
    assert.equal(await page.locator('[data-paired]').count(), 31);
    const filter = page.locator('[data-tools] input');
    await filter.fill({zh:'摸头', en:'head pats', ja:'頭をなでられる'}[lang]);
    assert.deepEqual(await page.locator('[data-album] article:visible').evaluateAll(items => items.map(a => a.id)), ['pixiv-148349094-16']);
    await page.locator('.sets a[href="#album-150718881"]').click();
    assert.equal(await filter.inputValue(), '');
    assert.ok(await page.locator('#pixiv-150718881-13 [data-match="group"]').isVisible());

    await open(story + '#song');
    assert.equal(await page.locator('meta[property="og:type"]').getAttribute('content'), 'article');
    assert.equal(await page.locator('.language-switch a[href$="#song"]').count(), 3);
    assert.equal(await page.locator('main #song a[href$="/songs/#humans-are-cats"]').count(), 1);
    for (const [width, colorScheme] of [[1440, 'light'], [320, 'dark']]) {
      await page.setViewportSize({ width, height: 960 });
      await page.emulateMedia({ colorScheme });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await page.locator('input[name="branch"][value="icon"]').check();
      assert.ok(await page.locator('.compare [data-portrait="deep-whale-maid"]').isVisible());
      assert.ok(await page.locator('.compare [data-portrait="animavn-deepseek-maid-expressions"]').isHidden());
      await page.locator('input[name="branch"][value="rice"]').check();
      const shown = page.locator('.compare img:visible');
      assert.equal(await shown.count(), 3);
      assert.ok(await shown.evaluateAll(async images => {
        await Promise.all(images.map(img => img.decode()));
        return images.every(img => img.naturalWidth > 0);
      }));
    }
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.emulateMedia({ colorScheme: 'light' });

    await open(root + 'characters/zipzippipe-deepseek/');
    assert.ok(await page.locator('[data-credit="zipzippipe"]').isVisible());
    assert.ok(await page.locator('[data-whale-relations] a[href$="/characters/shangshan-whale/"]').count());
    assert.ok(await page.locator('[data-whale-relations] a[href$="/characters/deep-whale-maid/"]').count());
    assert.equal(await page.locator('[data-whale-relations] a[href$="/characters/deep-whale-orca/"]').count(), 0);
    await open(root + 'characters/deep-whale-orca/');
    assert.ok(await page.locator('[data-whale-relations] a[href$="/characters/shangshan-whale/"]').count());

    await open(picks.find(url => url.endsWith('#bv1fypn6sek9')));
    const back = page.locator('#bv1fypn6sek9 [data-whale-backlink]');
    assert.ok(await back.isVisible());
    assert.ok(await back.locator('a[href$="#bv1drpn65erx"]').count());
    assert.ok(await back.locator('a[href$="/characters/zipzippipe-deepseek/"]').count());
    for (const w of index.works) {
      await open(root + 'resources/#' + w.id);
      assert.ok(await page.locator('#' + w.id).isVisible(), w.id);
      assert.equal(await page.locator(`#${w.id} [data-whale-backlink] a[href$="/families/deepseek/"]`).count(), 1);
    }
    await open(root + 'resources/#bv1tujd63ejp');
    const audio = page.locator('#bv1tujd63ejp [data-whale-backlink]');
    assert.ok(await audio.locator('a[href$="#bv1fypn6sek9"]').count());
    assert.equal(await audio.locator('a[href*="/characters/"]').count(), 0);

    await open(root + 'catalog/?model=deepseek');
    await page.locator('#catalog-whale').waitFor();
    assert.equal(Number(await page.locator('#result-count').innerText()), familyIds.length);
    await open(root + 'collection/?q=' + encodeURIComponent(search));
    await page.locator('#directory-whale').waitFor();
    await page.locator('#directory-clear').click();
    await page.locator('#directory-whale').waitFor({ state: 'hidden' });
    console.log(`DeepSeek family, feature, credits, work links and search checked in ${lang}`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
