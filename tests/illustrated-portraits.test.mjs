import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { assertIllustrations, assertPortraitPublications } from '../scripts/lib/illustrated-portraits.mjs';
import { hasApprovedAvatar } from '../src/lib/usage-policy.mjs';

const root = new URL('../', import.meta.url);
const load = key => JSON.parse(readFileSync(new URL('content/' + key + '.json', root)));
const batch = load('research/2026-12-29/illustrated-ai-portraits');
const earlier = ['family-portraits', 'notebook-creator-sources'].map(k => load('research/2026-12-26/' + k));
const chars = load('characters'), uses = load('reviews/artwork-uses');
const check = (next = batch, reviews = uses) => assertIllustrations(next, earlier, chars, reviews);

test('The first nine NotebookLM designs retain their 23 original image links without a licensed preview', () => {
  assert.equal(check(), 20);
  const subjects = [...earlier,batch].flatMap(d => d.subjects).filter(s => s.entity === 'gemini-notebook');
  assert.equal(new Set(subjects.map(s => s.author)).size, 9);
  const images = subjects.flatMap(s => s.images).concat(batch.rechecks.flatMap(s => s.additionalImages ?? []));
  assert.equal(new Set(images.map(f => f.key)).size, 23);
  assert(images.every(i => i.decision === 'link-only'));
  for (const s of subjects) {
    const c = chars.find(c => c.id === s.characterId);
    assert(!c.downloadable && !c.preview && !c.assets.length);
    assert(!hasApprovedAvatar(uses.find(r => r.characterId === c.id)));
  }
  const yg = batch.subjects.filter(s => s.author.startsWith('YG｜'));
  assert.deepEqual(yg.map(s => s.entity), ['chatgpt','claude','gemini','grok','deepseek','copilot','cursor','gemini-notebook','llama','suno']);
  assert.equal(batch.files.filter(f => f.articleOnly).length, 1);
});

test('Keep source posts, exact figure positions, official embeds and rights scoped to each file', () => {
  for (const mutate of [
    d => { d.files.find(f => f.key === 'yg-8').position = 7; },
    d => { d.files.find(f => f.key === 'male-2').anchor = d.files.find(f => f.key === 'trio-1').anchor; },
    d => { d.files.find(f => f.key === 'prince-comic').embed = d.files.find(f => f.key === 'prince-card').embed; },
    d => { d.files.find(f => f.key === 'jin-note').articleOnly = false; },
    d => { d.subjects[0].images[0].decision = 'detail-only'; },
    d => { d.rechecks[0].images[0].sha256 = 'a'.repeat(64); },
    d => { d.checks.find(c => c.id === 'creators/akky').fragmentCheck.positions.fill(5); },
    d => { d.rechecks.find(c => c.additionalImages).additionalImages[0].decision = 'detail-only'; },
    d => { d.rechecks.find(c => c.additionalImages).additionalImages.length = 0; },
    d => { d.subjects[1].characterId = d.subjects[0].characterId; },
  ]) {
    const next = structuredClone(batch);
    mutate(next);
    assert.throws(() => check(next));
  }
  const changed = structuredClone(uses);
  changed.find(r => r.characterId === 'jinsan-notebooklm-note-kun').uses.featured.decision = 'unconfirmed';
  assert.throws(() => check(batch, changed), /Link-only/);
});

test('The 10 comic publications preserve the three numbered episodes and cross-reference the gallery', async () => {
  const collection = load('resource-collections').comics;
  const records = load('resources').records;
  const comics = collection.filter(c => c.series === 'AI生徒会' && c.id.startsWith('prince-council-'));
  assert.equal(comics.length, 10);
  assert.deepEqual(comics.filter(c => c.episode).map(c => c.episode), [1,2,3]);
  assert.equal(await assertPortraitPublications(batch, records, collection, root), 16);
  const withoutSequel = records.filter(r => r.id !== 'meimei-notebooklm-picture-book-2');
  await assert.rejects(assertPortraitPublications(batch, withoutSequel, collection, root));
  comics.at(-1).episode = 10;
  await assert.rejects(assertPortraitPublications(batch, records, collection, root));
});
