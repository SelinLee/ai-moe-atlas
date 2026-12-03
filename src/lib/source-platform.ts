const platforms: Record<string, string> = {
  'bilibili.com': 'Bilibili', 'b23.tv': 'Bilibili', 'github.com': 'GitHub', 'pixiv.net': 'pixiv',
  'huggingface.co': 'Hugging Face', 'douyin.com': '抖音', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube',
  'music.apple.com': 'Apple Music', 'nicovideo.jp': 'Niconico',
  'store.steampowered.com': 'Steam', 'steamcommunity.com': 'Steam', 'aplaybox.com': '模之屋',
};

export function sourcePlatform(url: string) {
  if (url.startsWith('/')) return 'AI Moe Atlas';
  const host = new URL(url).hostname.replace(/^www\./, '');
  return platforms[host] ?? platforms[host.split('.').slice(-2).join('.')] ?? host;
}
