import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';

const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const filenamePattern = /^(bilibili-cumulative-likes(?:-[a-z0-9]+)*)\.json$/;
const bvidPattern = /^BV[0-9A-Za-z]{10}$/;
const videoEndpoint = 'https://api.bilibili.com/x/web-interface/view?bvid=';
const contextPages = new Set([
  'https://www.bilibili.com/',
  'https://www.bilibili.com/zh-Hans',
  'https://www.bilibili.com/index.html',
]);
const likeFields = new Map([
  ['bilibili-view-api', 'data.stat.like'],
  ['bilibili-season-view-api', 'data.ugc_season.sections[].episodes[].arc.stat.like'],
]);
const searchPagePattern = /^https:\/\/search\.bilibili\.com\/(?:zh-Hans\/)?all\?keyword=[^&]+&order=pubdate$/;
const selectiveScopes = ['candidates-and-previous-failures','selected-catalog-and-candidates'];
const snapshotFields = ['method','contextUrl','contextHttpStatus','capturedAt','metric','source','field','scope','videos','pendingCandidates','refreshFailures'];
const videoFields = ['bvid','snapshotUrl','observedAt','httpStatus','code','title','publisher','publisherId','publicationDate','pubdate','likes'];
const seasonVideoFields = [...videoFields,'sourceVideoBvid','seasonId','responseSha256'];
const failureFields = ['bvid','requestUrl','observedAt','httpStatus','code'];
const candidateFields = ['bvid','requestUrl','observedAt','httpStatus','code','discoveredTitle','status','likes','previousEvidence','previousObservedAt','publicPage','discoveryUrl','discoveredAt','searchIndex'];
const pageFields = ['url','finalUrl','httpStatus','accessedAt','title','outcome'];
const pageOutcomes = new Set(['unavailable','restricted','unconfirmed']);
const searchIndexFields = ['url','title','observedAt','httpStatus','publisher','publisherUrl','htmlSha256'];
const publisherPagePattern = /^https:\/\/space\.bilibili\.com\/[1-9][0-9]*$/;
const sha256Pattern = /^[0-9a-f]{64}$/;
const hasOnly = (value, fields) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).every(key => fields.includes(key));
const hasScalarValues = value => Object.values(value).every(item => item === null || ['string','number'].includes(typeof item));

export function bilibiliUploaderUrl(mid) {
  return Number.isSafeInteger(mid) && mid > 0 ? `https://space.bilibili.com/${mid}` : undefined;
}

export function matchesBilibiliLikeSource(snapshot, row) {
  if (!row || !bvidPattern.test(row.bvid) || row.httpStatus !== 200 || row.code !== 0 ||
    !likeFields.has(snapshot.source) || snapshot.field !== likeFields.get(snapshot.source)) return false;
  if (snapshot.source === 'bilibili-view-api') {
    return hasOnly(row, videoFields) && row.snapshotUrl === videoEndpoint + row.bvid;
  }
  return hasOnly(row, seasonVideoFields) && bvidPattern.test(row.sourceVideoBvid) && row.sourceVideoBvid !== row.bvid &&
    row.snapshotUrl === videoEndpoint + row.sourceVideoBvid &&
    Number.isSafeInteger(row.seasonId) && row.seasonId > 0 && sha256Pattern.test(row.responseSha256);
}

function isPublicSnapshot(snapshot) {
  const fromSeason = snapshot.source === 'bilibili-season-view-api';
  if (!hasOnly(snapshot, snapshotFields) || !likeFields.has(snapshot.source) || snapshot.field !== likeFields.get(snapshot.source)
    || snapshot.metric !== 'total-likes' || !Number.isFinite(Date.parse(snapshot.capturedAt))
    || (snapshot.scope !== undefined && !selectiveScopes.includes(snapshot.scope))
    || !contextPages.has(snapshot.contextUrl)
    || !Array.isArray(snapshot.videos) || !Array.isArray(snapshot.pendingCandidates ?? [])
    || !Array.isArray(snapshot.refreshFailures ?? [])) return false;
  const {videos, pendingCandidates = [], refreshFailures = [], ...metadata} = snapshot;
  if (fromSeason && (!videos.length || pendingCandidates.length || refreshFailures.length)) return false;
  const observedIds = [...videos, ...pendingCandidates, ...refreshFailures].map(row => row?.bvid);
  if (new Set(observedIds).size !== observedIds.length) return false;
  return hasScalarValues(metadata) && videos.every(row => matchesBilibiliLikeSource(snapshot, row) && hasScalarValues(row)
    && Number.isSafeInteger(row.likes) && row.likes >= 0 && Number.isFinite(Date.parse(row.observedAt)))
    && refreshFailures.every(row => hasOnly(row, failureFields) && bvidPattern.test(row.bvid)
      && row.requestUrl === videoEndpoint + row.bvid && Number.isFinite(Date.parse(row.observedAt))
      && Number.isInteger(row.httpStatus) && (row.httpStatus !== 200 || (Number.isInteger(row.code) && row.code !== 0)))
    && pendingCandidates.every(row => {
      if (!hasOnly(row, candidateFields) || !bvidPattern.test(row.bvid) || row.requestUrl !== videoEndpoint + row.bvid
        || row.likes !== null || !Number.isFinite(Date.parse(row.observedAt))) return false;
      const {publicPage, searchIndex, ...candidate} = row;
      if (!hasScalarValues(candidate)) return false;
      if (row.discoveryUrl !== undefined && (!searchPagePattern.test(row.discoveryUrl)
        || !Number.isFinite(Date.parse(row.discoveredAt)))) return false;
      if (searchIndex !== undefined && (!hasOnly(searchIndex, searchIndexFields)
        || typeof searchIndex.url !== 'string' || !searchPagePattern.test(searchIndex.url)
        || searchIndex.httpStatus !== 200 || !Number.isFinite(Date.parse(searchIndex.observedAt))
        || typeof searchIndex.title !== 'string' || !searchIndex.title.trim()
        || (searchIndex.htmlSha256 !== undefined && (typeof searchIndex.htmlSha256 !== 'string' || !sha256Pattern.test(searchIndex.htmlSha256)))
        || ((searchIndex.publisher !== undefined || searchIndex.publisherUrl !== undefined)
          && (typeof searchIndex.publisher !== 'string' || !searchIndex.publisher.trim()
            || typeof searchIndex.publisherUrl !== 'string' || !publisherPagePattern.test(searchIndex.publisherUrl)
            || searchIndex.htmlSha256 === undefined)))) return false;
      const videoUrl = `https://www.bilibili.com/video/${row.bvid}/`;
      return publicPage === undefined || (hasOnly(publicPage, pageFields) && hasScalarValues(publicPage)
        && publicPage.url === videoUrl && publicPage.finalUrl === videoUrl
        && Number.isInteger(publicPage.httpStatus) && Number.isFinite(Date.parse(publicPage.accessedAt))
        && (publicPage.outcome === undefined || pageOutcomes.has(publicPage.outcome)));
    });
}

export function latestLikeFailures(archives) {
  const latest = new Map();
  for (const archive of archives) {
    for (const failure of archive.refreshFailures) {
      const previous = latest.get(failure.bvid);
      if (!previous || Date.parse(failure.observedAt) > Date.parse(previous.observedAt)) {
        latest.set(failure.bvid, { ...failure, route: archive.route, path: archive.path });
      }
    }
  }
  return latest;
}

export async function readLikeArchive(root) {
  const research = new URL('content/research/', root);
  const days = (await readdir(research, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && dayPattern.test(entry.name));
  const archives = (await Promise.all(days.map(async ({name: date}) => {
    const folder = new URL(`${date}/`, research);
    const files = (await readdir(folder, { withFileTypes: true }))
      .filter(entry => entry.isFile() && filenamePattern.test(entry.name));
    return Promise.all(files.map(async ({name: filename}) => {
      const path = `content/research/${date}/${filename}`;
      const bytes = await readFile(new URL(filename, folder));
      const snapshot = JSON.parse(bytes);
      if (!isPublicSnapshot(snapshot)) throw new Error(`Unexpected data in public like archive: ${path}`);
      return {
        date, name: filename.slice(0, -5), path, route: `evidence/likes/${date}/${filename}`,
        bytes, sha256: createHash('sha256').update(bytes).digest('hex'),
        uploaderUrls: new Map(snapshot.videos.map(row => [row.bvid, bilibiliUploaderUrl(row.publisherId)])),
        capturedAt: snapshot.capturedAt, scope: snapshot.scope, source: snapshot.source, videoCount: snapshot.videos.length,
        pendingCount: snapshot.pendingCandidates?.length ?? 0, refreshFailures: snapshot.refreshFailures ?? [],
      };
    }));
  }))).flat();
  return archives.sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt) || a.path.localeCompare(b.path));
}
