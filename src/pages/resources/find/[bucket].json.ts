import type { APIRoute } from 'astro';
import { lookupNames, resourceEvidence } from '../../../lib/resource-pages';
import { resourceBuckets } from '../../../lib/resource-search.mjs';

export async function getStaticPaths() {
  const {rows, keywords, revision} = await resourceEvidence();
  return resourceBuckets(rows, keywords, lookupNames, revision).map((data, bucket) => ({
    params: {bucket: String(bucket)}, props: {data},
  }));
}

export const GET: APIRoute = ({props}) => Response.json(props.data);
