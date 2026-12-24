declare module '*.css';
declare module '*.svg' { const url: string; export default url; }
declare const FONT_LICENSES: string;

declare const CHROMATIC_TUG_PREVIEW: boolean;
declare const HOSTED_OFFLINE_ENABLED: boolean;

declare module '*.txt' { const text: string; export default text; }
declare module '*.png' { const url: string; export default url; }
declare module '*.ttf' { const url: string; export default url; }
