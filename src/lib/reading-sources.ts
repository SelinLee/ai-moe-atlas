import type { Locale } from './i18n';
import { path, repo } from './paths';
import { resources, comicEntries, rigEntries, stickerEntries, type Resource } from './resources';

const readingRecords = new Map(resources.map(record => [record.id, record]));
export function readingRecord(id:string) {
  const row = readingRecords.get(id);
  if (!row) throw new Error(`Missing source record ${id}`);
  return row;
}

export function readingRecordUrl(lang:Locale, record:Resource) {
  const category = stickerEntries.has(record.id) ? 'stickers'
    : rigEntries.has(record.id) ? 'rigs'
    : comicEntries.has(record.id) ? 'comics' : record.category;
  return path(`${lang}/resources/?category=${category}#${record.id}`);
}

export function evidenceUrl(relativePath:string) {
  const revision = import.meta.env.PUBLIC_ATLAS_PAGES_PACK_REVISION || 'main';
  return `${repo}/blob/${revision}/${relativePath}`;
}
