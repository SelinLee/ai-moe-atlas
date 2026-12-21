import registry from '../../../content/resources.json';
import songs from '../../../content/songs.json';
import { analyzeFanCatalog } from '../../lib/fan-analysis.mjs';

export function GET() {
  return Response.json(analyzeFanCatalog(registry, songs));
}
