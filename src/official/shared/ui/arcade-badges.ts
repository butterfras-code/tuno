import sitting from '../../assets/character/classic/sit.svg' with {type:'text'};
import happy from '../../assets/character/classic/happy.svg' with {type:'text'};
import { classicDrawing } from './classic.ts';
import { badge } from './uno/story/stills.js';
import { hardHat } from './hard-hat.ts';
import { perch } from './squirrels/perch.js';
import type { ThemeId } from '../../../shared/theme/registry.ts';

// Classic portraits share one head. Storybook Uno has a drawing for each job.
const poses = {
  listen:  { tilt: -21, smile: false },
  hurry:   { tilt: 10, smile: true },
  sniff:   { tilt: 19, smile: false },
  inspect: { tilt: -6, smile: true },
} as const;

function classicPortrait(x:number,y:number,scale:number,angle:number,smile:boolean) {
  const {part} = classicDrawing(smile ? happy : sitting);
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale}) translate(-160 -110)">
    ${part('chest').outerHTML}${part('neck').outerHTML}${part('head').outerHTML}</g>`;
}
// Every still keeps Uno's own coordinates, so badges can place him by his head.
const still = (source: string, transform: string) =>
  `<g transform="${transform}">${source.replace('<svg ', '<svg x="-385" y="-210" width="1430" height="1430" ')}</g>`;
function portrait(x: number, y: number, scale: number, action: keyof typeof poses, classic:boolean, draw:()=>string=badge[action]) {
  if (classic) return classicPortrait(x,y+5,scale*2.8,poses[action].tilt*.6,poses[action].smile);
  return still(draw(), `translate(${x} ${y}) scale(${scale}) translate(-292 -313)`);
}

const shine = (x: number, y: number, size = 1) =>
  `<path transform="translate(${x} ${y}) scale(${size})" fill="#fffbd6" d="M0-13Q2-2 11 0Q2 2 0 13Q-2 2-11 0Q-2-2 0-13"/>`;

const memory = (classic:boolean) => `
  <path fill="#f16c51" d="M100 0H200V100H100Z"/>
  <path fill="#4b9ec9" d="M100 100H200V200H100Z"/>
  <path fill="#ffbf42" d="M0 100H100V200H0Z"/>
  <path fill="#45ae89" d="M0 0H100V100H0Z"/>
  <path d="M100 0V200M0 100H200" stroke="#573638" stroke-width="6"/>
  <circle cx="100" cy="100" r="66" fill="#ffedbc" stroke="#573638" stroke-width="5"/>
  ${portrait(98, 92, .258, 'listen',classic)}
  <g transform="translate(100 159) rotate(-9)" stroke="#643427" stroke-width="4">
    <path fill="#fff0b2" d="M-23-9C-30-27-53-14-42 0C-52 15-30 26-23 9H23C30 26 52 15 42 0C53-14 30-27 23-9Z"/>
    <path d="M-32-10L-29-6H10" stroke="#fffdf1" fill="none"/>
  </g>
  ${shine(40,52)}${shine(164,66,.8)}`;

const hotDog = (classic:boolean) => `
  <path fill="#ffcd56" d="M0 20L105 110L28 0H0ZM200 25L105 110L200 58ZM0 116L105 110L0 150Z"/>
  <path d="M7 115H68M15 130H56M34 145H87" stroke="#fff3b2" stroke-width="7"/>
  ${portrait(75, 85, .246, 'hurry',classic)}
  <g transform="translate(138 135) rotate(16)" stroke="#49272a" stroke-width="5">
    <path d="M0-43V-55M28-32L36-42" stroke-width="12"/>
    <rect x="-14" y="-65" width="28" height="14" rx="4" fill="#ffd359"/>
    <circle r="46" fill="#cb4335"/><circle r="37" fill="#fff4cd"/>
    <path d="M0-32V-27M32 0H27M0 32V27M-32 0H-27M-15-12L0 0L13-21" fill="none"/>
    <circle r="6" fill="#f15839" stroke-width="3"/>
  </g>
  ${shine(130,43)}`;

// Steph, as she looks in play. There is only room for one.
const squirrel = `<g transform="translate(127 50) scale(-.78 .78)">${perch('steph')}</g>`;

const yardGuard = (classic:boolean) => `
  <circle cx="66" cy="72" r="46" fill="#fff2a7"/>
  <path d="M0 100Q25 70 47 97Q75 62 107 94Q127 85 139 96Q162 62 200 84V200H0Z" fill="#78a064"/>
  <path d="M0 140Q92 110 200 148V200H0Z" fill="#c6d657"/>
  <path d="M122 168Q152 145 145 96L114 66L147 78L156 38L163 86L200 55L166 108Q162 155 197 168Z" fill="#996039" stroke="#55332a" stroke-width="4"/>
  <path d="M95 0Q75 36 110 38Q113 65 144 56Q158 72 182 56Q195 70 210 55V0Z" fill="#4c8849"/>
  <path d="M95 0Q90 34 119 27Q121 51 150 38Q169 48 188 30L204 0Z" fill="#98bc46"/>
  <path d="M170 69Q144 78 96 62Q132 86 162 86Z" fill="#98603a" stroke="#55332a" stroke-width="3"/>
  ${squirrel}
  <g transform="translate(121 67) scale(-.59 .59)">
    ${classic ? classicPortrait(93,105,.91,-22,true) : still(badge.bark(), 'translate(88 112) scale(.345) translate(-262 -330)')}
  </g>
  <path d="M114 85L119 78M121 94L135 87M123 107L135 109" stroke="#fffad9" stroke-width="5"/>
  <g transform="translate(128 162) rotate(25)" stroke="#5c3427" stroke-width="4">
    <path d="M-17-4Q-18 15 0 23Q18 15 17-4" fill="#ffad44"/>
    <path d="M-21-2Q-20-26 0-20Q19-25 21-2Q0 5-21-2Z" fill="#99522f"/>
    <path d="M0-20L4-28"/><path d="M-10 4L-6 11" stroke="#ffe59a"/>
  </g>${shine(62,47)}`;

const tile = (x: number, y: number, color: string, symbol: string) => `
  <g transform="translate(${x} ${y})" stroke="#4b2f36" stroke-width="4">
    <rect x="-30" y="-26" width="66" height="67" rx="13" fill="#512950" stroke="none"/>
    <rect x="-33" y="-28" width="66" height="66" rx="13" fill="${color}"/>
    <rect x="-33" y="-28" width="66" height="66" rx="13" fill="#62203e" opacity=".48"/>
    <rect x="-33" y="-34" width="66" height="65" rx="13" fill="${color}"/>
    <path d="M-30 19Q-6 25 13 10L29-7V17Q30 29 18 29H-17Q-29 29-30 19Z" fill="#62203e" opacity=".17" stroke="none"/>
    <path d="M-25-14Q-26-27-15-27H8" stroke="#fff7d1" fill="none"/>
    <g fill="#322232" stroke="none">${symbol}</g>
  </g>`;

const merge = () => `
  <g transform="rotate(-8 100 100)">
    ${tile(65, 64, '#7cd6bf', '<ellipse cx="-5" cy="13" rx="11" ry="8"/><path d="M1 13V-22H6V13Z"/>')}
    ${tile(136, 64, '#c2a7ef', '<ellipse cx="-5" cy="13" rx="11" ry="8" fill="none" stroke="#322232" stroke-width="5"/><path d="M3 13V-22H8V13Z"/>')}
    ${tile(65, 135, '#ff9264', '<ellipse rx="19" ry="13"/><ellipse rx="7" ry="11" transform="rotate(-30)" fill="#ff9264"/>')}
    <g transform="translate(137 135) scale(1.13) rotate(16)">
      ${tile(0, 0, '#ffdb55', '<ellipse rx="17" ry="12"/><ellipse rx="6" ry="10" transform="rotate(-30)" fill="#ffdb55"/><path d="M-24-17H-19V17H-24ZM19-17H24V17H19Z"/>')}
    </g>
  </g>${shine(103,99,1.4)}`;

const sweeper = (classic:boolean) => `
  <pattern id="grass" width="76" height="76" patternUnits="userSpaceOnUse">
    <path d="M0 0H38V38H0ZM38 38H76V76H38Z" fill="#82bb63"/>
    <path d="M11 27L9 18L16 24L23 15L20 27Z" fill="#629344"/>
  </pattern>
  <path fill="url(#grass)" d="M0 0H200V200H0Z"/>
  <g transform="rotate(-12 100 100)">
    <path d="M45 126V26" stroke="#47313b" stroke-width="7"/>
    <path d="M45 26L108 47L45 70Z" fill="#fa5539" stroke="#692d23" stroke-width="4"/>
    <path d="M51 35L76 44" stroke="#ffad73" stroke-width="4"/>
  </g>
  ${portrait(118, 99, .267, 'sniff',classic)}
  <path d="M0 175Q17 140 47 148Q71 124 100 154Q136 137 153 165L200 144V200H0Z" fill="#b86d3c" stroke="#6c3d2a" stroke-width="4"/>
  <path d="M25 164Q41 140 99 150Q98 171 60 176Z" fill="#743826"/>
  <path d="M43 152Q45 113 78 111Q97 120 89 143L81 150Z" fill="#30292f" stroke="#19151a" stroke-width="4"/>
  <path d="M51 135Q57 114 77 114L72 118Q65 119 51 135" fill="#706066"/>
  <g transform="translate(59 147) rotate(19)" fill="#393038" stroke="#19151a" stroke-width="4">
    <path d="M-28-3Q-19-26 3-22Q31-23 28 4Q30 21 13 20Q4 27-8 20Q-32 23-28-3Z"/>
    <path d="M-23-6Q-13-26 11-20Q-9-18-23-6" fill="#71605a" stroke="none"/>
    <path d="M-8 20Q-11 12-7 5M13 20Q8 12 12 5" fill="none"/>
  </g>
  <path d="M32 151Q42 155 43 166L48 160L55 170Q67 158 85 166L95 177L65 185Z" fill="#d68a46"/>
  <path fill="#884629" d="M30 130l-8-6 5-6 8 6ZM38 110l-4-6 6-3 3 6ZM85 172l7-6 6 5-6 5Z"/>${shine(53,92,.7)}`;

const craft = (classic:boolean) => `
  <pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse">
    <path d="M0 25V0H25" fill="none" stroke="#aae4f3" stroke-width="3"/>
  </pattern>
  <path fill="url(#grid)" d="M0 0H200V200H0Z"/>
  ${portrait(94, 109, .266, 'inspect', classic, () => badge.craft(hardHat(false)))}
  ${classic ? `<g transform="translate(-6 -5) rotate(-6 100 70)" stroke="#5b3222" stroke-width="4">
    <path d="M45 70Q47 15 100 15Q151 15 155 70Z" fill="#ffba23"/>
    <path d="M56 62Q61 32 80 30L70 62Z" fill="#fff183" stroke="none"/>
    <path d="M91 55L88 15Q99 10 111 15L108 55" fill="#ffda54"/>
    <path d="M35 69Q100 49 165 69L162 80Q100 67 38 80Z" fill="#ffdb60"/>
  </g>` : ''}
  <path d="M70 179Q124 164 134 135L180 112L173 169L130 198Z" fill="#16375c" opacity=".6"/>
  <path d="M82 169Q119 151 131 144L178 120L186 169L133 198L93 190Z" fill="#459bc0" stroke="#173958" stroke-width="4"/>
  <path d="M131 144L142 189L179 161V124Z" fill="#26679c"/>
  <path d="M95 171L133 158M102 181L134 170M147 153L173 137" fill="none" stroke="#b6e4ec" stroke-width="2"/>
  <path transform="translate(5 45) scale(.84)" d="M147 142V104L177 97V134A10 8 0 1 1 171 127V110L153 115V143A10 8 0 1 1 147 136Z" fill="#fffae1" stroke="#224668" stroke-width="3"/>
  ${shine(37,101)}`;

// The same portraits and disc frame as Play Time, with bolder foreground
// shapes so the subject is legible at shortcut size.
const stave = '<path d="M0 0H88M0 8H88M0 16H88M0 24H88M0 32H88" stroke="#755548" stroke-width="1.7"/>';
const clef = '<path d="M19 30C8 29 11 17 20 18C33 20 28 35 17 35C4 35 3 23 10 16C16 10 27 5 19-10C6-2 24 30 22 39C21 47 10 47 12 40" fill="none" stroke="#382737" stroke-width="4"/>';
const paper = '<rect width="110" height="81" rx="7" fill="#fffae5" stroke="#492b39" stroke-width="4"/>';
// Round off the picker crop where the paper does not cover the shoulders.
function sheetBuddy(face: string, x: number) {
  return `<clipPath id="bust"><ellipse cx="${x + 64}" cy="79" rx="64" ry="62"/></clipPath>
    <g clip-path="url(#bust)"><image href="${face}" x="${x}" y="14" width="128" height="128"/></g>`;
}

const noteSheet = (classic:boolean, face?: string) => `
  ${!face ? portrait(76,80,.239,'inspect',classic) : sheetBuddy(face, 29)}${shine(149,46)}
  <g transform="translate(69 116) rotate(-13)">
    ${paper}<g transform="translate(10 23)">${stave}${clef}
    <ellipse cx="55" cy="24" rx="10" ry="7" transform="rotate(-22 55 24)" fill="#332539"/>
    <path d="M63 23V-9" stroke="#332539" stroke-width="5"/></g>
  </g>`;
const grip = (x:number, y:number, angle:number) => `
  <g transform="translate(${x} ${y}) rotate(${angle})" stroke="#20141c" stroke-width="3">
    <path fill="#393138" d="M-16 1Q-17-15 0-15Q17-15 16 3Q17 13 7 12Q0 18-6 13Q-16 15-16 1Z"/>
    <path fill="none" d="M-6 12L-7 5M7 12L6 5"/>
  </g>`;
const rhythmSheet = (classic:boolean, face?: string) => `
  ${!face ? portrait(90,74,.225,'hurry',classic) : sheetBuddy(face, 36)}
  <g stroke="#522c35" stroke-width="4">
    <path d="M43 130H158V180Q94 200 43 180Z" fill="#e94737"/>
    <path d="M52 146L68 186L86 150L104 188L122 150L140 183L151 144" fill="none" stroke="#ffd266"/>
    <ellipse cx="100" cy="134" rx="58" ry="15" fill="#fff7d6"/>
    <path d="M18 88L77 134Q91 140 81 126L25 79ZM181 83L122 126Q112 140 127 134L188 93Z" fill="#ffbd5e"/>
  </g>
  ${!face ? grip(44,103,34) + grip(155,105,-34) : ''}
  <path d="M144 76V47L164 42V71" fill="none" stroke="#fff7d6" stroke-width="4"/>
  <path d="M144 47L164 42" stroke="#fff7d6" stroke-width="8"/>
  <g fill="#fff7d6"><ellipse cx="138" cy="76" rx="8" ry="6"/><ellipse cx="158" cy="71" rx="8" ry="6"/></g>`;
const staffSheet = (classic:boolean, face?: string) => `
  ${!face ? portrait(117,77,.235,'sniff',classic) : sheetBuddy(face, 43)}
  <g transform="translate(29 105) rotate(8)">
    ${paper}<g transform="translate(11 17) scale(1 .62)">${stave}${clef}</g>
    <g transform="translate(11 49) scale(1 .62)">${stave}</g>
  </g>
  <g transform="translate(99 174) rotate(-54)" stroke="#492b39" stroke-width="4">
    <path d="M0 0L24-11H108V11H24Z" fill="#ffe1a3"/>
    <path d="M24-11H96V11H24Z" fill="#ffc137"/><path d="M96-11H114V11H96Z" fill="#ff8577"/>
    <path d="M0 0L10-4V4Z" fill="#492b39"/>
  </g>`;
const colorSheet = (classic:boolean, face?: string) => `
  ${!face ? portrait(82,79,.245,'listen',classic) : sheetBuddy(face, 26)}${shine(148,52)}
  <g transform="translate(26 119) rotate(-8)">
    ${paper}
    <g stroke="#533145" stroke-width="3">
      <path d="M27 25Q2 48 17 51L33 39M67 26Q91 44 78 51L60 39" fill="#f99547"/>
      <path d="M25 30Q45 4 69 30L70 49Q46 67 25 49Z" fill="white"/>
      <path d="M26 30Q45 7 48 24Q54 53 26 47Z" fill="#ffb94c" stroke="none"/>
      <path d="M36 34v2M57 34v2M43 42h8l-4 4Z"/>
    </g>
  </g>
  ${['#ed5361','#ffcf35','#34bfa8'].map((color,i)=>`
    <g transform="translate(${119+i*16} 171) rotate(${i*17-8})" fill="${color}" stroke="#482539" stroke-width="3">
      <path d="M-9 8V-61L0-79L9-61V8Z"/><path d="M-9-54H9M-9-46H9M-9-16H9"/>
    </g>`).join('')}`;

const explorer = (classic:boolean) => `
  <circle cx="78" cy="79" r="61" fill="#b6efdb"/>
  ${portrait(73,78,.23,'listen',classic)}
  <g transform="translate(117 128) rotate(34)" stroke="#502531" stroke-width="4">
    <path d="M-15-70H15M-15-81H15" stroke-width="7"/>
    <path d="M-7-58V-87a10 10 0 1 1 14 0V-58Z" fill="#dd6731"/>
    <path d="M0-41C-22-41-30-29-25-14Q-12-6-29 3C-49 23-32 49 0 49S49 23 29 3Q12-6 25-14C30-29 22-41 0-41Z" fill="#f59236"/>
    <path d="M-23 11Q-38 28-9 39M-18-22Q-16-30-9-30" stroke="#ffdb78" fill="none"/>
    <path d="M-7-62H7L10-5H-10Z" fill="#392434"/>
    <path d="M-17-8Q-13-3-19 5T-21 16M17-8Q13-3 19 5T21 16" fill="none"/>
    <path d="M-12 7H12" stroke="#ffefb0" stroke-width="6"/>
    <path d="M-9 17H9L3 44H-3Z" fill="#392434"/>
    <path d="M-4-61L-6 18M-1-61L-2 18M1-61L2 18M4-61L6 18" stroke="#fffad9" stroke-width="1.25"/>
  </g>
  ${shine(44,125,.85)}${shine(155,107,.72)}`;

const badges = {
  zoomies: ['#73c9d0', (classic:boolean) => `
    <path d="M0 124L200 98V200H0" fill="#db704d"/>
    <path d="M0 139L200 113M0 183L200 157" stroke="#fff2cd" stroke-width="5"/>
    <path d="M133 28L153 143" stroke="#513133" stroke-width="7"/>
    <g transform="translate(134 30) rotate(-10)">
      <rect width="60" height="45" fill="#fff6dc"/>
      <path fill="#352e38" d="M0 0h15v15H0zM30 0h15v15H30zM15 15h15v15H15zM45 15h15v15H45zM0 30h15v15H0zM30 30h15v15H30z"/>
    </g>
    ${portrait(86, 101, .25, 'hurry',classic)}
    <path d="M0 89h34M6 106h36M0 123h30" stroke="#fff6dc" stroke-width="6"/>`],
  'note-sheet': ['#6ac9aa', noteSheet],
  'rhythm-sheet': ['#397aaf', rhythmSheet],
  'staff-sheet': ['#b598df', staffSheet],
  'color-sheet': ['#ffc55c', colorSheet],
  memory: ['#386455', memory],
  'hot-dog': ['#f38038', hotDog],
  'yard-guard': ['#80d0db', yardGuard],
  'double-whole': ['#86559b', merge],
  'yard-sweeper': ['#c0df77', sweeper],
  'rhythm-craft': ['#277db1', craft],
  'fingering-explorer': ['#299b91', explorer],
} as const;

export type Badge = keyof typeof badges;

// Most pages never display a badge. Compose only the requested portraits
// and reuse the same drawing when Appearance changes.
const scenes = new Map<string, string>();

export function arcadeBadge(game: Badge, theme: ThemeId, face?: string) {
  const [sky, draw] = badges[game];
  const classic = theme==='classic';
  const key = classic ? 'classic-'+game : game;
  const scene = face ? draw(classic, face) : scenes.get(key) ?? draw(classic);
  if (!face) scenes.set(key, scene);
  const holiday = theme === 'wonderland';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <clipPath id="disc"><circle cx="100" cy="98" r="90"/></clipPath>
      <linearGradient id="rim" x2=".3" y2="1"><stop stop-color="#fff3b9"/><stop offset="1" stop-color="#efad4e"/></linearGradient>
    </defs>
    <circle cx="100" cy="102" r="96" fill="#915232" stroke="#513133" stroke-width="4"/>
    <circle cx="100" cy="98" r="96" fill="${classic ? '#ffda78' : 'url(#rim)'}" stroke="#513133" stroke-width="4"/>
    <g clip-path="url(#disc)">
      <circle cx="100" cy="98" r="90" fill="${sky}"/>${scene}
    </g>
    <circle cx="100" cy="98" r="90" fill="none" stroke="#5d3429" stroke-width="3"/>
    ${holiday ? `<g transform="${game === 'yard-guard' ? 'translate(42 28) scale(-1 1)' : 'translate(158 28)'}" stroke="#234735" stroke-width="3">
      <path fill="#42a267" d="M0 0Q-9-23-22-16L-38-24L-35-9Q-42 1-19 2ZM0 0Q22-4 24 13L37 23L24 26Q17 39 6 18Z"/>
      <g fill="#ed4239" stroke="#76272a"><circle cx="-8" r="9"/><circle cx="9" cy="-6" r="9"/><circle cx="4" cy="10" r="9"/></g>
    </g>` : ''}
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
