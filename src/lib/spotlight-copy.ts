import type { Locale } from './i18n';

// Optional short headlines and captions for the banner. Eligibility comes from
// the per-artwork review, so new entries can use their catalog copy immediately.
type Copy = Record<Locale, [headline: string, caption?: string]>;
export const spotlightCopy: Partial<Record<string, Copy>> = {
  'shangshan-whale': {
    zh: ['鲸鱼娘 · 溟月', '蓝色大肥鱼的故事，可以从上善无形笔下的溟月读起。'],
    en: ['Whale Girl · Under the Moon', 'Meet 溟月, the whale girl by 上善无形 who inspired Blue Fat Fish.'],
    ja: ['クジラ娘 · 月夜の溟月', '「青い大きな魚」の原点となった、上善无形のクジラ娘「溟月」。'],
  },
  'deep-whale-maid': {
    zh: ['鲸鱼娘 · 深海女仆工坊', '从原作鲸鱼娘到蓝发小女仆，看看她的三种表情。'],
    en: ['Whale Girl · Maid Atelier', 'Meet the blue-haired whale maid through three illustrated expressions.'],
    ja: ['クジラ娘 · Maid Atelier', '青髪のクジラメイドが見せる、三つの表情を集めました。'],
  },
  'deep-whale-orca': {
    zh: ['鲸鱼娘 · ORCA LINK', '戴上安全帽的鲸鱼娘，出现在 ORCA LINK 的工作状态图里。'],
    en: ['Whale Girl · ORCA LINK', 'Whale Girl puts on her hard hat in these illustrations for ORCA LINK.'],
    ja: ['クジラ娘 · ORCA LINK', 'ORCA LINK のステータス画像には、ヘルメット姿のクジラ娘が登場します。'],
  },
  'zipzippipe-deepseek': {
    zh: ['DeepSeek · 蓝色大肥鱼', '翻开《AI娘化》，前两张画里的鲸鱼娘，一张提着裙摆，一张拿着清单和笔。'],
    en: ['DeepSeek · Blue Fat Fish', 'In the first two portraits she lifts her skirt, then holds a checklist and pen.'],
    ja: ['DeepSeek · 青い大きな魚', '『AI娘化』の最初の2枚。スカートの裾を持つ姿と、リストとペンを手にした姿。'],
  },
  'zipzippipe-gemini': {
    zh: ['Gemini · 四角星与猫耳'], en: ['Gemini · Stars & Cat Ears'], ja: ['Gemini · 星飾りと猫耳'],
  },
  'zipzippipe-claude': {
    zh: ['Claude · 抱书的少女'], en: ['Claude · The Reader'], ja: ['Claude · 本を抱く少女'],
  },
  'zipzippipe-chatgpt': {
    zh: ['GPT · 白龙娘'], en: ['GPT · White Dragon'], ja: ['GPT · 白竜娘'],
  },
  'zipzippipe-grok': {
    zh: ['Grok · 哥特与巨斧'], en: ['Grok · Gothic Wings'], ja: ['Grok · 黒い翼と大斧'],
  },
  'zipzippipe-glm': {
    zh: ['GLM · 狐尾与蕾丝'], en: ['GLM · Fox Tail & Lace'], ja: ['GLM · 狐の尾とレース'],
  },
  'zipzippipe-kimi': {
    zh: ['Kimi · 星月长裙'], en: ['Kimi · Moon & Stars'], ja: ['Kimi · 星と月のドレス'],
  },
  'zipzippipe-minimax': {
    zh: ['MiniMax · 海螺与场记板'], en: ['MiniMax · Conch & Slate'], ja: ['MiniMax · 巻き貝とカチンコ'],
  },
  'zipzippipe-qwen': {
    zh: ['Qwen · 执扇少女'], en: ['Qwen · Folding Fan'], ja: ['Qwen · 扇を持つ少女'],
  },
  'zipzippipe-doubao': {
    zh: ['豆包 · 蓝白运动装'], en: ['Doubao · Sportswear'], ja: ['豆包 · スポーツウェア'],
  },
  'zipzippipe-llama': {
    zh: ['Llama · 羊驼耳少女'], en: ['Llama · Ivory Hoodie'], ja: ['Llama · リャマ耳の少女'],
  },
  'zipzippipe-mistral-first-portrait': {
    zh: ['Mistral · 法棍猫娘', '橘色猫耳从羽饰宽檐帽下探出，手里的佩剑也做成了法棍的样子。'],
    en: ['Mistral · Baguette Blade', 'Orange cat ears peek out beneath a feathered hat. Her sword is shaped like a baguette.'],
    ja: ['Mistral · バゲット猫娘', '羽飾りのついた帽子からのぞくオレンジの猫耳。手にした剣はバゲットの形。'],
  },
  'fuh-mimo': {
    zh: ['MiMo 娘 · 兔耳与米字瞳'], en: ['MiMo · Bunny Ears'], ja: ['MiMo 娘 · うさ耳と米の字'],
  },
  'ninon-coco': {
    zh: ['小克 Coco · 住在终端里'], en: ['Coco · Terminal Life'], ja: ['小克 Coco · 端末の住人'],
  },
  'qinv-gemini-pro': {
    zh: ['Gemini Pro · 星空裙摆', '金色星环下垂着紫色长发。除了这张立绘，还能看到她微笑和晕眩的样子。'],
    en: ['Gemini Pro · Starry Skirt', 'A gold halo crowns her violet hair. The set also includes smiling and dizzy expressions.'],
    ja: ['Gemini Pro · 星空のスカート', '金の星環と長い紫の髪が目印。微笑んだ顔と目を回した顔も見られます。'],
  },
  'fuh-longcat': {
    zh: ['LongCat · 配送箱与兔子'], en: ['LongCat · Bunny Delivery'], ja: ['LongCat · 配達箱のウサギ'],
  },
  'fuh-hunyuan-dual-forms': {
    zh: ['腾讯混元 · 空间建模师', '两套造型都和企鹅有关，从奇幻版的司造到科技版的空间建模师。'],
    en: ['Hunyuan · 3D Artist', 'A penguin motif links the fantasy craftswoman and the 3D artist.'],
    ja: ['騰訊混元 · 3Dモデラー', '幻想版の造り手と科学版の3Dモデラー。二つの姿をペンギンがつなぎます。'],
  },
  'zipzippipe-ernie': {
    zh: ['百度文心 · 书页之间', '书本叠在轮椅两侧。蓝发少女出自 ZipZipPipe《AI娘化》第 12 张。'],
    en: ['Baidu ERNIE · Among Books', 'Stacks of books flank her wheelchair in the twelfth portrait from ZipZipPipe’s AI Girls.'],
    ja: ['百度文心 · 本に囲まれて', '車椅子の両側に本を積んだ青髪の少女。ZipZipPipe『AI娘化』の12枚目です。'],
  },
  'fuh-moss': {
    zh: ['MOSS 娘 · 观星者'], en: ['MOSS · Stargazer'], ja: ['MOSS 娘 · 星を観る人'],
  },
  'fuh-ant-ling-dual-forms': {
    zh: ['蚂蚁百灵 · 形影相随', '触角和未闭合的圆环贯穿两套造型。她和身旁的影子共享意识。'],
    en: ['Ant Ling · Living Shadow', 'Both designs feature antennae, an open ring and a shadow that shares her thoughts.'],
    ja: ['蚂蚁百灵 · 影とともに', '触角と閉じていない輪、そして意識を共有する影が二つの姿に共通します。'],
  },
  'fuh-unisound-dual-forms': {
    zh: ['云知声 · U2-Flash', '从 U 形音叉杖到特雷门琴，看看声音如何融进两套造型。'],
    en: ['Unisound · U2-Flash', 'A tuning fork becomes a staff in one design. In the other, a hologram plays the theremin.'],
    ja: ['雲知声 · U2-Flash', '幻想版では音叉の杖を手に、科学版ではホログラムの姿でテルミンを奏でます。'],
  },
  'zipzippipe-rwkv': {
    zh: ['RWKV · 黑紫羽翼'], en: ['RWKV · Violet Wings'], ja: ['RWKV · 黒紫の翼'],
  },
  'fuh-stepfun-dual-forms': {
    zh: ['阶跃娘 · 阶梯与星辰'], en: ['StepFun · Steps & Stars'], ja: ['階躍娘 · 階段と星々'],
  },
  'fuh-dots-note': {
    zh: ['小红书点点娘 · 狼耳少女'], en: ['Dots · Wolf Ears'], ja: ['点点娘 · 狼耳の少女'],
  },
  'mx1951-qwen': {
    zh: ['千问 · 校园版'], en: ['Qwen · School Edition'], ja: ['千問 · 学園版'],
  },
  'zipzippipe-perplexity': {
    zh: ['Perplexity · 罗盘与提灯'], en: ['Perplexity · Guiding Light'], ja: ['Perplexity · 羅針盤と灯り'],
  },
  'mx1951-claude': {
    zh: ['Claude · 黄色礼裙'], en: ['Claude · Yellow Dress'], ja: ['Claude · 黄色のドレス'],
  },
  'qinv-gemini-flash': {
    zh: ['Gemini Flash · 夏日折光'], en: ['Gemini Flash · Summer Light'], ja: ['Gemini Flash · 夏の光'],
  },
  'fuh-gemma-dual-forms': {
    zh: ['Gemma 娘 · 悬浮的红宝石'], en: ['Gemma · Floating Ruby'], ja: ['Gemma 娘 · 宙に浮くルビー'],
  },
  'metsh-claude-task-mascot': {
    zh: ['Claude 娘 · 任务桌宠', '翻开小书，认识 metsh 笔下的橘发 Claude。'],
    en: ['Claude Girl · Task Mascot', 'Meet the orange-haired, book-carrying Claude illustrated by metsh.'],
    ja: ['Claude 娘 · タスクマスコット', '小さな本を抱えた、metsh 作のオレンジ髪の Claude。'],
  },
  'fuh-workbuddy-dual-forms': {
    zh: ['WorkBuddy · 猫耳助手'], en: ['WorkBuddy · Cat Assistant'], ja: ['WorkBuddy · 猫耳の助手'],
  },
  'mk21-muse-miemie': {
    zh: ['咩咩 · Meta Muse', '夜里，绵羊少女替你留意邮件和日程。提醒时间一到，领口的金铃就响了。'],
    en: ['Miemie · Meta Muse', 'This sheep girl watches your inbox overnight. Her gold bell rings when a reminder is due.'],
    ja: ['咩咩 · Meta Muse', '夜の間もメールと予定を見守る羊の女の子。お知らせの時刻には首元の金の鈴が鳴ります。'],
  },
  'reiyuki-gemini-chan': {
    zh: ['Gemini 酱 · 指尖的香蕉'], en: ['Gemini-chan · Tiny Banana'], ja: ['Geminiちゃん · 指先のバナナ'],
  },
  'fuh-nano-banana': {
    zh: ['Nano Banana · 猫耳画师'], en: ['Nano Banana · Feline Artist'], ja: ['Nano Banana · 猫耳の絵師'],
  },
  'fuh-hermes-olympian': {
    zh: ['Hermes 娘 · 奥林匹斯神使'], en: ['Hermes · Olympian Herald'], ja: ['Hermes 娘 · 神々の使者'],
  },
  'fuh-qoder-cloud-messenger': {
    zh: ['Qoder 娘 · 云绒魔法信使'], en: ['Qoder · Cloud Courier'], ja: ['Qoder 娘 · 雲羽の魔法使い'],
  },
  'animavn-deepseek-maid-expressions': {
    zh: ['鲸鱼娘 · 十种表情', '从害羞微笑到捧碗吃白饭，AnimaVN 为视觉小说重绘了十张鲸鱼娘立绘。'],
    en: ['Whale Girl · Ten Expressions', 'AnimaVN drew ten portraits for visual novels, from a shy smile to a bowl of rice.'],
    ja: ['クジラ娘 · 十の表情', '照れ笑いから白いご飯を食べる姿まで、AnimaVN がノベルゲーム用に描いた立ち絵10点。'],
  },
};
