import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { detailSource, isCreatorDetail, renderDetail } from './lib/creator-details.mjs';

const [privateFolder, newFolder] = process.argv.slice(2);
if (!privateFolder) throw new Error('Usage: node scripts/build-creator-details.mjs <private-originals> [new-directory]');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const review = await json('content/research/2026-12-26/family-portraits.json');
const uses = await json('content/reviews/artwork-uses.json');
const verified = [];
for (const row of uses.filter(isCreatorDetail)) {
  const f = detailSource(review, row);
  const file = f.key + (f.format === 'jpeg' ? '.jpg' : '.png');
  const input = await readFile(join(privateFolder, file));
  const { png, output } = await renderDetail(review, row, input);
  const expected = row.avatarExcerpt.output;
  for (const field of ['path', 'width', 'height', 'regionSha256', 'creditSha256']) {
    assert.equal(output[field], expected[field], row.characterId + ' ' + field);
  }
  if (newFolder) {
    assert.equal(output.sha256, expected.sha256, 'Output differs from reviewed PNG');
    verified.push([row.characterId + '.png', png]);
  }
  console.log(row.characterId, output.sha256 === expected.sha256 ? 'PNG identical' : 'Same pixels, encoding differs');
}
if (newFolder) {
  await mkdir(newFolder);
  for (const [name, data] of verified) await writeFile(join(newFolder, name), data, { flag: 'wx' });
}
