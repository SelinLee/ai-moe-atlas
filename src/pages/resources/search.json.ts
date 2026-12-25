import type { APIRoute } from 'astro';
import { resourceEvidence } from '../../lib/resource-pages';

// Queries in all three languages use identical terms, including creator credits
// and aliases, so the browser can reuse this file after a language switch.
export const GET: APIRoute = async () => {
  const { revision, keywords } = await resourceEvidence();
  return Response.json({ revision, keywords });
};
