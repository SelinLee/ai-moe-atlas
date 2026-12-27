import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { creatorGallery, pinnedCreatorGallery, recheckedCreatorGallery } from '../src/lib/creator-gallery.mjs';

const read = file => readFile(new URL('../content/' + file, import.meta.url));
const json = async file => JSON.parse(await read(file));

test('the Seed gallery includes both turnarounds and the comparison sheet', async () => {
  const archive = await json('research/2026-12-27/fuh-bytedance-seed-original.json');
  const { pages } = pinnedCreatorGallery('seed', archive);
  assert.equal(pages.length, 14);
  assert.deepEqual(pages.filter(page => page.kind === 'views').map(page => page.variant), ['fantasy', 'tech']);
  const comparison = pages.at(-1);
  assert.equal(comparison.kind, 'comparison');
  assert.equal(comparison.width, 4320);
  assert.equal(comparison.height, 3860);
  archive.files = archive.files.filter(file => !file.path.endsWith('seed 三视图 科幻.png'));
  assert.throws(() => pinnedCreatorGallery('seed', archive), /Incomplete pinned gallery/);
});

test('Seed v1.63 appends three verified images without changing earlier anchors', async () => {
  const earlier = await json('research/2026-12-27/fuh-bytedance-seed-original.json');
  const current = await json('research/2026-12-27/fuh-bytedance-seed-v163-original.json');
  const { pages } = pinnedCreatorGallery('seed', current);
  const identity = ({page, kind, variant, sha256}) => ({page, kind, variant, sha256});
  assert.equal(pages.length, 17);
  assert.deepEqual(pages.slice(0, 14).map(identity), pinnedCreatorGallery('seed', earlier).pages.map(identity));
  assert.deepEqual(pages.slice(14).map(page => [page.page, page.kind, page.width, page.height]), [
    [15, 'related-portrait', 1344, 1792],
    [16, 'related-portrait', 1344, 1792],
    [17, 'family-comparison', 3840, 2240],
  ]);
  current.supplements.push(current.supplements[0]);
  assert.throws(() => pinnedCreatorGallery('seed', current), /Unverified pinned gallery supplement/);
});

async function evidence(name) {
  const post = await json('research/2026-12-13/fuh-' + name + '-pixiv-github-comparison.json');
  const bytes = await read('research/2026-11-27/fuh-' + name + '-dual-forms-original.json');
  if (post.earlierEvidence) assert.equal(createHash('sha256').update(bytes).digest('hex'), post.earlierEvidence.sha256);
  return { post, archive: JSON.parse(bytes) };
}

test('the three artist galleries preserve Pixiv order and keep publication rights separate', async () => {
  const characters = await json('characters.json');
  for (const name of ['mai', 'nemotron', 'workbuddy']) {
    const {post, archive} = await evidence(name);
    const {pages, url} = creatorGallery(name, post, archive);
    assert.equal(pages.length, 13);
    const first = name === 'workbuddy' ? 'tech' : 'fantasy';
    for (const i of [0, 2, 4, 6, 9, 11]) {
      assert.equal(pages[i].variant, first);
      assert.notEqual(pages[i].variant, pages[i + 1].variant);
    }
    assert.deepEqual(pages.slice(6, 9).map(item => item.kind), ['views', 'views', 'notes']);
    const character = characters.find(c => c.id === 'fuh-' + name + '-dual-forms');
    assert.ok(character.observations.some(v => v.url === url && v.publisher === post.artist.name));
    assert.equal(character.downloadable, name === 'workbuddy');
    if (!character.downloadable) {
      assert.equal(character.preview, null);
      assert.deepEqual(character.assets, []);
    }
  }
});

test('creator gallery rejects changed files, reordered pages and floating GitHub links', async () => {
  const {post, archive} = await evidence('mai');
  for (const edit of [
    (p) => { p.files[0].sourceSha256 = '0'.repeat(64); },
    (p) => { p.files.reverse(); },
    (p, a) => { const f = a.files.find(v => v.path === p.files[1].matches); f.url = f.url.replace(a.commit, 'main'); },
  ]) {
    const [p, a] = structuredClone([post, archive]);
    edit(p, a);
    assert.throws(() => creatorGallery('mai', p, a), /Unverified gallery page/);
  }
});

test('pinned artist gallery sorts both forms and rejects files from another revision', async () => {
  const archive = await json('research/2026-12-15/fuzhu-happywan-character-design-complete-artwork.json');
  const gallery = pinnedCreatorGallery('wan', archive);
  assert.equal(gallery.source, 'github');
  assert.deepEqual(gallery.pages.map(item => item.variant), [
    ...Array(6).fill('fantasy'), ...Array(6).fill('tech'), null,
  ]);
  assert.deepEqual(gallery.pages.slice(0, 6).map(item => item.kind),
    ['standard', 'small', 'large', 'views', 'chibi', 'avatar']);
  archive.files[0].commit = '0'.repeat(40);
  assert.throws(() => pinnedCreatorGallery('wan', archive), /Unverified pinned gallery image/);
});

test('Kling groups the author’s sci-fi turnaround with the technology artwork', async () => {
  const archive = await json('research/2026-12-17/fuh-kling-complete-original-set.json');
  const { pages } = pinnedCreatorGallery('kling', archive);
  assert.equal(pages.length, 13);
  const views = pages.filter(item => item.kind === 'views');
  assert.deepEqual(views.map(item => item.variant), ['fantasy', 'tech']);
  assert.equal(decodeURIComponent(views[1].url).split('/').at(-1), 'kling 三视图 科幻.png');
});

test('pinned galleries preserve composite and legacy filenames in the correct form', async () => {
  const examples = [
    ['ling', 'fuh-ant-ling-dual-forms', 'ling 三视图 拼接版 奇幻.png', 'ling 三视图 拼接版 科技.png'],
    ['unisound', 'fuh-unisound-dual-forms', 'unisound 三视图 拼接版 奇幻.png', 'unisound 三视图 拼接版 全息.png'],
    ['longcat', 'fuh-longcat', 'lca_三视图_含部件.png', 'lcb_三视图_含部件.png'],
  ];
  for (const [folder, id, fantasy, tech] of examples) {
    const archive = await json(`research/2026-12-19/${id}-pinned-gallery.json`);
    const { pages } = pinnedCreatorGallery(folder, archive, new Map(Object.entries(archive.artworkNames ?? {})));
    assert.equal(pages.length, 13);
    const views = pages.filter(item => item.kind === 'views');
    assert.deepEqual(views.map(item => item.variant), ['fantasy', 'tech']);
    assert.deepEqual(views.map(item => decodeURIComponent(item.url).split('/').at(-1)), [fantasy, tech]);
    assert.equal(new Set(pages.map(item => item.url)).size, 13);
  }
});

test('LongCat and Hunyuan retain matching earlier files outside their current galleries', async () => {
  const revisions = [
    ['longcat', 'fuh-longcat', 4],
    ['hunyuan', 'fuh-hunyuan-dual-forms', 2],
  ];
  for (const [folder, id, count] of revisions) {
    const archive = await json(`research/2026-12-27/${id}-current-and-archived-gallery.json`);
    const previous = await json(`research/2026-12-19/${id}-pinned-gallery.json`);
    const names = new Map(Object.entries(archive.artworkNames));
    const { pages, earlier } = pinnedCreatorGallery(folder, archive, names);
    const { pages: oldPages } = pinnedCreatorGallery(folder, previous, names);
    assert.equal(pages.length, 13);
    assert.equal(earlier.length, count);
    assert.deepEqual(pages.map(page => [page.page, page.kind, page.variant]),
      oldPages.map(page => [page.page, page.kind, page.variant]));
    assert.deepEqual(pages.filter((page, i) => page.sha256 !== oldPages[i].sha256).map(page => page.page),
      earlier.map(page => page.page));
    for (const page of earlier) assert.equal(page.sha256, oldPages[page.page - 1].sha256);
    assert.throws(() => pinnedCreatorGallery(folder, {
      ...archive,
      earlierFiles: [...archive.earlierFiles, archive.earlierFiles[0]],
    }, names), /Unverified prior gallery image/);
  }
});

test('FLUX and Hermes bind each original and the design notes to a second observation', async () => {
  const { galleries } = await json('research/2026-12-25/fuh-flux-hermes-gallery-file-recheck.json');
  const characters = await json('characters.json');
  assert.deepEqual(galleries.map(r => r.id), ['fuh-flux','fuh-hermes-olympian']);
  for (const review of galleries) {
    const name = review.id === 'fuh-flux' ? 'flux' : 'hermes';
    const bytes = await read(review.priorEvidence.path.replace(/^content\//, ''));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), review.priorEvidence.sha256);
    const archive = JSON.parse(bytes);
    const character = characters.find(c => c.id === review.id);
    const { pages, url } = recheckedCreatorGallery(name, archive, review);
    assert.equal(url, character.originalPublication);
    assert.equal(pages.length, 13);
    assert.equal(new Set(pages.map(item => item.sha256)).size, 13);
    const views = pages.filter(item => item.kind === 'views');
    assert.deepEqual(views.map(item => item.variant), ['fantasy', 'tech']);
    assert.ok(views.every(item => item.width >= 2000));
    assert.ok(!character.assets.some(a => a.id.includes('turnaround')));
    assert.equal(character.downloadable, name === 'hermes');
    for (const change of [
      r => r.files.pop(), r => r.files[1].sha256='0'.repeat(64),
      r => r.files[1].width++, r => r.files[0].verified=false, r => r.commit='main',
    ]) {
      const modified = structuredClone(review);
      change(modified);
      assert.throws(() => recheckedCreatorGallery(name, archive, modified), /gallery/);
    }
  }
});
