import type { Locale } from './i18n';
import { translate } from './whale-text';

export const analysisRoute = 'analysis/';
export const catSongRoute = 'features/humans-are-cats/';
export const memeRoute = (id:string) => `memes/${id}/`;
export const riceRoute = memeRoute('plain-rice');

export function readingText(lang: Locale) {
  const tr = translate(lang);
  return {
    reading: tr('百科专题','Atlas features','図鑑の特集'),
    analysis: tr('二创观察','Fan works in numbers','数字で見る二次創作'),
    analysisDeck: tr('比较本站的视频类型、B 站高赞作品和歌曲改编数量。','Compare video categories, highly liked Bilibili posts and song versions in the atlas.','収録した動画の種類、Bilibili でいいねの多い作品、楽曲の別バージョンを比べます。'),
    song: tr('《人是猫》的改编关系','The many versions of “Humans Are Cats”','「人は猫」の派生作品をたどる'),
    songDeck: tr('从张卡斯与洛天依的原曲，到大肥鱼翻唱和猫耳 Claude 的 MV，沿着投稿署名追踪动画与音轨。','Follow the animation and audio credits from the original song by 张卡斯 and Luo Tianyi to a Blue Fat Fish cover and a cat-eared Claude MV.','張卡斯と洛天依の原曲から大肥魚のカバー、猫耳 Claude のMVへ。投稿のクレジットから映像と音源をたどります。'),
    memes: tr('热梗考据','Meme reference','ファンネタの出典'),
    rice: tr('大肥鱼吃白饭','Blue Fat Fish eats plain rice','大肥魚が白いご飯を食べる'),
    riceDeck: tr('从早期短片到游戏立绘，查一碗白饭在大肥鱼二创里怎么用。','Trace the rice bowl from early shorts to game art and see how fans use the joke.','初期の短編からゲーム用の立ち絵まで、大肥魚の二次創作に登場するご飯ネタをたどります。'),
    catalog: tr('站内条目','Atlas entry','収録項目'),
    original: tr('原发布','Original post','元の投稿'),
    evidence: tr('核验记录','Source record','確認記録'),
    related: tr('相关阅读','Related reading','関連記事'),
    unknown: tr('仍待考证','Still unconfirmed','未確認'),
  };
}
