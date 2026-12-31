import { creatorGallery, pinnedCreatorGallery, recheckedCreatorGallery } from './creator-gallery.mjs';
import maiPost from '../../content/research/2026-12-13/fuh-mai-pixiv-github-comparison.json';
import maiFiles from '../../content/research/2026-11-27/fuh-mai-dual-forms-original.json';
import nemotronPost from '../../content/research/2026-12-13/fuh-nemotron-pixiv-github-comparison.json';
import nemotronFiles from '../../content/research/2026-11-27/fuh-nemotron-dual-forms-original.json';
import workbuddyPost from '../../content/research/2026-12-13/fuh-workbuddy-pixiv-github-comparison.json';
import workbuddyFiles from '../../content/research/2026-11-27/fuh-workbuddy-dual-forms-original.json';
import workbuddyCurrentFiles from '../../content/research/2026-12-30/fuh-workbuddy-v170-original.json';
import mossFiles from '../../content/research/2026-12-30/fuh-moss-v170-original.json';
import codexFiles from '../../content/research/2026-12-30/fuh-codex-v170-original.json';
import happyWanFiles from '../../content/research/2026-12-15/fuzhu-happywan-character-design-complete-artwork.json';
import mercuryFiles from '../../content/research/2026-12-15/fuh-mercury-original-complete-artwork.json';
import minicpmFiles from '../../content/research/2026-12-15/fuh-minicpm-original.json';
import nanbeigeFiles from '../../content/research/2026-12-15/fuh-nanbeige-original.json';
import ergoFiles from '../../content/research/2026-12-15/fuh-amazon-ergo-original.json';
import qoderFiles from '../../content/research/2026-12-15/fuzhu-qoder-character-design-complete-artwork.json';
import nanoBananaFiles from '../../content/research/2026-12-16/fuh-nano-banana-complete-original-set.json';
import klingFiles from '../../content/research/2026-12-17/fuh-kling-complete-original-set.json';
import hunyuanFiles from '../../content/research/2026-12-27/fuh-hunyuan-dual-forms-current-and-archived-gallery.json';
import lingFiles from '../../content/research/2026-12-30/fuh-ant-ling-v171-original.json';
import mimoFiles from '../../content/research/2026-12-30/fuh-mimo-v171-original.json';
import diandianFiles from '../../content/research/2026-12-30/fuh-diandian-v171-original.json';
import unisoundFiles from '../../content/research/2026-12-19/fuh-unisound-dual-forms-pinned-gallery.json';
import gemmaFiles from '../../content/research/2026-12-19/fuh-gemma-dual-forms-pinned-gallery.json';
import stepfunFiles from '../../content/research/2026-12-19/fuh-stepfun-dual-forms-pinned-gallery.json';
import longCatFiles from '../../content/research/2026-12-27/fuh-longcat-current-and-archived-gallery.json';
import aceMusicFiles from '../../content/research/2026-12-19/fuh-ace-music-pinned-gallery.json';
import fluxFiles from '../../content/research/2026-12-22/fuh-flux-original-character-design.json';
import hermesFiles from '../../content/research/2026-12-15/fuh-hermes-original.json';
import recheck from '../../content/research/2026-12-25/fuh-flux-hermes-gallery-file-recheck.json';
import cyberAngels from '../../content/research/2026-12-27/godmew-cyber-angels-character-review.json';
import seedFiles from '../../content/research/2026-12-27/fuh-bytedance-seed-v163-original.json';
import shizhiMuse from '../../content/research/2026-12-28/shizhi-muse-seven-archive-originals.json';
import senseNovaFiles from '../../content/research/2026-12-29/fuh-sensenova-v164-originals.json';
import magiFiles from '../../content/research/2026-12-31/fuh-magi-v172-originals.json';

type GalleryPage = {
  page: number; kind: string; variant: string | null; url: string;
  width: number; height: number; sha256: string;
};

const workbuddyEarlier: { pages: GalleryPage[] } = creatorGallery('workbuddy', workbuddyPost, workbuddyFiles);
const workbuddyCurrent = pinnedCreatorGallery('workbuddy', workbuddyCurrentFiles);
// Keep the published file anchors in Pixiv order across editions.
const workbuddyPages = workbuddyEarlier.pages.map(earlier => {
  const current = workbuddyCurrent.pages.find(page => page.kind === earlier.kind && page.variant === earlier.variant);
  if (!current) throw new Error('Missing current WorkBuddy artwork for page ' + earlier.page);
  return { ...current, page: earlier.page };
});

export const creatorGalleries = new Map<string, ReturnType<typeof creatorGallery> & { terms?: string; earlier?: GalleryPage[] }>([
  ['shizhi-muse', {
    source: 'archive',
    url: shizhiMuse.publication,
    terms: shizhiMuse.creatorPost,
    pages: shizhiMuse.files.map(({ document, image, label }, index) => ({
      url: document.url, width: image.width, height: image.height, sha256: image.sourceSha256,
      label, page: index + 1, kind: 'standard', variant: null,
    })),
  }],
  ['fuh-bytedance-seed', pinnedCreatorGallery('seed', seedFiles)],
  ['fuh-sensenova', pinnedCreatorGallery('sensenova', senseNovaFiles)],
  ['fuh-magi', pinnedCreatorGallery('magi', magiFiles)],
  ['godmew-cyber-angels-jipiti', {
    source: 'github',
    url: cyberAngels.publication,
    pages: cyberAngels.files.map((file, index) => ({ ...file, page: index + 1, kind: 'standard', variant: null })),
  }],
  ['fuh-flux', recheckedCreatorGallery('flux', fluxFiles, recheck.galleries.find(g => g.id === 'fuh-flux'))],
  ['fuh-hermes-olympian', recheckedCreatorGallery('hermes', hermesFiles, recheck.galleries.find(g => g.id === 'fuh-hermes-olympian'))],
  ['fuh-mai-dual-forms', creatorGallery('mai', maiPost, maiFiles)],
  ['fuh-nemotron-dual-forms', creatorGallery('nemotron', nemotronPost, nemotronFiles)],
  ['fuh-workbuddy-dual-forms', {
    ...workbuddyCurrent, pages: workbuddyPages,
    earlier: workbuddyEarlier.pages.filter((page, index) => page.sha256 !== workbuddyPages[index].sha256),
  }],
  ['fuh-moss', pinnedCreatorGallery('moss', mossFiles)],
  ['fuh-codex-mechanical-dragon', pinnedCreatorGallery('codex', codexFiles)],
  ['fuh-happywan-shadow-lantern', pinnedCreatorGallery('wan', happyWanFiles)],
  ['fuh-mercury-silver-racer', pinnedCreatorGallery('mercury', mercuryFiles)],
  ['fuh-minicpm-stargazer', pinnedCreatorGallery('minicpm', minicpmFiles)],
  ['fuh-nanbeige-ink-architect', pinnedCreatorGallery('nanbeige', nanbeigeFiles)],
  ['fuh-amazon-ergo-rail-conductor', pinnedCreatorGallery('ergo', ergoFiles)],
  ['fuh-qoder-cloud-messenger', pinnedCreatorGallery('qoder', qoderFiles)],
  ['fuh-nano-banana', pinnedCreatorGallery('nanobanana', nanoBananaFiles)],
  ['fuh-kling', pinnedCreatorGallery('kling', klingFiles)],
  ['fuh-hunyuan-dual-forms', pinnedCreatorGallery('hunyuan', hunyuanFiles)],
  ['fuh-ant-ling-dual-forms', pinnedCreatorGallery('ling', lingFiles)],
  ['fuh-mimo', pinnedCreatorGallery('mimo', mimoFiles, new Map(Object.entries(mimoFiles.artworkNames)))],
  ['fuh-dots-note', pinnedCreatorGallery('diandian', diandianFiles, new Map(Object.entries(diandianFiles.artworkNames)))],
  ['fuh-unisound-dual-forms', pinnedCreatorGallery('unisound', unisoundFiles)],
  ['fuh-gemma-dual-forms', pinnedCreatorGallery('gemma', gemmaFiles)],
  ['fuh-stepfun-dual-forms', pinnedCreatorGallery('step', stepfunFiles)],
  ['fuh-longcat', pinnedCreatorGallery('longcat', longCatFiles, new Map(Object.entries(longCatFiles.artworkNames)))],
  ['fuh-ace-music', pinnedCreatorGallery('acemusic', aceMusicFiles, new Map(Object.entries(aceMusicFiles.artworkNames)))],
]);
