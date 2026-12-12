import { readFile } from 'node:fs/promises';

// Keep the package notices and the earlier credits from qrcode/lib/core/qrcode.js
// in each distributed bundle, including after minification and offline caching.
const notice = path => readFile(new URL('../node_modules/' + path, import.meta.url), 'utf8');
export const browserBanner = {
  js: `/*!
qrcode
Copyright (c) 2009 Kazuhiko Arase
Copyright (c) 2011 Ryan Day
${await notice('qrcode/license')}
dijkstrajs
${await notice('dijkstrajs/LICENSE.md')}
*/`,
};
