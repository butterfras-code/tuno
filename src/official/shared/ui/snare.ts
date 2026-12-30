// Existing Uno234 snare and sticks, shared by the seated drummer and the pair.
export const repeat=(length:number,fn:(i:number)=>string)=>Array.from({length},(_,i)=>fn(i)).join('');
export const ink='#342528';
export const snare=`<g transform="translate(160 156) rotate(-3)" stroke="${ink}" stroke-width="3">
 <path d="M-61-25V29C-54 53 56 53 61 29V-25Z" fill="#a32b27"/>
 <path d="M-45-12V30Q-11 45 32 34V-8Z" stroke="none" fill="#e84e37"/>
 <path d="M-61 21C-47 44 53 43 61 21V30C48 54-46 55-61 30Z" fill="#ffbc51"/>
 ${repeat(5,i=>`<path d="M${i*26-52} ${-13+Math.sin(i*Math.PI/4)*10}v38" stroke-width="7"/><path d="M${i*26-52} ${-13+Math.sin(i*Math.PI/4)*10}v38" stroke="#ffe7a0"/>`)}
 <path d="M-61-26C-56 1 54 1 61-26V-15C56 11-56 11-61-15Z" fill="#ffb341"/>
 <ellipse cy="-25" rx="61" ry="20" fill="#f7dbb1"/>
 <ellipse class="drumhead" cy="-26" rx="54" ry="15" fill="#fff7dc" stroke="#b98460" stroke-width="2"/>
</g>`;
export const stick=(x:number,y:number,angle:number)=>`<g transform="translate(${x} ${y}) rotate(${angle})" stroke="${ink}" stroke-width="2">
 <g class="shaft"><path fill="#ffcb75" d="M-22-4L60-2V2L-22 5Q-26 0-22-4"/>
 <ellipse class="stick-tip" cx="63" rx="6" ry="5" fill="#ffdf96"/></g>
</g>`;
