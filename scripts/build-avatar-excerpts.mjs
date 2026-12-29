import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import { isCreatorDetail } from '../src/lib/usage-policy.mjs';
import { renderExcerpt, reviewedSource } from './lib/avatar-excerpts.mjs';

const [originals, output] = process.argv.slice(2);
if (!originals) throw new Error('Usage: node scripts/build-avatar-excerpts.mjs <private-originals-dir> [new-output-dir]');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const snapshot = await json('content/research/2026-12-26/creator-originals.json');
const reviews = await json('content/reviews/artwork-uses.json');
// Run separately from the site build. Originals never need to go into public/.
// Reproduction can check pixels even when a PNG encoder version changes.
const approved = [];
for (const review of reviews.filter(r => r.avatarExcerpt && !isCreatorDetail(r))) {
  const a = review.avatarExcerpt;
  assert(a.decision === 'allowed' && a.scope === 'avatar-detail-only');
  const { file } = reviewedSource(snapshot, review);
  const { png, output: info } = await renderExcerpt(snapshot, review, await readFile(join(originals, file.path)));
  for (const key of ['path', 'width', 'height', 'regionSha256', a.signature ? 'signatureSha256' : 'creditSha256']) {
    assert.equal(info[key], a.output[key], review.characterId + ' ' + key);
  }
  if (output) {
    assert.equal(info.sha256, a.output.sha256, 'Use the reviewed encoder before exporting files');
    approved.push([review.characterId + '.png', png]);
  }
  console.log(review.characterId, info.sha256 === a.output.sha256 ? 'PNG identical' : 'Pixels identical, different encoding');
}
if (output) {
  await mkdir(resolve(output));
  for (const [name, bytes] of approved) await writeFile(join(output, name), bytes, { flag: 'wx' });
}
