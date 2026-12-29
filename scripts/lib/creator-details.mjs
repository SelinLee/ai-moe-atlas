import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import { hasApprovedAvatar, isCreatorDetail, namazuSheet as sheet, purposes } from '../../src/lib/usage-policy.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const isDigest = text => /^[0-9a-f]{64}$/.test(text);
const author = 'ZipZipPipe';
const profile = 'https://space.bilibili.com/4168597';
export const statement = 'https://www.bilibili.com/video/BV1bARXBYEZz/';
const locales = ['zh', 'en', 'ja'];
export { isCreatorDetail };

// The caption is typeset by the atlas, wholly below the artwork. Fixed strokes
// avoid a font dependency and never simulate a signature from the source.
export async function creditStrip(width, height, channels, handle) {
  const glyph = {
    '@': [19, 'M12 6v6c0 4 5 2 5-2C17-1 1-1 1 10c0 6 5 10 13 7M12 9c0-6-7-5-7 1s7 5 7 0'],
    '甶': [21, 'M11 1 8 5M3 5H18V18H3ZM3 11.5H18M10.5 5V18'],
    '丶': [12, 'M3 10Q6 12 8 16'],
    Z: [13, 'M1 2h10L1 15h10'],
    i: [5, 'M2 6v9M2 1.8V2'],
    p: [12, 'M1 6v13M1 10.5c0-6.4 9-6.4 9 0s-9 6.4-9 0'],
    P: [13, 'M2 15V2h5c6 0 6 8 0 8H2'],
    e: [12, 'M1 10h9c0-6-9-6-9 0 0 5 5 6 8 4'],
    N: [14, 'M2 15V2l10 13V2'],
    K: [14, 'M2 15V2m0 9 9-9M6 7l6 8'],
    B: [14, 'M2 2h5c6 0 6 6.5 0 6.5H2h6c6 0 6 6.5 0 6.5H2Z'],
    R: [14, 'M2 15V2h5c6 0 6 7 0 7H2m5 0 5 6'],
    9: [13, 'M10.8 6a4.5 4.4 0 1 1-9 0 4.5 4.4 0 0 1 9 0c0 6-2.2 9-7.5 9'],
    0: [13, 'M11 8.5a4.6 6.8 0 1 1-9.2 0 4.6 6.8 0 0 1 9.2 0Z'],
  };
  let x = 0;
  const letters = Array.from('@' + handle, letter => {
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
  const individual = a.basis === 'artwork-remix-statement';
  const grant = individual ? snapshot.artworkStatement : snapshot.generalStatement;
  const artist = individual ? sheet.author : author;
  assert(isCreatorDetail(review) && a.scope === 'avatar-detail-only' && a.decision === 'allowed' &&
    a.permission === (individual ? sheet.url : statement) && a.permission === grant.url &&
    a.basis === grant.scope && a.termsSha256 === grant.descriptionSha256 && isDigest(a.termsSha256) &&
    a.reviewedAt === snapshot.reviewedAt && a.reviewedAt === review.reviewedAt && !('license' in a),
    'Invalid basis for credited detail');
  assert(subject?.author === artist && binding?.decision === 'detail-only' &&
    file?.author === artist && file?.sha256 === a.sourceSha256 && isDigest(a.sourceSha256) &&
    file.originalUse === 'link-only' && a.sourcePage === file.position, 'Unreviewed detail source');
  if (individual) {
    assert(characterId === sheet.id && a.sourceKey === sheet.id && file.post === sheet.url &&
      file.source === sheet.source && file.sha256 === sheet.sha256 && file.position === 1 &&
      grant.sourceKey === sheet.id && grant.descriptionSha256 === sheet.textSha256 &&
      grant.author === sheet.author && grant.handle === sheet.handle, 'Wrong artwork statement');
    assert.deepEqual(a.region, {left:872, top:30, size:800}, 'Different Namazu crop');
  }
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
  const individual = a.basis === 'artwork-remix-statement';
  const creator = individual ? '牧田 (@NKBR990)' : '@ZipZipPipe';
  const rights = individual ?
    '牧田 (@NKBR990) · 依据本图二创说明，本站仅展示署名头像局部。 ' +
    'The artist invites derivative works of this sheet. Credited detail for display here, no sublicense. ' +
    'この設定画の二次創作に関する説明に基づく掲載。 Design inspiration credited by 牧田 to @momoai_daily (DeepSeek).' :
    '@ZipZipPipe · 本站署名局部依据作者总体二创说明 · Credited detail for noncommercial display here only. ' +
    'General statement on derivative works, no image-specific license or sublicense. 作者の二次創作全般に関する説明に基づく掲載。';
  return '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
    '<dc:creator><rdf:Seq><rdf:li>' + creator + '</rdf:li></rdf:Seq></dc:creator><dc:source>' + file.post + '</dc:source>' +
    '<dc:relation>' + (individual ? sheet.profile : profile) + '</dc:relation><dc:description><rdf:Alt><rdf:li xml:lang="x-default">' +
    '头像局部 · Avatar detail · アイコンの一部. Image ' + file.position + (file.kind === 'group' ? ', third from left' : '') +
    '. Native pixels (' + left + ', ' + top + ', ' + size + ' × ' + size + '), credit below by the atlas. Source SHA-256 ' +
    file.sha256 + '.</rdf:li></rdf:Alt></dc:description><dc:rights><rdf:Alt><rdf:li xml:lang="x-default">' +
    rights + ' ' + a.permission + '</rdf:li></rdf:Alt></dc:rights></rdf:Description></rdf:RDF></x:xmpmeta>';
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
  const credit = await creditStrip(size, height, channels, a.basis === 'artwork-remix-statement' ? sheet.handle : author);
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
  const artwork = snapshot.artworkStatement;
  assert.equal(artwork.url, sheet.url);
  assert.equal(artwork.profile, sheet.profile);
  assert.equal(artwork.check, 'makgrant/widget');
  assert.equal(artwork.publishedAt, '2026-12-03T03:54:42.000Z');
  assert.equal(artwork.descriptionSha256, sheet.textSha256);
  assert.equal(artwork.scope, 'artwork-remix-statement');
  assert.equal(artwork.sourceKey, sheet.id);
  assert.equal(artwork.mention, 'https://x.com/momoai_daily');
  assert(locales.every(lang => artwork.context[lang]?.trim()));
  const embedded = checkById.get(artwork.check);
  assert.equal(embedded.url, 'https://platform.twitter.com/embed/Tweet.html?id=2128337102131823037&lang=ja&theme=light');
  assert.equal(embedded.endpoint, 'https://cdn.syndication.twimg.com/tweet-result');
  assert.equal(embedded.sha256, '6da8ad5772cf18271c77079d30d75b66b32aaca30409a4a86936c96c527f4672');
  assert.equal(checkById.get(artwork.textCheck)?.url,
    'https://publish.twitter.com/oembed?url=' + encodeURIComponent(sheet.url.replace('x.com', 'twitter.com')));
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
    assert(f.post.startsWith('https://') && (/^https:\/\/[^?#@]+$/.test(f.source) ||
      (f.key === sheet.id && f.source === sheet.source)));
    if (f.key === sheet.id || f.author === sheet.author) {
      assert.deepEqual([f.key, f.post, f.author, f.check, f.source, f.sha256, f.publishedAt],
        [sheet.id, sheet.url, sheet.author, artwork.check, sheet.source, sheet.sha256, artwork.publishedAt]);
      assert.deepEqual([f.kind, f.position, f.width, f.height, f.format, f.alpha],
        ['views', 1, 3344, 1882, 'jpeg', false]);
      assert(!f.anchor && !f.site);
    } else if (f.site || f.author === '导演梅林君') {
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
        else if (id === sheet.id) assert.equal(i.variant, 'namazu');
        else assert(id === 'links-lt-namazu-leonis' && f.author === 'りんくす' && ['leonis','hoodie'].includes(i.variant));
      }
      seen.add(i.key);
    }
    const details = images.filter(i => i.decision === 'detail-only');
    const individual = id === sheet.id;
    if (c.author !== author && !individual) {
      assert(!details.length && !r.avatarExcerpt && locales.every(lang => subject.notes?.[lang]?.trim()));
      continue;
    }
    assert.equal(details.length, 1);
    assert.equal(subject.termsUrl, individual ? sheet.url : statement);
    assert(baselines.some(b => b.entity === subject.entity && b.characterId === id));
    const file = detailSource(snapshot, r);
    if (individual) {
      assert.equal(images.length, 1);
      assert.equal(subject.entity, 'sakana-namazu');
      assert.equal(c.source, sheet.url);
      assert.equal(c.authorUrl, sheet.profile);
      assert.equal(subject.profile, sheet.profile);
      assert.equal(r.avatarExcerpt.basis, artwork.scope);
      assert.deepEqual(c.attribution, r.attribution);
      assert(locales.every(lang => subject.notes?.[lang]?.includes('@momoai_daily')));
    } else {
      assert([profile, grant.pixiv].includes(c.authorUrl) && subject.profile === (file.post.includes('pixiv.net') ? grant.pixiv : profile));
    }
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
