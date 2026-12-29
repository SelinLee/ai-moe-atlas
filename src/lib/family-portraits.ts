import data from '../../content/research/2026-12-26/family-portraits.json';
import notebook from '../../content/research/2026-12-26/notebook-creator-sources.json';
import illustrated from '../../content/research/2026-12-29/illustrated-ai-portraits.json';
import { characters } from './data';
import { repo } from './paths';
import type { Locale } from './i18n';

const individual = data.artworkStatement;
const statements = [data.generalStatement, individual];
export const artistCredit = (name:string, basis?:string) =>
  basis === individual.scope ? name + ' (@' + individual.handle + ')' : '@' + name;
const embed = data.checks.find(c => c.id === individual.check)?.url;
const revision = import.meta.env.PUBLIC_ATLAS_PAGES_PACK_REVISION || 'main';
const proofRoot = repo + '/blob/' + revision + '/content/research/';
const latestProof = proofRoot + '2026-12-29/illustrated-ai-portraits.json';
const collections = [
  { snapshot: data, proof: proofRoot + '2026-12-26/family-portraits.json' },
  { snapshot: notebook, proof: proofRoot + '2026-12-26/notebook-creator-sources.json' },
  { snapshot: illustrated, proof: latestProof },
];
const files = new Map([...data.files, ...notebook.files, ...illustrated.files].map(file => [file.key, file]));
const rechecked = new Map(illustrated.rechecks.flatMap(group => group.images.map(image => [image.key, image.checkedAt] as const)));
export const portraitSources = new Map(collections.flatMap(({ snapshot, proof }) => snapshot.subjects.map(subject => {
  // Append later sightings without changing published figure numbers or the original review.
  const additions = illustrated.rechecks.find(r => r.characterId === subject.characterId)?.additionalImages;
  const notes = additions?.length ? characters.find(c => c.id === subject.characterId)?.provenanceNote
    : 'notes' in subject ? subject.notes : undefined;
  const images = [...subject.images, ...(additions ?? [])].map((binding, index) => {
    const file = files.get(binding.key);
    if (!file || file.author !== subject.author) throw new Error('Missing image evidence for ' + binding.key);
    const page = index + 1;
    const anchor = 'anchor' in file ? file.anchor : '';
    return {
      ...file, ...binding, page, id: 'creator-file-' + page,
      // Use the creator's own "Open original" links for these two editions.
      publication: 'site' in file && file.site === 'aimbti' ? file.source : file.post + (anchor ? '#' + anchor : ''),
      alternatePost: 'embed' in file ? file.embed : undefined,
      verifiedAt: rechecked.get(file.key) ?? file.checkedAt,
      variant: 'variant' in binding ? binding.variant : null,
    };
  });
  const detail = images.find(image => image.decision === 'detail-only');
  const grant = detail && statements.find(g => g.author === subject.author && g.url === subject.termsUrl &&
    (!('sourceKey' in g) || g.sourceKey === detail.key));
  if (detail && !grant) throw new Error('Missing statement for ' + detail.key);
  return [subject.characterId, {
    ...subject, images, proof, notes,
    recheck: images.some(image => rechecked.has(image.key)) ? latestProof : undefined,
    detail, grant, embed: grant === individual ? embed : undefined,
  }] as const;
})));
export type PortraitSources = NonNullable<ReturnType<typeof portraitSources.get>>;

// A post can contain several designs, and a character can reappear in another
// post. Link to the exact reviewed figure instead of the author's first page.
type Appearance = { id:string; page:string; name:Record<Locale,string> };
export const appearances = new Map<string, Appearance[]>();
const expanded = illustrated.rechecks.filter(group => group.additionalImages?.length);
for (const row of [...illustrated.subjects, ...expanded]) {
  const character = characters.find(c => c.id === row.characterId)!;
  for (const file of portraitSources.get(character.id)!.images) {
    const list = appearances.get(file.post) ?? [];
    if (!list.some(item => item.id === character.id)) {
      list.push({id:character.id, page:file.id, name:character.name});
    }
    appearances.set(file.post, list);
  }
}

const specificText = {
  zh: {statement:'本图二创说明', solo:'正面像', file:'作者高清原图', embedded:'查看原帖嵌入版'},
  en: {statement:'Derivative works for this sheet', solo:'Front view', file:'Full-resolution original', embedded:'View embedded post'},
  ja: {statement:'この設定画の二次創作について', solo:'正面図', file:'作者の高解像度原画', embedded:'埋め込み投稿を見る'},
};
export function portraitTerms(lang:Locale, basis?:string) {
  return basis === individual.scope
    ? {...portraitText[lang], ...specificText[lang], scope:individual.context[lang]}
    : portraitText[lang];
}
export const sheetLinks = specificText;
export const reviewLabels = {
  zh: {again:'最新复核记录', versions:'查看同家族版本', series:'同篇角色', art:'作者原图'},
  en: {again:'Latest recheck', versions:'Compare family designs', series:'In the same article', art:'Original art'},
  ja: {again:'再確認の記録', versions:'同じAIの別デザイン', series:'同じ記事のキャラクター', art:'作者の原画'},
};

export const portraitText = {
  zh: {
    title: '原图出处与使用说明', statement: '作者总体二创说明', group: '合照', solo: '立绘',
    scope: '依据作者在视频简介中的总体二创说明，本站仅作非商业署名头像展示。原帖未单列这张图的转载许可，整图和下载包不在展示范围内。',
    changes: '按原像素截取天然无标的正方形局部，在画面下方另排作者名。未去标、重绘或放大。文件中也保留了作者、来源和取景信息。',
    method: '取景记录', detail: '本站展示头像局部', links: '仅链接原图', checked: '逐图核验记录',
    hashes: '原件 SHA-256', guide: '查看依据', since: '发布于',
  },
  en: {
    title: 'Original images and usage notes', statement: 'General statement on remixes', group: 'Group', solo: 'Portrait',
    scope: 'We show a credited, noncommercial avatar detail based on the artist’s general statement in a video description. We found no separate repost license for this image. The full artwork and download packs are excluded.',
    changes: 'We took an unmarked square at native resolution and added the artist’s name below the picture. No marks were erased, no parts redrawn and no pixels enlarged. The file also records authorship, source and framing.',
    method: 'Framing record', detail: 'Avatar detail shown here', links: 'Source link only', checked: 'Image verification record',
    hashes: 'Original SHA-256', guide: 'Review basis', since: 'Published',
  },
  ja: {
    title: '原画の出典と利用条件', statement: '作者の二次創作全般に関する説明', group: '集合絵', solo: '立ち絵',
    scope: '動画の説明欄にある作者の二次創作全般に関する説明をもとに、非営利で作者名付きのアイコンの一部のみを掲載しています。個別の転載許諾は未確認です。全体画像の掲載や素材集の配布は行いません。',
    changes: 'マークのない部分を原寸の正方形で切り出し、画像の下に作者名を添えています。マークの除去、描き直し、拡大は行っていません。ファイルにも作者、出典、切り出し範囲を記録しました。',
    method: '切り出し記録', detail: 'アイコンの一部を掲載', links: '原画へのリンクのみ', checked: '画像別の確認記録',
    hashes: '原画の SHA-256', guide: '判断の根拠', since: '公開日',
  },
};
