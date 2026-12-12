import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import { planLikeRefresh } from '../scripts/lib/like-refresh.mjs';
import { allowsUse } from '../src/lib/usage-policy.mjs';

const read = path => readFile(new URL('../' + path, import.meta.url));
const json = async path => JSON.parse(await read(path));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('an eligible family has a reviewed representative and a usable preview', async () => {
  const characters = await json('content/characters.json');
  const baselines = await json('content/baselines.json');
  const reviews = await json('content/reviews/artwork-uses.json');
  const ready = characters.filter(c => c.downloadable && c.preview && allowsUse(reviews, c.id, 'featured'));
  for (const family of new Set(ready.map(c => c.entity))) {
    const selection = baselines.find(b => b.entity === family);
    assert.ok(ready.some(c => c.entity === family && c.id === selection?.characterId), family);
  }
});

for (const id of [
  'fuh-moss', 'fuh-longcat', 'fuh-stepfun-dual-forms',
  'fuh-hunyuan-dual-forms', 'fuh-ant-ling-dual-forms', 'fuh-unisound-dual-forms',
]) {
  test(`${id} retains both portraits, both turnarounds and their artwork-specific evidence`, async () => {
    const spec = await json(`content/sources/${id}.json`);
    const zip = await JSZip.loadAsync(await read(`public/packs/${id}.zip`));
    const manifest = JSON.parse(await zip.file('manifest.json').async('string'));
    const proof = spec.evidenceSnapshots.find(s => s.evidencePath);
    const bytes = await read(proof.evidencePath);
    assert.equal(hash(bytes), proof.sha256);
    const report = JSON.parse(bytes);
    assert.equal(hash(await read(report.previousEvidence.path)), report.previousEvidence.sha256);
    const declaration = await zip.file('evidence/设定.md.txt').async('string');
    assert.match(declaration, /@甶丶.*CC BY-NC-SA 4\.0/);
    assert.equal(manifest.source.rights.commercial, false);
    const review = (await json('content/reviews/artwork-uses.json')).find(r => r.characterId === id);
    assert.deepEqual(review.uses.featured.conditions, manifest.source.rights.terms);
    assert.deepEqual(spec.files.map(o => o.id), ['fantasy-portrait','tech-portrait','fantasy-turnaround','tech-turnaround']);
    const folder = spec.evidenceFiles[0].slice(0, -'设定.md'.length);
    for (const file of spec.files) {
      const original = await zip.file(file.id + '/original.png').async('nodebuffer');
      const observed = report.files.find(o => o.path === file.path);
      assert.ok(file.path.startsWith(folder));
      assert.ok(declaration.includes('`' + file.path.slice(folder.length) + '`'));
      assert.equal(observed.commit, spec.revision);
      assert.equal(observed.sourceSha256, file.sha256);
      assert.equal(hash(original), file.sha256);
      assert.equal(createHash('sha1').update('blob ' + original.length + '\0').update(original).digest('hex'), observed.gitBlobSha);
    }
    for (const e of manifest.source.evidence) {
      assert.equal(hash(await zip.file('evidence/' + e.localPath.split('/').at(-1)).async('nodebuffer')), e.sha256);
    }
  });
}

test('the two-form StepFun license is confined to its repository edition', async () => {
  const characters = await json('content/characters.json');
  const original = characters.find(c => c.id === 'fuh-stepfun');
  const dual = characters.find(c => c.id === 'fuh-stepfun-dual-forms');
  assert.equal(original.downloadable, false);
  assert.equal(original.licenseUrl, 'https://github.com/lmy414/ai-girl-stickers/issues/19');
  assert.notEqual(dual.originalPublication, original.originalPublication);
  assert.equal(dual.license, 'CC-BY-NC-SA-4.0');
  assert.ok(dual.observations.some(o => o.url === original.originalPublication));
});

const now = '2026-12-11T16:00:00Z'; // Midnight in Beijing.
const videos = () => Array.from({ length: 103 }, (_, i) => ({
  category: 'animation', bvid: 'BV' + String(i + 1).padStart(10, '0'), id: String(i + 1),
  publicationDate: '2026-09-12', likes: { count: 103 - i, observedAt: '2026-12-11T15:59:59Z' },
}));

test('tier selection respects Beijing days, rank boundaries, recent posts and the batch limit', () => {
  const items = videos();
  items[20].likes.observedAt = items[99].likes.observedAt = '2026-12-09T01:00:00Z';
  items[100].likes.observedAt = '2026-11-12T02:00:00Z';
  items[101].publicationDate = '2026-11-29';
  items[102].publicationDate = '2026-11-28';
  items[101].likes.observedAt = items[102].likes.observedAt = '2026-12-09T00:00:00Z';
  items.push({ category: 'animation', awemeId: '1' }, { category: 'sources', bvid: 'BV1234567890' });
  const plan = planLikeRefresh(items.reverse(), [], { now });
  assert.equal(plan.ranked, 103);
  assert.equal(plan.dueCount, 24);
  assert.deepEqual(plan.selected.slice(19).map(r => [r.rank, r.intervalDays]), [[20,1],[21,3],[100,3],[101,30],[102,3]]);
  assert.deepEqual(planLikeRefresh(items, [], { now, limit: 2 }).selected, plan.selected.slice(0,2));
  assert.throws(() => planLikeRefresh(items, [], { limit: 0 }));
});

test('failures affect only retry timing and a later success clears the failure', () => {
  const items = videos();
  for (const item of items) item.likes.observedAt = now;
  for (const i of [0,20,21]) items[i].likes.observedAt = '2026-11-01T00:00:00Z';
  const failures = [0,20,21,22].map(i => ({ bvid: items[i].bvid, observedAt: i === 21 ? '2026-12-05T03:00:00Z' : '2026-12-11T03:00:00Z' }));
  const archives = [{ refreshFailures: failures }, { refreshFailures: [{ ...failures[1], observedAt: '2026-11-02T00:00:00Z' }] }];
  const before = structuredClone(items);
  const plan = planLikeRefresh(items, archives, { now });
  assert.equal(plan.unresolved, 3);
  assert.deepEqual(plan.selected.map(r => [r.rank,r.intervalDays,r.retry]), [[1,1,true],[22,7,true]]);
  assert.deepEqual(items, before);
  for (const item of items) item.likes.observedAt = now;
  assert.equal(planLikeRefresh(items, archives, { now }).dueCount, 0);
});
