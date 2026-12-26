import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { allowsUse, hasApprovedAvatar } from '../src/lib/usage-policy.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const source = read('content/research/2026-12-26/muse-minimax-originals.json');
const directory = read('content/research/2026-12-26/signed-avatar-directory-review.json');
const reviews = read('content/reviews/artwork-uses.json');
const characters = read('content/characters.json');
const { records } = read('content/resources.json');

function earlierRecord(id, url, evidence) {
  const record = records.find(r => r.id === id);
  assert.equal(record.url, url);
  assert.deepEqual(record.evidence, evidence);
  assert.equal(hash(evidence.path), evidence.sha256);
  return read(evidence.path);
}

function checkBytes(file) {
  assert.equal(file.httpStatus, 200);
  assert.ok(file.bytes > 0);
  assert.match(file.gitBlobSha, /^[a-f0-9]{40}$/);
  assert.match(file.sha256, /^[a-f0-9]{64}$/);
  assert.ok(file.observedAt.startsWith(source.reviewedAt));
}

test('Muse and MiniMax files have pinned, link-only sources and localized labels', () => {
  assert.equal(source.repository, 'fuzhu-ai-chan/ai-chan-designs');
  assert.equal(source.publisher, '甶丶');
  assert.equal(source.licenseUrl, 'https://creativecommons.org/licenses/by-nc-sa/4.0/');
  const revisions = [source.tree, source.initialCommit];
  assert.match(source.commit, /^[a-f0-9]{40}$/);
  assert.equal(source.treeEvidence.length, 2);
  source.treeEvidence.forEach((tree, i) => {
    assert.equal(tree.truncated, false);
    assert.equal(tree.url, 'https://api.github.com/repos/' + source.repository + '/git/trees/' + revisions[i] + '?recursive=1');
  });
  const docs = new Set(source.documents.map(doc => doc.path));
  for (const doc of source.documents) checkBytes(doc);
  assert.ok(docs.has(source.terms.artwork) && docs.has(source.terms.holiday));
  const hashes = new Set(), paths = new Set();
  for (const set of source.sets) {
    assert.equal(characters.find(c => c.id === set.characterId).source, set.characterSource);
    assert.equal(set.usage, 'link-only');
    assert.equal(set.grantLine, 'L3');
    assert.ok(docs.has(set.notes));
    const files = set.editions.flatMap(e => e.files);
    assert.deepEqual(files.filter(f => f.kind === 'views').map(f => f.variant).sort(), ['fantasy','tech']);
    for (const e of set.editions) {
      assert.ok(docs.has(e.authority));
      assert.match(e.lines, /^L\d+(-L\d+)?$/);
      earlierRecord(e.resourceId, e.resourceUrl, e.priorEvidence);
    }
    files.forEach((f, i) => {
      checkBytes(f);
      assert.equal(f.page, i + 1);
      assert.equal(f.format, 'png');
      assert.ok(f.width > 0 && f.height > 0);
      for (const locale of ['zh', 'en', 'ja']) assert.ok(f.label[locale].trim());
      hashes.add(f.sha256);
      paths.add(f.path);
    });
    assert.equal(allowsUse(reviews, set.characterId, 'featured'), false);
  }
  assert.equal(hashes.size, 43);
  assert.equal(paths.size, 43);
});

test('Muse keeps five replacements distinct, MiniMax matches the earlier 13 drawings and 9 stickers', () => {
  const [current, early, christmas] = source.sets.find(s => s.key === 'muse').editions;
  assert.deepEqual([current.files.length, early.files.length, christmas.files.length], [15,5,1]);
  assert.equal(current.files.filter(f => f.initialPath === f.path).length, 10);
  const revision = read(early.priorEvidence.path);
  const replacements = [...revision.portraits, revision.pinnedDocument];
  assert.deepEqual(early.files.map(f => f.initialPath).sort(), replacements.map(r => r.path).sort());
  for (const old of early.files) {
    const newer = current.files.find(f => f.path === old.initialPath);
    assert.equal(newer.sha256, replacements.find(r => r.path === newer.path).sourceSha256);
    assert.notEqual(newer.gitBlobSha, old.gitBlobSha);
    assert.equal(newer.variant, old.variant);
    assert.equal(newer.kind, old.kind);
    assert.equal(newer.initialPath, undefined);
  }
  assert.equal(christmas.files[0].sha256, read(christmas.priorEvidence.path).pinnedDocument.sourceSha256);
  const minimax = source.sets.find(s => s.key === 'minimax');
  assert.deepEqual(minimax.editions.map(e => e.files.length), [13,9]);
  for (const e of minimax.editions) {
    const {files} = read(e.priorEvidence.path);
    for (const f of e.files) {
      assert.equal(f.kind === 'sticker', e.id === 'stickers');
      if (e.id === 'current') assert.equal(f.initialPath, f.path);
      const saved = files.find(file => file.path === f.path);
      assert.equal(saved.sourceSha256, f.sha256);
      assert.equal(saved.gitBlobSha, f.gitBlobSha);
    }
  }
});

test('each directory use is a signed avatar with the same original at both pinned revisions', () => {
  for (const key of ['repository','commit','tree','publisher','licenseUrl']) assert.equal(directory[key], source[key]);
  assert.equal(directory.scope, 'directory-credited-avatar-detail-only');
  assert.deepEqual(directory.terms, source.documents.find(doc => doc.path === source.terms.artwork));
  assert.equal(directory.permissionLines, source.terms.attribution);
  assert.equal(directory.thirdPartyLines, 'L19-L20');
  assert.equal(directory.bindings.length, 10);
  for (const key of ['characterId','resource','outputSha256']) assert.equal(new Set(directory.bindings.map(b => b[key])).size, 10);
  for (const b of directory.bindings) {
    const review = reviews.find(r => r.characterId === b.characterId);
    assert.ok(hasApprovedAvatar(review));
    assert.equal(allowsUse(reviews, b.characterId, 'featured'), false);
    assert.equal(characters.find(c => c.id === b.characterId).source, b.characterSource);
    const proof = earlierRecord(b.resource, b.resourceSource, b.priorEvidence);
    const original = (proof.files ?? proof.gallery).find(f => f.path === b.path);
    assert.equal(original.sourceSha256, b.sha256);
    assert.equal(b.checked.httpStatus, 200);
    assert.equal(b.checked.sha256, b.sha256);
    assert.equal(b.checked.bytes, b.current.bytes);
    assert.equal(b.checked.url, original.rawUrl);
    assert.equal(b.earlierUrl, original.url);
    checkBytes(b.current);
    assert.equal(b.current.path, b.path);
    assert.equal(b.current.sha256, b.sha256);
    assert.equal(b.current.gitBlobSha, b.gitBlobSha);
    assert.equal(review.avatarExcerpt.sourceSha256, b.sha256);
    assert.equal(review.avatarExcerpt.termsSha256, directory.terms.sha256);
    assert.equal(review.avatarExcerpt.output.sha256, b.outputSha256);
    assert.equal(hash('public/' + review.avatarExcerpt.output.path), b.outputSha256);
  }
});
