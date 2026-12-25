import { verifyDirectory } from './lib/verify-directory.mjs';

for (const lang of ['zh', 'en', 'ja']) {
  const { records, pages, scopes } = await verifyDirectory('dist/' + lang + '/collection');
  console.log(`Verified ${lang} directory: ${records} records, ${pages} pages, ${scopes} views.`);
}
