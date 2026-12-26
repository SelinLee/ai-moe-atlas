import assert from 'node:assert/strict';
import { readFileSync as read } from 'node:fs';
import test from 'node:test';
import JSZip from 'jszip';
import sharp from 'sharp';
import { assertSource, sha256, sourceUrl } from '../scripts/lib/policy.mjs';
import { extractMuseumReply, renderMuseumReply } from '../scripts/lib/self-portraits.mjs';
import { allowsUse, hasApprovedAvatar } from '../src/lib/usage-policy.mjs';

const json = file => JSON.parse(read(file + '.json', 'utf8'));
const reviews = json('content/reviews/artwork-uses');
const baseline = json('content/baselines');
const characters = json('content/characters');
const commons = json('content/sources/perquirius-dalle3-self-portrait');
const museum = json('content/sources/museum-gpt-oss-120b');
const pins = [
  [commons, 'dalle3', 'green-thursday-dalle3-twin-muses', 'CC-BY-SA-4.0',
    'aab36ea463aa2ffe992d7ba053f5c7febef0968f0e5c7a19fe4029420071168f', 'original.jpg'],
  [museum, 'gpt-oss', 'larcgpt-gpt-oss', 'CC-BY-4.0',
    'bcf518d568446aae3d0796f6be565afebc2957bc33d43d4de23363094d58f77c', 'original.svg.txt'],
];

for (const [s, family, prior, license, expected, filename] of pins) {
  test(family + ' keeps the original answer and attribution separate from other artists', async () => {
    assertSource(s);
    const design = characters.find(c => c.id === s.id);
    const entry = baseline.find(b => b.entity === family);
    assert.equal(entry.characterId, design.id);
    assert.equal(design.license, license);
    assert.equal(design.method, 'ai-generated');
    assert.equal(design.official, false);
    assert.deepEqual(design.attribution, s.attribution);
    assert.deepEqual(design.attribution.map(a => a.role),['publisher','generation-model']);
    assert(allowsUse(reviews, design.id, 'featured'));
    assert(!hasApprovedAvatar(reviews.find(r => r.characterId === prior)));
    assert(!allowsUse(reviews, prior, 'featured'));
    const alt = characters.find(c => c.id === prior);
    assert.equal(alt.entity, family);
    assert(!alt.downloadable && !alt.preview && alt.author !== design.author);
    const folder = 'public/collected/' + design.id;
    const record = json(folder + '/source');
    const manifest = json(folder + '/manifest');
    const file = record.originals[0];
    assert.equal(file.sourceUrl, sourceUrl(s,s.files[0].path));
    assert.equal(file.sourcePage, s.pageUrl);
    assert.deepEqual(manifest.source, record);
    assert.equal(manifest.normalization.generative, false);
    assert.equal(file.sha256, expected);
    assert.equal(file.localPath, 'collected/' + design.id + '/portrait/' + filename);
    const pack = await JSZip.loadAsync(read('public/packs/' + design.id + '.zip'));
    const bytes = await pack.file('portrait/' + filename).async('nodebuffer');
    assert.equal(sha256(bytes), expected);
    assert.deepEqual(bytes, read('public/' + file.localPath));
    assert.deepEqual(JSON.parse(await pack.file('manifest.json').async('string')), manifest);
    const notes = await pack.file('README.txt').async('string');
    for (const label of [license, s.pageUrl, s.rights.licenseUrl, s.rights.evidenceUrl, ...s.attribution.map(a => a.name),
      ...Object.values(s.rights.terms)]) assert(notes.includes(label));
    for (const e of record.evidence) {
      assert.equal(sha256(await pack.file('evidence/' + e.localPath.split('/').pop()).async('nodebuffer')), e.sha256);
    }
    for (const o of manifest.assets[0].outputs) {
      assert.equal(o.parentSha256, expected);
      assert(!o.upscaled);
      const output = read('public/' + o.path);
      assert.equal(sha256(output), o.sha256);
      const meta = await sharp(output).metadata();
      assert.deepEqual([meta.width, meta.height], [o.width, o.height]);
    }
    if (s === museum) {
      const render = manifest.normalization.render;
      assert.equal(render.sourceSha256, expected);
      assert.deepEqual([render.width,render.height],[1200,1200]);
      assert.match(bytes.toString(), /viewBox="0 0 300 300"/);
      assert(!Object.keys(pack.files).some(path => path.endsWith('.svg')));
    }
  });
}

function rejectChange(original, change) {
  const copy = structuredClone(original);
  change(copy);
  assert.throws(() => assertSource(copy));
}

test('Commons requires a matching file history, license at upload and pinned image metadata', () => {
  rejectChange(commons, s => s.files[0].url = s.files[0].url.replace('commons/', 'commons/thumb/'));
  rejectChange(commons, s => s.files[0].sha256 = '0'.repeat(64));
  rejectChange(commons, s => s.evidenceSnapshots[0].licenseUrl = museum.rights.licenseUrl);
  rejectChange(commons, s => s.evidenceSnapshots[1].ownWork = false);
  rejectChange(commons, s => s.evidenceSnapshots[2].user = 'unverified');
  rejectChange(commons, s => s.revision = 'main');
  rejectChange(commons, s => s.attribution.pop());
});

test('The special vector path is limited to one inspected UTF-8 answer from collection v1.8.0', async () => {
  rejectChange(museum, s => s.files[0].line = 92);
  rejectChange(museum, s => s.revision = 'a'.repeat(40));
  rejectChange(museum, s => s.files[0].sha256 = '0'.repeat(64));
  rejectChange(museum, s => s.files[0].path = 'other.svg');
  rejectChange(museum, s => s.evidenceSnapshots[1].version = 'latest');
  rejectChange(museum, s => s.platform = 'github');
  assert.throws(() => extractMuseumReply(Buffer.from('{"id":"another answer"}')), /dataset/);
  await assert.rejects(renderMuseumReply(Buffer.from('<svg></svg>')), /unreviewed/);
});
