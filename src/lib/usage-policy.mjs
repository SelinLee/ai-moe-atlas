import { blobUrl, linesUrl } from './original-review.mjs';

export const purposes = ['featured', 'social-cover', 'avatar-canvas', 'full-portrait', 'technical-canvas', 'intro-card', 'lineup-card', 'readme-demo'];

// No fallback to downloadable, display, or general modification permission.
export function allowsUse(reviews, characterId, purpose) {
  if (!purposes.includes(purpose)) return false;
  const review = reviews.find(r => r.characterId === characterId);
  return review?.uses?.[purpose]?.decision === 'allowed'
    && !!review.reviewedAt && !!review.evidence?.length && !!review.artworks?.length;
}

export function assertUsageReview(review) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(review.reviewedAt ?? '') || !review.attribution?.length) throw new Error('Missing use-review date or attribution');
  for (const purpose of purposes) {
    const use = review.uses?.[purpose];
    if (!['allowed', 'unconfirmed', 'prohibited'].includes(use?.decision)) throw new Error(`Missing use decision: ${purpose}`);
    for (const lang of ['zh', 'en', 'ja']) if (!use.conditions?.[lang]?.trim()) throw new Error('Missing localized use conditions');
    if (use.decision === 'allowed' && !allowsUse([review], review.characterId, purpose)) throw new Error('Allowed use needs retained artwork and evidence');
  }
}

// An image-specific invitation to make derivatives applies only to the sheet
// published in that post. Never extend it to other designs in the family.
export const namazuSheet = Object.freeze({
  id: 'makita-namazu', author: '牧田', handle: 'NKBR990', profile: 'https://x.com/NKBR990',
  url: 'https://x.com/NKBR990/status/2128337102131823037',
  source: 'https://pbs.twimg.com/media/HYleUl_bkAE-ggD.jpg?name=orig',
  textSha256: '0c7c577189dde977f6133c708926359d3e78587887b07fecc48ecac5e8c32057',
  sha256: '854ff1683da0b172994256643392ef87ca0f9c0a9587432858b3942ed2fbf70e',
});

export const isCreatorDetail = r => ['creator-remix-statement', 'artwork-remix-statement'].includes(r.avatarExcerpt?.basis);

// The 1.64 transparent chibi has no signature strip. Keep this approval
// separate from both the old signed avatars and the general remix statements.
export const senseNova = Object.freeze({
  repository: 'fuzhu-ai-chan/ai-chan-designs',
  commit: 'b7be22275193617787c808b651fc9a1e0196987e',
  publisher: '甶丶', profile: 'https://space.bilibili.com/1758596086',
  path: '角色/sensenova/04_Q版/sensenova Q版 a.png',
  sha256: 'cf0e6b3e8bc0fff2bfe707073b508f9462e2ae25fd343e38e393c207845356d6',
  termsSha256: '0c984b68ae3e68010223385e74527b94d5415f5bf5547b337b65906e99a77fb5',
});
export function matchesGalleryGrant(review) {
  const a = review?.avatarExcerpt;
  return a?.basis === 'creator-gallery-license' && review.characterId === 'fuh-sensenova' &&
    a.decision === 'allowed' && a.scope === 'avatar-detail-only' && !!a.reviewedAt && a.reviewedAt === review.reviewedAt &&
    a.sourcePage === 5 && a.sourceSha256 === senseNova.sha256 && a.termsSha256 === senseNova.termsSha256 &&
    a.region?.left === 366 && a.region?.top === 408 && a.region?.size === 464 && !a.signature &&
    a.permission === linesUrl(senseNova, '版权与授权.md', 'L63-L92') &&
    a.license === 'https://creativecommons.org/licenses/by-nc-sa/4.0/' &&
    review.attribution?.some(p => p.role === 'original-character' && p.name === senseNova.publisher &&
      p.url === 'https://www.pixiv.net/users/72492206' && p.publication === blobUrl(senseNova, '角色/sensenova/设定.md'));
}

// This narrow decision belongs to a credited detail, never the full work.
export function hasApprovedAvatar(review) {
  const a = review?.avatarExcerpt;
  if (review?.characterId === 'fuh-sensenova' || a?.basis === 'creator-gallery-license') {
    return matchesGalleryGrant(review) && a.output?.path === 'avatar-excerpts/' + review.characterId + '.png' &&
      a.output.width === a.region.size && a.output.height === a.region.size + 60 && !a.output.signatureSha256 &&
      [a.output.sha256, a.output.regionSha256, a.output.creditSha256].every(hash => /^[a-f0-9]{64}$/.test(hash));
  }
  if (a && isCreatorDetail(review)) {
    const digest = value => /^[0-9a-f]{64}$/.test(value);
    if (!(a.decision === 'allowed' && a.scope === 'avatar-detail-only' &&
      !!a.reviewedAt && a.reviewedAt === review.reviewedAt && !('license' in a) &&
      digest(a.output?.sha256) && digest(a.output?.regionSha256) && digest(a.output?.creditSha256) &&
      a.output.path === 'creator-details/' + review.characterId + '.png')) return false;
    if (a.basis === 'artwork-remix-statement') {
      const sheet = namazuSheet;
      return review.characterId === sheet.id && a.sourceKey === sheet.id && a.sourcePage === 1 &&
        a.permission === sheet.url && a.termsSha256 === sheet.textSha256 && a.sourceSha256 === sheet.sha256 &&
        a.region?.left === 872 && a.region?.top === 30 && a.region?.size === 800 &&
        review.attribution?.some(p => p.name === sheet.author && p.role === 'original-character' &&
          p.url === sheet.profile && p.publication === sheet.url) &&
        review.attribution?.some(p => p.role === 'design-inspiration' && p.url === 'https://x.com/momoai_daily' &&
          p.publication === sheet.url);
    }
    return (
      a.permission === 'https://www.bilibili.com/video/BV1bARXBYEZz/' &&
      /^zipzippipe-[a-z0-9-]+$/.test(review.characterId) &&
      review.attribution?.some(p => p.name === 'ZipZipPipe' && p.role === 'original-character') &&
      !!a.sourceKey && digest(a.termsSha256) && digest(a.sourceSha256)
    );
  }
  if (a?.basis !== undefined) return false;
  return a?.decision === 'allowed' && a.scope === 'avatar-detail-only' &&
    a.reviewedAt === review.reviewedAt && a.license === 'https://creativecommons.org/licenses/by-nc-sa/4.0/' &&
    !!a.permission && !!a.termsSha256 && !!a.sourceSha256 && !!a.output?.sha256 &&
    !!a.output.signatureSha256 && a.output.path === 'avatar-excerpts/' + review.characterId + '.png';
}
