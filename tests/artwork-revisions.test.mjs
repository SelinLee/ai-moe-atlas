import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {quickTerms} from '../src/lib/quick-results.mjs';
import {artworkRevisions} from '../src/lib/revision-terms.mjs';

const json = async file => JSON.parse(await readFile('content/' + file, 'utf8'));
const characters = await json('characters.json');
const {records} = await json('resources.json');
const author = 'fuzhu-ai-chan/ai-chan-designs';
const expectations = {
  'zipzippipe-gemini': ['v1.58', 14, 4, 'a7f89c3b60cc748ea01191adace5056f2f04d01c', '7047f38c19a2209458092fc0c535e2a2fa12ddd0fa09fdba5c626cdf03862e24'],
  'zipzippipe-claude': ['v1.59', 6, 1, '874d3e4feff948e115680020245dbe70b9fcb577', '27e150911d2dc7d0d07b5e35541de19cdec00bb8036198ed009668a3c7e303e7'],
  'zipzippipe-chatgpt': ['v1.61', 10, 4, '41c4cb8d344032341061fdcfacf31da1e5a0c683', '60d50eab01e4d79e1f98531d443af03bd605a4e6e807edd6a23222060a91dcc6'],
};

test('version numbers and portrait labels have fast first pages even when only a related gallery matches', async () => {
  const terms = new Set(quickTerms(await json('entities.json'), characters));
  for (const r of artworkRevisions) {
    assert.ok(terms.has(r.version));
    for (const alias of r.searchAliases ?? []) {
      assert.ok(terms.has(alias.normalize('NFKC').toLowerCase()));
    }
    for (const portrait of r.portraits) {
      const name = portrait.label.normalize('NFKC').toLowerCase();
      assert.ok(terms.has(name));
      assert.ok(terms.has(r.characterId.slice('zipzippipe-'.length) + ' ' + name));
    }
  }
});

test('derivative galleries retain both credits, artwork-specific terms and original versions', () => {
  assert.deepEqual(artworkRevisions.map(r => r.characterId).sort(), Object.keys(expectations).sort());
  const previous = new Set();
  for (const r of artworkRevisions) {
    const original = characters.find(c => c.id === r.characterId);
    assert.equal(original.author, r.originalDesigner);
    assert.equal(r.publication, 'https://github.com/' + author + '/commit/' + r.commit);
    const [version, portraits, lineups, commit, hash] = expectations[r.characterId];
    assert.equal(r.commit, commit);
    assert.equal(r.version, version);
    assert.equal(r.portraits.length, portraits);
    assert.equal(r.lineups.length, lineups);
    const notes = r.documents.find(d => d.path === '衍生差分区/' + original.entity + '/说明.md');
    assert.equal(notes.sha256, hash);
    assert.equal(notes.url, r.artworkTerms.source);
    assert.equal(r.artworkTerms.atlasUse, 'external-links-only');
    assert.equal(r.artworkTerms.commercial, false);
    assert.equal(r.artworkTerms.license, 'CC-BY-NC-SA-4.0');
    assert.deepEqual(r.artworkTerms.attribution, [original.author, r.publisher]);
    for (const id of r.earlierResourceIds) {
      assert.ok(!previous.has(id));
      previous.add(id);
      const old = records.find(row => row.id === id);
      assert.equal(old.category, 'sources');
      assert.equal(old.publisher, r.publisher);
      assert.ok(decodeURIComponent(new URL(old.url).pathname).includes('/衍生差分区/' + original.entity + '/'));
      assert.ok(!old.url.includes(commit));
    }
  }
  assert.equal(previous.size, 8);
});

test('all 39 image links and nine evidence files stay pinned and separate from the local originals', async () => {
  const originals = new Set();
  for (const id of Object.keys(expectations)) {
    const manifest = JSON.parse(await readFile('public/collected/' + id + '/manifest.json', 'utf8'));
    for (const file of manifest.source.originals) originals.add(file.sha256);
  }
  const hashes = new Set();
  for (const r of artworkRevisions) {
    const artwork = [...r.portraits, ...r.lineups];
    assert.equal(new Set(artwork.map(f => f.id)).size, artwork.length);
    assert.equal(r.documents.length, 3);
    for (const f of [...artwork, ...r.documents]) {
      const location = r.commit + '/' + f.path.split('/').map(encodeURIComponent).join('/');
      assert.equal(f.url, 'https://github.com/' + author + '/blob/' + location);
      assert.equal(f.rawUrl, 'https://raw.githubusercontent.com/' + author + '/' + location);
      assert.match(f.gitBlobSha, /^[0-9a-f]{40}$/);
      assert.match(f.sha256, /^[0-9a-f]{64}$/);
      assert.ok(!originals.has(f.sha256) && !hashes.has(f.sha256));
      hashes.add(f.sha256);
      assert.ok(Number.isSafeInteger(f.bytes) && f.bytes > 0);
      assert.ok(Date.parse(f.observedAt) >= Date.parse(r.createdAt));
      assert.equal(f.httpStatus,200);
      if (artwork.includes(f)) {
        assert.match(f.path, /\.png$/);
        assert.ok(Number.isInteger(f.width) && f.width>0 && Number.isInteger(f.height) && f.height>0);
      }
    }
  }
  assert.equal(hashes.size, 48);
});
