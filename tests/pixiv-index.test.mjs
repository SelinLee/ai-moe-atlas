import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { allowsUse } from '../src/lib/usage-policy.mjs';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const review = json('content/research/2026-12-26/zipzippipe-pixiv-index.json');
const records = new Map(json('content/resources.json').records.map(r => [r.id, r]));
const characters = new Map(json('content/characters.json').map(c => [c.id, c]));
const uses = json('content/reviews/artwork-uses.json');
const [portraits, stickers, updates] = review.albums;
const all = review.albums.flatMap(album => album.files);

test('ZipZipPipe work order, account, dates and original file identities', () => {
  assert.equal(review.artistId, '18604994');
  assert.deepEqual(review.albums.map(a => [a.id, a.pageCount]), [[148186519,17],[148349094,20],[150718881,20]]);
  assert.equal(new Set(all.map(f => f.sha256)).size, 57);
  for (const ref of review.previous) assert.equal(digest(ref.path), ref.sha256);
  for (const album of review.albums) {
    const r = records.get(album.resource);
    assert.equal(r.publisher, review.artist);
    assert.equal(r.url, album.url);
    assert.equal(album.url, 'https://www.pixiv.net/artworks/' + album.id);
    assert.equal(r.publicationDate, new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(album.createDate)));
    assert.equal(album.checks.length, 2);
    assert.equal(album.files.length, album.pageCount);
    assert.equal(album.aiType, 2);
    for (const [idx, f] of album.files.entries()) {
      assert.equal(f.position, idx + 1);
      assert.equal(new URL(f.url).hostname, 'i.pximg.net');
      assert.ok(f.url.endsWith('/' + album.id + '_p' + idx + '.jpg'));
      assert.equal(f.httpStatus, 200);
      assert.equal(f.observedAt.slice(0,10), review.reviewedAt);
      for (const lang of ['zh','en','ja']) assert.ok(f.label[lang]?.trim());
      if (f.characterId) assert.ok(characters.has(f.characterId));
    }
  }
});

test('Each preview is specifically approved and checked against the retained original', () => {
  assert.equal(new Set(portraits.files.map(f => f.characterId)).size, 15);
  for (const f of portraits.files) {
    const c = characters.get(f.characterId);
    assert.equal(f.terms, f.position <= 2 ? 'CC-BY-NC-SA-4.0' : 'LicenseRef-ZipZipPipe-NC');
    assert.equal(c.license, f.terms);
    assert.ok(allowsUse(uses, c.id, 'featured'));
    assert.ok(uses.find(u => u.characterId === c.id).artworks.some(a => a.assetId === f.asset && a.sha256 === f.sha256));
    const original = json('public/collected/' + c.id + '/source.json').originals.find(a => a.id === f.asset);
    assert.equal(original.sourcePage, portraits.url);
    for (const key of ['url','sha256','bytes','width','height']) assert.equal(f[key], original[key]);
    assert.equal(digest('public/' + original.localPath), f.sha256);
  }
  for (const [album,path] of [
    [stickers,records.get(stickers.resource).evidence.path],
    [updates,'content/research/2026-11-22/zipzippipe-pixiv-followup-twenty-originals.json'],
  ]) {
    const previous = json(path);
    for (const [idx,f] of album.files.entries()) {
      assert.equal(f.terms, 'source-only');
      assert.equal(f.asset, undefined);
      assert.equal(f.sha256, previous.files[idx].sourceSha256);
      assert.equal(f.url, previous.files[idx].url);
    }
  }
});

test('Cross-posts distinguish compositions, versions and tentative group identifications', () => {
  assert.equal(portraits.files.filter(f=>f.comparison==='sameComposition').length, 9);
  assert.equal(portraits.files.filter(f=>f.comparison==='variant').length, 7);
  assert.deepEqual(updates.files.filter(f=>f.comparison==='group').map(f=>[f.position,f.bilibili.memberFromLeft]), [[3,4],[7,2],[13,2],[20,5]]);
  assert.deepEqual(updates.files.filter(f=>f.comparison==='unnamed').map(f=>f.position), [1,6,8,18]);
  assert.equal(updates.files[1].bilibili.position, 9);
  assert.equal(updates.files[9].characterId, undefined);
  assert.equal(updates.files[9].label.en.split(' · ')[0], 'GitHub');
  assert.equal(updates.files.filter(f=>f.comparison==='sameComposition').length, 11);
  for (const f of all.filter(f=>f.bilibili)) {
    const pair = f.bilibili;
    const post = review.bilibiliChecks[pair.resource];
    assert.equal(post.artistId, '4168597');
    assert.equal(post.artist, review.artist);
    assert.equal(post.publication, records.get(pair.resource).url);
    assert.ok(post.publication.endsWith('/' + new URL(post.api.url).searchParams.get('id')));
    assert.equal(post.api.httpStatus, 200);
    assert.match(pair.sha256, /^[a-f0-9]{64}$/);
    assert.notEqual(pair.sha256, f.sha256);
    if (f.comparison==='sameComposition') {
      assert.equal(pair.width, f.width);
      assert.equal(pair.height, f.height);
      if (f.asset) assert.ok(pair.rootMeanSquareDifference < 1);
    }
  }
});
