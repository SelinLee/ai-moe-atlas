import source from '../../content/research/2026-12-25/fuh-gemini-claude-derivative-revisions.json' with { type: 'json' };
import { normalizeSearch } from './directory-search.mjs';

export const artworkRevisions = source.revisions;

// The same terms expose the gallery link and select a small first-page response.
export function revisionTerms(revision, family, name) {
  return [...new Set([
    family, name, revision.version, revision.originalDesigner, revision.publisher,
    ...revision.portraits.flatMap(p => [p.label, name + ' ' + p.label]),
  ].map(normalizeSearch))];
}
