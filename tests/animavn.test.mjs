import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {approvedAnimaAvatars} from '../scripts/lib/animavn.mjs';
import {sha256} from '../scripts/lib/policy.mjs';

const json = path => JSON.parse(readFileSync(path));
const {records} = json('content/resources.json');
const {assets} = json('content/category-preview-artwork.json');
const proof = json('content/research/2026-12-26/animavn-expression-review.json');
const {projectExternalPreviews} = json('content/upload-cover-links.json');

test('AnimaVN covers match their earlier card publications, avatar originals and artwork-specific credits', async () => {
  const covers = await approvedAnimaAvatars(records,assets);
  for (const cover of covers) {
    const record = records.find(r=>r.id===cover.target);
    const preview = projectExternalPreviews.find(r=>r.publication===record.url);
    assert.equal(preview.sourceKind,'pinned-persona-avatar');
    assert.equal(preview.imageUrl,cover.source.rawUrl);
    assert.equal(preview.sha256,cover.original.sha256);
    assert.equal(cover.license,record.relations.find(r=>r.role==='usage-terms').url);
    assert.equal(record.usage,'source-only');
    assert.equal(cover.preview.width,400);
    assert.equal(cover.preview.height,400);
    assert.equal(sha256(readFileSync('public/'+cover.preview.path)),preview.sha256);
  }
});

test('AnimaVN artwork review rejects a swapped credit, code license or image', async () => {
  for (const change of [{credit:'AnimaVN'}, {license:'https://opensource.org/license/mit/'}, {preview:assets[0].preview}]) {
    const altered=assets.map(a=>a.target==='persona-animavn-gpt'?{...a,...change}:a);
    await assert.rejects(approvedAnimaAvatars(records,altered), assert.AssertionError);
  }
});

test('65 expressions and five avatars retain file numbers and separate terms', () => {
  const files=proof.sets.flatMap(set=>[set.avatar,...set.files]);
  assert.equal(new Set(files.map(f=>f.sha256)).size,70);
  assert.deepEqual(proof.sets.map(s=>s.files.length),[10,10,15,15,15]);
  for (const set of proof.sets) {
    const whale = set.key === 'deepseek';
    assert.equal(set.terms.includes('CC BY-NC-SA'),whale);
    assert.equal(set.attribution.includes('上善无形'),whale);
    assert.match(set.creditLines,/^L\d+-L\d+$/);
    for(const [i,file] of set.files.entries()) {
      const n = String(i).padStart(2,'0');
      assert.ok(file.path.endsWith('/'+set.key+'-chan/sprites/'+n+'.webp'));
      assert.equal(file.httpStatus,200);
      assert.equal(file.format,'webp');
      if(whale) assert.equal(sha256(readFileSync('public/collected/animavn-deepseek-maid-expressions/expression-'+n+'/original.webp')),file.sha256);
    }
  }
  assert.equal(proof.sets.find(s=>s.key==='qwen').files[10].label,'害羞·捏裙');
});
