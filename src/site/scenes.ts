// A 320 × 204 illustration stage. Nest the original paths so every download
// is independent, including when the image is rendered offline in an <img>.
import welcome from '../assets/character/uno-welcome.svg' with {type:'text'};
import expectant from '../assets/character/uno-expectant.svg' with {type:'text'};
function dog(source:string,x:number,y:number,width:number,height:number){
  return source.replace(/ (width|height)="[^"]+"/g,'').replace('<svg ',`<svg x="${x}" y="${y}" width="${width}" height="${height}" `);
}
const repeat=(length:number,fn:(i:number)=>string)=>Array.from({length},(_,i)=>fn(i)).join('');
const ink='#342528';
const dial=`<g transform="translate(105 116) rotate(-6)" stroke="${ink}" stroke-width="3">
 <rect x="-72" y="-54" width="144" height="111" rx="21" fill="#21423e"/>
 <rect x="-72" y="-62" width="137" height="112" rx="20" fill="#3f937e"/>
 <path d="M-68-20V-41Q-68-57-50-57H42" stroke="#abdbc0" fill="none"/>
 <rect x="-60" y="-49" width="112" height="66" rx="11" fill="#ffe6ad"/>
 <path d="M-57 0V-36Q-57-46-46-46H40L-15 14H-57Z" fill="#fff8dc" stroke="none"/>
 <g transform="translate(-4 7)">
  <path d="M-44-25Q0-64 44-25" stroke="#955a3a" stroke-width="2" fill="none"/>
  ${repeat(13,i=>`<path transform="rotate(${i*9-54})" d="M0-43v${i%3?5:10}" stroke="${i===6?'#208563':ink}" stroke-width="${i===6?5:2}"/>`)}
  <path d="M-4 0L0-39L4 0Z" fill="#d64028" stroke="#b03c23" stroke-width="1"/>
  <circle r="7" fill="#f29841"/>
 </g>
 <circle cx="-40" cy="34" r="10" fill="#fff0ca"/><path d="M-40 34l4-6"/>
 ${repeat(7,i=>`<path d="M${i*7-6} 29v10" stroke="#193d37" stroke-width="4"/>`)}
 <path d="M-37-77l-5-8M-14-78l2-13M9-74l6-9" stroke="#20584f" stroke-width="4"/>
</g>`;
const music=`<g transform="translate(106 99) rotate(-9)" stroke="${ink}" stroke-width="3">
 <path d="M0 0V65M-32 73L0 60L31 74" stroke-width="6" fill="none"/>
 <rect x="-62" y="-45" width="124" height="89" rx="5" fill="#985137"/>
 <path d="M-54 37V-57Q-18-65 0-52Q22-64 55-54V36L0 42Z" fill="#fff5d9"/>
 <path d="M-52-53L-46-51V30Q-12 27 0 40L53 32L1 42L-52 36Z" fill="#e6bd86" stroke="none"/>
 <path d="M0-50V36" stroke="#cda570" stroke-width="2"/>
 ${repeat(5,i=>`<path d="M-45 ${i*8-27}q20-4 39 1m13 0q18-4 42-1" stroke-width="1.5" fill="none"/>`)}
 <path d="M-21 2C-43 9-39-16-25-10C-10-4-15 12-25 13C-40 14-48-2-35-15C-21-29-20-37-25-42Q-32-37-29-24L-22 17Q-21 26-30 22" fill="none" stroke-width="3.5"/>
 <circle cx="-31" cy="20" r="3"/>
 <path d="M20 0V-30L42-37V-9M20-26L42-33" fill="none"/>
 <g fill="#242126"><ellipse cx="15" cy="1" rx="6" ry="4"/><ellipse cx="37" cy="-8" rx="6" ry="4"/></g>
 <rect x="-68" y="34" width="136" height="10" rx="4" fill="#d57343"/>
</g>`;
const snare=`<g transform="translate(160 156) rotate(-3)" stroke="${ink}" stroke-width="3">
 <path d="M-61-25V29C-54 53 56 53 61 29V-25Z" fill="#a32b27"/>
 <path d="M-45-12V30Q-11 45 32 34V-8Z" stroke="none" fill="#e84e37"/>
 <path d="M-61 21C-47 44 53 43 61 21V30C48 54-46 55-61 30Z" fill="#ffbc51"/>
 ${repeat(5,i=>`<path d="M${i*26-52} ${-13+Math.sin(i*Math.PI/4)*10}v38" stroke-width="7"/><path d="M${i*26-52} ${-13+Math.sin(i*Math.PI/4)*10}v38" stroke="#ffe7a0"/>`)}
 <path d="M-61-26C-56 1 54 1 61-26V-15C56 11-56 11-61-15Z" fill="#ffb341"/>
 <ellipse cy="-25" rx="61" ry="20" fill="#f7dbb1"/>
 <ellipse cy="-26" rx="54" ry="15" fill="#fff7dc" stroke="#b98460" stroke-width="2"/>
</g>`;
const paw=(x:number,y:number,angle:number)=>`<g transform="translate(${x} ${y}) rotate(${angle})" stroke="#170f15" stroke-width="2.5">
 <path fill="url(#coat)" d="M-16-6Q-17-18-1-17Q16-17 17-3C22 9 14 14 9 13Q3 19-5 15Q-15 16-17 7Z"/>
 <path fill="#53464a" stroke="none" d="M-14 2Q-17-16 1-15L10-11Q-7-12-14 2"/>
 <path fill="none" d="M-5 14Q-9 7-6 3M8 13Q4 9 6 2"/>
</g>`;
const arms=`<g stroke="#170f15" stroke-width="3">
 <path fill="url(#coat)" d="M129 94Q106 85 83 120Q80 146 117 140L137 123M192 94Q216 84 238 120Q244 146 203 140L184 120"/>
 <path fill="#53464a" stroke="none" d="M93 110Q110 91 123 95L108 104L113 103L91 118M201 95Q218 91 231 114L213 103Z"/>
</g>`;
const beat=(x:number,y:number,angle:number)=>`<g transform="translate(${x} ${y}) rotate(${angle})" stroke="${ink}" stroke-width="2">
 <path fill="#ffcb75" d="M-22-4L60-2V2L-22 5Q-26 0-22-4"/>
 <ellipse cx="63" rx="6" ry="5" fill="#ffdf96"/>
</g>`;
// The row of toes follows the shaft as the wrist turns.
const grip=(x:number,y:number,angle:number)=>beat(x,y,angle)+paw(x,y,angle);
const drummer=`${arms}${snare}
 ${grip(91,97,-120)}
 ${grip(228,106,154)}
 <g fill="none" stroke="#fff9c3" stroke-width="4">
 <path d="M157 124L153 117M183 125L189 119M171 119L172 111M52 82Q40 63 44 50M42 88Q33 79 33 70"/>
 </g>
 <path fill="#46345e" d="M243 29L271 22V52a8 6-20 1 1-4-4V33L247 38V59a8 6-20 1 1-4-4Z"/>
`;
// Place the controller between the lower jaw and muzzle in head coordinates.
const pad=`<g transform="translate(14 269) scale(4.25)" stroke="#211924" stroke-width="3">
 <path fill="#193154" d="M-83-9Q-77-42-44-32L37-32Q72-44 81-12L91 22C97 52 69 61 53 39L37 21H-37L-57 44Q-72 58-86 44Q-95 35-90 15Z"/>
 <path fill="#357b9e" d="M-82-15Q-73-45-42-36Q0-30 41-36Q73-45 81-15L89 19Q91 44 71 42Q63 43 35 14H-36L-59 37Q-85 54-90 26Z"/>
 <path fill="#67bfca" stroke="none" d="M-83 6Q-78-38-52-35Q3-26 54-35Q70-34 77-17Q66-29 54-27L22-23L17-14H-18L-26-23Q-78-36-83 6"/>
 <path fill="#252336" d="M-51-23H-40V-13H-29V-2H-40V9H-51V-2H-62V-13H-51Z"/>
 <circle cx="49" cy="-12" r="9" fill="#ff6354"/><circle cx="37" cy="0" r="9" fill="#ffd04b"/>
 <path d="M46-15l2-1M34-3l2-1" stroke="#fff9cb"/>
 <path d="M-9-3h4M5-3h4" stroke-width="5"/>
 </g>`;
const drumming=welcome.replace('id="forelegs"','id="forelegs" display="none"')
 .replace('id="haunches"','id="haunches" display="none"').replace('rotate(-10)','rotate(11)');
const offering=welcome.replace('rotate(-10)','rotate(-9)').replace('<g id="muzzle"',pad+'<g id="muzzle"');
const glints=`
 <path d="M251 78l12-11M255 87l17-3M76 108l-9-11M70 117l-13-4" stroke="#fff7bb" stroke-width="5"/>
`;
type Scene=[string,string,string,[number,number,number,number],string,string,string,string,string];
const studies:Scene[]=[
 ['tune','Uno listening beside a tuning dial',welcome,[126,21,173,170],dial,'#7ecfc5','#ffe9a8','#457b60','#254e47'],
 ['notes','Uno reading from a music stand',expectant,[159,30,134,160],music,'#fda671','#ffe5b2','#cd6c44','#853d32'],
 ['rhythm','Uno playing a snare drum',drumming,[50,2,220,220],drummer,'#aaa4e1','#ffdfcc','#8076ad','#493e74'],
 ['arcade','Uno offering a game controller in his mouth',offering,[64,1,192,192],glints,'#ffbd4e','#fff098','#cb7435','#793e33']
];
function scene([,title,pose,box,prop,sky,light,mid,near]:Scene,index:number,compact=false){
 const sun=80+index*41;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${compact?-58:0} 320 ${compact?320:204}" width="320" height="${compact?320:204}" stroke-linejoin="round" stroke-linecap="round" role="img">
 <title>${title}</title>
 <defs>
  <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".87" stop-color="${light}"/></linearGradient>
  <linearGradient id="floor" x2=".2" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient>
 </defs>
 ${compact?`<path fill="${sky}" d="M0-58H320V2H0Z"/><path fill="${light}" d="M0 203H320V262H0Z"/>`:''}
 <path fill="url(#sky)" d="M0 0H320V204H0Z"/>
 ${compact?`<path d="M0-58H320V-39Q295-14 258-35Q246-14 203-32Q133-53 88-30Q30-6 0-25Z" fill="${mid}" opacity=".6"/><path d="M0-58H76Q56-28 25-33Q20-12 0-8ZM320-58H254Q272-28 292-36Q297-19 320-9Z" fill="${near}"/>`:''}
 <circle cx="${sun}" cy="70" r="57" fill="${light}" opacity=".5"/>
 <path d="M-5 74Q19 64 21 58Q35 29 61 56Q75 52 89 67ZM227 76Q248 71 257 59Q274 39 291 59Q308 54 330 63V74Z" fill="#fff6cf" opacity=".7"/>
 <path d="M0 90Q33 61 94 94T212 97Q284 53 320 80V160H0Z" fill="${mid}" opacity=".36"/>
 <path d="M0 77Q16 71 27 91Q45 83 54 109Q74 107 94 123Q151 99 201 128Q227 95 258 111Q272 87 293 98Q296 69 320 70V170H0Z" fill="${mid}" opacity=".76"/>
 <path d="M0 137Q83 115 174 137T320 129V204H0Z" fill="url(#floor)"/>
 <path d="M0 169Q90 142 224 172L320 158V204H0Z" fill="${light}" opacity=".34"/>
 ${compact?`<path fill="${mid}" d="M0 204H320V262H0Z"/><path fill="${light}" opacity=".34" d="M0 204H320V240Q158 199 0 240Z"/><path fill="${near}" d="M0 198Q110 253 136 247Q260 229 320 197V262H0Z"/>`:''}
 <ellipse cx="160" cy="176" rx="135" ry="12" fill="${near}" opacity=".2"/>
 ${index<2?prop+dog(pose,...box):dog(pose,...box)+prop}
 ${[false,true].map(mirror=>`<g transform="${mirror?'translate(320) scale(-1 1)':''}">
 <path d="M0 203V141Q20 149 20 172Q34 154 52 165L36 188Q67 178 79 204Z" fill="${mid}"/>
 <path d="M0 213V162Q18 171 21 194Q38 169 52 176L34 202Q69 187 94 205Z" fill="${near}"/>
 <path d="M0 174L22 199L41 184" fill="none" stroke="${light}" opacity=".5" stroke-width="2"/>
 ${[0,1,2].map(i=>`<g transform="translate(${i*18-6} ${2+i*6}) rotate(${i*11-4})">
 <path d="M-15-60Q27-2 3 32Q-14 20-15-27" fill="${mid}"/>
 <path d="M-12-55Q-9 21 3 32Z" fill="${near}"/>
 </g>`).join('')}</g>`).join('')}
 ${[[index<2?137:96,25],[268,47],[283,31],[31,94],[294,155],[55,189],[267,192]].map(([x,y],j)=>`<path transform="translate(${x} ${y}) scale(${j%2?1:.62})" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" fill="#fff8ce"/>`).join('')}
 </svg>`;
}
export const illustrations=studies.map((study,index)=>({
 id:study[0],source:(compact:boolean)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(scene(study,index,compact))
}));
