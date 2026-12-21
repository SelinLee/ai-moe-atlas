import type { Locale } from './i18n';
import { translate } from './whale-text';

export function fanAnalysisText(lang: Locale) {
  const tr = translate(lang);
  return {
    videos: tr('收录视频','Video entries','収録動画'),
    observed: tr('B 站有赞数记录','Bilibili like records','いいね観測件数'),
    tracks: tr('收录曲目','Song groups','楽曲グループ'),
    updated: tr('目录更新','Catalog updated','収録更新日'),
    platformScope: tr('视频来源','Video platforms','動画の公開先'),
    timeline: tr('收录视频集中在哪几个月？','When were these videos published?','収録動画の公開が集中した月は？'),
    scope: tr('仅展示有收录的发布月份。数据截至','Only months with listed videos are shown. Catalog through','収録のある公開月のみ表示。集計日'),
    choose: tr('点选柱子查看当月类型和高赞作品','Select a bar for categories and top posts','棒を選ぶとその月の種類と上位作品を表示'),
    peak(month:string, count:string, fraction:string) {
      return tr(`${month}发布的有 ${count} 条，占已知发布月份视频的 ${fraction}。`,
        `${month} accounts for ${count} videos, or ${fraction} of those with a known release month.`,
        `${month}公開の動画は ${count} 件で、公開月が判明した動画の ${fraction} を占めます。`);
    },
    types: tr('哪种视频收录最多？','Which video categories are most common?','収録が多い動画の種類は？'),
    period: tr('按发布月份查看','Publication month','公開月で表示'),
    all: tr('全部月份','All months','すべての月'),
    unknown: tr('月份未核实','Month unconfirmed','公開月未確認'),
    other: tr('其他类型','Other','その他'),
    roster: tr('收录视频构成','Share of listed videos','収録動画の内訳'),
    ranked: tr('B 站有观测视频构成','Share of observed Bilibili videos','観測済み動画の内訳'),
    top: tr('B 站高赞样本构成','Share of the most-liked sample','上位サンプルの内訳'),
    topNote: tr('按累计点赞从当前月份样本取最多 10 条','Up to 10 uploads by cumulative likes in the selected group','選択範囲で累計いいね数が多い最大10件'),
    noLikes: tr('这个分组没有可比的 B 站点赞观测。','This group has no comparable Bilibili like counts.','この範囲には比較できる Bilibili のいいね観測がありません。'),
    observations: tr('点赞观测日期（北京时间）','Like observation dates (Beijing time)','いいね観測日（北京時間）'),
    observedAt: tr('观测时刻','Observed at','観測時刻'),
    samples: tr('查看入选的作品和观测时刻','Inspect these posts and observation times','対象作品と観測時刻を確認'),
    songs: tr('哪些歌有更多收录版本？','Which songs have the most listed versions?','収録バージョンが多い曲は？'),
    songNote: tr('以曲目分组统计。一个视频有自己的投稿记录，也可能是某首歌的一个版本。','Versions are grouped by track. A video can have its own entry and also be one version of a song.','曲ごとに集計します。動画の投稿記録が楽曲の1バージョンを兼ねる場合があります。'),
    versions: tr('个版本','versions','版'),
    methods: tr('统计口径','How this is counted','集計方法'),
    methodText: tr('统计范围是本站已收录视频和歌曲目录。同一作品的投稿、重制或搬运可能各有记录。按目录中的原发布月份分组，日期待核的单列。高赞样本沿用视频榜的累计点赞排序，每条取最近一次有效观测。不同作品的发布时间、观测时刻和收录覆盖会影响结果。',
      'This page counts the atlas video catalog and song groups. Uploads, reworks and reposts can have separate records. Groups use the recorded publication month, with unknown dates listed separately. The most-liked sample uses the video ranking’s cumulative totals and each post’s last valid observation. Release age, observation times and catalog coverage shape the result.',
      '対象は当サイトの動画と楽曲です。再投稿や別編集版には別の記録が付く場合があります。収録記録の公開月で分け、年月不明は別枠にします。上位サンプルには動画ランキングと同じ累計いいね数と最新の有効な観測を使います。公開からの経過時間、観測時刻、収録範囲が結果に影響します。'),
    limits: tr('B 站为馆藏视频的主要来源。这些数字描述本站当期样本。','Bilibili is the main source for the video catalog. These figures describe the atlas sample.','動画の主な収録元は Bilibili です。数値は当サイトの収録範囲を示します。'),
    snapshot: tr('下载统计快照 JSON','Get the JSON snapshot','集計スナップショット JSON'),
    rawRanking: tr('视频榜与历史观测','Video ranking and observation history','動画ランキングと観測履歴'),
    counts(videos:string, measured:string, bili:string) {
      return tr(`本组收录 ${videos} 条视频。B 站 ${bili} 条中有 ${measured} 条拥有有效点赞观测。`,
        `${videos} videos in this group. ${measured} of its ${bili} Bilibili posts have valid like counts.`,
        `この範囲の動画は ${videos} 件。Bilibili の ${bili} 件中 ${measured} 件に有効ないいね観測があります。`);
    },
    finding(type:string, share:string) {
      return tr(`${type}占本站收录视频的 ${share}，是数量最多的类型。`,
        `${type} is the largest category at ${share} of listed videos.`,
        `${type}が最も多く、収録動画の ${share} を占めます。`);
    },
    comparison(type:string, share:string, count:string, total:string) {
      return tr(`${type}占有点赞观测的 B 站视频的 ${share}，在累计点赞最高的 ${total} 条中占 ${count} 席。`,
        `${type} make up ${share} of Bilibili posts with observations and take ${count} of the top ${total} places.`,
        `${type}は Bilibili の観測対象の ${share} で、累計いいね数の上位 ${total} 件中 ${count} 件を占めます。`);
    },
    songSummary(group:string,count:string,total:string) {
      return tr(`${group} 首曲目中，${count} 首收录了两个或更多版本。合计有 ${total} 条曲目与版本的对应记录。`,
        `Of ${group} song groups, ${count} have at least two versions. There are ${total} track-to-version entries across the catalog.`,
        `${group} 曲のうち ${count} 曲に2種類以上が収録されています。曲と各版の対応は計 ${total} 件です。`);
    },
    songInTop(count:string,total:string) {
      return tr(`《人是猫》有 ${count} 个投稿进入累计点赞最高的 ${total} 条。同一首歌的不同投稿会各占一席。`,
        `“Humans Are Cats” has ${count} uploads among the top ${total}. Separate uploads of the same song can occupy multiple places.`,
        `「人は猫」は累計いいね数の上位 ${total} 件に ${count} 件入っています。同じ曲の別投稿もそれぞれ順位に数えます。`);
    },
  };
}
