import source from '../../content/research/2026-12-26/muse-minimax-originals.json';
import { blobUrl, linesUrl, originalUrl } from './original-review.mjs';
import { path, repo } from './paths';
import type { Locale } from './i18n';

const revision = import.meta.env.PUBLIC_ATLAS_PAGES_PACK_REVISION || 'main';
export const editionProof = repo + '/blob/' + revision + '/content/research/2026-12-26/muse-minimax-originals.json';
export const designSource = source;
const earlier = {...source,commit:source.initialCommit};
const {terms} = source;
export const creditLink = linesUrl(source,terms.artwork,terms.attribution);
export const limitsLink = linesUrl(source,terms.artwork,terms.scope);
export const holidayLink = linesUrl(source,terms.holiday,terms.holidayLines);

export const designEditions = new Map(source.sets.map(set => {
  const editions = set.editions.map(edition => ({
    ...edition, anchor:'creator-set-' + edition.id,
    listing:linesUrl(source,edition.authority,edition.lines),
    files: edition.files.map(file => {
      // Archive names changed on December 20. Match the earlier path to the
      // current file, keeping differently drawn versions separate.
      const other = set.editions.find(e => e.id === (edition.id === 'current' ? 'early' : 'current'));
      const pair = other?.files.find(f => edition.id === 'current'
        ? 'initialPath' in f && f.initialPath === file.path
        : 'initialPath' in file && file.initialPath === f.path);
      return {
        ...file, pair:pair?.page, original:originalUrl(source,file),
        publication:blobUrl(source,file.path),
        earlier:'initialPath' in file && file.initialPath ? blobUrl(earlier,file.initialPath) : null,
        fileLine:'line' in file && file.line ? linesUrl(source,set.notes,'L'+file.line) : null,
      };
    }),
  }));
  return [set.characterId, {
    ...set, editions, files:editions.flatMap(e=>e.files),
    credit:linesUrl(source,set.notes,set.grantLine), design:linesUrl(source,set.notes,set.markers),
  }] as const;
}));
export type DesignSet = NonNullable<ReturnType<typeof designEditions.get>>;
export const designByResource = new Map([...designEditions.values()].flatMap(set=>set.editions.map(edition=>
  [edition.resourceId,{set,edition}] as const
)));
export function designLink(lang:Locale, id:string) {
  const match = designByResource.get(id);
  return match && path(lang+'/characters/'+match.set.characterId+'/#'+match.edition.anchor);
}
export const designLabels = {
  zh: {
    title:'原图与版本对照', current:'现行设定', early:'11 月 26 日初版', christmas:'圣诞限定', stickers:'群聊表情包',
    source:'作者清单', grant:'署名与许可', limits:'第三方标识', proof:'核验记录', original:'打开原图', earlier:'初版文件',
    before:'对照初版', after:'对照新版', holiday:'限定版许可', checks:'文件与校验值',
    muse:'Spark 是两张三视图的原型。12 月 20 日，作者重新绘制了两套 Ember 和 Wonder Full，并更新补充设定。可在新旧版之间逐张对照。',
    minimax:'奇幻版手持海螺，科技版手持场记板。两套造型各有小、中、大三档立绘，另有九张群聊表情。',
    note:'作者对其原创部分采用 CC BY-NC-SA 4.0。图中的品牌标识另有权利人，本站只提供作者原件链接。',
  },
  en: {
    title:'Originals and versions',current:'Current designs',early:'November 26 originals',christmas:'Christmas edition',stickers:'Chat stickers',
    source:'Artist’s list',grant:'Credits and terms',limits:'Third-party marks',proof:'Verification record',original:'Open original',earlier:'Initial file',
    before:'Compare first version',after:'Compare update',holiday:'Holiday terms',checks:'Files and checksums',
    muse:'Spark is the basis for both turnarounds. On December 20 the artist redrew Ember and Wonder Full in both styles and updated the design notes. Each of these five files links to its counterpart.',
    minimax:'The fantasy design carries a conch, the tech design a clapperboard. Each has three sizes. The set also includes nine chat stickers.',
    note:'The artist licenses their original contributions under CC BY-NC-SA 4.0. Brand marks have separate rightsholders. The atlas links to the artist’s files.',
  },
  ja: {
    title:'原画と版の比較',current:'現行版',early:'11月26日の初版',christmas:'クリスマス限定',stickers:'チャット用スタンプ',
    source:'作者の一覧',grant:'クレジットと利用条件',limits:'第三者の標章',proof:'照合記録',original:'原画を開く',earlier:'初版ファイル',
    before:'初版と比較',after:'新版と比較',holiday:'限定版の利用条件',checks:'ファイルとハッシュ値',
    muse:'2枚の三面図の基準は Spark です。12月20日に作者が両スタイルの Ember と Wonder Full を描き直し、補足設定も更新しました。各画像から新旧の版を見比べられます。',
    minimax:'幻想版は巻き貝、テクノロジー版はカチンコを手にしています。各スタイルに小・中・大の立ち絵があり、チャット用スタンプも9枚あります。',
    note:'作者の創作部分は CC BY-NC-SA 4.0 です。ブランドのマークには個別の権利者がいるため、図鑑では原画へのリンクのみを掲載しています。',
  },
};
