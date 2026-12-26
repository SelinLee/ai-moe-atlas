import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { assertCreatorPrompt } from '../scripts/lib/creator-prompts.mjs';

const read = path => JSON.parse(readFileSync(path));
const {records} = read('content/resources.json');
const covers = read('content/upload-cover-links.json');
const characters = read('content/characters.json');
const prompts = records.filter(r=>r.id.startsWith('persona-links-lt-')).map(record=>[
  record, read(record.evidence.path), covers.noteCovers.find(c=>c.publication===record.url)
]);

test('Each Japanese profile identifies its own quoted section and final turnaround', () => {
  assert.equal(prompts.length,3);
  for (const [record,snapshot,cover] of prompts) {
    assertCreatorPrompt(record,snapshot,cover);
    assert.throws(()=>assertCreatorPrompt(record,snapshot,{...cover,imageUrl:prompts.find(p=>p[0]!==record)[2].imageUrl}));
    assert.throws(()=>assertCreatorPrompt({...record,promptArchive:{}},snapshot,cover));
    assert.throws(()=>assertCreatorPrompt(record,{...snapshot,section:{...snapshot.section,anchor:'other'}},cover));
    assert.throws(()=>assertCreatorPrompt(record,{...snapshot,termsDocument:{...snapshot.termsDocument,statement:''}},cover));
  }
  const files = prompts.flatMap(([,s])=>s.files);
  assert.equal(new Set(files.map(f=>f.png.sha256)).size,6);
  const family = read('content/research/2026-12-26/family-portraits.json');
  for(const file of prompts.find(([r])=>r.id.endsWith('namazu'))[1].files){
    const match=family.files.find(f=>f.anchor===file.anchor);
    assert.equal(file.png.sha256,match.sha256);
    assert.equal(file.png.url,match.source);
  }
});

test('All four Senpibi portraits match the original post, subsequent cast credits and link-only records', () => {
  const {portraits,publications,priorEvidence}=read('content/research/2026-12-26/senpibi-portrait-editions.json');
  const earlier=read(priorEvidence.path);
  assert.equal(createHash('sha256').update(readFileSync(priorEvidence.path)).digest('hex'),priorEvidence.sha256);
  assert.equal(portraits.length,4);
  assert.equal(new Set(portraits.map(p=>p.image.sha256)).size,4);
  for(const {characterId,image,articles,key} of portraits){
    const c=characters.find(r=>r.id===characterId);
    assert.equal(c.license,'source-only');
    assert.equal(c.preview,null);
    assert.equal(c.downloadable,false);
    assert.ok(articles.includes(c.originalPublication));
    assert.ok(articles.includes(earlier.url));
    const file=earlier.files.find(f=>f.url===image.url);
    const cover=covers.hatenaPostImages.find(f=>f.publication===c.originalPublication);
    assert.equal(cover.imageUrl,image.url);
    assert.equal(cover.sha256,image.sha256);
    assert.equal(file.sourceSha256,image.sha256);
    for(const prop of ['width','height','bytes'])assert.equal(file[prop],image[prop]);
    for(const article of articles){
      const pub=publications.find(p=>p.url===article);
      assert.equal(pub.portraits[key].src,image.url);
    }
  }
});
