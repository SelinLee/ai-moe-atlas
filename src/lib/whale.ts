import index from '../../content/deepseek.json';
import { characters } from './data';
import type { Locale } from './i18n';
import { path } from './paths';
import { resources, stickerEntries, comicEntries, rigEntries } from './resources';
import { canUse } from './usage';
import { creatorRoute, familyRoute, featureRoute } from './whale-text';

type Character = typeof characters[number];
type Credit = Character['attribution'][number];

export const whales = characters.filter(c => c.entity === 'deepseek');
export function whale(id:string) {
  const c = whales.find(c => c.id === id);
  if (!c) throw new Error(`Missing DeepSeek character: ${id}`);
  return c;
}
export const lineage = index.lineage;
export const origin = whale('shangshan-whale');
export const maid = whale('zipzippipe-deepseek');
export const game = whale('animavn-deepseek-maid-expressions');
export const atelier = whale('deep-whale-maid');
export const orca = whale('deep-whale-orca');
export const branches = [origin, ...lineage.map(edge => whale(edge.to))];

export function preview(c:Character, asset?:string) {
  if (!c.preview || !canUse(c.id, 'featured')) return;
  if (!asset) return path(c.preview);
  if (!c.assets.some(item => item.id === asset)) throw new Error(`Unknown artwork: ${c.id}/${asset}`);
  return path(`collected/${c.id}/${asset}/preview.webp`);
}

// Match credited accounts only. A similar display name or an uploader credit is insufficient.
export const profiles = Object.entries(index.creators).map(([slug, urls]) => {
  const entries = characters.flatMap(character => character.attribution
    .filter(credit => urls.includes(credit.url))
    .map(credit => ({character, credit})));
  const name = entries.find(e => e.character.entity === 'deepseek')?.credit.name;
  if (!name) throw new Error(`No DeepSeek credit for ${slug}`);
  return {slug, name, urls, entries};
});
export function profileFor(credit:Credit) {
  return profiles.find(p => p.urls.includes(credit.url));
}

const records = new Map(resources.map(r => [r.id, r]));
export const works = index.works.map(item => {
  const record = records.get(item.id);
  if (!record) throw new Error(`Unknown work: ${item.id}`);
  const category = stickerEntries.has(item.id) ? 'stickers' : comicEntries.has(item.id) ? 'comics'
    : rigEntries.has(item.id) ? 'rigs' : record.category;
  return {...item, category, record, version: item.character ? whale(item.character) : undefined};
});
export const workById = new Map(works.map(w => [w.id, w]));
export function work(id:string) {
  const found = workById.get(id);
  if (!found) throw new Error(`Unknown feature record: ${id}`);
  return found;
}
export const whaleLinks = (lang: Locale) => ({
  family: path(`${lang}/${familyRoute}`),
  story: path(`${lang}/${featureRoute}`),
  creator: (slug:string) => path(`${lang}/${creatorRoute(slug)}`),
  character: (c:Character) => path(`${lang}/characters/${c.id}/`),
  work: (id:string) => path(`${lang}/resources/?category=${work(id).category}#${id}`),
  song: (id:string) => path(`${lang}/songs/#${id}`),
  search: path(`${lang}/collection/?q=DeepSeek`),
});
