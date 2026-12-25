import characterData from '../../content/characters.json';
import entityData from '../../content/entities.json';
export const characters = characterData;
export const entities = entityData;
export const collected = characters.filter(c => c.downloadable);
export const entityName = (id: string) => entities.find(e => e.id === id)?.name ?? id;

// Keep names, credits and aliases searchable in all locales.
export function characterKeywords(c: typeof characters[number]) {
  const family = entities.find(e => e.id === c.entity);
  return [...new Set([
    c.id, c.entity, family?.name, family?.provider, ...Object.values(c.name),
    c.author, ...c.attribution.map(a => a.name), c.sourceTitle, c.source,
    ...Object.values(c.description),
  ].filter(Boolean))].join(' ');
}
