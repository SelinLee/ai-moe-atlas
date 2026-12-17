import { creatorGallery, pinnedCreatorGallery } from './creator-gallery.mjs';
import maiPost from '../../content/research/2026-12-13/fuh-mai-pixiv-github-comparison.json';
import maiFiles from '../../content/research/2026-11-27/fuh-mai-dual-forms-original.json';
import nemotronPost from '../../content/research/2026-12-13/fuh-nemotron-pixiv-github-comparison.json';
import nemotronFiles from '../../content/research/2026-11-27/fuh-nemotron-dual-forms-original.json';
import workbuddyPost from '../../content/research/2026-12-13/fuh-workbuddy-pixiv-github-comparison.json';
import workbuddyFiles from '../../content/research/2026-11-27/fuh-workbuddy-dual-forms-original.json';
import happyWanFiles from '../../content/research/2026-12-15/fuzhu-happywan-character-design-complete-artwork.json';
import mercuryFiles from '../../content/research/2026-12-15/fuh-mercury-original-complete-artwork.json';
import minicpmFiles from '../../content/research/2026-12-15/fuh-minicpm-original.json';
import nanbeigeFiles from '../../content/research/2026-12-15/fuh-nanbeige-original.json';
import ergoFiles from '../../content/research/2026-12-15/fuh-amazon-ergo-original.json';
import qoderFiles from '../../content/research/2026-12-15/fuzhu-qoder-character-design-complete-artwork.json';
import nanoBananaFiles from '../../content/research/2026-12-16/fuh-nano-banana-complete-original-set.json';
import klingFiles from '../../content/research/2026-12-17/fuh-kling-complete-original-set.json';

export const creatorGalleries = new Map([
  ['fuh-mai-dual-forms', creatorGallery('mai', maiPost, maiFiles)],
  ['fuh-nemotron-dual-forms', creatorGallery('nemotron', nemotronPost, nemotronFiles)],
  ['fuh-workbuddy-dual-forms', creatorGallery('workbuddy', workbuddyPost, workbuddyFiles)],
  ['fuh-happywan-shadow-lantern', pinnedCreatorGallery('wan', happyWanFiles)],
  ['fuh-mercury-silver-racer', pinnedCreatorGallery('mercury', mercuryFiles)],
  ['fuh-minicpm-stargazer', pinnedCreatorGallery('minicpm', minicpmFiles)],
  ['fuh-nanbeige-ink-architect', pinnedCreatorGallery('nanbeige', nanbeigeFiles)],
  ['fuh-amazon-ergo-rail-conductor', pinnedCreatorGallery('ergo', ergoFiles)],
  ['fuh-qoder-cloud-messenger', pinnedCreatorGallery('qoder', qoderFiles)],
  ['fuh-nano-banana', pinnedCreatorGallery('nanobanana', nanoBananaFiles)],
  ['fuh-kling', pinnedCreatorGallery('kling', klingFiles)],
]);
