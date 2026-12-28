// Run after building the Workshop. Exercise its real pose clock at 5 ms intervals.
import { chromium, firefox } from '../../scripts/test-browsers.mjs';
import { hostBuild } from '../../scripts/test-host.mjs';

const host=await hostBuild();
try {
  for(const engine of [chromium,firefox]){
    const browser=await engine.launch();
    try{
      const page=await browser.newPage({reducedMotion:'no-preference'});
      await page.addInitScript(()=>{
        let queue=[],time=100;
        window.requestAnimationFrame=fn=>queue.push(fn);
        window.advanceFrame=()=>{time+=5;queue.splice(0).forEach(fn=>fn(time))};
      });
      await page.goto(new URL('/studio/characters/',host.url).href);
      const stats=await page.evaluate(()=>{
        const body=document.querySelector('#percy .buddy-body');
        const part=id=>body.querySelector('[id$="-expectant-'+id+'"]');
        const paw=part('paw-left'), edge=part('leg-left').firstElementChild;
        const chest=part('chest').firstElementChild;
        const press=pose=>document.querySelector('button[data-pose='+pose+']').click();
        const check=(ok,msg)=>{if(!ok)throw Error(msg)};
        const fixed=()=>['leg-right','near-haunch'].map(id=>{
          const node=part(id);
          return node.outerHTML+JSON.stringify(node.getBoundingClientRect());
        }).join('');
        const support=fixed();
        const shape=()=>[edge.getAttribute('d'),paw.getAttribute('transform'),chest.getAttribute('d')].join('/');
        const resting=shape();
        document.getElementById('joints').click();
        window.advanceFrame();
        let samples=0, maximum=0;
        function read(){
          samples++;
          check(fixed()===support,'support moved');
          check(chest.isPointInFill(edge.getPointAtLength(0)),'shoulder exposed');
          const m=paw.transform.baseVal.getItem(0).matrix;
          check(Math.abs(Math.hypot(m.a,m.b)-1)<.00001 && Math.abs(Math.hypot(m.c,m.d)-1)<.00001,'paw scaled');
          const [s,e,w,p]=[...body.lastElementChild.querySelectorAll('circle')].map(c=>new DOMPoint(c.cx.baseVal.value,c.cy.baseVal.value));
          const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
          check(distance(p,new DOMPoint(m.e,m.f))<.001,'paw marker drift');
          check(distance(w,new DOMPoint(18,-27).matrixTransform(m))<.001,'wrist drift');
          check(distance(s,e)>106 && distance(s,e)<148,'upper projection');
          check(distance(e,w)>133 && distance(e,w)<196,'lower projection');
          return p;
        }
        function move(pose,ms){
          const before=shape();
          press(pose);
          check(before===shape(),'jump entering '+pose);
          let prior=read();
          for(let i=0;i<ms;i+=5){
            window.advanceFrame();
            const p=read();
            const delta=Math.hypot(prior.x-p.x,prior.y-p.y);
            maximum=Math.max(maximum,delta);
            check(delta<10,'jump during '+pose);
            if(pose==='beg')check(p.x<=prior.x+.001 && p.y<=prior.y+.001,'offer reversed');
            if(pose==='wag' && before===resting)check(shape()===resting,'wag shifted foot');
            prior=p;
          }
        }
        move('beg',60);
        check(read().y===749 && shape()!==resting,'preparation');
        for(let i=0;i<80;i++){window.advanceFrame();read()}
        const raised=shape();
        move('rest',400);
        check(shape()===resting,'rest drift');
        move('wag',1100);
        move('beg',490);
        check(shape()===raised,'offer drift');
        move('catch',1150);
        move('beg',120);
        move('wag',155);
        move('beg',95);
        const version=document.getElementById('version'), partial=shape();
        for(const value of ['a','b']){
          version.value=value;
          version.dispatchEvent(new Event('change'));
          check((shape()===partial)===(value==='b'),'comparison changed time');
        }
        move('rest',70);
        move('beg',50);
        move('rest',100);
        move('beg',65);
        move('rest',460);
        check(shape()===resting,'interrupted return drift');
        // At 450 ms the near hind paw bears weight. The ground directly
        // under the hock should be clear, with only the toes touching down.
        press('attention');
        for(let i=0;i<90;i++)window.advanceFrame();
        const hind=document.querySelector('#scene #near-haunch > path');
        check(hind?.isPointInFill(new DOMPoint(360,620)),'missing hock');
        check(hind.isPointInFill(new DOMPoint(315,706)),'missing hind paw');
        check(!hind.isPointInFill(new DOMPoint(367,706)),'flat heel under hock');
        return {samples,maximum};
      });
      console.log(engine.name(),stats);
    } finally { await browser.close() }
  }
} finally { await host.close() }
