import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { assertCreatorDetails, detailSource, isCreatorDetail, renderDetail } from '../scripts/lib/creator-details.mjs';
import { allowsUse, hasApprovedAvatar, purposes } from '../src/lib/usage-policy.mjs';

const read = file => JSON.parse(readFileSync('content/' + file + '.json','utf8'));
const snapshot = read('research/2026-12-26/family-portraits');
const gallery = read('research/2026-12-26/zipzippipe-pixiv-index').albums.find(a => a.id === 150718881);
const reviews = read('reviews/artwork-uses'), characters = read('characters'), families = read('baselines');
const details = reviews.filter(isCreatorDetail);
const check = (data = snapshot, uses = reviews) => assertCreatorDetails(data, uses, characters, families);

test('Each of the 18 families has per-file evidence, including alternate Suno and Midjourney creators', async () => {
  assert.equal(await check(), 15);
  assert.equal(snapshot.subjects.length, 27);
  assert.equal(new Set(snapshot.subjects.map(s => s.entity)).size, 18);
  assert.equal(snapshot.files.length, 109);
  assert.equal(details.length, 15);
  assert.equal(details.filter(r => r.avatarExcerpt.basis === 'creator-remix-statement').length, 14);
  for (const row of details) {
    assert(hasApprovedAvatar(row));
    assert(!purposes.some(p => allowsUse(reviews, row.characterId, p)));
    assert(!row.avatarExcerpt.license);
    const source = detailSource(snapshot, row);
    assert.notEqual(source.sha256, row.avatarExcerpt.output.sha256);
    assert(source.originalUse === 'link-only');
  }
  const pending = snapshot.subjects.filter(s => !s.images.some(i => i.decision === 'detail-only') &&
    families.some(f => f.characterId === s.characterId));
  assert.deepEqual(pending.map(s => s.entity).sort(), ['gemini-notebook']);
  for (const id of ['shuyuyin-suno-christmas','green-thursday-midjourney-fides']) {
    assert(!hasApprovedAvatar(reviews.find(r => r.characterId === id)));
  }
});

test('The Namazu grant stays with the exact sheet, front crop and both credits', async () => {
  const row = details.find(r => r.characterId === 'makita-namazu');
  const grant = snapshot.artworkStatement;
  const file = detailSource(snapshot,row);
  assert.equal(grant.url, file.post);
  assert.equal(file.kind,'views');
  assert.equal(grant.author, '牧田');
  assert.equal(file.sha256, row.avatarExcerpt.sourceSha256);
  assert.equal(row.avatarExcerpt.output.width, 800);
  const namazu = snapshot.subjects.filter(s => s.entity === 'sakana-namazu').flatMap(s => s.images);
  assert.equal(namazu.length,11);
  assert.equal(namazu.filter(i => i.variant).length,3);
  assert.deepEqual(namazu.filter(i => i.decision !== 'link-only').map(i => i.key),[file.key]);
  for (const patch of [{basis:snapshot.generalStatement.scope}, {permission:snapshot.generalStatement.url},
    {sourceKey:'kiro-group'}, {termsSha256:'0'.repeat(64)}, {sourceSha256:'1'.repeat(64)},
    {region:{left:0,top:0,size:800}}, {scope:'full-portrait'}, {license:'CC BY'}]) {
    assert(!hasApprovedAvatar({...row,avatarExcerpt:{...row.avatarExcerpt,...patch}}));
  }
  for (const author of row.attribution) assert(!hasApprovedAvatar({...row, attribution:[author]}));
  assert(!hasApprovedAvatar({...row,characterId:'links-lt-namazu-leonis'}));
  for (const change of [{source:file.source.split('?')[0]}, {author:'りんくす'}, {check:'makgrant/article'}]) {
    const wrong = structuredClone(snapshot);
    Object.assign(wrong.files.find(f => f.key === file.key),change);
    await assert.rejects(check(wrong));
  }
});

test('All 11 Pixiv matches use the exact original file and keep the album’s source-only status', () => {
  const files = snapshot.files.filter(f => f.post === gallery.url);
  assert.equal(files.length, 11);
  for (const f of files) {
    const g = gallery.files.find(g => g.position === f.position);
    assert.equal(f.sha256, g.sha256);
    assert.equal(f.source, g.url);
    assert.equal(g.terms, 'source-only');
    const s = snapshot.subjects.find(s => s.images.some(i => i.key === f.key));
    if (g.characterId) assert.equal(s.characterId, g.characterId);
    else assert.equal(s.characterId, 'zipzippipe-midjourney');
    if (g.bilibili) {
      const match = s.images.find(i => snapshot.files.some(b => i.key === b.key && b.sha256 === g.bilibili.sha256));
      assert(match, s.characterId);
      if (g.bilibili.memberFromLeft) assert.equal(match.slot, g.bilibili.memberFromLeft);
    }
  }
});

test('Each of 56 series figures and both Namazu turnarounds has its own author-page anchor', () => {
  const series = snapshot.files.filter(f => f.author === 'Green_Thursday');
  assert.equal(new Set(series.map(f => f.post)).size, 7);
  assert.equal(new Set(series.map(f => f.anchor)).size, 56);
  const namazu = snapshot.subjects.find(s => s.characterId === 'links-lt-namazu-leonis');
  const publication = snapshot.checks.find(c => c.url === namazu.termsUrl.split('#')[0]);
  assert.equal(namazu.termsUrl, publication.url + '#' + publication.fragmentCheck.promptParagraph);
  const academy = snapshot.files.find(f => f.key === 'namazu-tsukuyomi');
  const previous = read('research/2026-12-24/links-lt-tsukuyomi-creator-site');
  assert.equal(academy.sha256, previous.portraits.find(p => p.atlasCharacter === namazu.characterId).sha256);
  assert.equal(academy.post + '#' + academy.anchor, 'https://aihikiyose.com/#characters');
  assert.equal(academy.creatorCard.official, false);
  assert.equal(snapshot.checks.reduce((n, c) => n + (c.fragmentCheck?.figures ?? 0), 0), 69);
  const views = snapshot.files.filter(f => f.kind === 'views' && f.author === 'りんくす');
  assert.deepEqual(views.map(f => [f.post + '#' + f.anchor, f.width, f.height]), [
    ['https://note.com/links_lt/n/n601a51725cf0#04a67d41-801e-44d4-8186-c3bf07553390',1672,941],
    ['https://note.com/links_lt/n/n4a716d91dde5#ceea9f91-6665-46d3-addc-2d43c6aec883',1086,1448],
  ]);
});

test('No broad reuse, new source, reassigned group member or loss of artist credit', async () => {
  const row = details.find(r => r.characterId === 'zipzippipe-cursor');
  for (const patch of [
    {basis:'other'}, {scope:'full-portrait'}, {permission:'https://www.pixiv.net/artworks/150718881'},
    {license:'https://creativecommons.org/licenses/by-nc-sa/4.0/'}, {output:{...row.avatarExcerpt.output, creditSha256:null}},
  ]) assert(!hasApprovedAvatar({...row,avatarExcerpt:{...row.avatarExcerpt,...patch}}));
  for (const patch of [{region:{left:0,top:0,size:1254}}, {sourcePage:2}, {sourceKey:'midjourney-group'}, {termsSha256:'0'.repeat(64)}]) {
    assert.throws(() => detailSource(snapshot,{...row,avatarExcerpt:{...row.avatarExcerpt,...patch}}));
  }
  const wrong = structuredClone(snapshot);
  wrong.subjects.find(s => s.characterId === row.characterId).images[0].slot = 2;
  assert.throws(() => detailSource(wrong,row), /position/);
  await assert.rejects(renderDetail(snapshot, row, Buffer.from('wrong file')), /Wrong original/);
  for (const field of ['creditSha256','regionSha256','sha256']) {
    const changed = structuredClone(details[0]);
    changed.avatarExcerpt.output[field] = 'f'.repeat(64);
    await assert.rejects(check(snapshot,reviews.map(r=>r===details[0]?changed:r)), /Changed|Different/);
  }
});

test('Separate author versions stay link-only for both pending families', async () => {
  for (const [id, positions, author] of [
    ['note-sakana-namazu-catfish', [9,10,1], '燕猫'],
    ['notebooklm-noto-chan', [14,15,16,17], 'あっきーたん'],
  ]) {
    const entry = snapshot.subjects.find(s => s.characterId === id);
    const alt = snapshot.subjects.filter(s => s.entity === entry.entity);
    assert.equal(alt.length, 3);
    assert.equal(new Set(alt.map(s => s.author)).size, alt.length);
    assert(entry.author.startsWith(author));
    assert(!hasApprovedAvatar(reviews.find(r => r.characterId === id)));
    assert(entry.images.every(item => item.decision === 'link-only'));
    const files = entry.images.map(item => snapshot.files.find(f => f.key === item.key));
    assert.deepEqual(files.map(f => f.position), positions);
    assert.equal(new Set(files.map(f => f.anchor)).size, files.length);
    for (const f of files) {
      assert.equal(f.author, entry.author);
      assert(f.post.startsWith(entry.profile + '/n/'));
      assert(f.captionCheck && f.anchor && f.publishedAt);
      assert.equal(f.originalUse, 'link-only');
    }
  }
  const switched = structuredClone(snapshot);
  switched.files.find(f => f.key === 'akky-notebook-14').captionCheck = 'last-two/nekoapi';
  await assert.rejects(check(switched));
});

test('Only the Suno and Cursor original editions include a separate row of three full-body views', async () => {
  const files = snapshot.files.filter(f => f.site === 'aimbti');
  assert.equal(files.length, 8);
  assert.deepEqual(files.filter(f => f.kind === 'views').map(f => f.key).sort(),
    ['merlin-cursor-classic', 'merlin-suno-classic']);
  const subjects = snapshot.subjects.filter(s => s.author === '导演梅林君');
  assert.deepEqual(subjects.map(s => s.entity).sort(), ['cursor', 'gemini-notebook', 'midjourney', 'suno']);
  for (const s of subjects) {
    assert.deepEqual(s.images.map(i => i.decision), ['link-only', 'link-only']);
    assert(!hasApprovedAvatar(reviews.find(r => r.characterId === s.characterId)));
  }
  for (const change of [{kind:'views'}, {edition:'classic'}, {source:files[0].source}]) {
    const invalid = structuredClone(snapshot);
    Object.assign(invalid.files.find(f => f.key === 'merlin-notebooklm-cute'), change);
    await assert.rejects(check(invalid));
  }
});
