declare module '*.css';
declare module '*.svg' { const url: string; export default url; }
declare const FONT_LICENSES: string;

/** Set by scripts/chromatic-tug-switch.mjs. Undefined in tests, which counts as closed. */
declare const LESSON_COVERS: readonly string[];
declare const CHROMATIC_TUG_OPEN: boolean | undefined;
declare const HOSTED_OFFLINE_ENABLED: boolean;

declare module '*.txt' { const text: string; export default text; }
declare module '*.webp' { const url: string; export default url; }
declare module '*.png' { const url: string; export default url; }
declare module '*.ttf' { const url: string; export default url; }
