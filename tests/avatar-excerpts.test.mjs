import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertAvatarExcerpts, reviewedSource, renderExcerpt } from '../scripts/lib/avatar-excerpts.mjs';
import { assertRepresentativeSources } from '../scripts/lib/creator-originals.mjs';
import { allowsUse, hasApprovedAvatar, purposes } from '../src/lib/usage-policy.mjs';
import { readFilters } from '../src/lib/catalog-state.mjs';

const json = async path => JSON.parse(await readFile('content/' + path + '.json', 'utf8'));
const originals = await json('research/2026-12-26/creator-originals');
const reviews = await json('reviews/artwork-uses');
const selections = await json('baselines');
const characters = await json('characters');
const approved = reviews.filter(r => r.avatarExcerpt && !r.avatarExcerpt.basis);

test('Each reviewed family has one signed native detail, independent of originals and packs', async () => {
  assert.equal(await assertAvatarExcerpts(originals, reviews, selections), 12);
  assert.deepEqual(approved.map(r => r.characterId).sort(), originals.families.map(f => f.characterId).sort());
  for (const r of approved) {
    const c = characters.find(c => c.id === r.characterId);
    assert(hasApprovedAvatar(r));
    assert(!c.preview && !c.downloadable && !c.assets.length);
    assert(!purposes.some(p => allowsUse(reviews, c.id, p)));
    const { file } = reviewedSource(originals, r);
    assert.notEqual(file.sha256, r.avatarExcerpt.output.sha256);
    assert(r.avatarExcerpt.region.size >= 512);
  }
  assert.equal(readFilters('?kind=portrait', []).kind, 'portrait');
});

for (const [characterId, sourcePath, width] of [
  ['fuh-sensenova', '角色/sensenova/04_Q版/sensenova Q版 a.png', 464],
  ['fuh-magi', '角色/magi/04_Q版/magi Q版 a.png', 576],
]) test(characterId + ' has a reviewed chibi detail with a separate credit and native alpha', async () => {
  const row = reviews.find(r => r.characterId === characterId);
  const {file, signature} = reviewedSource(originals, row);
  assert.equal(signature, null);
  assert.equal(file.kind, 'chibi');
  assert.equal(file.path, sourcePath);
  assert.equal(file.sha256, row.avatarExcerpt.sourceSha256);
  assert.equal(row.avatarExcerpt.output.width, width);
  assert(hasApprovedAvatar(row));
  assert(!purposes.some(p => allowsUse(reviews, row.characterId, p)));
  for (const change of [
    a => { a.sourcePage++; }, a => { a.region.left--; }, a => { a.license = ''; },
    a => { a.termsSha256 = '0'.repeat(64); }, a => { a.sourceSha256 = '0'.repeat(64); },
    a => { a.signature = {}; }, a => { a.permission = row.evidenceUrl; },
  ]) {
    const bad = structuredClone(row);
    change(bad.avatarExcerpt);
    assert(!hasApprovedAvatar(bad));
    assert.throws(() => reviewedSource(originals, bad), /gallery artwork/);
  }
  const bad = structuredClone(row);
  bad.avatarExcerpt.output.creditSha256 = 'f'.repeat(64);
  await assert.rejects(assertAvatarExcerpts(originals, [bad], selections), /Typeset credit/);
  const legacy = structuredClone(row);
  delete legacy.avatarExcerpt.basis;
  legacy.avatarExcerpt.output.signatureSha256 = approved[0].avatarExcerpt.output.signatureSha256;
  assert(!hasApprovedAvatar(legacy), 'Missing gallery approval must not fall back to the signed set');
  const resized = structuredClone(row);
  resized.avatarExcerpt.output.width++;
  assert(!hasApprovedAvatar(resized));
  await assert.rejects(renderExcerpt(originals, row, Buffer.alloc(16)), /SHA-256 mismatch/);
});

test('Do not accept changed grants, source pages, coordinates, credits, or replacement bytes', async () => {
  for (const [change, reason] of [
    [a => { a.decision = 'unconfirmed'; }, /approval/],
    [a => { a.scope = 'original'; }, /approval/],
    [a => { a.sourcePage = 1; }, /avatar file/],
    [a => { a.sourceSha256 = '0'.repeat(64); }, /avatar file/],
    [a => { a.permission = 'https:\/\/example.com'; }, /Expected values/],
    [a => { a.license = ''; }, /Expected values/],
    [a => { a.signature.left--; }, /signature/],
    [a => { a.region.left++; }, /mismatched source region/],
    [a => { a.region.top = -1; }, /bounds/],
    [a => { a.inspection.ja = ''; }, /visual review/],
    [a => { a.output.sha256 = '0'.repeat(64); }, /bytes/],
    [a => { a.output.path = 'arbitrary.png'; }, /path/],
    [a => { a.output.signatureSha256 = '0'.repeat(64); }, /signature/],
  ]) {
    const r = structuredClone(approved[0]);
    change(r.avatarExcerpt);
    await assert.rejects(assertAvatarExcerpts(originals, [r], selections), reason);
  }
  await assert.rejects(assertAvatarExcerpts(originals, approved.slice(1), selections), /Unreviewed file/);
  await assert.rejects(renderExcerpt(originals, approved[0], Buffer.from('unverified')), /Original SHA-256/);
});

test('Supplemental post dimensions and independent designs cannot broaden an artwork grant', async () => {
  const data = await json('research/2026-12-26/representative-sources');
  assert.equal(assertRepresentativeSources(data, originals), 15);
  assert.equal(data.pixiv.reduce((n, p) => n + p.pageCount, 0), 143);
  for (const change of [
    d => { d.yaji.source.display = 'allowed'; },
    d => { d.yaji.source.designer = '甶丶'; },
    d => { d.yaji.earlier.commit = d.yaji.source.commit; },
    d => { d.yaji.families[0].files[0].preview = 'local.png'; },
    d => { d.pixiv[0].pageCount--; },
    d => { d.pixiv[0].creatorId = '0'; },
  ]) {
    const copy = structuredClone(data);
    change(copy);
    assert.throws(() => assertRepresentativeSources(copy, originals));
  }
  const original = structuredClone(approved[0]);
  assert(!hasApprovedAvatar({ ...original, avatarExcerpt: undefined }));
  original.avatarExcerpt.output.path = 'arbitrary.png';
  assert(!hasApprovedAvatar(original));
});
