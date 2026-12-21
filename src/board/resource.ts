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
