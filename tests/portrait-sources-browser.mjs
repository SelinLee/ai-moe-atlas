import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const json = async name => JSON.parse(await readFile('content/' + name + '.json', 'utf8'));
const data = await json('research/2026-12-26/family-portraits');
const notebook = await json('research/2026-12-26/notebook-creator-sources');
const reviews = await json('reviews/artwork-uses');
export const portraitSubjects = [...data.subjects, ...notebook.subjects];
export const portraitFiles = new Map([...data.files, ...notebook.files].map(f => [f.key, f]));

export async function checkPortraitSources(browser, root, lang, width) {
  const page = await browser.newPage({viewport:{width,height:844}, colorScheme:lang === 'ja' ? 'dark' : 'light'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    if (r.resourceType() === 'image' && /(?:pbs\.twimg\.com|aimbti\.art|pximg\.net|assets\.st-note\.com|hdslb\.com|st-hatena\.com|pixai\.art|raw\.githubusercontent\.com)/.test(r.url()))
      errors.push('Unexpected artwork request ' + new URL(r.url()).hostname);
  });
  try {
    for (const s of portraitSubjects) {
      const url = root + 'characters/' + s.characterId + '/';
      assert((await page.goto(url + '#creator-gallery', {waitUntil:'domcontentloaded'})).ok(), url);
      const panel = page.locator('#creator-gallery[open]');
      assert.equal(await panel.count(),1);
      assert.equal(await panel.getAttribute('data-source-set'),s.characterId);
      const proofFile = notebook.subjects.includes(s) ? 'notebook-creator-sources.json' : 'family-portraits.json';
      assert.ok((await panel.locator('a.record').getAttribute('href')).endsWith('/' + proofFile));
      assert.equal(await panel.locator('img, [download]').count(), 0);
      assert.equal(await page.locator('a[href*="/packs/"], a[href*="/collected/"]').count(),0);
      const listed = await panel.locator('[data-source-key]').evaluateAll(nodes => nodes.map(n => ({
        key:n.dataset.sourceKey, use:n.dataset.use, url:n.querySelector('a').href,
        hash:n.querySelector('code').textContent, title:n.querySelector('a').textContent,
      })));
      assert.deepEqual(listed, s.images.map(i => {
        const f = portraitFiles.get(i.key);
        return {key:i.key, use:i.decision, url:f.site === 'aimbti' ? f.source : f.post + (f.anchor ? '#' + f.anchor : ''), hash:f.sha256, title:i.label[lang] + ' ↗'};
      }),s.characterId);
      const item = reviews.find(r => r.characterId === s.characterId).avatarExcerpt;
      const detail = page.locator('[data-avatar-excerpt]');
      assert.equal(await detail.count(), item ? 1 : 0);
      if (item) {
        assert.equal(await detail.getAttribute('data-avatar-basis'), 'detail');
        const individual = item.basis === 'artwork-remix-statement';
        const grant = individual ? data.artworkStatement : data.generalStatement;
        assert.equal(await detail.locator('[data-avatar-grant]').getAttribute('href'), grant.url);
        assert.equal(await panel.locator('.byline time').innerText(),grant.publishedAt.slice(0,10));
        assert.doesNotMatch(await detail.innerText(), /CC BY/i);
        assert.match(await detail.innerText(), individual ? /牧田.*@NKBR990/ : /@ZipZipPipe/);
        if (individual) {
          assert.equal(await panel.locator('blockquote').innerText(), grant.quote);
          assert.match(await panel.innerText(), /@momoai_daily/);
          assert.doesNotMatch(await panel.innerText(), /ZipZipPipe/);
          assert.equal(await panel.locator('[data-original-link]').getAttribute('href'), portraitFiles.get(item.sourceKey).source);
        }
        const picture = await detail.locator('img').evaluate(async img => {
          await img.decode();
          return [img.src, img.naturalWidth, img.naturalHeight, img.width <= img.naturalWidth && img.height <= img.naturalHeight];
        });
        const {output} = item;
        const src = new URL('../' + output.path, root).href;
        assert.deepEqual(picture,[src,output.width,output.height,true],url);
        if (lang === 'zh') {
          const bytes = await page.request.get(src);
          assert(bytes.ok());
          assert.equal(createHash('sha256').update(await bytes.body()).digest('hex'),output.sha256);
          await bytes.dispose();
        }
        await panel.locator('a[href="#avatar-framing"]').click();
        await detail.locator('.proof[open]').waitFor({state:'visible',timeout:3000});
        assert.equal(await detail.locator('code').textContent(), output.sha256);
        await detail.locator('.proof a[href^="#creator-file-"]').click();
        assert.equal(await page.locator(':target').getAttribute('data-source-key'), item.sourceKey);
      }
      await panel.locator('li details summary').first().click();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Overflow ' + url);
    }
    assert.deepEqual(errors, []);
    console.log(lang, portraitSubjects.length, 'designs,', portraitFiles.size, 'originals and credited detail links passed');
  } finally {
    await page.close();
  }
}
