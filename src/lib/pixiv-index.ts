import snapshot from '../../content/research/2026-12-26/zipzippipe-pixiv-index.json';
import { portraitSources } from './family-portraits';
import { path } from './paths';
import { characters, characterIdentity } from './data';
import { translate } from './whale-text';
import { useReview } from './usage';
import type { Locale } from './i18n';

type GalleryFile = {
  url: string; position: number; width: number; height: number; sha256: string;
  terms: string; label: Record<Locale,string>; characterId?: string; asset?: string;
  comparison?: string;
  bilibili?: {
    resource: string; position: number; sha256: string; width: number; height: number;
    memberFromLeft?: number;
  };
};
type Album = {id:number; title:string; resource:string; url:string; pageCount:number; files:GalleryFile[]};
export const galleryRoute = 'creators/zipzippipe/gallery/';
// Newly catalogued designs can be connected to a prior gallery by its exact
// image digest without changing the historical index or granting full use.
const supplement = new Map([...portraitSources.values()].flatMap(group =>
  group.images.filter(file => file.post.startsWith('https://www.pixiv.net/artworks/') && file.kind === 'portrait')
    .map(file => [file.sha256, group.characterId] as const)));
export const gallery: Omit<typeof snapshot,'albums'> & {albums:Album[]} = {
  ...snapshot, albums: snapshot.albums.map(album => ({
    ...album, files: album.files.map((file: GalleryFile) => ({
      ...file, characterId: file.characterId ?? supplement.get(file.sha256),
    })),
  })),
};
export function reviewedPortrait(file: GalleryFile) {
  if (!file.characterId || !file.asset || file.terms === 'source-only') return false;
  return useReview(file.characterId)?.artworks.some(a => a.assetId === file.asset && a.sha256 === file.sha256);
}
export const galleryLabel = {zh:'逐图查看出处与授权', en:'Image sources and rights', ja:'画像別の出典と利用条件'};
export const albumByResource = new Map(gallery.albums.map(album => [album.resource, album]));
export const albumAnchor = (id: number) => 'album-' + id;
export const imageAnchor = (id: number, position: number) => 'pixiv-' + id + '-' + position;
export const galleryLink = (lang: Locale, anchor = '') => path(lang + '/' + galleryRoute + (anchor ? '#' + anchor : ''));

export const fileByCharacter = new Map<string, string[]>();
const charactersById = new Map(characters.map(c => [c.id,c]));
export const albumKeywords = new Map<string, string>();
for (const album of gallery.albums) {
  const words = new Set<string>([album.title]);
  for (const file of album.files) {
    Object.values(file.label).forEach(label => words.add(label));
    if (file.characterId) {
      const links = fileByCharacter.get(file.characterId) ?? [];
      links.push(imageAnchor(album.id, file.position));
      fileByCharacter.set(file.characterId, links);
      const c = charactersById.get(file.characterId);
      if (c) words.add(characterIdentity(c));
    }
  }
  albumKeywords.set(album.resource, [...words].join(' '));
}

export function galleryText(lang: Locale) {
  const tr = translate(lang);
  return {
    title: tr('ZipZipPipe 图集索引', 'ZipZipPipe gallery index', 'ZipZipPipe 作品集の索引'),
    intro: tr('按作者在 Pixiv 的原始顺序查找立绘和表情。页码从 1 开始，图名由图鉴整理。', 'Find portraits and reactions in the artist’s original Pixiv order. Numbers start at 1. The atlas supplies the image labels.', '作者の Pixiv 掲載順に立ち絵や表情を探せます。番号は1から始まり、各画像の見出しは図鑑が付けています。'),
    names: [
      tr('AI娘化', 'AI Girls', 'AI 娘化'),
      tr('鲸鱼娘表情包', 'Whale Girl reactions', 'クジラ娘の表情集'),
      tr('一些更新', 'Some updates', '追加の立ち絵'),
    ],
    notes: [
      tr('预览保留完整画面，仅等比缩放、留白和转换格式。授权范围限于这组 Pixiv 原图，B 站另版请查看原帖。', 'Previews keep the full image with proportional scaling, padding and format conversion. These terms apply only to this Pixiv set. Check the Bilibili posts for other versions.', 'プレビューは縦横比を保った縮小、余白の追加、形式変換のみです。利用条件はこの Pixiv 作品集のみが対象です。Bilibili 版は各投稿をご確認ください。'),
      tr('原设为上善的鲸鱼娘，ZipZipPipe 负责二次设计。请在作者图集中按编号查看。', 'ZipZipPipe adapted 上善’s Whale Girl. Find each reaction by number in the original post.', '上善のクジラ娘を ZipZipPipe がアレンジした作品です。原投稿で各番号の画像をご覧ください。'),
      tr('合照中的名字根据服装和位置推测，作者没有逐页标名。身份未确认的图只描述画面。', 'Group comparisons use costume and position as clues. The artist did not label those pages individually. Unidentified portraits are described by appearance.', '集合絵との照合は衣装と位置からの推定です。作者が各画像に記名したものではありません。名前が未確認の画像は外見のみを記しています。'),
    ],
    jump: tr('跳转到图集','Jump to a set','作品集を選ぶ'),
    search: tr('搜索角色或表情','Search portraits and reactions','キャラクターや表情を検索'),
    placeholder: tr('试试「摸头」或「Llama」','Try “Head pats” or “Llama”','「太鼓」や「Llama」で検索'),
    empty: tr('没有找到，试试更短的关键词。','No matches. Try a shorter search.','該当なし。短い言葉でお試しください。'),
    reset: tr('清空','Clear','クリア'),
    checked: tr('核对日期','Checked','確認日'),
    generated: tr('AI 生成','AI-generated','AI 生成'),
    credit: tr('署名 · 非商用','Credit required · Noncommercial','要クレジット・非商用'),
    links: tr('仅提供出处','Source links only','出典リンクのみ'),
    view: tr('打开作者图集','Open on Pixiv','Pixiv で見る'),
    character: tr('角色页','Character','キャラクター'),
    original: tr('鲸鱼娘原设','Original Whale Girl design','クジラ娘の原案'),
    evidence: tr('逐图核验记录','Verification record','照合記録'),
    sameComposition: tr('构图吻合','Matching composition','構図が一致'),
    variant: tr('另版对照','Related version','別バージョン'),
    group: tr('合照推测','Possible group match','集合絵から推定'),
    member: (n:number) => tr('左起第 '+n+' 位','No. '+n+' from the left','左から'+n+'人目'),
    inscription: tr('工装有文字标识','Name on workwear','作業着に表記あり'),
    unnamed: tr('角色待确认','Identity unconfirmed','名前未確認'),
    top: tr('回到索引','Back to index','索引に戻る'),
  };
}
