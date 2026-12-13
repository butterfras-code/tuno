import { officialNames, communityNames } from './names.ts';

export type InstallApp = 'tuno' | 'tunotes' | 'rhythm';

export interface InstallBrand {
  readonly apps: Record<InstallApp, { name: string; title: string }>;
  readonly icons: Record<192 | 512, URL>;
}

export const officialInstall: InstallBrand = {
  apps: {
    tuno: { name: officialNames.tuno, title: 'tUno — Practice with a friend' },
    tunotes: { name: officialNames.tunotes, title: 'tuNotes — Read Notes with a friend' },
    rhythm: { name: officialNames.rhythm, title: 'Uno234 — Practice rhythm with a friend' },
  },
  icons: {
    192: new URL('../../official/assets/icons/icon-192.png', import.meta.url),
    512: new URL('../../official/assets/icons/icon-512.png', import.meta.url),
  },
};

export const communityInstall: InstallBrand = {
  apps: {
    tuno: { name: communityNames.tuno, title: 'Music Studio' },
    tunotes: { name: communityNames.tunotes, title: 'Note Reading' },
    rhythm: { name: communityNames.rhythm, title: 'Rhythm Practice' },
  },
  icons: {
    192: new URL('./community/icon-192.png', import.meta.url),
    512: new URL('./community/icon-512.png', import.meta.url),
  },
};
