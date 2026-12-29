import assert from 'node:assert/strict';
import { purposes } from '../../src/lib/usage-policy.mjs';

const digest = /^[a-f0-9]{64}$/;
const localized = item => ['zh', 'en', 'ja'].every(lang => item?.[lang]?.trim());
const series = 'https://shogakusei.com/series/gemininotebook/';
const artRoot = 'https://shogakusei.com/media/gemininotebook/';

// Compare the new checks with the old records, including later additions to
// their galleries. Never let a new check move a file to a different character.
export function assertNotebookImageRights(batch, earlier, characters, reviews) {
  assert.equal(batch.entity, 'gemini-notebook');
  assert.equal(batch.method, 'isolated-headless-google-chrome');
  const checks = new Map(batch.checks.map(c => [c.id, c]));
  const files = new Map(earlier.flatMap(b => b.files.map(f => [f.key, f])));
  const originals = new Set();
  const seen = new Set();
  const confirm = row => {
    assert.equal(row.status, 200);
    assert.ok(digest.test(row.sha256) && row.checkedAt.startsWith(batch.reviewedAt + 'T') && Number.isFinite(Date.parse(row.checkedAt)));
  };
  const linkOnly = (row, restricted = false) => {
    assert.equal(row.decision, 'link-only');
    assert.equal(row.repost, restricted ? 'prohibited-without-consent' : 'unconfirmed');
    assert.equal(row.avatar, 'unconfirmed');
  };
  const verifyFile = f => {
    confirm(f);
    assert.ok(Number.isSafeInteger(f.bytes) && f.bytes > 0);
    assert(!originals.has(f.sha256), 'Duplicate image in rights audit');
    originals.add(f.sha256);
  };
  assert.equal(checks.size, batch.checks.length);
  for (const check of checks.values()) {
    confirm(check);
    const u = new URL(check.url);
    assert(u.protocol === 'https:' && !u.username && !u.password);
    if (check.account) {
      const postId = u.searchParams.get('id');
      assert.equal(u.origin + u.pathname, 'https://platform.twitter.com/embed/Tweet.html');
      assert.equal(check.id, 'x-' + postId);
      assert.equal(check.post, 'https://x.com/' + check.account + '/status/' + postId);
    }
  }
  const old = earlier.flatMap(b => b.subjects).filter(s => s.entity === batch.entity);
  assert.deepEqual(batch.rechecks.map(r => r.characterId), old.map(s => s.characterId));
  const commentPosts = new Set();
  for (const [i, row] of batch.rechecks.entries()) {
    const extra = earlier.flatMap(b => (b.rechecks ?? []).filter(s => s.characterId === row.characterId)
      .flatMap(s => s.additionalImages ?? []));
    const expected = [...old[i].images, ...extra];
    assert.deepEqual(row.images.map(r => r.key), expected.map(f => f.key));
    assert(localized(row.notes) && row.otherChecks.every(key => checks.has(key)));
    const restricted = row.characterId === 'jinsan-notebooklm-note-kun';
    if (restricted) assert(row.otherChecks.some(key => checks.get(key).url === old[i].termsUrl));
    for (const image of row.images) {
      const original = files.get(image.key);
      const post = checks.get(image.postCheck);
      verifyFile(image);
      linkOnly(image, restricted);
      assert.deepEqual([image.sha256, image.bytes, post.post ?? post.url],
        [original.sha256, original.bytes, original.post]);
      if (post.url.startsWith('https://note.com/')) commentPosts.add(post.id);
      seen.add(image.key);
    }
  }
  assert.deepEqual(batch.commentChecks.map(q => q.postCheck).sort(), [...commentPosts].sort());
  for (const comments of batch.commentChecks) {
    confirm(comments);
    const url = checks.get(comments.postCheck).url;
    assert.equal(comments.url, url + '/comments?sort=newest');
    assert.equal(new URL(comments.endpoint).pathname, '/api/v3/notes/' + url.split('/').at(-1) + '/note_comments');
    assert.equal(comments.permissionFound, false);
    assert(comments.publicThreads >= 0 && comments.commentsIncludingReplies >= comments.publicThreads);
    for (const replies of comments.expandedThreads ?? []) assert(digest.test(replies.sha256) && replies.replyCount > 1);
  }

  const [guide] = batch.subjects;
  assert.equal(batch.subjects.length, 1);
  assert.equal(guide.entity, batch.entity);
  assert.equal(guide.author, 'HIRO3');
  assert.equal(checks.get(guide.profileCheck).url, guide.profile);
  assert.equal(guide.termsUrl, series);
  assert.equal(checks.get(guide.termsCheck).url, series);
  const character = characters.find(c => c.id === guide.characterId);
  assert.deepEqual([character.author, character.authorUrl, character.source, character.licenseUrl],
    [guide.author, guide.profile, series, series]);
  assert.deepEqual(character.attribution, [{name:guide.author, url:guide.profile, role:'publisher', publication:series}]);
  assert(localized(guide.notes) && localized(character.provenanceNote));
  assert.equal(batch.files.length, 11);
  assert.equal(guide.images.length, batch.files.length);
  const coverPosts = new Set();
  for (const [index, f] of batch.files.entries()) {
    const image = guide.images[index];
    linkOnly(image);
    verifyFile(f);
    assert(!seen.has(f.key) && !files.has(f.key) && localized(image.label));
    seen.add(f.key);
    assert.equal(image.key, f.key);
    assert.equal(f.author, guide.author);
    assert.equal(f.originalUse, 'link-only');
    assert.equal(checks.get(f.check).url, f.post);
    if (index < 2) {
      const stem = index ? 'map' : 'hero';
      assert.equal(f.key, 'hiro3-notebook-' + stem);
      assert.equal(f.post, series);
      assert.equal(f.anchor, index ? 'map' : 'main');
      assert.equal(f.source.split('?')[0], artRoot + stem + '.webp');
      assert.deepEqual([f.width, f.height, f.format], [1400, 934, 'webp']);
      continue;
    }
    const episode = 'ep' + String(index - 1).padStart(2, '0');
    assert.equal(f.edition, episode);
    assert.equal(f.key, 'hiro3-notebook-' + episode);
    assert.equal(f.post, series + episode + '/');
    const cover = checks.get(f.coverPostCheck);
    assert.equal(cover.account, 'engineer_num1');
    assert.equal(cover.post, f.coverPost);
    assert(!coverPosts.has(cover.post));
    coverPosts.add(cover.post);
    assert.match(f.source, /^https:\/\/pbs\.twimg\.com\/media\/[\w-]+\.jpg\?name=orig$/);
    assert.deepEqual([f.width, f.height, f.format], [1983, 793, 'jpeg']);
    confirm(f.siteVersion);
    assert.notEqual(f.sha256, f.siteVersion.sha256);
    assert.deepEqual([f.siteVersion.width, f.siteVersion.height, f.siteVersion.format], [1200, 480, 'webp']);
    assert.equal(f.siteVersion.source.split('?')[0], artRoot + episode + '/cover.webp');
  }
  for (const group of [...old, guide]) {
    const c = characters.find(c => c.id === group.characterId);
    const use = reviews.find(r => r.characterId === group.characterId);
    assert(c.entity === batch.entity && !c.downloadable && !c.preview && !c.assets.length && c.license === 'source-only');
    assert(!use.avatarExcerpt && !use.artworks.length && !use.evidence.length);
    assert(purposes.every(p => use.uses[p].decision !== 'allowed'));
  }
  // The forum post names the character but does not establish the illustrator.
  const lead = batch.pending;
  linkOnly(lead);
  verifyFile(lead);
  assert.equal(lead.originalCreator, null);
  assert.equal(lead.publisher, 'tt');
  assert.equal(lead.entity, batch.entity);
  assert.equal(checks.get(lead.check).url, lead.post);
  assert.equal(checks.get(lead.topic).url, 'https://cheerupbaby.com/viewtopic.php?t=1574');
  assert.equal(lead.post, 'https://cheerupbaby.com/viewtopic.php?p=2972#p2972');
  assert.equal(lead.source, 'https://cheerupbaby.com/download/file.php?id=10590');
  assert.deepEqual([lead.width, lead.height, lead.format], [1024, 1536, 'png']);
  assert(localized(lead.notes) && !characters.some(c => c.id === lead.id || c.source === lead.post));
  return seen.size;
}
