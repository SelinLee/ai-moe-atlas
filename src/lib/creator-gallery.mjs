// The artist alternates the two designs in different orders across Pixiv posts.
function identify(filename) {
  const portrait = filename.match(/^([ab]) ([小中大])$/);
  if (portrait) {
    const size = { 小: 'small', 中: 'standard', 大: 'large' }[portrait[2]];
    return { kind: size, variant: portrait[1] === 'a' ? 'fantasy' : 'tech' };
  }
  const icon = filename.match(/^(Q版|头像) ([ab])$/);
  if (icon) return { kind: icon[1] === 'Q版' ? 'chibi' : 'avatar', variant: icon[2] === 'a' ? 'fantasy' : 'tech' };
  if (filename === '三视图 奇幻') return { kind: 'views', variant: 'fantasy' };
  if (filename === '三视图 科技') return { kind: 'views', variant: 'tech' };
  if (filename === '补充设定') return { kind: 'notes', variant: null };
  throw new Error('Unknown gallery artwork: ' + filename);
}

export function creatorGallery(name, post, archive) {
  const pinned = 'https://github.com/' + archive.repository + '/blob/' + archive.commit + '/';
  if (!/^[a-f0-9]{40}$/.test(archive.commit) || post.repository !== 'https://github.com/' + archive.repository ||
      post.url !== 'https://www.pixiv.net/artworks/' + post.artworkId || post.files.length !== 13) {
    throw new Error('Invalid gallery source: ' + name);
  }
  const originals = new Map(archive.files.map(file => [file.path, file]));
  const seen = new Set();
  const pages = post.files.map((item, i) => {
    const file = originals.get(item.matches);
    const basename = item.matches.split('/').at(-1);
    if (item.page !== i + 1 || !item.url.endsWith('/' + post.artworkId + '_p' + i + '.png') ||
        !item.matches.startsWith('角色/' + name + '/') || !basename.startsWith(name + ' ') || !basename.endsWith('.png') ||
        !file || file.sourceSha256 !== item.sourceSha256 || !/^[a-f0-9]{64}$/.test(item.sourceSha256) ||
        file.url !== pinned + file.path.split('/').map(encodeURIComponent).join('/')) {
      throw new Error('Unverified gallery page: ' + name + ' ' + item.page);
    }
    const design = identify(basename.slice(name.length + 1, -4));
    const key = design.kind + '/' + design.variant;
    if (seen.has(key)) throw new Error('Duplicate gallery design: ' + key);
    seen.add(key);
    return { ...design, page: item.page, url: file.url, width: item.width, height: item.height };
  });
  return { url: post.url, pages };
}
