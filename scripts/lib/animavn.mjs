import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sha256 } from './policy.mjs';

const proofPath = 'content/research/2026-12-26/animavn-expression-review.json';
const commit = 'cfff9e8f43d4747e9f8ceb7cef91336efad1c434';
const publication = 'https://github.com/JayziLi/AnimaVN/blob/' + commit + '/';
const raw = 'https://raw.githubusercontent.com/JayziLi/AnimaVN/' + commit + '/';
const positions = {deepseek:1, claude:3, gemini:5, gpt:4, qwen:13};

function checkFile(file, earlier) {
  assert.equal(file.httpStatus, 200);
  assert.equal(file.url, raw + earlier.path);
  assert.equal(file.path, earlier.path);
  assert.equal(file.bytes, earlier.bytes);
  assert.equal(file.gitBlobSha, earlier.gitBlobSha);
  assert.equal(file.sha256, earlier.sourceSha256);
  assert.ok(Number.isFinite(Date.parse(file.observedAt)));
}

async function checkedJson(ref) {
  const bytes = await readFile(ref.path);
  assert.equal(sha256(bytes), ref.sha256, ref.path);
  return JSON.parse(bytes);
}

// Only the four reviewed card avatars have these custom terms. Do not add a
// free-standing license based on a publisher name or a project-wide URL.
export async function approvedAnimaAvatars(records, assets) {
  const bytes = await readFile(proofPath);
  const review = JSON.parse(bytes);
  const [source, gallery, prior] = await Promise.all(review.previous.map(checkedJson));
  const {upstream} = review;
  assert.equal(review.repository, 'JayziLi/AnimaVN');
  assert.equal(review.commit, commit);
  assert.equal(source.commit, commit);
  assert.equal(upstream.artist, 'ZipZipPipe');
  assert.equal(upstream.artistId, '18604994');
  assert.equal(upstream.publication, 'https://www.pixiv.net/artworks/148186519');
  assert.equal(upstream.adaptation.authorId, 4168597);
  assert.equal(upstream.adaptation.publication, 'https://www.bilibili.com/video/BV1bARXBYEZz/');
  assert.equal(upstream.adaptation.descriptionSha256,'b7eff30dae4aea6d79caf5724af895c3ded424ced7fbb4f5a6a23c98eb77d07b');
  const series = gallery.albums.find(a => a.url === upstream.publication);
  const covers = new Set();
  assert.deepEqual(review.sets.map(s => s.key),Object.keys(positions));
  for (const set of review.sets) {
    const whale = set.key === 'deepseek';
    const previous = source.characters.find(c => c.key === set.key);
    assert.equal(set.target, 'persona-animavn-' + set.key);
    const record = records.find(r => r.id === set.target);
    assert.equal(set.cardReview.sha256, record.evidence.sha256);
    const card = await checkedJson(set.cardReview);
    assert.equal(record.url, publication + set.card.path);
    checkFile(set.card,card.pinnedDocument);
    checkFile(set.credits,card.termsDocument);
    checkFile(set.credits,previous.credits);
    checkFile(set.avatar,card.avatar);
    checkFile(set.manifest,previous.manifest);
    assert.equal(set.design.position, positions[set.key]);
    const design = series.files[set.design.position - 1];
    assert.equal(set.design.sha256,design.sha256);
    assert.equal(set.design.characterId,design.characterId);
    assert.equal(set.files.length,previous.images.length);
    const order = prior.sets.find(s => s.id === set.target);
    for (const [i, file] of set.files.entries()) {
      checkFile(file, previous.images[i]);
      assert.ok(file.width > 0 && file.height > 0 && file.format === 'webp');
      assert.ok(file.label.trim());
      if (!whale) {
        assert.equal(file.label,order.entries[i].label);
        assert.equal(file.path,previous.dir + '/sprites/' + order.entries[i].file);
      }
    }
    assert.equal(sha256(await readFile('public/' + set.avatar.localPath)),set.avatar.sha256);
    if (whale) continue;
    const cover = assets.find(a => a.target === record.id);
    assert.equal(cover.id, 'animavn-' + set.key + '-avatar');
    assert.equal(cover.review.path,proofPath);
    assert.equal(cover.review.sha256,sha256(bytes));
    assert.equal(cover.credit,'ZipZipPipe → AnimaVN');
    assert.equal(cover.license,publication + set.credits.path);
    assert.equal(cover.terms,cover.license);
    assert.equal(cover.source.rawUrl,set.avatar.url);
    assert.equal(cover.source.url,publication + set.avatar.path);
    assert.equal(cover.preview.path,set.avatar.localPath);
    assert.equal(cover.original.sha256,set.avatar.sha256);
    assert.equal(cover.preview.sha256,cover.original.sha256);
    covers.add(cover);
  }
  assert.equal(covers.size,4);
  return covers;
}
