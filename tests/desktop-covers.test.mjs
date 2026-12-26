import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { readEvidence } from '../scripts/lib/resources.mjs';

const root = new URL('../', import.meta.url);
const json = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const { records } = await json('content/resources.json');
const reviews = await json('content/external-cover-reviews.json');

test('Kimi-chan displays the credited idle loop with both original license files', async () => {
  const pet = records.find(row => row.id === 'momoyeyu-kimi-chan-pet');
  const review = reviews.find(row => row.target === pet.id);
  const proof = await readEvidence(pet.evidence, root);
  const prior = await readEvidence(proof.earlierEvidence, root);
  const file = path => proof.files.find(row => row.path === path);
  const sources = pet.relations.map(link => link.url);
  const idle = file('assets/idle-preview.gif');
  assert.equal(idle.url, prior.selectedPreview);
  assert.equal(idle.sourceSha256, review.imageSha256);
  assert.equal(review.license, 'CC BY-NC 4.0');
  assert.equal(review.termsUrl, file('NOTICE.md').url);
  assert.ok(review.credit.includes(prior.originalCharacter.author));
  assert.ok(review.credit.includes(pet.publisher));
  assert.ok(sources.includes(prior.originalCharacter.url));
  assert.ok(sources.includes(prior.adaptationStatement.publication));
  for (const path of ['NOTICE.md', 'LICENSE']) {
    const document = file(path);
    assert.ok(sources.includes(document.url));
    assert.equal(document.commit, idle.commit);
    const bytes = await readFile(new URL(document.retainedAt, root));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha256, document.sourceSha256);
    assert.equal(sha256, prior.files.find(row => row.path === path).sha256);
  }
});

test('desktop cover provenance keeps byte matches separate from visual comparisons', async () => {
  for (const id of ['yucode-hermes-dsh-pet', 'flynn-claudia-desktop-pet-mac', 'kirito-claudia-desktop-pet']) {
    const record = records.find(row => row.id === id);
    const proof = await readEvidence(record.evidence, root);
    await readEvidence(proof.earlierEvidence, root);
    const files = new Map(proof.files.map(file => [file.url, file]));
    assert.ok(proof.identical.some(match => match.urls.every(url => files.get(url).format)));
    for (const match of proof.identical) {
      assert.ok(new Set(match.urls).size >= 2);
      for (const url of match.urls) {
        const file = files.get(url);
        assert.equal(file.sourceSha256, match.sourceSha256);
        assert.equal(file.gitBlobSha, match.gitBlobSha);
        assert.equal(file.bytes, match.bytes);
      }
    }
    if (id === 'kirito-claudia-desktop-pet') {
      const variants = proof.files.filter(file => file.rgbaSha256);
      assert.equal(variants.length, 2);
      assert.notEqual(variants[0].rgbaSha256, variants[1].rgbaSha256);
      assert.equal(proof.iconComparison.differentAlpha, 0);
      assert.equal(proof.iconComparison.differentVisibleColor, 0);
      assert.ok(proof.iconComparison.differentHiddenColor > 0);
    }
  }
});

test('Whale Maid keeps the 43 original dimensions distinct from placement bounds', async () => {
  const record = records.find(row => row.id === 'hsj-banfan-whale-maid-webgl2');
  const { rig, files } = await readEvidence(record.evidence, root);
  const manifest = files.find(row => row.path === 'public/model/rig.json');
  assert.equal(rig.layers.length, 43);
  assert.equal(new Set(rig.layers.map(row => row.path)).size, 43);
  for (const row of rig.layers) {
    assert.equal(row.commit, manifest.commit);
    assert.equal(row.format, 'png');
    assert.match(row.sourceSha256, /^[a-f0-9]{64}$/);
  }
  const plushie = rig.layers.find(row => row.id === 'whale_plushie');
  assert.deepEqual([plushie.width, plushie.height], [240, 151]);
  assert.deepEqual([plushie.bounds.w, plushie.bounds.h], [196, 123]);
  assert.ok(record.relations.some(link => link.url === plushie.url));
});
