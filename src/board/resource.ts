export const modes = ['Link', 'QR code', 'Embed', 'Collection'] as const;
export const types = ['Website', 'Video', 'Music', 'Slides', 'Document', 'PDF'] as const;
export const actions = ['New tab', 'Present', 'QR code', 'Embed'] as const;
export const maxResources = 24;
export type Resource = {
  title: string;
  url: string;
  description: string;
  type: (typeof types)[number];
  action: (typeof actions)[number];
  display: string;
  showUrl: boolean;
};
export type Resources = {
  kind: 'qr';
  mode: (typeof modes)[number];
  heading: string;
  entries: Resource[];
};
export function resource(title = '', url = ''): Resource {
  return { title, url, description: '', type: 'Website', action: 'New tab', display: '', showUrl: false };
}
export function destination(value: string) {
  if (value.length > 512 || !/^https:\/\/[^/]/i.test(value) || /[\s\\]/.test(value)) return '';
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password && url.href.length <= 512 ? url.href : '';
  } catch {
    return '';
  }
}

// Complete teacher input only. Imports, saved links and players still require HTTPS.
export function completeLink(value: string) {
  const text = value.trim();
  if (/^https?:\/\//i.test(text)) return destination(text.replace(/^http:/i, 'https:'));
  // Require a dotted host before adding a scheme. Never reinterpret another scheme as a host.
  if (!/^[^:/?#@]+\.[^:/?#@]+(?::\d+)?(?:[/?#]|$)/.test(text)) return '';
  const href = destination('https://' + text);
  if (!href) return '';
  const labels = new URL(href).hostname.split('.');
  return labels.every((label) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)) ? href : '';
}

// Reconstruct the player URL. Never forward arbitrary parameters, fragments or HTML.
export function embedUrl(value: string) {
  const href = destination(value);
  if (!href) return '';
  const { origin, pathname, searchParams } = new URL(href);
  let video;
  if (origin === 'https://youtu.be') video = pathname.slice(1);
  if (
    [
      'https://youtube.com',
      'https://www.youtube.com',
      'https://m.youtube.com',
      'https://www.youtube-nocookie.com',
    ].includes(origin)
  )
    video =
      pathname === '/watch' ? searchParams.get('v') : pathname.match(/^\/(?:embed|shorts)\/([\w-]+)$/)?.[1];
  if (video && /^[\w-]{11}$/.test(video)) return 'https://www.youtube-nocookie.com/embed/' + video;
  if (origin === 'https://docs.google.com') {
    const published = pathname.match(/^\/presentation\/d\/e\/([\w-]+)\/(?:pub|embed)$/);
    if (published) return origin + '/presentation/d/e/' + published[1] + '/embed';
    const doc = pathname.match(
      /^\/(presentation|document|spreadsheets)\/d\/([\w-]+)(?:\/(?:edit|view|preview|present|embed))?$/,
    );
    if (doc) return origin + '/' + doc[1] + '/d/' + doc[2] + '/preview';
  }
  if (origin === 'https://drive.google.com') {
    const file = pathname.match(/^\/file\/d\/([\w-]+)\/(?:view|preview)$/);
    if (file) return origin + '/file/d/' + file[1] + '/preview';
  }
  return '';
}

// Local hints only. Recognizing a file extension never grants permission to embed.
export function suggestResource(value: string): Pick<Resource, 'type' | 'action'> {
  const href = destination(value);
  if (!href) return { type: 'Website', action: 'New tab' };
  const player = embedUrl(href);
  const path = new URL(href).pathname;
  const action = player ? 'Embed' : 'New tab';
  if (player.startsWith('https://www.youtube-nocookie.com/') || /\.(mp4|webm|mov)$/i.test(path))
    return { type: 'Video', action };
  if (player.startsWith('https://docs.google.com/presentation/') || /\.pptx?$/i.test(path))
    return { type: 'Slides', action };
  if (/\.pdf$/i.test(path)) return { type: 'PDF', action };
  if (/\.(mp3|wav|m4a|ogg|flac|mid|midi)$/i.test(path)) return { type: 'Music', action };
  return { type: player || /\.(docx?|xlsx?)$/i.test(path) ? 'Document' : 'Website', action };
}

export function presentation(entries: Resource[]): Resources['mode'] {
  if (entries.length > 1) return 'Collection';
  const action = entries[0]?.action;
  return action === 'QR code' || action === 'Embed' ? action : 'Link';
}
