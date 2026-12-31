import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const json = async name => JSON.parse(await readFile('content/' + name + '.json', 'utf8'));
const data = await json('research/2026-12-26/family-portraits');
const notebook = await json('research/2026-12-26/notebook-creator-sources');
const illust = await json('research/2026-12-29/illustrated-ai-portraits');
const rights = await json('research/2026-12-29/notebooklm-image-rights');
for (const row of illust.rechecks) {
  const subject = [...data.subjects, ...notebook.subjects].find(s => s.characterId === row.characterId);
  subject.images.push(...(row.additionalImages ?? []));
}
const latest = new Map([...illust.rechecks, ...rights.rechecks].flatMap(x => x.images.map(f => [f.key,f.checkedAt])));
const reviews = await json('reviews/artwork-uses');
export const portraitSubjects = [...data.subjects, ...notebook.subjects, ...illust.subjects, ...rights.subjects];
export const portraitFiles = new Map([...data.files, ...notebook.files, ...illust.files, ...rights.files].map(f => [f.key, f]));
export const articleFiguresByPost = new Map([...portraitFiles.values()].filter(file => file.articleOnly)
  .map(file => [file.post, file.post + '#' + file.anchor]));

export async function checkPortraitSources(browser, root, lang, width) {
  const page = await browser.newPage({viewport:{width,height:844}, colorScheme:lang === 'ja' ? 'dark' : 'light'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    if (r.resourceType() === 'image' && new URL(r.url()).protocol.startsWith('http') && new URL(r.url()).origin !== new URL(root).origin)
      errors.push('Unexpected artwork request ' + new URL(r.url()).hostname);
  });
  try {
    for (const s of portraitSubjects) {
      const url = root + 'characters/' + s.characterId + '/';
      assert((await page.goto(url + '#creator-gallery', {waitUntil:'domcontentloaded'})).ok(), url);
      const panel = page.locator('#creator-gallery[open]');
      assert.equal(await panel.count(),1);
      assert.equal(await panel.getAttribute('data-source-set'),s.characterId);
      const proofFile = rights.subjects.includes(s) ? '2026-12-29/notebooklm-image-rights.json'
        : illust.subjects.includes(s) ? '2026-12-29/illustrated-ai-portraits.json'
        : notebook.subjects.includes(s) ? '2026-12-26/notebook-creator-sources.json' : '2026-12-26/family-portraits.json';
      assert.ok((await panel.locator('a.record').first().getAttribute('href')).endsWith('/' + proofFile));
      const recheck = panel.locator('a[data-recheck]');
      assert.equal(await recheck.count(), s.images.some(f => latest.has(f.key)) ? 1 : 0);
      if (await recheck.count()) assert((await recheck.getAttribute('href')).endsWith(
        s.entity === rights.entity ? '/2026-12-29/notebooklm-image-rights.json' : '/2026-12-29/illustrated-ai-portraits.json'));
      const files = s.images.map(i => portraitFiles.get(i.key));
      assert.deepEqual(await panel.locator('[data-cover-post]').evaluateAll(nodes => nodes.map(a => a.href)),
        files.map(f => f.coverPost).filter(Boolean));
      const decisions = rights.rechecks.find(row => row.characterId === s.characterId) ?? rights.subjects.find(row => row.characterId === s.characterId);
      assert.deepEqual(await panel.locator('[data-repost]').evaluateAll(nodes => nodes.map(n =>
        [n.dataset.repost, n.dataset.avatarUse])), decisions?.images.map(f => [f.repost, f.avatar]) ?? []);
      assert.deepEqual(await panel.locator('[data-confirm-image]').evaluateAll(nodes => nodes.map(a => a.href)),
        decisions?.images.map(f => root + 'contribute/?artwork=' + f.key + '#rights-title') ?? []);
      assert.deepEqual(await panel.locator('li time').evaluateAll(ts => ts.map(t => t.dateTime)),
        files.map(f => latest.get(f.key) ?? f.checkedAt));
      assert.deepEqual(await panel.locator('[data-post-alternative]').evaluateAll(nodes => nodes.map(a => a.href)),
        files.map(f => f.embed).filter(Boolean));
      assert.equal(await panel.locator('iframe,video,picture,source').count(), 0);
      for (const f of files.filter(f => f.articleOnly)) assert.equal(await page.locator('a[href="' + f.source + '"]').count(),0);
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
