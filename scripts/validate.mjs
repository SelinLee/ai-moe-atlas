import { readFile,readdir,access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { assertSource,sha256 } from './lib/policy.mjs';
import { approvedAnimaAvatars } from './lib/animavn.mjs';
import { assertUsageReview } from '../src/lib/usage-policy.mjs';
import { assertAvatarExcerpts } from './lib/avatar-excerpts.mjs';
import { assertCreatorPrompt } from './lib/creator-prompts.mjs';
import { assertCreatorDetails } from './lib/creator-details.mjs';
import { assertIllustrations, assertPortraitPublications } from './lib/illustrated-portraits.mjs';
import { assertNotebookImageRights } from './lib/notebook-image-rights.mjs';
import { assertCreatorOriginals, assertRepresentativeSources } from './lib/creator-originals.mjs';
import { assertCandidateReport } from './lib/candidates.mjs';
import { assertResources, assertResourceCollections, readEvidence, readInteractiveStars } from './lib/resources.mjs';
import { likesObservedDate } from '../src/lib/animation-ranking.mjs';
const resources=JSON.parse(await readFile('content/resources.json','utf8'));
const resourceRoot=new URL('../',import.meta.url);
const [resourceCount,interactiveStars]=await Promise.all([assertResources(resources,resourceRoot),readInteractiveStars(resources,resourceRoot)]);
const resourceCollections=JSON.parse(await readFile('content/resource-collections.json','utf8'));
assertResourceCollections(resourceCollections,resources.records);
const douyinGallery=JSON.parse(await readFile('content/douyin-work-covers.json','utf8'));
const galleryProfile=JSON.parse(await readFile('content/project-video-channels.json','utf8'))
  .find(channel=>new URL(channel.url).hostname==='www.douyin.com')?.url;
const seenCovers=new Set();
for(const cover of douyinGallery.covers){
  const work=resources.records.find(record=>record.awemeId===cover.id);
  if(!work || seenCovers.has(cover.id) || cover.publication!==work.url || cover.productionTitle!==work.sourceTitle ||
    work.publisher!==douyinGallery.publisher || douyinGallery.profile!==galleryProfile ||
    !work.relations.some(link=>link.role==='publisher-profile' && link.url===galleryProfile) ||
    !/^[a-f0-9]{64}$/.test(cover.source.sha256) || !/^[a-f0-9]{64}$/.test(cover.projectFileSha256) ||
    cover.preview.path!==`douyin-covers/${work.awemeId}.webp` ||
    sha256(await readFile('public/'+cover.preview.path))!==cover.preview.sha256){
    throw new Error('Invalid project video cover: '+cover.id);
  }
  seenCovers.add(cover.id);
}
console.log(`Validated ${resourceCount} resource records, localized metadata, prompt permissions and retained evidence hashes.`);
console.log(`Validated ${interactiveStars.length} ranked GitHub Star observations.`);

const uploadCovers=JSON.parse(await readFile('content/upload-cover-links.json','utf8'));
const songs=JSON.parse(await readFile('content/songs.json','utf8'));
const songPublications=new Set(songs.map(song=>song.original.url));
const digestPattern = /^[0-9a-f]{64}$/;
const songsAt=publication=>songs.filter(song=>song.original.url===publication).map(song=>song.id);
const tracksMatch=(tracks,songIds)=>Array.isArray(tracks) && tracks.length===songIds.length &&
  songIds.every(id=>tracks.some(track=>track.songId===id && track.title?.trim()));
if (uploadCovers.usage !== 'external-link-only' || uploadCovers.method !== 'isolated-headless-google-chrome') {
  throw new Error('Invalid upload cover evidence scope');
}
const recordsByUrl=new Map(resources.records.map(r=>[r.url,r]));
async function uploadMatchesRecord(cover, record) {
  if (record.category==='animation') {
    if (record.bvid!==cover.bvid || cover.title!==record.sourceTitle || Date.parse(record.publishedAt)!==cover.pubdate*1000) return false;
    if (cover.snapshotUrl==='https://api.bilibili.com/x/web-interface/view?bvid='+cover.bvid) return true;
    const retained=await readEvidence(record.evidence,resourceRoot);
    const episode=retained.seasonEpisode;
    const image=retained.image;
    return episode?.bvid===record.bvid && /^BV[a-zA-Z0-9]{10}$/.test(episode.sourceVideoBvid) &&
      cover.snapshotUrl==='https://api.bilibili.com/x/web-interface/view?bvid='+episode.sourceVideoBvid &&
      retained.requestUrl===cover.snapshotUrl && retained.accessedAt===cover.observedAt &&
      episode.title===cover.title && episode.pubdate===cover.pubdate &&
      episode.publisherId===cover.publisherId && image?.url===cover.imageUrl && image.sha256===cover.sha256 &&
      image.bytes===cover.bytes && image.width===cover.width && image.height===cover.height &&
      image.observedAt===cover.imageObservedAt && image.httpStatus===200;
  }
  const post=await readEvidence(record.evidence,resourceRoot);
  const original=post.officialVideo ?? post.observedVideo ?? post.metadata ?? post.original ?? post;
  const identity=post.sourceIdentity;
  const creatorId=original.publisherId ?? original.owner?.mid ?? original.creatorId ?? original.uploaderId ??
    identity?.mid ?? Number(original.creatorProfile?.match(/^https:\/\/space\.bilibili\.com\/(\d+)$/)?.[1]);
  const publishedAt=original.publishedAt ?? identity?.publishedAt;
  const publicationTime=original.pubdate ?? (publishedAt ? Date.parse(publishedAt)/1000 : undefined);
  const samePublication=publicationTime!==undefined ? publicationTime===cover.pubdate :
    original.title?.replace(/_哔哩哔哩_bilibili$/, '')===cover.title;
  const recordedId=original.bvid ?? identity?.id;
  const matchesVideo=recordedId!==undefined ? recordedId===cover.bvid :
    post.code===0 && post.requestUrl===cover.snapshotUrl;
  return post.url===record.url && matchesVideo && creatorId===cover.publisherId && samePublication &&
    cover.snapshotUrl==='https://api.bilibili.com/x/web-interface/view?bvid='+cover.bvid;
}
const coverPublications=new Set();
for (const cover of uploadCovers.covers) {
  const record=recordsByUrl.get(cover.publication);
  const songSource=songPublications.has(cover.publication) &&
    digestPattern.test(cover.sourceSha256) && digestPattern.test(cover.descriptionSha256) &&
    cover.publisherUrl===`https://space.bilibili.com/${cover.publisherId}` &&
    cover.declaredImage?.replace(/^http:/,'https:')===cover.imageUrl;
  if (!/^BV[a-zA-Z0-9]{10}$/.test(cover.bvid) || cover.publication!==`https://www.bilibili.com/video/${cover.bvid}/` ||
      !(record ? await uploadMatchesRecord(cover,record) : songSource) ||
      (cover.sourceSha256!==undefined && !songSource) || coverPublications.has(cover.publication) ||
      (!record && cover.snapshotUrl!=='https://api.bilibili.com/x/web-interface/view?bvid='+cover.bvid) ||
      cover.httpStatus!==200 || cover.code!==0 || !cover.title?.trim() || !cover.publisher?.trim() ||
      !Number.isSafeInteger(cover.publisherId) || cover.publisherId<=0 || !Number.isSafeInteger(cover.pubdate) || cover.pubdate<=0 ||
      !/^https:\/\/i\d+\.hdslb\.com\/bfs\/archive\/[a-f0-9]{40}\.(png|jpe?g|webp)$/.test(cover.imageUrl) ||
      !/^[a-f0-9]{64}$/.test(cover.sha256) || ![cover.width,cover.height,cover.bytes].every(x=>Number.isSafeInteger(x)&&x>0) ||
      !(Date.parse(cover.imageObservedAt)>=Date.parse(cover.observedAt) && Date.parse(cover.observedAt)>=cover.pubdate*1000)) {
    throw new Error('Invalid original upload cover evidence: '+cover.bvid);
  }
  coverPublications.add(cover.publication);
}
const pendingCoverIds=new Set();
for (const row of uploadCovers.pending) {
  const record=recordsByUrl.get(`https://www.bilibili.com/video/${row.bvid}/`);
  const placeholder=row.reason==='platform-placeholder' && row.httpStatus===200 && row.code===0 &&
    /^https:\/\/i\d+\.hdslb\.com\/bfs\/archive\/transparent\.png$/.test(row.returnedImageUrl);
  const blankImage=row.reason==='blank-cdn-image' && row.httpStatus===200 && row.code===0 &&
    /^https:\/\/i\d+\.hdslb\.com\/bfs\/archive\/[a-f0-9]{40}\.png$/.test(row.returnedImageUrl) &&
    /^[a-f0-9]{64}$/.test(row.imageSha256) &&
    [row.width,row.height,row.bytes].every(value=>Number.isSafeInteger(value)&&value>0) &&
    Date.parse(row.imageObservedAt)>=Date.parse(row.observedAt);
  const unavailable=row.reason==='source-unavailable' && Number.isInteger(row.httpStatus) &&
    (row.httpStatus!==200 || (Number.isInteger(row.code) && row.code!==0));
  if (!record || coverPublications.has(record.url) || pendingCoverIds.has(row.bvid) ||
      row.snapshotUrl!=='https://api.bilibili.com/x/web-interface/view?bvid='+row.bvid ||
      (row.sourceSha256!==undefined && !digestPattern.test(row.sourceSha256)) ||
      !Number.isFinite(Date.parse(row.observedAt)) || !(placeholder || blankImage || unavailable)) {
    throw new Error('Invalid pending upload cover: '+row.bvid);
  }
  pendingCoverIds.add(row.bvid);
}
// A first-frame link is separate from the publisher's cover. Retain the failed cover
// observation until a real cover is available, then retire the fallback.
for (const frame of uploadCovers.bilibiliFirstFrames) {
  const record=recordsByUrl.get(frame.publication);
  const pending=uploadCovers.pending.find(row=>row.bvid===frame.bvid);
  const review=await readEvidence(frame.evidence,resourceRoot);
  const observed=review.frames?.find(row=>row.publication===frame.publication);
  const image=observed?.image;
  if (record?.category!=='animation' || record.bvid!==frame.bvid ||
      coverPublications.has(frame.publication) || !pending ||
      !['platform-placeholder','blank-cdn-image'].includes(pending.reason) ||
      review.method!==uploadCovers.method || review.usage!=='external-link-only' ||
      observed?.bvid!==frame.bvid || observed.sourceTitle!==record.sourceTitle ||
      observed.publisher!==record.publisher || observed.pubdate*1000!==Date.parse(record.publishedAt) ||
      observed.source?.url!==pending.snapshotUrl || observed.source.httpStatus!==200 || observed.code!==0 ||
      observed.source.sha256!==pending.sourceSha256 || !digestPattern.test(observed.source.sha256) ||
      observed.source.accessedAt!==pending.observedAt || observed.reason!==pending.reason ||
      observed.returnedCover?.url!==pending.returnedImageUrl ||
      (pending.imageSha256 && observed.returnedCover.sha256!==pending.imageSha256) ||
      observed.field!=='data.pages[0].first_frame' || observed.page!==1 ||
      !Number.isSafeInteger(observed.cid) || observed.cid<=0 ||
      !/^https:\/\/i\d+\.hdslb\.com\/bfs\/storyff\/[a-zA-Z0-9_-]+\.jpg$/.test(frame.imageUrl) ||
      observed.firstFrame?.replace(/^http:/,'https:')!==frame.imageUrl ||
      image?.url!==frame.imageUrl || image.httpStatus!==200 || !digestPattern.test(image.sha256) ||
      ![image.width,image.height,image.bytes].every(n=>Number.isSafeInteger(n)&&n>1) ||
      !(Date.parse(image.accessedAt)>=Date.parse(pending.observedAt)) ||
      observed.directAccess?.url!==frame.imageUrl || observed.directAccess.httpStatus!==200 ||
      observed.directAccess.sha256!==image.sha256) {
    throw new Error('Invalid external video first frame: '+frame.publication);
  }
  coverPublications.add(frame.publication);
}
const bilibiliPostImage=/^https:\/\/i\d+\.hdslb\.com\/bfs\/(?:new_dyn|album|article)\/[a-zA-Z0-9_.-]+\.(png|jpe?g|webp)$/;
for (const record of resources.records) {
  const links=record.relations.filter(link=>link.role==='creator-post-image');
  if(!links.length) continue;
  const source=await readEvidence(record.evidence,resourceRoot);
  const review=source.postArtworkReview;
  const files=review?.files?.filter(file=>file.linked) ?? [];
  if(record.category!=='sources' || !/^https:\/\/www\.bilibili\.com\/opus\/\d+$/.test(record.url) ||
     review?.publication!==record.url || review.httpStatus!==200 ||
     review.publisher!==record.publisher || !digestPattern.test(review.documentSha256) ||
     !Number.isFinite(Date.parse(review.observedAt)) || files.length!==links.length) {
    throw new Error('Invalid image source review: '+record.id);
  }
  let previousPosition=0;
  for(const [index,file] of files.entries()) {
    if(!bilibiliPostImage.test(file.url) || file.url!==links[index].url || file.httpStatus!==200 ||
       !Number.isSafeInteger(file.position) || file.position<=previousPosition || !digestPattern.test(file.sha256) ||
       ![file.bytes,file.width,file.height].every(value=>Number.isSafeInteger(value)&&value>0) ||
       !(Date.parse(file.observedAt)>=Date.parse(review.observedAt))) {
      throw new Error('Image source link differs from the reviewed file: '+record.id);
    }
    previousPosition=file.position;
  }
}
for (const cover of uploadCovers.bilibiliPostImages) {
  const record=recordsByUrl.get(cover.publication);
  const linked=cover.sourceUrl!==undefined;
  const sourceUrl=cover.sourceUrl??cover.publication;
  const article=cover.source==='bilibili-opus-article';
  const declaration=cover.declaredImage?.replace(/^(?:https?:)?\/\//,'https://');
  const original=article ? declaration?.split('@')[0] : declaration;
  if (!record || record.category!=='sources' || coverPublications.has(cover.publication) ||
      !/^[1-9]\d*$/.test(cover.postId) || sourceUrl!==`https://www.bilibili.com/opus/${cover.postId}` ||
      cover.requestUrl!==`https://api.bilibili.com/x/polymer/web-dynamic/v1/detail?id=${cover.postId}` ||
      (!linked && cover.author!==record.publisher) || ![cover.authorId,cover.pubdate,cover.position].every(value=>Number.isSafeInteger(value)&&value>0) ||
      cover.httpStatus!==200 || cover.code!==0 || cover.imageHttpStatus!==200 ||
      (article ? cover.sourceDocument!==cover.publication || !digestPattern.test(cover.sourceDocumentSha256) : cover.source!=='bilibili-opus-detail') ||
      !bilibiliPostImage.test(cover.imageUrl) || original!==cover.imageUrl ||
      !digestPattern.test(cover.bodySha256) || !digestPattern.test(cover.sha256) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      !(Date.parse(cover.imageObservedAt)>=Date.parse(cover.observedAt) && Date.parse(cover.observedAt)>=cover.pubdate*1000) ||
      (!linked && record.publicationDate && likesObservedDate.format(new Date(cover.pubdate*1000))!==record.publicationDate)) {
    throw new Error('Invalid Bilibili post image evidence: '+cover.publication);
  }
  if (linked && !await matchesLinkedPostArtwork(cover,record)) {
    throw new Error('Bilibili post image differs from the linked creator publication: '+cover.publication);
  }
  if (cover.previousDigest!==undefined) {
    const earlier=await readEvidence(record.evidence,resourceRoot);
    if (cover.previousDigest!==cover.sha256 || !hasRetainedFile(earlier,[cover.imageUrl],cover.sha256)) {
      throw new Error('Bilibili post image differs from the retained artwork: '+cover.publication);
    }
  }
  coverPublications.add(cover.publication);
}

const notePublication = /^(https:\/\/note\.com\/[a-zA-Z0-9_]+)\/n\/n[0-9a-f]+$/;
const noteImage = /^https:\/\/assets\.st-note\.com\/production\/uploads\/images\/\d+\/rectangle_large_type_2_[0-9a-f]+\.(jpe?g|png|webp)$/;
const noteFigureImage = /^https:\/\/assets\.st-note\.com\/img\/\d+-[A-Za-z0-9_-]+\.(jpe?g|png|webp|gif)$/;
const noteLegacyFigureImage = /^https:\/\/assets\.st-note\.com\/production\/uploads\/images\/\d+\/picture_pc_[0-9a-f]+\.(jpe?g|png|webp|gif)$/;
for (const cover of uploadCovers.noteCovers) {
  const record=recordsByUrl.get(cover.publication);
  const [imagePath, imageQuery]=cover.imageUrl.split('?');
  const articleUrl=record?.promptLanguage==='ja' ? cover.publication.split('#')[0] : cover.publication;
  const responsive=cover.kind==='responsive-header';
  const validImage=cover.kind==='article-figure'
    ? noteFigureImage.test(cover.imageUrl) && !cover.imageUrl.endsWith('.gif') && cover.declaredImage?.split('?')[0]===cover.imageUrl
    : noteImage.test(imagePath) && cover.shareImage?.split('?')[0]===imagePath &&
      cover.headerImage?.split('?')[0]===imagePath &&
      (responsive ? /^width=[1-9]\d{0,3}$/.test(imageQuery) && cover.imageUrl===`${imagePath}?${imageQuery}` :
        cover.kind===undefined && cover.imageUrl===imagePath);
  if (!record || coverPublications.has(cover.publication) ||
      articleUrl.match(notePublication)?.[1]!==cover.publisherUrl ||
      !cover.publisher?.trim() || !cover.title?.trim() ||
      cover.httpStatus!==200 || cover.imageHttpStatus!==200 ||
      !validImage ||
      !digestPattern.test(cover.htmlSha256) || !digestPattern.test(cover.sha256) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      !(Date.parse(cover.imageObservedAt)>=Date.parse(cover.observedAt) && Date.parse(cover.observedAt)>=Date.parse(cover.publishedAt))) {
    throw new Error('Invalid note.com upload cover evidence: '+cover.publication);
  }
  const observation=JSON.parse(await readFile(record.evidence.path,'utf8'));
  if (record.promptLanguage==='ja') assertCreatorPrompt(record,observation,cover);
  const recordedTime=observation.publishedAt ?? observation.publicationTime;
  const samePublicationTime=recordedTime
    ? Date.parse(recordedTime)===Date.parse(cover.publishedAt)
    : cover.publishedAt.endsWith('+09:00') && cover.publishedAt.slice(0,10)===record.publicationDate;
  if (observation.url!==record.url || !samePublicationTime) {
    throw new Error('Note.com cover differs from retained publication: '+cover.publication);
  }
  if (responsive) {
    const { metadata, rendered, direct, image }=observation.cover ?? {};
    if (metadata?.canonical!==record.url || metadata.share!==cover.shareImage || metadata.declared!==cover.headerImage ||
        metadata.current!==cover.imageUrl || observation.htmlSha256!==cover.htmlSha256 ||
        ![rendered,direct].every(response=>response?.url===cover.imageUrl && response.httpStatus===200 && response.sha256===cover.sha256) ||
        image?.url!==cover.imageUrl || image.sha256!==cover.sha256 || image.bytes!==cover.bytes ||
        image.width!==cover.width || image.height!==cover.height ||
        image.observedAt!==cover.imageObservedAt) {
      throw new Error('Note.com responsive cover differs from retained browser observations: '+cover.publication);
    }
  }
  if (observation.figureReview) {
    const review=observation.figureReview;
    const figures=new Map(review.figures.map(figure => [figure.url,figure]));
    const links=record.relations.filter(link => link.role==='creator-original-file');
    if (review.publication!==record.url || review.canonical!==record.url || review.publicationHttpStatus!==200 ||
        !digestPattern.test(review.publicationHtmlSha256) || !Number.isFinite(Date.parse(review.publicationObservedAt)) ||
        !links.length || links.some(link => {
          const figure=figures.get(link.url);
          return !figure || !(noteFigureImage.test(figure.url) || noteLegacyFigureImage.test(figure.url)) ||
            figure.publishedUrl?.split('?')[0]!==figure.url ||
            figure.httpStatus!==200 || !digestPattern.test(figure.sha256) ||
            ![figure.width,figure.height,figure.bytes].every(value => Number.isSafeInteger(value) && value>0) ||
            !(Date.parse(figure.observedAt)>=Date.parse(review.publicationObservedAt));
        })) {
      throw new Error('Note.com figure links differ from the retained original publication: '+cover.publication);
    }
  }
  coverPublications.add(cover.publication);
}
for (const record of resources.records) {
  if (record.promptLanguage && (record.promptLanguage!=='ja' || !uploadCovers.noteCovers.some(c=>c.publication===record.url))) {
    throw new Error('Missing reviewed prompt source or cover: '+record.id);
  }
}
const pendingNotePublications=new Set();
for (const row of uploadCovers.notePending) {
  if (!recordsByUrl.has(row.publication) || !notePublication.test(row.publication) ||
      coverPublications.has(row.publication) || pendingNotePublications.has(row.publication) ||
      row.httpStatus!==200 || row.reason!=='no-published-header' || !row.title?.trim() ||
      !Number.isFinite(Date.parse(row.observedAt)) || !digestPattern.test(row.htmlSha256) ||
      noteImage.test(row.structuredImage)) {
    throw new Error('Invalid pending note.com cover: '+row.publication);
  }
  pendingNotePublications.add(row.publication);
}
function githubCoverDeclarationMatches(cover, rawReadme) {
  const declaration=cover.imageDeclaration;
  if (declaration===`- \`${cover.assetPath}\`：封面`) return true;
  const markdownImage=/^!\[[^\]\n]*\]\(\s*<?([^<>\s()]+)>?(?:\s+"[^"\n]*")?\s*\)$/;
  const source=declaration?.match(/<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/i)?.[1] ??
    declaration?.match(markdownImage)?.[1] ??
    (cover.kind==='source-artwork' ? (
      declaration?.match(/^\|\s+\[[^\]\n]+\]\(([^<>\s()]+)\)\s*\|/)?.[1] ??
      declaration?.match(/^\|\s+`([^<>\s`]+)`\s*\|/)?.[1]
    ) : undefined);
  const listedFiles=cover.kind==='source-artwork' && declaration?.startsWith('- [')
    ? Array.from(declaration.matchAll(/\[[^\]\n]+\]\(([^<>\s()]+)\)/g),match=>match[1])
    : [];
  const tableImages=declaration?.startsWith('|')
    ? declaration.split('|').map(cell=>cell.trim().match(markdownImage)?.[1])
    : [];
  return [source,...listedFiles,...tableImages].some(file=>file && URL.canParse(file,rawReadme) &&
    new URL(file,rawReadme).href===cover.imageUrl);
}

function hasRetainedFile(value, urls, expectedDigest, expectedBlob, requireBlob=false) {
  if (!value || typeof value!=='object') return false;
  if ([value.url,value.rawUrl,value.imageUrl].some(url=>urls.includes(url)) &&
      (value.sourceSha256 ?? value.sha256)===expectedDigest) {
    const blob=value.gitBlobSha ?? value.gitBlobSha1 ?? value.gitBlob ?? value.blobSha ?? value.blob;
    return blob===expectedBlob || (blob===undefined && !requireBlob);
  }
  return Object.values(value).some(entry=>hasRetainedFile(entry,urls,expectedDigest,expectedBlob,requireBlob));
}

async function matchesLinkedPostArtwork(cover, record) {
  if (record.usage!=='source-only' || cover.source!=='bilibili-opus-detail' ||
      !record.relations.some(link=>link.role==='creator-publication' && link.url===cover.sourceUrl)) return false;
  const earlier=await readEvidence(record.evidence,resourceRoot);
  const proof=await readEvidence(cover.attachmentEvidence,resourceRoot);
  const source=proof.sources?.find(row=>row.id===record.id && row.publication===record.url);
  const post=source?.creatorPost;
  const index=source?.galleryIndex;
  const archive=source?.cataloguedArchive;
  const selected=post?.imageMatches?.find(item=>item.url===cover.imageUrl);
  const declaredArchive=index?.declaration?.text.match(/^- \[[^\]\n]+\]\((https:\/\/[^()\s]+)\)/)?.[1];
  return proof.method==='isolated-headless-google-chrome' && source?.publisher===record.publisher &&
    source.earlierEvidence?.path===record.evidence.path && source.earlierEvidence.sha256===record.evidence.sha256 &&
    index?.httpStatus===200 && index.documentPath==='gallery/README.md' &&
    index.commit===earlier.pinnedDocument?.commit &&
    record.relations.some(link=>link.role==='character-reference-index' && link.url===index.url) &&
    /^[a-f0-9]{40}$/.test(index.gitBlobSha) && digestPattern.test(index.sha256) &&
    hasRetainedFile(earlier,[index.rawUrl],index.sha256,index.gitBlobSha) &&
    Number.isSafeInteger(index.declaration.line) && index.declaration.line>0 &&
    archive?.url && declaredArchive===archive.url &&
    earlier.archiveItems?.some(item=>item.url===archive.url && item.sha256===archive.sha256) &&
    source.document.url===archive.url && source.document.httpStatus===200 &&
    source.document.facts.source.url===cover.sourceUrl &&
    source.document.facts.author.texts.includes(cover.author) &&
    post?.url===cover.sourceUrl && post.requestUrl===cover.requestUrl &&
    post.sha256===cover.bodySha256 && post.httpStatus===cover.httpStatus && post.code===cover.code &&
    post.publisher===cover.author && post.publisherId===cover.authorId && post.pubdate===cover.pubdate &&
    post.observedAt===cover.observedAt && selected?.position===cover.position &&
    selected.declaredImage===cover.declaredImage && selected.imageObservedAt===cover.imageObservedAt &&
    selected.sha256===cover.sha256 && selected.width===cover.width && selected.height===cover.height && selected.bytes===cover.bytes;
}

function isGithubImagePath(assetPath, preview, icon=false) {
  if (typeof assetPath!=='string' || (!/\.(png|jpe?g|webp|gif|svg)$/i.test(assetPath) && !(icon && /\.ico$/i.test(assetPath))) ||
      (!preview && /\.svg$/i.test(assetPath))) return false;
  try {
    return assetPath.split('/').every(segment=>{
      const decoded=decodeURIComponent(segment);
      return Boolean(decoded) && decoded!=='.' && decoded!=='..' && !/[\/\\\x00-\x1f\x7f]/.test(decoded) &&
        encodeURIComponent(decoded)===segment;
    });
  } catch { return false; }
}

function matchesGithubIssueArchive(cover, record, repository, original, submission) {
  const archive=original.artworks?.find(group=>group.url===cover.attachmentUrl);
  const member=archive?.files.find(entry=>entry.filename===submission?.member?.filename);
  const pinned=member?.pinned;
  const image=submission?.image;
  const inspected=submission?.archive;
  const assetPath=pinned?.path?.split('/').map(encodeURIComponent).join('/');
  return record.usage==='source-only' && original.url===record.url &&
    original.submission?.url===record.url && original.submission.number===cover.number &&
    original.submission.author===cover.account && submission?.id===record.id &&
    submission.publisher===record.publisher && submission.account===cover.account && submission.number===cover.number &&
    Boolean(submission.credit) && submission.credit===original.creditedName && record.publisher.includes(submission.credit) &&
    submission.bodySource==='rendered initial issue description' &&
    digestPattern.test(submission.bodySha256) && digestPattern.test(submission.htmlSha256) &&
    submission.earlierEvidence?.path===record.evidence.path && submission.earlierEvidence.sha256===record.evidence.sha256 &&
    submission.observedAt===cover.observedAt &&
    archive && inspected?.url===archive.url && inspected.httpStatus===200 &&
    inspected.sha256===archive.sourceSha256 && digestPattern.test(inspected.sha256) && inspected.bytes===archive.bytes &&
    Number.isFinite(Date.parse(inspected.observedAt)) &&
    member?.sourceSha256===cover.sha256 && member.bytes===cover.bytes &&
    member.width===cover.width && member.height===cover.height &&
    submission.member.sha256===cover.sha256 && submission.member.bytes===cover.bytes &&
    pinned && pinned.commit===original.pinnedCommit && /^[a-f0-9]{40}$/.test(pinned.commit) &&
    /^[a-f0-9]{40}$/.test(pinned.gitBlobSha) && isGithubImagePath(assetPath,false) &&
    pinned.url===`https://github.com/${repository}/blob/${pinned.commit}/${assetPath}` &&
    record.relations.some(link=>link.role==='pinned-artwork-example' && link.url===pinned.url) &&
    cover.imageUrl===`https://raw.githubusercontent.com/${repository}/${pinned.commit}/${assetPath}` &&
    pinned.rawUrl===cover.imageUrl && pinned.sourceSha256===cover.sha256 &&
    image?.url===cover.imageUrl && image.blobUrl===pinned.url && image.commit===pinned.commit &&
    image.path===pinned.path && image.gitBlobSha===pinned.gitBlobSha &&
    image.httpStatus===cover.imageHttpStatus && Number.isFinite(Date.parse(image.observedAt)) &&
    image.sha256===cover.sha256 && image.bytes===cover.bytes && image.width===cover.width && image.height===cover.height;
}

for (const cover of uploadCovers.githubIssueImages) {
  const record=recordsByUrl.get(cover.publication);
  const issue=cover.publication.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/([1-9]\d*)$/);
  const attachmentUrl=cover.attachmentUrl??cover.imageUrl;
  const archiveAttachment=/^https:\/\/github\.com\/user-attachments\/files\/[1-9]\d*\/[\w.-]+\.zip$/i.test(attachmentUrl);
  if (record?.category!=='sources' || !issue || cover.number!==Number(issue[2]) ||
      coverPublications.has(cover.publication) || cover.imageHttpStatus!==200 ||
      (!archiveAttachment && !/^https:\/\/github\.com\/user-attachments\/assets\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(attachmentUrl)) ||
      !/^[a-z0-9-]+$/i.test(cover.account) || !digestPattern.test(cover.sha256) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      !Number.isFinite(Date.parse(cover.observedAt))) {
    throw new Error('Invalid GitHub issue attachment: '+cover.publication);
  }
  const original=await readEvidence(record.evidence,resourceRoot);
  const proof=await readEvidence(cover.attachmentEvidence,resourceRoot);
  const submission=proof.submissions?.find(row=>row.publication===cover.publication);
  if (archiveAttachment) {
    if (proof.method!=='isolated-headless-google-chrome' ||
        !matchesGithubIssueArchive(cover,record,issue[1],original,submission)) {
      throw new Error('GitHub archive image differs from the retained submission: '+cover.publication);
    }
    coverPublications.add(cover.publication);
    continue;
  }
  const author=original.authorAccount ?? original.creatorAccount ?? original.author ??
    original.issue?.author ?? original.issue?.username;
  const renderedIssue=submission?.bodySource==='rendered initial issue description' &&
    submission.id===record.id && submission.publisher===record.publisher && digestPattern.test(submission.htmlSha256);
  const legacy=renderedIssue ? original.submissions?.find(row=>row.url===record.url &&
    row.id===cover.number && row.creator===record.publisher) : undefined;
  const recordedAuthor=author?.toLowerCase()===cover.account.toLowerCase() || (!author && Boolean(legacy));
  const pinnedIssueImage=renderedIssue && original.issue?.attachmentUrl===attachmentUrl &&
    original.issue.attachmentSha256===original.pinned?.sourceSha256 ? original.pinned : undefined;
  const retained=[original.rawAttachment,...(original.files??[]),...(original.attachments??[])]
    .find(image=>image?.url===attachmentUrl || (renderedIssue && image?.originalUrl===attachmentUrl)) ??
    pinnedIssueImage ?? legacy?.assets?.find(image=>image.sourceSha256===cover.sha256);
  if (original.url!==cover.publication || !recordedAuthor ||
      (retained?.sourceSha256??retained?.sha256)!==cover.sha256 || retained.bytes!==cover.bytes ||
      retained.width!==cover.width || retained.height!==cover.height ||
      submission?.account!==cover.account || submission.number!==cover.number || submission.observedAt!==cover.observedAt ||
      submission.priorEvidence?.sha256!==record.evidence.sha256 || !digestPattern.test(submission.bodySha256) ||
      submission.image?.url!==attachmentUrl || submission.image.sha256!==cover.sha256) {
    throw new Error('GitHub attachment differs from the retained submission: '+cover.publication);
  }
  if (cover.attachmentUrl!==undefined) {
    const pinned=pinnedIssueImage;
    const display=submission.pinnedDelivery;
    const assetPath=pinned?.path?.split('/').map(encodeURIComponent).join('/');
    if (!pinned || pinned.repo!==issue[1] || !/^[a-f0-9]{40}$/.test(pinned.commit) ||
        !/^[a-f0-9]{40}$/.test(pinned.gitBlobSha) || !isGithubImagePath(assetPath,false) ||
        cover.imageUrl!==`https://raw.githubusercontent.com/${pinned.repo}/${pinned.commit}/${assetPath}` ||
        pinned.rawUrl!==cover.imageUrl || pinned.sourceSha256!==cover.sha256 ||
        display?.url!==cover.imageUrl || display.commit!==pinned.commit || display.path!==pinned.path ||
        display.sha256!==cover.sha256 || display.gitBlobSha!==pinned.gitBlobSha ||
        display.bytes!==cover.bytes || display.httpStatus!==200 || !Number.isFinite(Date.parse(display.observedAt))) {
      throw new Error('Pinned GitHub attachment differs from the source image: '+cover.publication);
    }
  }
  coverPublications.add(cover.publication);
}

const hatenaArticle = /^https:\/\/([a-z0-9-]+)\.hatenablog\.com\/entry\/\d{4}\/\d{2}\/\d{2}\/\d{6}$/;
const hatenaImage = /^https:\/\/cdn-ak\.f\.st-hatena\.com\/images\/fotolife\/([a-z0-9])\/([a-z0-9-]+)\/\d{8}\/\d{14}\.(?:png|jpe?g|webp)$/;
for (const cover of uploadCovers.hatenaPostImages) {
  const record = recordsByUrl.get(cover.publication);
  const account = cover.publication.match(hatenaArticle)?.[1];
  const image = cover.imageUrl.match(hatenaImage);
  if (record?.category !== 'sources' || !account || image?.[2] !== account || image[1] !== account[0] ||
      coverPublications.has(cover.publication) || cover.publisher !== record.publisher ||
      !digestPattern.test(cover.sha256) || !Number.isFinite(Date.parse(cover.observedAt)) ||
      ![cover.width, cover.height, cover.bytes].every(value => Number.isSafeInteger(value) && value > 0)) {
    throw new Error('Invalid Hatena article image: ' + cover.publication);
  }
  const original = await readEvidence(record.evidence, resourceRoot);
  const proof = await readEvidence(cover.attachmentEvidence, resourceRoot);
  const article = proof.articles?.find(row => row.publication === cover.publication);
  const retained = [original.file, ...(original.files ?? [])].find(file => file?.url === cover.imageUrl);
  const credited = (original.attribution ?? original.credit ?? []).some(entry =>
    entry.name === cover.publisher && entry.publication === cover.publication &&
    entry.url === new URL('/', cover.publication).href);
  if (original.url !== cover.publication || !credited || retained?.sourceSha256 !== cover.sha256 ||
      retained.width !== cover.width || retained.height !== cover.height || retained.bytes !== cover.bytes ||
      article?.publisher !== cover.publisher || article.observedAt !== cover.observedAt ||
      article.priorEvidence?.sha256 !== record.evidence.sha256 || article.document?.url !== cover.publication ||
      article.document.httpStatus !== 200 || !digestPattern.test(article.document.sha256) ||
      ![article.document.declaration?.src, article.document.declaration?.source].includes(cover.imageUrl) ||
      article.image?.url !== cover.imageUrl || article.image.httpStatus !== 200 ||
      article.image.sha256 !== cover.sha256 || article.image.width !== cover.width ||
      article.image.height !== cover.height || article.image.bytes !== cover.bytes) {
    throw new Error('Hatena image differs from its retained original article: ' + cover.publication);
  }
  coverPublications.add(cover.publication);
}

async function matchesGithubSourceArtwork(cover, record) {
  const pinned=cover.publication.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/(.+\.md)$/);
  const artwork=cover.kind==='source-artwork';
  if (!pinned || record?.category!=='sources' || record.usage!=='source-only' ||
      cover.publisher!==record.publisher || cover.commit!==pinned[2] ||
      (!artwork && cover.sourceUrl!==undefined) || cover.storage!==undefined ||
      !isGithubImagePath(cover.assetPath,false) || cover.imageHttpStatus!==200 ||
      ![cover.bytes,cover.width,cover.height].every(value=>Number.isSafeInteger(value) && value>0) ||
      !Number.isFinite(Date.parse(cover.imageObservedAt))) return false;

  const [,repository,commit,documentPath]=pinned;
  const rawRoot=`https://raw.githubusercontent.com/${repository}/${commit}/`;
  const blobRoot=`https://github.com/${repository}/blob/${commit}/`;
  const proof=await readEvidence(cover.previewEvidence,resourceRoot);
  const source=proof.sources?.find(entry=>entry.publication===record.url);
  const document=source?.document;
  const image=source?.image;
  if (proof.method!=='isolated-headless-google-chrome' || source?.id!==record.id ||
      source.publisher!==record.publisher || source.earlierEvidence?.path!==record.evidence.path ||
      source.earlierEvidence?.sha256!==record.evidence.sha256 ||
      document?.url!==(cover.sourceUrl??record.url) || document.commit!==commit || document.httpStatus!==200 ||
      !/^[a-f0-9]{40}$/.test(document.gitBlobSha) || !digestPattern.test(document.sourceSha256) ||
      image?.rawUrl!==rawRoot+cover.assetPath || image.rawUrl!==cover.imageUrl || image.commit!==commit ||
      image.httpStatus!==200 || image.accessedAt!==cover.imageObservedAt ||
      !/^[a-f0-9]{40}$/.test(cover.imageGitBlob) || image.gitBlobSha!==cover.imageGitBlob ||
      !digestPattern.test(cover.sha256) || image.sourceSha256!==cover.sha256 ||
      image.bytes!==cover.bytes || image.width!==cover.width || image.height!==cover.height) return false;

  const original=await readEvidence(record.evidence,resourceRoot);
  const documentSegments=document.path.split('/');
  const encodedDocument=documentSegments.map(encodeURIComponent).join('/');
  if (documentSegments.some(part=>!part || part==='.' || part==='..') ||
      document.url!==blobRoot+encodedDocument || document.rawUrl!==rawRoot+encodedDocument ||
      image.path.split('/').map(encodeURIComponent).join('/')!==cover.assetPath) return false;
  const retainedDocument=hasRetainedFile(original,[document.rawUrl],document.sourceSha256,document.gitBlobSha,!artwork);
  const retainedImage=hasRetainedFile(original,[image.rawUrl],cover.sha256,cover.imageGitBlob,true);
  if (artwork) {
    const rosterText=source.artworkRoster?.text;
    const roster=rosterText?.match(/\[[^\]\n]+\]\((?:\.\/)?((?:[\p{L}\p{N}_-]+\/)*[\p{L}\p{N}_-]+)\/\)/u)?.[1] ??
      rosterText?.match(/\[[^\]\n]+\]\(\.\/([\p{L}\p{N}_-]+)\)/u)?.[1] ??
      rosterText?.match(/`([\p{L}\p{N}_-]+)\/`/u)?.[1];
    const rosterFolder=roster && new URL(roster.split('/').map(encodeURIComponent).join('/')+'/',document.rawUrl).href;
    const parent=document.path.slice(0,document.path.lastIndexOf('/')+1);
    const namedInRoster=!rosterFolder && (source.selectionRole??'creator-file')==='creator-file' &&
      parent && image.path.startsWith(parent) &&
      rosterText?.includes('`'+image.path.split('/').at(-1)+'`');
    const inRoster=rosterFolder ? image.rawUrl.startsWith(rosterFolder) : namedInRoster;
    if (inRoster && retainedDocument && retainedImage && !cover.sourceUrl && encodedDocument===documentPath) {
      const relation=record.relations.find(link=>link.url===image.url && link.role===(
        source.selectionRole??'creator-file'
      ));
      const notes=source.rightsEvidence??source.licenseEvidence;
      const authorship=relation?.role==='creator-file'
        ? source.artistEvidence?.text.includes(record.publisher) && notes?.text.includes('CC BY-NC-SA 4.0')
        : ['creator-publication','pinned-document','production-artwork'].includes(relation?.role) &&
          source.artistEvidence?.text.trim() && source.rightsEvidence?.text.trim() &&
          !source.ownershipExclusions?.some(row=>row.text.includes('`'+image.path+'`'));
      return image.url===blobRoot+cover.assetPath &&
        [source.artworkRoster,source.artistEvidence,notes].every(row=>Number.isSafeInteger(row?.line) && row.line>0) &&
        Boolean(authorship);
    }
    const identicalReference=source.identicalReferenceUrl;
    const retainedReference=identicalReference?.startsWith(rawRoot) &&
      isGithubImagePath(identicalReference.slice(rawRoot.length),false) &&
      hasRetainedFile(original,[identicalReference],cover.sha256,cover.imageGitBlob,true);
    const credits=source.credits;
    const creditedCover=encodedDocument===documentPath && credits?.path==='CREDITS.md' && credits.commit===commit &&
      credits.rawUrl===rawRoot+'CREDITS.md' && credits.appliesTo===image.path &&
      credits.httpStatus===200 && /^[a-f0-9]{40}$/.test(credits.gitBlobSha) &&
      digestPattern.test(credits.sourceSha256) && Number.isSafeInteger(credits.line) && credits.line>0 &&
      Boolean(credits.creditedArtist?.trim() && credits.license?.trim() && credits.scope?.trim());
    const terms=source.publicationTerms;
    const termsPath=terms?.path?.split('/').map(encodeURIComponent).join('/');
    const retainedTerms=terms?.rawUrl===rawRoot+termsPath && terms.url===blobRoot+termsPath &&
      terms.commit===commit && terms.httpStatus===200 && /^[a-f0-9]{40}$/.test(terms.gitBlobSha) &&
      digestPattern.test(terms.sourceSha256) &&
      hasRetainedFile(original,[terms.rawUrl],terms.sourceSha256,terms.gitBlobSha);
    const index=source.releaseIndex;
    const linkedPath=index?.declaration?.text?.match(/\[[^\]\n]+\]\(([^<>\s()]+\/)\)/)?.[1];
    const folder=linkedPath && URL.parse(linkedPath,index.rawUrl);
    const documentedRelease=retainedTerms && index?.rawUrl===rawRoot+documentPath &&
      index.url===record.url && /^[a-f0-9]{40}$/.test(index.gitBlobSha) &&
      Number.isSafeInteger(index.declaration?.line) && index.declaration.line>0 &&
      hasRetainedFile(original,[index.rawUrl],index.sourceSha256,index.gitBlobSha) &&
      folder && !folder.search && !folder.hash && folder.href.startsWith(rawRoot) && folder.href!==rawRoot &&
      document.rawUrl===folder.href+'README.md' &&
      image.rawUrl.startsWith(folder.href) && terms.rawUrl.startsWith(folder.href);
    const publicationMatches=cover.sourceUrl===undefined || (cover.sourceUrl!==record.url &&
      /\.(md|html)$/i.test(document.path) && (retainedDocument || documentedRelease));
    return publicationMatches && (retainedImage || retainedReference || creditedCover || retainedTerms) &&
      (retainedDocument || documentedRelease ||
        (original.pinnedArchive?.repository===repository && original.pinnedArchive.commit===commit)) &&
      /^[1-9]\d*$/.test(String(source.declaration?.line)) && source.declaration.text===cover.imageDeclaration &&
      githubCoverDeclarationMatches(cover,document.rawUrl);
  }
  const parent=document.path.slice(0,document.path.lastIndexOf('/')+1);
  return Boolean(retainedImage && encodedDocument===documentPath && parent && image.path.startsWith(parent) &&
    source.artworkRoster?.text===`- \`${image.path.slice(parent.length)}\`` &&
    source.licenseEvidence?.text.includes(record.publisher) && source.licenseEvidence.text.includes('CC BY-NC-SA 4.0') &&
    retainedDocument);
}

for (const cover of uploadCovers.githubCovers) {
  const record=recordsByUrl.get(cover.publication);
  if (cover.kind==='character-sheet' || cover.kind==='source-artwork') {
    if (coverPublications.has(cover.publication) || !await matchesGithubSourceArtwork(cover,record)) {
      throw new Error('GitHub source artwork differs from the retained declaration: '+cover.publication);
    }
    coverPublications.add(cover.publication);
    continue;
  }
  const match=cover.publication.match(/^https:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/blob\/([0-9a-f]{40})\/((?:[a-zA-Z0-9_.-]+\/)*README(?:[._-][a-zA-Z0-9_-]+)?\.md)$/);
  const [repository,commit,readmePath]=match?.slice(1) ?? [];
  const rawRoot=`https://raw.githubusercontent.com/${repository}/${commit}/`;
  const rawReadme=rawRoot+readmePath;
  const preview=cover.kind==='project-preview';
  const icon=cover.kind==='project-icon';
  const documented=preview || icon;
  const lfs=cover.storage==='git-lfs';
  const imageRoot=lfs ? `https://media.githubusercontent.com/media/${repository}/${commit}/` : rawRoot;
  if (!record || !commit || readmePath.split('/').some(segment=>segment==='.' || segment==='..') ||
      coverPublications.has(cover.publication) || cover.commit!==commit ||
      cover.publisher!==record.publisher || cover.imageHttpStatus!==200 ||
      (cover.kind!==undefined && !documented) || !isGithubImagePath(cover.assetPath,documented,icon) ||
      (cover.sourceUrl!==undefined && !documented) ||
      (cover.storage!==undefined && (!lfs || !preview)) || cover.imageUrl!==imageRoot+cover.assetPath ||
      !/^[0-9a-f]{40}$/.test(cover.imageGitBlob) || !digestPattern.test(cover.sha256) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      !Number.isFinite(Date.parse(cover.imageObservedAt))) {
    throw new Error('Invalid GitHub upload cover evidence: '+cover.publication);
  }
  const observation=await readEvidence(cover.previewEvidence ?? record.evidence,resourceRoot);
  if (documented) {
    const source=cover.previewEvidence && observation.publication!==record.url
      ? observation.projects?.find(project=>project.publication===record.url)
      : observation;
    const pointer=source?.pointer;
    const image=source?.image;
    const matchesLfs=pointer?.url===rawRoot+cover.assetPath && pointer.gitBlob===cover.imageGitBlob &&
      digestPattern.test(pointer.sha256) && pointer.oid===`sha256:${cover.sha256}` && pointer.size===cover.bytes &&
      image?.url===cover.imageUrl && image.sha256===cover.sha256 && image.bytes===cover.bytes &&
      image.width===cover.width && image.height===cover.height;
    const matches=lfs ? matchesLfs : hasRetainedFile(source,[cover.imageUrl],cover.sha256,cover.imageGitBlob,true);
    if (!matches) {
      throw new Error('GitHub preview differs from the retained project artwork: '+cover.publication);
    }
    if (preview && cover.imageDeclaration!==undefined) {
      const document=source.document;
      const earlier=await readEvidence(record.evidence,resourceRoot);
      if (observation.method!=='isolated-headless-google-chrome' ||
          source.earlierEvidence?.path!==record.evidence.path || source.earlierEvidence.sha256!==record.evidence.sha256 ||
          document?.url!==record.url || document.rawUrl!==rawReadme ||
          document.commit!==commit || document.httpStatus!==200 ||
          !/^[a-f0-9]{40}$/.test(document.gitBlobSha) || !digestPattern.test(document.sha256) ||
          !hasRetainedFile(earlier,[rawReadme],document.sha256,document.gitBlobSha) ||
          !Number.isSafeInteger(source.declaration?.line) || source.declaration.line<=0 ||
          source.declaration.text!==cover.imageDeclaration || !githubCoverDeclarationMatches(cover,rawReadme)) {
        throw new Error('GitHub preview differs from the retained README declaration: '+cover.publication);
      }
    }
    if (icon || cover.sourceUrl!==undefined) {
      const document=source?.document;
      const declaration=source?.declaration;
      const blobRoot=`https://github.com/${repository}/blob/${commit}/`;
      const packageIcon=/^(?:[\w-]+\/)*package\.json$/.test(document?.path) &&
        ['build.mac.icon','build.win.icon','exports./icon'].includes(declaration?.field);
      const pluginIcon=document?.path==='plugin.json' && ['logo','icon'].includes(declaration?.field);
      const declaredIcon=icon && (packageIcon || pluginIcon) &&
        typeof declaration.value==='string' && URL.canParse(declaration.value,document.rawUrl) &&
        new URL(declaration.value,document.rawUrl).href===cover.imageUrl;
      const electronIcon=icon && document?.path==='src/main.js' && cover.assetPath==='assets/icon.png' &&
        declaration?.appRoot?.text==="const APP_DIR = path.join(__dirname, '..');" &&
        declaration?.iconPath?.text==="const ICON_PATH = path.join(APP_DIR, 'assets', 'icon.png');" &&
        declaration?.windowIcon?.text==='icon: ICON_PATH,' &&
        hasRetainedFile(source,[document.rawUrl],document.sha256,document.gitBlob,true);
      const packagedIconPath=declaration?.text?.match(/^--icon (assets\\[\w.-]+\.ico) `$/)?.[1].replaceAll('\\','/');
      const packagedIcon=icon && document?.path==='scripts/build_onedir.ps1' && packagedIconPath===cover.assetPath &&
        Number.isSafeInteger(declaration.line) && declaration.line>0 &&
        hasRetainedFile(source,[document.rawUrl],document.sha256,document.gitBlob,true);
      if (!cover.previewEvidence || !document ||
          !(/^(?:[\w-]+\/)*[\w.-]+\.(md|py)$/i.test(document.path) || declaredIcon || electronIcon || packagedIcon) ||
          cover.sourceUrl!==blobRoot+document.path || document.rawUrl!==rawRoot+document.path ||
          !/^[a-f0-9]{40}$/.test(document.gitBlob) || !digestPattern.test(document.sha256)) {
        throw new Error('GitHub project artwork needs a pinned source document: '+cover.publication);
      }
    }
  } else if (cover.previewEvidence || !githubCoverDeclarationMatches(cover,rawReadme) ||
      !/^[0-9a-f]{40}$/.test(cover.readmeGitBlob) || !digestPattern.test(cover.readmeSha256) ||
      !hasRetainedFile(observation,[record.url,rawReadme],cover.readmeSha256,cover.readmeGitBlob)) {
    throw new Error('GitHub cover differs from the retained project README: '+cover.publication);
  }
  coverPublications.add(cover.publication);
}

const publisherArticleImageOrigins = new Map([
  ['https://blog.github.com', ['https://blog.github.com']],
  ['https://news.microsoft.com', ['https://news.microsoft.com', 'https://sourceemea.thesourcemediaassets.com']],
  ['https://www.minimax.io', ['https://file.cdn.minimax.io']],
  ['https://www.krea.ai', ['https://s.krea.ai']],
  ['https://kiro.dev', ['https://kiro.dev']],
  ['https://www.gcores.com', ['https://image.gcores.com']],
  ['https://bookwalker.jp', ['https://c.bookwalker.jp']],
  ['https://zenn.dev', ['https://static.zenn.studio']],
  ['https://pixai.art', ['https://images-ng.pixai.art']],
  ['https://www.aplaybox.com', ['https://oss.aplaybox.com']],
  ['https://blend-s.jp', ['https://blend-s.jp']],
  ['https://yagakimi.com', ['https://yagakimi.com']],
  ['https://www.tbs.co.jp', ['https://www.tbs.co.jp']],
  ['https://music.ani-tone.com', ['https://music.ani-tone.com']],
  ['https://genshin.hoyoverse.com', ['https://fastcdn.hoyoverse.com']],
  ['https://anxmusic.lnk.to', ['https://linkstorage.linkfire.com']],
  ['https://majotabi.jp', ['https://majotabi.jp']],
  ['https://chaim-videogames.itch.io', ['https://img.itch.zone']],
  ['https://aihikiyose.com', ['https://static.readdy.ai']],
  ['https://aimbti.art', ['https://aimbti.art']],
  ['https://www.cho-kaguyahime.com', ['https://www.cho-kaguyahime.com']],
  ['https://manosaba.com', ['https://storage.googleapis.com']],
  ['https://xn--pssy23gqgbz2d718b.com', ['https://img.xn--pssy23gqgbz2d718b.com']],
]);

const publisherReleaseCovers=new Map([
  ['https://blend-s.jp/music/','https://blend-s.jp/assets/img/music/img_jk.jpg'],
  ['https://yagakimi.com/products/music.html','https://yagakimi.com/assets/music/op.png'],
  ['https://www.tbs.co.jp/anime/machikado/1st/goods/cd.html','https://www.tbs.co.jp/anime/machikado/1st/goods/img/cd_img_01.jpg'],
  ['https://music.ani-tone.com/release/YZPB-5032/','https://music.ani-tone.com/wp/wp-content/uploads/2016/08/YZPB5032X.jpg'],
  ['https://anxmusic.lnk.to/AjH3Y4','https://linkstorage.linkfire.com/medialinks/images/31391dba-20f8-4473-9268-85e20a266af9/artwork-440x440.jpg'],
  ['https://majotabi.jp/','https://majotabi.jp/assets/music/op-b.jpg'],
]);

function matchesRegisteredVideoCover(cover) {
  const original=uploadCovers.covers.find(entry=>entry.publication===cover.sourceUrl);
  return original && original.bvid===cover.bvid && original.imageUrl===cover.imageUrl && original.sha256===cover.sha256 &&
    original.publisherId===cover.publisherId && original.width===cover.width && original.height===cover.height &&
    original.bytes===cover.bytes;
}

async function matchesPinnedGalleryImage(cover, record, source) {
  const {archiveUrl, galleryUrl, document, archiveReadme, catalogued, image, creatorEvidence, creatorImage}=source;
  const isArchive=cover.sourceRole==='creator-gallery' && record.url===archiveUrl && cover.sourceUrl===galleryUrl;
  const isGallery=cover.sourceRole==='verified-archive-copy' && record.url===galleryUrl && cover.sourceUrl===archiveUrl;
  const archive=recordsByUrl.get(archiveUrl);
  const gallery=recordsByUrl.get(galleryUrl);
  const pinned=archiveUrl.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/README\.md$/);
  const artwork=galleryUrl.match(/^https:\/\/www\.pixiv\.net\/artworks\/([1-9]\d*)$/)?.[1];
  if ((!isArchive && !isGallery) || !pinned || !artwork || archive?.category!=='sources' || gallery?.category!=='sources' ||
      cover.publisher!==record.publisher || source.id!==record.id ||
      source.earlierEvidence?.path!==record.evidence.path || source.earlierEvidence.sha256!==record.evidence.sha256) return false;
  const [,repository,commit]=pinned;
  const rawRoot=`https://raw.githubusercontent.com/${repository}/${commit}/`;
  const archiveEvidence=await readEvidence(archive.evidence,resourceRoot);
  const galleryEvidence=await readEvidence(gallery.evidence,resourceRoot);
  if (archiveEvidence.pinnedDocument?.commit!==commit || archiveReadme.url!==rawRoot+'README.md' ||
      !hasRetainedFile(archiveEvidence,[archiveReadme.url],archiveReadme.sha256,archiveReadme.gitBlobSha) ||
      document.url!==rawRoot+'data/assets.json' || !/^[a-f0-9]{40}$/.test(document.gitBlobSha) ||
      document.httpStatus!==cover.httpStatus || document.observedAt!==cover.observedAt ||
      catalogued.source_url!==galleryUrl || cover.imageUrl!==rawRoot+catalogued.path ||
      !isGithubImagePath(catalogued.path,false) || !Array.isArray(catalogued.creators) ||
      !catalogued.creators.some(credit=>credit.startsWith(gallery.publisher)) ||
      catalogued.sha256!==cover.sha256 || catalogued.bytes!==cover.bytes ||
      catalogued.width!==cover.width || catalogued.height!==cover.height ||
      image.httpStatus!==cover.imageHttpStatus || image.observedAt!==cover.imageObservedAt ||
      image.width!==cover.width || image.height!==cover.height || !/^[a-f0-9]{40}$/.test(image.gitBlobSha) ||
      galleryEvidence.pageUrl!==galleryUrl || galleryEvidence.author!==gallery.publisher ||
      galleryEvidence.previousGalleryEvidence?.path!==creatorEvidence.path ||
      galleryEvidence.previousGalleryEvidence.sha256!==creatorEvidence.sha256) return false;
  const original=await readEvidence(creatorEvidence,resourceRoot);
  const position=creatorImage.position;
  const originalUrl=URL.parse(creatorImage.url);
  return original.url===galleryUrl && original.author===gallery.publisher && original.authorId===galleryEvidence.authorId &&
    Number.isSafeInteger(position) && position>0 && originalUrl?.origin==='https://i.pximg.net' &&
    originalUrl.pathname.startsWith('/img-original/') && originalUrl.pathname.endsWith(`/${artwork}_p${position-1}.jpg`) &&
    original.files?.some(file=>file.position===position && file.url===creatorImage.url && file.httpStatus===200 &&
      file.accessedAt===creatorImage.accessedAt && file.sourceSha256===cover.sha256 && file.bytes===cover.bytes &&
      file.width===cover.width && file.height===cover.height);
}

async function matchesDirectArtworkFile(cover, record, source) {
  const {document,image}=source;
  if (cover.sourceRole!=='source-publication' || cover.sourceUrl!==record.url || cover.publisher!==record.publisher ||
      source.id!==record.id || source.earlierEvidence?.path!==record.evidence.path ||
      source.earlierEvidence.sha256!==record.evidence.sha256 || document.url!==record.url ||
      document.sha256!==cover.sha256 || document.httpStatus!==cover.httpStatus || document.observedAt!==cover.observedAt ||
      image.httpStatus!==cover.imageHttpStatus || image.observedAt!==cover.imageObservedAt ||
      image.width!==cover.width || image.height!==cover.height) return false;
  const retained=await readEvidence(record.evidence,resourceRoot);
  if (retained.url!==record.url) return false;
  const github=record.url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/(.+)$/);
  if (github) {
    const [,repo,commit,path]=github;
    const file=retained.pinnedDocument;
    return isGithubImagePath(path,false) && file?.commit===commit && file.url===record.url &&
      file.path.split('/').map(encodeURIComponent).join('/')===path &&
      file.rawUrl===cover.imageUrl && cover.imageUrl===`https://raw.githubusercontent.com/${repo}/${commit}/${path}` &&
      file.sourceSha256===cover.sha256 && file.bytes===cover.bytes &&
      /^[a-f0-9]{40}$/.test(image.gitBlobSha) && file.gitBlobSha===image.gitBlobSha &&
      (file.accessedAt??retained.accessedAt)===document.observedAt && (file.httpStatus??retained.httpStatus)===document.httpStatus;
  }
  if (/^https:\/\/i\d+\.hdslb\.com\/bfs\/new_dyn\/[a-f0-9]{40}\.gif$/.test(record.url)) {
    const post=retained.creatorPost;
    const comment=retained.comment;
    const attachment=retained.files?.find(file=>file.url===record.url);
    const video=recordsByUrl.get(post?.url);
    if (cover.imageUrl!==record.url || video?.category!=='animation' || video.publisher!==record.publisher ||
        post.publisher!==record.publisher || post.bvid!==video.bvid ||
        !Number.isSafeInteger(post.publisherId) || post.publisherId<=0 ||
        post.evidence?.path!==video.evidence.path || post.evidence.sha256!==video.evidence.sha256 ||
        comment?.author!==post.publisher || comment.authorId!==post.publisherId ||
        comment.evidence?.reply?.authorId!==post.publisherId || comment.evidence.reply.threadId!==comment.threadId ||
        !record.relations.some(link=>link.role==='author-comment' && link.url===comment.url) ||
        attachment?.format!=='gif' || !Number.isSafeInteger(attachment.frames) || attachment.frames<=1 ||
        attachment.sourceSha256!==cover.sha256 ||
        attachment.bytes!==cover.bytes || attachment.width!==cover.width || attachment.height!==cover.height ||
        attachment.httpStatus!==document.httpStatus || attachment.observedAt!==document.observedAt) return false;
    const videoEvidence=await readEvidence(video.evidence,resourceRoot);
    return videoEvidence.metadata?.owner?.mid===post.publisherId && image.finalUrl===record.url;
  }
  return record.publisher==='Anthropic' && cover.imageUrl===record.url &&
    /^https:\/\/claude\.ai\/images\/clawd\/core\/[\w-]+\.(png|gif)$/.test(record.url) &&
    retained.officialFiles?.some(file=>file.url===record.url && file.finalUrl===cover.imageUrl &&
      file.sha256===cover.sha256 && file.bytes===cover.bytes && file.width===cover.width && file.height===cover.height &&
      file.httpStatus===document.httpStatus && file.accessedAt===document.observedAt);
}

async function matchesPixivPublisherPreview(cover, record, source) {
  const artworkId=record.url.match(/^https:\/\/www\.pixiv\.net\/artworks\/([1-9]\d*)$/)?.[1];
  const preview=URL.parse(cover.imageUrl);
  const {document,image,downloadCheck,originalAccess}=source;
  if (!artworkId || preview?.origin!=='https://embed.pixiv.net' || preview.pathname!=='/artwork.php' ||
      preview.username || preview.password || preview.hash ||
      !new RegExp('^\\?illust_id='+artworkId+'&mdate=\\d{10}$').test(preview.search) ||
      cover.sourceRole!=='source-publication' || cover.sourceUrl!==record.url || cover.publisher!==record.publisher ||
      source.id!==record.id || source.earlierEvidence?.path!==record.evidence.path ||
      source.earlierEvidence.sha256!==record.evidence.sha256 || document.url!==record.url ||
      document.httpStatus!==cover.httpStatus || document.observedAt!==cover.observedAt ||
      document.openGraphImage!==cover.imageUrl) return false;
  const retained=await readEvidence(record.evidence,resourceRoot);
  const firstPage=retained.pages?.find(page=>page.index===0);
  const creator=firstPage ? retained : retained.pixiv ??
    await readEvidence({kind:'browser-metadata-extract',...retained.previousEvidence},resourceRoot);
  const original=firstPage ? {url:firstPage.rawUrl,sourceSha256:firstPage.sourceSha256} :
    retained.pixiv?.original ?? retained.original;
  const authorId=String(creator.authorId??creator.userId);
  const observed=document.creator;
  const identityMatches=firstPage
    ? observed?.url===`https://www.pixiv.net/ajax/illust/${artworkId}?lang=zh` &&
      observed.httpStatus===200 && observed.id===authorId && observed.artworkId===artworkId &&
      String(retained.illustId)===artworkId && observed.title===creator.title &&
      observed.name?.trim() && document.title?.includes(observed.name) && digestPattern.test(observed.sha256) &&
      Number.isFinite(Date.parse(observed.observedAt))
    : document.title?.includes(record.publisher);
  const filename=artworkId+'.jpg';
  return retained.url===record.url && creator.url===record.url && creator.author===record.publisher &&
    /^[1-9]\d*$/.test(authorId) && identityMatches && document.title.includes(creator.title) &&
    original?.url===originalAccess?.finalUrl && originalAccess?.status===403 &&
    digestPattern.test(original?.sourceSha256) && image.sha256!==original.sourceSha256 &&
    digestPattern.test(originalAccess.sha256) && Number.isFinite(Date.parse(originalAccess.observedAt)) &&
    image.httpStatus===cover.imageHttpStatus && image.observedAt===cover.imageObservedAt &&
    image.width===cover.width && image.height===cover.height && image.mime==='image/jpeg' && image.format==='jpeg' &&
    image.contentDisposition===`attachment; filename="${filename}"; filename*=UTF-8''${filename}` &&
    downloadCheck?.url===cover.imageUrl && downloadCheck.filename===filename && downloadCheck.sha256===cover.sha256 &&
    Date.parse(downloadCheck.checkedAt)>=Date.parse(image.observedAt);
}

async function matchesRegisteredAlbumCover(cover, record, source) {
  const { document, earlierEvidence, image, tracklist }=source;
  const album=uploadCovers.musicPageCovers.find(entry=>entry.coverKind==='release' &&
    entry.publication===source.registeredRelease && entry.documentUrl===cover.sourceUrl && entry.imageUrl===cover.imageUrl);
  if (!album || source.id!==record.id || cover.publisher!==record.publisher ||
      earlierEvidence?.path!==record.evidence.path || earlierEvidence.sha256!==record.evidence.sha256 ||
      album.sha256!==cover.sha256 || album.bytes!==cover.bytes || album.width!==cover.width || album.height!==cover.height ||
      cover.title!==album.title || document.url!==cover.sourceUrl || document.httpStatus!==cover.httpStatus ||
      document.observedAt!==cover.observedAt || !document.title?.includes(album.title) ||
      !document.albumMeta?.some(entry=>entry.name===album.title && entry.byArtist?.some(artist=>artist.name===album.publisher)) ||
      !document.rawSrcset?.split(',').some(entry=>entry.trim().split(/\s+/)[0]===cover.imageUrl) ||
      image.httpStatus!==cover.imageHttpStatus || image.observedAt!==cover.imageObservedAt ||
      image.width!==cover.width || image.height!==cover.height) return false;
  const track=tracklist?.track;
  const albumId=Number(URL.parse(cover.sourceUrl)?.pathname.split('/').pop());
  const firstArtist=track?.artist?.split(' & ')[0];
  if (!Number.isSafeInteger(albumId) || albumId<=0 || track?.albumId!==albumId ||
      !Number.isSafeInteger(track.trackId) || track.trackId<=0 || !track.title?.trim() || !firstArtist ||
      tracklist.url!==album.trackEvidence?.url || tracklist.sha256!==album.trackEvidence?.sha256 ||
      tracklist.httpStatus!==200 || !(Date.parse(tracklist.observedAt)>=Date.parse(document.observedAt))) return false;
  const earlier=await readEvidence(record.evidence,resourceRoot);
  const official=earlier.officialRelease;
  return official?.url===record.url && official.matches?.some(value=>value===track.title || value===`「${track.title}」`) &&
    official.matches.includes(firstArtist) && album.title.includes(track.title);
}

async function matchesUpstreamModelCover(cover, record, source, earlier) {
  const { document, image, model, projectDocument: readme }=source;
  const video=recordsByUrl.get(cover.sourceUrl);
  const pin=record.url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/README\.md$/);
  const asset=cover.imageUrl.match(/^https:\/\/i\d+\.hdslb\.com\/bfs\/archive\/([a-f0-9]{40})\.jpg$/);
  if (!['model-original-release','model-author-release'].includes(cover.sourceRole) ||
      video?.category!=='sources' || model?.sourceRecordId!==video.id || model.creator!==video.publisher ||
      model.creator!==cover.publisher || model.sourceEvidence?.path!==video.evidence.path ||
      model.sourceEvidence.sha256!==video.evidence.sha256 || !pin ||
      readme?.publication!==record.url || readme.commit!==pin[2] || readme.httpStatus!==200 ||
      readme.url!==`https://raw.githubusercontent.com/${pin[1]}/${pin[2]}/README.md` ||
      !/^[a-f0-9]{40}$/.test(readme.gitBlobSha) || !hasRetainedFile(earlier,[readme.url],readme.sha256,readme.gitBlobSha) ||
      !Number.isSafeInteger(readme.credit?.line) || readme.credit.line<=0 ||
      !model.name?.trim() || !Number.isSafeInteger(readme.modelName?.line) || readme.modelName.line<=0 ||
      !readme.modelName.text?.includes(model.name) ||
      !readme.credit.text?.includes(model.creator) || !document.creatorCredit?.includes(model.creator) ||
      (model.rigging && (!readme.credit.text.includes(model.rigging) || !document.riggingCredit?.includes(model.rigging))) ||
      !asset || image.sha1!==asset[1] || document.coverMismatch!==false || document.code!==0 ||
      cover.sourceUrl!==`https://www.bilibili.com/video/${cover.bvid}/` || document.bvid!==cover.bvid ||
      document.requestUrl!==`https://api.bilibili.com/x/web-interface/view/detail?bvid=${cover.bvid}` ||
      document.title!==cover.title || document.publisher!==cover.publisher || document.publisherId!==cover.publisherId ||
      document.declaredImage!==cover.imageUrl || !matchesRegisteredVideoCover(cover)) return false;
  const original=await readEvidence(video.evidence,resourceRoot);
  return original.url===cover.sourceUrl && original.code===0 && original.metadata?.bvid===cover.bvid &&
    original.metadata.title===cover.title && original.metadata.owner?.name===cover.publisher &&
    original.metadata.owner.mid===cover.publisherId && original.metadata.pubdate===document.pubdate;
}

function matchesIndexedArchiveSticker(cover, record, source, earlier) {
  const { index, sourceTerms, document, image }=source;
  const repo=record.url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/README\.md$/);
  const sample=index?.sample;
  const original=document.sample;
  if (cover.sourceRole!=='archive-artwork-publication' || !repo || !sample || !original ||
      document.requestUrl!=='https://fisharchive.cc/stickers/index.json' || cover.sourceUrl!=='https://fisharchive.cc/gallery' ||
      !/^[a-z0-9-]+$/.test(sample.id) || cover.imageUrl!==`https://fisharchive.cc/media/${sample.id}.png` ||
      sample.selfMade!==true || original.selfMade!==true || original.original!==cover.imageUrl ||
      sample.source?.original!==cover.imageUrl || sample.source.page!==cover.sourceUrl || original.page!==cover.sourceUrl ||
      original.alt!==cover.title || sample.caption!==cover.title || !original.credit?.includes('蓝色大肥鱼档案馆') ||
      original.width!==sample.archiveSize?.width || original.height!==sample.archiveSize?.height ||
      sample.width!==image.width || sample.height!==image.height || sample.bytes!==image.bytes || sample.sha256!==image.sha256 ||
      earlier.sampleObservation?.id!==sample.id || earlier.sampleObservation.url!==image.url ||
      earlier.sampleObservation.expectedSha256!==image.sha256 || earlier.sampleObservation.matches!==true) return false;
  const blobRoot=`https://github.com/${repo[1]}/blob/${repo[2]}/`;
  const rawRoot=`https://raw.githubusercontent.com/${repo[1]}/${repo[2]}/`;
  const isPinned=(snapshot,path,role)=>snapshot?.url===rawRoot+path && snapshot.httpStatus===200 &&
    /^[a-f0-9]{40}$/.test(snapshot.gitBlobSha) && hasRetainedFile(earlier,[snapshot.url],snapshot.sha256,snapshot.gitBlobSha,true) &&
    record.relations.some(link=>link.role===role && link.url===blobRoot+path);
  const credit=sourceTerms?.declaration;
  return isPinned(index,'data/index.json','asset-index') && isPinned(sourceTerms,'CREDITS.md','asset-specific-terms') &&
    sourceTerms.author?.name===cover.publisher && Number.isSafeInteger(credit?.line) && credit.line>0 &&
    credit.text?.includes(`\`${sample.id}\``) && credit.text.includes(cover.publisher) &&
    credit.text.includes('selfMade: true') && credit.text.includes('CC BY-NC-SA 4.0');
}

async function matchesPinnedProjectArtwork(cover, record, source, evidence) {
  const { document, image, copy, generated, tree }=source;
  const derived=cover.sourceKind==='generated-project-artwork';
  const origin=derived ? record : recordsByUrl.get(cover.sourceUrl);
  const sourcePin=cover.sourceUrl.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/(README|ASSET_PLAN)\.md$/);
  const projectPin=record.url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/README\.md$/);
  if (evidence.method!=='isolated-headless-google-chrome' || evidence.usage!=='external-link-only' ||
      source.id!==record.id || record.usage!=='source-only' || source.sourceRole!==cover.sourceRole ||
      source.earlierEvidence?.path!==record.evidence.path || source.earlierEvidence.sha256!==record.evidence.sha256 ||
      !origin || origin.publisher!==cover.publisher || origin.publisher!==source.sourcePublisher ||
      source.sourceEvidence?.path!==origin.evidence.path || source.sourceEvidence.sha256!==origin.evidence.sha256 ||
      !sourcePin || !projectPin || document.url!==cover.sourceUrl || document.commit!==sourcePin[2] ||
      document.httpStatus!==cover.httpStatus || document.observedAt!==cover.observedAt ||
      image.httpStatus!==cover.imageHttpStatus || image.observedAt!==cover.imageObservedAt ||
      image.width!==cover.width || image.height!==cover.height || !isGithubImagePath(image.path,false) ||
      !/^[a-f0-9]{40}$/.test(image.gitBlobSha)) return false;
  const [,repo,commit,docName]=sourcePin;
  const sourceRaw=`https://raw.githubusercontent.com/${repo}/${commit}/`;
  const sourceBlob=`https://github.com/${repo}/blob/${commit}/`;
  const observedSource=await readEvidence(origin.evidence,resourceRoot);
  const cites=(row,text)=>Number.isSafeInteger(row?.line) && row.line>0 && row.text?.includes(text);
  if (document.path!==`${docName}.md` || document.rawUrl!==sourceRaw+document.path ||
      image.url!==sourceRaw+image.path || !/^[a-f0-9]{40}$/.test(document.gitBlobSha) ||
      !hasRetainedFile(observedSource,[document.rawUrl],document.sha256,document.gitBlobSha)) return false;
  const retainedImage=hasRetainedFile(observedSource,[image.url],image.sha256,image.gitBlobSha,true);
  if (derived) {
    const selection=generated?.tree;
    const selected=selection?.image;
    return cover.sourceRole==='asset-plan' && docName==='ASSET_PLAN' && repo===projectPin[1] && commit===projectPin[2] &&
      retainedImage && image.path==='assets/selected/01_idle_open.png' &&
      cites(document.declaration,'`01_idle_open`') && cites(generated.selection,'参考图') &&
      cites(generated.selection,'assets/selected') &&
      selection.folder===`https://github.com/${repo}/tree/${commit}/assets/selected` && selection.commit===commit &&
      selection.httpStatus===200 && digestPattern.test(selection.sha256) && selection.paths.includes(image.path) &&
      selected?.url===image.url && selected.sha256===image.sha256 && selected.gitBlobSha===image.gitBlobSha;
  }
  if (docName!=='README') return false;
  if (cover.sourceRole==='project-publication') {
    return origin===record && retainedImage && cites(document.declaration,`\`${image.path}\``);
  }
  if (cover.sourceRole==='release-package-artwork' && origin!==record) {
    const {archive, member, projectReadme}=source;
    const original=await readEvidence(record.evidence,resourceRoot);
    const projectRoot=`https://github.com/${projectPin[1]}`;
    const projectRaw=`https://raw.githubusercontent.com/${projectPin[1]}/${projectPin[2]}/README.md`;
    const preview=uploadCovers.githubCovers.find(entry=>entry.publication===origin.url && entry.imageUrl===image.url);
    const share=archive?.sharePackage;
    const sameAsset=(publication,filename)=>/^[\w.-]+\.zip$/.test(filename) &&
      publication===`${projectRoot}/releases/download/${archive.tag}/${filename}`;
    return preview?.kind==='project-preview' && preview.imageGitBlob===image.gitBlobSha &&
      ['sha256','bytes','width','height'].every(field=>preview[field]===image[field]) &&
      projectReadme?.url===record.url && projectReadme.rawUrl===projectRaw && projectReadme.commit===projectPin[2] &&
      projectReadme.httpStatus===200 && hasRetainedFile(original,[projectRaw],projectReadme.sha256,projectReadme.gitBlobSha) &&
      share && cites(projectReadme.declaration,`${projectRoot}/releases/latest`) &&
      projectReadme.declaration.text.includes(share.filename) &&
      /^[\w.-]+$/.test(archive.tag) && archive.release===`${projectRoot}/releases/tag/${archive.tag}` &&
      origin.relations.some(link=>link.role==='direct-upstream-release' && link.url===archive.release) &&
      archive.metadataUrl===`https://api.github.com/repos/${projectPin[1]}/releases/tags/${archive.tag}` &&
      digestPattern.test(archive.metadataSha256) && sameAsset(archive.url,archive.filename) &&
      digestPattern.test(archive.sha256) && archive.publishedDigest===`sha256:${archive.sha256}` &&
      Number.isSafeInteger(archive.bytes) && archive.bytes>0 &&
      sameAsset(share.url,share.filename) && digestPattern.test(share.sha256) &&
      share.publishedDigest===`sha256:${share.sha256}` && Number.isSafeInteger(share.bytes) && share.bytes>archive.bytes &&
      share.member?.path?.replaceAll('\\','/').split('/').at(-1)===archive.filename &&
      share.member.sha256===archive.sha256 && share.member.bytes===archive.bytes &&
      member?.path?.replaceAll('\\','/')===image.path && member.sha256===image.sha256 && member.bytes===image.bytes;
  }
  if (cover.sourceRole==='release-archive-artwork' && origin!==record) {
    const { archive, member, projectReadme, manifest }=source;
    const earlier=await readEvidence(record.evidence,resourceRoot);
    const projectRoot=`https://github.com/${projectPin[1]}`;
    const projectRaw=`https://raw.githubusercontent.com/${projectPin[1]}/${projectPin[2]}/README.md`;
    const filename=manifest?.entry?.file;
    const encodedName=typeof filename==='string' && encodeURIComponent(filename);
    return retainedImage && encodedName && image.path===`resources/pet-anims/${encodedName}` &&
      manifest.rawUrl===sourceRaw+'resources/pet-anims/manifest.json' && manifest.httpStatus===200 &&
      hasRetainedFile(observedSource,[manifest.rawUrl],manifest.sha256,manifest.gitBlob,true) &&
      cites(document.declaration,'resources/pet-anims/manifest.json') &&
      projectReadme?.url===record.url && projectReadme.rawUrl===projectRaw && projectReadme.commit===projectPin[2] &&
      hasRetainedFile(earlier,[projectRaw],projectReadme.sha256,projectReadme.gitBlobSha) &&
      archive?.tag==='v1.0.0' && archive.release===`${projectRoot}/releases/tag/${archive.tag}` &&
      archive.url===`${projectRoot}/releases/download/${archive.tag}/assets.tar.gz` &&
      cites(projectReadme.declaration,archive.url) &&
      digestPattern.test(archive.sha256) && archive.sha256===archive.publishedSha256 &&
      Number.isSafeInteger(archive.bytes) && archive.bytes>0 &&
      member?.path?.startsWith('蓝色大肥鱼表情包/') && member.path.endsWith('.gif') &&
      member.sha256===image.sha256 && member.bytes===image.bytes;
  }
  if (cover.sourceRole==='upstream-attribution' && origin!==record) {
    const { archive, projectReadme, upstreamLicense }=source;
    const earlier=await readEvidence(record.evidence,resourceRoot);
    const projectRoot=`https://github.com/${projectPin[1]}`;
    const projectRaw=`https://raw.githubusercontent.com/${projectPin[1]}/${projectPin[2]}/README.md`;
    const preview=uploadCovers.githubCovers.find(entry=>entry.publication===origin.url && entry.imageUrl===image.url);
    const license=archive?.members?.find(member=>member.path.endsWith('/GPTPet-LICENSE.txt'));
    return preview && preview.imageDeclaration===document.declaration?.text &&
      ['sha256','bytes','width','height'].every(field=>preview[field]===image[field]) && preview.imageGitBlob===image.gitBlobSha &&
      projectReadme?.url===record.url && projectReadme.rawUrl===projectRaw && projectReadme.commit===projectPin[2] &&
      projectReadme.httpStatus===200 && hasRetainedFile(earlier,[projectRaw],projectReadme.sha256,projectReadme.gitBlobSha) &&
      cites(projectReadme.declaration,`https://github.com/${repo}`) && projectReadme.declaration.text.includes('上游宠物图集') &&
      archive?.release===`${projectRoot}/releases/tag/macos-stable` &&
      archive.url===`${projectRoot}/releases/download/macos-stable/GPTDragon-macos-arm64-0.9.15.zip` &&
      digestPattern.test(archive.sourceSha256) && archive.sourceSha256===archive.publishedSha256 &&
      Number.isSafeInteger(archive.bytes) && archive.bytes>0 && license?.sha256===upstreamLicense?.sha256 &&
      license?.bytes===upstreamLicense?.bytes && upstreamLicense?.rawUrl===sourceRaw+'LICENSE' &&
      upstreamLicense.httpStatus===200 && hasRetainedFile(observedSource,[upstreamLicense.rawUrl],upstreamLicense.sha256);
  }
  if (origin===record || !copy?.file || !copy.document) return false;
  const earlier=await readEvidence(record.evidence,resourceRoot);
  const localRaw=`https://raw.githubusercontent.com/${projectPin[1]}/${projectPin[2]}/`;
  const localBlob=`https://github.com/${projectPin[1]}/blob/${projectPin[2]}/`;
  const localFile=copy.file;
  if (copy.document.url!==record.url || copy.document.rawUrl!==localRaw+'README.md' ||
      copy.document.commit!==projectPin[2] || copy.document.httpStatus!==200 ||
      !/^[a-f0-9]{40}$/.test(copy.document.gitBlobSha) ||
      !hasRetainedFile(earlier,[copy.document.rawUrl],copy.document.sha256,copy.document.gitBlobSha) ||
      !cites(copy.document.declaration,`https://github.com/${repo}`) ||
      !isGithubImagePath(localFile.path,false) || localFile.url!==localRaw+localFile.path || localFile.httpStatus!==200 ||
      !['sha256','gitBlobSha','bytes','width','height'].every(field=>localFile[field]===image[field])) return false;
  if (cover.sourceRole==='upstream-desktop-project') {
    const comparison=earlier.portraitComparison;
    return retainedImage && cites(document.declaration,`\`${image.path}\``) &&
      cites(copy.declaredFile,localFile.path.split('/').at(-1)) &&
      hasRetainedFile(earlier,[localFile.url],image.sha256,image.gitBlobSha,true) && comparison?.upstream===origin.url &&
      comparison.samePortraitBytes===true && comparison.sameIdleBytes===false && comparison.upstreamIdle!==comparison.portIdle;
  }
  if (cover.sourceRole!=='artwork-source') return false;
  const filename=image.path.split('/').at(-1);
  const notice=copy.notice;
  const runtime=copy.runtime;
  return tree?.url===`https://github.com/${repo}/tree/${commit}/assets/generated` && tree.httpStatus===200 &&
    digestPattern.test(tree.sha256) && tree.asset===sourceBlob+image.path &&
    image.path===`assets/generated/${filename}` && localFile.path===`assets/${filename}` &&
    notice?.rawUrl===localRaw+'NOTICE' && notice.httpStatus===200 &&
    /^[a-f0-9]{40}$/.test(notice.gitBlobSha) && hasRetainedFile(earlier,[notice.rawUrl],notice.sha256,notice.gitBlobSha) &&
    record.relations.some(link=>link.url===localBlob+'NOTICE' && link.role==='asset-notice') &&
    cites(notice.declaration,'assets/generated/dsh-whale-state-*.webp') &&
    runtime?.rawUrl===localRaw+'lib/client.js' && runtime.httpStatus===200 &&
    /^[a-f0-9]{40}$/.test(runtime.gitBlobSha) && digestPattern.test(runtime.sha256) &&
    cites(runtime.declaration,`idle: ASSET + "${filename}"`);
}

async function matchesPinnedInteractiveArtwork(cover, record, source, evidence) {
  const retained = await readEvidence(record.evidence, resourceRoot);
  const { document, image, earlierEvidence } = source;
  const { repository, revision } = retained;
  if (record.usage !== 'source-only' || retained.url !== record.url ||
      !/^[\w.-]+\/[\w.-]+$/.test(repository) || !/^[a-f0-9]{40}$/.test(revision) ||
      cover.sourceRole !== 'artwork-terms' || evidence.usage !== 'external-link-only' ||
      evidence.method !== 'isolated-headless-google-chrome' || source.id !== record.id ||
      earlierEvidence?.path !== record.evidence.path || earlierEvidence.sha256 !== record.evidence.sha256) return false;

  const rawRoot = `https://raw.githubusercontent.com/${repository}/${revision}/`;
  const blobRoot = `https://github.com/${repository}/blob/${revision}/`;
  const assetPath = image.path?.split('/').map(encodeURIComponent).join('/');
  return document.url === cover.sourceUrl && document.commit === revision &&
    document.httpStatus === cover.httpStatus && document.observedAt === cover.observedAt &&
    hasRetainedFile(retained, [document.url, document.rawUrl], document.sha256, document.gitBlobSha, true) &&
    image.commit === revision && isGithubImagePath(assetPath, true) &&
    image.publication === blobRoot + assetPath && image.url === rawRoot + assetPath &&
    /^[a-f0-9]{40}$/.test(image.gitBlobSha) &&
    image.httpStatus === cover.imageHttpStatus && image.observedAt === cover.imageObservedAt &&
    image.width === cover.width && image.height === cover.height;
}

async function matchesXOfficialPostImage(cover, record, source, evidence) {
  const identity = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/([1-9][0-9]{0,19})$/.exec(record.url);
  const { document, image, earlierEvidence } = source;
  if (!identity || cover.sourceRole !== 'official-embed' || source.id !== record.id ||
      evidence.method !== 'isolated-headless-google-chrome' || evidence.usage !== 'external-link-only' ||
      earlierEvidence?.path !== record.evidence.path || earlierEvidence.sha256 !== record.evidence.sha256) return false;

  const [, handle, postId] = identity;
  const profile = `https://x.com/${handle}`;
  const embed = URL.parse(document.url);
  const { widget, oEmbed } = document;
  const captionEndpoint = URL.parse(oEmbed?.url ?? '');
  if (source.postId !== postId || source.creatorProfile !== profile ||
      document.url !== cover.sourceUrl || embed?.origin !== 'https://platform.twitter.com' ||
      embed.pathname !== '/embed/Tweet.html' || embed.searchParams.get('id') !== postId ||
      document.httpStatus !== cover.httpStatus || document.observedAt !== cover.observedAt ||
      widget?.endpoint !== 'https://cdn.syndication.twimg.com/tweet-result' || !digestPattern.test(widget.sha256) ||
      widget.postId !== postId || widget.authorHandle !== handle || widget.authorName !== record.publisher ||
      oEmbed?.status !== 200 || !digestPattern.test(oEmbed.sha256) || oEmbed.publication !== record.url ||
      oEmbed.authorUrl !== profile || oEmbed.authorName !== record.publisher ||
      captionEndpoint?.origin !== 'https://publish.twitter.com' || captionEndpoint.pathname !== '/oembed' ||
      captionEndpoint.searchParams.get('url') !== `https://twitter.com/${handle}/status/${postId}`) return false;

  const originalUrl = /^https:\/\/pbs\.twimg\.com\/media\/[A-Za-z0-9_-]+\.(jpg|png)\?name=orig$/.exec(image.url);
  if (!originalUrl || !Array.isArray(widget.media) || !widget.media.includes(image.url.slice(0, -'?name=orig'.length)) ||
      image.format !== (originalUrl[1] === 'jpg' ? 'jpeg' : 'png') ||
      image.httpStatus !== cover.imageHttpStatus || image.observedAt !== cover.imageObservedAt ||
      image.width !== cover.width || image.height !== cover.height ||
      !record.relations.some(link => link.role === 'creator-original-file' && link.url === image.url)) return false;

  const retained = await readEvidence(record.evidence, resourceRoot);
  const original = retained.originals?.find(file => file.position === 1 && file.source === image.url);
  return retained.url === record.url && retained.publisher === record.publisher && retained.creatorProfile === profile &&
    retained.source?.url === document.url && retained.captionCheck?.url === oEmbed.url &&
    Date.parse(retained.publishedAt) === Date.parse(widget.publishedAt) &&
    original?.post === record.url && original.author === record.publisher && original.status === 200 && original.originalUse === 'link-only' &&
    original.sha256 === image.sha256 && original.bytes === image.bytes && original.format === image.format &&
    original.width === image.width && original.height === image.height;
}

async function matchesProjectPublication(cover, record) {
  const evidence=await readEvidence(cover.previewEvidence,resourceRoot);
  const source=evidence.sources.find(row=>row.publication===record.url);
  if (!source || source.publisher!==record.publisher || source.sourceUrl!==cover.sourceUrl ||
      source.kind!==cover.sourceKind || source.document.sha256!==cover.sourceSha256 ||
      source.image.url!==cover.imageUrl || source.image.sha256!==cover.sha256 || source.image.bytes!==cover.bytes) return false;

  if (cover.sourceKind==='pinned-gallery-image') return matchesPinnedGalleryImage(cover,record,source);
  if (cover.sourceKind==='direct-artwork-file') return matchesDirectArtworkFile(cover,record,source);
  if (cover.sourceKind==='x-official-post-image') return matchesXOfficialPostImage(cover,record,source,evidence);
  if (cover.sourceKind==='booth-model-listing-image') {
    const item=/^https:\/\/booth\.pm\/(?:en|ja)\/items\/([1-9]\d*)$/.exec(record.url)?.[1];
    const {document,image}=source;
    const artwork=cover.imageUrl.match(/^https:\/\/booth\.pximg\.net\/c\/620x620\/[a-f0-9-]{36}\/i\/(\d+)\/[a-f0-9-]{36}_base_resized\.jpg$/);
    return Boolean(item) && cover.sourceRole==='source-publication' && cover.sourceUrl===record.url &&
      evidence.usage==='external-link-only' && evidence.method==='isolated-headless-google-chrome' &&
      document.url===record.url && document.finalUrl===record.url && document.canonical===`https://booth.pm/ja/items/${item}` &&
      document.title===cover.title && document.merchant===record.publisher &&
      record.relations.some(link=>link.role==='publisher-shop' && link.title===document.merchant && link.url===document.merchantUrl) &&
      document.httpStatus===cover.httpStatus && document.observedAt===cover.observedAt &&
      document.declaredImage===cover.imageUrl && artwork?.[1]===item &&
      image.httpStatus===cover.imageHttpStatus && image.observedAt===cover.imageObservedAt &&
      image.width===cover.width && image.height===cover.height && image.format==='jpeg';
  }
  if (cover.sourceKind==='pinned-interactive-artwork') return matchesPinnedInteractiveArtwork(cover,record,source,evidence);
  if (cover.sourceKind==='pixiv-publisher-preview') return matchesPixivPublisherPreview(cover,record,source);
  if (cover.sourceKind==='author-index-video-image') {
    const {document,declaration,image}=source;
    const retained=await readEvidence(record.evidence,resourceRoot);
    const original=retained.metadata;
    const target=record.url.slice(0,-1);
    const archive=`https://xn--pssy23gqgbz2d718b.com/creators/bilibili-${cover.publisherId}`;
    return cover.sourceRole==='author-video-index' && pendingCoverIds.has(record.bvid) && cover.bvid===record.bvid &&
      Number.isSafeInteger(cover.publisherId) && cover.publisherId>0 &&
      evidence.method===uploadCovers.method && evidence.usage==='external-link-only' &&
      source.id===record.id && source.bvid===record.bvid && source.earlierEvidence?.path===record.evidence.path &&
      source.earlierEvidence.sha256===record.evidence.sha256 && original?.bvid===record.bvid &&
      original.owner?.mid===cover.publisherId && original.owner.name===record.publisher &&
      document.url===archive && cover.sourceUrl===archive && document.httpStatus===cover.httpStatus &&
      document.observedAt===cover.observedAt && declaration?.author===record.publisher &&
      declaration.authorProfile===`https://space.bilibili.com/${cover.publisherId}` &&
      declaration.title===record.sourceTitle && declaration.title===cover.title && declaration.target===target &&
      declaration.coverTarget===target && Date.parse(declaration.publicationTime)===original.pubdate*1000 &&
      /^https:\/\/i\d+\.hdslb\.com\/bfs\/archive\/[a-f0-9]{40}\.(jpe?g|png|webp)$/.test(cover.imageUrl) &&
      declaration.coverUrl===cover.imageUrl && image.httpStatus===cover.imageHttpStatus &&
      image.observedAt===cover.imageObservedAt && image.width===cover.width && image.height===cover.height;
  }
  if (cover.sourceKind==='weekly-editorial-image') {
    const weekly='https://weekly.xn--pssy23gqgbz2d718b.com';
    const {document,declaration,image}=source;
    const page=URL.parse(cover.sourceUrl);
    const issue=page?.pathname.match(/^\/issues\/(weekly-[0-9]{3})\/$/)?.[1];
    const cardId=`work-${record.bvid}`;
    return cover.sourceRole==='historical-editorial-index' && page?.origin===weekly && issue &&
      pendingCoverIds.has(record.bvid) && cover.title===record.sourceTitle &&
      evidence.usage==='external-link-only' && evidence.method===uploadCovers.method &&
      page.hash===`#${cardId}` && source.id===record.id && source.earlierEvidence?.path===record.evidence.path &&
      source.earlierEvidence.sha256===record.evidence.sha256 && document.url===cover.sourceUrl &&
      Number.isSafeInteger(document.issue) && issue===`weekly-${String(document.issue).padStart(3,'0')}` &&
      document.httpStatus===cover.httpStatus && document.observedAt===cover.observedAt &&
      declaration?.cardId===cardId && declaration.target===record.url && declaration.author===record.publisher &&
      declaration.title===record.sourceTitle && declaration.alt===declaration.title &&
      declaration.img===cover.imageUrl && cover.imageUrl===`${weekly}/assets/issues/${issue}/${record.bvid}.webp` &&
      image.format==='webp' && image.httpStatus===cover.imageHttpStatus && image.observedAt===cover.imageObservedAt &&
      image.width===cover.width && image.height===cover.height;
  }
  if (cover.sourceKind==='langcore-source-artwork') {
    const pack=record.url.match(/^https:\/\/langcore-live2d-studio\.togetherconsider\.workers\.dev\/\?char=(ai-[a-z0-9-]+)$/)?.[1];
    const collection=cover.sourceUrl.match(/^https:\/\/github\.com\/Misakago\/langcore-live2d-studio\/blob\/([a-f0-9]{40})\/artwork\/ai-girls\/(ai-[a-z0-9-]+\.(?:jpg|png))$/);
    if (!pack || !collection || collection[2].split('.')[0]!==pack) return false;
    const commit=collection[1];
    const raw=`https://raw.githubusercontent.com/Misakago/langcore-live2d-studio/${commit}/`;
    const blob=`https://github.com/Misakago/langcore-live2d-studio/blob/${commit}/`;
    const artPath=`artwork/ai-girls/${collection[2]}`;
    const licensePath=`public/characters/${pack}/LICENSE.md`;
    const rigPath=`public/characters/${pack}/rig.json`;
    const {document,image,rig,license,runtime}=source;
    return cover.sourceRole==='pinned-base-artwork' && source.id===record.id &&
      cover.previewEvidence.path===record.evidence.path && cover.previewEvidence.sha256===record.evidence.sha256 &&
      document.url===cover.sourceUrl && document.observedAt===cover.observedAt && document.httpStatus===cover.httpStatus &&
      image.url===raw+artPath && image.finalUrl===image.url && /^[a-f0-9]{40}$/.test(image.gitBlobSha) &&
      image.httpStatus===cover.imageHttpStatus && image.observedAt===cover.imageObservedAt &&
      image.width===cover.width && image.height===cover.height &&
      rig.url===blob+rigPath && rig.rawUrl===raw+rigPath && rig.httpStatus===200 && digestPattern.test(rig.sourceSha256) &&
      license.url===blob+licensePath && license.rawUrl===raw+licensePath && license.httpStatus===200 && digestPattern.test(license.sourceSha256) &&
      record.relations.some(link=>link.role==='artwork-license' && link.url===license.url) &&
      runtime.finalUrl===record.url && runtime.httpStatus===200 && runtime.rig.httpStatus===200 &&
      runtime.rig.url===`https://langcore-live2d-studio.togetherconsider.workers.dev/characters/${pack}/rig.json` &&
      digestPattern.test(runtime.rig.sha256) && runtime.rig.pinnedSha256===rig.sourceSha256 &&
      runtime.rig.sameRigConfiguration===true && runtime.verifiedRenderedAssets?.some(asset=>asset.status===200);
  }
  if (cover.sourceKind==='line-store-cover') {
    const product=record.url.match(/^https:\/\/store\.line\.me\/stickershop\/product\/([1-9]\d*)\/ja$/)?.[1];
    const {document,image}=source;
    const expectedImage=`https://stickershop.line-scdn.net/stickershop/v1/product/${product}/LINEStorePC/main.png?v=1`;
    return Boolean(product) && record.usage==='source-only' && cover.sourceRole==='source-publication' &&
      cover.sourceUrl===record.url && source.id===record.id &&
      cover.previewEvidence.path===record.evidence.path && cover.previewEvidence.sha256===record.evidence.sha256 &&
      document.url===record.url && document.canonical===record.url && document.httpStatus===cover.httpStatus &&
      document.observedAt===cover.observedAt && document.publisher===record.publisher &&
      document.title===record.sourceTitle &&
      /^https:\/\/store\.line\.me\/stickershop\/author\/[1-9]\d*\/ja$/.test(document.publisherUrl) &&
      record.relations.some(link=>link.role==='creator-storefront' && link.url===document.publisherUrl) &&
      String(document.cover.id)===product && document.cover.url===expectedImage && document.ogImage===expectedImage &&
      cover.imageUrl===expectedImage && image.finalUrl===expectedImage && image.format==='png' &&
      image.httpStatus===cover.imageHttpStatus && image.observedAt===cover.imageObservedAt &&
      image.width===cover.width && image.height===cover.height;
  }
  if (cover.sourceKind==='pinned-persona-avatar') {
    const pin=record.url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/((?:[\w-]+\/)+)card\.json$/);
    if (!pin || cover.sourceRole!=='usage-terms' || cover.publisher!==record.publisher ||
        source.id!==record.id || source.earlierEvidence?.path!==record.evidence.path ||
        source.earlierEvidence.sha256!==record.evidence.sha256 ||
        evidence.method!=='isolated-headless-google-chrome' || evidence.usage!=='external-link-only') return false;

    const [,repository,commit,folder]=pin;
    const blob=`https://github.com/${repository}/blob/${commit}/${folder}`;
    const raw=`https://raw.githubusercontent.com/${repository}/${commit}/${folder}`;
    const {termsDocument,avatar,cardAndAvatar}=await readEvidence(record.evidence,resourceRoot);
    const {document,image}=source;
    return termsDocument?.url===blob+'CREDITS.txt' && termsDocument.url===cover.sourceUrl &&
      termsDocument.rawUrl===raw+'CREDITS.txt' && termsDocument.commit===commit &&
      document.url===termsDocument.url && document.rawUrl===termsDocument.rawUrl && document.commit===commit &&
      termsDocument.sourceSha256===cover.sourceSha256 && /^[a-f0-9]{40}$/.test(termsDocument.gitBlobSha) &&
      document.gitBlobSha===termsDocument.gitBlobSha && termsDocument.accessedAt===cover.observedAt &&
      document.observedAt===cover.observedAt && document.httpStatus===cover.httpStatus &&
      termsDocument.httpStatus===cover.httpStatus && Number.isSafeInteger(cardAndAvatar?.line) &&
      cardAndAvatar.line>0 && cardAndAvatar.text?.includes('card.json + avatar.webp') &&
      avatar?.url===blob+'avatar.webp' && avatar.rawUrl===raw+'avatar.webp' && image.url===avatar.rawUrl &&
      avatar.commit===commit && image.commit===commit && /^[a-f0-9]{40}$/.test(avatar.gitBlobSha) &&
      image.gitBlobSha===avatar.gitBlobSha && avatar.sourceSha256===cover.sha256 &&
      avatar.bytes===cover.bytes && avatar.width===cover.width && avatar.height===cover.height &&
      image.width===cover.width && image.height===cover.height &&
      avatar.httpStatus===cover.imageHttpStatus && image.httpStatus===cover.imageHttpStatus &&
      avatar.accessedAt===cover.imageObservedAt && image.observedAt===cover.imageObservedAt &&
      record.relations.some(link=>link.role==='card-avatar' && link.url===avatar.url);
  }
  if (cover.sourceKind==='model-card-example') {
    const pin=record.url.match(/^https:\/\/huggingface\.co\/([\w.-]+)\/([\w.-]+)\/blob\/([a-f0-9]{40})\/README\.md$/);
    const {document,declaration,image,earlierEvidence}=source;
    const file=declaration?.file;
    if (!pin || pin[1]!==record.publisher || source.id!==record.id ||
        cover.sourceRole!=='source-publication' || cover.sourceUrl!==record.url ||
        evidence.method!=='isolated-headless-google-chrome' || evidence.usage!=='external-link-only' ||
        earlierEvidence?.path!==record.evidence.path || earlierEvidence.sha256!==record.evidence.sha256 ||
        !/^samples\/[a-zA-Z0-9_-]+\.png$/.test(file) || declaration.kind!=='generated-example' ||
        !Number.isSafeInteger(declaration.line) || declaration.line<1 ||
        !declaration.title?.trim() || !declaration.text?.includes(`![${declaration.title}](${file})`)) return false;
    const base=`https://huggingface.co/${pin[1]}/${pin[2]}`;
    const commit=pin[3];
    const earlier=await readEvidence(record.evidence,resourceRoot);
    const example=earlier.example;
    return earlier.url===record.url && earlier.publisher===record.publisher && earlier.commit===commit &&
      document.url===record.url && document.commit===commit && document.publisher===record.publisher &&
      document.httpStatus===cover.httpStatus && document.observedAt===cover.observedAt &&
      document.raw?.url===`${base}/raw/${commit}/README.md` && document.raw.httpStatus===200 &&
      document.raw.url===earlier.cardEvidence?.url && document.raw.sha256===document.sha256 &&
      document.raw.sha256===earlier.cardEvidence.sourceSha256 && document.raw.bytes===earlier.cardEvidence.bytes &&
      example?.listedInCard===true && example.file===file && example.url===cover.imageUrl &&
      cover.imageUrl===`${base}/resolve/${commit}/${file}` &&
      record.relations.some(link=>link.role==='generated-example' && link.url===example.url) &&
      example.sourceSha256===image.sha256 && example.bytes===image.bytes &&
      example.width===cover.width && image.width===cover.width &&
      example.height===cover.height && image.height===cover.height &&
      image.httpStatus===cover.imageHttpStatus && image.observedAt===cover.imageObservedAt && image.mime==='image/png';
  }
  if (['pinned-project-artwork','generated-project-artwork'].includes(cover.sourceKind)) {
    return matchesPinnedProjectArtwork(cover,record,source,evidence);
  }
  if (['upstream-model-cover','indexed-archive-sticker'].includes(cover.sourceKind)) {
    const { document, image, earlierEvidence }=source;
    if (evidence.method!=='isolated-headless-google-chrome' || evidence.usage!=='external-link-only' ||
        record.usage!=='source-only' || source.id!==record.id || source.sourceRole!==cover.sourceRole ||
        earlierEvidence?.path!==record.evidence.path || earlierEvidence.sha256!==record.evidence.sha256 ||
        document.url!==cover.sourceUrl || document.httpStatus!==cover.httpStatus || document.observedAt!==cover.observedAt ||
        image.httpStatus!==cover.imageHttpStatus || image.observedAt!==cover.imageObservedAt ||
        image.width!==cover.width || image.height!==cover.height) return false;
    const earlier=await readEvidence(record.evidence,resourceRoot);
    return cover.sourceKind==='upstream-model-cover' ? matchesUpstreamModelCover(cover,record,source,earlier) :
      matchesIndexedArchiveSticker(cover,record,source,earlier);
  }
  if (cover.sourceKind==='publisher-release-cover' && cover.sourceRole==='album-release') {
    return matchesRegisteredAlbumCover(cover,record,source);
  }

  if (cover.sourceKind==='archive-publication-image') {
    const archive='https://xn--pssy23gqgbz2d718b.com';
    const images='https://img.xn--pssy23gqgbz2d718b.com';
    const asset=`${cover.sha256.slice(0,2)}/${cover.sha256}`;
    const {document,declaration,image}=source;
    const direct=cover.sourceRole==='source-publication' && cover.sourceUrl===record.url;
    const issueArchive=cover.sourceRole==='secondary-index' &&
      /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9]\d*$/.test(record.url);
    const workPage=/^https:\/\/xn--pssy23gqgbz2d718b\.com\/works\/[a-z]+(?:\d+|-([a-f0-9]{12}))\.html$/.exec(cover.sourceUrl);
    if ((!direct && !issueArchive) ||
        !workPage || (workPage[1] && workPage[1]!==cover.sha256.slice(12,24)) ||
        !['.jpg','.png','.webp'].some(ext=>cover.imageUrl===images+'/originals/'+asset+ext) ||
        cover.publisher!==record.publisher || source.id!==record.id ||
        source.earlierEvidence?.path!==record.evidence.path || source.earlierEvidence.sha256!==record.evidence.sha256 ||
        document.url!==cover.sourceUrl || document.httpStatus!==cover.httpStatus || document.observedAt!==cover.observedAt ||
        !document.facts?.author?.texts?.length || !document.facts?.credit?.texts?.length ||
        !document.facts?.license?.url?.startsWith(archive+'/about#') ||
        declaration?.kind!=='archive-original-link' || declaration.url!==cover.imageUrl ||
        declaration.bodyPreview!==images+'/display/'+asset+'.webp' || !declaration.alt?.trim() ||
        !['og:image','twitter:image'].every(name=>declaration.metadata?.includes(name)) ||
        image.finalUrl!==cover.imageUrl || image.httpStatus!==cover.imageHttpStatus ||
        image.observedAt!==cover.imageObservedAt || image.width!==cover.width || image.height!==cover.height) return false;
    const previous=await readEvidence(record.evidence,resourceRoot);
    if (issueArchive) {
      const submission=source.submission;
      const attachment=submission?.image;
      return previous.url===record.url && Boolean(previous.indexedArtworkCredit) &&
        document.facts.credit.texts.includes('@'+previous.indexedArtworkCredit) &&
        submission?.publication===record.url && submission.account===previous.submitter &&
        submission.bodySource==='rendered initial issue description' &&
        digestPattern.test(submission.bodySha256) && digestPattern.test(submission.htmlSha256) &&
        /^https:\/\/github\.com\/user-attachments\/assets\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(attachment?.url) &&
        attachment.httpStatus===200 && Number.isFinite(Date.parse(attachment.observedAt)) &&
        attachment.sha256===cover.sha256 && attachment.bytes===cover.bytes &&
        attachment.width===cover.width && attachment.height===cover.height;
    }
    const retainedImage=previous.file??previous.original??previous.standingPortrait;
    return !retainedImage || retainedImage.sourceSha256===cover.sha256;
  }

  if (['publisher-article-image','publisher-release-cover','publisher-model-preview'].includes(cover.sourceKind)) {
    const direct=cover.sourceRole==='source-publication' && cover.sourceUrl===record.url;
    const historical=cover.sourceKind==='publisher-article-image' && cover.sourceRole==='historical-character-publication' &&
      record.publisher==='GitHub' && record.url==='https://brand.github.com/brand-identity/copilot';
    const launch=cover.sourceRole==='official-launch-publication' &&
      URL.parse(record.url)?.origin==='https://support.microsoft.com' &&
      URL.parse(cover.sourceUrl)?.origin==='https://news.microsoft.com' && record.publisher==='Microsoft';
    const labelRelease=cover.sourceKind==='publisher-release-cover' && cover.sourceRole==='label-release';
    if (!direct && !historical && !launch && !labelRelease) return false;
    if (historical) {
      const retained=await readEvidence(record.evidence,resourceRoot);
      const article=retained.historicalPublication;
      const original=article?.artwork?.find(file=>file.url===cover.imageUrl);
      const {document,image,declaration,brand}=source;
      if (article?.section!==cover.sourceUrl || document.finalUrl!==article.section || document.canonical!==article.url ||
          document.title!==article.title || document.anchor!==true ||
          !original || !['sha256','bytes','width','height'].every(key=>original[key]===image[key]) ||
          declaration?.kind!=='body-image' || declaration.observedSrc!==cover.imageUrl ||
          !/^https:\/\/blog\.github\.com\/wp-content\/uploads\/2023\/07\/[\w-]+\.png$/.test(cover.imageUrl) ||
          image.finalUrl!==cover.imageUrl || image.mime!=='image/png' ||
          brand?.url!==retained.brandGuide?.section || brand.httpStatus!==200 ||
          brand.retired!==retained.brandGuide.retired || !digestPattern.test(brand.sha256)) return false;
    }
    if (launch) {
      const retained=await readEvidence(record.evidence,resourceRoot);
      const original=uploadCovers.projectExternalPreviews.find(row=>row.publication===cover.sourceUrl &&
        row.sourceRole==='source-publication' && row.sourceKind===cover.sourceKind);
      const support=source.support;
      if (retained.url!==record.url || support?.url!==record.url || support.httpStatus!==200 ||
          URL.parse(support.finalUrl)?.origin!=='https://support.microsoft.com' || !digestPattern.test(support.sha256) ||
          !support.statusNotes?.some(text=>text.includes('Mico') && text.includes('Learn Live')) ||
          original?.publisher!==record.publisher || original.imageUrl!==cover.imageUrl ||
          original.sha256!==cover.sha256 || original.bytes!==cover.bytes ||
          original.width!==cover.width || original.height!==cover.height ||
          source.registeredCoverEvidence?.path!==original.previewEvidence.path ||
          source.registeredCoverEvidence.sha256!==original.previewEvidence.sha256 ||
          source.declaration?.kind!=='body-image' || source.declaration.character!=='Mico' ||
          ![cover.imageUrl,source.image.finalUrl].includes(source.declaration.observedSrc)) return false;
    }
    const page=URL.parse(cover.sourceUrl);
    const allowed=publisherArticleImageOrigins.get(page?.origin);
    const declared=URL.parse(cover.imageUrl);
    const final=URL.parse(source.image.finalUrl);
    const declaration=source.declaration;
    const documentImage=URL.parse(declaration?.url);
    const pixai=page?.origin==='https://pixai.art';
    if (cover.sourceKind==='publisher-release-cover') {
      const earlier=await readEvidence(record.evidence,resourceRoot);
      const release=labelRelease ? earlier.secondaryRelease : earlier.officialRelease;
      const track=declaration?.track?.normalize('NFKC');
      if ((!direct && !labelRelease) || !track || publisherReleaseCovers.get(cover.sourceUrl)!==cover.imageUrl ||
          earlier.url!==record.url || earlier.officialRelease?.url!==record.url ||
          release?.url!==cover.sourceUrl || source.document.title!==release.title ||
          !release.matches?.some(line=>line.normalize('NFKC').includes(track)) ||
          !declaration.releaseText?.normalize('NFKC').includes(track) ||
          URL.parse(declaration.observedSrc,cover.sourceUrl)?.href!==cover.imageUrl ||
          declaration.kind!=='body-image' || source.image.finalUrl!==cover.imageUrl) return false;
      if (labelRelease && (!page.pathname.endsWith(`/${declaration.catalogueNumber}/`) ||
          !declaration.releaseText.includes(declaration.catalogueNumber))) return false;
    }
    if (page?.origin==='https://genshin.hoyoverse.com') {
      const earlier=await readEvidence(record.evidence,resourceRoot);
      const article=page.pathname.match(/^\/en\/news\/detail\/([1-9]\d*)$/)?.[1];
      if (!direct || !article || earlier.url!==record.url || earlier.publisher!==record.publisher ||
          earlier.title!==source.document.title || !declared?.pathname.startsWith(`/content-v2/hk4e/${article}/`) ||
          declaration?.kind!=='body-image' || declaration.position!==1 || !declaration.sectionText?.trim() ||
          declaration.observedSrc!==cover.imageUrl || source.image.finalUrl!==cover.imageUrl) return false;
    }
    if (page?.origin==='https://chaim-videogames.itch.io') {
      const earlier=await readEvidence(record.evidence,resourceRoot);
      if (!direct || page.pathname!=='/mikun-pop' || page.hash!=='#post-15508543' ||
          earlier.authorReply?.url!==record.url || earlier.authorReply.anchorVerified!==true ||
          earlier.authorReply.title!==source.document.title || declaration?.kind!=='body-image' ||
          declaration.alt!=="Miku'n POP - Vocaloid" || declaration.withinReply!==false ||
          declaration.observedSrc!==cover.imageUrl || source.image.finalUrl!==cover.imageUrl ||
          !/^\/[\w=-]+\/original\/[\w-]+\.png$/.test(declared?.pathname)) return false;
    }
    if (page?.origin==='https://aihikiyose.com') {
      const earlier=await readEvidence(record.evidence,resourceRoot);
      const roster=earlier.roster;
      if (!direct || page.pathname!=='/' || page.search || page.hash || earlier.url!==record.url ||
          earlier.publisher!==record.publisher || earlier.creatorSite?.sha256!==cover.sourceSha256 ||
          earlier.creatorProfile!=='https://note.com/links_lt' ||
          !earlier.creatorCredit?.startsWith('©'+record.publisher) ||
          !/^\/image\/[0-9a-f]{32}\/[0-9a-f]{32}\.png$/.test(declared?.pathname) ||
          roster?.url!==cover.imageUrl || roster.sha256!==cover.sha256 ||
          roster.bytes!==cover.bytes || roster.width!==cover.width || roster.height!==cover.height ||
          declaration?.kind!=='body-image' || declaration.alt!==roster.name ||
          declaration.observedSrc!==cover.imageUrl || source.image.finalUrl!==cover.imageUrl) return false;
    }
    if (page?.origin==='https://aimbti.art') {
      const earlier=await readEvidence(record.evidence,resourceRoot);
      const file=earlier.files?.find(entry=>entry.source===cover.imageUrl);
      if (!direct || !['/','/cute'].includes(page.pathname) || page.search || page.hash!=='#originals' ||
          earlier.url!==record.url || earlier.publisher!==record.publisher || earlier.htmlSha256!==cover.sourceSha256 ||
          !file || file.originalLink?.url!==cover.imageUrl ||
          !['bytes','width','height'].every(key=>file[key]===cover[key]) || file.sourceSha256!==cover.sha256 ||
          declaration?.kind!=='body-image' || declaration.alt!==file.description) return false;
    }
    if (cover.sourceKind==='publisher-model-preview') {
      const earlier=await readEvidence(record.evidence,resourceRoot);
      const {artist,text,images}=source.document;
      const access=source.previewAccess;
      const position=declaration?.position;
      const slide=images?.[position-1];
      if (!direct || page?.origin!=='https://www.aplaybox.com' || !/^\/details\/model\/[A-Za-z0-9]+$/.test(page.pathname) ||
          cover.linkUrl!==`${record.url}#carouselDetails` || access?.pageUrl!==record.url || access.pageStatus!==200 ||
          access.direct?.url!==cover.imageUrl || access.direct.status!==403 || !digestPattern.test(access.direct.sha256) ||
          !Number.isFinite(Date.parse(access.direct.observedAt)) ||
          access.embedded?.url!==cover.imageUrl || access.embedded.status!==200 || access.embedded.sha256!==cover.sha256 ||
          access.embedded.width!==cover.width || access.embedded.height!==cover.height || access.embedded.bytes!==cover.bytes ||
          !Number.isFinite(Date.parse(access.embedded.observedAt)) || earlier.url!==record.url ||
          earlier.title!==source.document.title || artist?.name!==record.publisher || artist.name!==earlier.creator ||
          artist.selector!=='.UserNameVipInfo .hover_mouse' ||
          !text?.some(line=>line.startsWith('发布于 ') && line.includes(earlier.publicationDate)) ||
          !text.some(line=>line.includes('署名')) || declaration?.kind!=='body-image' || !Number.isSafeInteger(position) || position<1 ||
          declaration.selector!=='#carouselDetails .el-carousel__item img' ||
          slide?.url!==cover.imageUrl || slide.width!==cover.width || slide.height!==cover.height ||
          !/^\/uploads\/works\/previews\/\d{8}\/[a-f0-9]{32}\.jpg$/.test(declared?.pathname) ||
          !['image/avif','image/jpeg','image/webp'].includes(source.image.mime) || source.image.finalUrl!==cover.imageUrl) return false;
    }
    if (pixai) {
      const previous=await readEvidence(record.evidence,resourceRoot);
      const creator=source.document.creator;
      const retained=previous.picture;
      if (previous.url!==record.url || !/^\/artwork\/\d+$/.test(page.pathname) ||
          creator?.name!==record.publisher || creator.name!==previous.sourceCreator?.name ||
          creator.url!==previous.sourceCreator?.url || declaration?.kind!=='body-image' ||
          declaration.url!==cover.imageUrl || source.image.finalUrl!==cover.imageUrl ||
          !/^https:\/\/images-ng\.pixai\.art\/gi\/orig\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(cover.imageUrl) ||
          retained?.url!==cover.imageUrl || retained.sourceSha256!==cover.sha256 ||
          retained.bytes!==cover.bytes || retained.width!==cover.width || retained.height!==cover.height) return false;
    }
    const manosabaShareImage = image => page?.origin==='https://manosaba.com' && page.pathname==='/guidelines' &&
      image.origin==='https://storage.googleapis.com' &&
      /^\/production-os-assets\/assets\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(image.pathname) &&
      source.image.mime==='image/png';
    const mediaAllowed=image=>allowed?.includes(image?.origin) && !image.username && !image.password && !image.hash &&
      (pixai || manosabaShareImage(image) || /\.(jpe?g|png|webp)$/i.test(image.pathname)) &&
      (!image.search || (image.origin==='https://file.cdn.minimax.io' && image.search==='?x-oss-process=image/format,webp') ||
        (image.origin==='https://static.zenn.studio' && /^\?sha=[a-f0-9]{40}$/.test(image.search)));
    const originalGcoresImage=declared?.origin==='https://image.gcores.com' && !declared.search &&
      documentImage?.origin===declared.origin && documentImage.pathname===declared.pathname &&
      documentImage.search==='?x-oss-process=image/resize,limit_1,m_fill,w_200,h_200/quality,q_90/format,webp' &&
      !documentImage.username && !documentImage.password && !documentImage.hash;
    const bookJacket=page?.origin==='https://bookwalker.jp' && declared?.origin==='https://c.bookwalker.jp' &&
      /^\/\d+\/t_\d+x\d+\.jpg$/.test(declared.pathname);
    return mediaAllowed(declared) && mediaAllowed(final) &&
      cover.publisher===record.publisher && source.earlierEvidence?.path===record.evidence.path &&
      source.earlierEvidence.sha256===record.evidence.sha256 &&
      source.document.url===cover.sourceUrl && source.document.httpStatus===cover.httpStatus &&
      source.document.observedAt===cover.observedAt && source.image.httpStatus===cover.imageHttpStatus &&
      source.image.observedAt===cover.imageObservedAt && source.image.width===cover.width && source.image.height===cover.height &&
      (declaration?.url===cover.imageUrl || originalGcoresImage) && (declaration.kind==='body-image' ||
        (declaration.kind==='social-image' && Array.isArray(declaration.metadata) &&
          declaration.metadata.includes('og:image') && (declaration.metadata.includes('twitter:image') || bookJacket)));
  }

  if (cover.sourceKind==='creator-video-cover') {
    const retained=await readEvidence(record.evidence,resourceRoot);
    const creator=retained.creatorPost;
    const video=recordsByUrl.get(cover.sourceUrl);
    const document=source.document;
    const image=source.image;
    if (document.url!==cover.sourceUrl ||
        source.earlierEvidence?.path!==record.evidence.path || source.earlierEvidence.sha256!==record.evidence.sha256 ||
        document.bvid!==cover.bvid || document.publisher!==cover.publisher || document.publisherId!==cover.publisherId ||
        document.requestUrl!==`https://api.bilibili.com/x/web-interface/view/detail?bvid=${cover.bvid}` ||
        document.observedAt!==cover.observedAt || document.httpStatus!==cover.httpStatus ||
        image.observedAt!==cover.imageObservedAt || image.httpStatus!==cover.imageHttpStatus) return false;

    if (['original-competition-video','model-original-release','video-original','indexed-video'].includes(cover.sourceRole)) {
      const imageId=cover.imageUrl.match(/^https:\/\/i\d+\.hdslb\.com\/bfs\/archive\/([a-f0-9]{40})\.(?:png|jpe?g|webp)$/)?.[1];
      if (document.code!==0 || document.declaredImage!==cover.imageUrl || document.title!==cover.title ||
          !imageId || image.sha1!==imageId || image.width!==cover.width || image.height!==cover.height ||
          cover.sourceUrl!==`https://www.bilibili.com/video/${cover.bvid}/`) return false;
    }
    if (cover.sourceRole==='original-competition-video') {
      const original=retained.originalVideo;
      return original?.url===cover.sourceUrl && original.bvid===cover.bvid && original.publisher===cover.publisher &&
        original.publisherId===cover.publisherId && original.title===document.title;
    }
    if (cover.sourceRole==='indexed-video') {
      const series=retained.series;
      const index=series?.indexDocument;
      const linked=source.indexedVideo;
      if (video?.category!=='sources' || video.publisher!==cover.publisher || !matchesRegisteredVideoCover(cover) ||
          linked?.originalEvidence?.path!==video.evidence.path || linked.originalEvidence.sha256!==video.evidence.sha256 ||
          linked.sourceUrl!==cover.sourceUrl || linked.index?.url!==index?.url ||
          linked.index?.sourceSha256!==index?.sourceSha256 || linked.index?.gitBlobSha!==index?.gitBlobSha ||
          !digestPattern.test(index?.sourceSha256) || !/^[a-f0-9]{40}$/.test(index?.gitBlobSha) ||
          !record.relations.some(link=>link.role==='pinned-series-index' && link.url===index.url) ||
          series.author?.mid!==cover.publisherId || series.author.name!==cover.publisher ||
          linked.seasonId!==series.season?.id) return false;
      const original=await readEvidence(video.evidence,resourceRoot);
      const official=original.officialVideo;
      const episode=original.sourceSeries?.indexEpisode;
      return original.url===cover.sourceUrl && official?.bvid===cover.bvid && official.title===cover.title &&
        official.publisherId===cover.publisherId && official.publisher===cover.publisher && official.pubdate===document.pubdate &&
        original.sourceSeries?.indexDocument?.sourceSha256===index.sourceSha256 &&
        original.sourceSeries?.season?.id===linked.seasonId && episode?.bvid===cover.bvid &&
        episode.order===linked.order && episode.title===document.title && episode.pubdate===document.pubdate;
    }
    if (cover.sourceRole==='video-original') {
      const linked=source.linkedProduction;
      const readme=linked?.readme;
      if (video?.category!=='animation' || video.bvid!==cover.bvid || video.publisher!==cover.publisher ||
          linked?.videoEvidence?.path!==video.evidence.path || linked.videoEvidence.sha256!==video.evidence.sha256 ||
          !readme || readme.url!==retained.pinnedDocument?.rawUrl || readme.commit!==retained.pinnedDocument.commit ||
          readme.sha256!==retained.pinnedDocument.sourceSha256 || !/^[a-f0-9]{40}$/.test(readme.gitBlobSha) ||
          !matchesRegisteredVideoCover(cover)) return false;
      const original=await readEvidence(video.evidence,resourceRoot);
      const declaration=readme.videoDeclaration;
      const projectLinksVideo=Number.isSafeInteger(declaration?.line) && declaration.line>0 &&
        declaration.text?.includes(`](${cover.sourceUrl})`);
      return original.url===cover.sourceUrl && original.metadata?.bvid===cover.bvid &&
        original.metadata.owner?.mid===cover.publisherId && original.metadata.owner.name===cover.publisher &&
        original.metadata.title===document.title &&
        (projectLinksVideo || original.credits?.some(link=>link.role==='production-source' && link.url===record.url));
    }
    if (cover.sourceRole==='model-original-release') {
      const pack=retained.archiveTerms;
      const linked=source.linkedRelease;
      if (video?.category!=='sources' || video.publisher!==cover.publisher ||
          !video.relations.some(link=>link.role==='packaged-terms' && link.url===record.url) ||
          linked?.originalRecord!==video.id || linked.originalEvidence?.path!==video.evidence.path ||
          linked.originalEvidence.sha256!==video.evidence.sha256 ||
          pack?.releaseUrl!==record.url || linked.releaseUrl!==pack.releaseUrl ||
          linked.archiveUrl!==pack.archiveUrl || linked.archiveSha256!==pack.archiveSha256 ||
          !digestPattern.test(linked.archiveSha256) || !matchesRegisteredVideoCover(cover)) return false;
      const original=await readEvidence(video.evidence,resourceRoot);
      return original.url===cover.sourceUrl && original.archiveTerms?.archiveUrl===pack.archiveUrl &&
        original.archiveTerms.archiveSha256===pack.archiveSha256 &&
        original.metadata?.bvid===cover.bvid && original.metadata.owner?.mid===cover.publisherId &&
        original.metadata.owner.name===cover.publisher && original.metadata.title===document.title;
    }

    const profile=`https://space.bilibili.com/${cover.publisherId}`;
    const creatorVideo=cover.sourceRole==='creator-publication' && creator?.url===cover.sourceUrl &&
      creator.bvid===cover.bvid && creator.publisher===cover.publisher && creator.profile===profile;
    const originalMv=cover.sourceRole==='original-mv' && record.url===profile && retained.url===profile &&
      retained.publisher===cover.publisher && retained.publisherId===cover.publisherId &&
      retained.miaoUpload?.bvid===cover.bvid &&
      retained.miaoUpload.requestUrl===`https://api.bilibili.com/x/web-interface/view?bvid=${cover.bvid}` &&
      digestPattern.test(retained.miaoUpload.descriptionSha256) &&
      source.document.descriptionSha256===retained.miaoUpload.descriptionSha256;
    const uploaderVideo=cover.sourceRole==='uploader-video' && record.publisher===cover.publisher &&
      retained.publisher===cover.publisher && retained.referenceVideo===cover.sourceUrl;
    const verifiedVideo=cover.sourceRole==='original-video' && retained.verifiedPublications?.some(row=>
      row.bvid===cover.bvid && row.title===source.document.title &&
      row.publisher===cover.publisher && row.publisherId===cover.publisherId && row.httpStatus===200 &&
      row.query===`https://api.bilibili.com/x/web-interface/view?bvid=${cover.bvid}` && digestPattern.test(row.bodySha256));
    return (creatorVideo || originalMv || uploaderVideo || verifiedVideo) &&
      video?.category==='animation' && video.bvid===cover.bvid && video.publisher===cover.publisher &&
      matchesRegisteredVideoCover(cover);
  }

  if (cover.sourceKind==='bilibili-season-cover') {
    const match=record.url.match(/^https:\/\/space\.bilibili\.com\/([1-9]\d*)\/lists\/([1-9]\d*)\?type=season$/);
    if (!match) return false;
    const [,owner,season]=match;
    const {document,image}=source;
    const meta=document.meta;
    const original=await readEvidence(record.evidence,resourceRoot);
    const members=original.members?.map(member=>member.bvid);
    const asset=cover.imageUrl.match(/^https:\/\/archive\.biliimg\.com\/bfs\/archive\/([a-f0-9]{40})\.(jpg|png)$/);
    const view=original.collectionFromVideo;
    const fromVideo=Boolean(view && /^BV[0-9A-Za-z]{10}$/.test(view.bvid) && members?.includes(view.bvid) &&
      view.publisherId===Number(owner) && document.url===`https://api.bilibili.com/x/web-interface/view?bvid=${view.bvid}` &&
      view.url===document.url && view.sha256===document.sha256 && view.observedAt===document.observedAt &&
      view.title===meta?.title && view.seasonId===Number(season));
    const fromSeasonList=document.url===`https://api.bilibili.com/x/polymer/web-space/seasons_archives_list?mid=${owner}&season_id=${season}&page_num=1&page_size=30`;
    return cover.sourceRole==='source-publication' && cover.sourceUrl===record.url &&
      cover.publisher===record.publisher && original.creator===record.publisher &&
      cover.publisherId===Number(owner) && cover.seasonId===Number(season) &&
      original.url===record.url && original.playlistId===cover.seasonId &&
      source.earlierEvidence?.path===record.evidence.path && source.earlierEvidence.sha256===record.evidence.sha256 &&
      (fromSeasonList || fromVideo) &&
      document.httpStatus===cover.httpStatus && document.code===0 && document.observedAt===cover.observedAt &&
      meta?.mid===cover.publisherId && meta?.season_id===cover.seasonId && meta?.title===cover.title &&
      Array.isArray(document.members) && members?.length===document.members.length &&
      members.length===meta.total && members.every((bvid,i)=>bvid===document.members[i]) &&
      meta.cover===cover.imageUrl && Boolean(asset) && image.sha1===asset[1] &&
      (asset[2]==='jpg' || image.format==='png') &&
      image.httpStatus===cover.imageHttpStatus && image.observedAt===cover.imageObservedAt &&
      image.width===cover.width && image.height===cover.height;
  }

  if (cover.sourceKind==='collection-video-cover') {
    const retained=await readEvidence(record.evidence,resourceRoot);
    const publisherId=retained.publisherId ?? retained.playlist?.seasonMid ?? retained.playlist?.mid;
    const seasonId=retained.seasonId ?? retained.playlist?.seasonId;
    const members=retained.playlist?.episodes ?? retained.members;
    const video=recordsByUrl.get(cover.sourceUrl);
    const firstLinked=record.relations.find(link=>['ordered-playlist-entry','first-playable-upload'].includes(link.role));
    return source.document.url===record.url && source.document.sha256===record.evidence.sha256 &&
      source.document.observedAt===retained.accessedAt && cover.observedAt===retained.accessedAt &&
      source.image.observedAt===cover.imageObservedAt && source.image.httpStatus===cover.imageHttpStatus &&
      ['animation','sources'].includes(video?.category) && cover.sourceUrl===`https://www.bilibili.com/video/${cover.bvid}/` &&
      (video.bvid===undefined || video.bvid===cover.bvid) &&
      publisherId===cover.publisherId && seasonId===source.seasonId &&
      firstLinked?.url===cover.sourceUrl && firstLinked.role===cover.sourceRole &&
      members?.some(member=>member.bvid===cover.bvid) && matchesRegisteredVideoCover(cover);
  }

  if (cover.sourceKind==='itch-page') {
    return cover.sourceRole==='project-publication' && cover.sourceUrl===record.url &&
      URL.parse(cover.sourceUrl)?.hostname===`${record.publisher}.itch.io` &&
      /^https:\/\/img\.itch\.zone\/[A-Za-z0-9_=+-]+\/original\/[A-Za-z0-9_.-]+\.(jpe?g|png|webp)$/i.test(cover.imageUrl) &&
      source.document.url===cover.sourceUrl && source.declaration===cover.imageUrl;
  }

  if (cover.sourceKind==='itch-artwork-preview') {
    const {document,image}=source;
    const publication=URL.parse(record.url);
    return cover.sourceRole==='source-publication' && cover.sourceUrl===record.url &&
      publication?.hostname===`${record.publisher.toLowerCase()}.itch.io` &&
      source.id===record.id && source.earlierEvidence?.path===record.evidence.path &&
      source.earlierEvidence.sha256===record.evidence.sha256 && document.url===record.url &&
      document.canonical===record.url && document.authorLink===`${publication.origin}/` &&
      document.httpStatus===cover.httpStatus && document.observedAt===cover.observedAt &&
      document.shareImage===cover.imageUrl && document.screenshots?.includes(cover.imageUrl) &&
      /^https:\/\/img\.itch\.zone\/[A-Za-z0-9_=+-]+\/original\/(?:[A-Za-z0-9_.-]|%2F)+\.gif$/.test(cover.imageUrl) &&
      image.format==='gif' && Number.isSafeInteger(image.frames) && image.frames>1 &&
      image.httpStatus===cover.imageHttpStatus && image.observedAt===cover.imageObservedAt &&
      image.width===cover.width && image.height===cover.height;
  }

  if (cover.sourceKind==='creator-published-demo') {
    return cover.sourceRole==='creator-development-notes' && notePublication.test(cover.sourceUrl) &&
      source.document.url===cover.sourceUrl && source.document.link===record.url &&
      source.declaration?.split('?')[0]===cover.imageUrl && Boolean(source.caption?.trim()) &&
      /^https:\/\/assets\.st-note\.com\/production\/uploads\/images\/\d+\/picture_pc_[a-f0-9]+\.gif$/.test(cover.imageUrl);
  }

  if (cover.sourceKind==='bilibili-toy-icon') {
    const slug=record.url.match(/^https:\/\/www\.bilibili\.com\/toy\/([a-z0-9]+(?:-[a-z0-9]+)*)\/index\.html$/)?.[1];
    const {document,image,declaration,demo}=source;
    const video=recordsByUrl.get(demo?.url);
    const railIcon=declaration?.selector==='.toy-rail__icon' && declaration.secondSelector==='.toy-toyrow__icon';
    const manifest=declaration?.manifest;
    const startUrl=URL.parse(manifest?.startUrl ?? '');
    const manifestIcon=declaration?.selector==='link[rel="apple-touch-icon"]' &&
      declaration.secondSelector==='manifest.webmanifest icons' &&
      manifest?.url===`https://www.bilibili.com/toy/${slug}/manifest.webmanifest` && manifest.finalUrl===manifest.url &&
      manifest.httpStatus===200 && digestPattern.test(manifest.sha256) && manifest.name===document.title &&
      Array.isArray(manifest.iconUrls) && manifest.iconUrls.includes(cover.imageUrl) &&
      startUrl?.origin==='https://www.bilibili.com' && startUrl.pathname===`/toy/${slug}/` &&
      !startUrl.username && !startUrl.password && !startUrl.hash &&
      Date.parse(manifest.observedAt)>=Date.parse(document.observedAt) &&
      Date.parse(image.observedAt)>=Date.parse(manifest.observedAt);
    const filename=cover.imageUrl.split('/').at(-1);
    if (!slug || cover.sourceRole!=='project-publication' || record.usage!=='source-only' ||
        source.id!==record.id || source.earlierEvidence?.path!==record.evidence.path ||
        source.earlierEvidence.sha256!==record.evidence.sha256 ||
        document.url!==record.url || document.finalUrl!==record.url || document.title!==cover.title ||
        document.httpStatus!==cover.httpStatus || document.observedAt!==cover.observedAt ||
        !/^[1-9]\d*$/.test(document.toyId) || !Number.isSafeInteger(document.publisherId) || document.publisherId<=0 ||
        !(railIcon || manifestIcon) ||
        declaration.statement!==`window.__TOY_META__={toy_id:${document.toyId},author_mid:${document.publisherId}};` ||
        declaration.url!==cover.imageUrl || declaration.secondUrl!==cover.imageUrl ||
        !cover.imageUrl.startsWith(`https://i0.hdslb.com/bfs/static/toy/app/${slug}/`) ||
        !(railIcon ? /^icon_[1-9]\d*_upload\.png$/.test(filename) : /^icon_[1-9]\d*_upload\.(?:png|jpe?g)$/.test(filename)) ||
        image.finalUrl!==cover.imageUrl || image.httpStatus!==cover.imageHttpStatus || image.observedAt!==cover.imageObservedAt ||
        image.width!==cover.width || image.height!==cover.height || !video || video.bvid!==demo.bvid ||
        video.publisher!==record.publisher || !record.relations.some(link=>link.role==='uploader-demonstration' && link.url===video.url) ||
        !video.relations.some(link=>link.role==='creator-project' && link.url===record.url)) return false;
    const original=await readEvidence(video.evidence,resourceRoot);
    return demo.evidence?.path===video.evidence.path && demo.evidence.sha256===video.evidence.sha256 &&
      original.metadata?.bvid===demo.bvid && original.metadata.owner?.mid===document.publisherId &&
      original.metadata.owner.name===record.publisher;
  }

  if (cover.sourceKind==='creator-article-cover') {
    const article=recordsByUrl.get(cover.sourceUrl);
    const registered=uploadCovers.noteCovers.find(row=>row.publication===cover.sourceUrl);
    const {document,image,earlierEvidence}=source;
    if (evidence.method!=='isolated-headless-google-chrome' || evidence.usage!=='external-link-only' ||
        cover.sourceRole!=='creator-publication' || cover.publisher!==record.publisher || article?.publisher!==record.publisher ||
        !registered || !noteImage.test(cover.imageUrl) ||
        earlierEvidence?.path!==record.evidence.path || earlierEvidence.sha256!==record.evidence.sha256 ||
        document.url!==article.url || document.canonical!==article.url || document.finalUrl!==article.url ||
        document.httpStatus!==cover.httpStatus || document.observedAt!==cover.observedAt ||
        !document.links?.some(link=>link.href===record.url && link.text.trim()) ||
        document.shareImage!==registered.shareImage || document.headerImage!==registered.headerImage ||
        document.sha256!==registered.htmlSha256 || image.finalUrl!==registered.imageUrl ||
        image.httpStatus!==cover.imageHttpStatus || image.observedAt!==cover.imageObservedAt ||
        !['imageUrl','imageObservedAt','imageHttpStatus','sha256','width','height','bytes'].every(key=>registered[key]===cover[key]) ||
        image.width!==cover.width || image.height!==cover.height) return false;

    const [projectEvidence,articleEvidence]=await Promise.all([readEvidence(record.evidence,resourceRoot),readEvidence(article.evidence,resourceRoot)]);
    return articleEvidence.creator===registered.publisherUrl && articleEvidence.linkedInteractivePage?.url===record.url &&
      projectEvidence.pages?.some(page=>page.post===article.url && page.url===record.url) &&
      articleEvidence.artwork?.some(artwork=>artwork.url===image.url && artwork.sha256===image.sha256 && artwork.bytes===image.bytes);
  }

  if (cover.sourceKind==='github-linked-theme-preview') {
    const catalog=cover.sourceUrl.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/catalog-v1\.json$/);
    const slug=source.theme?.id;
    return cover.sourceRole==='official-theme-catalog' && catalog?.[1].split('/')[0]===record.publisher &&
      source.document.url===cover.sourceUrl && source.document.commit===catalog[2] &&
      /^[a-f0-9]{40}$/.test(source.document.gitBlob) && /^[a-z0-9-]+$/.test(slug) &&
      source.theme.preview.sha256===cover.sha256 && source.theme.preview.bytes===cover.bytes &&
      source.image.assetPath===`themes/${slug}/preview.webp` && /^[a-f0-9]{40}$/.test(source.image.gitBlob) &&
      cover.imageUrl===`https://raw.githubusercontent.com/${catalog[1]}/${catalog[2]}/${source.image.assetPath}`;
  }

  if (cover.sourceKind==='creator-published-opening-artwork' || cover.sourceKind==='host-published-idle-animation') {
    const site=URL.parse(cover.sourceUrl);
    const media=URL.parse(cover.imageUrl);
    if (site?.protocol!=='https:' || media?.origin!==site.origin || media.username || media.password || media.hash ||
        site.origin!==new URL(record.url).origin || source.document.url!==cover.sourceUrl) return false;
    if (cover.sourceKind==='creator-published-opening-artwork') {
      const script=URL.parse(source.bundle?.url);
      return cover.sourceRole==='project-publication' && cover.sourceUrl===record.url && !media.search &&
        /^\/art\/[\w.-]+\.(png|jpe?g|webp)$/.test(media.pathname) &&
        source.declaration===media.pathname && script?.origin===site.origin &&
        !script.username && !script.password && digestPattern.test(source.bundle.sha256) &&
        record.relations.some(link=>link.role==='creator-publication' && link.url===source.creatorNote?.url) &&
        digestPattern.test(source.creatorNote?.sha256);
    }
    const manifest=source.manifest;
    return cover.sourceRole==='project-website' && /^\/static\/fish-pet\/idle\.webp$/.test(media.pathname) &&
      /^\?v=\d+$/.test(media.search) && record.relations.some(link=>link.role==='downstream-conversion-manifest' && link.url===manifest?.url) &&
      digestPattern.test(manifest.sha256) && manifest.entry.sha256===cover.sha256 && manifest.entry.bytes===cover.bytes &&
      source.scripts.some(script=>URL.parse(script.url)?.origin===site.origin && digestPattern.test(script.sha256));
  }

  const pinned=record.url.match(/^(https:\/\/github\.com\/[\w.-]+\/[\w.-]+)\/blob\/([0-9a-f]{40})\/(?:[\w.-]+\/)*README(?:[._-][\w-]+)?\.md$/);
  if (!pinned || source.document.url!==record.url || source.document.commit!==pinned[2] ||
      !/^[0-9a-f]{40}$/.test(source.document.gitBlob) || !source.declaration.includes(cover.imageUrl)) return false;

  if (cover.sourceKind==='github-release-image') {
    const release=source.release;
    return cover.sourceRole==='cover-release' && Boolean(release && /^[\w.-]+$/.test(release.tag) &&
      cover.sourceUrl===`${pinned[1]}/releases/tag/${release.tag}` && release.url===cover.sourceUrl &&
      /^[\w.-]+\.(jpe?g|png|webp)$/i.test(release.asset) &&
      cover.imageUrl===`${pinned[1]}/releases/download/${release.tag}/${release.asset}` &&
      release.digest===`sha256:${cover.sha256}`);
  }

  const image=URL.parse(cover.imageUrl);
  return cover.sourceRole==='project-publication' && cover.sourceUrl===record.url && image?.protocol==='https:' &&
    !image.username && !image.password && !image.search && !image.hash && (
      /\.(jpe?g|png|webp|gif)$/i.test(image.pathname) ||
      (image.origin==='https://github.com' && /^\/user-attachments\/assets\/[0-9a-f-]{36}$/i.test(image.pathname))
    );
}

for (const cover of uploadCovers.projectExternalPreviews) {
  const record=recordsByUrl.get(cover.publication);
  const distributionDemo=cover.sourceKind==='bilibili-demo' && cover.sourceRole==='distribution-video' &&
    record?.category==='sources' && resourceCollections.rigs.some(rig=>rig.id===record.id);
  const sourceArtwork=['publisher-article-image','publisher-release-cover','publisher-model-preview','model-card-example','pixiv-publisher-preview','creator-video-cover','collection-video-cover','bilibili-season-cover','archive-publication-image','pinned-gallery-image','direct-artwork-file','line-store-cover','langcore-source-artwork','itch-artwork-preview','booth-model-listing-image','x-official-post-image'].includes(cover.sourceKind);
  const personaAvatar=cover.sourceKind==='pinned-persona-avatar';
  const archivedVideoCover=['weekly-editorial-image','author-index-video-image'].includes(cover.sourceKind);
  const matchingCategory=sourceArtwork ? record?.category==='sources' && record.usage==='source-only' :
    personaAvatar ? record?.category==='personas' && record.usage==='source-only' :
    archivedVideoCover ? record?.category==='animation' && record.usage==='source-only' :
    record?.category==='interactive' || distributionDemo;
  const directPublication=['source-publication','project-publication'].includes(cover.sourceRole) && cover.sourceUrl===record?.url;
  if (!matchingCategory || coverPublications.has(cover.publication) ||
      (cover.linkUrl!==undefined && cover.sourceKind!=='publisher-model-preview') ||
      !directPublication &&
        !record.relations.some(link=>link.url===cover.sourceUrl && link.role===cover.sourceRole) ||
      cover.httpStatus!==200 || cover.imageHttpStatus!==200 || !cover.title?.trim() ||
      !digestPattern.test(cover.sourceSha256) || !digestPattern.test(cover.sha256) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      !(Date.parse(cover.imageObservedAt)>=Date.parse(cover.observedAt))) {
    throw new Error('Invalid external project preview: '+cover.publication);
  }
  if (cover.sourceKind==='bilibili-demo') {
    const demoRoles=['creator-demo','uploader-demo','uploader-demonstration','project-announcement','linked-public-demo','related-video-demonstration','creator-video'];
    if ((!demoRoles.includes(cover.sourceRole) && !distributionDemo) || !/^BV[0-9A-Za-z]{10}$/.test(cover.bvid) ||
        cover.sourceUrl!==`https://www.bilibili.com/video/${cover.bvid}/` ||
        cover.metadataUrl!==`https://api.bilibili.com/x/web-interface/view?bvid=${cover.bvid}` ||
        cover.code!==0 || !cover.publisher?.trim() || !Number.isSafeInteger(cover.publisherId) || cover.publisherId<=0 ||
        !/^https:\/\/i\d+\.hdslb\.com\/bfs\/archive\/[a-f0-9]{40}\.(png|jpe?g|webp)$/.test(cover.imageUrl) ||
        !(Date.parse(cover.observedAt)>=Date.parse(cover.publishedAt))) {
      throw new Error('Invalid Bilibili demonstration cover: '+cover.publication);
    }
    if (distributionDemo) {
      const retained=await readEvidence(record.evidence,resourceRoot);
      const linked=retained.linkedVideo;
      const proof=await readEvidence(cover.previewEvidence,resourceRoot);
      const source=proof.distributionVideo;
      if (retained.url!==record.url || linked?.bvid!==cover.bvid || linked.publisher!==record.publisher ||
          linked.requestUrl!==cover.metadataUrl || source?.publication!==record.url ||
          source.publisher!==linked.publisher || source.method!=='isolated-headless-google-chrome' ||
          source.sourceUrl!==cover.sourceUrl || source.metadataUrl!==cover.metadataUrl || source.bvid!==cover.bvid ||
          source.publisherId!==cover.publisherId || source.publishedAt!==cover.publishedAt ||
          source.observedAt!==cover.observedAt || source.sourceSha256!==cover.sourceSha256 ||
          source.originalEvidence?.sha256!==record.evidence.sha256 ||
          source.image?.url!==cover.imageUrl || source.image.sha256!==cover.sha256 ||
          source.image.observedAt!==cover.imageObservedAt ||
          source.image.bytes!==cover.bytes || source.image.width!==cover.width || source.image.height!==cover.height) {
        throw new Error('Model cover differs from the retained creator distribution video: '+cover.publication);
      }
    }
  } else if (personaAvatar || sourceArtwork || archivedVideoCover || ['itch-page','github-readme-image','github-release-image','creator-published-demo','creator-article-cover',
      'creator-published-opening-artwork','host-published-idle-animation','github-linked-theme-preview','upstream-model-cover',
      'indexed-archive-sticker','pinned-project-artwork','pinned-interactive-artwork','generated-project-artwork','bilibili-toy-icon'].includes(cover.sourceKind)) {
    if (!await matchesProjectPublication(cover,record)) {
      throw new Error('Project preview differs from its retained publication: '+cover.publication);
    }
  } else {
    const site=URL.parse(cover.sourceUrl);
    const image=URL.parse(cover.imageUrl);
    if (cover.sourceKind!=='official-website' || cover.sourceRole!=='project-website' ||
        site?.protocol!=='https:' || image?.origin!==site.origin || image.username || image.password ||
        cover.canonical!==cover.sourceUrl || cover.declaredImage!==cover.imageUrl ||
        cover.declaredRepository!==record.url.split('/blob/')[0]) {
      throw new Error('Invalid official project website cover: '+cover.publication);
    }
  }
  coverPublications.add(cover.publication);
}

for (const cover of uploadCovers.steamCovers) {
  const record=recordsByUrl.get(cover.publication);
  const image=cover.imageUrl.match(/^https:\/\/images\.steamusercontent\.com\/ugc\/\d+\/([A-F0-9]{40})\/$/);
  if (!record || !/^https:\/\/steamcommunity\.com\/sharedfiles\/filedetails\/\?id=\d+$/.test(cover.publication) ||
      !image || cover.sha1!==image[1].toLowerCase() || coverPublications.has(cover.publication) ||
      cover.shareImage?.split('?')[0]!==cover.imageUrl ||
      cover.previewImage?.split('?')[0]!==cover.imageUrl ||
      cover.httpStatus!==200 || cover.imageHttpStatus!==200 ||
      !digestPattern.test(cover.sha256) || !digestPattern.test(cover.htmlSha256) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      !Number.isFinite(Date.parse(cover.observedAt)) || !(Date.parse(cover.imageObservedAt)>=Date.parse(cover.observedAt))) {
    throw new Error('Invalid Steam Workshop cover evidence: '+cover.publication);
  }
  const observation=JSON.parse(await readFile(record.evidence.path,'utf8'));
  if (observation.url!==record.url || observation.workshopTitle!==cover.title ||
      observation.author?.split('\n')[0]!==cover.publisher) {
    throw new Error('Steam cover differs from the retained workshop item: '+cover.publication);
  }
  coverPublications.add(cover.publication);
}
for (const cover of uploadCovers.youtubeCovers) {
  const source=cover.documentUrl??cover.publication;
  const videoId=source.match(/^https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})$/)?.[1];
  const image=cover.imageUrl.match(/^https:\/\/(?:i\.ytimg|img\.youtube)\.com\/vi\/([a-zA-Z0-9_-]{11})\/(?:hqdefault|sddefault|maxresdefault)\.jpg$/);
  const snapshotUrl='https://www.youtube.com/oembed?'+new URLSearchParams({url:source,format:'json'});
  const publisherUrl=/^https:\/\/www\.youtube\.com\/(?:@(?:[a-zA-Z0-9_.-]|%[a-fA-F0-9]{2})+|channel\/UC[a-zA-Z0-9_-]{22}|user\/[a-zA-Z0-9_.-]+|c\/[a-zA-Z0-9_.-]+)$/;
  const record=recordsByUrl.get(cover.publication);
  const sourceVideo=record?.category==='sources' && record.usage==='source-only' && cover.documentUrl===undefined;
  if (!videoId || cover.videoId!==videoId || image?.[1]!==videoId ||
      (!songPublications.has(cover.publication) && !sourceVideo) || coverPublications.has(cover.publication) ||
      (cover.documentUrl!==undefined && !tracksMatch(cover.tracks,songsAt(cover.publication))) ||
      !cover.title?.trim() || !cover.publisher?.trim() || !publisherUrl.test(cover.publisherUrl) ||
      cover.snapshotUrl!==snapshotUrl || cover.httpStatus!==200 || cover.imageHttpStatus!==200 ||
      !digestPattern.test(cover.sha256) || !digestPattern.test(cover.sourceSha256) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      cover.width<480 || cover.height<270 ||
      !Number.isFinite(Date.parse(cover.observedAt)) || !(Date.parse(cover.imageObservedAt)>=Date.parse(cover.observedAt))) {
    throw new Error('Invalid YouTube cover evidence: '+cover.publication);
  }
  if (sourceVideo) {
    const retained=await readEvidence(record.evidence,resourceRoot);
    if (retained.url!==source || retained.oembed!==snapshotUrl || retained.httpStatus!==cover.httpStatus ||
        retained.accessedAt!==cover.observedAt || retained.sha256!==cover.sourceSha256 ||
        retained.metadata?.title!==cover.title || retained.metadata.author_name!==record.publisher ||
        retained.metadata.author_name!==cover.publisher || retained.metadata.author_url!==cover.publisherUrl ||
        retained.metadata.thumbnail_url!==cover.imageUrl || retained.cover?.url!==cover.imageUrl ||
        retained.cover.httpStatus!==cover.imageHttpStatus || retained.cover.observedAt!==cover.imageObservedAt ||
        !['sha256','bytes','width','height'].every(field=>retained.cover[field]===cover[field])) {
      throw new Error('YouTube source cover differs from retained publication: '+cover.publication);
    }
  }
  coverPublications.add(cover.publication);
}
const applePublicationPattern=/^https:\/\/music\.apple\.com\/([a-z]{2})\/(song|album)\/(?:[^/?#]+\/)?(\d+)(?:\?l=[A-Za-z-]+)?$/;
const appleArtPattern=/^(https:\/\/is\d+(?:-ssl)?\.mzstatic\.com\/image\/thumb\/(?:Music|Features)\d*\/[a-zA-Z0-9%_.~/-]+)\/([1-9]\d{2,3})x([1-9]\d{2,3})[a-zA-Z0-9_.-]+\.(?:jpe?g|png|webp)$/;
for (const cover of uploadCovers.appleMusicCovers) {
  const publication=cover.publication.match(applePublicationPattern);
  const album=cover.albumUrl.match(applePublicationPattern);
  const lookup=cover.snapshotUrl.match(/^https:\/\/itunes\.apple\.com\/lookup\?id=([0-9]+(?:,[0-9]+)*)&country=([A-Z]{2})$/);
  const lookupArt=cover.lookupArt.match(appleArtPattern);
  const image=cover.imageUrl.match(appleArtPattern);
  const pageIdentity=cover.artworkPage?.match(applePublicationPattern)?.slice(1).join(':');
  const fromReleasePage=Boolean(pageIdentity &&
      pageIdentity===publication?.slice(1).join(':') &&
      cover.albumArtDeclared?.match(appleArtPattern)?.[1]===image?.[1] &&
      digestPattern.test(cover.htmlSha256) &&
      Date.parse(cover.imageObservedAt)>=Date.parse(cover.pageObservedAt));
  const observedAt=fromReleasePage ? cover.pageObservedAt : cover.observedAt;
  if (!publication || !songPublications.has(cover.publication) || coverPublications.has(cover.publication) ||
      cover.store!==publication[1] || cover.releaseKind!==publication[2] || String(cover.recordId)!==publication[3] ||
      album?.[1]!==cover.store || album?.[2]!=='album' || album?.[3]!==String(cover.albumId) ||
      (cover.releaseKind==='album' ? cover.albumId!==cover.recordId || cover.trackUrl!==null :
        cover.trackUrl?.split('?')[0]!==cover.albumUrl || new URL(cover.trackUrl).searchParams.get('i')!==String(cover.recordId)) ||
      !lookup?.[1].split(',').includes(String(cover.recordId)) || lookup[2]!==cover.store.toUpperCase() ||
      cover.httpStatus!==200 || cover.imageHttpStatus!==200 || !cover.title?.trim() || !cover.albumTitle?.trim() ||
      !cover.publisher?.trim() || !Number.isSafeInteger(cover.artistId) || cover.artistId<=0 ||
      !image || image[2]!==image[3] || lookupArt?.[1]!==image[1] || lookupArt?.[2]!=='100' || lookupArt?.[3]!=='100' ||
      (fromReleasePage ? Math.min(cover.width,cover.height)<270 : cover.imageUrl!==cover.lookupArt) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      Math.max(cover.width,cover.height)!==Number(image[2]) ||
      !digestPattern.test(cover.sha256) || !digestPattern.test(cover.sourceSha256) ||
      !Number.isFinite(Date.parse(cover.observedAt)) || !(Date.parse(cover.imageObservedAt)>=Date.parse(observedAt))) {
    throw new Error('Invalid Apple Music release cover evidence: '+cover.publication);
  }
  coverPublications.add(cover.publication);
}
for (const cover of uploadCovers.niconicoCovers) {
  const publication=cover.publication.match(/^https:\/\/www\.nicovideo\.jp\/watch\/((?:sm|nm)(\d+))$/);
  const image=cover.imageUrl.match(/^https:\/\/nicovideo\.cdn\.nimg\.jp\/thumbnails\/(\d+)\/(\d+)(?:\.\d+)?(\.[LM])?$/);
  const size=image?.[3]==='.L' ? 'large' : image?.[3]==='.M' ? 'middle' : 'normal';
  const publisherId=cover.publisherType==='user' ? /^[1-9]\d*$/.test(cover.publisherId) :
    cover.publisherType==='channel' && /^ch[1-9]\d*$/.test(cover.publisherId);
  if (!publication || cover.videoId!==publication[1] || !songPublications.has(cover.publication) ||
      coverPublications.has(cover.publication) || cover.canonical!==cover.publication || cover.shareUrl!==cover.publication ||
      !cover.title?.trim() || cover.sourceTitle!==cover.title || !publisherId || !cover.publisher?.trim() ||
      cover.publisherUrl!==`https://www.nicovideo.jp/${cover.publisherType}/${cover.publisherId}` ||
      image?.[1]!==publication[2] || image?.[2]!==publication[2] || cover.selectedSize!==size ||
      cover.declared?.[size]!==cover.imageUrl || cover.httpStatus!==200 || cover.imageHttpStatus!==200 ||
      !digestPattern.test(cover.htmlSha256) || !digestPattern.test(cover.sha256) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      !(Date.parse(cover.imageObservedAt)>=Date.parse(cover.observedAt) && Date.parse(cover.observedAt)>=Date.parse(cover.publishedAt))) {
    throw new Error('Invalid Niconico upload cover evidence: '+cover.publication);
  }
  coverPublications.add(cover.publication);
}
const stableMusicUrl=value=>{
  const url=new URL(value);
  const sensitiveQuery=[...url.searchParams.keys()].some(key=>/token|password|auth|credential|signature|x-amz|api[_-]?key/i.test(key));
  if(url.protocol==='https:' && !url.username && !url.password && !url.hash && !sensitiveQuery) return url;
};
const musicSourceHost=url=>url.hostname.replace(/^www\./,'');
const normalizeDeclaredMusicImage=value=>value.replace(/^http:/,'https:').replace(/^https:\/\/www\./,'https://');
for(const cover of uploadCovers.musicPageCovers) {
  const publication=stableMusicUrl(cover.publication);
  const document=stableMusicUrl(cover.documentUrl);
  const image=stableMusicUrl(cover.imageUrl);
  const listedSongs=songsAt(cover.publication);
  const coveredSongs=new Set(cover.songIds);
  const matchedTracks=tracksMatch(cover.tracks,listedSongs);
  const trackEvidence=cover.trackEvidence;
  const validTrackEvidence=!trackEvidence || (
    stableMusicUrl(trackEvidence.url) && trackEvidence.httpStatus===200 &&
    digestPattern.test(trackEvidence.sha256) && Number.isFinite(Date.parse(trackEvidence.observedAt))
  );
  if(!publication || !document || !image ||
      (musicSourceHost(document)!==musicSourceHost(publication) && !matchedTracks) ||
      (cover.tracks!==undefined && !matchedTracks) || !validTrackEvidence ||
      !listedSongs.length || listedSongs.length!==cover.songIds.length || listedSongs.some(id=>!coveredSongs.has(id)) ||
      coverPublications.has(cover.publication) || !['release','upload'].includes(cover.coverKind) ||
      !['page-image','image-srcset','structured-image','open-graph-image'].includes(cover.declaredVia) ||
      !cover.pageTitle?.trim() || !cover.title?.trim() || !cover.publisher?.trim() ||
      normalizeDeclaredMusicImage(cover.declaredImage)!==normalizeDeclaredMusicImage(cover.imageUrl) ||
      cover.httpStatus!==200 || cover.imageHttpStatus!==200 ||
      !digestPattern.test(cover.htmlSha256) || !digestPattern.test(cover.sha256) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      !(Date.parse(cover.imageObservedAt)>=Date.parse(cover.observedAt))) {
    throw new Error('Invalid music publication cover evidence: '+cover.publication);
  }
  coverPublications.add(cover.publication);
}
const registeredSourceCovers=new Map(
  [...uploadCovers.covers,...uploadCovers.githubCovers,...uploadCovers.projectExternalPreviews].map(cover=>[cover.publication,cover]),
);
for(const link of uploadCovers.linkedSourcePreviews){
  const record=recordsByUrl.get(link.publication);
  const referenced=recordsByUrl.get(link.referencedPublication);
  const cover=registeredSourceCovers.get(link.referencedPublication);
  const personaProjectPreview=record?.category==='personas' && link.relationRole==='project-documentation';
  const personaVideoPreview=record?.category==='personas' && referenced?.category==='animation' && link.relationRole==='original-video';
  const alternateUpload=record?.category==='animation' && referenced?.category==='animation' &&
    link.relationRole==='verified-creator-publication';
  const eligible=personaProjectPreview || personaVideoPreview
    ? ['source-only','licensed-prompt-text'].includes(record.usage)
    : record?.usage==='source-only' && (alternateUpload || ['sources','interactive'].includes(record.category));
  if(!eligible || record.downloadable!==false || !referenced || !cover ||
    coverPublications.has(link.publication) || !coverPublications.has(link.referencedPublication) ||
    !record.relations.some(relation=>relation.role===link.relationRole && relation.url===referenced.url)){
    throw new Error('Invalid reference to a source preview: '+link.publication);
  }
  const retained=await readEvidence(link.evidence,resourceRoot);
  const observation=retained.previews?.find(row=>row.publication===record.url);
  const image=observation?.image;
  const sourceUrl=cover.sourceUrl??referenced.url;
  if(retained.method!=='isolated-headless-google-chrome' || retained.usage!=='external-link-only' ||
    observation?.referencedPublication!==referenced.url || observation.relationRole!==link.relationRole ||
    observation.previousEvidence?.sha256!==record.evidence.sha256 ||
    observation.previousEvidence.path!==record.evidence.path ||
    observation.referencedEvidence?.sha256!==referenced.evidence.sha256 ||
    observation.referencedEvidence.path!==referenced.evidence.path ||
    observation.sourceUrl!==sourceUrl || sourceUrl===record.url || image?.httpStatus!==200 ||
    image.url!==cover.imageUrl || image.sha256!==cover.sha256 || image.width!==cover.width ||
    image.height!==cover.height || image.bytes!==cover.bytes || !Number.isFinite(Date.parse(image.observedAt))){
    throw new Error('Source preview differs from its retained evidence: '+link.publication);
  }
  if(alternateUpload){
    const [first,later]=await Promise.all([record,referenced].map(r=>readEvidence(r.evidence,resourceRoot)));
    const a=first.metadata, b=later.metadata, match=observation.sameWork;
    if (!pendingCoverIds.has(record.bvid) || record.bvid===referenced.bvid || cover.bvid!==referenced.bvid ||
        a?.bvid!==record.bvid || b?.bvid!==referenced.bvid || a.pubdate>=b.pubdate ||
        a.owner?.mid!==cover.publisherId || b.owner?.mid!==cover.publisherId ||
        a.owner?.name!==record.publisher || b.owner?.name!==referenced.publisher ||
        !Number.isSafeInteger(a.duration) || a.duration<=0 || a.duration!==b.duration ||
        match?.publisherId!==cover.publisherId || match.duration!==a.duration ||
        !match.sharedTitle?.trim() || !a.title.includes(match.sharedTitle) || !b.title.includes(match.sharedTitle) ||
        !match.basis?.trim() || !digestPattern.test(match.sourceSha256) ||
        match.requestUrl!==cover.snapshotUrl || match.httpStatus!==200 || match.code!==0 ||
        !digestPattern.test(match.descriptionSha256) || match.descriptionSha256!==later.descriptionSha256 ||
        !Number.isFinite(Date.parse(match.observedAt)) || Date.parse(match.observedAt)>Date.parse(image.observedAt) ||
        !referenced.relations.some(r=>r.role==='earlier-creator-upload' && r.url===record.url)){
      throw new Error('Alternate cover must link two verified uploads of the same work: '+link.publication);
    }
  }
  if(personaProjectPreview){
    const persona=await readEvidence(record.evidence,resourceRoot);
    const projectPath=referenced.url.match(/^(https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/blob\/([a-f0-9]{40})\/)README\.md$/);
    const document=observation.personaDocument;
    if(!['interactive','sources'].includes(referenced.category) || record.publisher!==referenced.publisher ||
      !projectPath || !record.url.startsWith(projectPath[1]) || cover.commit!==projectPath[2] ||
      document?.url!==record.url || document.commit!==projectPath[2] || document.httpStatus!==200 ||
      document.sha256!==persona.pinnedDocument?.sourceSha256 ||
      !digestPattern.test(document.sha256) || !/^[a-f0-9]{40}$/.test(document.gitBlobSha) ||
      image.gitBlobSha!==cover.imageGitBlob || observation.document?.commit!==projectPath[2]){
      throw new Error('Persona preview must come from its pinned project: '+link.publication);
    }
  }
  if(personaVideoPreview){
    const persona=await readEvidence(record.evidence,resourceRoot);
    const document=retained.sourceList;
    const episode=observation.episode;
    if(document?.url!==persona.sourceList?.url || document?.rawUrl!==persona.sourceList?.rawUrl ||
      document?.commit!==persona.pinnedDocument?.commit || document?.sha256!==persona.sourceList?.sourceSha256 ||
      document?.gitBlobSha!==persona.sourceList?.gitBlobSha || document?.httpStatus!==200 ||
      !record.relations.some(relation=>relation.role==='source-list' && relation.url===document.url) ||
      episode?.bvid!==referenced.bvid || cover.bvid!==referenced.bvid ||
      !record.relations.some(relation=>relation.role==='original-video-creator' && relation.url===`https://space.bilibili.com/${cover.publisherId}/`) ||
      !/^V[1-9]\d*$/.test(episode.number) || !Number.isSafeInteger(episode.line) || episode.line<1 ||
      !Number.isSafeInteger(observation.characterLine) || observation.characterLine<=episode.line){
      throw new Error('Persona video preview must match its pinned observation index: '+link.publication);
    }
  }
  coverPublications.add(link.publication);
}
console.log(`Validated ${coverPublications.size} external links to upload and release covers.`);

const externalCoverReviews = JSON.parse(await readFile('content/external-cover-reviews.json', 'utf8'));
const pinnedExternalCovers = new Map([...uploadCovers.githubCovers, ...uploadCovers.projectExternalPreviews]
  .map(cover => [cover.publication, cover]));
const reviewedExternalPublications = new Set();
for (const review of externalCoverReviews) {
  const cover = pinnedExternalCovers.get(review.publication);
  const record = recordsByUrl.get(review.publication);
  if (!record || record.id !== review.target || !cover || cover.sha256 !== review.imageSha256 || reviewedExternalPublications.has(review.publication) ||
      !review.credit?.trim() || !['CC BY 4.0', 'CC BY-NC 4.0', 'CC BY-NC-SA 4.0'].includes(review.license) ||
      !/^[a-f0-9]{40}$/.test(review.termsGitBlob) ||
      !digestPattern.test(review.termsSha256) || !Number.isFinite(Date.parse(review.reviewedAt))) {
    throw new Error(`Invalid external cover display review: ${review.publication}`);
  }
  const image = new URL(cover.imageUrl);
  const [owner, repository, commit] = image.pathname.split('/').slice(1, 4);
  const termsPrefix = `https://github.com/${owner}/${repository}/blob/${commit}/`;
  if (image.origin !== 'https://raw.githubusercontent.com' || !/^[a-f0-9]{40}$/.test(commit) ||
      !review.termsUrl?.startsWith(termsPrefix) || review.termsUrl.length === termsPrefix.length) {
    throw new Error(`External cover and its artwork terms must share a pinned source: ${review.publication}`);
  }
  const proof = await readEvidence(record.evidence, resourceRoot);
  if (!hasRetainedFile(proof, [review.termsUrl], review.termsSha256, review.termsGitBlob)) {
    throw new Error(`External cover terms differ from retained evidence: ${review.target}`);
  }
  reviewedExternalPublications.add(review.publication);
}
console.log(`Validated ${reviewedExternalPublications.size} reviewed external cover displays.`);

const categoryArtworkLicenses=new Set([
  'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  'https://creativecommons.org/licenses/by-nc/4.0/',
  'https://creativecommons.org/licenses/by/4.0/',
  'https://creativecommons.org/publicdomain/zero/1.0/',
  'https://opensource.org/license/mit/',
]);
const categoryArtwork=JSON.parse(await readFile('content/category-preview-artwork.json','utf8'));
if (categoryArtwork.schemaVersion !== 1 || categoryArtwork.scope !== 'noncommercial-category-display') {
  throw new Error('Invalid category artwork scope');
}
const coverTargets=new Set(externalCoverReviews.map(review=>review.target));
const coverAssets=new Map();
const animaAvatars=await approvedAnimaAvatars(resources.records,categoryArtwork.assets);
for (const asset of categoryArtwork.assets) {
  const {id,target,credit,source,terms,license,original,preview,notices=[]}=asset;
  const {commit,sourceSha256,format} = source;
  const platformCover=source.platform==='bilibili';
  let verifiedCreatorPost=false;
  if (source.creatorAttachment) {
    const record=resources.records.find(r=>r.id===target);
    const post=JSON.parse(await readFile(record.evidence.path,'utf8'));
    verifiedCreatorPost=record.url===terms && post.url===terms && post.authorAccount &&
      post.termsDeclarations.includes('CC BY-NC 4.0') && license==='https://creativecommons.org/licenses/by-nc/4.0/' &&
      post.files.some(f=>f.url===source.creatorAttachment && f.sourceSha256===sourceSha256) &&
      notices.some(n=>n.path===`category-previews/${id}/NOTICE.md` && n.sha256===post.bodySha256);
    if (!verifiedCreatorPost) throw new Error(`Unverified submission artwork: ${id}`);
  }
  if (!/^[a-z0-9-]+$/.test(id) || !['webp','png','jpg'].includes(format) || !source.rawUrl.endsWith(`.${format}`)) {
    throw new Error(`Invalid cover file: ${id}`);
  }
  if (platformCover) {
    const record=resources.records.find(r=>r.id===target);
    const evidenceBytes=await readFile(source.evidence.path);
    const capture=JSON.parse(evidenceBytes);
    const post=JSON.parse(await readFile(record.evidence.path,'utf8'));
    if (sha256(evidenceBytes)!==source.evidence.sha256 || capture.video!==record.bvid ||
        source.url!==record.url || terms!==record.url || capture.url!==post.requestUrl ||
        capture.status!==200 || capture.code!==0 || capture.owner.mid!==post.metadata.owner.mid ||
        sha256(capture.credits)!==post.descriptionSha256 || license!=='https://creativecommons.org/licenses/by-nc-sa/4.0/' ||
        !capture.credits.includes('CC BY-NC-SA 4.0') || capture.imageUrl!==source.rawUrl ||
        capture.cover.replace(/^http:/,'https:')!==source.rawUrl ||
        !/^https:\/\/i\d+\.hdslb\.com\/bfs\/archive\/[a-f0-9]{40}\.(png|jpg|webp)$/.test(source.rawUrl) ||
        capture.sha256!==sourceSha256 || capture.bytes!==source.bytes) {
      throw new Error(`Invalid creator or cover evidence: ${id}`);
    }
  } else if (!/^[a-f0-9]{40}$/.test(commit) || !source.url.includes(`/blob/${commit}/`) ||
      !source.rawUrl.includes(`/${commit}/`) || !(terms.includes(`/blob/${commit}/`) || verifiedCreatorPost)) {
    throw new Error(`Category artwork must retain pinned sources: ${id}`);
  }
  if (coverAssets.has(id) || coverTargets.has(target) || !credit?.trim() || !resources.records.some(record => record.id === target) ||
      !(categoryArtworkLicenses.has(license) || animaAvatars.has(asset)) ||
      preview.parentSha256 !== sourceSha256 || original.sha256 !== sourceSha256) {
    throw new Error(`Category artwork attribution or provenance mismatch: ${id}`);
  }
  coverTargets.add(target);
  coverAssets.set(id,asset);
  for (const [name,file] of [['original',original],['preview',preview]]) {
    const extension = name === 'original' ? format : 'webp';
    const path = `category-previews/${id}/${name}.${extension}`;
    const bytes=await readFile(`public/${path}`);
    if (file.path !== path || sha256(bytes) !== file.sha256) {
      throw new Error(`Category artwork file mismatch: ${id}/${name}`);
    }
    if (name === 'original') {
      const digest=createHash('sha1');
      if (!platformCover) digest.update(`blob ${bytes.length}\0`);
      const expected=platformCover ? new URL(source.rawUrl).pathname.split('/').pop().split('.')[0] : source.gitBlobSha1;
      if (bytes.length!==source.bytes || digest.update(bytes).digest('hex')!==expected) throw new Error(`Original cover differs from source: ${id}`);
    }
  }
  if (license === 'https://opensource.org/license/mit/' && !notices.some(n=>n.path.endsWith('/LICENSE'))) {
    throw new Error(`Missing artwork license notice: ${id}`);
  }
  const noticePaths = ['NOTICE.md','LICENSE'].map(name=>`category-previews/${id}/${name}`);
  for (const {path,sha256:expectedHash} of notices) {
    if (!noticePaths.includes(path) || sha256(await readFile(`public/${path}`)) !== expectedHash) {
      throw new Error(`Category artwork notice mismatch: ${id}`);
    }
  }
}

const directoryCovers=JSON.parse(await readFile('content/directory-cover-graphics.json','utf8'));
for(const file of [...directoryCovers.assets, directoryCovers.mascot.reference, directoryCovers.mascot.preview]){
  if(sha256(await readFile(`public/${file.path}`))!==file.sha256)throw new Error(`Directory cover hash mismatch: ${file.path}`);
}

const reviews=JSON.parse(await readFile('content/reviews/artwork-uses.json','utf8'));
const chars=JSON.parse(await readFile('content/characters.json','utf8'));
const creatorSnapshot=JSON.parse(await readFile('content/research/2026-12-26/creator-originals.json','utf8'));
const originalReviews=assertCreatorOriginals(creatorSnapshot,chars,reviews);
const relatedSources=JSON.parse(await readFile('content/research/2026-12-26/representative-sources.json','utf8'));
console.log('Validated',assertRepresentativeSources(relatedSources,creatorSnapshot),'additional link-only originals and',relatedSources.pixiv.length,'Pixiv posts.');
console.log('Validated',originalReviews.files,'original file records across',originalReviews.families,'families.');
for (const rig of resourceCollections.rigs) {
  if (rig.characterId!==undefined && !chars.some(character=>character.id===rig.characterId)) {
    throw new Error(`Rig links to an unknown character: ${rig.id}`);
  }
}

function matchesCharacterProjectPreview(cover, character) {
  const project=recordsByUrl.get(cover.sourceUrl);
  const preview=uploadCovers.githubCovers.find(entry=>entry.publication===cover.sourceUrl);
  return !cover.evidence && project?.category==='interactive' && project.id===character.id &&
    project.publisher===character.author && preview?.publisher===character.author &&
    cover.sourceUrl.startsWith(`${character.originalPublication}/blob/${preview.commit}/`) &&
    ['imageUrl','imageObservedAt','imageHttpStatus','sha256','bytes','width','height']
      .every(key=>cover[key]===preview[key]);
}

async function matchesCharacterArtwork(cover, character) {
  const proof=await readEvidence(cover.evidence,resourceRoot);
  const source=proof.sources?.find(entry=>entry.characterId===character.id);
  const image=source?.image;
  if (proof.method!=='isolated-headless-google-chrome' || proof.usage!=='external-link-only' ||
      source?.publication!==cover.publication || source.sourceUrl!==cover.sourceUrl ||
      source.publisher!==cover.publisher || source.kind!==cover.kind || image?.url!==cover.imageUrl ||
      image.httpStatus!==cover.imageHttpStatus || image.observedAt!==cover.imageObservedAt ||
      !['sha256','bytes','width','height'].every(key=>cover[key]===image[key])) return false;
  const doc=source.document;
  if (doc?.httpStatus!==200 || !digestPattern.test(doc.sha256) ||
      !(Date.parse(image.observedAt)>=Date.parse(doc.observedAt))) return false;

  if (cover.kind==='creator-article-art') {
    const section=source.section;
    const alternate=source.equivalentPng;
    const validAlternate=!alternate || (alternate.requestUrl===image.url && alternate.accept===image.accept &&
      alternate.httpStatus===200 && alternate.format==='png' && alternate.sha256!==image.sha256 &&
      digestPattern.test(alternate.sha256) && digestPattern.test(image.pixelSha256) &&
      alternate.pixelSha256===image.pixelSha256 && alternate.width===image.width && alternate.height===image.height &&
      Number.isSafeInteger(alternate.bytes) && alternate.bytes>0 && Date.parse(alternate.observedAt)>=Date.parse(image.observedAt));
    const imagePattern=/^https:\/\/static\.zenn\.studio\/user-upload\/deployed-images\/[a-f0-9]+\.png\?sha=[a-f0-9]{40}$/;
    return cover.sourceUrl===undefined && doc.url.startsWith(`https://zenn.dev/${character.author}/articles/`) &&
      character.authorUrl===`https://zenn.dev/${doc.authorAccount}` && doc.authorAccount===character.author &&
      Number.isSafeInteger(doc.authorId) && doc.authorId>0 && doc.title?.trim() &&
      character.id===`${doc.authorAccount}-${section?.id}` && cover.publication===`${doc.url}#${section.id}` &&
      section.heading?.toLowerCase()===section.id && digestPattern.test(section.sha256) &&
      section.label==='SDキャラクター' && section.orderedImages?.length===2 &&
      new Set(section.orderedImages).size===2 && section.orderedImages.every(url=>imagePattern.test(url)) &&
      image.url===section.orderedImages[0] && image.format==='png' && image.accept==='image/png' && validAlternate;
  }

  const earlier=await readEvidence(source.sourceEvidence,resourceRoot);
  const commit=source.commit;
  if (!/^[a-f0-9]{40}$/.test(commit) || !/^[a-f0-9]{40}$/.test(doc.gitBlobSha) ||
      !/^[a-f0-9]{40}$/.test(image.gitBlobSha)) return false;
  if (cover.kind==='pinned-artist-original') {
    const original=earlier.gallery?.find(file=>file.url===cover.sourceUrl);
    const design=earlier.designNotes;
    const imagePath=original?.path.split('/').map(encodeURIComponent).join('/');
    return character.sourceStatus==='creator-published' && earlier.publisher===character.author &&
      earlier.credit?.originalPublication===cover.publication && earlier.credit.originalDesign===character.author &&
      design?.url===cover.publication && design.commit===commit && design.rawUrl===doc.url &&
      design.sourceSha256===doc.sha256 && design.gitBlobSha===doc.gitBlobSha &&
      original?.commit===commit && original.rawUrl===image.url && isGithubImagePath(imagePath,false) &&
      image.url.endsWith(`/${commit}/${imagePath}`) &&
      original.gitBlobSha===image.gitBlobSha && original.sourceSha256===image.sha256 &&
      ['bytes','width','height'].every(key=>original[key]===image[key]);
  }
  if (cover.kind==='project-sprite-sheet') {
    const repo=source.repository;
    const folder=source.folder;
    const model=character.id.match(/^openpet-([a-z0-9-]+)$/)?.[1];
    const path=`${model}/spritesheet.webp`;
    const rawRoot=`https://raw.githubusercontent.com/${repo?.slice('https://github.com/'.length)}/${commit}/`;
    return model && typeof repo==='string' && repo.startsWith(`${character.authorUrl}/`) &&
      earlier.publisher===character.author && earlier.pinnedDocument?.commit===commit &&
      doc.publication===earlier.url && doc.url===earlier.pinnedDocument.rawUrl &&
      doc.sha256===earlier.pinnedDocument.sourceSha256 && doc.url.startsWith(rawRoot) &&
      cover.publication===`${repo}/tree/main/${model}` && cover.sourceUrl===`${repo}/tree/${commit}/${model}` &&
      folder?.url===cover.sourceUrl && folder.httpStatus===200 && digestPattern.test(folder.sha256) &&
      Number.isFinite(Date.parse(folder.observedAt)) && Number.isSafeInteger(doc.declaration?.line) &&
      doc.declaration.line>0 && doc.declaration.text.includes(`(./${path})`) &&
      source.manifest?.url===`${rawRoot}${model}/pet.json` && source.manifest.httpStatus===200 &&
      /^[a-f0-9]{40}$/.test(source.manifest.gitBlobSha) && digestPattern.test(source.manifest.sha256) &&
      source.manifest.spritesheetPath==='spritesheet.webp' && source.manifest.displayName?.toLowerCase()===model &&
      image.path===path && image.url===rawRoot+path;
  }
  if (cover.kind==='creator-sketch') {
    const repo=earlier.html_url;
    const original=earlier.files?.find(file=>file.url===image.publication);
    return cover.sourceUrl===undefined && repo?.startsWith(`${character.authorUrl}/`) && earlier.commit===commit &&
      doc.publication===cover.publication && cover.publication.startsWith(`${repo}/blob/${commit}/`) &&
      hasRetainedFile(earlier,[doc.url],doc.sha256,doc.gitBlobSha,true) &&
      earlier.relations?.some(link=>link.role==='creator-original-artwork' && link.url===image.publication) &&
      original?.commit===commit && isGithubImagePath(original.path,false) &&
      image.url===original.rawUrl && image.bytes===original.bytes &&
      image.sha256===original.sourceSha256 && image.gitBlobSha===original.gitBlobSha &&
      doc.declaration?.text===`- \`${original.path}\`` && Number.isSafeInteger(doc.declaration.line) &&
      doc.declaration.line>0 && doc.authorship?.text.includes('original hand-drawn sketch');
  }
  return false;
}

for (const cover of uploadCovers.characterCovers) {
  const character=chars.find(entry=>entry.id===cover.characterId);
  if (!character || character.license!=='source-only' || character.preview || character.downloadable ||
      character.originalPublication!==cover.publication || character.author!==cover.publisher ||
      coverPublications.has(cover.publication) || cover.imageHttpStatus!==200 ||
      !digestPattern.test(cover.sha256) || !Number.isFinite(Date.parse(cover.imageObservedAt)) ||
      ![cover.width,cover.height,cover.bytes].every(value=>Number.isSafeInteger(value)&&value>0) ||
      !(cover.kind==='linked-project-preview' ? matchesCharacterProjectPreview(cover,character) :
        await matchesCharacterArtwork(cover,character))) {
    throw new Error(`Invalid link-only character artwork: ${cover.characterId}`);
  }
  coverPublications.add(cover.publication);
}
console.log(`Validated ${uploadCovers.characterCovers.length} link-only character artwork sources.`);

for (const link of categoryArtwork.linkedCovers) {
  const record=resources.records.find(r=>r.id===link.target);
  const character=chars.find(c=>c.id===link.character);
  const asset=coverAssets.get(link.asset);
  const review=reviews.find(r=>r.characterId===character?.id);
  const matchesArtwork=asset && link.evidence.startsWith(asset.source.url.split('/blob/')[0]+'/blob/'+asset.source.commit+'/');
  const matchesPortrait=character?.preview && [character.source,character.originalPublication].includes(link.evidence) &&
    review?.uses.featured.decision==='allowed';
  if (!record || coverTargets.has(link.target) || Boolean(link.asset) === Boolean(link.character) ||
      ![record.url,...record.relations.map(r=>r.url)].includes(link.evidence) || !(matchesArtwork || matchesPortrait)) {
    throw new Error(`Missing or ambiguous artwork evidence for ${link.target}`);
  }
  if (link.referenceEvidence) {
    const proof=await readEvidence(link.referenceEvidence,resourceRoot);
    const reference=proof.references?.find(row=>row.target===record.id);
    if (!matchesPortrait || proof.method!=='isolated-headless-google-chrome' ||
        reference?.character!==character.id || reference.publication!==record.url ||
        reference.resourceEvidence?.path!==record.evidence.path || reference.resourceEvidence.sha256!==record.evidence.sha256 ||
        !record.relations.some(relation=>relation.url===link.evidence && relation.role===reference.relationRole) ||
        reference.artwork?.url!==link.evidence || reference.artwork.preview!==character.preview ||
        !review.artworks.some(original=>original.sha256===reference.artwork.originalSha256) ||
        sha256(await readFile(`public/${character.preview}`))!==reference.artwork.previewSha256) {
      throw new Error(`Artwork reference differs from the reviewed source: ${link.target}`);
    }
  }
  coverTargets.add(link.target);
}
for (const link of categoryArtwork.matchedCovers) {
  const record=resources.records.find(r=>r.id===link.target);
  const cover=pinnedExternalCovers.get(record?.url);
  const asset=coverAssets.get(link.asset);
  const character=chars.find(c=>c.id===link.character);
  const review=reviews.find(r=>r.characterId===character?.id);
  const original=review?.artworks.find(art=>art.assetId===link.assetId);
  const approvedPortrait=character?.preview && review?.uses.featured.decision==='allowed' && original;
  if (!cover || coverTargets.has(link.target) || Boolean(link.asset)===Boolean(link.character) ||
      cover.sha256!==(asset?.original.sha256 ?? approvedPortrait?.sha256)) {
    throw new Error(`Cover must match a reviewed original: ${link.target}`);
  }
  if (approvedPortrait) await access(`public/collected/${character.id}/${original.assetId}/preview.webp`);
  coverTargets.add(link.target);
}
const songVersions=new Map(resources.records.map(record=>[record.id,record]));
function matchesSongVersion(version, song) {
  const record=songVersions.get(version.id);
  if (!record) return false;
  if (version.type!=='original-mv') {
    return ['cover','arrangement','mv','remix','dance'].includes(version.type) && record.url!==song.original.url;
  }
  if (record.url===song.original.url) return true;
  // An artist may publish another copy when the earlier upload becomes unavailable.
  const current=recordsByUrl.get(song.original.url);
  const artist=record.relations.find(link=>link.role==='uploader-profile');
  return artist && current && record.publishedAt<current.publishedAt &&
    song.versions.some(item=>item.id===current.id && item.type==='original-mv') &&
    current.relations.some(link=>link.role==='uploader-profile' && link.url===artist.url) &&
    current.relations.some(link=>link.role==='earlier-creator-upload' && link.url===record.url) &&
    record.relations.some(link=>link.role==='verified-creator-publication' && link.url===current.url);
}
const displayableSongImages=chars.filter(character=>reviews.find(review=>review.characterId===character.id)?.uses.featured.decision==='allowed');
const songImages=new Set([...displayableSongImages.map(character=>character.preview),...categoryArtwork.assets.map(asset=>asset.preview.path)]);
const songIds=new Set();
const publicLink=value=>{
 const url=new URL(value);
 return url.protocol==='https:'&&!url.username&&!url.password;
};
for(const song of songs){
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(song.id)||songIds.has(song.id)||
   !['zh','en','ja'].every(lang=>song.title?.[lang]?.trim())||!song.original?.credit?.trim()||!publicLink(song.original.url))throw new Error(`Invalid song source: ${song.id}`);
 songIds.add(song.id);
 const rights=song.original.rights;
 if(rights && (!rights.notice?.trim()||!publicLink(rights.source)))
   throw new Error(`Invalid recording rights source: ${song.id}`);
 if((rights?.catalogSource || rights?.releaseCover) && !rights.evidence)
   throw new Error(`Additional recording sources require retained evidence: ${song.id}`);
 if(rights?.evidence) {
   const snapshot=await readEvidence(rights.evidence,resourceRoot);
   const entry=snapshot.recordings?.find(row=>row.songId===song.id);
   const release=entry?.release;
   const track=entry?.track;
   const response=snapshot.responses?.find(row=>row.url===entry?.metadataSource);
   if(snapshot.method!=='apple-itunes-release-and-track-metadata' || entry?.originalSource!==song.original.url ||
      release?.url!==rights.source || release.title!==rights.releaseTitle || entry.notice!==rights.notice ||
      !release.copyright?.includes(rights.notice) || !/℗/.test(rights.notice) ||
      release.id!==track?.releaseId || !Number.isSafeInteger(track.id) ||
      !Number.isSafeInteger(track.position) || track.position<1 || !track.title?.trim() || !track.artist?.trim() ||
      !response?.url.startsWith('https://itunes.apple.com/lookup?') || !digestPattern.test(response.responseSha256) ||
      !Number.isFinite(Date.parse(response.observedAt))) {
     throw new Error(`Recording rights differ from the retained release: ${song.id}`);
   }
   const page=entry.checkedPage;
   if(rights.catalogSource && (!entry.storefront || entry.storefront!==rights.storefront ||
      rights.catalogSource!==entry.metadataSource ||
      new URL(response.url).searchParams.get('country')?.toLowerCase()!==rights.storefront ||
      !response.releaseIds?.includes(release.id))) {
     throw new Error(`Recording catalog link differs from the retained release: ${song.id}`);
   }
   if(rights.releaseCover) {
     const cover=entry.releaseArtwork;
     const image=rights.releaseCover.match(appleArtPattern);
     const share=cover?.shareImage?.match(appleArtPattern);
     if(!page || !image || share?.[1]!==image[1] || image[2]!==image[3] ||
        cover?.url!==rights.releaseCover || cover.pageDeclaredImage!==rights.releaseCover || cover.albumId!==release.id ||
        cover.publication!==page.finalUrl || cover.httpStatus!==200 || !digestPattern.test(cover.sha256) ||
        !digestPattern.test(cover.htmlSha256) || Date.parse(cover.observedAt)<Date.parse(cover.pageObservedAt) ||
        !Number.isFinite(Date.parse(cover.observedAt)) || !Number.isFinite(Date.parse(cover.pageObservedAt)) ||
        ![cover.bytes,cover.width,cover.height].every(value=>Number.isSafeInteger(value)&&value>0) ||
        Math.max(cover.width,cover.height)!==Number(image[2]) || Math.min(cover.width,cover.height)<270) {
       throw new Error(`Recording cover differs from the retained release: ${song.id}`);
     }
   }
   if(page) {
     const final=URL.parse(page.finalUrl);
     const local=entry.localCatalogMatch;
     const catalog=snapshot.responses.find(row=>row.url===local?.metadataSource);
     if(page.url!==rights.source || page.httpStatus!==200 ||
        final?.origin!=='https://music.apple.com' ||
        !/^\/[a-z]{2}\/album\//.test(final.pathname) || final.pathname.split('/').at(-1)!==String(release.id) ||
        !page.title?.includes(release.title) || !digestPattern.test(page.htmlSha256) ||
        !Number.isFinite(Date.parse(page.observedAt)) ||
        (local && (local.releaseId!==release.id || !catalog?.releaseIds?.includes(release.id) ||
          (local.trackId!==undefined && local.trackId!==track.id) ||
          (local.trackPosition!==undefined && local.trackPosition!==track.position)))) {
       throw new Error(`Recording source page differs from its cataloged release: ${song.id}`);
     }
   }
 }
 if(!song.versions.length||new Set(song.versions.map(version=>version.id)).size!==song.versions.length||
   song.versions.some(version=>!matchesSongVersion(version,song)))throw new Error(`Invalid song versions: ${song.id}`);
 if(song.image&&(!songImages.has(song.image.path)||!['characterReference','productionArt'].includes(song.image.kind)||
   !song.image.credit?.trim()||!publicLink(song.image.source)))throw new Error(`Invalid song artwork: ${song.id}`);
}
const entities=JSON.parse(await readFile('content/entities.json','utf8'));
const baselines=JSON.parse(await readFile('content/baselines.json','utf8'));
console.log('Validated',await assertAvatarExcerpts(creatorSnapshot,reviews,baselines),'credited avatar details.');
const portraits = JSON.parse(await readFile('content/research/2026-12-26/family-portraits.json', 'utf8'));
const notebookPortraits = JSON.parse(await readFile('content/research/2026-12-26/notebook-creator-sources.json', 'utf8'));
const illustrated = JSON.parse(await readFile('content/research/2026-12-29/illustrated-ai-portraits.json', 'utf8'));
const notebookRights = JSON.parse(await readFile('content/research/2026-12-29/notebooklm-image-rights.json', 'utf8'));
console.log('Validated', assertNotebookImageRights(notebookRights, [portraits, notebookPortraits, illustrated], chars, reviews),
  'NotebookLM image records and one separate publisher lead.');
console.log('Validated', assertIllustrations(illustrated, [portraits, notebookPortraits], chars, reviews),
  'link-only originals and', await assertPortraitPublications(illustrated, resources.records, resourceCollections.comics, resourceRoot),
  'related publications.');
console.log('Validated', await assertCreatorDetails({
  ...portraits,
  checks: [...portraits.checks, ...notebookPortraits.checks],
  files: [...portraits.files, ...notebookPortraits.files],
  subjects: [...portraits.subjects, ...notebookPortraits.subjects],
}, reviews, chars, baselines), 'credited details with reviewed derivative-work statements.');
// Parse every content JSON, including unpublished research and candidate records.
for(const file of await readdir('content',{recursive:true}))if(file.endsWith('.json'))JSON.parse(await readFile(`content/${file}`,'utf8'));
const sources=await Promise.all((await readdir('content/sources')).filter(f=>f.endsWith('.json')).map(async f=>JSON.parse(await readFile(`content/sources/${f}`,'utf8'))));
let candidateCount=0;
for(const file of (await readdir('content/candidates')).filter(f=>f.endsWith('.json')))candidateCount+=assertCandidateReport(JSON.parse(await readFile(`content/candidates/${file}`,'utf8')),{entities,characters:chars,sources,reviews});
if(baselines.length!==entities.length||new Set(baselines.map(b=>b.entity)).size!==entities.length)throw new Error('Each AI needs exactly one baseline selection');
for(const b of baselines){
 if(!entities.some(e=>e.id===b.entity))throw new Error('Unknown baseline AI');
 if(b.characterId!==null&&!chars.some(c=>c.id===b.characterId&&c.entity===b.entity))throw new Error(`Baseline character belongs to another AI or is missing: ${b.entity}`);
 for(const lang of ['zh','en','ja'])if(!b.nextAction?.[lang]?.trim())throw new Error('Missing localized baseline next action');
}
const seen=new Set();let images=0;
if(reviews.length!==chars.length||new Set(reviews.map(r=>r.characterId)).size!==chars.length)throw new Error('Each artwork entry requires one use review');
for(const c of chars){
 const review=reviews.find(r=>r.characterId===c.id);if(!review)throw new Error('Missing use review');assertUsageReview(review);
 if(JSON.stringify(review.attribution)!==JSON.stringify(c.attribution))throw new Error('Use review attribution mismatch');
 if(seen.has(c.id)||!/^[a-z0-9-]+$/.test(c.id))throw new Error(`Duplicate/invalid character: ${c.id}`);seen.add(c.id);
 if(c.origin!=='web-collected'||!['collected','reference'].includes(c.kind))throw new Error('Only existing, web-collected characters may be published');
 if(!entities.some(e=>e.id===c.entity))throw new Error(`Unknown entity: ${c.entity}`);
 for(const key of ['name','description','story','features','provenanceNote'])for(const lang of ['zh','en','ja'])if(!c[key]?.[lang]?.trim())throw new Error(`Missing ${lang} ${key}: ${c.id}`);
 if(!c.source?.startsWith('https://')||!c.originalPublication?.startsWith('https://')||!c.attribution?.length)throw new Error(`Missing provenance: ${c.id}`);
 if(c.downloadable){
  const s=JSON.parse(await readFile(`content/sources/${c.id}.json`,'utf8'));assertSource(s);
  const m=JSON.parse(await readFile(`public/collected/${c.id}/manifest.json`,'utf8'));
  if(JSON.stringify(review.artworks)!==JSON.stringify(m.source.originals.map(o=>({assetId:o.id,sha256:o.sha256}))))throw new Error('Use review must cover exact original hashes');
  if(JSON.stringify(review.evidence)!==JSON.stringify(m.source.evidence)||review.evidenceUrl!==s.rights.evidenceUrl)throw new Error('Use review evidence mismatch');
  if(m.normalization.generative!==false||m.source.rights.license!==c.license||m.source.originalPublication!==c.originalPublication)throw new Error(`Provenance/terms mismatch: ${c.id}`);
  if(m.assets.length!==c.assets.length)throw new Error('Asset count mismatch');
  for(const o of m.source.originals){if(sha256(await readFile(`public/${o.localPath}`))!==o.sha256)throw new Error('Original hash mismatch');images++;}
  for(const a of m.assets){for(const f of a.outputs){if(f.parentSha256!==a.originalSha256||sha256(await readFile(`public/${f.path}`))!==f.sha256)throw new Error('Derivative provenance/hash mismatch');}}
  for(const e of m.source.evidence)if(sha256(await readFile(`public/${e.localPath}`))!==e.sha256)throw new Error('Permission evidence mismatch');
  await access(`public/packs/${c.id}.zip`);await access(`public/${c.preview}`);
 }else if(c.assets.length||c.preview||review.artworks.length||review.evidence.length||Object.values(review.uses).some(u=>u.decision==='allowed'))throw new Error(`Unlicensed image mirrored or use allowed: ${c.id}`);
}
console.log(`Validated ${chars.length} sourced entries, ${entities.length} AI families, ${images} preserved originals, 3 languages, and every derivative hash.`);
console.log(`Validated ${candidateCount} unpublished candidates and metadata-only publication boundaries.`);

// Generated references have a separate archive; never treat them as collected originals.
const references=JSON.parse(await readFile('public/generated/ai-models-v5/manifest.json','utf8'));
const registry=JSON.parse(await readFile('public/generated/ai-models-v5/upstream-registry.json','utf8'));
const research=JSON.parse(await readFile('content/research/ai-video-2026-09-28.json','utf8'));
if(references.kind!=='generated-reference'||references.displayRequest.grantsUpstreamRights!==false)throw new Error('Generated references must retain their distinct provenance and display scope');
if(references.assets.length!==registry.assets.length||new Set(references.assets.map(a=>a.id)).size!==6)throw new Error('Expected six distinct identity references');
for(const key of ['title','description','notice'])for(const lang of ['zh','en','ja'])if(!references[key]?.[lang]?.trim())throw new Error(`Missing localized reference ${key}`);
for(const snapshot of references.snapshots)if(sha256(await readFile(`public/${snapshot.path}`))!==snapshot.sha256)throw new Error('Reference source snapshot mismatch');
for(const a of references.assets){
 const original=registry.assets.find(r=>r.id===a.id);
 const observation=research.observations.find(o=>o.entity===a.entity);
 if(!original||!chars.some(c=>c.id===a.characterId&&c.entity===a.entity))throw new Error('Invalid reference character mapping');
 if(a.original.sha256!==observation.generatedSha256||a.referenceEvidence.sha256!==observation.evidenceSha256||a.prompt!==original.prompt||a.sourceVideo!==original.source_video)throw new Error('Reference identity/provenance mismatch');
 for(const key of ['name','features'])for(const lang of ['zh','en','ja'])if(!a[key]?.[lang]?.trim())throw new Error('Missing localized reference data');
 for(const file of [a.original,a.preview]){
  if(!file.path.startsWith('generated/ai-models-v5/')||file.path.includes('..'))throw new Error('Invalid reference archive path');
  if(sha256(await readFile(`public/${file.path}`))!==file.sha256)throw new Error('Reference file hash mismatch');
 }
 if(a.preview.parentSha256!==a.original.sha256||a.rights.newLicenseGranted!==false||a.rights.inDownloadPacks!==false||!a.attribution.length)throw new Error('Reference processing or rights mismatch');
 await access(a.rights.evidencePath);
}
console.log('Validated six separately labeled generated references, source snapshots, identity mappings and preserved hashes.');

// Chibi turnarounds keep the selected source revision, bytes and separate rights scope.
const chibi=JSON.parse(await readFile('public/generated/super-chibi-v1/manifest.json','utf8'));
const chibiSource=JSON.parse(await readFile('public/generated/super-chibi-v1/upstream-manifest.json','utf8'));
if(chibi.kind!=='generated-reference'||chibi.displayRequest.grantsUpstreamRights!==false)throw new Error('Chibi display scope changed');
if(chibi.assets.length!==7||new Set(chibi.assets.map(a=>a.id)).size!==7)throw new Error('Expected seven distinct chibi sheets');
for(const key of ['title','description','notice','attributionNote'])for(const lang of ['zh','en','ja'])if(!chibi[key]?.[lang]?.trim())throw new Error(`Missing chibi ${key}/${lang}`);
const checkChibiFile=async file=>{
 if(!file.path.startsWith('generated/super-chibi-v1/')||file.path.includes('..'))throw new Error('Invalid chibi archive path');
 if(sha256(await readFile(`public/${file.path}`))!==file.sha256)throw new Error(`Chibi hash mismatch: ${file.path}`);
};
for(const snapshot of chibi.snapshots)await checkChibiFile(snapshot);
for(const a of chibi.assets){
 const source=chibiSource.assets.find(s=>s.character_id===a.id);
 if(!source||source.path!==a.sourcePath||source.sha256!==a.original.sha256||a.revision!==(source.image_revision??1))throw new Error('Chibi source revision mismatch');
 if(a.views.length!==3||a.views.join()!==source.views.join())throw new Error('Missing chibi views');
 for(const f of [a.original,a.preview,a.prompt,a.request,a.assetRecord])await checkChibiFile(f);
 if(a.preview.parentSha256!==a.original.sha256||a.rights.newLicenseGranted!==false||a.rights.inDownloadPacks!==false)throw new Error('Chibi processing or rights mismatch');
 for(const key of ['name','features'])for(const lang of ['zh','en','ja'])if(!a[key]?.[lang]?.trim())throw new Error('Missing localized chibi data');
 if(a.id==='glm'){
  if(a.attribution.length||a.characterId!==null||a.attributionStatus!=='original-creator-unverified'||a.rights.license!==null)throw new Error('Do not assign unverified GLM authorship or license');
 }else{
  const identity=references.assets.find(r=>r.id===a.id);
  if(!identity||a.characterId!==identity.characterId||JSON.stringify(a.attribution)!==JSON.stringify(identity.attribution)||JSON.stringify(a.rights)!==JSON.stringify(identity.rights))throw new Error('Chibi identity attribution or terms mismatch');
 }
 for(const reference of a.referenceInputs)if(reference.publishedHere&&sha256(await readFile(`public/${reference.publishedHere}`))!==reference.sha256)throw new Error('Chibi identity reference hash mismatch');
}
console.log('Validated seven current chibi revisions, preserved PNGs, previews, prompts, source snapshots and artwork-specific attribution.');

// Doodle previews preserve the selected identities and their artwork-specific records.
const doodles=JSON.parse(await readFile('public/generated/rough-doodle-v1/manifest.json','utf8'));
const generation=JSON.parse(await readFile('public/generated/rough-doodle-v1/generation-record.json','utf8'));
if(doodles.kind!=='generated-style-adaptation'||doodles.displayRequest.grantsUpstreamRights!==false)throw new Error('Doodle display scope changed');
if(doodles.assets.length!==chibi.assets.length||new Set(doodles.assets.map(a=>a.id)).size!==chibi.assets.length)throw new Error('Expected seven distinct doodles');
const checkDoodleFile=async file=>{
 if(!file.path.startsWith('generated/rough-doodle-v1/')||file.path.includes('..'))throw new Error('Invalid doodle archive path');
 if(sha256(await readFile(`public/${file.path}`))!==file.sha256)throw new Error(`Doodle hash mismatch: ${file.path}`);
};
await checkDoodleFile(doodles.stylePrompt);
await checkDoodleFile(doodles.generationRecord);
for(const lang of ['zh','en','ja']){
 if(!doodles.notice[lang]?.trim())throw new Error('Missing localized doodle notice');
 await access(doodles.templates[lang]);
}
for(const a of doodles.assets){
 const reference=chibi.assets.find(item=>item.id===a.id);
 const generated=generation.assets.find(item=>item.id===a.id);
 if(!reference||!generated||a.original.sha256!==generated.image.sha256)throw new Error('Doodle generation record mismatch');
 if(a.reference.sha256!==reference.original.sha256||a.reference.path!==`public/${reference.original.path}`||a.reference.revision!==reference.revision)throw new Error('Doodle reference mismatch');
 const pinned=`https://github.com/SelinLee/ai-moe-atlas/blob/${doodles.sourceCollection.commit}/${a.reference.path}`;
 if(a.reference.url!==pinned||a.reference.commit!==doodles.sourceCollection.commit)throw new Error('Doodle reference must be pinned to its source commit');
 if(a.prompt.sha256!==generated.prompt.sha256)throw new Error('Actual doodle prompt changed');
 if(JSON.stringify(a.attribution)!==JSON.stringify(reference.attribution)||JSON.stringify(a.rights)!==JSON.stringify(reference.rights))throw new Error('Doodle attribution or terms mismatch');
 if(a.preview.parentSha256!==a.original.sha256||a.original.width!==a.original.height)throw new Error('Doodle dimensions or preview parent mismatch');
 for(const file of [a.original,a.preview,a.prompt,a.request])await checkDoodleFile(file);
 const request=JSON.parse(await readFile(`public/${a.request.path}`,'utf8'));
 const prompt=await readFile(`public/${a.prompt.path}`,'utf8');
 if(request.prompt.trimEnd()!==prompt.trimEnd()||request.reference_sha256!==a.reference.sha256||request.output.sha256!==a.original.sha256)throw new Error('Doodle request mismatch');
}
if(sha256(await readFile(doodles.sourceCollection.path))!==doodles.sourceCollection.sha256)throw new Error('Doodle source collection changed');
console.log('Validated seven doodles, exact generation bytes and prompts, pinned references, previews and localized templates.');

const emotes = JSON.parse(await readFile('public/generated/doodle-emotes-v1/manifest.json','utf8'));
const emoteSource = emotes.sourceManifest;
const pinnedRoot = `https://github.com/SelinLee/ai-moe-atlas/blob/${emoteSource.commit}/public/`;
if (!/^[a-f0-9]{40}$/.test(emoteSource.commit) || emoteSource.url !== pinnedRoot+'generated/rough-doodle-v1/manifest.json' ||
    sha256(await readFile('public/generated/rough-doodle-v1/manifest.json')) !== emoteSource.sha256) {
  throw new Error('Emote source manifest mismatch');
}
const emoteHashes = new Set();
const expressionIds = emotes.characters[0].emotes.map(e => e.id);
if (new Set(expressionIds).size !== 12 || emotes.characters.map(c => c.id).join() !== doodles.assets.map(c => c.id).join()) {
  throw new Error('Invalid emote collection lineup');
}
for (const [index, character] of emotes.characters.entries()) {
  const avatar = doodles.assets[index];
  if (character.reference.sha256 !== avatar.original.sha256 ||
      character.reference.url !== pinnedRoot+avatar.original.path ||
      character.sourceVideo !== avatar.sourceVideo || JSON.stringify(character.rights) !== JSON.stringify(avatar.rights) ||
      JSON.stringify(character.attribution) !== JSON.stringify(avatar.attribution) ||
      character.emotes.map(e => e.id).join() !== expressionIds.join()) {
    throw new Error('Emote source, attribution or expressions mismatch for '+character.id);
  }
  for (const [i, emote] of character.emotes.entries()) {
    const stem = `generated/doodle-emotes-v1/${character.id}/${String(i+1).padStart(2,'0')}-${emote.id}`;
    if (!['zh','en','ja'].every(lang => emote.name[lang]?.trim()) ||
        emote.image.path !== stem+'.png' || emote.preview.path !== stem+'.webp' ||
        sha256(emote.prompt.text) !== emote.prompt.sha256) throw new Error('Invalid emote record: '+stem);
    for (const file of [emote.image, emote.preview]) {
      if (sha256(await readFile('public/'+file.path)) !== file.sha256) throw new Error('Emote hash mismatch: '+file.path);
    }
    emoteHashes.add(emote.image.sha256);
  }
}
if (emoteHashes.size !== emotes.imageCount || emoteHashes.size !== 84) throw new Error('Expected 84 distinct doodle emotes');
console.log('Validated 84 doodle emotes, previews, prompts and their inherited artwork credits and terms.');
