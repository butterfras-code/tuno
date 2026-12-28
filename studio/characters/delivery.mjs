// Independent approach and landing stage. The production seated pose never walks.
import {pig} from '../../src/official/shared/ui/percy-wrestle.js'
import {percySpine} from '../../src/official/shared/ui/percy-tail.ts'
const {PI,sin,cos,abs,max,min,hypot,atan2}=Math, deg=PI/180
const dark='#191419',black='#120f14',none='none'
const grad=(k,c,radial=false,a='25%',b='23%',d='80%')=>'<'+(radial?'radialGradient':'linearGradient')+' id="'+k+'" '+(radial?'cx="'+a+'" cy="'+b+'" r="'+d+'"':'x1="0%" y1="0%" x2="25%" y2="99%"')+'>'+c.split(' ').map((s,i,l)=>'<stop offset="'+100*i/(l.length-1)+'%" stop-color="#'+s+'"/>').join('')+'</'+(radial?'radialGradient':'linearGradient')+'>'
const defs=grad('silk','514750 393137 2e272d 211c20',true)+grad('fur','453c44 322c33 211b20',true,'38%','26%','74%')+grad('chest-paint','463d44 352e35 241e22 1b1519',true,'56%','38%','74%')+grad('paw','474046 312a30 241e23')+grad('ear','251e25 362f36 463c40')+grad('gray','60545c 433b43 2c252b')+grad('warm','31292e 211c21 171316')+grad('nose-paint','806963 4c3936 291d1e',true)+grad('toe','886f67 664e48 4e3835')+grad('pink','ffa8a1 f98f87 ed7a79 d35963',true,'37%','29%','73%')+grad('rose','ff9f99 eb7c7c c54d58')+grad('rim','ffba00 ff8b00 f45906')+grad('eye','743816 ca6920 feb553')+grad('mouth','241216 4c2125')+grad('tongue','d65964 ff9890')+'<radialGradient id="shadow"><stop stop-color="#9b5633"/><stop offset="1" stop-color="#934020" stop-opacity="0"/></radialGradient>'+grad('bg','fff9ed fff1e1 f9e3d1',true,'48%','38%','82%')
const fill=c=>c[0]==='@'?'url(#'+c.slice(1)+')':c
const p=(d,f='@fur',s=dark,w=9,o=1)=>'<path d="'+d+'" fill="'+fill(f)+'" stroke="'+s+'" stroke-width="'+w+'" opacity="'+o+'"/>'
const q=(d,f,o=1)=>p(d,f,none,0,o)
const e=(x,y,a,b,f,s=none,w=1,o=1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+fill(f)+'" stroke="'+s+'" stroke-width="'+w+'" opacity="'+o+'"/>'
const g=(t,b)=>'<g transform="'+t+'">'+b+'</g>'
const T=(x,y)=>'translate('+x+' '+y+') ',R=(a,x=0,y=0)=>'rotate('+a+' '+x+' '+y+') ',S=(x,y=x)=>'scale('+x+' '+y+') '
const pin=(x,y,a,s=1,j=s)=>T(x,y)+R(a)+S(s,j)+T(-x,-y)
const turn=([x,y],[i,j],a,s=1,z=s)=>[i+s*(x-i)*cos(a*deg)-z*(y-j)*sin(a*deg),j+s*(x-i)*sin(a*deg)+z*(y-j)*cos(a*deg)]
const move=([x,y],[i,j])=>[x+i,y+j]
const shadow=(x,y,w,h,op=.44)=>e(x,y,w,h,'@shadow',none,0,op)
// Percy • Storybook. All motion inputs are dimensionless except seconds and beat.
const tag=(id,body,transform='',pivot='')=>'<g id="'+id+'" transform="'+transform+'"'+(pivot?' data-pivot="'+pivot+'"':'')+'>'+body+'</g>'
const clamp=n=>min(1,max(0,n))
const smooth=n=>(n=clamp(n),n*n*(3-2*n))
const ramp=(t,start,end)=>smooth((t-start)/(end-start))
const span=(t,a,b,c,d)=>ramp(t,a,b)-ramp(t,c,d)
const tau=PI*2
const line=(d,w=6,c=dark)=>p(d,none,c,w)
const coat=(d,f='@fur',w=7)=>p(d,f,dark,w)
const shine=(d,o=.45)=>q(d,'#746975',o)
const deep=(d,o=.55)=>q(d,'#120e14',o)
const ink='#191318'
const blend='<linearGradient id="limb" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#342e33" stop-opacity="0"/><stop offset=".31" stop-color="#362f35"/><stop offset=".92" stop-color="#292329"/></linearGradient>'
const extra=blend+grad('velvet','534952 393238 2b252b 1e181d',true,'35%','20%','84%')+grad('satin','51474e 372f36 2b242b 1b171c',true,'54%','39%','75%')+grad('ruff','4b4149 352e35 292329 181419',true,'38%','27%','78%')+grad('foot','443b41 2e272d 211b21')+grad('iris','4a2017 9a4e25 da8432 ffc368')+grad('orange','ffbf36 ff9707 ff7200 f45700')
function eyePart(far,blink,look,down,alert) {
 const x=far?275:181,y=far?75:111,s=far?.72:1
 const lid=1-.985*blink
 const iris=(far?-3:-2)+look*6,cy=-3+down*6
 const brow=far?'M-35 -19Q-28 -39 8 -30Q-28 -55 -35 -32Z':'M-24 -26Q-12 -49 19 -39C6 -55 -19 -50 -24 -26Z'
 const edge='M-23 11Q-19 -13 -4 -15 Q14 -18 25 3 Q3 15 -23 11Z'
 const side=far?'right':'left'
 const cp='lid-'+side
 return tag('eye-'+side,
   g(T(0,-3*alert+3*blink),q(brow,'#ac8a74',far?.56:.72))+
   deep('M-30 14C-25 -20 -9 -34 12 -24L6 -23Q19 -20 31 5Q15 -6 -30 14Z',.65)+
   g(T(0,6*blink)+S(1,lid),'<clipPath id="'+cp+'">'+q(edge,'white')+'</clipPath>'+
    '<g clip-path="url(#'+cp+')">'+q(edge,'#ffeddb')+
    g(T(iris,cy),e(0,0,15.3,17.5,'@iris','#331c16',2.5)+e(0,-2,10.8,12,'#1d100f')+e(-4,-8,4.2,4.2,'#fff8ec')+e(6,-2,1.6,1.6,'#fff1de'))+
    '</g>'+line(edge,3.5,ink))+
   line('M-24 '+(11-4*blink)+' Q-19 '+(-13+24*blink)+' -4 '+(-15+26*blink)+' Q14 '+(-18+29*blink)+' 26 '+(3+3*blink),4.7,black)+
   shine('M-16 16Q4 20 16 10Q5 23 -16 16Z',.36),T(x,y)+R(far?10:-11)+S(s,far?.85:1))
}
// The jaw rotates about the cheek. The upper lip stays with the skull.
function portrait(o){
 const {blink,look,down,open,ear,joy,prop}=o
 const bottom=179+62*open
 const jaw='M141 242 Q194 266 195 191 C251 234 283 '+(175+66*open)+' 316 '+(167+64*open)+' Q344 '+bottom+' 317 '+(207+59*open)+' C298 '+(229+52*open)+' 267 '+(228+39*open)+' 233 '+(255+14*open)+' Q175 282 130 218'
 const roof='M193 191 Q229 223 275 196 C300 182 309 159 327 170'
 const throat=roof+' C330 '+(172+71*open)+' 314 '+(175+81*open)+' 283 '+(194+56*open)+' Q231 '+(224+30*open)+' 195 191Z'

 const tongue=joy>.005?g(T(270,205+18*open)+R(-12)+S(.91,joy*.91),
  p('M-27 -3Q-5 -17 23 -9C24 4 36 32 14 39Q-4 44 -17 33Q-29 22 -27 -3Z','@tongue','#341920',4)+
  q('M-19 6 Q-10 0 -8 9Q-7 13 -13 15Q-19 16 -19 6M4 -6Q18 -8 15 3Q12 11 3 7Q-4 2 4 -6M8 24 Q18 16 17 27Q12 32 8 24Z','#8f404d')+line('M-3 0L0 17',2.5,'#a54652')):''
 return tag('ear-right',coat('M253 74Q305 30 323 116Q334 161 296 157Z','@warm'),R(-.4*ear,277,83),'277 83')+
 coat('M115 209Q77 159 109 97 Q139 44 193 31 C229 15 280 28 301 75 Q309 89 310 108 L302 200Q254 254 205 264Q129 271 115 209Z','@velvet')+
 shine('M118 99 Q150 43 208 32 Q247 23 276 50 Q211 8 118 99Z',.38)+
 deep('M104 181 C135 238 166 241 226 247 Q197 281 133 240Z',.6)+
 tag('jaw',q(jaw,'@fur')+line(jaw.slice(jaw.indexOf('Q344')).replace('Q344','M316 '+(167+64*open)+' Q344'),5.5)+q(throat,'@mouth')+line(throat,5,black)+
 (open>.08?g(T(295,193+49*open)+S(1,open),p('M-9 4 Q-10 -27 -4 -23 L6 0Z','#ffe7c9',dark,2.8)):'')+tongue,'','195 191')+
 q('M123 173Q138 229 197 187Q179 220 236 246Q152 268 123 173Z','@silk',.33)+
 eyePart(true,blink,look,down,joy)+eyePart(false,blink,look,down,joy)+
 (prop||'')+
 q('M183 178 Q225 137 243 110 Q258 83 303 84Q346 85 349 131 Q353 158 332 181 Q327 164 312 169 Q250 234 193 190Z','@silk')+
 shine('M239 127Q249 85 303 88Q254 93 239 127Z',.38)+
 deep('M190 191Q199 179 215 185Q196 187 190 204Z',.93)+
 line('M299 85C347 73 367 152 332 181 Q327 157 309 173 C270 208 232 224 195 191',6.8,black)+
 line('M318 132 Q322 151 317 168',4,black)+
 [[278,153],[288,163],[267,162],[292,149]].map(([x,y])=>e(x,y,1.9,1.9,ink,none,0,.6)).join('')+
 tag('nose',p('M271 113C277 91 308 79 327 86C354 96 342 124 334 135C322 151 298 147 290 134Q262 136 271 113Z','@nose-paint',black,5)+
 q('M277 114Q287 87 325 91Q299 93 277 114Z','#d4b5a4',.84)+e(286,104,3,2.8,'#fff3eb')+
 q('M276 126Q287 132 290 121C294 99 319 114 305 128Q297 136 291 131Q279 133 276 126 M340 114Q334 115 333 108C328 94 318 106 324 118Q329 128 340 114Z',black)+line('M317 145L315 124',3,'#261a1a'))+
 tag('ear-left',p('M122 89C90 99 90 134 70 163Q39 205 76 233Q106 252 117 214C132 153 108 132 127 85','@fur',dark,7)+
 shine('M111 105Q80 171 76 170Q58 188 64 208Q65 191 83 173Q107 137 111 105Z',.65)+
 q('M115 101 Q133 70 148 69Q125 84 121 130Z','@velvet'),R(ear,117,106),'117 106')
}
function toes(x,y,size=1){
 return g(T(x,y)+S(size),q('M-45 3Q-34 -32 -1 -29 Q25 -29 38 -11 Q49 14 31 26 Q20 35 3 31 Q-13 34 -26 27 Q-49 24 -45 3Z','@foot')+
 line('M-44 0 Q-52 23 -28 26 Q-14 36 2 31 Q29 39 39 17',6.4)+
 deep('M-29 25Q-39 7 -20 -16Q-34 -11 -36 5Q-36 18 -29 25 M0 31Q-10 12 1 -9 Q-16 7 -9 29Z',.98)+
 shine('M-44 11Q-44 -23 -11 -24Q-37 -17 -44 11 M-24 11 Q-23 -10 -9 -16Q-18 -7 -24 11Z',.47))
}
function frameBody(s,b,left=0,right=0,rise=0){
 const sy=b*-5
 const L=(x,y)=>[x+s,y+sy]
 const H=(x,y)=>[x-25*rise,y-rise*max(0,y-396)*.42]
 // Same seated curves, split at the knee and hock. In the approach the
 // hocks sit well above the toes. Only the lower joints swing with each step.
 const joint=(x,y,u,v,lift=0)=>[x+(u-x)*rise,y+(v-y)*rise+lift]
 const farLift=.68*right,nearLift=.74*left
 const F=(x,y,u,v,k=1)=>joint(x,y,u,v,k*farLift)
 const farContour=`M${F(153,540,156,439,0)}
   Q${F(134,607,121,517,.15)} ${F(141,649,170,567,.35)}
   Q${F(145.3,675,205,598,.55)} ${F(159.7,691.5,200,630,.7)}
   Q${F(168.5,701.5,199,673)} ${F(181,708,173,698)}
   Q${F(147,709,143,703)} ${F(140,733,145,726)}
   Q${F(136,768,147,751)} ${F(203,751,209,739)}
   Q${F(228,731,236,686)} ${F(253,711,246,625,.65)} L${F(269,559,249,455,0)}Z`
 const rear=tag('far-haunch',coat(farContour,'@warm')+toes(181,734-15*rise+farLift,.76))
 const farLeg=tag('leg-left',coat(`M${L(81,381)} Q${L(53,430)} ${73+s} 493 C${79+s} 574${' '}${115+left*.24} 649 ${82+left*.28} ${721+left} Q${46+left*.28} ${735+left} ${55+left*.28} ${762+left} Q${66+left*.28} ${778+left} ${119+left*.28} ${779+left} Q${155+left*.28} ${777+left} ${148+left*.28} ${731+left} C${147+left*.28} 646 ${151+s} 600 ${168+s} 508Z`,'@fur')+
 shine(`M${81+s} 499Q${129+left*.18} 619 ${104+left*.26} ${708+left} Q${129+left*.18} 659 ${118+s} 559Z`,.34)+toes(101+left*.28,749+left))
 const torso=coat(`M${L(116,248)} C${L(54,358)} ${L(30,414)} ${L(112,536)} Q${L(167,617)} ${H(222,667)} L${H(231,745)} Q${H(360,781)} ${H(392,624)} C${H(431,496)} ${H(385,410)} ${L(355,370)} Q${L(350,252)} ${L(239,211)}Z`,'@satin')+
 deep(`M${L(88,425)} Q${L(121,517)} ${H(221,639)} Q${H(337,640)} ${L(355,397)} Q${H(356,556)} ${H(327,734)} L${H(242,745)}L${H(193,617)} Q${L(108,510)} ${L(88,425)}Z`,.46)+
 g(T(s,sy),shine('M100 308 Q65 413 111 465 Q30 397 100 308Z',.37)+
 shine('M170 485 Q127 397 232 377 Q323 363 333 308 C345 436 199 383 170 485Z',.33)+
 deep('M94 286 Q147 392 298 335C244 391 186 342 153 411Q154 378 164 364Q108 350 94 286Z',.52))+
 shine(`M${L(355,389)} Q${H(364,436)} ${H(345,478)} L${H(373,441)}L${H(397,495)}Q${H(388,426)} ${L(355,389)}Z`,.32)
 const N=(x,y,u,v,k=1)=>joint(x,y,u,v,k*nearLift)
 const nearContour=`M${N(327,718,316,682)}
   C${N(316,710,333,659)} ${N(306.7,698.6,334,642)} ${N(299.5,685.3,332,628,.8)}
   C${N(286.6,661.3,329,604,.65)} ${N(280.4,631,286,573,.4)} ${N(283.1,602.3,277,537,.3)}
   C${N(286.5,567.3,264,480,.1)} ${N(303.1,535,274,433,0)} ${N(337,520,310,414,0)}
   C${N(396.6,491.1,374,389,0)} ${N(439.5,541.9,398,495,.1)} ${N(445.5,603.8,373,541,.3)}
   C${N(447.6,624.8,356,575,.4)} ${N(445.4,647.1,392,596,.65)} ${N(438.2,668,381,628,.8)}
   C${N(430.6,689.9,372,655)} ${N(417.5,710.3,349,667)} ${N(398,726,348,695)}
   Q${N(416,765,347,720)} ${N(371,763,337,723)}
   Q${N(282,800,289,736)} ${N(276,751,278,711)}
   Q${N(279,720,275,686)} ${N(327,718,316,682)}Z`
 const thigh=tag('near-haunch',coat(nearContour,'@velvet')+
 g(T(-19*rise,-117*rise+.22*nearLift)+pin(318,540,0,1-.25*rise,1),shine('M306 681C252 550 359 472 416 549Q312 527 306 681Z',.55))+
 deep(`M${N(364,626,314,526,.25)}Q${N(406,666,362,579,.4)} ${N(396,740,370,618,.8)}L${N(388,733,359,614,.8)}Q${N(391,666,348,578,.4)} ${N(364,626,314,526,.25)}Z`,.8)+
 g(T(-9*rise,nearLift-42*rise),deep(`M329 717 Q350 715 ${365-9*rise} 732 Q338 721 312 727Z`,.82)+toes(320,748,.91-.09*rise)),'','350 720')
 const fore=tag('leg-right',q(`M${L(179,455)} Q${L(213,496)} ${191-right*.41} ${734+right} Q${151-right*.41} ${780+right} ${188-right*.41} ${784+right} Q${276-right*.41} ${805+right} ${258-right*.41} ${748+right} Q${252+s} 570 ${L(335,450)} L${L(326,409)}Z`,'@limb')+
 line(`M${196+s} 502Q${209+s} 622 ${191-right*.41} ${734+right} Q${160-right*.41} ${749+right} ${175-right*.41} ${780+right} Q${191-right*.41} ${798+right} ${237-right*.41} ${790+right} Q${264-right*.41} ${787+right} ${258-right*.41} ${746+right} C${251+s} 615 ${281+s} 548 ${331+s} 461`,7)+
 shine(`M${201+s} 491 C${232+s} 524 ${224-right*.41} 675 ${206-right*.41} ${732+right} Q${214+s} 544 ${201+s} 491`,.61)+toes(216-right*.41,760+right))
 return rear+farLeg+tag('chest',torso)+thigh+fore
}
const ruff=coat('M114 180 Q94 252 91 290 Q85 310 115 334 Q233 418 317 308 Q334 272 306 208Z','@ruff')+
 deep('M118 199Q183 306 303 204Q260 349 119 256Z',.54)+
 shine('M112 245Q108 315 181 338 Q91 321 112 245Z',.35)+
 tag('collar',p('M98 278 C108 368 301 361 317 267 C332 368 116 414 98 292Z','@orange',black,6)+
 q('M116 318 Q147 348 195 345 Q136 345 116 318Z','#ffd374',.7))
function sweep(beat,power,rise){
 const pts=percySpine(beat,power,0), end=pts.at(-1)
 function point(i,k,l=0){
   const {x,y,r,dx,dy}=pts[i]
   // Tuck the root behind the raised hip. Keep the visible wag on its original arc.
   const lift=39*rise*(1-ramp(i,0,15))
   return [x+r*(-dy*k+dx*l),y-lift+r*(dx*k+dy*l)].map(x=>x.toFixed(2)).join(',')
 }
 const band=(f,end=32,from=0)=>Array.from({length:end-from+1},(_,i)=>point(i+from,f((i+from)/32)))
 const edge='M'+band(()=>-1).join('L')+'C'+point(32,-1,1.45)+' '+point(32,1,1.45)+' '+point(32,1)+'L'+band(()=>1,31).reverse().join('L')+'Z'
 const stripe=(k,w)=>'M'+band(()=>k,31).join('L')+'L'+band(t=>k+w*sin(PI*t),31).reverse().join('L')+'Z'
 return tag('tail',shadow(end.x-81,753,150,21,.08+.23*clamp((end.y-500)/210))+coat(edge,'@fur',6.5)+shine(stripe(-.82,.39),.55)+deep(stripe(.89,-.49),.41),'','351 697')
}
function toy(x,y,angle,w,compression=0){
 return g(T(x,y)+R(angle)+S(.53*(1+.03*compression),.55*(1-.10*compression)),pig(w,T(0,0)))
}
function delivery(t,gripOnly=false){
 const beat=t*2,look=0
 const power=.73+.23*sin(t*4)
 const stride=span(t,-.23,.06,.94,1.37)
 const carry=1-ramp(t,0,1.39)
 const hold=t<1.87
 const drop=max(0,t-1.87)
 const dip=span(t,1.25,1.91,2,2.72)
 const down=.97*span(t,1.22,1.69,2.49,2.81)
 const tilt=3+18*dip-10*span(t,2.62,3.28,4,4.59)
 const joy=span(t,2.75,3.2,4.18,4.57)
 const open=.41*(1-ramp(t,1.94,2.23))+.41*span(t,1.78,1.91,1.95,2.09)+joy*.42
 // Keep the wag confined to the tail. Only the pig approach takes steps.
 const breath=sin(tau*t/2)
 const gait=sin(t*PI*3.2)
 const s=stride*gait*13
 const bx=s+20*dip,by=-4*breath+dip*78+stride*9*cos(t*PI*6.4)
 const theta=tilt+.8*breath
 const position=T(bx,by)+R(theta,203,220)
 const grip=move(turn([322,189],[203,220],theta),[bx,by])
 if(gripOnly)return {grip}
 const blink=1-ramp(abs(t-2.36),.01,.11)
 const ear=2*stride*gait+dip*7+joy*3
 const prop=hold?toy(322,189,72-theta+9*sin(7*t)+7*dip,.48*gait):
    ''
 const rise=1-ramp(t,.93,1.5)
 const body=frameBody(s,breath,-46*max(0,gait)*stride,-45*max(0,-gait)*stride,rise)
 const head=tag('head',portrait({blink,look,down,open,joy,prop,ear}),position,'203 220')
 let loose=''
 if(!hold){
   const f=clamp(drop/.38),land=drop-.38,u=max(0,land),v=sin(min(1,u/.23)*PI)
   const spot=delivery(1.87-1e-7,true).grip
   const fx=385+41*u/(.4+u)
   const x=spot[0]+(fx-spot[0])*f
   const angle=83.5*(1-smooth(f))+11*v-5*span(u,.23,.32,.32,.45)
   const y=spot[1]+(708-spot[1])*f*f-38*v-9*span(u,.25,.32,.32,.42)
   loose=shadow(fx+129,783,181,27,.43*f)+toy(x,y,angle,cos(land*25)*Math.exp(-u*5),1-ramp(abs(land),0,.064))
 }
 const dog=g(T(-49*rise,-139*rise),sweep(beat,power,rise))+body+tag('neck',ruff,T(s*.8+dip*6,by*.32))+head
 const floor=shadow(238,749,276,58,.43)+shadow(216,779,97,23,.51-.4*max(0,-gait)*stride)+shadow(102,763,83,20,.46-.39*max(0,gait)*stride)+shadow(346-35*rise,756-28*rise,124-53*rise,32-15*rise,.44-.29*max(0,gait)*stride)
 const art=tag('delivery-percy',floor+dog,pin(232,780,0,1-.14*carry)+T(-84*carry,-92*carry))+loose
 return {dog:art,grip}
}
export function attention(t){
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-132 -50 900 900" stroke-linejoin="round" stroke-linecap="round"><defs>'+defs+extra+'</defs>'+delivery(t).dog+'</svg>'
}
