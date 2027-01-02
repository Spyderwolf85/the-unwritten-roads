import {cocoonBeat,crumbleBeat,CRUMBLE} from './cocoon.mjs';
import {emberBeat} from './emberfin-beats.mjs';

const privateMedia=new URLSearchParams(location.search).has('private-evolution');

export function showEvolution(container,evo,{species,portrait,done,focusBack}) {
  const rook=species==='rook';
  const name=rook?'Rookback':'Emberfin';
  const base=rook?'rook':'emberfin', next=rook?'rook-adult':'emberfin-adolescent';
  const titleNext=rook?'Rookback Adult':'Emberfin Adolescent';
  const section=document.createElement('section');
  section.className='reward evolution-scene';
  const title=document.createElement('h2');
  title.textContent=`${name} · Level ${evo.level}`;
  const host=document.createElement('div');
  host.className='evolution-stage';
  const art=document.createElement('canvas');
  art.className='intro-art';
  art.width=640;art.height=360;
  art.setAttribute('aria-label',`${name} evolution scene`);
  const aura=document.createElement('div');
  aura.className='evolution-aura';
  aura.setAttribute('aria-hidden','true');
  const cocoon=document.createElement('div');
  cocoon.className='evolution-cocoon';
  cocoon.hidden=true;
  cocoon.setAttribute('aria-hidden','true');
  host.append(art,cocoon,aura);
  const panel=document.createElement('div');
  panel.className='battle-buttons';
  const copy=document.createElement('p');
  copy.setAttribute('role','status');
  copy.textContent=`${name} is ready to evolve.`;
  function button(text,css,fn) {
    const b=document.createElement('button');
    b.type='button';b.className=css;b.textContent=text;b.onclick=fn;
    panel.append(b);return b;
  }
  section.append(title,host,copy,panel);
  container.replaceChildren(section);
  container.hidden=false;
  portrait(art,base);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let attempt, raf, prior, elapsed=0, visibleForm=false, finished=false, stopTime=null, media=null;
  function end(status){
    if(finished)return;
    finished=true;
    cancelAnimationFrame(raf);
    document.removeEventListener('keydown',key,true);
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('pagehide',pageHide);
    media?.dispose();
    done(status);focusBack?.();
  }
  function suspend() {
    if(attempt&&evo.suspend(attempt))end('suspended');
    else if(stopTime!==null)end('interrupted');
  }
  function visibility(){if(document.hidden)suspend();}
  function pageHide(){if(attempt)evo.suspend(attempt);}
  function fail(){
    attempt=null;
    end('save-error');
  }
  function stop(){
    if(!attempt)return;
    try {if(!evo.interrupt(attempt))return;}
    catch {fail();return;}
    attempt=null;
    if(!rook||reduced){end('interrupted');return;}
    stopTime=0;
    panel.replaceChildren();
    copy.textContent='The rocks fall away. Rookback is still a cub.';
    media?.stop();
  }
  function key(event){
    if(event.key==='Escape'&&attempt){
      event.preventDefault();event.stopImmediatePropagation();stop();
    }
  }
  document.addEventListener('keydown',key,true);
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pageHide);
  function frame(now){
    if(!section.isConnected){suspend();return;}
    const dt=prior===undefined?0:Math.min(.09,(now-prior)/1000);
    prior=now;
    if(stopTime!==null)stopTime+=dt;else elapsed+=dt;
    const p=rook?(stopTime===null?cocoonBeat(elapsed,reduced):crumbleBeat(elapsed,stopTime)):emberBeat(elapsed);
    const adult=rook?p.adult:p.grown;
    const color=rook?'#eaefdd':'#ff8a36';
    if(media){
      const view=media.draw({clock:now/1000,beat:elapsed,stopped:stopTime,reduced});
      aura.style.opacity=String(view?.flash??0);
    }else{
      if(adult!==visibleForm){visibleForm=adult;portrait(art,adult?next:base);}
      art.classList.toggle('evolution-flash',Boolean(p.white));
      art.style.setProperty('--evolution-scale',String(rook?
        adult?(reduced?1:.73+p.adultScale*.27):1:p.scale));
      art.style.setProperty('--evolution-tint',color);
      cocoon.hidden=!(rook&&!reduced&&elapsed>1.35&&!adult&&(stopTime===null||stopTime<1.7));
      cocoon.style.transform=`translate(-50%,-50%) scale(${(p.swell??1)*(stopTime===null?1:Math.max(.05,1-stopTime/1.7))}) rotate(${(p.shake??0)*Math.sin(elapsed*37)*9}deg)`;
      aura.style.opacity=String(reduced?0:rook?(p.flash??0)*.5:Math.min(.55,p.glow*.32));
    }
    if(stopTime===null&&adult)copy.textContent=titleNext+' · You can still interrupt.';
    if(stopTime!==null&&stopTime>=CRUMBLE){end('interrupted');return;}
    try {if(attempt&&evo.advance(attempt,elapsed)){end('evolved');return;}}
    catch {fail();return;}
    raf=requestAnimationFrame(frame);
  }
  const go=button(`Evolve ${name}`,'end',()=>{
    try {attempt=evo.begin();}
    catch {fail();return;}
    if(!attempt)return;
    panel.replaceChildren();
    button('Interrupt evolution','basic',stop).focus();
    copy.textContent=rook?'The rocks begin to rise.':'Emberfin approaches the lava river.';
    media?.start();
    raf=requestAnimationFrame(frame);
  });
  go.focus();
  button(rook?'Keep as cub':'Keep as pup','basic',()=>{
    try {if(evo.decline())end('declined');}
    catch {fail();}
  });
  if(privateMedia){
    go.disabled=true;
    copy.textContent='Loading the private evolution scene…';
    import('../../private-evolution/adapter.mjs').then(m=>m.createPrivateEvolution(host,species)).then(handle=>{
      if(finished||!section.isConnected){handle.dispose();return;}
      media=handle;art.hidden=true;
      if(handle.standIns)copy.textContent='Lava river review. This scene still uses stand-in otters.';
      else copy.textContent=`${name} is ready to evolve.`;
    }).catch(()=>{
      if(!finished)copy.textContent='Private media unavailable. The game preview is ready.';
    }).finally(()=>{if(!finished)go.disabled=false;});
  }
}
