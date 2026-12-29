import assert from 'node:assert/strict';
import { purposes } from '../../src/lib/usage-policy.mjs';
import { readEvidence } from './resources.mjs';

const digest = value => /^[a-f0-9]{64}$/.test(value);
const localized = value => ['zh', 'en', 'ja'].every(lang => value?.[lang]?.trim());
const notebook = 'gemini-notebook';
const jin = 'https://jinsan-blog.com/torisetsu/';
const council = 'https://x.com/prince_tekko';

function indexed(items, key) {
  const map = new Map(items.map(item => [item[key], item]));
  assert.equal(map.size, items.length, 'Duplicate ' + key);
  return map;
}

function checkPost(f, post, caption) {
  assert.equal(f.originalUse, 'link-only');
  assert.ok(digest(f.sha256) && f.status === 200 && Date.parse(f.publishedAt) <= Date.parse(f.checkedAt));
  assert.ok([f.width, f.height, f.position, f.bytes].every(v => Number.isSafeInteger(v) && v > 0));
  assert.ok(post?.status === 200 && digest(post.sha256));
  if (f.post.startsWith(council + '/status/')) {
    const id = f.post.split('/').pop();
    assert.match(id, /^\d{19}$/);
    assert.equal(f.author, '木村一樹@旧プリンス鉄鋼');
    assert.equal(f.post, council + '/status/' + id);
    assert.equal(f.embed, 'https://platform.twitter.com/embed/Tweet.html?id=' + id + '&lang=ja&theme=light');
    assert.equal(post.url, f.embed);
    assert.equal(post.endpoint, 'https://cdn.syndication.twimg.com/tweet-result');
    assert.ok(caption?.status === 200 && digest(caption.sha256) && digest(f.captionSha256));
    assert.equal(decodeURIComponent(caption.url), 'https://publish.twitter.com/oembed?url=https://twitter.com/prince_tekko/status/' + id);
    assert.match(f.source, /^https:\/\/pbs\.twimg\.com\/media\/[\w-]+\.jpg\?name=orig$/);
    assert.ok(f.position === 1 && f.format === 'jpeg' && !f.anchor);
  } else {
    assert.equal(post.url, f.post);
    assert.ok(!f.embed && post.fragmentCheck.anchors.includes(f.anchor), 'Figure not found in the reviewed article');
    if (f.post === jin) {
      assert.equal(f.source, 'https://jinsan-blog.com/wp-content/uploads/2026/10/1000005808.png');
      assert.ok(f.articleOnly && f.anchor === 'toc6' && f.position === 5 && f.author === 'ジンさん');
    } else {
      assert.match(f.post, /^https:\/\/note\.com\/[\w-]+\/n\/n[a-f0-9]{12}$/);
      assert.equal(caption?.url, 'https://note.com/api/v3/notes/' + f.post.split('/').pop());
      assert.match(f.source, /^https:\/\/assets\.st-note\.com\/img\/[\w-]+\.(png|jpg)$/);
      assert.equal(post.fragmentCheck.anchors[post.fragmentCheck.positions.indexOf(f.position)], f.anchor, 'Image position differs from reviewed article');
    }
  }
}

export function assertIllustrations(batch, prior, characters, reviews) {
  const checks = indexed(batch.checks, 'id');
  const files = indexed(batch.files, 'key');
  const people = indexed(characters, 'id');
  const uses = indexed(reviews, 'characterId');
  const all = [...prior, batch];
  indexed(all.flatMap(d => d.subjects), 'characterId');
  indexed(all.flatMap(d => d.files), 'key');
  indexed(all.flatMap(d => d.files), 'sha256');
  for (const c of checks.values()) {
    assert.ok(c.status === 200 && digest(c.sha256) && c.observedAt.startsWith(batch.reviewedAt));
    assert.ok(c.url.startsWith('https://') && !new URL(c.url).username);
  }
  const linked = new Set();
  for (const s of batch.subjects) {
    const c = people.get(s.characterId);
    const r = uses.get(s.characterId);
    assert.ok(c && r && c.kind === 'reference' && !c.preview && !c.assets.length && !c.downloadable && c.license === 'source-only');
    assert.deepEqual([c.author, c.authorUrl, c.entity, c.licenseUrl, c.originalPublication],
      [s.author, s.profile, s.entity, s.termsUrl, c.source]);
    assert.deepEqual(c.attribution, [{name:s.author, url:s.profile, role:'original-character', publication:c.source}]);
    assert.equal(r.evidenceUrl, checks.get(s.termsCheck)?.url);
    assert.equal(r.evidenceUrl, s.termsUrl);
    const blog = c.source === jin;
    if (blog) assert.equal(decodeURI(s.termsUrl), 'https://jinsan-blog.com/プライバシーポリシー・免責事項/');
    else if (s.profile === council) {
      assert.equal(s.termsUrl, files.get(s.images[0].key)?.embed);
    } else assert.equal(s.termsUrl, c.source);
    assert.equal(checks.get(s.profileCheck)?.url, s.profile === council ? 'https://publish.twitter.com/oembed?url=' + encodeURIComponent('https://twitter.com/prince_tekko') : s.profile);
    assert.ok(!r.avatarExcerpt && !r.artworks.length && !r.evidence.length &&
      purposes.every(p => r.uses[p].decision === (blog ? 'prohibited' : 'unconfirmed')), 'Link-only artwork cannot grant other uses');
    assert.ok(localized(s.notes) && s.images.length && c.source === files.get(s.images[0].key)?.post);
    for (const link of s.images) {
      const f = files.get(link.key);
      assert.ok(f && !linked.has(link.key) && f.author === c.author && f.checkedAt.startsWith(batch.reviewedAt));
      assert.ok(localized(link.label) && link.decision === 'link-only');
      if (f.kind === 'group') assert.ok(Number.isInteger(link.slot) && link.slot > 0);
      checkPost(f, checks.get(f.check), checks.get(f.captionCheck));
      linked.add(f.key);
    }
  }
  const oldFiles = indexed(prior.flatMap(d => d.files), 'key');
  const old = prior.flatMap(d => d.subjects).filter(s => s.entity === notebook);
  const rechecked = indexed(batch.rechecks, 'characterId');
  assert.deepEqual(new Set(rechecked.keys()), new Set(old.map(s => s.characterId)));
  for (const s of old) {
    const repeat = rechecked.get(s.characterId);
    assert.equal(repeat.decision, 'link-only');
    assert.deepEqual(repeat.images.map(f => f.key), s.images.map(i => i.key));
    for (const f of repeat.images) {
      const original = oldFiles.get(f.key);
      assert.deepEqual([f.sha256, f.bytes, f.status], [original.sha256, original.bytes, 200], 'Original bytes changed');
      const post = repeat.checks.map(id => checks.get(id)).find(c => c.url === original.post);
      assert.ok(post && f.checkedAt.startsWith(batch.reviewedAt));
      if (original.anchor) {
        const { anchors, positions } = post.fragmentCheck;
        assert.equal(anchors[positions.indexOf(original.position)], original.anchor, 'Previously indexed figure moved');
      }
    }
    for (const link of repeat.additionalImages ?? []) {
      const f = files.get(link.key);
      const character = people.get(s.characterId);
      const review = uses.get(s.characterId);
      assert.ok(f && !linked.has(link.key) && f.author === s.author && f.checkedAt.startsWith(batch.reviewedAt));
      assert.ok(link.decision === 'link-only' && localized(link.label) && localized(character.provenanceNote));
      assert.ok(f.post.startsWith(s.profile + '/n/') && repeat.checks.includes(f.check) && repeat.checks.includes(f.captionCheck));
      assert.ok(character.observations.some(o => o.url === f.post && o.title === f.title &&
        o.publisher === s.author && o.reviewedAt === batch.reviewedAt));
      assert.ok(!review.avatarExcerpt && purposes.every(p => review.uses[p].decision === 'unconfirmed'));
      checkPost(f, checks.get(f.check), checks.get(f.captionCheck));
      linked.add(f.key);
    }
  }
  assert.deepEqual(linked, new Set(files.keys()));
  return files.size;
}


// A comic can feature an existing design. Preserve one fingerprint across
// the comic directory, character gallery and creator's publication record.
export async function assertPortraitPublications(batch, records, comics, root) {
  const byId = indexed(records, 'id');
  const byUrl = new Map(records.map(r => [r.url, r]));
  const files = new Map(batch.files.map(f => [f.key, f]));
  const selected = new Set(batch.subjects.map(s => byUrl.get(files.get(s.images[0].key).post)));
  for (const row of batch.rechecks) {
    for (const link of row.additionalImages ?? []) selected.add(byUrl.get(files.get(link.key).post));
  }
  const episodes = comics.filter(c => c.series === 'AI生徒会' && c.id.startsWith('prince-council-'));
  let previous = '';
  for (const {id, episode} of episodes) {
    const r = byId.get(id);
    assert.ok(r && r.publicationDate >= previous && r.publisher === '木村一樹@旧プリンス鉄鋼');
    assert.equal(episode, Number(r.sourceTitle.match(/第(\d+)話/)?.[1]) || undefined);
    previous = r.publicationDate;
    selected.add(r);
  }
  for (const r of selected) {
    assert.ok(r && r.usage === 'source-only' && r.category === 'sources' && r.downloadable === false);
    const doc = await readEvidence(r.evidence, root);
    assert.deepEqual([doc.url, doc.sourceTitle, doc.publisher, doc.publicationDate],
      [r.url, r.sourceTitle, r.publisher, r.publicationDate]);
    assert.ok(r.relations.some(l => l.role === 'creator-profile' && l.url === doc.creatorProfile));
    const associated = batch.files.filter(f => f.post === r.url);
    if (associated.length) assert.deepEqual(doc.originals.map(f => f.key), associated.map(f => f.key));
    assert.ok(doc.originals.length);
    for (const f of doc.originals) {
      assert.equal(f.post, r.url);
      assert.equal(f.author, r.publisher);
      if (associated.length) {
        const {check, captionCheck, ...verified} = files.get(f.key);
        assert.deepEqual(f, verified);
        assert.deepEqual(doc.source, batch.checks.find(c => c.id === check));
        assert.deepEqual(doc.captionCheck, batch.checks.find(c => c.id === captionCheck));
      }
      checkPost(f, doc.source, doc.captionCheck);
      if (f.anchor) assert.ok(r.relations.some(l => l.role === 'creator-figure' && l.url === f.post + '#' + f.anchor));
      if (f.articleOnly) assert.ok(!r.relations.some(l => l.url === f.source) &&
        r.relations.some(l => l.role === 'terms' && l.url === doc.terms.url));
      if (f.embed) assert.ok(r.relations.some(l => l.url === f.embed) && r.relations.some(l => l.url === f.source));
    }
  }
  return selected.size;
}
