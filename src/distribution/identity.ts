import { names as brandNames } from '../shared/brand/names.ts';
export interface AppIdentity { id: string; name: string }
export const tuno: AppIdentity = { id: 'tuno', name: brandNames.tuno };
export const tunotes: AppIdentity = { id: 'tunotes', name: brandNames.tunotes };
