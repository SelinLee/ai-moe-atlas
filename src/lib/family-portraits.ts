import data from '../../content/research/2026-12-26/family-portraits.json';
import { repo } from './paths';

export const artistStatement = data.generalStatement;
const revision = import.meta.env.PUBLIC_ATLAS_PAGES_PACK_REVISION || 'main';
export const portraitProof = repo + '/blob/' + revision + '/content/research/2026-12-26/family-portraits.json';
const files = new Map(data.files.map(file => [file.key, file]));
export const portraitSources = new Map(data.subjects.map(subject => {
  const images = subject.images.map((binding, index) => {
    const file = files.get(binding.key);
    if (!file || file.author !== subject.author) throw new Error('Missing image evidence for ' + binding.key);
    const page = index + 1;
    const anchor = 'anchor' in file ? file.anchor : '';
    return {
      ...file, ...binding, page, id: 'creator-file-' + page,
      // Use the creator's own "Open original" links for these two editions.
      publication: 'site' in file && file.site === 'aimbti' ? file.source : file.post + (anchor ? '#' + anchor : ''),
      variant: 'variant' in binding ? binding.variant : null,
    };
  });
  return [subject.characterId, {
    ...subject, images, notes: 'notes' in subject ? subject.notes : undefined,
    detail: images.find(image => image.decision === 'detail-only'),
  }] as const;
}));
export type PortraitSources = NonNullable<ReturnType<typeof portraitSources.get>>;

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
