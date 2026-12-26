import assert from 'node:assert/strict';
import { blobUrl, linesUrl } from '../../src/lib/original-review.mjs';

const digest = /^[a-f0-9]{64}$/;
const oid = /^[a-f0-9]{40}$/;
const lines = /^L[1-9]\d*(?:-L[1-9]\d*)?$/;
const positive = n => Number.isSafeInteger(n) && n > 0;
const localDate = stamp => new Date(Date.parse(stamp) + 8 * 3600000).toISOString().slice(0, 10);
const safePath = path => typeof path === 'string' && !/[\\?#\u0000-\u001f]/.test(path) &&
  path.split('/').every(part => part && part !== '.' && part !== '..');
const localized = label => ['zh','en','ja'].every(lang => label?.[lang]?.trim());
const cc = 'CC BY-NC-SA 4.0';
const authorRepo = 'fuzhu-ai-chan/ai-chan-designs';
const editions = {
  current: ['primary', '角色/'],
  holiday: ['primary', '限定皮肤区/圣诞节_2026/'],
  oldWan: ['primary', '角色/wan/06_旧版通义万相_v1.18归档/'],
  previous: ['earlier', '角色/nemotron/'],
  alternative: ['separate', null],
};

function assertFile(f, date) {
  assert(safePath(f.path) && digest.test(f.sha256) && oid.test(f.gitBlobSha) && positive(f.bytes), 'Invalid file identity: ' + f.path);
  assert(localDate(f.observedAt) <= date && ['headless-google-chrome', 'github-git-blob'].includes(f.transport), 'Invalid file observation');
  if (f.transport === 'github-git-blob') {
    assert(Date.parse(f.rawVerifiedAt) >= Date.parse(f.observedAt) && localDate(f.rawVerifiedAt) <= date, 'Missing raw file check');
  }
  assert(!f.rawQuery || (f.rawQuery === true && f.rawVerifiedAt), 'Unverified raw link');
  assert(!('localPath' in f || 'download' in f || 'preview' in f || 'license' in f), 'Unexpected local copy or permission');
}

function assertPolicy(p, date) {
  const u = new URL(p.url);
  assert(u.protocol === 'https:' && !u.username && !u.password && p.name && p.section && localDate(p.observedAt) <= date, 'Invalid rights evidence');
  if (p.evidence === 'indexed-excerpt') {
    assert(p.directCheck === 'timeout' && !p.sha256 && !p.visibleTextSha256 && !p.bytes, 'An excerpt cannot certify a full page');
  } else {
    assert(p.evidence === 'full-page' && digest.test(p.sha256) && digest.test(p.visibleTextSha256) && positive(p.bytes), 'Missing full policy capture');
  }
}

// Evidence is an audit trail for external files. The atlas's use-review list
// remains the sole authority for first-party images and downloadable packs.
export function assertCreatorOriginals(batch, characters, reviews) {
  const { sources, reviewedAt, policySources } = batch;
  assert(batch.catalog === 'source-only' && batch.display === 'unconfirmed' && batch.redistribution === 'unconfirmed', 'Invalid publication boundary');
  assert.match(reviewedAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(batch.licenseText.url, 'https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.en');
  for (const policy of [batch.licenseText, ...Object.values(policySources)]) assertPolicy(policy, reviewedAt);
  const seen = new Set(), families = new Set();
  for (const [key, source] of Object.entries(sources)) {
    const other = key === 'separate';
    assert.equal(source.repository, other ? 'larcgpt/ai-model-musume' : authorRepo);
    assert.equal(source.publisher, other ? 'larcgpt' : '甶丶');
    assert.equal(source.profile, other ? 'https://github.com/larcgpt' : 'https://space.bilibili.com/1758596086');
    assert.equal(source.artworkLicense, other ? 'download-and-use-statement' : cc);
    assert(oid.test(source.commit), 'Unpinned author revision');
    const docs = new Set();
    for (const doc of source.documents) {
      assertFile(doc, reviewedAt);
      assert(!docs.has(doc.path) && !doc.path.endsWith('.png'), 'Invalid evidence document');
      docs.add(doc.path);
    }
    for (const path of other ? ['README.md','settings.md'] : ['版权与授权.md','_清单.json','_md5.txt']) {
      assert(docs.has(path), 'Missing author document: ' + path);
    }
  }
  const correction = sources.earlier.profileCorrection;
  assert(oid.test(correction.commit) && oid.test(correction.gitBlobSha) && correction.document === '版权与授权.md', 'Missing credit correction');
  for (const family of batch.families) {
    const {key, characterId, entity, policies, scope, locations} = family;
    const character = characters.find(c => c.id === characterId);
    const use = reviews.find(r => r.characterId === characterId);
    assert(!families.has(entity) && character?.entity === entity && character.author === sources.primary.publisher, 'Duplicate or mismatched family');
    families.add(entity);
    assert(localized(scope) && lines.test(family.designLines) && policies.includes(key) && policies.every(k => Object.hasOwn(policySources,k)), 'Missing policy review for ' + key);
    const notes = '角色/' + key + '/设定.md';
    const current = family.editions[0];
    assert(current.id === 'current' && current.files.length === 13 && current.files.filter(f => f.kind === 'views').length === 2, 'Incomplete current set');
    // A later, separate clearance may supersede this dated decision.
    if (use?.reviewedAt === reviewedAt) {
      assert(character.license === 'source-only' && !character.downloadable && !character.preview && !character.assets.length, 'Unconfirmed artwork cannot be mirrored');
      assert.equal(character.licenseUrl, blobUrl(sources.primary, '版权与授权.md'));
      assert.equal(use.evidenceUrl, linesUrl(sources.primary, notes, current.lines));
      assert(Object.values(use.uses).every(u => u.decision === 'unconfirmed'), 'Conflicting use decision');
    } else assert(use?.reviewedAt > reviewedAt, 'Stale character review');
    const ids = new Set();
    for (const e of family.editions) {
      const rule = Object.hasOwn(editions, e.id) && editions[e.id];
      assert(rule && rule[0] === e.source && !ids.has(e.id) && e.files.length, 'Wrong publisher or edition');
      ids.add(e.id);
      const source = sources[e.source], separate = e.id === 'alternative', holiday = e.id === 'holiday';
      const hasDocument = path => source.documents.some(doc => doc.path === path);
      const expected = separate ? 'README.md' : holiday ? rule[1] + '说明.md' : notes;
      assert(e.notes === expected && hasDocument(expected) && hasDocument(separate ? 'settings.md' : notes) && lines.test(e.lines), 'Unmatched evidence document');
      if (e.id !== 'current') assert(localized(e.title), 'Missing edition name');
      if (separate) assert(lines.test(e.settingLine) && ['mai','nemotron'].includes(key), 'Missing independent source');
      if (e.id === 'previous') assert(key === 'nemotron', 'Wrong historical family');
      if (e.id === 'oldWan') assert(key === 'wan', 'Wrong archived family');
      const paths = new Set();
      for (const [i,file] of e.files.entries()) {
        assertFile(file, reviewedAt);
        const path = file.path;
        const prefix = separate ? (key === 'mai' ? 'MAI/' : 'Nemotron/') :
          holiday ? rule[1] + key + '_' : e.id === 'current' ? '角色/' + key + '/' : rule[1];
        assert(path.startsWith(prefix) && path.endsWith('.png') && !paths.has(path) && !seen.has(file.sha256), 'Repeated or misplaced original: ' + path);
        paths.add(path);
        seen.add(file.sha256);
        assert(positive(file.width) && positive(file.height) && localized(locations[file.marker]), 'Missing dimensions or visual review: ' + path);
        if (holiday) assert(lines.test(file.creditLine), 'Missing individual seasonal credit');
        if (e.id === 'current') assert.equal(file.page, i + 1);
        if (separate || holiday) assert(localized(file.label), 'Missing localized title');
        else assert(['small','standard','large','views','chibi','avatar','notes'].includes(file.kind) &&
          (file.kind === 'notes' ? file.variant === null : ['fantasy','tech'].includes(file.variant)), 'Invalid artwork kind');
      }
    }
  }
  return { families: families.size, files: seen.size };
}

// Separate creators and post metadata may supplement a record but never
// activate a preview or replace a licensed file by similarity.
export function assertRepresentativeSources(data, originals) {
  const { reviewedAt, pixiv, history, yaji } = data;
  assert.equal(reviewedAt, originals.reviewedAt);
  assert(history.repository === authorRepo && history.commit === originals.sources.primary.commit &&
    positive(history.revisionCount) && history.additionalImages === 0, 'Unpinned history check');
  const posts = new Set();
  const expected = new Map();
  const knownFiles = new Set();
  for (const family of originals.families) {
    for (const e of family.editions) {
      if (e.id === 'current' || e.id === 'oldWan') expected.set(family.entity + '/' + e.id, e.files.length);
      if (['current', 'oldWan', 'previous'].includes(e.id)) e.files.forEach(f => knownFiles.add(f.gitBlobSha));
    }
  }
  assert.equal(history.distinctExistingImages, knownFiles.size);
  for (const post of pixiv) {
    const key = post.entity + '/' + post.edition;
    assert(post.creatorId === '72492206' && /^\d+$/.test(post.workId) && !posts.has(post.workId) &&
      post.dimensionsMatch && expected.get(key) === post.pageCount, 'Mismatched Pixiv post');
    for (const record of [post.metadata, post.pageList]) {
      assert(positive(record.bytes) && digest.test(record.sha256) && localDate(record.observedAt) === reviewedAt &&
        Date.parse(post.publishedAt) <= Date.parse(record.observedAt), 'Missing Pixiv metadata evidence');
    }
    posts.add(post.workId);
    expected.delete(key);
  }
  assert(!expected.size, 'Missing comparison');
  const { source, families, locations } = yaji;
  assert(source.repository === 'xtding233/yaji-illustration' && oid.test(source.commit) &&
    source.designer === '小紫（@SumireY）' && source.publisher === '雅集（Yaji）' && source.generator === 'Codex' &&
    source.notice.path === 'README.md' && source.license === cc && source.terms === 'L66-L72' &&
    source.scope === 'original-contributions-only' && source.display === 'link-only' &&
    source.redistribution === 'unconfirmed', 'Invalid independent edition or rights');
  assertFile(source.notice, reviewedAt);
  const { earlier } = yaji;
  assert(earlier.repository === source.repository && oid.test(earlier.commit) && earlier.commit !== source.commit &&
    earlier.notice.path === 'README.md' && earlier.terms === 'L17-L23', 'Missing first-edition rights');
  assertFile(earlier.notice, reviewedAt);
  assert.deepEqual(families.map(f => f.entity).sort(), ['amazon-ergo', 'microsoft-mai']);
  const seen = new Set();
  for (const family of families) {
    const ergo = family.entity === 'amazon-ergo';
    assert.equal(family.name, ergo ? 'Ergo' : 'MAI');
    assert.equal(family.files.length, ergo ? 8 : 7);
    assert.deepEqual(family.files.filter(f => f.earlier).map(f => f.path), ergo
      ? ['characters/ergo/01-parasol.png', 'characters/ergo/02-greeting.png'] : []);
    assert.equal(family.origin, ergo ? 'L61' : 'L63');
    for (const file of family.files) {
      assertFile(file, reviewedAt);
      assert(!seen.has(file.sha256) && file.path.startsWith('characters/' + family.name.toLowerCase() + '/') &&
        file.path.endsWith('.png') && lines.test(file.row) && positive(file.width) && positive(file.height) &&
        localized(file.label) && localized(locations[file.marker]), 'Missing alternate artwork evidence');
      assert.equal(file.marker, file.path.includes('/03-') ? (ergo ? 'brooch' : 'xp') : (ergo ? 'smile' : 'window'));
      seen.add(file.sha256);
    }
  }
  return seen.size;
}
