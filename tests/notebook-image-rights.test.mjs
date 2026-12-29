import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { assertNotebookImageRights } from '../scripts/lib/notebook-image-rights.mjs';

const read = name => JSON.parse(readFileSync(new URL('../content/' + name + '.json', import.meta.url)));
const audit = read('research/2026-12-29/notebooklm-image-rights');
const earlier = ['2026-12-26/family-portraits', '2026-12-26/notebook-creator-sources',
  '2026-12-29/illustrated-ai-portraits'].map(key => read('research/' + key));
const characters = read('characters');
const reviews = read('reviews/artwork-uses');
const check = (record, people = characters, uses = reviews) =>
  assertNotebookImageRights(record, earlier, people, uses);

test('NotebookLM has 34 verified file identities, one provisional post and no approved artwork', () => {
  assert.equal(check(audit), 34);
  assert.equal(audit.rechecks.length, 9);
  assert.equal(audit.rechecks.flatMap(s => s.images).length, 23);
  assert.equal(audit.commentChecks.reduce((n, c) => n + c.commentsIncludingReplies, 0), 29);
  assert.equal(audit.files.filter(f => f.siteVersion).length, 9);
  assert.equal(characters.filter(c => c.entity === audit.entity).length, 10);
  assert.equal(audit.pending.character, '筆醬');
});

test('Reject a switched source, thumbnail substitution, duplicate, misplaced attribution or unverified permission', () => {
  for (const change of [
    d => { d.rechecks[3].images.pop(); },
    d => { d.rechecks[2].images[0].postCheck = d.rechecks[2].images[1].postCheck; },
    d => { d.rechecks[1].images[1].sha256 = 'f'.repeat(64); },
    d => { d.rechecks[5].images[0].repost = 'unconfirmed'; },
    d => { d.commentChecks[1].permissionFound = true; },
    d => { d.subjects[0].images[4].avatar = 'allowed'; },
    d => { d.files[2].coverPostCheck = d.files[3].coverPostCheck; },
    d => { d.files[2].source = d.files[2].siteVersion.source; },
    d => { d.files[4].sha256 = d.files[5].sha256; },
    d => { d.files[3].siteVersion = d.files[2].siteVersion; },
    d => { d.pending.originalCreator = d.pending.publisher; },
    d => { d.pending.decision = 'detail-only'; },
  ]) {
    const draft = structuredClone(audit);
    change(draft);
    assert.throws(() => check(draft), change.toString());
  }
  const uses = structuredClone(reviews);
  uses.find(r => r.characterId === audit.subjects[0].characterId).uses.featured.decision = 'allowed';
  assert.throws(() => check(audit, characters, uses));
  const published = structuredClone(characters);
  published.find(c => c.id === audit.subjects[0].characterId).preview = audit.files[0].source;
  assert.throws(() => check(audit, published));
});
