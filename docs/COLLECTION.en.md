# Collection manual

Add batch notes, corrections, source checks and open items to the [collection and review log](UPDATES.en.md) by category. After updating [featured links](../content/readme-picks.json), counts, rankings or [community contributors](../content/community-contributors.json), run `node scripts/update-readme-rankings.mjs` to refresh all three READMEs, their graphics and contributor credits. Retain artist credits and permissions. Contributor listings acknowledge submissions only.

## Long-term project goals

Start each batch with covers, original publications and work-specific permissions for existing entries. Check the likes due for review, then add new material. Start with GitHub category picks, popular works and series links. If a post is restricted, check other releases by the same creator, keep the earlier record and credit any archive image separately. Record which gaps were closed and which AI families gained a usable representative in each batch.

1. **Complete existing entries.** Seek creator-published high-resolution originals, front/side/back sheets and covers. Verify the original artist, credits and permissions for each work. Aim for one displayable representative per AI family. The [family index](https://selinlee.github.io/ai-moe-atlas/en/models/) tracks pending candidates separately.
2. **Expand the collection.** Seek stickers, character personality prompts, rigged models, original designs, comics, songs and international works. Discover new personifications and notable fan works. Distinguish static bases from rigged models and generated adaptations from creator originals.
3. **Connect search results to their sources.** Link characters, creators, originals and fan works. Deduplicate by platform ID and original URL, compare files by hash and retain distinct versions and their credits. Track restricted, unavailable and unverified sources separately. Keep the last verified evidence.
4. **Refresh charts when due.** Use `--plan` to check the schedule each batch and `--due` to refresh eligible entries. Verify official cumulative likes on intake. Keep the last valid observation and record any failed check. Rank by cumulative likes. Bilibili ties use the newer publication date, then the BV ID. Each README shows the top ten. The site provides the [full chart](https://selinlee.github.io/ai-moe-atlas/en/resources/?category=animation), timestamps and snapshots. Keep submissions without comparable observations separate.
5. **Verify each release.** Update Chinese, English and Japanese together. Check sources, permissions, collection dates, original SHA-256 hashes and processing history. Run `npm test`, `npm run build` and regression tests in an isolated headless Google Chrome session before publishing. Verify the deployed commit, check affected live pages, rankings and downloads, and record additions, corrections and open issues.

## Family and resource checks

[Credited avatar details](BASELINES.en.md#avatar-details) have separate reviews as of December 26, 2026. Full images and packs retain their own decisions. Preserve the repository layout in private storage. Run `node scripts/build-avatar-excerpts.mjs <originals>` to verify native image and signature hashes. An optional second argument exports to a new directory.

Verify ZipZipPipe’s details separately. Keep originals in a private folder named by each file’s `key` with a `.png` or `.jpg` extension. Run `node scripts/build-creator-details.mjs <private-originals> [new-directory]` to verify the source, native region and typeset credit. The optional directory must be new. The general statement does not clear full images, packs or another artist’s work. [Per-image evidence](../content/research/2026-12-26/family-portraits.json)

Only individually reviewed files qualify. For [DALL·E 3](../content/sources/perquirius-dalle3-self-portrait.json), compare the upload, pinned revision and file information on Commons. For [GPT-OSS 120B](../content/sources/museum-gpt-oss-120b.json), accept only line 91 of the pinned commit. Retain the exact UTF-8 SVG reply, including comments. Render the original canvas in isolated headless Chrome with scripts and network access disabled. Fit the preview to size and embed only raster images.

Since December 25, 2026, the [family index](https://selinlee.github.io/ai-moe-atlas/en/models/) distinguishes archived originals from creator links. See the [coverage notes](BASELINES.en.md). In an isolated headless Chrome session, run `npm run test:families` to check turnaround targets, original dimensions, SHA-256 digests and link-only records.

[Category browsing](https://selinlee.github.io/ai-moe-atlas/en/collection/?category=animation&sort=likes) loads 30 cards per request. The [detailed list](https://selinlee.github.io/ai-moe-atlas/en/resources/?category=animation) shows 24 records per page. Share an individual record as `resources/?category=…#record-id` so it stays reachable when ranks change. Before release, run `npm run test:directory` and `npm run test:resources` to check ordering across pages, aliases, old links, locale changes, script-free pagination and network retries.

Search loads 30 results at a time for indexed families, characters, creators, selected aliases, gallery versions and complete BV IDs. Try [Qwen](https://selinlee.github.io/ai-moe-atlas/en/collection/?q=Qwen) or [DeepSeek animations ranked by likes](https://selinlee.github.io/ai-moe-atlas/en/collection/?q=DeepSeek&category=animation&sort=likes). Category filters and later results reuse existing pages. When a batch would need more than four pages, the build creates a separate file, shared by identical batches. Other queries and failed search requests fall back to the full index. The build checks totals, order, credits and source links on every page.

The detail list supports quick searches by entry ID, complete BV ID, uploader and common name. Try [BV1C7h16jEHJ](https://selinlee.github.io/ai-moe-atlas/en/resources/?category=animation&q=BV1C7h16jEHJ). All three languages share the lookup data and keep their category, type, sorting and cross-listing rules. Other queries and missing files fall back to the full text index. The build checks every matching entry and its order.

Filter [downloads](https://selinlee.github.io/ai-moe-atlas/en/assets/?kind=turnaround) by family, artist, artwork name, type, original long edge or license. Dimensions come from the original file manifest. Filtering leaves each ZIP intact. The button shows its full size in decimal MB. Read the character page for sources and usage terms. Of 144 originals checked on December 25, 2026, 47 had a long edge of at least 2,048 pixels, including 11 at 4,096 pixels or more.

As part of `npm run build`, the post-build check compares all localized category pages with their full index, including the revision, order, credits, covers and sources.

## Add a meme entry

Use the [rice entry](../content/memes.json) as a template. Add a unique `id` and supply the name, aliases, definition and source notes in all three languages. Use `timeline` for documented early examples and `uses` for representative cases. Link each example to an existing resource ID and its retained evidence. Dates come from the resource entries. An early example establishes a documented use. A claim about who began a joke needs its own source.

The timeline combines both lists in publication order, with undated examples last. Use each resource ID once. Each event can have a short localized `label` and an `icon` name from `Icon.astro`. The defaults are the work title and a book icon.

The optional `character` links an atlas entry. Optional `artwork` uses an image cleared for display and its evidence. The same entry generates Chinese, English and Japanese pages, including text-only entries.

## Collection workflow

Existing online artwork → lead queue → creator and artwork-permission review → original collection → normalization → reviewed publication.

Useful Bilibili queries: 蓝色大肥鱼, 鲸鱼娘, DeepSeek 娘, 大 AI 和小 AI, AI 拟人. Follow original posts by 上善无形 and ZipZipPipe. Videos provide leads, not blanket frame permissions. Use isolated Google Chrome; leave blocked sources pending rather than using personal profiles.

```sh
npm run discover -- --platform bilibili --query '蓝色大肥鱼' --limit 20
npm run discover -- --platform github --query 'deepseek pet' --limit 20
npm run collect -- shangshan-whale
npm run assets
npm run validate
npm test
npm run build
```

| Record | Location |
| --- | --- |
| Search candidates, not published | `content/candidates/*.json` |
| Curated Bilibili source leads | `content/leads.json` |
| Character index / translations | `content/characters.json` |
| Reviewed collection specification | `content/sources/*.json` |
| Original bytes and metadata | `public/collected/<id>/<asset>/original.*` |
| Author / license evidence | `public/collected/<id>/evidence/` |
| Source URLs, hashes, lineage | `public/collected/<id>/manifest.json` |
| Download pack | `public/packs/<id>.zip` |

Full-size artwork inputs for directory cards are retained in Git. The site build publishes WebP previews, attribution, source links, and individual originals. To keep the GitHub Pages deployment smaller, published character pack links point to the original ZIP in the deployed commit. Local builds serve ZIPs locally for offline checks. Old pack addresses forward to the corresponding ZIP in browsers. Scripts can use the pinned ZIP links from character pages or the asset library.

Collection accepts only reviewed artwork permissions. Pin GitHub revisions. For Bilibili retain original image URLs, permission snapshots, and byte hashes; public pages are mutable, so the snapshot is evidence at collection time, not an immutability claim. Never overwrite originals; assign a new ID when they change.

Resolution workflow: find the creator’s larger original → preserve it → export required dimensions. Current Lanczos enlargements are explicitly resampled. Future super-resolution must record model, settings, and before/after review without redesigning or replacing the source.

For Pixiv, retain creator identity, artwork ID, image number, public original URL, caption snapshot and file hash. Use publicly accessible works only. Keep terms per image; do not extend a character-specific CC statement to the whole collection. If no high-resolution original is found, the user permits fixed depictions generated from collected references, stored with separate generation records, clear labels and original sources; generation does not change upstream terms.

## Bilibili fan-video like snapshots

```sh
node scripts/collect-bilibili-likes.mjs > /tmp/atlas-bilibili-likes.json
```

The command uses an isolated headless Chrome session to collect official cumulative likes for cataloged fan videos. Add candidate BV IDs after the script name to check them in the same run. The JSON output is a draft. When the command exits with status 1, check the BV IDs in its error output. Verify each title, uploader, BV ID and publication date. Keep the last valid observation when a refresh fails. Save reviewed evidence under `content/research/` and record its path and SHA-256 in `content/resources.json`. Run `node scripts/update-readme-rankings.mjs` to sync the ranking and fan-video count across the three READMEs.

`pendingAnimationEvidence` points to evidence for candidates awaiting a recheck. Full collection and `--candidates-only` include these BV IDs in the query plan; every mode lists them under `trackedCandidateIds`. Any unresolved IDs appear in the error output. The command exits with status 1 when a cataloged or explicitly supplied video fails verification. When a candidate becomes available, review the original post before moving it into the catalog.

To recheck pending and newly supplied candidates, run `node scripts/collect-bilibili-likes.mjs --candidates-only [BV IDs…]`. If any request in a batch returns HTTP 412 or 429 and more batches remain, collection stops early with exit status 1. A report with `captureComplete: false` gives the attempted and planned totals in `attemptedCount` and `requestedCount`. Record observations for the BV IDs that returned data and retain the current ranking snapshot.

To recheck specific cataloged videos, run `node scripts/collect-bilibili-likes.mjs --videos-only [BV IDs…]`. Supply at least one cataloged BV ID.

To check only selected unlisted candidates without querying unrelated pending items, use `node scripts/collect-bilibili-likes.mjs --candidate-selection [BV IDs…]`. Preserve the observations and status of pending items not requested.

### On-demand tiered checks

`--plan` lists due entries offline. `--due` queries only the selected BV IDs. The optional batch limit defaults to 100. Both commands return only the plan if no entries are due. They neither schedule work nor edit the chart.

Use Beijing calendar days. Check the top 20 after one day, ranks 21–100 and uploads under 14 days old after three days, and the rest after 30 days. After a failed check, count from the last failure and retry after one day for the top 20 or seven days for others. Start with due entries in the top 20, then prioritize days overdue and rank. Check pending candidates separately.

```sh
node scripts/collect-bilibili-likes.mjs --plan 20
node scripts/collect-bilibili-likes.mjs --due 20 > /tmp/atlas-bilibili-due.json
```
