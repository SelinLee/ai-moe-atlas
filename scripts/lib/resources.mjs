import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {likesObservedDate} from '../../src/lib/animation-ranking.mjs';
import {bilibiliUploaderUrl, matchesBilibiliLikeSource} from './like-archive.mjs';
const localized=x=>['zh','en','ja'].every(l=>typeof x?.[l]==='string'&&x[l].trim());
const https=x=>{try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
const sha256=b=>createHash('sha256').update(b).digest('hex');

export function checkUploader(record, snapshot, observation) {
  const owner = snapshot.metadata?.owner?.mid ?? snapshot.seasonEpisode?.publisherId;
  const profile = bilibiliUploaderUrl(observation?.publisherId ?? owner);
  if ((observation && (!bilibiliUploaderUrl(observation.publisherId) ||
      (owner !== undefined && owner !== observation.publisherId))) ||
      record.relations.some(link => link.role === 'uploader-profile' &&
        link.url.replace(/\/$/, '') !== profile)) {
    throw new Error('Bilibili uploader differs from retained publisher ID: ' + record.bvid);
  }
}

export async function readEvidence(evidence,root){
  if(!/^content\/research\/\d{4}-\d{2}-\d{2}\/[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(evidence?.path)||evidence.kind!=='browser-metadata-extract')throw new Error('Invalid resource evidence path');
  const bytes=await readFile(new URL(evidence.path,root));
  if(sha256(bytes)!==evidence.sha256)throw new Error('Resource evidence hash mismatch');
  return JSON.parse(bytes);
}

export async function readArchivedPrompt(archive, root) {
  if (!/^persona-prompts\/[a-z0-9-]+\/[a-z0-9-]+\.txt$/.test(archive.path)) throw new Error('Invalid archived prompt path');
  const bytes = await readFile(new URL('public/' + archive.path, root));
  const lines = bytes.toString('utf8').split(/\r?\n/);
  const start = archive.bodyStartLine;
  if (!Number.isInteger(start) || start < 1 || !lines[start - 1]?.trim()) throw new Error('Invalid prompt body start');
  return {bytes, body: lines.slice(start - 1).join('\n')};
}

async function checkPersona(record, snapshot, root) {
  const source = snapshot.pinnedDocument;
  const terms = snapshot.termsDocument;
  if (record.verification.result !== 'metadata-verified' || (source?.url ?? snapshot.url) !== record.url ||
    !snapshot.section || !record.relations.some(link => link.role === 'usage-terms' && link.url === terms?.url)) {
    throw new Error('Persona needs a verified prompt and its terms');
  }
  if (new URL(record.url).hostname === 'github.com' && (!source || terms.commit !== source.commit ||
    !terms.url.startsWith(record.url.split('/blob/')[0] + '/blob/' + source.commit + '/'))) {
    throw new Error('GitHub prompt and terms must share a pinned revision');
  }
  const archive = record.promptArchive;
  if (!archive) return;
  const permission = snapshot.textPermission;
  if (!archive.license?.trim() || permission?.license !== archive.license ||
    !permission.scopeSection || !record.relations.some(link => link.url === permission.scopeUrl) ||
    archive.licensePath !== archive.path.replace(/\/[^/]+$/, '/LICENSE.txt')) {
    throw new Error('Archived prompt requires text-specific permission and a license notice');
  }
  const {bytes} = await readArchivedPrompt(archive, root);
  const notice = await readFile(new URL('public/' + archive.licensePath, root));
  if (sha256(bytes) !== (source ?? snapshot).sourceSha256 || sha256(notice) !== terms.sourceSha256) throw new Error('Prompt or license hash mismatch');
}

export async function readPendingAnimationCandidates(registry, root) {
  if (!registry.pendingAnimationEvidence) return [];
  const snapshot = await readEvidence(registry.pendingAnimationEvidence, root);
  if (snapshot.source !== 'bilibili-view-api' || snapshot.metric !== 'total-likes' || !Array.isArray(snapshot.pendingCandidates)) {
    throw new Error('Invalid pending animation evidence');
  }
  const ids = new Set(registry.records.map(record => record.bvid));
  for (const row of snapshot.pendingCandidates) {
    if (!/^BV[0-9A-Za-z]{10}$/.test(row.bvid) || ids.has(row.bvid) || row.likes !== null ||
      typeof row.discoveredTitle !== 'string' || !row.discoveredTitle.trim() ||
      !['source-unavailable', 'likes-unavailable'].includes(row.status) || !Number.isFinite(Date.parse(row.observedAt)) ||
      row.requestUrl !== 'https://api.bilibili.com/x/web-interface/view?bvid=' + row.bvid) {
      throw new Error('Invalid or duplicate pending animation candidate');
    }
    ids.add(row.bvid);
  }
  return snapshot.pendingCandidates;
}

export async function readInteractiveStars(registry, root) {
  const snapshot = await readEvidence(registry.interactiveStarEvidence, root);
  const graphql = snapshot.method === 'GitHub GraphQL repository metadata';
  const rest = snapshot.method === 'GitHub REST repository metadata';
  if ((!graphql && !rest) || snapshot.field !== (graphql ? 'stargazerCount' : 'stargazers_count') || !Array.isArray(snapshot.records)) {
    throw new Error('Invalid interactive Star snapshot');
  }
  const responses = new Map();
  if (graphql) {
    if (!Array.isArray(snapshot.responses) || !snapshot.responses.length || !Number.isSafeInteger(snapshot.checkedCount) || snapshot.checkedCount < 1) {
      throw new Error('Missing interactive Star query evidence');
    }
    for (const response of snapshot.responses) {
      if (response.source !== 'https://api.github.com/graphql' || !/^[a-f0-9]{64}$/.test(response.responseSha256) ||
          !/^[a-f0-9]{64}$/.test(response.querySha256) || !Number.isFinite(Date.parse(response.observedAt)) ||
          !Number.isSafeInteger(response.requested) || response.requested < 1 || responses.has(response.responseSha256)) {
        throw new Error('Invalid interactive Star query evidence');
      }
      responses.set(response.responseSha256, response.observedAt);
    }
  }
  const projects = new Map(registry.records.filter(record => record.category === 'interactive').map(record => [record.id, record]));
  const ids = new Set();
  const repositories = new Set();
  const repoPattern = /^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/;
  let previous;
  let checked = 0;
  for (const row of snapshot.records) {
    const project = projects.get(row.id);
    if (!project || ids.has(row.id) || !repoPattern.test(row.repository) ||
      row.url !== `https://github.com/${row.repository}` || row.sourceUrl !== `https://api.github.com/repos/${row.repository}` ||
      !Number.isSafeInteger(row.stars) || row.stars < 0 || typeof row.archived !== 'boolean' || !Number.isFinite(Date.parse(row.observedAt))) {
      throw new Error(`Invalid interactive Star observation: ${row.id}`);
    }
    if (graphql && row.responseSha256 !== undefined) {
      if (responses.get(row.responseSha256) !== row.observedAt) throw new Error(`Interactive Star observation has no matching query: ${row.id}`);
      checked++;
    }
    const repository = row.repository.toLowerCase();
    const projectUrl = new URL(project.url);
    const projectPath = projectUrl.pathname.toLowerCase();
    const projectRoot = '/' + (row.aliasFrom ?? row.repository).toLowerCase();
    if (projectUrl.origin !== 'https://github.com' ||
      (projectPath !== projectRoot && !projectPath.startsWith(projectRoot + '/')) ||
      (row.aliasFrom !== undefined && (!repoPattern.test(row.aliasFrom) ||
        !/^[a-f0-9]{40}$/.test(row.verifiedPinnedReadme?.commit) ||
        !/^[a-f0-9]{40}$/.test(row.verifiedPinnedReadme?.blobSha) ||
        !projectPath.startsWith(`${projectRoot}/blob/${row.verifiedPinnedReadme.commit}/`)))) {
      throw new Error(`Interactive Star observation disagrees with its repository: ${row.id}`);
    }
    if (repositories.has(repository) || (previous && (row.stars > previous.stars ||
      (row.stars === previous.stars && repository.localeCompare(previous.repository.toLowerCase()) < 0)))) {
      throw new Error(`Interactive Star observations must be unique and ordered: ${row.id}`);
    }
    ids.add(row.id);
    repositories.add(repository);
    previous = row;
  }
  if (graphql && checked !== snapshot.checkedCount) throw new Error('Interactive Star query coverage differs from the recorded count');
  return snapshot.records;
}

export function assertResourceCollections(collections, records) {
  const byId = new Map(records.map(record => [record.id, record]));
  for (const category of ['stickers', 'rigs', 'comics']) {
    const entries = collections[category];
    if (!Array.isArray(entries) || new Set(entries.map(entry => entry.id)).size !== entries.length) {
      throw new Error('Invalid resource collection: ' + category);
    }
    for (const entry of entries) {
      const record = byId.get(entry.id);
      if (record?.verification?.result !== 'metadata-verified' ||
        !(record.category === 'sources' || category === 'rigs' && record.category === 'interactive')) {
        throw new Error('Collection entry needs a verified source: ' + entry.id);
      }
    }
  }
  for (const {id, characters, tags} of collections.stickers) {
    if (!characters?.length || characters.some(name => !name.trim()) || !tags?.length ||
      tags.some(tag => !['pair','solo','happy','shy','confused','angry','variants','chat','meme'].includes(tag))) {
      throw new Error('Invalid sticker tags: ' + id);
    }
  }
  for (const {id, format} of collections.rigs) {
    if (!['live2d','mmd','vrm','warudo','vrchat','blender','ysm','2.5d','langcore'].includes(format)) throw new Error('Invalid rig format: ' + id);
  }
  const lastSequences = new Map();
  for (const {id, series, episode, sequence, adaptation} of collections.comics) {
    const video = byId.get(adaptation);
    if (adaptation && (video?.category !== 'animation' || !byId.get(id).relations.some(link => link.url === video.url))) {
      throw new Error('Comic adaptation must match the original source record: ' + id);
    }
    if (series === undefined && episode === undefined && sequence === undefined) continue;
    const order = sequence ?? episode;
    if (!series?.trim() || !Number.isSafeInteger(order) || order <= (lastSequences.get(series) ?? 0) ||
        (episode !== undefined && (!Number.isSafeInteger(episode) || episode < 1))) {
      throw new Error('Comic uploads must be listed in series order: ' + id);
    }
    lastSequences.set(series, order);
  }
}

function checkAnimation(record, snapshot) {
  if (!['op','mv','story','commentary','dance','game'].includes(record.subtype)) throw new Error('Invalid video subtype');
  if (record.awemeId === undefined) {
    if (!/^BV[0-9A-Za-z]{10}$/.test(record.bvid) || !record.url.includes(record.bvid)) throw new Error('Video record requires its BV ID');
    return;
  }
  const video = snapshot.videos?.find(row => row.awemeId === record.awemeId);
  if (typeof record.awemeId !== 'string' || !/^\d{19}$/.test(record.awemeId) || record.bvid || record.likes ||
      record.url !== 'https://www.douyin.com/video/' + record.awemeId || video?.url !== record.url ||
      snapshot.source !== 'douyin-public-profile-posts' || snapshot.publisher !== record.publisher ||
      !/^https:\/\/www\.douyin\.com\/user\/[\w-]+$/.test(snapshot.url) || !/^[a-f0-9]{64}$/.test(snapshot.sourceSha256) ||
      !record.relations.some(link => link.role === 'publisher-profile' && link.url === snapshot.url) ||
      !record.sourceTitle || !(video.caption === record.sourceTitle || video.caption.startsWith(record.sourceTitle+' ')) ||
      (video.durationSeconds ?? null) !== record.durationSeconds) {
    throw new Error('Douyin video must match its retained publisher, post and caption');
  }
}

export async function assertResources(registry,root){
  if(registry.schemaVersion!==1||registry.scope!=='source-metadata-only'||!/^\d{4}-\d{2}-\d{2}$/.test(registry.updatedAt)||!Array.isArray(registry.records))throw new Error('Invalid resource registry');
  await readPendingAnimationCandidates(registry, root);
  const ids=new Set(),urls=new Set();
  for(const r of registry.records){
    if(!/^[a-z0-9-]+$/.test(r.id)||ids.has(r.id)||urls.has(r.url)||!https(r.url))throw new Error('Invalid or duplicate resource identity');ids.add(r.id);urls.add(r.url);
    if(!['animation','interactive','personas','sources'].includes(r.category)||!localized(r.title)||!localized(r.summary)||!localized(r.rights)||!r.publisher?.trim())throw new Error('Missing localized resource metadata');
    const expectedUsage=r.promptArchive?'licensed-prompt-text':'source-only';
    if(r.usage!==expectedUsage||r.downloadable!==false||['preview','assets','imageUrl','thumbnail','packUrl','studioExport'].some(k=>k in r))throw new Error('Invalid resource usage or artwork export');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(r.addedAt)||r.addedAt>registry.updatedAt||r.publicationDate!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(r.publicationDate)||r.publicationDate>r.addedAt))throw new Error('Invalid resource dates');
    if(!Array.isArray(r.relations)||r.relations.some(l=>!https(l.url)||!l.title?.trim()||!l.role?.trim()))throw new Error('Invalid resource source chain');
    const v=r.verification;
    if(!['metadata-verified','index-verified','partial-response','blocked'].includes(v?.result)||!v.method?.includes('google-chrome')||!Number.isInteger(v.httpStatus)||!v.scope?.trim()||!Number.isFinite(Date.parse(v.attemptedAt)))throw new Error('Missing resource verification scope');
    if(['metadata-verified','index-verified'].includes(v.result)&&v.httpStatus!==200)throw new Error('Restricted source cannot claim verified metadata');
    const snapshot=await readEvidence(r.evidence,root);
    if(r.bvid && !r.likes?.evidence)checkUploader(r,snapshot);
    if(r.category==='animation')checkAnimation(r,snapshot);
    if(r.category==='personas')await checkPersona(r,snapshot,root);
    else if(r.promptArchive)throw new Error('Only persona records may archive prompt text');
    if(snapshot.httpStatus!==v.httpStatus||snapshot.accessedAt!==v.attemptedAt)throw new Error('Resource evidence disagrees with verification');
    const indexedVideo=snapshot.videos?.find(video=>video.bvid===r.bvid);
    if(v.result==='index-verified'&&(!indexedVideo||indexedVideo.url!==r.url||indexedVideo.title!==r.sourceTitle||indexedVideo.publisher!==r.publisher||indexedVideo.publicationDate!==r.publicationDate))throw new Error('Video identity differs from the retained index');
    if(r.publishedAt!==undefined&&!r.likes?.evidence)throw new Error('Exact publication time requires official video evidence');
    if(r.likes){
      const {count,observedAt,sourceUrl,evidence}=r.likes;
      const likeSnapshot=evidence?await readEvidence(evidence,root):snapshot;
      const observation=likeSnapshot.videos?.find(video=>video.bvid===r.bvid);
      if(evidence)checkUploader(r,snapshot,observation);
      if(r.category!=='animation'||!Number.isSafeInteger(count)||count<0||
        !Number.isFinite(Date.parse(observedAt))||likeSnapshot.metric!=='total-likes'||
        observation?.likes!==count||observation.observedAt!==observedAt||
        sourceUrl!==observation.snapshotUrl||!https(sourceUrl))throw new Error('Like count requires matching cumulative evidence');
      if(evidence&&(!matchesBilibiliLikeSource(likeSnapshot,observation)||
        observation.publisher!==r.publisher||observation.title!==r.sourceTitle||observation.publicationDate!==r.publicationDate))throw new Error('Bilibili like evidence must match the video and a successful official response');
      if(likeSnapshot.source==='bilibili-season-view-api'){
        const member=snapshot.seasonEpisode;
        const sourceVideoUrl=`https://www.bilibili.com/video/${observation.sourceVideoBvid}/`;
        if(!member || !r.relations.some(link=>link.role==='same-season-source'&&link.url===sourceVideoUrl) ||
          snapshot.requestUrl!==sourceUrl||snapshot.sourceSha256!==observation.responseSha256||
          member.seasonId!==observation.seasonId||member.sourceVideoBvid!==observation.sourceVideoBvid||
          member.bvid!==r.bvid||member.title!==r.sourceTitle||
          member.publisherId!==observation.publisherId||member.likes!==count||
          member.pubdate!==observation.pubdate||snapshot.accessedAt!==observedAt){
          throw new Error('Season like evidence must identify the matching episode in its official response');
        }
      }
      if(r.publishedAt!==undefined){
        const published=new Date(r.publishedAt);
        if(!Number.isSafeInteger(observation.pubdate)||published.getTime()!==observation.pubdate*1000||
          published.toISOString()!==r.publishedAt||likesObservedDate.format(published)!==r.publicationDate||
          published.getTime()>Date.parse(observedAt))throw new Error('Publication time differs from the retained official video evidence');
      }
    }
    if(snapshot.pinnedDocument){
      const {commit,url,rawUrl,sourceSha256}=snapshot.pinnedDocument;
      if(!/^[a-f0-9]{40}$/.test(commit)||url!==r.url||!https(rawUrl)||!url.includes('/blob/'+commit+'/')||!rawUrl.includes('/'+commit+'/')||!/^[a-f0-9]{64}$/.test(sourceSha256))throw new Error('Invalid pinned document evidence');
    }
    if(snapshot.metadata?.pubdate){
      const date=likesObservedDate.format(new Date(snapshot.metadata.pubdate*1000));
      if(date!==r.publicationDate||snapshot.metadata.owner.name!==r.publisher||snapshot.metadata.bvid!==r.bvid)throw new Error('Video identity or publication date differs from retained metadata');
    }
    if(snapshot.pinnedSource){
      const p=snapshot.pinnedSource;
      if(!/^[a-f0-9]{40}$/.test(p.commit)||!p.url.includes(p.commit)||!r.url.includes(p.commit)||!/^content\/research\/2026-11-06\/[a-zA-Z0-9-]+\.md$/.test(p.path)||sha256(await readFile(new URL(p.path,root)))!==p.sha256)throw new Error('Pinned resource bytes or commit mismatch');
    }
  }
  return registry.records.length;
}
