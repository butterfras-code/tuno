import { build } from 'esbuild';
import { chromium } from 'playwright';
const { outputFiles } = await build({
  stdin: {
    contents: `import {artwork} from './lab/emblems.ts';import badge from './src/official/assets/character/squirrel-badge.svg';window.lineup=[...artwork(),badge];`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  loader: { '.svg': 'dataurl' },
  define: { COMMUNITY_BUILD: 'false' },
});
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1600, height: 850 } });
  await p.setContent(
    `<style>body{margin:0;background:#fff8df;color:#47291d;font:800 26px system-ui}h1{margin:32px 60px;font-size:48px}div{display:flex;justify-content:space-evenly}figure{margin:0;display:grid;text-align:center;justify-items:center;gap:14px}img{width:205px;aspect-ratio:1;object-fit:contain;border-radius:50%;background:#fff2c7;border:9px solid}section{margin-top:40px;background:#102441;color:#fff6ce;padding:30px;}section figure{font-size:32px}section img{border-color:#ffc350;width:250px}</style><h1>Team Survival · Meet the six teams</h1><div></div><section><div></div></section>`,
  );
  p.on('pageerror', (e) => console.log(e.message));
  await p.addScriptTag({ content: outputFiles[0].text });
  await p.evaluate(async () => {
    const make = (n, name, color) =>
      '<figure><img alt="" src="' +
      lineup[n].replaceAll('"', '&quot;') +
      '" style="border-color:' +
      color +
      '"><span>' +
      name +
      '</span></figure>';
    document.querySelector('div').innerHTML = ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels']
      .map((s, i) =>
        make(i === 5 ? 6 : i, s, ['#006659', '#ac4017', '#214f9c', '#aa2453', '#68359c', '#875408'][i]),
      )
      .join('');
    document.querySelector('section div').innerHTML =
      make(5, 'Before · Yard Guard', '#ffc350') + make(6, 'After · Speedy Squirrels', '#ffc350');
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  await p.screenshot({ path: process.argv[2] ?? 'lineup.png' });
} finally {
  await browser.close();
}
