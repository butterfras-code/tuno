import config from './config.js';
import {directions,decorate} from './directions.js';
config.themes.push(...directions);
const $ = id => document.getElementById(id);
const node = (tag, props={}) => Object.assign(document.createElement(tag), props);
const routes = {home:'/',arcade:'/arcade/',notes:'/notes/',range:'/notes/'};
const profiles = [...config.viewportProfiles,{id:'desktop',viewport:{width:1440,height:900}}];
const key = 'tuno-studio-v1';
const frames = [...document.querySelectorAll('iframe')];
const choices = ['screen','device','theme','base'];
const dialog = document.querySelector('dialog');
const status = message => $('status').textContent = message;
$('revision').textContent = config.revision.slice(0,7);
for (const {id,viewport:v} of profiles) {
  const label = id.replaceAll('-',' ').replace(/^./,s=>s.toUpperCase());
  $('device').add(new Option(label+' · '+v.width+' × '+v.height,id));
}
$('device').value='chromebook';
for (const id of ['base','theme']) for (const t of config.themes)
  $(id).add(new Option(t.id==='default'?'Original':t.label,t.id));

const colors = ['canvas','surface','accent','tint','ink','muted','teal','line'];
const fonts = {Nunito:"'Nunito', system-ui, sans-serif", 'Nunito Sans':"'Nunito Sans', system-ui, sans-serif",System:'system-ui',Serif:'Georgia, serif'};
const groups = {
  Palette:colors.map(c=>['--color-'+c,c[0].toUpperCase()+c.slice(1),'color']),
  Corners:[['--radius-surface','Surface',0,60,32],['--radius-card','Card',0,50,20],['--radius-control','Control',0,32,16]],
  Typography:[['--font-heading','Heading','font',0,'Nunito'],['--font-body','Body','font',0,'Nunito Sans']],
  'Launcher layout':[['--studio-gap','Card gap',4,44,24],['--studio-depth','Shadow',0,40,0]]
};
const fields = groups.Palette.concat(groups.Corners,groups.Typography,groups['Launcher layout']);
let variants = {}, split=false;
const changes = () => variants[$('theme').value] ??= {};
function snapshot(){
  return {version:1,revision:config.revision,...Object.fromEntries(choices.map(k=>[k,$(k).value])),split,changes:changes()};
}
function valid(field,value){
  const [,,type,max]=field;
  if(type==='font') return typeof value==='string' && Object.hasOwn(fonts,value);
  if(type==='color') return typeof value==='string' && /^#[a-f0-9]{6}$/i.test(value);
  return Number.isInteger(value) && value>=type && value<=max;
}
function restore(data){
  if(data?.version!==1 || typeof data.split!=='boolean' || !data.changes || typeof data.changes!=='object' || Array.isArray(data.changes)
    || choices.some(k=>![...$(k).options].some(o=>o.value===data[k]))
    || Object.entries(data.changes).some(([k,v])=>!fields.some(f=>f[0]===k && valid(f,v)))) throw Error('Invalid variation');
  choices.forEach(k=>$(k).value=data[k]);
  split=data.split;
  variants[data.theme]={...data.changes};
  load();
}
function resize(){
  const {width:w,height:h}=profiles.find(p=>p.id===$('device').value).viewport;
  const canvas=$('canvas');
  canvas.classList.toggle('wide',w>h);
  const style=getComputedStyle(canvas);
  const vertical=style.flexDirection==='column';
  const gap=split?parseFloat(style.gap):0;
  const width=(canvas.clientWidth-2*parseFloat(style.paddingLeft)-(vertical?0:gap))/(split&&!vertical?2:1);
  const height=(canvas.clientHeight-2*parseFloat(style.paddingTop)-(vertical?gap:0))/(split&&vertical?2:1)-40;
  const scale=Math.max(.01,Math.min(1,width/w,height/h));
  for(const frame of frames){
    Object.assign(frame.style,{width:w+'px',height:h+'px',transform:'scale('+scale+')'});
    Object.assign(frame.parentElement.style,{width:w*scale+'px',height:h*scale+'px'});
    frame.closest('article').style.width=w*scale+'px';
  }
  $('size').textContent=w+' × '+h+' · '+Math.round(scale*100)+'%';
}
new ResizeObserver(resize).observe($('canvas'));
function apply(){
  const doc=frames[1].contentDocument;
  if(!doc) return;
  let style=doc.getElementById(key);
  if(!style){style=node('style',{id:key});doc.head.append(style)}
  const css=[];
  for(const [token,value] of Object.entries(changes())){
    if(token==='--studio-gap'){
      if(doc.documentElement.dataset.direction)css.push('html:root{--studio-gap:'+value+'px}');
      else css.push('.launcher-cards {gap:'+value+'px} @media(min-width:701px){.launcher-cards{grid-template-columns:repeat(auto-fit,calc((100% - '+value+'px)/2))}} @media(min-width:981px){.launcher-cards{grid-template-columns:repeat(auto-fit,calc((100% - '+3*value+'px)/4))}}');
    }else if(token==='--studio-depth'){
      css.push('html .launcher-cards .launcher-card{box-shadow:0 8px 22px rgb(20 20 30 / '+value+'%)}');
    }else{
      const v=token.startsWith('--font')?fonts[value]:typeof value==='number'?value+'px':value;
      css.push('html:root{'+token+':'+v+' !important}');
    }
  }
  style.textContent=css.join('\n');
  const n=css.length;
  status(n?n+' edit'+(n===1?'':'s')+' · Live preview':'No edits');
  $('reset').disabled=!n;
}
function editor(doc){
  if(!doc?.documentElement || !doc.defaultView || doc.readyState==="loading")return;
  doc.getElementById(key)?.remove();
  const computed=doc.defaultView.getComputedStyle(doc.documentElement);
  const open=[...$('editor').children].filter(d=>d.open).map(d=>d.firstChild.textContent);
  const first=!$('editor').children.length;
  $('editor').replaceChildren();
  for(const [group,items] of Object.entries(groups)){
    const panel=node('details',{open:first?['Palette','Corners'].includes(group):open.includes(group)});
    panel.append(node('summary',{textContent:group}));
    if(group==='Launcher layout' && ['range','notes'].includes($('screen').value)) continue;
    for(const f of items){
      const [token,label,type,max,initial]=f;
      const original=type==='color'?computed.getPropertyValue(token).trim()
        :token.startsWith('--radius')?parseInt(computed.getPropertyValue(token))
        :token==='--studio-gap' && doc.documentElement.dataset.direction?parseInt(computed.getPropertyValue('--studio-gap'))
        :token==='--studio-gap' && doc.defaultView.innerWidth<=700?16:initial;
      const row=node('div',{className:'row'});
      const input=type==='font'?node('select'):node('input',{type:type==='color'?'color':'range'});
      input.id=token;
      const undo=node('button',{className:'undo',textContent:'↶',title:'Reset '+label});
      row.append(node('label',{htmlFor:token,textContent:label,title:token}),input);
      let extra;
      if(type==='font') for(const name of Object.keys(fonts)) input.add(new Option(name));
      else if(type==='color'){
        extra=node('input',{type:'text',maxLength:7,ariaLabel:label+' hex'});
        extra.onchange=()=>{if(valid(f,extra.value))update(extra.value.toLowerCase());else sync()};
      }else{
        input.min=type;input.max=max;extra=node('output');
      }
      if(extra)row.append(extra);
      function sync(){
        input.value=changes()[token]??original;
        if(extra) extra.value=input.value+(type==='color'?'':token==='--studio-depth'?'%':'px');
        undo.disabled=!(token in changes());
      }
      function update(v){
        if(v===original)delete changes()[token];else changes()[token]=v;
        sync();apply();
      }
      input.oninput=()=>update(typeof type==='number'?Number(input.value):input.value);
      undo.onclick=()=>update(original);
      sync();row.append(undo);panel.append(row);
    }
    $('editor').append(panel);
  }
  apply();
}
function showRange(doc){
  let tries=0;
  const poll=()=>{
    if(doc!==doc.defaultView?.document)return;
    const dialog=doc.querySelector('.range-picker-dialog[open]');
    if(dialog?.dataset.screen==='Custom')return;
    if(dialog) [...dialog.querySelectorAll('button')].find(b=>b.textContent.trim()==='Custom')?.click();
    else [...doc.querySelectorAll('.activity-setup-toolbar button')].find(b=>b.offsetWidth && /^Choose Notes/.test(b.ariaLabel||b.textContent.trim()))?.click();
    if(++tries<40)setTimeout(poll,100);else status('Open Choose Notes → Custom manually');
  };
  poll();
}
function show(i){
  const frame=frames[i],theme=$(i?'theme':'base').value;
  const route=routes[$('screen').value];
  frame.onload=async()=>{
    const doc=frame.contentDocument;
    if(!doc)return;
    const next=Object.keys(routes).find(k=>routes[k]===doc.location.pathname);
    if(next && doc.location.pathname!==route){
      $('screen').value=next;
      load();
      return;
    }
    if(next)await decorate(doc,theme);
    if(doc!==frame.contentDocument)return;
    // Keep the two frames independent of the shared Holiday preference.
    const toggle=doc.querySelector('.theme-toggle');
    if(toggle){toggle.disabled=true;toggle.title='Use the studio theme selector'}
    if(i)editor(doc);
    if($('screen').value==='range' && doc.location.pathname===route)showRange(doc);
  };
  frame.src=route+'?theme='+(directions.some(d=>d.id===theme)?'default':theme);
}
function compare(){
  $('reference').hidden=!split;
  $('canvas').classList.toggle('split',split);
  $('compare').setAttribute('aria-pressed',String(split));
  resize();
  if(split)show(0);
  else {frames[0].onload=null;frames[0].src='about:blank'}
}
function load(){compare();show(1)}
$('screen').onchange=$('reload').onclick=load;
$('theme').onchange=()=>show(1);
$('base').onchange=()=>show(0);
$('device').onchange=()=>{resize();editor(frames[1].contentDocument)};
$('compare').onclick=()=>{split=!split;compare()};
$('reset').onclick=()=>{variants[$('theme').value]={};editor(frames[1].contentDocument)};
$('export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));
  node('a',{download:'tuno-'+$('screen').value+'-'+$('theme').value+'.json',href:url}).click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  try{restore(JSON.parse(await $('file').files[0].text()))}catch{status('Invalid studio file')}
  $('file').value='';
};
$('copy').onclick=async()=>{
  const link=location.href.split('#')[0]+'#'+encodeURIComponent(JSON.stringify(snapshot()));
  try{await navigator.clipboard.writeText(link);status('View link copied')}catch{prompt('Copy this view link',link)}
};
function saved(){return JSON.parse(localStorage.getItem(key)||'[]')}
function modal(save){
  $('heading').textContent=save?'Save variation':'Local variations';
  $('saving').hidden=!save;$('list').hidden=save;
  $('name').value='';
  dialog.returnValue='';
  if(!dialog.open)dialog.showModal();
  if(save){$('name').focus();return}
  $('list').replaceChildren();
  try{
    const entries=saved();
    if(!entries.length)$('list').textContent='No variations saved in this browser yet.';
    entries.forEach(({name,data},i)=>{
      const row=node('div',{className:'row'});
      const open=node('button',{type:'button',textContent:name,onclick:()=>{
        try{restore(data);dialog.close()}catch{status('Incompatible variation');dialog.close()}
      }});
      const remove=node('button',{type:'button',textContent:'Delete',onclick:()=>{
        if(confirm('Delete '+name+'?')){
          entries.splice(i,1);localStorage.setItem(key,JSON.stringify(entries));modal(false);
        }
      }});
      row.append(open,remove);$('list').append(row);
    });
  }catch{$('list').textContent='Storage unavailable. Use JSON export.'}
}
$('library').onclick=()=>modal(false);
$('save').onclick=()=>modal(true);
dialog.onclose=()=>{
  if(dialog.returnValue!=='save')return;
  try{
    localStorage.setItem(key,JSON.stringify([{name:$('name').value.trim()||'Untitled',data:snapshot()},...saved()]));
    status('Saved in this browser');
  }catch{status('Cannot save locally. Export JSON instead.')}
};
if(location.hash){
  try{restore(JSON.parse(decodeURIComponent(location.hash.slice(1))))}
  catch{load();alert('Invalid view link. Opening defaults.')}
 }else {
  const requested=new URLSearchParams(location.search);
  for(const k of choices) if([...$(k).options].some(o=>o.value===requested.get(k)))$(k).value=requested.get(k);
  split=requested.has('base');
  load();
}

$('edit').onclick=()=>{
  const editing=document.querySelector('main').classList.toggle('editing');
  $('edit').setAttribute('aria-expanded',String(editing));
  $('edit').textContent=editing?'Done':'Edit theme';
};
