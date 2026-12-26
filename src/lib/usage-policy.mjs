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

// This narrow decision belongs to a signed derivative, never the full work.
export function hasApprovedAvatar(review) {
  const a = review?.avatarExcerpt;
  return a?.decision === 'allowed' && a.scope === 'avatar-detail-only' &&
    a.reviewedAt === review.reviewedAt && a.license === 'https://creativecommons.org/licenses/by-nc-sa/4.0/' &&
    !!a.permission && !!a.termsSha256 && !!a.sourceSha256 && !!a.output?.sha256 &&
    !!a.output.signatureSha256 && a.output.path === 'avatar-excerpts/' + review.characterId + '.png';
}
