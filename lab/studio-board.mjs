// Compose the actual matching device captures at print resolution.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const folder = process.argv[2] ?? 'lab/results/studio';
const font = readFileSync(new URL('../src/assets/fonts/nunito.ttf', import.meta.url)).toString('base64');
const designs = [
  ['A', 'Backyard Championship', 'The yard • wooden signs and team badges', '#006951'],
  ['B', 'Pep Rally', 'The bandstand • pennants and varsity stripes', '#a6371c'],
  ['C', 'Musical Game Show', 'The stage • a central clock and spotlights', '#553a99'],
];
const rows = [
  [
    'Waiting',
    'Between turns',
    'Student   /   Team Relay',
    'Find your mascot, your buddy and the practice button.',
  ],
  [
    'Your-turn',
    'Your turn',
    'Student   /   Team Relay',
    'Can you see the pitch and the beat in a single glance?',
  ],
  [
    'In-play',
    'On the wall',
    'Projector   /   Team Relay',
    'Follow the lead without losing track of your team.',
  ],
  ['Showdown', 'Showdown', 'Projector   /   Hybrid', 'Spot the remaining contenders as the tempo climbs.'],
];
const images = (key) =>
  designs
    .map(
      ([d]) =>
        '<img src="data:image/png;base64,' +
        readFileSync(folder + '/screens/' + d + '-' + key + '.png').toString('base64') +
        '">',
    )
    .join('');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 4800, height: 1000 } });
  await page.setContent(`<style>
@font-face{font-family:Board;src:url(data:font/ttf;base64,${font})}
*{box-sizing:border-box}body{margin:0;background:#fff9ea;color:#132e3a;padding:80px 100px 64px;font:750 46px/1.15 Board}header,footer,.label,.direction{display:flex;align-items:center;gap:42px}
header{font-size:48px;letter-spacing:5px;color:#006951}header b{background:#163846;color:#ffdc74;font-size:69px;letter-spacing:-3px;border-radius:25px;padding:8px 37px;font-weight:1000}
i{flex:1;height:5px;background:#e4d6b4}
h1{font:1000 129px/1 Board;letter-spacing:-4px;margin:38px 0 66px}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:62px}
.direction{border-top:14px solid;padding-top:33px;gap:32px}
.direction b{font-size:77px;background:var(--c);color:white;display:grid;place-items:center;border-radius:50%;width:132px;height:132px}
.direction strong{display:block;font:1000 76px/1 Board;letter-spacing:-2px;margin-bottom:12px}
.direction span{color:#294757}
.label{margin:65px 0 24px;color:#374f59}
.label b{color:#142f3b;font-weight:1000;font-size:62px}
.label span{font-weight:900;color:#006951}
img{width:100%;border-radius:26px;box-shadow:0 8px 24px #2a2b2226}
footer{margin-top:64px;color:#3e5a61}
</style><header><b>tUno</b>CLASSROOM LAB<i></i>PLAYABLE DESIGN STUDY &nbsp; / &nbsp; 03</header>
<h1>Three ways to play Hot Dog Relay</h1>
<div class="grid">${designs.map(([key, name, idea, color]) => `<div class="direction" style="color:${color};--c:${color}"><b>${key}</b><div><strong>${name}</strong><span>${idea}</span></div></div>`).join('')}</div>
${rows.map(([key, label, role, question]) => `<div class="label"><b>${label}</b><span>${role}</span><i></i>${question}</div><div class="grid">${images(key)}</div>`).join('')}
<footer>50 seats &nbsp; • &nbsp; 6 teams &nbsp; • &nbsp; Sunny Yard &nbsp; • &nbsp; Scripted examples<i></i>Same game state across each row</footer>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: folder + '/Comparison-board.png', fullPage: true });
} finally {
  await browser.close();
}
