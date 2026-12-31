import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import { galleryGrants, isCreatorDetail, matchesGalleryGrant } from '../../src/lib/usage-policy.mjs';
import { pinnedCreatorGallery } from '../../src/lib/creator-gallery.mjs';
import { creditStrip } from './creator-details.mjs';
import senseNovaGallery from '../../content/research/2026-12-29/fuh-sensenova-v164-originals.json' with { type: 'json' };
import magiGallery from '../../content/research/2026-12-31/fuh-magi-v172-originals.json' with { type: 'json' };
import { blobUrl, linesUrl } from '../../src/lib/original-review.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const license = 'https://creativecommons.org/licenses/by-nc-sa/4.0/';
const creditWidth = 340, creditHeight = 60;
const galleryArchives = new Map([['fuh-sensenova', senseNovaGallery], ['fuh-magi', magiGallery]]);

// A review is for one region of one pinned avatar. It must never make the
// original eligible for packs, social cards, other crops, or a canvas.
export function reviewedSource(snapshot, review) {
  const { characterId, avatarExcerpt: a } = review;
  if (a.basis === 'creator-gallery-license') {
    assert(matchesGalleryGrant(review), 'Unreviewed gallery artwork, attribution or region');
    const grant = galleryGrants.get(characterId);
    const gallery = galleryArchives.get(characterId);
    assert(gallery, 'Missing pinned gallery evidence');
    const page = pinnedCreatorGallery(grant.entity, gallery).pages.find(p => p.page === a.sourcePage);
    const file = gallery.files.find(f => f.path === grant.path);
    assert(page?.kind === 'chibi' && page.variant === 'fantasy' && file?.hasAlpha &&
      page.sha256 === a.sourceSha256 && file.sourceSha256 === page.sha256 &&
      page.url === blobUrl(grant, grant.path) && gallery.publisher === grant.publisher);
    assert.equal(gallery.licenseDocument.url, blobUrl(grant, '版权与授权.md'));
    assert.equal(gallery.licenseDocument.sourceSha256, a.termsSha256);
    assert.equal(review.evidenceUrl, linesUrl(grant, grant.notes, grant.notesLines));
    return { publisher:grant, family:{entity:grant.entity}, file:{...page, path:file.path}, signature:null };
  }
  const publisher = snapshot.sources.primary;
  const family = snapshot.families.find(f => f.characterId === characterId);
  const edition = family?.editions.find(e => e.id === 'current');
  const file = edition?.files.find(f => f.page === a.sourcePage);
  assert(edition?.source === 'primary' && file?.kind === 'avatar' && file.sha256 === a.sourceSha256,
    'Expected a reviewed avatar file for ' + characterId);
  assert.equal(publisher.repository, 'fuzhu-ai-chan/ai-chan-designs');
  assert.equal(publisher.publisher, '甶丶');
  assert.equal(publisher.profile, 'https://space.bilibili.com/1758596086');
  assert.equal(publisher.artworkLicense, 'CC BY-NC-SA 4.0');
  assert.equal(a.license, license);
  assert.equal(a.permission, linesUrl(publisher, '版权与授权.md', 'L64-L89'));
  assert.equal(review.evidenceUrl, linesUrl(publisher, edition.notes, file.creditLine ?? edition.lines));
  assert.equal(a.termsSha256, publisher.documents.find(d => d.path === '版权与授权.md')?.sha256);
  assert.match(a.termsSha256, /^[a-f0-9]{64}$/);
  const { left, top, size } = a.region;
  assert([left, top, size].every(Number.isSafeInteger) && left >= 0 && top >= 0 && size >= creditWidth &&
    left + size <= file.width && top + size <= file.height - creditHeight, 'Invalid portrait bounds');
  const signature = { left: file.width - creditWidth, top: file.height - creditHeight, width: creditWidth, height: creditHeight };
  assert.deepEqual(a.signature, signature, 'Original signature strip required');
  return { publisher, family, file, signature };
}

// Keep a signed source's entire credit strip. For an unsigned source only,
// typeset the creator below the native square, preserving all RGBA channels.
export async function renderExcerpt(snapshot, review, bytes) {
  const { file, publisher, signature } = reviewedSource(snapshot, review);
  const { left, top, size } = review.avatarExcerpt.region;
  assert.equal(sha256(bytes), file.sha256, 'Original SHA-256 mismatch');
  const original = sharp(bytes);
  const meta = await original.metadata();
  const channels = signature ? 3 : 4;
  assert.deepEqual([meta.format, meta.width, meta.height, meta.channels, meta.space, meta.depth, !!meta.hasProfile],
    ['png', file.width, file.height, channels, 'srgb', 'uchar', false]);
  const face = await original.clone().extract({ left, top, width: size, height: size }).raw().toBuffer();
  const credit = signature ? await original.clone().extract(signature).raw().toBuffer()
    : await creditStrip(size, creditHeight, channels, publisher.publisher);
  const footer = signature ? Buffer.alloc(size * creditHeight * channels, 255) : credit;
  if (signature) for (let y = 0; y < creditHeight; y++) {
    credit.copy(footer, ((y + 1) * size - creditWidth) * channels, y * creditWidth * channels, (y + 1) * creditWidth * channels);
  }
  const raw = { width: size, height: size + creditHeight, channels };
  const pixels = Buffer.concat([face, footer]);
  const sourceUrl = blobUrl(publisher, file.path);
  const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:cc="http://creativecommons.org/ns#">
<dc:creator><rdf:Seq><rdf:li>@${publisher.publisher}</rdf:li></rdf:Seq></dc:creator>
<dc:source>${sourceUrl}</dc:source><cc:attributionURL rdf:resource="${publisher.profile}"/>
<dc:description><rdf:Alt><rdf:li xml:lang="x-default">头像局部 · Avatar detail · アイコンの一部. Native pixels (${left}, ${top}, ${size} × ${size}) and ${signature ? 'original signature' : 'credit typeset by the atlas'} below. Source SHA-256 ${file.sha256}.</rdf:li></rdf:Alt></dc:description>
<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">@${publisher.publisher} · CC BY-NC-SA 4.0 · ${license}</rdf:li></rdf:Alt></dc:rights>
<cc:license rdf:resource="${license}"/></rdf:Description></rdf:RDF></x:xmpmeta>`;
  const png = await sharp(pixels, { raw }).withXmp(xmp).png({ compressionLevel: 9 }).toBuffer();
  assert((await sharp(png).raw().toBuffer()).equals(pixels), 'Pixel mismatch after encoding');
  return { png, output: {
    path: 'avatar-excerpts/' + review.characterId + '.png', width: raw.width, height: raw.height,
    bytes: png.length, sha256: sha256(png), regionSha256: sha256(face),
    [signature ? 'signatureSha256' : 'creditSha256']: sha256(credit),
  } };
}

export async function assertAvatarExcerpts(snapshot, reviews, baselines, directory = 'public/avatar-excerpts') {
  const files = new Set();
  for (const review of reviews.filter(r => 'avatarExcerpt' in r && !isCreatorDetail(r))) {
    const { characterId, avatarExcerpt: a } = review;
    assert(a?.decision === 'allowed' && a.scope === 'avatar-detail-only' &&
      a.reviewedAt === review.reviewedAt && a.reviewedAt >= snapshot.reviewedAt, 'Missing excerpt approval');
    const { file, family, publisher, signature } = reviewedSource(snapshot, review);
    assert(baselines.some(b => b.entity === family.entity && b.characterId === characterId),
      'Excerpt does not match family selection');
    assert(['zh','en','ja'].every(lang => a.inspection?.[lang]?.trim()), 'Missing visual review');
    const name = characterId + '.png';
    const { output, region: { left, top, size } } = a;
    assert(!files.has(name) && /^[a-z0-9-]+$/.test(characterId) && output.path === 'avatar-excerpts/' + name,
      'Duplicate or unexpected excerpt path');
    files.add(name);
    const png = await readFile(directory + '/' + name);
    assert(png.length === output.bytes && sha256(png) === output.sha256, 'Unreviewed excerpt bytes');
    const image = sharp(png);
    const meta = await image.metadata();
    const channels = signature ? 3 : 4;
    assert.deepEqual([meta.format, meta.channels, meta.width, meta.height, output.width, output.height],
      ['png', channels, size, size + creditHeight, size, size + creditHeight], 'Excerpt dimensions changed');
    for (const text of [blobUrl(publisher, file.path), publisher.profile, '@' + publisher.publisher, license,
      file.sha256, `(${left}, ${top}, ${size} × ${size})`]) {
      assert(meta.xmp?.toString().includes(text), 'Missing embedded credit or mismatched source region');
    }
    const pixels = await image.raw().toBuffer();
    const faceEnd = size * size * channels;
    assert.equal(sha256(pixels.subarray(0, faceEnd)), output.regionSha256, 'Portrait pixels changed');
    if (!signature) {
      assert.equal(sha256(pixels.subarray(faceEnd)), output.creditSha256, 'Typeset credit changed');
      assert(meta.xmp.toString().includes('credit typeset by the atlas'), 'Missing credit method');
      continue;
    }
    const rows = [];
    for (let y = 0; y < signature.height; y++) {
      const start = faceEnd + y * size * 3;
      const offset = start + (size - signature.width) * 3;
      assert(pixels.subarray(start, offset).every(value => value === 255), 'Unexpected footer content');
      rows.push(pixels.subarray(offset, start + size * 3));
    }
    assert.equal(sha256(Buffer.concat(rows)), output.signatureSha256, 'Original signature changed');
  }
  assert.deepEqual((await readdir(directory)).sort(), [...files].sort(), 'Unreviewed file in avatar-excerpts');
  return files.size;
}
