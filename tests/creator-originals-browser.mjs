import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {blobUrl, linesUrl, originalUrl} from '../src/lib/original-review.mjs';
import {galleryGrants} from '../src/lib/usage-policy.mjs';

const related = JSON.parse(await readFile('content/research/2026-12-26/representative-sources.json', 'utf8'));
const reviews = JSON.parse(await readFile('content/reviews/artwork-uses.json', 'utf8'));
const batch = JSON.parse(await readFile('content/research/2026-12-26/creator-originals.json','utf8'));

export async function checkOriginals(browser, root, lang, width) {
  const p = await browser.newPage({ viewport: {width, height: 844}, colorScheme: lang === 'ja' ? 'dark' : 'light' });
  const unexpected = [];
  p.on('request', req => {
    if (new URL(req.url()).hostname === 'raw.githubusercontent.com') unexpected.push(req.url());
  });
  p.on('pageerror', err => unexpected.push(err.message));
  // Keep the OS clipboard unchanged while checking the actual copy interaction.
  await p.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {writeText: async text => { window.lastCopiedCredit = text; }},
    });
  });
  const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  let count = 0;
  try {
    assert((await p.goto(root + 'models/?state=candidate&views=external')).ok());
    await p.waitForSelector('[data-family-filter="candidate"][aria-pressed=true]');
    const candidates = p.locator('[data-baseline]:visible');
    assert.equal(await candidates.count(), 0);
    assert.equal(await p.locator('[data-avatar-excerpt]:visible').count(), 0);
    await p.click('[data-family-filter="portrait"]');
    await p.waitForSelector('[data-family-filter="portrait"][aria-pressed=true]');
    assert.equal(new URL(p.url()).searchParams.get('state'), 'portrait');
    const visibleFamilies = await p.locator('[data-avatar-excerpt]:visible').evaluateAll(avatars =>
      avatars.map(a => a.closest('[data-baseline]').dataset.baseline).sort());
    const galleryFamilies = [...galleryGrants.values()].map(grant => grant.entity);
    assert.deepEqual(visibleFamilies, [...batch.families.map(f => f.entity), 'cursor', 'suno', 'sakana-namazu', ...galleryFamilies].sort());
    const sense = p.locator('[data-baseline="sensenova"]:visible');
    assert.equal(await sense.locator('[data-sheet="external"]').count(), 2);
    assert.equal(await sense.locator('[data-linked-count]').getAttribute('data-linked-count'), '14');
    assert.match(await sense.locator('[data-avatar-excerpt]').innerText(), /@甶丶/);
    const links = await p.locator('[data-family-review]').evaluateAll(nodes =>
      Object.fromEntries(nodes.map(a => [a.closest('[data-baseline]').dataset.baseline, a.href])));
    for (const family of batch.families) {
      const url = root + 'characters/' + family.characterId + '/';
      assert.equal(links[family.entity], url + '#creator-gallery');
      assert((await p.goto(links[family.entity], {waitUntil: 'domcontentloaded'})).ok());
      assert(await fits(), url);
      assert.equal(await p.locator('a[href="#creator-gallery"]').count(), 1);
      assert.equal(await p.locator('#creator-gallery[open]').count(), 1);
      assert.equal(await p.locator('[data-edition] img, [data-edition] [download], [data-original-file]').count(), 0);
      const detail = p.locator('[data-avatar-excerpt]');
      const a = reviews.find(r => r.characterId === family.characterId).avatarExcerpt;
      assert.equal(await detail.getAttribute('data-avatar-excerpt'), family.characterId);
      assert.equal(await detail.locator('[data-avatar-grant]').getAttribute('href'), a.permission);
      assert.equal(await detail.locator('img').evaluate(async img => {
        await img.decode();
        return img.naturalWidth + 'x' + img.naturalHeight;
      }), a.output.width + 'x' + a.output.height);
      assert((await detail.locator('figcaption').innerText()).includes('@甶丶'));
      assert.equal(await detail.locator('a[href="' + a.license + '"]').count(), 1);
      assert.equal(await detail.locator('code').textContent(), a.output.sha256);
      assert.equal(await p.locator('main [download], main [href*="/packs/"]').count(), 0);
      const other = related.yaji.families.find(d => d.entity === family.entity);
      if (other) {
        await p.locator('.shortcuts a[href="#creator-yaji-1"]').click();
        await p.locator('#creator-yaji-1').waitFor({state: 'visible'});
        const section = p.locator('[data-other-artist]');
        assert((await section.innerText()).includes(related.yaji.source.designer));
        assert.equal(await section.locator('img, [download]').count(), 0);
        const rows = section.locator('[data-yaji-file]');
        assert.equal(await rows.count(), other.files.length);
        for (const [index, file] of other.files.entries()) {
          const item = rows.nth(index);
          const version = file.earlier ? related.yaji.earlier : related.yaji.source;
          assert.equal(await item.locator('a[href="' + linesUrl(version, version.notice.path, version.terms) + '"]').count(), 1);
          assert.equal(await item.locator('code').textContent(), file.sha256);
          await item.locator('[data-alternate-png]').click({trial: true, timeout: 4000});
          assert.equal(await item.locator('a[href="' + originalUrl(version, file) + '"]').count(), 1);
        }
        assert(await fits(), url + ' alternate design');
      }
      const editions = await p.locator('[data-edition]').evaluateAll(els => els.map(el => ({
        id: el.dataset.edition,
        scope: el.querySelector('[data-mark-scope]')?.textContent,
        policies: Array.from(el.querySelectorAll('[data-policy]'), a => a.href),
        grant: el.querySelector('[data-grant]').href,
        files: Array.from(el.querySelectorAll('[data-original-record]'), file => ({
          id: file.id, text: file.querySelector('[data-visible-mark]').textContent,
          png: file.querySelector('[data-publisher-png]').href,
          link: file.querySelector('[data-file-page]').href,
          grant: file.querySelector('[data-file-credit]').href,
          digest: file.querySelector('code').textContent,
          size: file.querySelector('small').textContent,
          credit: file.querySelector('pre').textContent,
        })),
      })));
      assert.equal(editions.length, family.editions.length);
      for (const [i, expected] of family.editions.entries()) {
        const view = editions[i], source = batch.sources[expected.source], separate = expected.source === 'separate';
        assert.equal(view.id, expected.id);
        assert.equal(view.scope, separate ? undefined : family.scope[lang]);
        assert.deepEqual(view.policies, separate ? [] : family.policies.map(k => batch.policySources[k].url));
        assert.equal(view.grant, linesUrl(source, expected.notes, expected.lines));
        assert.equal(view.files.length, expected.files.length);
        for (const [j, f] of expected.files.entries()) {
          const actual = view.files[j];
          assert.equal(actual.png, originalUrl(source, f));
          assert.equal(actual.id, 'creator-file-' + (i ? view.id + '-' : '') + (j + 1));
          assert.equal(actual.text, family.locations[f.marker][lang]);
          assert.equal(actual.size, f.width + ' × ' + f.height);
          assert.equal(actual.digest, f.sha256);
          assert.equal(actual.grant, linesUrl(source, expected.notes, f.creditLine ?? expected.lines));
          assert.equal(actual.credit.includes('CC BY-NC-SA 4.0'), !separate);
          assert(actual.credit.includes(source.profile));
          assert.equal(new URL(actual.credit.split('\n')[1]).href, blobUrl(source, f.path));
          assert(decodeURIComponent(actual.link).endsWith('/' + f.path));
          count++;
        }
        const first = p.locator('#' + view.files[0].id);
        if (i) {
          await p.locator('.shortcuts a[href="#' + view.files[0].id + '"]').click();
          await first.waitFor({state: 'visible'});
        }
        await first.locator('.file-rights > summary').click();
        await first.locator('.attribution > summary').click();
        await first.locator('[data-copy-attribution]').click();
        await p.waitForFunction(text => window.lastCopiedCredit === text, view.files[0].credit, {timeout: 3000});
        assert(await fits(), url + view.id);
      }
      const turnarounds = await p.locator('.shortcuts a[href^="#creator-file-"]').evaluateAll(nodes => nodes.slice(0, 2).map(a => a.hash));
      for (const hash of turnarounds) {
        await p.goto(url + hash);
        await p.locator('[data-artwork-kind="views"]:target').waitFor({timeout: 3000});
      }
    }
    assert.equal(count, 165);
    assert.deepEqual(unexpected, []);
    console.log(lang, count, 'pinned originals, evidence, attributions and links checked');
  } finally { await p.close(); }
}
