import { createHash } from 'node:crypto';
import { checkQuickResults } from './quick-results-browser.mjs';
import { articleFiguresByPost, portraitFiles, portraitSubjects } from './portrait-sources-browser.mjs';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { allowsUse, hasApprovedAvatar, isCreatorDetail } from '../src/lib/usage-policy.mjs';
import assert from 'node:assert/strict';
const origin = process.env.ATLAS_TEST_URL ?? 'http://127.0.0.1:4322/ai-moe-atlas';
const reviews = JSON.parse(await readFile('content/reviews/artwork-uses.json', 'utf8'));
const signed = JSON.parse(await readFile('content/research/2026-12-26/signed-avatar-directory-review.json', 'utf8'));
const characters = JSON.parse(await readFile('content/characters.json', 'utf8'));
const contributors = JSON.parse(await readFile('content/community-contributors.json', 'utf8'));
const {records} = JSON.parse(await readFile('content/resources.json', 'utf8'));
const intakeDates = records.map(r => r.addedAt).filter(Boolean).sort().reverse();
const recentSources = new Set(records.filter(r => r.addedAt && r.addedAt >= intakeDates[Math.min(3, intakeDates.length - 1)]).map(r => r.url));
const collections = JSON.parse(await readFile('content/resource-collections.json', 'utf8'));
const emotes = JSON.parse(await readFile('public/generated/doodle-emotes-v1/manifest.json', 'utf8'));
const channels = JSON.parse(await readFile('content/project-video-channels.json', 'utf8'));
const covers = JSON.parse(await readFile('content/category-preview-artwork.json', 'utf8'));
const externalReviews = new Map(JSON.parse(await readFile('content/external-cover-reviews.json', 'utf8')).map(review => [review.target, review]));
const uploadEvidence = JSON.parse(await readFile('content/upload-cover-links.json', 'utf8'));
const coversByPublication = new Map([...uploadEvidence.covers, ...uploadEvidence.bilibiliFirstFrames, ...uploadEvidence.bilibiliPostImages, ...uploadEvidence.githubIssueImages, ...uploadEvidence.hatenaPostImages, ...uploadEvidence.noteCovers, ...uploadEvidence.githubCovers, ...uploadEvidence.projectExternalPreviews, ...uploadEvidence.steamCovers, ...uploadEvidence.youtubeCovers, ...uploadEvidence.appleMusicCovers, ...uploadEvidence.niconicoCovers, ...uploadEvidence.musicPageCovers, ...uploadEvidence.characterCovers].map(c => [c.publication, c.linkUrl ?? c.imageUrl]));
for (const link of uploadEvidence.linkedSourcePreviews) {
  coversByPublication.set(link.publication, coversByPublication.get(link.referencedPublication));
}
const browser = await chromium.launch({ channel:'chrome', headless:true });
try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  await page.addInitScript(() => {
    const value = sessionStorage.getItem('home-test-random');
    if (value === null) return;

    Math.random = () => Number(value);
    const observer = new MutationObserver(changes => {
      if (changes.some(change => change.removedNodes.length && change.addedNodes.length &&
        change.target.matches?.('[data-home-shelf="recent"] .feed-grid'))) {
        document.documentElement.dataset.homeTestDrawn = 'true';
        observer.disconnect();
      }
    });
    observer.observe(document, {childList:true, subtree:true});
  });
  const readShelves = () => page.locator('.home-channels section').evaluateAll(sections =>
    Object.fromEntries(sections.map(section => [section.dataset.homeShelf ?? section.id,
      [...section.querySelectorAll('.directory-entry')].map(a => a.href)])));
  async function readSpotlight(lang) {
    const slides = page.locator('.spotlight-slide');
    assert.equal(await slides.count(), 3);
    assert.equal(await page.locator('.spotlight-slide:visible').count(), 1);
    const cards = await slides.evaluateAll(items => items.map(item => ({
      record: item.querySelector('.spotlight-visual').href,
      creditLink: item.querySelector('.spotlight-credit').href,
      credit: item.querySelector('.spotlight-credit').textContent,
      source: item.querySelector('.spotlight-source').href,
      image: item.querySelector('img').src,
      name: item.querySelector('img').alt,
    })));
    const picks = cards.map(card => {
      const c = characters.find(c => card.record === `${origin}/${lang}/characters/${c.id}/`);
      assert.ok(c?.preview && allowsUse(reviews, c.id, 'featured'), card.record);
      assert.equal(card.creditLink, card.record);
      assert.equal(card.credit, c.attribution.map(a => a.name).join(' · '));
      assert.equal(card.source, c.source);
      assert.equal(card.image, `${origin}/${c.preview}`);
      assert.equal(card.name, c.name[lang]);
      return c;
    });
    for (const key of ['entity', 'source', 'author']) assert.equal(new Set(picks.map(c => c[key])).size, 3);
    return picks.map(c => c.entity);
  }
  const drawShelves = async seed => {
    await page.evaluate(value => sessionStorage.setItem('home-test-random', value), seed);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => document.documentElement.dataset.homeTestDrawn === 'true');
    return readShelves();
  };
  for (const lang of ['zh','en','ja']) {
    const root = `${origin}/${lang}`;
    await page.goto(root + '/');
    const home = await page.locator('[data-category-link]').evaluateAll(links => links.map(a => ({
      key:a.dataset.categoryLink, count:Number(a.querySelector('strong').textContent), href:a.href,
    })));
    assert.equal(await page.locator('.site-nav a').count(), 3);
    assert.equal(await page.locator('a[href*="/studio/"]').count(), 0);
    const community = page.locator('#contributors');
    assert.equal(await community.locator('h2').innerText(), {
      zh: '社区贡献者', en: 'Community contributors', ja: 'コミュニティ貢献者',
    }[lang]);
    assert.equal(await community.locator('li').count(), contributors.length);
    assert.equal(await page.locator('footer a[href$="/'+lang+'/#contributors"]').count(), 1);
    assert.equal(await community.locator('img').count(), 0);
    assert.equal(await community.locator('a[href$="/'+lang+'/contribute/"]').count(), 1);
    for (const { login, issue, characterId, contribution, title } of contributors) {
      const item = community.locator('li').filter({hasText: '@' + login});
      assert.ok(await item.locator('a[href="https://github.com/'+login+'"]').isVisible());
      const issueLink = item.locator('a[href="https://github.com/SelinLee/ai-moe-atlas/issues/'+issue+'"]');
      assert.ok(await issueLink.isVisible());
      assert.equal(await issueLink.getAttribute('title'), contribution[lang]);
      assert.equal(await item.locator('a[href$="/'+lang+'/characters/'+characterId+'/"]').innerText(), title[lang]);
    }
    const theme = page.locator('#theme-preference');
    const surface = () => page.locator('.site-header').evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(await theme.inputValue(), 'system');
    await page.emulateMedia({colorScheme:'light'});
    const light = await surface();
    await page.emulateMedia({colorScheme:'dark'});
    const dark = await surface();
    assert.notEqual(light, dark);
    await theme.selectOption('light');
    assert.equal(await surface(), light);
    const chartLinks = () => page.locator('.portal-chart ol a').evaluateAll(links => links.map(a => a.href));
    const firstDraw = await drawShelves('0');
    const firstSpotlight = await readSpotlight(lang);
    // A repeat of the exact same random sequence must still avoid the previous batch.
    await drawShelves('0');
    const nextSpotlight = await readSpotlight(lang);
    assert.equal(new Set([...firstSpotlight, ...nextSpotlight]).size, 6);
    const firstChart = await chartLinks();
    const secondDraw = await drawShelves('0.999999');
    assert.notDeepEqual(await readSpotlight(lang), firstSpotlight);
    assert.notDeepEqual(await chartLinks(), firstChart, 'Reload should draw a new animation chart sample');
    const samePicks = (left, right) => left.length === right.length && left.every(url => right.includes(url));
    let extraDraw;
    if (Object.entries(secondDraw).some(([shelf, links]) =>
      !['chibi', 'identities'].includes(shelf) && samePicks(links, firstDraw[shelf]))) {
      // Cross-shelf deduplication or author diversity can make two valid draws identical.
      extraDraw = await drawShelves('0.5');
    }
    await page.evaluate(() => sessionStorage.removeItem('home-test-random'));
    assert.deepEqual(Object.keys(secondDraw), ['recent', 'interactive', 'characters', 'animation', 'songs', 'comics',
      'stickers', 'rigs', 'personas', 'sources', 'references', 'chibi', 'identities']);
    for (const [key, links] of Object.entries(secondDraw)) {
      const redraw = extraDraw && !['chibi', 'identities'].includes(key) && samePicks(links, firstDraw[key])
        ? extraDraw[key] : links;
      assert.notDeepEqual(redraw, firstDraw[key], `Reload should vary ${key}`);
      if (key === 'chibi' || key === 'identities') assert.deepEqual(new Set(links), new Set(firstDraw[key]));
      else assert.equal(links.length, 4);
    }
    for (const draw of [firstDraw, secondDraw, extraDraw].filter(Boolean)) {
      const links = Object.values(draw).flat();
      assert.equal(new Set(links).size, links.length);
    }
    assert.equal(await page.locator('[data-recommendations], #picks-title').count(), 0);
    assert.equal(await theme.inputValue(), 'light');
    assert.equal(await surface(), light);
    await theme.selectOption('dark');
    await page.emulateMedia({colorScheme:'light'});
    assert.equal(await surface(), dark);
    const shelves = page.locator('.home-channels section');
    assert.equal(await page.locator('.atlas-archive, main [data-card]').count(), 0);
    for (const width of [320, 390, 800, 1440]) {
      await page.setViewportSize({width, height:844});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      for (const shelf of await shelves.all()) {
        await shelf.scrollIntoViewIfNeeded();
        const cards = shelf.locator('.directory-entry');
        assert.ok(await cards.count() >= 4);
        assert.ok(await cards.evaluateAll(links => links.every(a => a.protocol === 'https:' ||
          (a.origin === location.origin && a.pathname.endsWith('/emotes/') && a.hash))));
        const cols = await shelf.locator('.feed-grid').evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
        assert.equal(cols, width <= 790 ? 2 : 4);
      }
    }
    assert.equal(await page.locator('#identities .cover-resource').count(), 6);
    assert.equal(await page.locator('#chibi .cover-resource').count(), 7);
    await page.locator('#featured .directory-action').first().click();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => document.querySelector('#theme-preference')?.value === 'dark');
    assert.equal(await theme.inputValue(), 'dark');
    assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).colorScheme), 'dark');
    await page.goBack();
    await page.setViewportSize({width:390, height:844});
    const current = page.locator('.spotlight-slide:visible .spotlight-source');
    const first = await current.getAttribute('href');
    const counter = page.locator('.spotlight-controls b');
    assert.equal(await counter.innerText(), '1');
    await page.locator('[data-step="1"]').click();
    assert.notEqual(await current.getAttribute('href'), first);
    assert.equal(await counter.innerText(), '2');
    await page.locator('[data-step="-1"]').click();
    assert.equal(await current.getAttribute('href'), first);
    await page.locator('[data-step="-1"]').click();
    assert.equal(await counter.innerText(), '3');
    await page.locator('[data-step="1"]').click();
    assert.equal(await current.getAttribute('href'), first);
    await page.locator('.site-nav a[href$="/collection/"]').click();
    await page.waitForURL(root + '/collection/');
    await page.waitForFunction(() => document.querySelector('#theme-preference')?.value === 'dark');
    assert.equal(await theme.inputValue(), 'dark');
    await theme.selectOption('system');
    assert.equal(await surface(), light);
    const sidebar = page.locator('.directory-sidebar');
    const tab = key => sidebar.locator(`[data-scope="${key}"]`);
    const results = page.locator('.directory-list li');
    const box = page.locator('[name="q"]');
    const index = await (await page.request.get(root + '/collection/index.json')).json();
    await checkQuickResults(browser, root, index);
    const projectRows = index.filter(row => row.categories.includes('references'));
    const albums = projectRows.filter(row => row.href.includes('/emotes/#'));
    assert.deepEqual(albums.map(row => row.href.split('#')[1]).sort(), emotes.characters.map(c => c.id).sort());
    for (const {id, emotes: expressions} of emotes.characters) {
      const album = albums.find(row => row.href.endsWith('#'+id));
      assert.equal(album.sourceHref, album.href);
      assert.ok(expressions.every(e => album.keywords.includes(e.id)));
    }
    const posts = records.filter(r => r.awemeId && r.relations.some(link => link.role === 'publisher-profile' && channels.some(c => c.url === link.url)));
    for (const post of posts) {
      const matches = index.filter(row => row.sourceHref === post.url);
      assert.equal(matches.length, 1);
      assert.deepEqual(matches[0].categories, ['animation', 'references']);
    }
    for (const draw of [firstDraw, secondDraw]) {
      assert.ok(draw.references.some(url => posts.some(post => post.url === url)));
      assert.ok(draw.references.some(url => albums.some(row => new URL(row.href,root).href === url)));
    }
    for (const [shelf, links] of Object.entries(secondDraw)) {
      const category = ['chibi', 'identities'].includes(shelf) ? 'references' : shelf;
      const candidates = shelf === 'recent' ? recentSources :
        new Set(index.filter(row => category === 'references' ? row.categories.includes(category) : row.categories[0] === category)
          .map(row => new URL(row.sourceHref,root).href));
      assert.ok(links.every(source => candidates.has(source)), `Each card belongs in ${shelf}`);
      if (shelf === category && candidates.size > links.length && samePicks(links, firstDraw[shelf])) {
        assert.equal(extraDraw[shelf].length, links.length);
        assert.ok(extraDraw[shelf].every(source => candidates.has(source)), `Each card belongs in ${shelf}`);
        assert.ok(!samePicks(extraDraw[shelf], firstDraw[shelf]), `Reload draws other entries in ${shelf}`);
      }
    }
    const indexUrl = new URL(await page.locator('#directory-results').getAttribute('data-index'), root);
    assert.equal(indexUrl.searchParams.get('v'), createHash('sha256').update(JSON.stringify(index)).digest('hex').slice(0,16));
    for (const row of index) {
      const id = row.categories[0] === 'characters' ? row.href.split('/').filter(Boolean).at(-1) : null;
      const registered = coversByPublication.get(row.sourceHref)
        ?? (id === null ? articleFiguresByPost.get(row.sourceHref) : undefined);
      const subject = portraitSubjects.find(subject => subject.characterId === id);
      const binding = subject?.images.every(file => file.decision === 'link-only') && subject.images[0];
      const original = !registered && binding && portraitFiles.get(binding.key);
      const article = original?.articleOnly ? original.post + '#' + original.anchor : undefined;
      assert.equal(row.uploadCover, registered ?? article ?? (original ? original.source : undefined), row.href);
      if (original) {
        const source = original.anchor ? original.post + '#' + original.anchor : original.post;
        assert.equal(row.uploadCoverSource, article ? undefined : source, row.href);
        assert.equal(row.uploadCoverLabel, {zh:'出处配图',en:'Source artwork',ja:'出典の画像'}[lang]);
        assert.equal(row.image ?? row.avatarDetail ?? row.externalCover, undefined, row.href);
      }
    }
    assert.equal(index.filter(row => row.externalCover).length, externalReviews.size);
    for (const row of index) {
      const review = externalReviews.get(row.href.split('#')[1]);
      if (!review) assert.equal(row.externalCover, undefined);
      else {
        assert.equal(row.sourceHref, review.publication);
        assert.equal(row.image, undefined);
        assert.ok(row.externalCover.credit.includes(review.credit));
        assert.equal(row.externalCover.source, review.termsUrl);
        assert.equal(row.externalCover.src, row.uploadCover);
      }
    }
    assert.ok(index.some(row=>row.categories.includes('songs') && row.uploadCover));
    const artworkPage = await browser.newPage({ viewport:{width:390,height:844} });
    try {
      await artworkPage.goto(root + '/catalog/');
      // Upload covers remain external. A separate approved detail is the only
      // local image allowed on these source cards and character heroes.
      async function checkSourceArt(scope, row) {
        const id = new URL(row.href, root).pathname.split('/').filter(Boolean).at(-1);
        const review = reviews.find(r => r.characterId === id);
        const images = await scope.locator('img').evaluateAll(els => els.map(img =>
          [img.closest('[data-avatar-excerpt]')?.dataset.avatarExcerpt, img.src]));
        assert.deepEqual(images, hasApprovedAvatar(review)
          ? [[id, origin + '/' + review.avatarExcerpt.output.path]] : [], row.href);
      }
      const coverKinds = new Map();
      for (const cover of uploadEvidence.characterCovers) {
        const row = index.find(row => row.categories.includes('characters') && row.sourceHref === cover.publication);
        const card = artworkPage.locator('.character-card').filter({ has: artworkPage.locator(`h2 a[href="${row.href}"]`) });
        assert.equal(await card.locator('.upload-cover-link').getAttribute('href'), cover.imageUrl);
        assert.equal(await card.locator('.upload-cover-link').innerText(), row.uploadCoverLabel + ' ↗');
        await checkSourceArt(card, row);
        coverKinds.set(cover.kind, row);
      }
      for (const row of index.filter(row => row.categories[0] === 'characters' && row.uploadCover && !coversByPublication.has(row.sourceHref))) {
        const card = artworkPage.locator('.character-card').filter({ has: artworkPage.locator(`h2 a[href="${row.href}"]`) });
        assert.equal(await card.locator('.upload-cover-link').getAttribute('href'), row.uploadCover);
        if (row.uploadCoverSource) {
          assert.equal(await card.locator('.cover-source-link').getAttribute('href'), row.uploadCoverSource);
        } else {
          assert.equal(row.uploadCover, 'https://jinsan-blog.com/torisetsu/#toc6');
          assert.equal(await card.locator('.cover-source-link, a[href*="/wp-content/"]').count(), 0);
        }
        await checkSourceArt(card, row);
        coverKinds.set(row.uploadCoverSource ? 'from-creator-gallery' : 'article-only', row);
      }
      for (const row of coverKinds.values()) {
        await artworkPage.goto(new URL(row.href, root).href);
        const link = artworkPage.locator('.detail-hero .upload-cover-link');
        assert.equal(await link.getAttribute('href'), row.uploadCover);
        assert.equal(await link.getAttribute('target'), '_blank');
        await checkSourceArt(artworkPage.locator('.detail-hero'), row);
      }
    } finally {
      await artworkPage.close();
    }
    assert.deepEqual(await sidebar.locator('a').evaluateAll(links => links.map(a => a.dataset.scope)), ['', ...home.map(c => c.key)]);
    assert.equal(await results.count(),30);
    async function checkPreviews(rows) {
      const coverTargets = rows.slice(0,30).map(row=>row.uploadCover).filter(Boolean);
      assert.deepEqual(await results.locator('.upload-cover-link:visible').evaluateAll(links=>links.map(a=>a.href)), coverTargets);
      assert.equal(await results.locator('img[src*="hdslb.com"]').count(),0);
      const expected = rows.slice(0,30).map(row=>row.image ?? row.avatarDetail).filter(Boolean)
        .map(art=>[art.src,art.credit,art.source]);
      const cards = page.locator('.directory-card[data-picture]');
      assert.deepEqual(await cards.evaluateAll(items=>items.map(item=>[
        item.querySelector('img').getAttribute('src'), item.querySelector('.directory-credit').textContent,
        item.querySelector('.directory-credit').getAttribute('href'),
      ])),expected);
      const defaults = page.locator('.directory-list .directory-card:not([data-picture])');
      assert.equal(await defaults.count(), Math.min(30, rows.length) - expected.length);
      const expectedFallbacks = rows.slice(0,30).filter(row => !row.image && !row.avatarDetail);
      const fallbacks = await defaults.evaluateAll(cards => cards.map(card => ({
        graphic: card.querySelector('.cover-prop').getAttribute('src'),
        mascot: card.querySelector('.cover-mascot')?.getAttribute('src'),
        credit: card.querySelector('.directory-cover-credit').hidden ? null : card.querySelector('.directory-cover-credit').getAttribute('href'),
        labelHidden: card.querySelector('.cover-default').hidden,
        linked: card.hasAttribute('data-linked-cover'),
      })));
      for (const [i, item] of fallbacks.entries()) {
        assert.match(item.graphic, /\/cover-graphics\/[a-z]+\.webp$/);
        assert.equal(item.linked, Boolean(expectedFallbacks[i].uploadCover));
        assert.equal(item.labelHidden, item.linked);
        if (item.linked) {
          assert.equal(item.mascot, undefined);
          assert.equal(item.credit, null);
        } else {
          assert.match(item.mascot, /\/cover-graphics\/whale-maid\.webp$/);
          assert.ok(item.credit.endsWith('/chibi/#deepseek'));
        }
      }
    }
    await checkPreviews(index);
    assert.ok(await results.first().locator('img').evaluate(async image => {
      await image.decode();
      return image.naturalWidth > 0 && getComputedStyle(image).objectFit === 'contain';
    }));
    for (const row of index.filter(row=>row.categories.includes('characters') && row.image)) {
      const id = row.href.split('/').at(-2);
      assert.ok(allowsUse(reviews,id,'featured'),id);
    }
    const signedRows = index.filter(row=>row.avatarDetail);
    const creatorDetails = reviews.filter(isCreatorDetail);
    const galleryDetails = reviews.filter(row=>row.avatarExcerpt?.basis === 'creator-gallery-license');
    for (const {characterId, avatarExcerpt} of galleryDetails) {
      const rows = signedRows.filter(row=>row.avatarDetail.characterId === characterId);
      assert.equal(rows.length, 2);
      assert(rows.some(row=>row.href.endsWith('/characters/' + characterId + '/')));
      assert(rows.some(row=>row.href.endsWith('#' + characterId + '-original')));
      for (const row of rows) {
        assert(!row.image && !row.externalCover && !row.action?.download);
        assert(row.avatarDetail.credit.includes('@甶丶 · CC BY-NC-SA 4.0'));
        assert.equal(row.avatarDetail.src, new URL(origin + '/' + avatarExcerpt.output.path).pathname);
      }
    }
    assert.equal(signedRows.length, 2 * (signed.bindings.length + galleryDetails.length) + creatorDetails.length);
    for (const {characterId, avatarExcerpt} of creatorDetails) {
      const matches = signedRows.filter(row => row.avatarDetail.characterId === characterId);
      assert.equal(matches.length, 1);
      const [row] = matches;
      assert(row.href.endsWith('/characters/' + characterId + '/'));
      assert.equal(row.avatarDetail.src, new URL(origin + '/' + avatarExcerpt.output.path).pathname);
      assert.equal(row.avatarDetail.source, new URL(root + '/characters/' + characterId + '/#avatar-detail').pathname + '#avatar-detail');
      assert(row.avatarDetail.credit.includes(characterId === 'makita-namazu' ? '牧田 (@NKBR990)' : '@ZipZipPipe'));
      assert.doesNotMatch(row.avatarDetail.credit, /CC BY/);
      assert(!row.image && !row.action?.download);
    }
    for (const binding of signed.bindings) {
      const id = binding.characterId;
      const review = reviews.find(r => r.characterId === id);
      assert.ok(hasApprovedAvatar(review));
      const matches = signedRows.filter(row=>row.avatarDetail.characterId===id);
      assert.equal(matches.length,2);
      assert.ok(matches.some(r=>r.href.endsWith('/characters/'+id+'/') && r.sourceHref===binding.characterSource));
      assert.ok(matches.some(r=>r.href.endsWith('#'+binding.resource) && r.sourceHref===binding.resourceSource));
      for (const row of matches) {
        assert.equal(row.image,undefined);
        assert.equal(row.externalCover,undefined);
        assert.equal(row.avatarDetail.src, new URL(origin + '/' + review.avatarExcerpt.output.path).pathname);
        assert.equal(row.avatarDetail.source, new URL(root + '/characters/' + id + '/#avatar-detail').pathname + '#avatar-detail');
        assert.ok(row.avatarDetail.credit.includes('@甶丶 · CC BY-NC-SA 4.0'));
        assert.ok(row.uploadCover);
      }
    }
    assert.equal(index.find(row=>row.href.endsWith('#persona-deepseek-zexuan-qq')).image, undefined);
    assert.equal(index.find(row=>row.href.endsWith('/songs/#humans-are-cats')).image, undefined);
    for (const {target,preview,terms} of covers.assets) {
      const row = index.find(row => row.href.endsWith('#'+target));
      assert.ok(row?.image?.src.endsWith('/'+preview.path),target);
      assert.equal(row.image.source,terms,target);
      const dimensions = await page.evaluate(async src => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      },row.image.src);
      assert.deepEqual(dimensions,[preview.width,preview.height],target);
    }
    for (const {target,asset,character,referenceEvidence,assetId} of [...covers.linkedCovers, ...covers.matchedCovers]) {
      const row = index.find(row => row.href.endsWith('#'+target));
      assert.ok(row?.image?.src.includes(asset ? '/category-previews/'+asset+'/' : '/collected/'+character+'/'),target);
      if (assetId) assert.ok(row.image.src.endsWith('/'+assetId+'/preview.webp'),target);
      if (referenceEvidence || assetId) {
        const label = {zh:'出处配图',en:'Source artwork',ja:'出典の画像'}[lang];
        assert.ok(row.image.credit.startsWith(label+' · '),target);
        assert.ok(row.image.source.endsWith(`/characters/${character}/`),target);
      }
    }
    assert.ok(index.find(row=>row.href.endsWith('#lukamaga-tamagent')).image.src.includes('/tamagent-byte/'));
    assert.ok(index.find(row=>row.href.endsWith('#pitter-gpt-reasoning-desktop-pet')).image.src.includes('/pitter-gpt-high/'));
    assert.ok(index.find(row=>row.href.endsWith('#qinv-gemini-pro-pixiv-source')).image.src.includes('/qinv-gemini-pro/'));
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({width, height:844});
      const left = await sidebar.boundingBox(), right = await page.locator('#directory-results').boundingBox();
      assert.ok(left.x + left.width <= right.x && Math.abs(left.y-right.y)<2, `Side-by-side at ${width}px`);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth + 1), false);
    }
    await page.setViewportSize({width:390, height:844});
    await page.locator('#directory-more').click();
    await results.nth(59).waitFor();
    assert.deepEqual(await results.locator('.directory-entry').evaluateAll(nodes => nodes.map(a => a.href)),
      index.slice(0, 60).map(row => new URL(row.sourceHref, root).href));
    await page.evaluate(()=>window.directoryDocument=document);
    for (const {key, count, href} of home) {
      assert.equal(index.filter(row => row.categories.includes(key)).length, count, key);
      await tab(key).click();
      await results.first().waitFor();
      assert.equal(await results.count(), Math.min(count, 30));
      await checkPreviews(index.filter(row=>row.categories.includes(key)));
      assert.equal(await tab(key).getAttribute('aria-current'), 'true');
      assert.equal(new URL(href).searchParams.get('category'), key);
      assert.equal(new URL(href).pathname, new URL(root + '/collection/').pathname);
      const primaryLinks = await results.locator('.directory-entry').evaluateAll(links => links.map(a => a.href));
      assert.deepEqual(primaryLinks, index.filter(row => row.categories.includes(key)).slice(0,30).map(row => new URL(row.sourceHref,root).href));
      assert.equal(Number.parseInt(await page.locator('#directory-results [role=status]').innerText()), count);
      if (key === 'comics') {
        const comicRows = index.filter(row => row.categories.includes('comics'));
        assert.deepEqual(comicRows.map(row => row.href.split('#').at(-1)), collections.comics.map(row => row.id));
        assert.equal(comicRows.find(row => row.href.endsWith('#ai-girls-upload-43-original')).mediaLabel,
          {zh:'投稿顺序 43 · 第 39 话',en:'Upload 43 · Episode 39',ja:'投稿順 43 · 第39話'}[lang]);
        assert.equal(comicRows.find(row => row.href.endsWith('#ai-girls-upload-38-original')).mediaLabel,
          {zh:'投稿顺序 38',en:'Upload 38',ja:'投稿順 38'}[lang]);
        assert.equal(comicRows.find(row => row.href.endsWith('#ferrocyanide-whale-child-comic')).mediaLabel, undefined);
        const more = page.locator('#directory-more');
        for (let shown = await results.count(); shown < comicRows.length; shown = await results.count()) {
          await more.click();
          await results.nth(shown).waitFor();
          assert.ok(await results.count() > shown);
        }
        assert.equal(await results.count(), comicRows.length);
        assert.deepEqual(await results.locator('.directory-entry').evaluateAll(nodes => nodes.map(a => a.href)), comicRows.map(row => row.sourceHref));
      }

    }
    await tab('animation').click();
    await page.locator('#directory-chart').click();
    const ordered = index.filter(row => row.ranking).sort((a,b) => a.ranking.place - b.ranking.place);
    await page.waitForFunction(() => document.querySelector('#directory-title').textContent === document.querySelector('#directory-results').dataset.chart);
    await results.first().waitFor();
    assert.deepEqual(await results.locator('.directory-entry').evaluateAll(links => links.map(a => a.href)), ordered.slice(0,30).map(row=>row.sourceHref));
    assert.equal(await results.first().locator('time').getAttribute('datetime'), ordered[0].ranking.observedAt);
    assert.equal(new URL(page.url()).searchParams.get('sort'),'likes');
    await tab('songs').click();
    assert.equal(new URL(page.url()).searchParams.has('sort'),false);
    assert.ok(await page.evaluate(()=>window.directoryDocument===document));
    await box.fill('ＺＣｏｄｅ');
    await tab('personas').click();
    await results.locator('a[href$="#persona-glm-zcode"]').waitFor();
    assert.equal(await results.locator('a[download]').count(), 0);
    assert.equal(new URL(await page.locator('#directory-category-page').getAttribute('href'), page.url()).searchParams.get('q'), 'ＺＣｏｄｅ');
    const alternate = await page.locator('.language-switch a').first().getAttribute('href');
    assert.equal(new URL(alternate, page.url()).searchParams.get('q'), 'ＺＣｏｄｅ');
    await tab('songs').click();
    await page.goBack();
    await results.locator('a[href$="#persona-glm-zcode"]').waitFor();
    assert.equal(await tab('personas').getAttribute('aria-current'),'true');
    await page.reload({waitUntil:'domcontentloaded'});
    await results.locator('a[href$="#persona-glm-zcode"]').waitFor();
    await page.locator('#directory-clear').click();
    assert.equal(new URL(page.url()).searchParams.get('category'),'personas');
    assert.equal(await box.inputValue(),'');
    await box.fill('atlas-no-such-item-9999');
    await box.press('Enter');
    await page.waitForFunction(() => document.querySelector('#directory-results [role=status]').textContent === document.querySelector('#directory-results').dataset.empty);
    assert.equal(await results.count(), 0);
    assert.ok(await sidebar.isVisible());
    await page.goto(root + '/');
    await box.fill('shangshan');
    await box.press('Enter');
    const whale = results.filter({has:page.locator('a[href$="/characters/shangshan-whale/"]')});
    await whale.first().waitFor();
    assert.equal(await whale.first().locator('.directory-entry').getAttribute('href'), 'https://www.bilibili.com/opus/1231977657712771073');
    assert.equal(await results.locator('a[download]').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth + 1), false);
    for (const [query, hash] of [['',''], ['?asset=deep-whale-maid&pose=sleepy','#deep-whale-maid--sleepy'], ['?asset=unknown','']]) {
      await page.goto(root + '/studio/' + query, {waitUntil:'commit'});
      await page.waitForURL(root + '/assets/' + hash);
      if (hash) assert.equal(await page.locator(hash + ' a[download]').count(),1);
    }
  }
  const coverPage = await browser.newPage();
  const directory = origin + '/zh/collection/';
  const rows = await (await coverPage.request.get(directory + 'index.json')).json();
  const external = rows.find(row => row.href.endsWith('#octane-maodie-codex-pet'));
  let fail = false;
  await coverPage.route(external.externalCover.src, async route => {
    assert.equal(route.request().headers().referer, undefined);
    if (fail) await route.abort();
    else await route.fulfill({ path: 'public/cover-graphics/desktop.webp' });
  });
  const route = directory + '?q=octane-maodie-codex-pet';
  await coverPage.goto(route);
  const card = coverPage.locator('.directory-list .directory-card').filter({has:coverPage.locator(`a[href="${external.sourceHref}"]`)});
  await card.locator('.cover-resource').scrollIntoViewIfNeeded();
  await card.locator('.directory-credit').waitFor();
  assert.equal(await card.getAttribute('data-external-cover-loaded'), '');
  assert.equal(await card.locator('.cover-scene').isVisible(), false);
  assert.equal(await card.locator('.directory-credit').getAttribute('href'), external.externalCover.source);
  fail = true;
  await coverPage.reload();
  await card.waitFor();
  await card.scrollIntoViewIfNeeded();
  await card.locator('.cover-resource').waitFor({state:'detached'});
  assert.equal(await card.locator('.cover-scene').isVisible(), true);
  assert.equal(await card.locator('.directory-credit').isVisible(), false);
  assert.equal(await card.locator('.upload-cover-link').getAttribute('href'), external.uploadCover);
  await coverPage.close();
  const root = origin + '/zh/collection/';
  await page.goto(root);
  const indexUrl = new URL(await page.locator('#directory-results').getAttribute('data-index'), root).href;
  let count = 0;
  let release;
  const gate = new Promise(resolve => {release = resolve;});
  await page.route(indexUrl, async route => {
    count++;
    if (count === 1) return route.fulfill({status:503, body:''});
    await gate;
    await route.continue();
  });
  await page.locator('[name="q"]').fill('a');
  await page.locator('[data-scope="personas"]').click();
  await page.locator('#directory-retry').click();
  await page.locator('[data-scope="songs"]').click();
  release();
  await page.locator('.directory-list a[href*="/songs/#"]').first().waitFor();
  assert.equal(count,2);
  assert.equal(await page.locator('.directory-list a[href*="category=personas"]').count(),0);
  await page.unroute(indexUrl);
  await checkBrowsePages(browser, root, rows);
  console.log('All locales passed directory, download and legacy link checks.');
} finally {
  await browser.close();
}

async function checkBrowsePages(browser, root, rows) {
  const page = await browser.newPage({viewport:{width:390, height:844}});
  const expected = rows.filter(row => row.ranking).sort((a,b) => a.ranking.place - b.ranking.place);
  const links = page.locator('.directory-list .directory-entry');
  const retry = page.locator('#directory-retry');
  const more = page.locator('#directory-more');
  const sources = () => links.evaluateAll(nodes => nodes.map(a => a.href));
  const requests = [], errors = [];
  page.on('request', r => { if (r.resourceType() === 'fetch') requests.push(r.url()); });
  page.on('pageerror', e => errors.push(e.message));
  try {
    const batch = page.waitForResponse('**/collection/browse/ranked-0.json*');
    await page.goto(root + '?category=animation&sort=likes');
    assert.ok((await (await batch).body()).length < 64 * 1024);
    await links.nth(29).waitFor();
    assert.equal(requests.length, 1);
    assert.deepEqual(await sources(), expected.slice(0, 30).map(row => row.sourceHref));
    await page.route('**/collection/browse/ranked-1.json*', r => r.fulfill({status:503, body:''}), {times:1});
    await more.click();
    await retry.waitFor();
    assert.deepEqual(await sources(), expected.slice(0, 30).map(row => row.sourceHref));
    await retry.click();
    await links.nth(59).waitFor();
    assert.deepEqual(await sources(), expected.slice(0, 60).map(row => row.sourceHref));
    await page.route('**/collection/browse/characters-0.json*', r => r.fulfill({json:{revision:'old'}}), {times:1});
    await page.click('[data-scope="characters"]');
    await retry.waitFor();
    assert.equal(await links.count(), 0);
    await retry.click();
    await links.nth(29).waitFor();
    assert.deepEqual(await sources(), rows.filter(row=>row.categories.includes('characters')).slice(0,30).map(row=>row.sourceHref));

    // The user can change tabs before a previous page has arrived.
    let release;
    const gate = new Promise(resolve => {release = resolve;});
    const delayed = '**/collection/browse/characters-1.json*';
    await page.route(delayed, async route => { await gate; await route.continue(); }, {times:1});
    const started = page.waitForRequest(delayed);
    await more.click();
    await started;
    await page.click('[data-scope="songs"]');
    await page.locator('.directory-list a[href*="/songs/#"]').first().waitFor();
    const songs = await sources();
    const done = page.waitForResponse(delayed);
    release();
    await (await done).finished();
    await page.waitForLoadState('networkidle');
    assert.deepEqual(await sources(), songs);
    assert.ok(requests.every(url => url.includes('/collection/browse/')));
    assert.deepEqual(errors, []);
    console.log('Small category pages, retry, revision checks and rapid tab changes passed.');
  } finally { await page.close(); }
}
