import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {assertResources,assertResourceCollections,checkUploader,readPendingAnimationCandidates} from '../scripts/lib/resources.mjs';
import {beijingTime,byCumulativeLikes,byPublicationTime} from '../src/lib/animation-ranking.mjs';
import {rankSongsByLikes} from '../src/lib/song-ranking.mjs';
import {matchesBilibiliLikeSource,readLikeArchive} from '../scripts/lib/like-archive.mjs';
const root=new URL('../',import.meta.url);
const registry=JSON.parse(await readFile(new URL('content/resources.json',root),'utf8'));
test('uploader links follow the platform account, even when a designer has a separate profile',()=>{
  const record={bvid:'BV17rxT6UEpH',relations:[
    {role:'uploader-profile',url:'https://space.bilibili.com/396691357/'},
    {role:'character-reference',url:'https://space.bilibili.com/23315338'},
  ]};
  const proof={metadata:{owner:{mid:396691357}}};
  assert.doesNotThrow(()=>checkUploader(record,proof,{publisherId:396691357}));
  assert.throws(()=>checkUploader(record,proof,{publisherId:23315338}),/publisher ID/);
  assert.throws(()=>checkUploader(record,proof,{publisherId:0}),/publisher ID/);
  const incorrect=structuredClone(record);
  incorrect.relations[1].role='uploader-profile';
  assert.throws(()=>checkUploader(incorrect,proof),/publisher ID/);
});
test('an alternate cover keeps the original upload pending and both observations separate',async()=>{
  const evidence=JSON.parse(await readFile(new URL('content/upload-cover-links.json',root),'utf8'));
  const records=new Map(registry.records.map(r=>[r.url,r]));
  const alternates=evidence.linkedSourcePreviews.filter(row=>row.relationRole==='verified-creator-publication');
  for(const link of alternates){
    const original=records.get(link.publication),later=records.get(link.referencedPublication);
    assert.ok(evidence.pending.some(row=>row.bvid===original.bvid));
    assert.ok(!evidence.covers.some(row=>row.bvid===original.bvid));
    assert.ok(evidence.covers.some(row=>row.bvid===later.bvid));
    assert.notEqual(original.likes.sourceUrl,later.likes.sourceUrl);
    assert.equal(original.publisher,later.publisher);
    assert.ok(original.publicationDate<=later.publicationDate);
  }
});
test('serial upload order preserves explicit episode numbers and split postings independently',()=>{
  const records=['a','b','c','d'].map(id=>({id,category:'sources',verification:{result:'metadata-verified'},relations:[]}));
  const collections={stickers:[],rigs:[],comics:[{id:'a',series:'Series',episode:38},{id:'b',series:'Series',sequence:39,episode:39},{id:'c',series:'Series',sequence:40,episode:39},{id:'d',series:'Series',sequence:41}]};
  assert.doesNotThrow(()=>assertResourceCollections(collections,records));
  const invalid=structuredClone(collections);invalid.comics[2].sequence=39;
  assert.throws(()=>assertResourceCollections(invalid,records),/series order/);
});
test('the song ranking uses the best observed version and retains unranked tracks',()=>{
  const songs=[
    {id:'unranked',versions:[{id:'source'}]},
    {id:'zero',versions:[{id:'zero-version'}]},
    {id:'one',versions:[{id:'one-version'}]},
    {id:'two',versions:[{id:'two-version'},{id:'leading-version'}]},
  ];
  const records=new Map([['zero-version',0],['one-version',5],['two-version',4],['leading-version',7]]
    .map(([id,count])=>[id,{id,likes:{count}}]));
  assert.deepEqual(rankSongsByLikes(songs,records).map(({song,leading})=>[song.id,leading?.id]),[
    ['two','leading-version'],['one','one-version'],['zero','zero-version'],['unranked',undefined],
  ]);
});
test('Beijing observation timestamps preserve the time and local day',()=>{
  assert.equal(beijingTime.format(new Date('2026-11-20T16:00:01.000Z')),'2026-11-21 00:00:01');
});
test('new resources retain source chains, video metadata and hashed evidence',async()=>{
  assert.equal(await assertResources(registry,root),registry.records.length);
  const commentary=registry.records.find(r=>r.bvid==='BV1YFn46SEEr');
  assert.ok(commentary.relations.some(r=>r.url.endsWith('/BV1AAnt6qEek/')));
  assert.ok(registry.records.some(r=>r.category==='interactive'));
});
test('source-only records reject artwork exports, missing languages and false verification',async()=>{
  for(const mutate of [r=>r.preview='unreviewed.webp',r=>r.downloadable=true,r=>delete r.summary.ja,r=>r.verification.httpStatus=412,r=>r.evidence.sha256='0'.repeat(64)]){
    const copy=structuredClone(registry);mutate(copy.records.find(r=>r.verification.result==='metadata-verified'));
    await assert.rejects(()=>assertResources(copy,root));
  }
});
test('a prompt archive requires permission for that card and matching original bytes',async()=>{
  const archived=registry.records.find(r=>r.id==='persona-glm-zcode');
  const other=registry.records.find(r=>r.id==='persona-gemini-zcode');
  const linked=registry.records.find(r=>r.id==='persona-deepseek-fanpack');
  const validate=record=>assertResources({...registry,pendingAnimationEvidence:undefined,records:[record]},root);
  await assert.rejects(()=>validate({...linked,usage:archived.usage,promptArchive:archived.promptArchive}),/text-specific permission/);
  await assert.rejects(()=>validate({...archived,promptArchive:other.promptArchive}),/hash mismatch/);
});
test('same-day uploads sort by official time while equal likes use the BV ID',async()=>{
  const first={id:'bv1a',publicationDate:'2026-11-08',publishedAt:'2026-11-07T17:00:00.000Z',likes:{count:10}};
  const last={...first,id:'bv1z',publishedAt:'2026-11-07T18:00:00.000Z'};
  const dateOnly={...first,id:'bv10',publishedAt:undefined};
  assert.deepEqual([first,dateOnly,last].sort(byPublicationTime),[last,first,dateOnly]);
  assert.deepEqual([last,first].sort(byCumulativeLikes),[first,last]);
  const copy=structuredClone(registry);
  const video=copy.records.find(row=>row.publishedAt);
  video.publishedAt=new Date(Date.parse(video.publishedAt)-1000).toISOString();
  await assert.rejects(()=>assertResources(copy,root),/Publication time differs/);
});
test('pending animation evidence is checked and cannot duplicate cataloged BV IDs',async()=>{
  const path='content/research/2026-11-07/bilibili-cumulative-likes-provenance.json';
  const bytes=await readFile(new URL(path,root));
  const pendingAnimationEvidence={path,kind:'browser-metadata-extract',sha256:createHash('sha256').update(bytes).digest('hex')};
  const draft={records:[],pendingAnimationEvidence};
  const candidates=await readPendingAnimationCandidates(draft,root);
  assert.deepEqual(candidates.map(row=>row.bvid),['BV1rfsf6PEiQ','BV1NL4u6MEGE']);
  await assert.rejects(()=>readPendingAnimationCandidates({...draft,records:[{bvid:candidates[0].bvid}]},root),/duplicate/);
  await assert.rejects(()=>readPendingAnimationCandidates({...draft,pendingAnimationEvidence:{...pendingAnimationEvidence,sha256:'0'.repeat(64)}},root),/hash mismatch/);
});
test('explicit candidate selection rejects empty and already cataloged selections without requesting video metadata',()=>{
  const script=fileURLToPath(new URL('scripts/collect-bilibili-likes.mjs',root));
  const cataloged=registry.records.find(row=>row.category==='animation').bvid;
  for(const args of [[],[cataloged]]){
    const result=spawnSync(process.execPath,[script,'--candidate-selection',...args],{encoding:'utf8',timeout:5000});
    assert.equal(result.status,1);
    assert.match(result.stderr,/requires at least one BV ID outside the catalog/);
  }
});
test('the public like archive retains current evidence bytes and historical batches',async()=>{
  const archives=await readLikeArchive(root);
  const current=archives.find(archive=>archive.path===registry.pendingAnimationEvidence.path);
  assert.equal(current.sha256,registry.pendingAnimationEvidence.sha256);
  assert.deepEqual(current.bytes,await readFile(new URL(current.path,root)));
  const ranked=registry.records.filter(row=>row.likes);
  const archiveByPath=new Map(archives.map(archive=>[archive.path,archive]));
  const observationsByPath=new Map(archives.map(archive=>[archive.path,
    new Map(JSON.parse(archive.bytes).videos.map(video=>[video.bvid,video])),
  ]));
  const snapshotPath=row=>row.likes.evidence?.path ?? row.evidence.path;
  for(const row of ranked){
    const observation=observationsByPath.get(snapshotPath(row))?.get(row.bvid);
    assert.equal(observation?.likes,row.likes.count,row.bvid);
    assert.equal(observation.observedAt,row.likes.observedAt,row.bvid);
    assert.equal(archiveByPath.get(snapshotPath(row)).sha256,(row.likes.evidence??row.evidence).sha256,row.bvid);
  }
  const lastSuccessful=new Map(ranked.map(row=>[row.bvid,row]));
  for(const failure of current.refreshFailures){
    const previous=lastSuccessful.get(failure.bvid);
    assert.ok(previous && snapshotPath(previous)!==current.path);
    assert.notEqual(Date.parse(previous.likes.observedAt),Date.parse(failure.observedAt));
  }
  assert.ok(archives.some(archive=>archive.route==='evidence/likes/2026-11-07/bilibili-cumulative-likes.json'));
});

test('a season like observation requires the official response for its identified sibling video',async()=>{
  const record=registry.records.find(row=>row.bvid==='BV1hyWF61EnQ');
  const snapshot=JSON.parse(await readFile(new URL(record.likes.evidence.path,root)));
  const [episode]=snapshot.videos;
  assert.ok(matchesBilibiliLikeSource(snapshot,episode));
  assert.equal(matchesBilibiliLikeSource(snapshot,{...episode,sourceVideoBvid:episode.bvid}),false);
  assert.equal(matchesBilibiliLikeSource(snapshot,{...episode,snapshotUrl:episode.snapshotUrl.replace(episode.sourceVideoBvid,episode.bvid)}),false);
  await assert.rejects(()=>assertResources({...registry,pendingAnimationEvidence:undefined,records:[{...record,relations:[]}]},root),/matching episode/);
});
