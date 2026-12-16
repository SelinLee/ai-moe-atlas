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
  'fuh-gemma-dual-forms', 'fuh-workbuddy-dual-forms',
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
    const expected = ['fantasy-portrait','tech-portrait','fantasy-turnaround','tech-turnaround'];
    const reviewed = [...report.files];
    const chibiReports = {
      'fuh-moss': 'fuh-moss-classic-chibi-and-avatars.json',
      'fuh-workbuddy-dual-forms': 'fuh-workbuddy-chibi-and-avatar-review.json',
    };
    if (chibiReports[id]) {
      const chibiProof = spec.evidenceSnapshots.find(s => s.evidencePath?.endsWith(chibiReports[id]));
      const chibiBytes = await read(chibiProof.evidencePath);
      assert.equal(hash(chibiBytes), chibiProof.sha256);
      const chibi = JSON.parse(chibiBytes);
      const prior = chibi.previousEvidence ?? chibi.priorComparison;
      assert.equal(hash(await read(prior.path)), prior.sha256);
      expected.push('fantasy-chibi', 'tech-chibi');
      reviewed.push(...chibi.files.filter(file => file.disposition === 'collected-original'));
    }
    assert.deepEqual(spec.files.map(o => o.id), expected);
    const folder = spec.evidenceFiles[0].slice(0, -'设定.md'.length);
    for (const file of spec.files) {
      const original = await zip.file(file.id + '/original.png').async('nodebuffer');
      const observed = reviewed.find(o => o.path === file.path);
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

test('Nano Banana retains the complete 13-file edition released by 甶丶', async () => {
  const id = 'fuh-nano-banana';
  const spec = await json(`content/sources/${id}.json`);
  const archive = await JSZip.loadAsync(await read(`public/packs/${id}.zip`));
  const { source } = JSON.parse(await archive.file('manifest.json').async('string'));
  const proof = spec.evidenceSnapshots.find(s => s.evidencePath?.endsWith('fuh-nano-banana-complete-original-set.json'));
  const bytes = await read(proof.evidencePath);
  assert.equal(hash(bytes), proof.sha256);
  const report = JSON.parse(bytes);
  assert.equal(report.commit, spec.revision);
  assert.equal(report.license.id, 'CC-BY-NC-SA-4.0');
  assert.equal(source.rights.commercial, false);
  assert.equal(source.originals.length, 13);
  assert.equal(report.files.length, 13);
  assert.equal(report.files.filter(f => f.disposition === 'added-original').length, 7);
  assert.deepEqual(source.originals.map(o => o.id), report.files.map(f => f.id));
  for (const file of report.files) {
    const original = await archive.file(`${file.id}/original.png`).async('nodebuffer');
    assert.equal(hash(original), file.sourceSha256, file.path);
    assert.equal(hash(await read(`public/collected/${id}/${file.id}/original.png`)), file.sourceSha256, file.path);
  }
});

test('ReiYuki’s Gemini is a separate design with two Pixiv originals and the artist’s grant', async () => {
  const id = 'reiyuki-gemini-chan';
  const entry = (await json('content/characters.json')).find(c => c.id === id);
  assert.equal(entry.entity, 'gemini');
  assert.equal(entry.official, false);
  assert.equal(entry.author, 'ReiYuki');
  assert.equal(entry.method, 'ai-generated');
  assert.equal(entry.originalPublication, 'https://www.pixiv.net/artworks/153130259');
  assert.notEqual((await json('content/baselines.json')).find(b => b.entity === entry.entity).characterId, id);
  const zip = await JSZip.loadAsync(await read(`public/packs/${id}.zip`));
  const { source } = JSON.parse(await zip.file('manifest.json').async('string'));
  const [grant, profile, artwork] = source.evidenceSnapshots;
  assert.equal(grant.url, 'https://github.com/SelinLee/ai-moe-atlas/issues/5');
  assert.equal(profile.website, `https://github.com/${grant.author}/Gemini-artwork`);
  assert.equal(profile.authorId, artwork.authorId);
  assert.equal(profile.url, entry.authorUrl);
  assert.equal(grant.originalPublication, artwork.url);
  assert.equal(artwork.url, entry.originalPublication);
  assert.match(grant.permissionText, /CC BY-NC-SA 4\.0/);
  assert.equal(source.rights.commercial, false);
  const notes = await zip.file('README.txt').async('string');
  for (const credit of [entry.author, entry.originalPublication, entry.licenseUrl, grant.url]) {
    assert.ok(notes.includes(credit));
  }
  assert.equal(hash(await read(artwork.evidencePath)), artwork.sha256);
  assert.deepEqual(source.originals.map(o => [o.id, o.pageNumber, o.width, o.height]), [
    ['portrait', 1, 4096, 6144], ['turnaround', 2, 1672, 941],
  ]);
  for (const [i, original] of source.originals.entries()) {
    const page = artwork.originals[i];
    assert.equal(page.opaque, true);
    assert.equal(original.sourceUrl, page.url);
    assert.equal(original.sha256, page.sha256);
    assert.equal(hash(await zip.file(original.id + '/original.png').async('nodebuffer')), page.sha256);
  }
  for (const e of source.evidence) {
    assert.equal(hash(await zip.file('evidence/' + e.localPath.split('/').at(-1)).async('nodebuffer')), e.sha256);
  }
});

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

test('Perplexity uses the credited Pixiv JPEG and keeps the larger Bilibili PNG separate', async () => {
  const id = 'zipzippipe-perplexity';
  const zip = await JSZip.loadAsync(await read('public/packs/' + id + '.zip'));
  const { source } = JSON.parse(await zip.file('manifest.json').async('string'));
  const statement = source.evidenceSnapshots[0];
  const proof = await read(statement.comparisonEvidence.path);
  assert.equal(hash(proof), statement.comparisonEvidence.sha256);
  const { pixiv, comparison, previousEvidence } = JSON.parse(proof);
  for (const e of previousEvidence) assert.equal(hash(await read(e.path)), e.sha256);
  assert.equal(statement.selectedPage, 17);
  assert.equal(source.rights.license, 'LicenseRef-ZipZipPipe-NC');
  assert.equal(source.rights.commercial, false);
  assert.equal(source.rights.modify, false);
  assert.equal(source.originals.length, 1);
  assert.equal(source.originals[0].sourceUrl, pixiv.original.url);
  const jpeg = await zip.file('portrait/original.jpg').async('nodebuffer');
  assert.equal(hash(jpeg), pixiv.original.sourceSha256);
  assert.equal(hash(jpeg), (await json(previousEvidence[0].path)).files[16].sourceSha256);
  assert.equal(comparison.sourceSha256, (await json(previousEvidence[1].path)).original.sourceSha256);
  assert.notEqual(hash(jpeg), comparison.sourceSha256);
  assert.equal(zip.file('portrait/original.png'), null);
});

test('the coding-tool comparison distinguishes visual matches from creator labels', async () => {
  const proof = await json('content/research/2026-12-13/zipzippipe-coding-tools-portrait-comparison.json');
  const chars = await json('content/characters.json');
  for (const e of proof.previousEvidence) assert.equal(hash(await read(e.path)), e.sha256);
  const gallery = await json(proof.previousEvidence[1].path);
  for (const [entity, position] of [['opencode', 2], ['antigravity', 3], ['kiro', 7], ['cursor', null]]) {
    const c = chars.find(v => v.id === 'zipzippipe-' + entity);
    const file = proof.files.find(v => v.entity === entity);
    if (position === null) {
      assert.equal(file, undefined);
      assert.ok(!c.observations?.some(v => v.url === proof.url));
    } else {
      assert.equal(file.position, position);
      assert.equal(file.sourceSha256, gallery.files[position - 1].sourceSha256);
      assert.ok(c.observations.some(v => v.url === proof.url && v.title.includes(position + ' / 20')));
    }
    assert.equal(c.downloadable, false);
    assert.equal(c.preview, null);
  }
});

test('sticker sources retain every file hash and link back to their publishers', async () => {
  const { records } = await json('content/resources.json');
  const { stickers } = await json('content/resource-collections.json');
  for (const [id, name, count] of [['zipzippipe-deepseek-stickers', 'DeepSeek', 20], ['agy-meme-gemini-neko', 'Gemini', 48]]) {
    const record = records.find(v => v.id === id);
    assert.deepEqual(stickers.find(v => v.id === id).characters, [name]);
    assert.equal(record.usage, 'source-only');
    assert.equal(record.downloadable, false);
    const proof = await json(record.evidence.path);
    assert.equal(proof.url, record.url);
    assert.equal(proof.files.length, count);
    assert.equal(new Set(proof.files.map(f => f.sourceSha256)).size, count);
    for (const [i, file] of proof.files.entries()) {
      assert.equal(file.position, i + 1);
      assert.equal(file.httpStatus, 200);
      assert.match(file.sourceSha256, /^[a-f0-9]{64}$/);
      if (name === 'Gemini') {
        assert.ok(file.rawUrl.includes('/' + proof.commit + '/'));
        assert.ok(file.sourceSha256.startsWith(file.fileHash));
        assert.match(file.gitBlobSha, /^[a-f0-9]{40}$/);
        assert.equal(file.alpha, true);
      } else {
        assert.ok(file.url.endsWith('/148349094_p' + i + '.jpg'));
      }
    }
  }
});

test('the standard Gemma and WorkBuddy portraits match the forms chosen for their turnarounds', async () => {
  const characters = await json('content/characters.json');
  const rows = await json('content/baselines.json');
  const earlierGemma = characters.find(v => v.id === 'larcgpt-gemma');
  assert.equal(earlierGemma.license, 'source-only');
  assert.equal(earlierGemma.downloadable, false);
  for (const [entity, folder] of [['gemma', 'gemma'], ['tencent-workbuddy', 'workbuddy']]) {
    const id = 'fuh-' + folder + '-dual-forms';
    const c = characters.find(v => v.id === id);
    assert.equal(rows.find(v => v.entity === entity).characterId, id);
    assert.equal(c.authorUrl, 'https://www.pixiv.net/users/72492206');
    assert.equal(c.method, 'ai-generated');
    const spec = await json('content/sources/' + id + '.json');
    const roster = await json(spec.evidenceSnapshots.find(v => v.evidencePath).evidencePath);
    const names = ['a 中', 'b 中', '三视图 奇幻', '三视图 科技'];
    assert.deepEqual(spec.files.slice(0, names.length).map(v => v.path.split('/').at(-1)), names.map(n => folder + ' ' + n + '.png'));
    assert.equal(roster.author.url, c.authorUrl);
    if (folder === 'workbuddy') {
      const comparison = await read(roster.comparison.pixiv.path);
      assert.equal(hash(comparison), roster.comparison.pixiv.sha256);
      const { files, url, artist } = JSON.parse(comparison);
      assert.equal(artist.url, c.authorUrl);
      assert.ok(c.observations.some(v => v.url === url));
      assert.equal(new Set(files.map(f => f.sourceSha256)).size, 13);
      const old = await json(roster.previousEvidence.path);
      for (const file of files) {
        assert.equal(old.files.find(f => f.path === file.matches).sourceSha256, file.sourceSha256);
      }
      assert.deepEqual(roster.comparison.pixivPages, [2, 1, 8, 7]);
      for (const [i, page] of roster.comparison.pixivPages.entries()) {
        assert.equal(files[page - 1].sourceSha256, spec.files[i].sha256);
      }
    }
  }
});

test('Whale Girl pack retains both Pixiv JPEGs and the two authors’ linked statements', async () => {
  const id = 'zipzippipe-deepseek';
  const manifest = await json('public/collected/' + id + '/manifest.json');
  const zip = await JSZip.loadAsync(await read('public/packs/' + id + '.zip'));
  const { source } = manifest;
  const [upstream, adaptation, gallery] = source.evidenceSnapshots;
  assert.equal(adaptation.originalPublication, upstream.url);
  assert.equal(adaptation.url, source.rights.evidenceUrl);
  assert.deepEqual(source.attribution.map(a => a.name), ['上善无形', 'ZipZipPipe']);
  assert.equal(source.rights.license, 'CC-BY-NC-SA-4.0');
  assert.equal(source.rights.commercial, false);
  for (const proof of [upstream, adaptation, gallery]) assert.match(proof.permissionText, /CC BY-NC-SA 4\.0/);
  assert.match(gallery.permissionText, /deepseek/i);
  const proof = await read(gallery.comparisonEvidence.path);
  assert.equal(hash(proof), gallery.comparisonEvidence.sha256);
  const { originals } = JSON.parse(proof);
  assert.deepEqual(source.originals.map(x => x.pageNumber), [1, 2]);
  for (const [i, file] of source.originals.entries()) {
    assert.equal(file.sourceUrl, originals[i].url);
    assert.equal(file.sha256, originals[i].sha256);
    assert.equal(hash(await zip.file(file.id + '/original.jpg').async('nodebuffer')), file.sha256);
  }
  for (const e of source.evidence) {
    assert.equal(hash(await zip.file('evidence/' + e.localPath.split('/').at(-1)).async('nodebuffer')), e.sha256);
  }
});

test('ten linked Bilibili portraits and Pixiv pages keep independent file evidence', async () => {
  const review = await json('content/research/2026-12-13/zipzippipe-updates-ten-paired-portraits.json');
  const chars = await json('content/characters.json');
  const {records} = await json('content/resources.json');
  const gallery = records.find(x => x.url === review.url);
  const previous = await read(review.previousEvidence.path);
  assert.equal(hash(previous), review.previousEvidence.sha256);
  const files = JSON.parse(previous).files;
  assert.deepEqual(review.matches.map(x => x.pixivPage), [4, 9, 10, 11, 12, 14, 15, 16, 17, 19]);
  for (const item of review.matches) {
    const {pixiv, bilibili, pixivPage} = item;
    assert.equal(files[pixivPage - 1].sourceSha256, pixiv.sha256);
    assert.notEqual(pixiv.sha256, bilibili.image.sha256);
    assert.deepEqual([pixiv.width, pixiv.height], [bilibili.image.width, bilibili.image.height]);
    const source = records.find(x => x.id === item.resource);
    assert.equal(source.url, bilibili.url);
    assert.ok(gallery.relations.some(r => r.url === source.url && r.title.includes(item.name)));
    if (!item.characterId) continue;
    const character = chars.find(c => c.id === item.characterId);
    assert.equal(character.originalPublication, source.url);
    assert.ok(character.observations.some(o => o.url === gallery.url && o.title.includes(pixivPage + ' / 20')));
    assert.ok(source.relations.some(r => r.url === gallery.url));
    assert.equal(character.downloadable, false);
  }
});

test('Bilibili first frames have their own evidence and do not replace pending covers', async () => {
  const links = await json('content/upload-cover-links.json');
  const { records } = await json('content/resources.json');
  for (const link of links.bilibiliFirstFrames) {
    const record = records.find(r => r.url === link.publication);
    const pending = links.pending.find(r => r.bvid === record.bvid);
    assert.ok(pending);
    assert.ok(!links.covers.some(c => c.bvid === record.bvid));
    const proof = await read(link.evidence.path);
    assert.equal(hash(proof), link.evidence.sha256);
    const review = JSON.parse(proof);
    const frame = review.frames.find(f => f.bvid === record.bvid);
    assert.equal(frame.field, 'data.pages[0].first_frame');
    assert.equal(frame.source.sha256, pending.sourceSha256);
    assert.notEqual(frame.returnedCover.url, link.imageUrl);
    assert.equal(frame.directAccess.sha256, frame.image.sha256);
    const archive = await read(review.likes.path);
    assert.equal(hash(archive), review.likes.sha256);
    const video = JSON.parse(archive).videos.find(v => v.bvid === record.bvid);
    assert.equal(video.publisherId, frame.publisherId);
    assert.equal(video.title, frame.sourceTitle);
    assert.equal(video.pubdate, frame.pubdate);
  }
});

test('OpenCode links the artist’s ninth Bilibili image to Pixiv page two with separate hashes', async () => {
  const review = await json('content/research/2026-12-13/zipzippipe-opencode-two-publications.json');
  const { bilibili, pixiv } = review;
  const [original, gallery] = await Promise.all([bilibili, pixiv].map(async source => {
    const bytes = await read(source.previousEvidence.path);
    assert.equal(hash(bytes), source.previousEvidence.sha256);
    assert.deepEqual([source.image.width, source.image.height], [2160, 3840]);
    return JSON.parse(bytes);
  }));
  assert.deepEqual([bilibili.position, pixiv.position], [9, 2]);
  assert.equal(original.originalArtwork.sourceSha256, bilibili.image.sha256);
  assert.equal(gallery.files[pixiv.position - 1].sourceSha256, pixiv.image.sha256);
  assert.notEqual(bilibili.image.sha256, pixiv.image.sha256);
  const { records } = await json('content/resources.json');
  for (const [source, other] of [[bilibili, pixiv], [pixiv, bilibili]]) {
    const resource = records.find(r => r.url === source.publication);
    assert.ok(resource.relations.some(r => r.url === other.publication));
  }
});
