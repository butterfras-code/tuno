export type InstallApp = 'tuno' | 'tunotes' | 'rhythm';

export interface InstallBrand {
  readonly apps: Record<InstallApp, { name: string; title: string }>;
  readonly icons: Record<192 | 512, URL>;
}

export const officialInstall: InstallBrand = {
  apps: {
    tuno: { name: 'tUno', title: 'tUno — Practice with a friend' },
    tunotes: { name: 'tuNotes', title: 'tuNotes — Read Notes with a friend' },
    rhythm: { name: 'Uno234', title: 'Uno234 — Practice rhythm with a friend' },
  },
  icons: {
    192: new URL('../../assets/icons/icon-192.png', import.meta.url),
    512: new URL('../../assets/icons/icon-512.png', import.meta.url),
  },
};
