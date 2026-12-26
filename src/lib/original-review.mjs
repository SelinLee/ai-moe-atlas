// File and evidence links always resolve against the publisher's own revision.
// An artwork license is descriptive. It never enables previews or downloads.
const encode = path => path.split('/').map(encodeURIComponent).join('/');
export const blobUrl = (source, path) =>
  'https://github.com/' + source.repository + '/blob/' + source.commit + '/' + encode(path);
export const linesUrl = (source, path, lines) => blobUrl(source, path) + '?plain=1#' + lines;

export function originalUrl(source, file) {
  return 'https://raw.githubusercontent.com/' + source.repository + '/' + source.commit + '/' +
    encode(file.path) + (file.rawQuery ? '?raw=true' : '');
}

// Older links (and, for two galleries, Pixiv page order) are stable bookmarks.
// A review applies to the exact artwork, not just a matching filename.
export function matchOriginals(family, gallery) {
  const current = family.editions.find(e => e.id === 'current');
  if (!current || !gallery || current.files.length !== gallery.pages.length) {
    throw new Error('Incomplete original review for ' + family.characterId);
  }
  for (const [i, file] of current.files.entries()) {
    const page = gallery.pages[i];
    if (file.page !== i + 1 || file.page !== page.page || file.sha256 !== page.sha256 ||
        file.width !== page.width || file.height !== page.height ||
        file.kind !== page.kind || file.variant !== page.variant ||
        !decodeURIComponent(page.url).endsWith('/' + file.path)) {
      throw new Error('Artwork or page order changed: ' + family.characterId + ' #' + (i + 1));
    }
  }
}
