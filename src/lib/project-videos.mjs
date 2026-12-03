import channels from '../../content/project-video-channels.json' with { type: 'json' };

export const projectDouyinChannel = channels.find(channel => new URL(channel.url).hostname === 'www.douyin.com');

export function isProjectDouyinWork(work) {
  return Boolean(work.awemeId) && work.relations.some(link =>
    link.role === 'publisher-profile' && link.url === projectDouyinChannel.url);
}
