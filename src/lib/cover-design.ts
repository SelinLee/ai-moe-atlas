import { path } from './paths';
import type { SearchResult } from './directory';

type CoverInput = Pick<SearchResult, 'categories' | 'sourceHref' | 'coverType'>;

const categoryGraphics = {
  animation: 'film',
  songs: 'vinyl',
  comics: 'comic',
  stickers: 'stickers',
  rigs: 'rig',
  interactive: 'desktop',
  personas: 'headphones',
  characters: 'rig',
  references: 'archives',
  sources: 'archives',
} as const;

const animationGraphics = {
  mv: 'vinyl', op: 'film', commentary: 'headphones', story: 'film', dance: 'rig', game: 'game',
} as const;

export function coverDesign(row: CoverInput) {
  const category = row.categories[0];
  const graphic = row.coverType
    ? animationGraphics[row.coverType as keyof typeof animationGraphics] ?? categoryGraphics[category]
    : categoryGraphics[category];
  // Use the original link so a card keeps its palette when switching channels or languages.
  let hash = 0;
  for (const character of row.sourceHref) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  return { graphic: path(`cover-graphics/${graphic}.webp`), palette: hash % 8, layout: Math.floor(hash / 8) % 2 };
}
