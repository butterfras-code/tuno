import { names as brandNames } from '../brand/names.ts';
/** Keep the holiday storage id so existing choices and seasonal artwork still work. */
export const THEMES = [
  { id: 'sunny', label: brandNames.sunny, themeColor: '#fff6dd' },
  { id: 'under', label: brandNames.under, themeColor: '#0e1615' },
  { id: 'wonderland', label: brandNames.wonderland, themeColor: '#f8f0df' },
  { id: 'classic', label: brandNames.classic, themeColor: '#fff4d9' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];
export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some(theme => theme.id === value);
}
export function getThemeDefinition(id: ThemeId) {
  return THEMES.find(theme => theme.id === id)!;
}

/** Local dates, including all of Christmas Day. */
export function automaticTheme(date: Date, dark: boolean): ThemeId {
  if (date.getMonth() === 11 && date.getDate() <= 25) return 'wonderland';
  return dark ? 'under' : 'sunny';
}
