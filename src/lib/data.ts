import characterData from '../../content/characters.json';
import entityData from '../../content/entities.json';
export const characters = characterData;
export const entities = entityData;
export const collected = characters.filter(c => c.downloadable);
export const entityName = (id: string) => entities.find(e => e.id === id)?.name ?? id;

// Keep names and the whole credit chain searchable in all three locales.
export function characterIdentity(c: typeof characters[number]) {
  return [...new Set([c.id, c.entity, entityName(c.entity), ...Object.values(c.name),
    c.author, ...c.attribution.map(a => a.name)])].join(' ');
}

export function characterKeywords(c: typeof characters[number]) {
  const family = entities.find(e => e.id === c.entity);
  return [characterIdentity(c), family?.provider, c.sourceTitle, c.source,
    ...new Set(Object.values(c.description))].filter(Boolean).join(' ');
}
