import { readdir, readFile, mkdir, writeFile, access } from 'node:fs/promises';
import sharp from 'sharp';
import { assertSource, sha256, sourceUrl } from './lib/policy.mjs';

import { extractMuseumReply } from './lib/self-portraits.mjs';

// Never scrape directly into published content. Only reviewed source records enter here.
const requested=process.argv[2];
const files=(await readdir('content/sources')).filter(f=>f.endsWith('.json')&&(!requested||f===`${requested}.json`));
if (!files.length) throw new Error('No reviewed source found');
async function download(url,expectedHash){
 // Permit up to 25 MiB for hash-pinned originals. Keep the 25 MB limit for unpinned downloads.
 const limit=expectedHash?25*1024*1024:25_000_000;
 const checkSize=size=>{if(size>limit)throw new Error(`Source exceeds ${limit} bytes`);};
 const response=await fetch(url,{signal:AbortSignal.timeout(45000),redirect:'error',headers:new URL(url).hostname==='i.pximg.net'?{Referer:'https://www.pixiv.net/'}:{}});
 if(!response.ok)throw new Error(`${response.status}: ${url}`);
 checkSize(Number(response.headers.get('content-length')));
 const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;checkSize(size);chunks.push(chunk);}return Buffer.concat(chunks);
}
for(const file of files){
 const s=JSON.parse(await readFile(`content/sources/${file}`,'utf8'));assertSource(s);
 const dir=`public/collected/${s.id}`;await mkdir(`${dir}/evidence`,{recursive:true});
 let previous;try{previous=JSON.parse(await readFile(`${dir}/source.json`,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 if(previous && previous.revision!==s.revision)throw new Error('Use a new source ID for a new upstream revision; originals are immutable');
 const record={...s,retrievedAt:previous?.retrievedAt??new Date().toISOString(),evidence:[],originals:[]};
 async function retain(path,url,expectedHash,extract){
  let bytes,missing=false;try{bytes=await readFile(path);}catch(e){if(e.code!=='ENOENT')throw e;missing=true;bytes=await download(url,expectedHash);if(extract)bytes=extract(bytes);}
  const prior=[...(previous?.originals??[]),...(previous?.evidence??[])].find(x=>x.localPath===path.replace('public/',''));
  const digest=sha256(bytes);
  if(prior && digest!==prior.sha256)throw new Error(`Original hash mismatch: ${path}`);
  if(expectedHash && digest!==expectedHash)throw new Error('Reviewed source hash mismatch');
  if(missing)await writeFile(path,bytes,{flag:'wx'});
  return bytes;
 }
 for(const p of s.evidenceFiles??[]){const url=sourceUrl(s,p),localPath=`${dir}/evidence/${p.split('/').at(-1)}.txt`;const bytes=await retain(localPath,url);record.evidence.push({sourceUrl:url,localPath:localPath.replace('public/',''),sha256:sha256(bytes)});}
 for(const [i,e] of (s.evidenceSnapshots??[]).entries()) {const localPath=`${dir}/evidence/source-statement-${i+1}.json`;const bytes=Buffer.from(JSON.stringify(e,null,2)+'\n');await writeFile(localPath,bytes);record.evidence.push({sourceUrl:e.url,localPath:localPath.replace('public/',''),sha256:sha256(bytes)});}
 for(const f of s.files){
  const vector=s.platform==='github-model-reply';
  await mkdir(`${dir}/${f.id}`,{recursive:true});const ext=vector?'svg.txt':f.path.split('.').at(-1).toLowerCase(),url=sourceUrl(s,f.path),localPath=`${dir}/${f.id}/original.${ext}`;
  const bytes=await retain(localPath,url,f.sha256,vector?extractMuseumReply:null);
  const m=vector?{width:300,height:300,hasAlpha:false}:await sharp(bytes,{limitInputPixels:40_000_000}).metadata();
  record.originals.push({...f,sourceUrl:url,sourcePage:vector||['bilibili','pixiv','wikimedia-commons'].includes(s.platform)?s.pageUrl:`https://github.com/${s.repository}/blob/${s.revision}/${f.path}`,localPath:localPath.replace('public/',''),sha256:sha256(bytes),width:m.width,height:m.height,alpha:!!m.hasAlpha,bytes:bytes.length});
 }
 await writeFile(`${dir}/source.json`,JSON.stringify(record,null,2)+'\n');console.log(`Collected ${s.id}: ${record.originals.length} originals, attribution and license evidence retained`);
}
