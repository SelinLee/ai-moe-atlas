import { rm } from 'node:fs/promises';
import { defineConfig } from 'astro/config';
import categoryArtwork from './content/category-preview-artwork.json' with { type: 'json' };

const pagesPackRevision = process.env.PUBLIC_ATLAS_PAGES_PACK_REVISION;
if (pagesPackRevision && !/^[a-f0-9]{40}$/.test(pagesPackRevision)) {
  throw new Error('PUBLIC_ATLAS_PAGES_PACK_REVISION must be a full Git commit SHA');
}

// Full-size inputs for directory cards are kept in Git for provenance.
// The built pages use the corresponding WebP previews and attribution links.
const archivedCoverInputs = categoryArtwork.assets.map(({ original }) => {
  if (!/^category-previews\/[a-z0-9-]+\/original\.(?:png|jpg|webp)$/.test(original.path)) {
    throw new Error(`Unexpected directory cover archive path: ${original.path}`);
  }
  return original.path;
});

export default defineConfig({
  site: 'https://selinlee.github.io',
  base: '/ai-moe-atlas',
  trailingSlash: 'always',
  output: 'static',
  integrations: [{
    name: 'exclude-archived-asset-inputs',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        await Promise.all([
          rm(new URL('models/deep-whale-maid/', dir), { recursive: true, force: true }),
          ...archivedCoverInputs.map(file => rm(new URL(file, dir), { force: true })),
          ...(pagesPackRevision ? [rm(new URL('packs/', dir), { recursive: true, force: true })] : []),
        ]);
      },
    },
  }],
});
