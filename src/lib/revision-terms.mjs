import geminiAndClaude from '../../content/research/2026-12-25/fuh-gemini-claude-derivative-revisions.json' with { type: 'json' };
import chatgpt from '../../content/research/2026-12-26/fuh-chatgpt-v161-derivative-revisions.json' with { type: 'json' };
import { normalizeSearch } from './directory-search.mjs';

export const artworkRevisions = [...geminiAndClaude.revisions, ...chatgpt.revisions];

// The same terms expose the gallery link and select a small first-page response.
export function revisionTerms(revision, family, name) {
  return [...new Set([
    family, name, revision.version, revision.originalDesigner, revision.publisher,
    ...(revision.searchAliases ?? []),
    ...revision.portraits.flatMap(p => [p.label, name + ' ' + p.label]),
  ].map(normalizeSearch))];
}
