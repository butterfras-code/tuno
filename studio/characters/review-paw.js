// Only the Workshop build substitutes this module for the pose's paw import.
import { offerPaw as refined } from '../../src/official/shared/ui/percy-paw.ts';
import { previousPaw } from './previous-paw.ts';

export function offerPaw(part){
  const version=document.getElementById('version'), toggle=document.getElementById('joints');
  const chest=part('chest'), body=chest.closest('.buddy-body');
  const rest=chest.firstElementChild.getAttribute('d');
  const group=document.createElementNS(body.namespaceURI,'g');
  group.setAttribute('aria-hidden','true');
  group.style.pointerEvents='none';
  body.append(group);
  let draw=refined(part), lift=0, points, trail=[];
  function show(){
    group.replaceChildren();
    if(toggle.getAttribute('aria-pressed')!=='true')return;
    const list=ps=>ps.map(p=>p.x+','+p.y).join(' ');
    function add(tag,attrs){
      const node=document.createElementNS(group.namespaceURI,tag);
      for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);
      group.append(node);
    }
    add('polyline',{points:list(trail),fill:'none',stroke:'#ed7755','stroke-width':4});
    add('polyline',{points:list(points),fill:'none',stroke:'#fff4bf','stroke-width':4});
    const colors=['#ffc45c','#73e4cb','#75bbff','#ff8a77','white'];
    [...points,{x:101,y:780}].forEach(({x,y},i)=>add('circle',{
      cx:x,cy:y,r:9,fill:colors[i],stroke:'#271c29','stroke-width':3
    }));
  }
  function paint(value){
    lift=value;
    const next=draw(value);
    if(!next)return;
    points=next;
    trail=[...trail.slice(-23),points[3]];
    show();
  }
  version.onchange=()=>{
    chest.firstElementChild.setAttribute('d',rest);
    chest.children[2].setAttribute('transform','translate(0 0)');
    draw=(version.value==='a'?previousPaw:refined)(part);
    trail=[];
    paint(lift);
  };
  toggle.onclick=()=>{
    const active=toggle.getAttribute('aria-pressed')!=='true';
    toggle.setAttribute('aria-pressed',String(active));
    document.getElementById('key').hidden=!active;
    show();
  };
  return paint;
}
