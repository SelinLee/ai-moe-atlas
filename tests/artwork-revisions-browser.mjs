import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const {revisions} = JSON.parse(await readFile('content/research/2026-12-25/fuh-gemini-claude-derivative-revisions.json','utf8'));

export async function checkRevisions(page, root) {
  for (const rev of revisions) {
    const link = root + 'characters/' + rev.characterId + '/#related-revision';
    const query = rev.characterId === 'zipzippipe-gemini' ? 'Gemini Argon' : 'Opus 5.5';
    const selector = '[data-revision-link="' + rev.version + '"]';
    await page.goto(root + 'collection/?q=' + encodeURIComponent(rev.version));
    await page.locator(selector).waitFor();
    await page.waitForFunction(() => {
      const area = document.getElementById('directory-results');
      const text = area.querySelector('[role=status]').textContent;
      return text === area.dataset.related || parseInt(text, 10) > 0;
    });
    const data = await page.evaluate(() => performance.getEntriesByType('resource').map(e => e.name));
    assert.ok(data.some(url => url.includes('/collection/quick/')));
    assert.ok(!data.some(url => url.includes('/collection/index.json')));
    await page.goto(root + 'collection/?q=' + encodeURIComponent(query));
    await page.locator(selector).waitFor();
    assert.equal(await page.locator(selector).evaluate(a=>a.href), link);
    await page.goto(root + 'models/?q=' + encodeURIComponent(query));
    await page.locator(selector).click();
    const panel = page.locator('#related-revision:target');
    await panel.waitFor();
    assert.equal(page.url(), link);
    assert.equal(await panel.getAttribute('data-artwork-revision'),rev.version);
    assert.equal(await panel.locator('a[download],img').count(),0);
    assert.ok((await panel.locator('.credits').textContent()).includes(rev.originalDesigner));
    assert.ok((await panel.locator('.credits').textContent()).includes(rev.publisher));
    assert.equal(await panel.locator('.terms a').getAttribute('href'),rev.artworkTerms.source);
    const portraits = panel.locator(':scope > details').nth(1);
    await portraits.locator(':scope > summary').click();
    const hashes = portraits.locator('li details').first();
    await hashes.locator('summary').click();
    await hashes.locator('code').waitFor();
    const files = await panel.locator('[data-revision-file]').evaluateAll(items => items.map(li => ({
      id:li.dataset.revisionFile, url:li.querySelector('a').getAttribute('href'),
      size:li.querySelector('a span').textContent, sha256:li.querySelector('code').textContent,
    })));
    assert.deepEqual(files,[...rev.lineups,...rev.portraits].map(f=>({
      id:f.id, url:f.url, size:f.width + ' × ' + f.height, sha256:f.sha256,
    })));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
    const earlier = await panel.locator('.earlier a').evaluateAll(links=>links.map(a=>a.href));
    assert.deepEqual(earlier, rev.earlierResourceIds.map(id => root+'resources/?category=sources#'+id));
    for (const url of earlier) {
      await page.goto(url);
      const back = page.locator('[data-current-record] ' + selector);
      await back.waitFor();
      assert.equal(await back.evaluate(a=>a.href),link);
    }
  }
  for (const variant of ['argon', 'carbon', 'hydrogen']) {
    await page.goto(root + 'characters/zipzippipe-gemini-' + variant + '/');
    await page.locator('.character-links a[href$="#revision-' + variant + '"]').click();
    await page.locator('li:target[data-revision-file="' + variant + '"]').waitFor();
    assert.ok(await page.locator('#related-revision > details[open]').count() >= 2);
  }
}
