import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import { hasApprovedAvatar, purposes } from '../../src/lib/usage-policy.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const isDigest = text => /^[0-9a-f]{64}$/.test(text);
const author = 'ZipZipPipe';
const profile = 'https://space.bilibili.com/4168597';
export const statement = 'https://www.bilibili.com/video/BV1bARXBYEZz/';
const locales = ['zh', 'en', 'ja'];
export const isCreatorDetail = r => r.avatarExcerpt?.basis === 'creator-remix-statement';

// The caption is typeset by the atlas, wholly below the artwork. Fixed strokes
// avoid a font dependency and never simulate a signature from the source.
async function creditStrip(width, height, channels) {
  const glyph = {
    '@': [19, 'M12 6v6c0 4 5 2 5-2C17-1 1-1 1 10c0 6 5 10 13 7M12 9c0-6-7-5-7 1s7 5 7 0'],
    Z: [13, 'M1 2h10L1 15h10'],
    i: [5, 'M2 6v9M2 1.8V2'],
    p: [12, 'M1 6v13M1 10.5c0-6.4 9-6.4 9 0s-9 6.4-9 0'],
    P: [13, 'M2 15V2h5c6 0 6 8 0 8H2'],
    e: [12, 'M1 10h9c0-6-9-6-9 0 0 5 5 6 8 4'],
  };
  let x = 0;
  const letters = Array.from('@' + author, letter => {
    const [advance, d] = glyph[letter];
    const shape = '<path transform="translate(' + x + ' 0)" d="' + d + '"/>';
    x += advance;
    return shape;
  });
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height +
    '" viewBox="0 0 196 27" preserveAspectRatio="xMidYMid meet"><rect x="-2" y="-2" width="200" height="31" fill="white"/>' +
    '<g transform="translate(' + ((196 - x) / 2) + ' 3)" stroke="#31544b" fill="none" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round">' +
    letters.join('') + '</g></svg>';
  const strip = sharp(Buffer.from(svg)).flatten({background: '#fff'});
  if (channels === 4) strip.ensureAlpha();
  return strip.raw().toBuffer();
}

export function detailSource(snapshot, review) {
  const { characterId, avatarExcerpt: a } = review;
  const subject = snapshot.subjects.find(s => s.characterId === characterId);
  const binding = subject?.images.find(i => i.key === a.sourceKey);
  const file = snapshot.files.find(f => f.key === a.sourceKey);
  assert(isCreatorDetail(review) && a.scope === 'avatar-detail-only' && a.decision === 'allowed' &&
    a.permission === statement && a.permission === snapshot.generalStatement.url &&
    a.termsSha256 === snapshot.generalStatement.descriptionSha256 && isDigest(a.termsSha256) &&
    a.reviewedAt === snapshot.reviewedAt && a.reviewedAt === review.reviewedAt && !('license' in a),
    'Invalid basis for credited detail');
  assert(subject?.author === author && binding?.decision === 'detail-only' &&
    file?.author === author && file?.sha256 === a.sourceSha256 && isDigest(a.sourceSha256) &&
    file.originalUse === 'link-only' && a.sourcePage === file.position, 'Unreviewed detail source');
  assert(file.kind !== 'group' || (binding.slot === 3 && subject.entity === 'cursor' && file.key === 'kiro-group'),
    'Unreviewed group position');
  const { left, top, size } = a.region;
  assert([left, top, size].every(Number.isSafeInteger) && left >= 0 && top >= 0 &&
    size > 0 && left + size <= file.width && top + size <= file.height &&
    size < Math.min(file.width, file.height), 'Invalid native crop');
  return file;
}

function metadata(file, a) {
  const { left, top, size } = a.region;
  return '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
    '<dc:creator><rdf:Seq><rdf:li>@ZipZipPipe</rdf:li></rdf:Seq></dc:creator><dc:source>' + file.post + '</dc:source>' +
    '<dc:relation>' + profile + '</dc:relation><dc:description><rdf:Alt><rdf:li xml:lang="x-default">' +
    '头像局部 · Avatar detail · アイコンの一部. Image ' + file.position + (file.kind === 'group' ? ', third from left' : '') +
    '. Native pixels (' + left + ', ' + top + ', ' + size + ' × ' + size + '), credit below by the atlas. Source SHA-256 ' +
    file.sha256 + '.</rdf:li></rdf:Alt></dc:description><dc:rights><rdf:Alt><rdf:li xml:lang="x-default">' +
    '@ZipZipPipe · 本站署名局部依据作者总体二创说明 · Credited detail for noncommercial display here only. ' +
    'General statement on derivative works, no image-specific license or sublicense. 作者の二次創作全般に関する説明に基づく掲載。 ' +
    statement + '</rdf:li></rdf:Alt></dc:rights></rdf:Description></rdf:RDF></x:xmpmeta>';
}

// Only run with retained, unchanged source bytes in a private directory.
export async function renderDetail(snapshot, review, original) {
  const file = detailSource(snapshot, review);
  assert.equal(hash(original), file.sha256, 'Wrong original bytes');
  const source = sharp(original);
  const info = await source.metadata();
  assert(!info.hasProfile && !info.xmp && !info.exif && info.depth === 'uchar' && info.space === 'srgb');
  const channels = file.alpha ? 4 : 3;
  assert.deepEqual([info.width, info.height, info.format, info.channels], [file.width, file.height, file.format, channels]);
  const a = review.avatarExcerpt;
  const { left, top, size } = a.region;
  const region = await source.extract({ left, top, width: size, height: size }).raw().toBuffer();
  const height = Math.round(size * 27 / 196);
  const credit = await creditStrip(size, height, channels);
  const pixels = Buffer.concat([region, credit]);
  const raw = { width: size, height: size + height, channels };
  const png = await sharp(pixels, { raw }).withXmp(metadata(file, a)).png({compressionLevel: 9}).toBuffer();
  assert((await sharp(png).raw().toBuffer()).equals(pixels), 'Changed native pixels');
  return { png, output: {
    path: 'creator-details/' + review.characterId + '.png', width: size, height: raw.height,
    bytes: png.length, sha256: hash(png), regionSha256: hash(region), creditSha256: hash(credit),
  }};
}

export async function assertCreatorDetails(snapshot, reviews, characters, baselines, directory = 'public/creator-details') {
  const { subjects, files, generalStatement: grant, checks } = snapshot;
  assert.equal(grant.author, author);
  assert.equal(grant.mid, 4168597);
  assert.equal(grant.profile, profile);
  assert.equal(grant.pixiv, 'https://www.pixiv.net/users/18604994');
  assert.equal(grant.url, statement);
  assert.equal(grant.scope, 'creator-remix-statement');
  assert.equal(grant.descriptionSha256, 'b7eff30dae4aea6d79caf5724af895c3ded424ced7fbb4f5a6a23c98eb77d07b');
  const checkById = new Map(checks.map(c => [c.id, c]));
  assert.equal(checkById.size, checks.length);
  assert.equal(checkById.get(grant.check)?.url, 'https://api.bilibili.com/x/web-interface/view?bvid=BV1bARXBYEZz');
  for (const c of checks) {
    assert(c.status === 200 && isDigest(c.sha256) && c.observedAt.startsWith(snapshot.reviewedAt));
    assert(!new URL(c.url).username && new URL(c.url).protocol === 'https:');
  }
  const mbti = new Map([
    ['aimbti-midjourney', [15, 'ISFP']], ['aimbti-suno', [16, 'INFP']],
    ['aimbti-cursor', [22, 'INTJ']], ['aimbti-notebooklm', [23, 'INTP']],
  ]);
  const byKey = new Map(files.map(f => [f.key, f]));
  assert.equal(byKey.size, files.length);
  assert.equal(new Set(files.map(f => f.sha256)).size, files.length);
  const seen = new Set(), ids = new Set(), exported = new Set();
  for (const f of files) {
    const check = checkById.get(f.check);
    assert(f.originalUse === 'link-only' && f.status === 200 && check && isDigest(f.sha256) &&
      f.checkedAt.startsWith(snapshot.reviewedAt) && [f.position, f.bytes, f.width, f.height].every(v => Number.isInteger(v) && v > 0));
    assert(f.post.startsWith('https://') && /^https:\/\/[^?#@]+$/.test(f.source));
    if (f.site || f.author === '导演梅林君') {
      assert.equal(f.site, 'aimbti');
      assert.equal(f.author, '导演梅林君');
      assert(['classic', 'cute'].includes(f.edition));
      assert.equal(f.post, f.edition === 'classic' ? 'https://aimbti.art/' : 'https://aimbti.art/cute');
      assert.equal(check.url, f.post);
      assert.deepEqual([f.width, f.height, f.format], [1536, 1024, 'webp']);
    } else if (f.author === author) {
      assert(Date.parse(f.publishedAt) > Date.parse(grant.publishedAt) && isDigest(f.captionSha256));
      if (f.post === 'https://www.pixiv.net/artworks/150718881') {
        assert.equal(check.url, 'https://www.pixiv.net/ajax/illust/150718881/pages?lang=zh');
        assert.equal(checkById.get(f.captionCheck)?.url, 'https://www.pixiv.net/ajax/illust/150718881?lang=zh');
        assert(f.source.startsWith('https://i.pximg.net/img-original/') && f.source.endsWith('/150718881_p' + (f.position - 1) + '.jpg'));
      } else {
        assert.match(f.post, /^https:\/\/www\.bilibili\.com\/opus\/\d+$/);
        assert.equal(new URL(check.url).searchParams.get('id'), f.post.split('/').pop());
        assert.match(f.source, /^https:\/\/i\d\.hdslb\.com\/bfs\/new_dyn\/[a-f0-9]+4168597\.png$/);
      }
    } else if (f.commit) {
      assert.match(f.commit, /^[a-f0-9]{40}$/);
      assert.match(f.gitBlob, /^[a-f0-9]{40}$/);
      assert(f.post.startsWith('https://github.com/larcgpt/ai-model-musume/blob/' + f.commit + '/'));
      assert.equal(f.source, f.post.replace('github.com/larcgpt/ai-model-musume/blob/', 'raw.githubusercontent.com/larcgpt/ai-model-musume/'));
    } else {
      assert.equal(check.url, f.post);
      if (f.post.startsWith('https://note.com/')) {
        assert.match(f.anchor, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
        assert.match(f.source, /^https:\/\/assets\.st-note\.com\/(?:img\/[\w-]+|production\/uploads\/images\/\d+\/picture_pc_[a-f0-9]{32})\.(?:png|jpe?g|webp)$/i);
        if (f.captionCheck) {
          const key = f.post.split('/').pop();
          assert.equal(checkById.get(f.captionCheck)?.url, 'https://note.com/api/v3/notes/' + key);
          assert(check.fragmentCheck?.figures && isDigest(check.fragmentCheck.sha256));
        }
      }
    }
  }
  for (const subject of subjects) {
    const { characterId: id, images } = subject;
    const c = characters.find(item => item.id === id);
    const r = reviews.find(item => item.characterId === id);
    assert(!ids.has(id) && c && r && c.author === subject.author && c.entity === subject.entity);
    ids.add(id);
    assert(!c.downloadable && !c.preview && !c.assets.length && c.kind === 'reference' && c.license === 'source-only');
    assert(!r.artworks.length && !r.evidence.length && purposes.every(key => r.uses[key].decision !== 'allowed'),
      'An avatar cannot enable other uses');
    assert(images.length && images.some(i => byKey.get(i.key)?.post === c.source));
    assert.equal(new Set(images.map(i => i.key)).size, images.length);
    if (mbti.has(id) || subject.author === '导演梅林君') {
      assert(mbti.has(id));
      const [number, type] = mbti.get(id);
      assert.equal(subject.author, '导演梅林君');
      assert.equal(subject.profile, c.authorUrl);
      assert.equal(subject.termsUrl, 'https://aimbti.art/');
      assert.equal(checkById.get('merlin-profile/director')?.url, 'https://xhslink.cn/o/6r4hDyhaJOV');
      assert.deepEqual(images.map(i => byKey.get(i.key)?.edition), ['classic', 'cute']);
      for (const binding of images) {
        const f = byKey.get(binding.key);
        const suffix = f.edition === 'classic' ? 'meme' : 'cute';
        const base = f.post.replace(/\/$/, '') + '/characters/';
        assert.deepEqual([f.position, f.mbti], [number, type]);
        assert.equal(f.source, base + [number, id.slice(7), type, suffix].join('-') + '.webp');
        const views = f.edition === 'classic' && (id === 'aimbti-suno' || id === 'aimbti-cursor');
        assert.equal(f.kind, views ? 'views' : 'design');
        assert.equal(binding.variant, views ? 'mbti' : undefined);
        assert.equal(binding.decision, 'link-only');
      }
    }
    for (const i of images) {
      const f = byKey.get(i.key);
      assert(f && f.author === c.author && locales.every(lang => i.label?.[lang]?.trim()));
      assert(['detail-only', 'link-only'].includes(i.decision));
      if (f.kind === 'group') assert(Number.isInteger(i.slot) && i.slot > 0);
      if (f.kind === 'views') {
        assert.equal(i.page, images.indexOf(i) + 1);
        if (mbti.has(id)) assert.equal(i.variant, 'mbti');
        else assert(id === 'links-lt-namazu-leonis' && f.author === 'りんくす' && ['leonis','hoodie'].includes(i.variant));
      }
      seen.add(i.key);
    }
    const details = images.filter(i => i.decision === 'detail-only');
    if (c.author !== author) {
      assert(!details.length && !r.avatarExcerpt && locales.every(lang => subject.notes?.[lang]?.trim()));
      continue;
    }
    assert.equal(details.length, 1);
    assert.equal(subject.termsUrl, statement);
    assert(baselines.some(b => b.entity === subject.entity && b.characterId === id));
    const file = detailSource(snapshot, r);
    assert([profile, grant.pixiv].includes(c.authorUrl) && subject.profile === (file.post.includes('pixiv.net') ? grant.pixiv : profile));
    assert(hasApprovedAvatar(r));
    const { region: { size }, output, inspection } = r.avatarExcerpt;
    assert(locales.every(lang => inspection[lang]?.trim()), 'Missing detail inspection');
    const name = id + '.png';
    const buffer = await readFile(directory + '/' + name);
    assert.equal(hash(buffer), output.sha256, 'Different portrait file');
    assert.equal(buffer.length, output.bytes);
    const png = sharp(buffer);
    const info = await png.metadata();
    const channels = file.alpha ? 4 : 3;
    const height = size + Math.round(size * 27 / 196);
    assert.deepEqual([info.format, info.width, info.height, info.channels, output.width, output.height],
      ['png', size, height, channels, size, height]);
    assert.equal(info.xmp?.toString(), metadata(file, r.avatarExcerpt), 'Changed artist, location or permission');
    const raw = await png.raw().toBuffer(), offset = size * size * channels;
    assert.equal(hash(raw.subarray(0, offset)), output.regionSha256, 'Changed native crop');
    assert.equal(hash(raw.subarray(offset)), output.creditSha256, 'Changed artist credit');
    exported.add(name);
  }
  assert.deepEqual(seen, new Set(byKey.keys()), 'Unassigned original');
  assert.deepEqual(exported, new Set(reviews.filter(isCreatorDetail).map(r => r.characterId + '.png')));
  assert.deepEqual(exported, new Set(await readdir(directory)), 'Unexpected published portrait');
  return exported.size;
}
