// Approved five-second v4 choreography, at 36 frames per second.
const {PI,sin,cos,abs,max,min,hypot,atan2}=Math, deg=PI/180
const dark='#191419',black='#120f14',none='none'
const grad=(k,c,radial=false,a='25%',b='23%',d='80%')=>'<'+(radial?'radialGradient':'linearGradient')+' id="'+k+'" '+(radial?'cx="'+a+'" cy="'+b+'" r="'+d+'"':'x1="0%" y1="0%" x2="25%" y2="99%"')+'>'+c.split(' ').map((s,i,l)=>'<stop offset="'+100*i/(l.length-1)+'%" stop-color="#'+s+'"/>').join('')+'</'+(radial?'radialGradient':'linearGradient')+'>'
const defs=grad('silk','514750 393137 2e272d 211c20',true)+grad('fur','453c44 322c33 211b20',true,'38%','26%','74%')+grad('chest','463d44 352e35 241e22 1b1519',true,'56%','38%','74%')+grad('paw','474046 312a30 241e23')+grad('ear','251e25 362f36 463c40')+grad('gray','60545c 433b43 2c252b')+grad('warm','31292e 211c21 171316')+grad('nose','806963 4c3936 291d1e',true)+grad('toe','886f67 664e48 4e3835')+grad('pink','ffa8a1 f98f87 ed7a79 d35963',true,'37%','29%','73%')+grad('rose','ff9f99 eb7c7c c54d58')+grad('rim','ffba00 ff8b00 f45906')+grad('eye','743816 ca6920 feb553')+grad('mouth','241216 4c2125')+grad('tongue','d65964 ff9890')+'<radialGradient id="shadow"><stop stop-color="#9b5633"/><stop offset="1" stop-color="#934020" stop-opacity="0"/></radialGradient>'+grad('bg','fff9ed fff1e1 f9e3d1',true,'48%','38%','82%')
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
const pads=()=>p('M-57 16 C-58 -1 -46 -12 -23 -9 C-1 -4 8 -27 37 -14 C66 -2 63 32 44 48 C29 58 17 78 -7 75 C-28 73 -31 55 -44 47 Q-59 34 -57 16Z','@paw',dark,7)+
p('M3 12 C13 0 29 13 32 25 Q39 40 22 42 C12 42 7 54 -4 50 Q-23 39 -9 25Z','@toe',dark,4)+[[-40,18,-30],[-20,6,-20],[6,-1,-6],[32,-4,-22]].map(([x,y,r])=>g(R(r,x,y),e(x,y,12,18,'@toe',dark,4)+q('M'+(x-7)+' '+(y-4)+'q1 -15 13 -9 q-8 1 -13 9','#ba9784',.7))).join('')
const sole=pads()
function rear(near,a,b,k,roll){
 const knee=near?[962,665]:[1007,369],h=near?[1110,663]:[1248,388],hip=near?[985,752]:[1050,484]
 const [x,y]=turn(h,knee,a)
 const H=(i,j)=>turn([x+i,y+j],[x,y],b)
 const P=(i,j)=>H(i,j-183)
 const [X,Y]=P(0,0)
 let thigh=near?`M872 855C768 772 860 ${y-98} 960 ${y-84} Q1021 ${y-78} ${H(-17,-19)}`:`M902 476C822 284 994 171 1097 273 Q1131 ${y-31} ${H(-24,7)}`
 let exit=near?`Q${x-7} ${y+42} 1051 ${y+75} Q999 853 941 850`:`C${x-77} ${y+43} 1102 377 1017 486`
 let foot=`C${H(-34,-49)} ${P(-54,86)} ${P(-52,3)} C${P(-47,-49)} ${P(55,-52)} ${P(55,3)} Q${P(48,92)} ${H(54,2)} C${H(51,46)} ${x+24} ${y+51} ${x-6} ${y+48}`
 let shin=thigh+foot+exit
 let leg=near?p('M865 856C770 798 819 664 890 635Q1030 530 1174 666C1306 834 984 932 865 856Z','@fur',dark,9):p('M913 458C854 307 984 200 1095 303Q1080 380 1006 462Z','@fur')
 if(near)shin=`M854 735 C881 650 951 ${y-78} ${H(-55,-4)} Q${H(-64,-66)} ${P(-52,16)} C${P(-53,-44)} ${P(53,-52)} ${P(57,2)} Q${P(53,100)} ${H(47,-11)} C${H(49,28)} ${x+36} ${y+33} ${x-10} ${y+47} C${x-92} ${y+69} 995 814 916 831`
 leg+=p(shin,near?'@fur':'@paw',dark,8)
 if(near){
 leg+=q(`M848 754 Q854 634 958 ${y-20} Q887 ${y+4} 848 754Z`,'#72636e',.45)+q(`M858 771 Q904 865 1048 ${y+72} Q981 852 888 852Z`,'#211b20')+p(`M${H(-46,-81)} Q${H(-54,-45)} ${H(-50,-34)}`,none,'#201a20',8)
 }else leg+=q('M887 375Q919 222 1057 268Q945 248 887 375Z','#766873',.45)
 leg+=g(T(X,Y)+R(b),q('M-37 64Q-10 108 37 69Q4 122 -37 64Z',black,.29)+q('M-40 34 Q-39 82 -24 100 Q-26 80 -28 35Z','#6e6269',.48)+g(R(k*.43)+S(1.03,1.04),sole))
 const sway=near?T(-22*roll,-23+63*roll):T(20+13*roll,49+34*roll)
 const lean=near?9*roll:6*roll
 return g(sway+pin(...hip,lean,1+(near?.042:-.04)*roll,1+(near?-.035:.052)*roll),leg)
}
// Follow the pelvis with a chain of fixed-length sections.
// The delayed turn travels towards the tip while each cross-section keeps its thickness.
function tail(u,roll) {
 const n=48, length=448, step=length/n, spine=[]
 let x=1074-19*roll,y=706+35*roll
 const phase=8*u+.26*sin(2*u-.37)+.17*sin(3*u)-.42
 const tangent=t=>{
  const phaseHere=phase-.96*t-.36*t*t
  const swing=(.94+.06*sin(2*u))*(.364+.255*t)
  return .037-.28*t+-.045*roll+swing*sin(phaseHere)
 }
 for(let i=0;i<=n;i++){
   const t=i/n,angle=tangent(t)
   const radius=60-14*t-24*t*t
   spine.push({x,y,nx:-sin(angle),ny:cos(angle),radius})
   if(i<n){const a=tangent(t+.5/n);x+=step*cos(a);y+=step*sin(a)}
 }
 const at=(i,k,forward=0)=>{
  const {x,y,nx,ny,radius}=spine[i]
  return [x+radius*(nx*k+ny*forward),y+radius*(ny*k-nx*forward)]
 }
 const strip=(lo,hi,offset)=>Array.from({length:abs(hi-lo)+1},(_,j)=>{
   const i=lo+j*Math.sign(hi-lo)
   return at(i,offset(i/n)).map(v=>v.toFixed(2)).join(' ')
 }).join(' L')
 const end=spine[n],a=tangent(1)
 const edge='M'+strip(0,n,()=>-1)+' C'+at(n,-1,1.51)+' '+at(n,1,1.51)+' '+at(n,1)+' L'+strip(n-1,0,()=>1)+'Z'
 const upper='M'+strip(2,n-2,t=>-.88+.19*t)+' L'+strip(n-2,2,t=>-.88+.19*t+.37*sin(PI*(n*t-2)/(n-4)))+'Z'
 const lower='M'+strip(0,n,()=>.94)+' L'+strip(n,0,t=>.94-.64*sin(PI*t))+'Z'
 let shade=''
 for(let i=9;i<=n;i+=3){
   const v=spine[i]
   shade+=shadow(v.x,844+.48*(v.y-717),v.radius+57,41,.1)
 }
 const distance=spine.slice(1).reduce((sum,s,i)=>sum+hypot(s.x-spine[i].x,s.y-spine[i].y),0)
 if(abs(distance-length)>1e-6 || end.x>1560 || end.y>935)throw Error('Tail check failed')
 return shade+p(edge,'#352e35',dark,9)+q(upper,'#645865',.55)+q(lower,'#1b161a',.57)
}
function eye(x,y,ang,size,blink,gaze,flip=1){
 const id=flip===-1?'eye-far':'eye-near' // the same name wherever his head goes
 const shape='M-31 21 Q-36 -33 -6 -32Q19 -34 36 1Q10 22 -31 21Z'
 let contents=q(shape,'#ffe7d4')+g(T(gaze,0),e(10,-11,22,27,'@eye','#321b16',3)+e(9,-15,15,20,'#251210')+e(3,-23,6,6,'#fff9e8')+e(19,-12,2.6,2.6,'#ffe5bb'))
 return g(T(x,y)+R(ang)+S(size*flip,size),
 q('M-44 31Q-52 -52 -3 -45 Q33 -44 42 2 Q17 -17 -44 31Z','#1f181d',.62)+
 (flip===-1?'':q('M-58 -17 C-70 -63 -20 -97 21 -65 Q-36 -77 -58 -17Z','#a18471',.79))+
 g(T(0,9*blink)+S(1,1-blink*.99),'<clipPath id="'+id+'">'+q(shape,'#fff')+'</clipPath><g clip-path="url(#'+id+')">'+contents+'</g>'+p(shape,none,black,5))+
 p('M-33 '+(21-14*blink)+'Q-36 '+(-33+29*blink)+' -6 '+(-32+27*blink)+' Q19 '+(-34+28*blink)+' 37 '+(1+6*blink),none,black,8))
}
const nose=g(R(-42,374,388),p('M328 368 C330 337 417 342 425 372 Q428 401 386 421 Q368 432 344 410 Q323 388 328 368Z','@nose',black,7)+
 q('M338 365Q353 345 402 358Q396 368 338 365Z','#c0a89d',.78)+q('M329 382 Q343 394 347 378C362 363 370 393 352 397 Q337 401 329 382Z M422 380Q412 391 409 378C397 364 388 387 400 394 Q417 398 422 380Z',black)+p('M378 424L377 390',none,'#241719',4))
const grin=p('M275 522Q348 493 419 432 L516 480 Q506 554 432 578Q338 593 275 544Z','@mouth',black,8)+
p('M335 559 Q375 503 481 517Q440 585 335 559Z','@tongue','#492326',4)+
q('M349 553Q358 540 367 552Q365 569 349 553 M394 526Q422 504 435 521T449 537 Q428 548 420 536 Q401 542 394 526 M381 543Q397 536 398 548 Q391 564 380 552Z','#863b46')+
p('M451 558 Q422 569 428 539 Q442 539 451 558Z M463 508L485 504L478 524Z','#ffe9c6','#2d1d19',4)
function face(b,gaze,r){
 return p('M142 636C36 458 192 273 340 369 C410 398 576 431 493 589 Q449 662 374 681 C250 791 150 738 142 636Z','@silk',dark,10)+
 q('M118 524Q142 368 253 349 Q143 383 118 524Z','#8a7880',.43)+
 q('M199 627Q291 736 427 629Q288 775 199 627Z','#161015',.56)+
 p('M278 548C328 605 459 606 497 493 Q525 488 504 542Q487 626 349 634Q278 628 278 548Z','@paw',dark,5)+grin+
 eye(298+3*r,390+4*r,24,.82,b,gaze,-1)+eye(238+9*r,483+7*r,-34,1.05,b,gaze)+
 q('M214 543Q271 458 313 417Q383 337 418 381Q455 407 405 476Q365 544 299 541 Q247 538 224 600Z','@fur')+
 q('M233 527 Q286 466 331 454 Q261 498 233 527Z','#61545d',.54)+
 p('M407 452L421 462Q440 454 445 429L429 410Z','#ffedcf',dark,4)+
 p('M307 455 C310 395 365 335 399 363 Q420 381 421 424Q408 496 356 521 Q330 535 291 535 Q309 513 319 519Q286 505 282 555 Q322 595 385 583 Q485 564 499 502',none,black,8)+
 q('M290 480Q294 435 343 392L333 414Z','#685963',.35)+nose+
 q('M255 530Q221 568 270 588Q237 559 255 530Z','#5d5159',.48)+
 [[382,460],[364,469],[366,451]].map(([x,y])=>e(x,y,3,3,dark)).join('')
}
// His pig's own colors, for a drawing that shows it without the wrestle.
export const paints=(...ids)=>ids.map(id=>defs.match(new RegExp(`<(\\w+) id="${id}".*?</\\1>`))[0]).join('');
export function pig(w,placement=T(417,466)+R(-27)){
 const edge='#491728'
 const body='M10 -35 C43 -43 44 -96 127 -110 Q250 -150 387 -125 C493 -107 523 -12 484 65 Q463 109 409 116 C290 127 248 108 162 95 Q76 85 47 55 L12 46Z'
 let print=''
 for(let i=0;i<5;i++)for(let j=0;j<6;j++){
  const x=164+j*53+(i%2)*24,y=-93+43*i+.00062*(x-311)**2*(2-i)/2
  if(i===4&&x<224)continue
  print+=e(x,y,j===5?5.2:8,(i===0||i===4)?5:8,'#ffebd7')
 }
 const curl=`M475 -64 C526 -100 ${546+9*w} ${-68-9*w} ${529+7*w} ${-44-13*w} Q${516+4*w} ${-32-10*w} 507 -50`
 return g(placement,
 p(curl,none,edge,17)+p(curl,none,'#9d384c',6)+p(body,'@pink',edge,9)+
 q('M25 31Q106 81 182 73 C316 94 450 124 494 -23 Q496 105 402 112 Q322 126 163 91Q82 82 25 31Z','#b93951',.48)+
 p('M141 -94 Q326 -138 421 -98Q456 -86 477 -47',none,edge,8)+print+
 p('M110 73Q102 136 138 138Q178 145 177 84 M382 99Q379 164 419 158Q456 160 449 94','@rose',edge,8)+
 q('M395 148 Q439 151 449 112 Q449 173 395 148 M116 117 Q155 143 174 96 Q164 161 116 117','#b64053',.42)+
 g(R(7*w,144,-100),p('M94 -98Q92 -128 130 -123 Q206 -107 190 -86 Q166 -36 149 -42 Q125 -47 94 -98Z','@rose',edge,8)+q('M104 -91Q146 -29 185 -88Q151 -10 104 -91Z','#b3384b',.44))+
 e(72,-45,11,12,'#2b121a')+e(74,-49,3,3,'#ffeace')+
 q('M28 14L74 5L42 19L75 35L30 31','#bd4458',.7)+
 p('M-42 10C-46 -26 -20 -37 6 -36Q46 -36 48 7C53 48 36 59 2 61Q-42 65 -42 10Z','@rose',edge,8)+
 e(1,10,6,10,'#551225')+e(28,8,6,10,'#551225')+
 e(267,56,76,53,'#9f3449',none,1,.22))
}
const paw=p('M-48 45Q-75 -6 -48 -35Q-35 -53 -14 -48Q10 -69 30 -47Q53 -46 59 -25Q74 -2 50 39Q39 54 38 66Q-7 93 -48 45Z','@silk',dark,8)+q('M-28 0Q-26 -31 -3 -50Q-28 -50 -28 0 M13 -6 Q34 -42 45 -37Q23 -53 13 -6Z','#1a1419')+q('M-55 1Q-51 -43 -24 -42 Q-46 -30 -55 1Z M-18 -21Q-1 -54 22 -43Q8 -44 -18 -21Z','#776a71',.48)
function arm(x,y,r,s){
 const ex=704+52*r,ey=655+5*r
 let a=atan2(x-ex,ey-y)/deg*.54
 let P=(i,j)=>turn([x+i,y+j],[x,y],a)
 let d=`M426 734 Q479 ${ey-71} ${ex-91} ${ey-66} C${ex-36} ${ey-83} ${P(-60,66)} ${P(-62,29)} Q${P(-89,-27)} ${P(-45,-45)} Q${P(-35,-54)} ${P(-14,-48)} Q${P(8,-71)} ${P(30,-47)} Q${P(59,-46)} ${P(63,-18)} Q${P(69,0)} ${P(55,38)} C${P(44,86)} ${ex+119} ${ey-92} ${ex+70} ${ey+10} C${ex+39} ${ey+70} 694 698 627 775 Q501 890 426 734Z`
 return p(d,'@fur',dark,8)+
 q(`M465 745 Q491 ${ey-26} ${ex-81} ${ey-42} Q${ex-36} ${ey-48} ${P(-54,47)} Q${ex+3} ${ey-43} ${ex-60} ${ey-18} Q530 681 465 745Z`,'#72626f',.39)+
 q('M436 734Q514 860 652 738Q534 888 436 734Z','#30282e')+
 g(T(x,y)+R(a),q('M-33 1Q-37 -32 -7 -50Q-36 -41 -33 1 M12 -6 Q32 -44 45 -37Q23 -50 12 -6Z','#181419')+q('M-63 1Q-67 -33 -31 -41 Q-51 -29 -63 1Z M-18 -21Q-1 -54 22 -43Q8 -44 -18 -21Z','#897b80',.66))
}
// The sternum leads the pelvis by a few frames. As the back rolls on the
// ground the near shoulder and hip lift, then settle with a moving shadow.
function trunk(c,waist,h){
 const rib=412+31*c+14*c*c, tuck=470+15*waist+6*h*h
 const back=857+23*waist-7*c*c
 const x=993-20*h
 const line=`M${229+33*c} ${651+29*c}
 C${246+38*c} ${441+28*c} ${452+29*c} ${rib-25} ${590+14*c} ${rib}
 C715 ${rib+3} 786 ${tuck+12} ${x-47} ${tuck-12}
 C${x+119} ${tuck-29} ${x+175} ${535+12*h} ${x+174} ${665+23*h}
 C${x+174} ${840+12*h} ${x+29} ${839+28*h} 818 ${back-9}
 Q619 ${back+17} ${476+18*c} ${back-10+7*c}
 Q${283+29*c} ${back-56} ${229+33*c} ${651+29*c}Z`
 const hi=`M466 ${rib+65+36*c}
 Q534 ${rib+77+32*c} 644 ${rib+41+26*waist}
 C749 ${tuck+79*waist+22} 880 ${tuck+53*waist+21} 1099 ${tuck+39+25*h}
 Q924 ${tuck+45*waist+54} 813 ${tuck+47+41*waist}
 C682 ${rib+82+53*waist} 515 ${rib+128+37*c} 466 ${rib+65+36*c}Z`
 const low=`M262 ${722+45*c}C422 ${867+27*c} 612 ${853+51*waist} 989 ${744+50*h} L961 934L364 925Z`
 return p(line,'@chest',dark,10)+'<clipPath id="body">'+q(line,'#fff')+'</clipPath><g clip-path="url(#body)">'+q(hi,'#71626c',.36)+q(low,'#151215',.49)+'</g>'
}
export function play(f,transparent=false){
 let t=f/180, u=t*PI*2
 let drive=0.74+0.26*cos(u*2-1.6), a=5*u+.35*sin(u*2)-.29, r=sin(a)*drive, l=cos(a)*drive, lag=sin(a-.82)*drive, k=sin(u*7+.3), m=cos(u*7-.4), v=sin(u*9),b=0
 for(let i of [18,19,74,76,135])b=max(b,Math.exp(-(((f-i)/2.5)**2)))
 const c=(.88+.12*cos(2*u-1.6))*sin(a-.18), waist=.94*sin(a-.43)*(.85+.15*cos(2*u-1.6)), hip=.93*sin(a-.68)*(.86+.14*cos(2*u-1.6))
 const H=[290,586],bite=[417,466],shift=[35*r+9*l+15*c,9*r-12*l+29*c],rot=11*r+2*sin(2*a)
 const tilt=6.5*lag+3*k, sx=.891+.024*v,sy=.922-.033*v
 let hx=T(...shift)+R(rot,...H)
 const Toy=R(tilt,...bite)+pin(...bite,0,sx,sy)
 const attach=pos=>move(turn(turn(pos,bite,tilt,sx,sy),H,rot),shift)
 const [px,py]=attach([687-10*l,403+13*lag])
 const [fx,fy]=attach([649+15*lag,226])
 const [ax,ay]=move(turn([147,563],H,rot),shift)
 const tx=97+18*c+5*r,ty=763+9*l+24*c
 let ear=`M${ax+32} ${ay-23} C${ax-62} ${ay-20} ${tx+20} ${ty-135} ${tx-6} ${ty-74} Q${tx-50} ${ty+21} ${tx+48} ${ty} Q${tx+152} ${ty-15} ${ax+53} ${ay+41}`
 let out=shadow(763,821+20*waist,748,103)+shadow(164+19*c,ty-1,142,38)+shadow(604+21*c,847+25*c,375,52,.48)+shadow(994-21*hip,843+51*hip,236,56,.42+.12*hip)
 out+=tail(u,hip)
 out+=rear(false,9*k+6*hip, -12+19*m+8*hip, -9*k,hip)
 out+=trunk(c,waist,hip)
 out+=rear(true,-10*k+9*hip,-40+19*m-5*hip,8*m,hip)
 out+=p(`M${529+28*c} ${520+38*c} Q${fx-125} ${fy+105} ${fx-73} ${fy-42} Q${fx-23} ${fy-101} ${fx+30} ${fy} Q570 337 ${529+28*c} ${520+38*c}Z`,'@warm')
 out+=g(hx,p('M199 632Q203 772 325 799 Q435 819 540 600 Q608 458 405 432Z','@fur')+
 p('M274 742 Q373 806 526 504 Q482 699 379 777 Q307 831 274 742Z','@rim',black,8))
 out+=p(ear,'@ear',dark,10)+q(`M${ax} ${ay+29} Q${tx+37} ${ty-114} ${tx+5} ${ty-58} Q${tx-23} ${ty+20} ${tx+77} ${ty-25} Q${tx-13} ${ty-10} ${tx+32} ${ty-73}Z`,'#71636e',.43)
 out+=g(hx,face(b,3*sin(2*u),r))
 out+=g(hx+Toy,pig(l))
 out+=g(hx,q('M383 503 Q430 450 415 379L377 411Z','#241f24')+
 p('M383 503Q421 456 421 422L413 400',none,black,7)+p('M413 450 L424 424Q451 448 423 445L413 455Z','#ffebcf',dark,4)+nose)
 out+=g(T(fx,fy)+R(142+rot+tilt)+S(1.13,.86),paw)
 const dx=32*c,dy=-17+56*c
 out+=g(T(dx,dy),arm(px-dx,py-dy,r,lag))
 return '<svg xmlns="http://www.w3.org/2000/svg" data-drawing="percy/wrestle" width="1600" height="1000" viewBox="-64 -60 1664 1040" stroke-linecap="round" stroke-linejoin="round"><defs>'+defs+'</defs>'+(transparent?'':'<rect x="-64" y="-60" width="1664" height="1040" fill="url(#bg)"/>')+out+'</svg>'
}
