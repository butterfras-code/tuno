// Trooper asleep in a tight curl, built from the bones out. Ground is y=0. Hips at the left, shoulders at the right, back over the top.
// Hind leg, as in the sitting drawing: the haunch ends in a knee you can see, the shin is folded away under it, and the foot comes out below.
// Foreleg: shoulder, upper arm down to the elbow at the right, forearm flat along the bed, wrist, paw under his cheek.
// Lengths are the sitting figure's own, so every leg here is the leg he sits on. The head is drawn at the same scale.
import {head,ink as l,P,C} from './figure.js';import {limb} from '../uno/story/trot.js';import {curve} from '../uno/story/tail.js';
const INK='#2a1512',O=(d,w=14)=>P(d,INK,`stroke="${INK}" stroke-width="${w}"`),c=(p,shut=true)=>curve(p,shut),L=(p,w,col)=>l(curve(p),w,col),J=p=>'M'+p.map(q=>q.join(' ')).join('L')+'Z';
export function napping({breath=0,look={},twitch=0,paw=0,nose=0,uid='nap-'}={}){
  const b=breath*8,clip=(id,d,x)=>`<clipPath id="trooper-${uid}${id}"><path d="${d}"/></clipPath><g clip-path="url(#trooper-${uid}${id})">${x}</g>`;
  // silhouette: rump, hip, loin, ribs, shoulder blade, point of shoulder, upper arm, then the hard corner of the elbow
  const body=c([[60,-10],[26,-8],[14,-26],[12,-56],[0,-88],[-14,-130],[-20,-190],[-8,-254],[28,-318],[84,-366-b*.3],[146,-394-b*.7],[222,-398-b],[296,-402-b],[384,-420-b],[470,-428-b],[544,-408-b*.7],[600,-358-b*.4],[634,-286],[648,-212],[656,-150],[674,-98],[682,-62],[668,-28],[630,-10],[560,-10],[420,-22],[250,-26],[180,-20]]);
  // haunch: hip at the top, a flat front edge down to the knee, then back underneath to the heel
  const haunch=c([[-60,-60],[-80,-240],[0,-420],[160,-440],[232,-398],[272,-346],[294,-286],[290,-226],[268,-172],[246,-132],[222,-100],[186,-77],[140,-63],[84,-54],[30,-50]]);
  const tail=limb([[10,-160],[-36,-104],[-88,-62],[-142,-38],[-198,-32]],[21,21,17,13,6]);
  // hind foot: heel bone at the back, lean instep, then the paw and its toes
  const hind=c([[24,-62],[70,-60],[116,-56],[152,-60],[180,-72],[208,-71],[231,-58],[238,-44],[232,-36],[248,-28],[250,-12],[236,-3],[222,-8],[210,3],[188,4],[178,-5],[156,2],[138,-3],[120,-10],[78,-11],[36,-8],[8,-8],[-8,-20],[-9,-38],[4,-52]]);
  const hindF=c([[180,-92],[220,-95],[250,-88],[270,-74],[274,-62],[267,-55],[277,-46],[272,-33],[250,-28],[200,-34]]);
  // foreleg: elbow, forearm muscle, the dip above the wrist, wrist bone, knuckles, four toes
  const fore=c([[650,-116],[612,-92],[570,-82],[524,-76],[480,-68],[448,-59],[424,-62],[402,-76],[376,-79],[352,-69],[338,-55],[340,-45],[322,-39],[314,-23],[324,-10],[340,-13],[344,2],[364,6],[380,-3],[394,3],[414,0],[428,-11],[454,-13],[500,-10],[560,-6],[620,-4],[668,-6],[694,-22],[700,-44],[688,-72],[672,-104]]);
  const foreF=c([[440,-108],[384,-102],[350,-104],[322,-98],[304,-85],[303,-74],[292,-66],[290,-52],[304,-42],[340,-38],[440,-38]]);
  const at=[412,-190-2*breath+nose];
  return `<g stroke-linejoin="round" stroke-linecap="round">`+
    `<g transform="translate(-50 968) scale(1.13)">`+
    // tail, lying where it fell
    O(tail.d)+P(tail.d,C.coat)+clip('tail',tail.d,P(c([[40,-120],[-20,-74],[-80,-38],[-140,-20],[-210,-20],[-200,10],[40,10]]),C.shade)+P(J([[-132,-70],[-126,-46],[-138,-38],[-128,-26],[-140,-4],[-230,0],[-230,-70]]),C.white))+
    // body
    O(body)+P(body,C.coat)+clip('body',body,
      P(c([[-30,-240],[10,-320],[70,-384],[150,-420],[300,-430],[480,-450],[570,-420],[628,-330],[604,-322],[556,-366],[470,-388],[384,-380],[300,-360],[228,-372],[150,-364],[86,-318],[42,-250],[14,-190],[-10,-190]]),C.lit)+
      // the hollow of his flank, in front of the haunch
      P(c([[246,-404],[284,-364],[306,-310],[310,-240],[380,-250],[420,-330],[372,-372],[310,-392]]),C.shade)+
      P(c([[618,-330],[634,-250],[628,-190],[612,-140],[632,-100],[720,-60],[720,-240],[660,-340]]),C.shade)+
      P(c([[180,-60],[240,-130],[290,-200],[420,-170],[560,-150],[612,-118],[530,-60],[400,0],[180,0]]),C.deep))+
    // far hind toes, a step behind the near ones
    O(hindF,11)+P(hindF,C.whiteShade)+L([[267,-55],[254,-56],[242,-62]],[6,4,1])+
    // near hind foot. No line across the heel: it is the end of the shin
    O(hind)+P(hind,C.coat)+clip('hind',hind,P(c([[-30,-100],[60,-100],[150,-90],[150,-46],[90,-28],[250,-28],[250,20],[-30,20]]),C.shade)+
      P(J([[140,-90],[146,-62],[160,-48],[148,-36],[158,-24],[148,-13],[154,16],[270,16],[270,-90]]),C.white)+P(c([[140,-14],[180,-14],[214,-22],[238,-30],[256,-10],[240,20],[140,20]]),C.whiteShade))+
      L([[232,-36],[214,-38],[196,-48]],[7,4,1])+L([[222,-8],[208,-19],[192,-29]],[7,4,1])+L([[178,-5],[170,-15],[164,-25]],[7,5,1])+
    // haunch, lying over the shin and the top of the foot
    clip('hb',body,P(haunch,C.coat)+clip('hau',haunch,P(c([[-40,-240],[10,-330],[70,-392],[150,-430],[240,-420],[228,-376],[150,-364],[86,-316],[42,-250],[14,-184],[-24,-184]]),C.lit)+
      P(c([[300,-300],[262,-250],[214,-196],[150,-152],[70,-122],[-30,-112],[-40,-50],[160,-50],[300,-120],[330,-220]]),C.shade)))+
    L([[232,-398],[272,-346],[294,-286],[290,-226],[268,-172],[246,-132],[222,-100],[186,-77],[140,-63],[84,-54],[36,-50],[8,-54]],[1,7,9,8,8,9,10,9,8,8,8,5])+
    // the fold behind the knee
    L([[30,-72],[66,-82],[100,-98],[126,-120]],[1,6,5,1],C.deep)+
    // far paw, under his chin
    O(foreF)+P(foreF,C.whiteShade)+L([[303,-75],[318,-74],[334,-80]],[7,5,1])+
    // near foreleg. The elbow end stays open: it is the end of his upper arm
    O(fore)+P(fore,C.coat)+clip('fore',fore,
      P(c([[720,-60],[660,-40],[590,-36],[510,-36],[450,-34],[416,-28],[416,20],[720,20]]),C.shade)+P(c([[610,-90],[560,-80],[520,-74],[474,-64],[486,-54],[540,-58],[590,-64],[616,-76]]),C.lit)+
      P(J([[460,-90],[448,-66],[434,-56],[444,-42],[430,-32],[440,-18],[432,12],[300,12],[300,-90]]),C.white)+P(c([[438,-18],[404,-16],[366,-14],[336,-26],[318,-34],[300,-10],[320,20],[438,20]]),C.whiteShade))+
      L([[340,-44],[358,-46],[376,-56]],[7,4,1])+L([[340,-12],[354,-24],[370,-34]],[7,4,1])+L([[380,-3],[388,-16],[396,-26]],[7,5,1])+
      // wrist bone
      L([[424,-62],[432,-52],[430,-42]],[1,4,1],C.whiteShade)+
      // elbow: upper arm comes down behind his ear and turns the corner into the forearm
      P(J([[606,-90],[622,-160],[650,-160],[656,-150],[673,-100],[686,-70],[660,-50],[624,-62]]),C.shade)+
      L([[566,-83],[590,-87],[608,-96],[620,-114],[624,-150]],[6,8,9,7,1])+L([[652,-22],[672,-34],[678,-56]],[1,5,1],C.deep)+
    // collar: tight behind his ears, tucked into the shoulder
    (d=>O(d,11)+P(d,'#3b221c')+clip('band',d,P(c([[430,-350],[510,-338],[574,-276],[600,-196],[596,-120],[610,-120],[616,-196],[588,-286],[520,-352],[440,-366]]),'#5a382b')))(c([[420,-340],[440,-364],[506,-356],[574,-306],[612,-230],[618,-150],[600,-108],[576,-116],[588,-180],[572,-250],[530,-306],[470,-330]]))+
    `<g transform="translate(${at[0]} ${at[1].toFixed(1)}) rotate(42)">${head({look:{asleep:true,...look,earN:-24+(look.earN||0)+twitch*14,earF:-6+(look.earF||0)},uid,face:{}})}</g></g></g>`;}

// His bed. The bolster is deep enough for him to sit on it as well.
export function bed(opacity=1){
  const cushion='M-292 832C-296 744-266 680-196 670L790 662C874 662 916 710 924 798L938 1018C938 1074 908 1104 848 1108L-208 1116C-274 1116-302 1086-298 1030Z',top='M-292 832C-296 744-266 680-196 670L790 662C874 662 916 710 924 798L934 952C930 1000 900 1020 848 1022L-208 1030C-266 1030-296 1008-298 962Z';
  return `<g opacity="${opacity}" stroke-linejoin="round" stroke-linecap="round">`+`<ellipse cx="318" cy="1114" rx="600" ry="24" fill="#5b3a33" opacity=".17"/>`+O(cushion,15)+P(cushion,'#5d6b80')+P(top,'#8d9bb0')+`<clipPath id="trooper-bed"><path d="${top}"/></clipPath><g clip-path="url(#trooper-bed)">${P('M-300 640L960 640L960 760C700 716 100 716-300 822Z','#a3b0c3')}<ellipse cx="318" cy="940" rx="480" ry="62" fill="#6f7d93"/></g>`+
      l('M-298 962C-296 1008-266 1030-208 1030L848 1022C900 1020 930 1000 934 952',[4,9,9,4],'#e6ebf2')+l('M-299 973C-296 1020-264 1042-208 1042L848 1034C904 1032 932 1010 936 963',[3,6,6,3],INK)+'</g>';}
