import { galleryGrants, hasApprovedAvatar, isCreatorDetail } from './usage-policy.mjs';
import { creatorGalleries } from './creator-galleries';
import { blobUrl } from './original-review.mjs';
import uses from '../../content/reviews/artwork-uses.json';
import { originalReviews } from './creator-originals';
import { artistCredit, portraitSources, portraitTerms } from './family-portraits';
import review from '../../content/research/2026-12-26/signed-avatar-directory-review.json';
import type { Locale } from './i18n';
import { path } from './paths';

// Keep this intentionally separate from canUse(). A detail has its own review
// and cannot serve as an archive, a full preview, or a source for editing.
const signed = new Map(uses.flatMap(review => {
  const excerpt = review.avatarExcerpt;
  if (!excerpt || excerpt.basis || !hasApprovedAvatar(review)) return [];
  const edition = originalReviews.get(review.characterId)?.editions.find(e => e.current);
  const source = edition?.files.find(f => f.number === excerpt.sourcePage);
  if (!edition || source?.kind !== 'avatar' || source.sha256 !== excerpt.sourceSha256) {
    throw new Error('Mismatched avatar source for ' + review.characterId);
  }
  return [[review.characterId, {
    ...excerpt, kind: 'signed' as const, characterId: review.characterId, author: edition.publisher, profile: edition.profile, source,
  }] as const];
}));
const details = new Map(uses.flatMap(review => {
  const excerpt = review.avatarExcerpt;
  if (!excerpt || !isCreatorDetail(review) || !hasApprovedAvatar(review)) return [];
  const group = portraitSources.get(review.characterId);
  const source = group?.detail;
  if (!group?.grant || !source || source.key !== excerpt.sourceKey || source.sha256 !== excerpt.sourceSha256 ||
      group.grant.scope !== excerpt.basis || group.grant.url !== excerpt.permission ||
      group.grant.descriptionSha256 !== excerpt.termsSha256) {
    throw new Error('Unverified portrait crop for ' + review.characterId);
  }
  return [[review.characterId, {
    ...excerpt, kind: 'detail' as const, characterId: review.characterId, author: group.author, profile: group.profile, source,
  }] as const];
}));
const galleryDetails = new Map(uses.flatMap(review => {
  const a = review.avatarExcerpt;
  if (a?.basis !== 'creator-gallery-license') return [];
  const grant = galleryGrants.get(review.characterId);
  const gallery = creatorGalleries.get(review.characterId);
  const page = gallery?.pages.find((f:{page:number}) => f.page === a.sourcePage);
  if (!grant || !hasApprovedAvatar(review) || !gallery || page?.kind !== 'chibi' || page.variant !== 'fantasy' ||
      page.sha256 !== a.sourceSha256 || page.url !== blobUrl(grant, grant.path)) {
    throw new Error('Unverified gallery avatar for ' + review.characterId);
  }
  return [[review.characterId, {
    ...a, kind:'gallery' as const, characterId: review.characterId, author:grant.publisher,
    profile:grant.profile, publication:gallery.url, repository:'https://github.com/' + grant.repository,
    source:{...page, id:'creator-file-' + page.page, publication:page.url},
  }] as const];
}));
const galleryResources = new Map([...galleryDetails].map(([id, detail]) => [galleryGrants.get(id)!.resource, detail]));
export type AvatarExcerpt = NonNullable<ReturnType<typeof signed.get> | ReturnType<typeof details.get> | ReturnType<typeof galleryDetails.get>>;
export const avatarExcerpts = new Map<string, AvatarExcerpt>([...signed, ...details, ...galleryDetails]);

// A resource and its character may point at different files in an older
// revision. Bind each use to the reviewed URL and the exact signed output.
const directoryApprovals = new Map(review.bindings.flatMap(binding => {
  const item = signed.get(binding.characterId);
  if (!item || item.sourceSha256 !== binding.sha256 || item.output.sha256 !== binding.outputSha256 ||
      binding.checked.sha256 !== binding.sha256 || binding.current.sha256 !== binding.sha256 ||
      binding.current.path !== item.source.path || item.termsSha256 !== review.terms.sha256) {
    throw new Error('Unverified directory avatar for ' + binding.characterId);
  }
  return [
    [binding.characterId, {url:binding.characterSource, item}] as const,
    [binding.resource, {url:binding.resourceSource, item}] as const,
  ];
}));

export function directoryAvatar(id: string, publication: string) {
  const gallery = galleryDetails.get(id) ?? galleryResources.get(id);
  if (gallery?.publication === publication) return gallery;
  const approval = directoryApprovals.get(id);
  return approval?.url === publication ? approval.item : undefined;
}

export function avatarCard(id: string, publication: string, lang: Locale) {
  // A credited detail belongs only to the reviewed character. The same
  // publication can also contain other characters and unapproved images.
  const detail = details.get(id);
  const item = detail && portraitSources.get(id)?.images.some(i => i.post === publication)
    ? detail : directoryAvatar(id, publication);
  if (!item) return;
  return {
    characterId:item.characterId,
    src:path(item.output.path),
    source:path(lang + '/characters/' + item.characterId + '/#avatar-detail'),
    credit:avatarText[lang].label + ' · ' + artistCredit(item.author,item.basis) + ' · ' +
      (item.kind === 'detail' ? portraitTerms(lang,item.basis).statement : review.license),
  };
}

export const avatarText = {
  zh: {
    galleryChanges: '从作者的 Q 版原图按原像素截取无标识的面部区域，保留透明度，并在图下排入作者署名。品牌标识的使用条件另计。',
    repository:'作者角色库',
    label: '头像局部', fantasy: '奇幻版', tech: '科技版', source: '原图', grant: '头像授权', open: '查看原尺寸局部',
    scope: '作者允许非商业转载和制作头像。本站仅展示署名局部，改编须沿用相同许可。完整原图和三视图请到作者页面查看。',
    changes: '从作者发布的头像按原像素截取一个正方形，在下方保留同一张图的原署名。未去标、重绘或放大。品牌标识的使用不在这项许可内。',
    details: '取景与文件校验', original: '作者原图', excerpt: '本站头像局部', signature: '原署名', size: '像素', position: '左上角坐标', credit: '角色设计',
  },
  en: {
    galleryChanges: 'The unmarked face detail uses native pixels from the artist’s chibi. It preserves transparency and adds the artist’s credit below. Brand marks have separate terms.',
    repository:'Artist’s collection',
    label: 'Avatar detail', fantasy: 'Fantasy', tech: 'Tech', source: 'Original', grant: 'Avatar permission', open: 'View the detail at native size',
    scope: 'The artist permits noncommercial sharing and avatar creation. This site shows a credited detail. Adaptations must use the same license. Follow the artist’s links for full images and turnarounds.',
    changes: 'We took a square at native resolution and kept the original signature from the same file below it. No mark was erased, no part was redrawn and no pixels were upscaled. The license excludes trademark rights.',
    details: 'Framing and file checks', original: 'Artist’s original', excerpt: 'Atlas avatar detail', signature: 'Original signature', size: 'px', position: 'Top left', credit: 'Character design',
  },
  ja: {
    galleryChanges: 'ちびキャラの原画からマークのない顔の周囲を原寸で切り出し、透明度を保って下に作者名を添えました。ブランドマークには個別の利用条件があります。',
    repository:'作者の作品集',
    label: 'アイコンの一部', fantasy: '幻想版', tech: '科技版', source: '原画', grant: 'アイコン利用条件', open: '切り出しを原寸で見る',
    scope: '作者は非営利での転載とアイコン作成を認めています。当サイトでは署名付きの一部を掲載しています。改変作は同じライセンスで共有してください。原画全体と三面図は作者のページでご覧ください。',
    changes: '作者のアイコンを原寸で正方形に切り出し、同じ画像の署名をそのまま下に添えました。マークの消去、描き直し、拡大はしていません。商標の使用は許諾の範囲外です。',
    details: '切り出し範囲とファイルの確認', original: '作者の原画', excerpt: '掲載したアイコンの一部', signature: '元の署名', size: 'px', position: '左上の座標', credit: 'キャラクターデザイン',
  },
};
