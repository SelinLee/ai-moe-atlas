import related from '../../content/research/2026-12-26/representative-sources.json';
import snapshot from '../../content/research/2026-12-26/creator-originals.json';
import { creatorGalleries } from './creator-galleries';
import { blobUrl, linesUrl, matchOriginals, originalUrl } from './original-review.mjs';
import { repo } from './repo.mjs';
import type { Locale } from './i18n';

type Label = Record<Locale, string>;
type Source = keyof typeof snapshot.sources;
type File = {
  path: string; sha256: string; width: number; height: number; bytes: number;
  marker: string; kind?: string; variant?: string | null; label?: Label; creditLine?: string;
};
type Edition = {
  id: string; title?: Label; source: string; notes: string; lines: string;
  settingLine?: string; files: File[];
};

export const originalLabels = {zh:'原图与逐图授权',en:'Originals and permissions',ja:'原画と利用条件'};
const revision = import.meta.env.PUBLIC_ATLAS_PAGES_PACK_REVISION || 'main';
export const reviewUrl = repo + '/blob/' + revision + '/content/research/2026-12-26/creator-originals.json';
export const otherReviewUrl = repo + '/blob/' + revision + '/content/research/2026-12-26/representative-sources.json';
export const checked = snapshot.reviewedAt;
export const cc = snapshot.licenseText.url;

const yaji = related.yaji.source;
const yajiNote = (lines: string) => linesUrl(yaji, yaji.notice.path, lines);
const independentDesigns = new Map(related.yaji.families.map(design => [design.entity, {
  ...design, designer: yaji.designer, publisher: yaji.publisher,
  publication: blobUrl(yaji, yaji.notice.path), terms: yajiNote(yaji.terms),
  origin: yajiNote(design.origin), explanation: yajiNote('L55'),
  files: design.files.map((file, n) => {
    const version = 'earlier' in file && file.earlier ? related.yaji.earlier : yaji;
    return {
      ...file, id: 'creator-yaji-' + (n+1), original: originalUrl(version, file),
      link: blobUrl(version, file.path), listing: linesUrl(version, version.notice.path, file.row),
      grant: linesUrl(version, version.notice.path, version.terms),
      location: related.yaji.locations[file.marker as keyof typeof related.yaji.locations],
    };
  }),
}]));

export const originalReviews = new Map(snapshot.families.map(family => {
  const other = independentDesigns.get(family.entity);
  const gallery = creatorGalleries.get(family.characterId);
  matchOriginals(family, gallery);
  const locations: Partial<Record<string, Label>> = family.locations;
  const policies = family.policies.map(key => snapshot.policySources[key as keyof typeof snapshot.policySources]);
  const editions = family.editions.map((edition: Edition) => {
    const source = snapshot.sources[edition.source as Source];
    const post = related.pixiv.find(p => p.entity === family.entity && p.edition === edition.id);
    const current = edition.id === 'current';
    const separate = edition.source === 'separate';
    const files = edition.files.map((file, index) => {
      const page = current ? gallery!.pages[index] : null;
      const location = locations[file.marker];
      if (!location) throw new Error('Missing review for ' + file.path);
      return {
        ...file, number: index + 1,
        id: 'creator-file-' + (current ? '' : edition.id + '-') + (index + 1),
        link: page?.url ?? blobUrl(source, file.path),
        original: originalUrl(source, file),
        publication: blobUrl(source, file.path),
        grant: linesUrl(source, edition.notes, file.creditLine ?? edition.lines),
        location,
      };
    });
    return {
      ...edition, files, current, separate, pixiv: post && 'https://www.pixiv.net/artworks/' + post.workId,
      publisher: source.publisher, profile: source.profile,
      grant: linesUrl(source, edition.notes, edition.lines),
      correction: edition.source === 'earlier'
        ? 'https://github.com/' + source.repository + '/commit/' + snapshot.sources.earlier.profileCorrection.commit : null,
      terms: separate ? null : linesUrl(source, '版权与授权.md', edition.source === 'primary' ? 'L17-L20' : 'L9-L15'),
      design: separate ? linesUrl(source, 'settings.md', edition.settingLine)
        : linesUrl(source, '角色/' + family.key + '/设定.md', family.designLines),
    };
  });
  return [family.characterId, { editions, other, count: editions.reduce((n, e) => n + e.files.length, other?.files.length ?? 0), policies, scope: family.scope, gallery: gallery! }];
}));
export type OriginalReview = NonNullable<ReturnType<typeof originalReviews.get>>;
