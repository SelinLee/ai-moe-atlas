import { creatorGallery } from './creator-gallery.mjs';
import maiPost from '../../content/research/2026-12-13/fuh-mai-pixiv-github-comparison.json';
import maiFiles from '../../content/research/2026-11-27/fuh-mai-dual-forms-original.json';
import nemotronPost from '../../content/research/2026-12-13/fuh-nemotron-pixiv-github-comparison.json';
import nemotronFiles from '../../content/research/2026-11-27/fuh-nemotron-dual-forms-original.json';
import workbuddyPost from '../../content/research/2026-12-13/fuh-workbuddy-pixiv-github-comparison.json';
import workbuddyFiles from '../../content/research/2026-11-27/fuh-workbuddy-dual-forms-original.json';

export const creatorGalleries = new Map([
  ['fuh-mai-dual-forms', creatorGallery('mai', maiPost, maiFiles)],
  ['fuh-nemotron-dual-forms', creatorGallery('nemotron', nemotronPost, nemotronFiles)],
  ['fuh-workbuddy-dual-forms', creatorGallery('workbuddy', workbuddyPost, workbuddyFiles)],
]);
