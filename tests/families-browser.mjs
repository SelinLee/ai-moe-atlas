import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { chromium } from 'playwright';
import { checkOriginals } from './creator-originals-browser.mjs';
import { checkPortraitSources, portraitSubjects } from './portrait-sources-browser.mjs';
import { checkRevisions } from './artwork-revisions-browser.mjs';
import { checkAssetFilters } from './asset-filters-browser.mjs';

const origin = process.env.ATLAS_TEST_URL ?? 'http://127.0.0.1:4322/ai-moe-atlas';
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const characters = await read('content/characters.json');
const baselines = await read('content/baselines.json');
const portraits = await read('content/research/2026-12-26/family-portraits.json');
const cyberAngels = await read('content/research/2026-12-27/godmew-cyber-angels-character-review.json');
const detailCount = (await read('content/reviews/artwork-uses.json')).filter(r => r.avatarExcerpt?.decision === 'allowed').length;
const originals = new Map();
const packSizes = new Map();
for (const c of characters.filter(c => c.downloadable)) {
  packSizes.set(c.id, (await stat('public/packs/' + c.id + '.zip')).size);
  const { source } = await read('public/collected/' + c.id + '/manifest.json');
  for (const file of source.originals) originals.set(c.id + '/#original-' + file.id, file);
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
try {
  for (const [lang, width] of [['zh', 390], ['en', 320], ['ja', 1280]]) {
    const root = origin + '/' + lang + '/';
    const page = await browser.newPage({viewport: {width, height: 844}, colorScheme: lang === 'en' ? 'dark' : 'light'});
    page.on('pageerror', error => errors.push(error.message));
    const visible = page.locator('[data-baseline]:visible');
    const query = page.locator('#family-query');
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    await page.goto(root + 'models/');
    await query.waitFor();
    assert.equal(await visible.count(), baselines.length);
    assert.ok(await fits());
    assert.equal(await page.locator('[data-state=candidate] .family-portrait').count(), 0);
    for (const id of new Set(portraitSubjects.map(s => s.entity))) {
      const subjects = portraitSubjects.filter(s => s.entity === id);
      const items = subjects.flatMap(s => s.images);
      const card = page.locator('[data-baseline="' + id + '"]');
      // The family count also includes creator galleries outside the portrait registry.
      const additional = id === 'chatgpt' ? cyberAngels.files.length : 0;
      assert.equal(Number(await card.locator('[data-linked-count]').getAttribute('data-linked-count')), items.length + additional, id);
      const links = await card.locator('[data-reviewed-character]').evaluateAll(nodes =>
        nodes.map(a => [a.dataset.reviewedCharacter, a.href, Number(a.querySelector('.review-total').innerText.match(/\d+/)[0])]));
      assert.deepEqual(links.sort(), subjects.map(s =>
        [s.characterId, root + 'characters/' + s.characterId + '/#creator-gallery', s.images.length]).sort());
    }
    const links = await page.locator('[data-sheet]').evaluateAll(nodes => nodes.map(a => ({
      type: a.dataset.sheet, href: a.href, family: a.closest('[data-baseline]').dataset.baseline,
    })));
    assert.equal(new Set(links.map(a => a.href)).size, links.length);
    for (const id of ['fuh-muse-dual-forms', 'fuh-minimax-dual-forms', 'links-lt-namazu-leonis']) {
      const views = links.filter(a => a.type === 'external' && a.href.includes('/characters/' + id + '/#creator-file-'));
      assert.equal(views.length, 2, id);
    }
    assert.deepEqual(links.filter(a => a.type === 'local').map(a => a.href.split('/characters/')[1]).sort(),
      [...originals.keys()].filter(k => /-turnaround$/.test(k)).sort());
    for (const type of ['local', 'external']) {
      await page.selectOption('#family-sheets', type);
      assert.equal(await visible.count(), new Set(links.filter(a => a.type === type).map(a => a.family)).size);
    }
    await page.click('[data-family-filter="portrait"]');
    for (const family of ['cursor', 'suno']) {
      const sheet = visible.locator('a[data-sheet=external][href$="/aimbti-' + family + '/#creator-file-1"]');
      assert.equal(await sheet.count(), 1);
      assert.match(await sheet.innerText(), /AI × MBTI/);
    }
    const namazu = visible.locator('[data-avatar-excerpt="makita-namazu"]');
    assert.match(await namazu.innerText(), /牧田.*@NKBR990/);
    assert.equal(await namazu.locator('[data-avatar-grant]').getAttribute('href'), portraits.artworkStatement.url);
    const portraitFamilies = new Set(await page.locator('[data-state=portrait]').evaluateAll(rows =>
      rows.map(row => row.dataset.baseline)));
    const externalPortraitFamilies = new Set(links.filter(row =>
      row.type === 'external' && portraitFamilies.has(row.family)).map(row => row.family));
    assert.equal(await visible.count(), externalPortraitFamilies.size);
    assert.equal(await page.locator('[data-baseline]:visible:not([data-state=portrait])').count(), 0);
    assert.equal(await page.locator('[data-baseline]:visible [data-avatar-excerpt] img').count(), externalPortraitFamilies.size);
    const magi = visible.locator('[data-sheet=external][href*="/characters/fuh-magi/"]');
    assert.equal(await magi.count(), 2);
    const saved = page.url();
    assert.ok((await page.locator('.language-switch a').first().getAttribute('href')).includes(new URL(saved).search));
    await page.reload();
    await page.click('#family-reset');
    assert.equal(await visible.count(), baselines.length);
    await page.goBack();
    assert.equal(page.url(), saved);
    assert.equal(await page.inputValue('#family-sheets'), 'external');
    await page.click('#family-reset');
    await query.fill('ＧＥＭＩＮＩ　ReiYuki');
    assert.equal(await visible.count(), 1);
    assert.equal(await visible.getAttribute('data-baseline'), 'gemini');
    if (lang === 'en') assert.equal(await page.textContent('#family-unit'), 'family');
    const version = visible.locator('.family-members[open] [data-identity]:visible');
    assert.equal(await version.count(), 1);
    assert.ok(await version.locator('a[href$="/characters/reiyuki-gemini-chan/"]').isVisible());
    await query.fill('ReiYuki ZipZipPipe');
    assert.equal(await visible.count(), 0, 'Names from distinct characters should not match the same design');
    await query.fill('Claude Ninon');
    assert.ok(await page.locator('[data-baseline="claude"] .family-members[open] a[href$="/characters/ninon-claude-orange-dress/"]').isVisible());
    await query.fill('unlisted-family-xyz');
    assert.ok(await page.isVisible('#family-empty'));
    await query.fill('ＨＥＲＭＥＳ');
    assert.ok(await page.isVisible('[data-baseline=hermes]'));
    await page.click('#family-reset');
    await page.click('[data-family-filter="candidate"]');
    assert.ok(await visible.count() > 0);
    assert.equal(await page.locator('[data-baseline]:visible:not([data-state=candidate])').count(), 0);
    assert.equal(await visible.locator('img').count(), 0);
    const notebook = page.locator('[data-baseline="gemini-notebook"]:visible');
    assert.equal(await notebook.locator('[data-linked-count]').getAttribute('data-linked-count'), '34');
    assert.equal(await notebook.locator('.source-jump:visible').count(), 10);
    const pending = notebook.locator('[data-pending-source]');
    await query.fill('NotebookLM 筆醬');
    assert.equal(await pending.locator('a[href="https://cheerupbaby.com/viewtopic.php?p=2972#p2972"]:visible').count(), 1);
    assert.equal(await notebook.locator('.family-members:visible').count(), 0);
    await query.fill('NotebookLM HIRO3');
    assert.equal(await notebook.locator('.source-jump:visible').count(), 1);
    assert.equal(await pending.isVisible(), false);
    assert.equal(await notebook.locator('.source-jump:visible').getAttribute('href'), 'https://shogakusei.com/series/gemininotebook/#main');
    await query.fill('NotebookLM YG');
    const librarian = notebook.locator('.source-jump:visible');
    assert.equal(await librarian.count(), 1);
    assert.equal(await librarian.getAttribute('href'), 'https://note.com/pokemimi/n/na9f9257ca823#40e80e27-cbb2-487f-a334-ac278a7e60fe');
    await query.fill('NotebookLM');
    assert.equal(await notebook.locator('.source-jump:visible').count(), 10);
    assert(await pending.isVisible());
    assert(await fits());
    await page.goto(root + 'characters/fuh-sensenova/');
    const excerpt = page.locator('[data-avatar-excerpt="fuh-sensenova"]');
    assert.equal(await excerpt.count(), 1);
    assert.equal(await excerpt.locator('a[href="https://creativecommons.org/licenses/by-nc-sa/4.0/"]').count(),1);
    assert.equal(await page.locator('[data-gallery-page]').count(),14);
    await excerpt.locator('.proof summary').click();
    await excerpt.locator('a[href="#creator-file-5"]').click();
    assert.equal(await page.locator(':target').getAttribute('data-artwork-kind'),'chibi');
    assert.equal(await page.locator('a[download],a[href*="/packs/"]').count(),0);
    assert(await fits());
    await page.goto(root + 'catalog/?kind=portrait');
    assert.equal(await page.locator('#catalog [data-card]:visible').count(), detailCount);
    assert.equal(await page.locator('[data-avatar-excerpt]:visible').count(), detailCount);
    assert(await page.locator('.filter-tabs').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert(await fits());
    await page.goto(root + 'catalog/?q=' + encodeURIComponent('ＲｅｉＹｕｋｉ  Gemini'));
    assert.equal(await page.locator('#catalog [data-card]:visible').count(), 1);
    assert.ok(await page.locator('[data-card]:visible a[href$="/characters/reiyuki-gemini-chan/"]').first().isVisible());
    await page.fill('#search', '千問');
    assert.ok(await page.locator('[data-card][data-entity=qwen]:visible').count() > 0);

    await page.goto(root + 'assets/');
    assert.ok(await fits());
    const downloads = await page.locator('[data-pack-bytes]').evaluateAll(links => links.map(a => ({
      id: a.closest('.asset-section').id, size: Number(a.dataset.packBytes), label: a.textContent,
    })));
    assert.equal(downloads.length, packSizes.size);
    for (const {id, size, label} of downloads) {
      assert.equal(size, packSizes.get(id));
      assert.ok(label.includes((size / 1_000_000).toFixed(1) + ' MB'));
    }
    const entries = await page.locator('[data-original-link]').evaluateAll(nodes => nodes.map(a => ({
      key: a.href.split('/characters/')[1], text: a.textContent,
      png: a.parentElement.querySelector('a[download]')?.textContent,
    })));
    assert.equal(entries.length, originals.size);
    assert.equal(new Set(entries.map(a => a.key)).size, originals.size);
    for (const {key, text, png} of entries) {
      const file = originals.get(key);
      assert.ok(file && text.includes(file.width + ' × ' + file.height), key);
      assert.match(png, /PNG 512 × 512/);
    }
    await checkAssetFilters(page, root, characters, originals);
    await checkRevisions(page, root);
    await checkOriginals(browser, root, lang, width);
    await checkPortraitSources(browser, root, lang, width);
    // Exercise each deep link, including automatic disclosure of a nested target.
    for (const {type, href} of links) {
      const response = await page.goto(href, {waitUntil:'load'});
      if (response) assert.ok(response.ok(), href);
      const target = page.locator(':target');
      await target.waitFor({timeout: 3000});
      assert.ok(await fits(), href);
      if (type === 'local') {
        const file = originals.get(href.split('/characters/')[1]);
        assert.equal(await target.locator('code').textContent(), file.sha256);
        const url = await target.locator('[data-original-file][download]').evaluate(a => a.href);
        assert.equal(url, origin + '/' + file.localPath);
        if (lang === 'zh') {
          const data = await page.request.get(url);
          assert.ok(data.ok(), url);
          assert.equal(createHash('sha256').update(await data.body()).digest('hex'), file.sha256, url);
          await data.dispose();
        }
      } else {
        assert.equal(await target.getAttribute('data-artwork-kind'), 'views');
        assert.ok(await page.locator('#creator-gallery[open]').count());
        const link = target.locator('[data-gallery-page]');
        if (await target.getAttribute('data-source-key')) {
          const key = await target.getAttribute('data-source-key');
          const file = portraits.files.find(f => f.key === key);
          assert.equal(file.kind, 'views');
          assert.equal(await link.getAttribute('href'), file.site === 'aimbti' ? file.source : file.post + (file.anchor ? '#' + file.anchor : ''));
          assert.equal(await target.locator('code').textContent(), file.sha256);
          assert.equal(await target.locator('img, [download]').count(), 0);
          continue;
        }
        assert.match(await link.getAttribute('href'), /^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[0-9a-f]{40}\//);
        const index = Number(await link.getAttribute('data-gallery-page')) - 1;
        assert.match(await page.locator('.gallery-hashes code').nth(index).textContent(), /^[0-9a-f]{64}$/);
        assert.equal(await target.locator('[download]').count(), 0);
      }
    }
    console.log(lang, links.length, 'turnaround links and', entries.length, 'original file labels passed');
    await page.close();
  }
  const fallback = await browser.newPage({javaScriptEnabled:false});
  await fallback.goto(origin + '/zh/models/');
  assert.equal(await fallback.locator('[data-baseline]:visible').count(), baselines.length);
  assert.ok(await fallback.locator('#family-filters').isHidden());
  await fallback.goto(origin + '/zh/assets/');
  assert.ok(await fallback.locator('#asset-filters').isHidden());
  assert.equal(await fallback.locator('.expression-card:visible').count(), originals.size);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
