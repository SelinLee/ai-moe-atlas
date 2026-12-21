import type { Locale } from './i18n';
import { translate } from './whale-text';

// Each paragraph is an editorial reading of the listed publications. Keep archive and release dates distinct.
export function historyChapters(lang: Locale) {
  const tr=translate(lang);
  return [
    {
      id:'origin',
      title:tr('一条鲸尾，两个署名','One tail, two design credits','一つの尾、二人の作者'),
      paragraphs:[
        tr('看上善无形的原画，女孩手里是一把长柄镰刀，身后的尾鳍却像是刚从水面探出来。到了 ZipZipPipe 的《AI娘化》，镰刀不见了，鲸尾留了下来。第 1 张里，她提起裙摆。翻到第 2 张，手里换成了清单和笔。',
          'In 上善无形’s illustration, a girl holds a long scythe with a whale tail behind her. ZipZipPipe’s AI Girls gallery keeps the tail and introduces new poses. In the first picture she lifts her skirt. In the second she holds a checklist and pen.',
          '上善无形の原画では、少女が大鎌を手にし、背後にクジラの尾が見えます。ZipZipPipe の「AI娘化」では尾を残し、ポーズを変えました。1枚目ではスカートの裾をつまみ、2枚目ではメモ帳とペンを手にしています。'),
        tr('两位作者的分工可以从发布说明中核对。上善无形发表了鲸鱼娘的原画，ZipZipPipe 在图集说明中写明自己以她为原型，为 DeepSeek 做了二次设计。AnimaVN 又在署名文件里把原角色记为「溟月」，把女仆造型单独署给了 ZipZipPipe。把这几项拆开，就能解释为什么同一张表情立绘会有三方署名。',
          'The gallery notes say that ZipZipPipe adapted 上善无形’s Whale Girl for DeepSeek. The AnimaVN credits give the original character’s name as Mingyue (溟月), credit the maid design to ZipZipPipe and identify AnimaVN as the artist behind the expression set. That is why a single expression has three credits.',
          '上善无形がクジラ娘の原画を公開し、ZipZipPipe はこのキャラクターをもとに DeepSeek 向けにデザインしたと画集で説明しています。さらに AnimaVN は原案を「溟月」、メイド姿を ZipZipPipe、表情差分を AnimaVN と明記しました。1枚の立ち絵に三者の名前が並ぶ理由です。')
      ],
      sources:['bili-original','bili-statement','zipzippipe-pixiv-ai-girls-gallery']
    },
    {
      id:'dates',
      title:tr('八月的原画，五月的视频','The August post and the May video','8月の原画と5月の動画'),
      paragraphs:[
        tr('如果只按帖子日期排列，事情像是倒过来了。2026 年 5 月 3 日，ZipZipPipe 已经在《大AI和小AI们》中展示了九位角色，DeepSeek 排在第一位。馆藏的鲸鱼娘原画动态和 ZipZipPipe 的署名声明，发布日期却都是 8 月 2 日。',
          'The dates seem to run backwards. On May 3, 2026, DeepSeek led the nine characters in ZipZipPipe’s Big AIs and Little AIs. The archived post of the original illustration and ZipZipPipe’s credit statement are both dated August 2.',
          '投稿日を並べると順序が逆に見えます。2026年5月3日公開の ZipZipPipe の動画「大AI和小AI们」では、9人の先頭に DeepSeek が登場します。一方、収録したクジラ娘の原画の投稿と ZipZipPipe のクレジット表記はいずれも8月2日です。'),
        tr('这里有两种时间。帖子日期能说明这份材料何时公开，作者署名能说明创作时参考了谁。仅凭这几条记录，还无法确定「溟月」最初画成的日子。9 月 1 日，ZipZipPipe 把“蓝色大肥鱼”写进了钓鱼视频的标题。这能证明当时已有这个叫法，最早是谁这样称呼她仍待考。',
          'A post tells us when that item went public. A credit tells us whose work informed it. The date of the first Mingyue drawing remains unknown. By September 1, ZipZipPipe had used “Blue Fat Fish” in a fishing video title. The person who coined the nickname remains unknown.',
          '投稿日から分かるのはその資料の公開時期で、誰の作品を参考にしたかはクレジットから分かります。「溟月」の制作日はまだ特定できません。9月1日の釣り動画のタイトルには「蓝色大肥鱼」が登場します。この愛称を最初に使った人は未確認です。')
      ],
      sources:['bv1te9xbbers','bv1pgt36veeg']
    },
    {
      id:'branches',
      title:tr('为什么头像只剩一张脸，也认得出她？','How much of a design fits in an icon?','顔だけのアイコンでも分かるのはなぜ？'),
      paragraphs:[
        tr('8 月 12 日，ZipZipPipe 发布了一组 20 张表情。再看深海女仆工坊的托腮头像，画面里已经看不到长裙和鲸尾，白发箍、蓝色蝴蝶结和两侧的小鳍却还在。把它和全身立绘并排看，就能发现，角色缩到图标大小时，头部这几个细节承担了辨认身份的作用。',
          'On August 12, ZipZipPipe released twenty reactions. Look at the chin-in-hands icon from Maid Atelier. The long skirt and tail are out of frame, yet the white headband, blue bow and little fins remain. Beside the full portrait, the icon shows how much of the character can be carried by details around the face.',
          '8月12日、ZipZipPipe は20枚の表情集を公開しました。Maid Atelier の頬づえをつくアイコンには、スカートも尾も映りません。それでも白いカチューシャ、青いリボン、両側の小さなひれが残っています。全身絵と比べると、顔まわりの特徴が小さな画面で目印になっていると分かります。'),
        tr('同一个发布者 Small-tailqwq 还有另一套皮肤 ORCA LINK。维修状态里，小鲸鱼娘戴着安全帽。它的署名直接指向上善无形。深海女仆工坊的署名则多了一层女仆设计。到了 12 月，dsh-thinking-dial 插件又从女仆工坊的素材出发，用困倦、半醒、清醒、亢奋四种状态显示推理等级。',
          'Small-tailqwq also published ORCA LINK. Its repair image puts Whale Girl in a hard hat and credits the original character directly to 上善无形. Maid Atelier also credits the intermediate maid design. In December, the dsh-thinking-dial plug-in adapted the latter into four reasoning indicators, from sleepy to wide awake and excited.',
          '同じ Small-tailqwq が公開した ORCA LINK では、修復中のクジラ娘がヘルメットをかぶります。こちらは原作者の上善无形を直接参照し、Maid Atelier の方にはメイド姿のデザインも明記されています。12月には dsh-thinking-dial が後者を使い、眠そうな姿から興奮した姿までの4段階で推論レベルを示しました。')
      ],
      sources:['zipzippipe-deepseek-stickers','dsh-thinking-dial-whale-poses']
    },
    {
      id:'song',
      title:tr('《人是猫》里，画面和声音各走了一条路','One song, two paths for sound and pictures','「人是猫」で別々に広がった映像と歌声'),
      paragraphs:[
        tr('10 月 11 日晚，蒙德砍壬先发布了配张卡斯、洛天依原曲的动画，注明形象来自 ZipZipPipe。约一小时四十分后，星落落_oi 发布了大肥鱼翻唱的“真完整版”，简介把动画署给了蒙德砍壬。相同的画面，配上了另一条音轨。',
          'On October 11, 蒙德砍壬 posted an animation set to the original song by 张卡斯 and 洛天依, crediting ZipZipPipe for the character. About an hour and forty minutes later, 星落落_oi published the extended Fat Fish cover and credited 蒙德砍壬 for the animation. The pictures stayed and the soundtrack changed.',
          '10月11日夜、蒙德砍壬は張卡斯と洛天依の原曲に合わせたアニメを公開し、キャラクターの出典を ZipZipPipe と記しました。約1時間40分後、星落落_oi は大肥魚カバーの「真完整版」を投稿し、映像担当に蒙德砍壬を挙げました。同じ映像に別の音源が重なりました。'),
        tr('五天后，DarthMol 让猫耳 Claude 娘出现在另一支 MV 里，沿用的却是星落落_oi 的大肥鱼翻唱。沿着音轨找回去能找到大肥鱼，沿着画面找回去则是 Claude 娘。这也解释了为什么这条作品会出现在大肥鱼的资料里。',
          'Five days later, DarthMol put a cat-eared Claude in a new video and used the Fat Fish cover by 星落落_oi. Follow the sound and you arrive at DeepSeek. Follow the picture and you arrive at Claude. The audio is what connects this video to the whale.',
          '5日後、DarthMol の新しい MV に登場したのは猫耳の Claude 娘でした。流れていたのは星落落_oi の大肥魚カバーです。音をたどると DeepSeek に、絵をたどると Claude に出会います。この MV が大肥魚の資料にも載っている理由は音源にあります。')
      ],
      sources:['bv1drpn65erx','bv1fypn6sek9','bv1tujd63ejp']
    },
    {
      id:'rice',
      title:tr('饭碗是从哪里来的？','Where did the rice bowl come from?','お茶碗はどこから来た？'),
      paragraphs:[
        tr('回到开头的饭碗。ZipZipPipe 的两张立绘里，鲸鱼图案在围裙上。AnimaVN 重画的第十张表情叫“吃白饭”，连碗上也多了一条鲸鱼。11 月 1 日，小猪P_ 的短片《免费白饭的代价！？》也把白饭写进了标题。',
          'Look back at the bowl. In both ZipZipPipe portraits the whale motif is on the apron. In AnimaVN’s tenth expression, “Eating plain rice”, a whale appears on the bowl too. On November 1, 小猪P_ also put rice in the title of the short The Price of Free Rice?!',
          '冒頭のお茶碗に戻りましょう。ZipZipPipe の2枚ではクジラのマークはエプロンにあります。AnimaVN が描いた10枚目の表情「白いご飯を食べる」には、茶碗にもクジラがいます。11月1日の小猪P_ の短編「無料のご飯の代償！？」にも、ご飯が登場します。'),
        tr('一个让白饭成为短片情节，一个用饭碗让游戏玩家一眼认出这个梗。两件作品让我们看到同一题材在不同媒介的用法。白饭梗的起点、这两件作品之间是否有直接引用，目前仍待考。',
          'One uses rice as a plot point. The other lets visual novel players recognize the joke at a glance. The records show two uses of the motif, while its origin and any direct link between these works remain open questions.',
          '短編ではご飯が物語の題材になり、ゲームでは茶碗を見ただけでそのネタが伝わります。同じモチーフの異なる使い方です。白いご飯のネタの起源と、この二作品間の直接の引用関係は未確認です。')
      ],
      sources:['bv1uhxs6ee3r','animavn-five-character-expressions','persona-animavn-deepseek']
    }
  ];
}
