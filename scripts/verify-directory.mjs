import { verifyDirectory } from './lib/verify-directory.mjs';
import { verifyQuickResults } from './lib/verify-quick-results.mjs';
import { quickTerms } from '../src/lib/quick-results.mjs';
import entities from '../content/entities.json' with { type: 'json' };
import characters from '../content/characters.json' with { type: 'json' };

const terms = quickTerms(entities, characters);
for (const lang of ['zh', 'en', 'ja']) {
  const directory = 'dist/' + lang + '/collection';
  const { records, pages, scopes } = await verifyDirectory(directory);
  console.log(`Verified ${lang} directory: ${records} records, ${pages} pages, ${scopes} views.`);
  const { count, maxBytes } = await verifyQuickResults(directory, terms);
  console.log(`Verified ${lang} search: ${count} queries, largest response ${maxBytes} bytes.`);
}
