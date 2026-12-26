import { path, repo } from './paths';

export const pagesPackRevision = import.meta.env.PUBLIC_ATLAS_PAGES_PACK_REVISION;
const repositoryPath = new URL(repo).pathname;

export function packDownload(id: string) {
  const file = `packs/${id}.zip`;
  return pagesPackRevision
    ? `https://raw.githubusercontent.com${repositoryPath}/${pagesPackRevision}/public/${file}`
    : path(file);
}

// Resolve historical links in source records the same way as the pack buttons.
export function relatedDownload(link: {role:string; url:string}) {
  if (link.role !== 'atlas-reviewed-originals') return link.url;
  const match = /^https:\/\/selinlee\.github\.io\/ai-moe-atlas\/packs\/([a-z0-9-]+)\.zip$/.exec(link.url);
  return match ? packDownload(match[1]) : link.url;
}
