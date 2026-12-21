import catalog from '../../content/memes.json';
import { characters } from './data';
import { readingRecord } from './reading-sources';
import type { Locale } from './i18n';

type Localized = Record<Locale,string>;
type Example = {resource:string;note:Localized;evidence:string};
type MemeEntry = {
  id:string; title:Localized; intro:Localized; origin:Localized;
  aliases:Record<Locale,string[]>;
  character?:string;
  artwork?:{asset:string;evidence:string;note:Localized};
  uses:(Example & {title:Localized})[];
  timeline:Example[];
};
const entries:MemeEntry[] = catalog;
export const memes = entries.map(entry => {
  const character = entry.character ? characters.find(character => character.id === entry.character) : undefined;
  if (entry.character && !character) throw new Error(`Unknown meme character ${entry.character}`);
  if (entry.artwork && !character?.assets.some(asset => asset.id === entry.artwork?.asset)) {
    throw new Error(`Unknown meme artwork ${entry.character}/${entry.artwork.asset}`);
  }
  const timeline = entry.timeline.map(item => ({...item,record:readingRecord(item.resource)}))
    .sort((a,b)=>(a.record.publicationDate??'9999').localeCompare(b.record.publicationDate??'9999'));
  return {
    ...entry, character, timeline,
    uses: entry.uses.map(item=>({...item,record:readingRecord(item.resource)})),
  };
});

export const memesByResource = new Map<string, typeof memes>();
for (const entry of memes) {
  for (const id of new Set([...entry.timeline,...entry.uses].map(item=>item.resource))) {
    memesByResource.set(id,[...(memesByResource.get(id)??[]),entry]);
  }
}
