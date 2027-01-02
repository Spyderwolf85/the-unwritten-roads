import {cards, companions, opponents, start, gate, town, tile, passable, fresh, reward, duel, playCard, strike, useSkill, companionFor, intent, endTurn, challengerAt, companionStep, companionCanRoam, idleCompanionStep, migratePosition} from 'roads/rules.js';
import {overworld, arena, bridgeScene, portrait as drawPortrait,townInterior,resetWorldCamera} from 'roads/scene3d.js';
import {adjacent,distance,doorAt,entryAt,entry,interiorExit,interiorPassable,interiorTile,shopStock,maxPlayerHealth,migrateTownState,nextCompanionStep} from 'roads/town.js';
import {alderwick, people, ceremonySite, story, currentBeat} from 'roads/story.js';
import {avatars,rescueActions,normalizeName,validPlayer,advanceBridge,restoreBridge} from 'roads/opening.js';

import {awardCompanionLevels,companionProgress,migrateCompanionProgress,companionEvolution} from './companions/progress.mjs';
import {showEvolution} from './companions/evolution-ui.mjs';
const style=document.createElement('style');
style.textContent=`
  .companion-skills{display:flex;gap:.4rem;flex-wrap:wrap;margin:.5rem 0}
  .companion-skills button{font-size:.86rem;min-height:42px}
  .companion-skills[hidden]{display:none}
  .evolution-stage{position:relative;aspect-ratio:16/9;min-height:145px;background:#202b21;overflow:hidden}
  .evolution-stage canvas{width:100%;height:100%;display:block}
  .evolution-stage canvas[hidden]{display:none}
  .evolution-aura{position:absolute;inset:0;opacity:0;pointer-events:none;background:radial-gradient(ellipse,#e6ffcbaa,transparent 72%)}
  .evolution-cocoon{position:absolute;left:50%;top:57%;width:29%;aspect-ratio:1;border-radius:47% 53% 49% 51%;background:repeating-conic-gradient(from 24deg,#4d5045 0deg 13deg,#252820 14deg 15deg,#696958 15deg 34deg);box-shadow:inset 0 0 17px #20291d,0 0 24px #e0de9385;pointer-events:none}
  .evolution-scene .intro-art{filter:brightness(1);transform:scale(var(--evolution-scale,1));transform-origin:center 70%}
  .evolution-scene .evolution-flash{filter:grayscale(1) brightness(3.6) contrast(.63)}
  .companion-roster{display:grid;gap:.55rem;padding-top:.6rem}
  .companion-roster[hidden]{display:none}
`;
document.head.append(style);

const urlOptions=new URLSearchParams(window.location.search);
const openingRun=urlOptions.get('opening');
const reviewSlot=urlOptions.has('private-evolution')&&['rook','emberfin'].includes(urlOptions.get('preview-slot'))
  ?urlOptions.get('preview-slot'):null;
const storageKey=reviewSlot?`spyder-net-private-review:${reviewSlot}`:'visual4-'+(openingRun==='2'?'unwritten-roads-bridge-opening-v1':
  openingRun==='1'?'unwritten-roads-alderwick-opening-v1':'unwritten-roads-honey-pot-v1');
const byId=id=>document.getElementById(id);
const field=byId('field'), encounter=byId('encounter'), controls=byId('controls');
const message=byId('message'), locationLabel=byId('location'), progress=byId('progress');
const deckDialog=byId('deck-dialog'), interactButton=byId('interact');
const objective=byId('objective'), dialogue=byId('dialogue'), nextLine=byId('next-line');
const journal=byId('journal-dialog'),menu=byId('game-menu'),service=byId('service-dialog');
const thoughtIndex=new Map();
const directions={up:[0,-1],left:[-1,0],down:[0,1],right:[1,0]};
const keys={ArrowUp:'up',ArrowLeft:'left',ArrowDown:'down',ArrowRight:'right',w:'up',a:'left',s:'down',d:'right'};
let save=load();
function nearCompanion({x,y}){
  return adjacent({x,y}).find(point=>companionCanRoam(point,save))||{x,y};
}
let companion=nearCompanion(save.position),followTarget=companion;
let lastPlayerMove=performance.now(), nextRoam=lastPlayerMove+1900;
let nextPlay=lastPlayerMove+4600;
let room=null;
let mode='world', battle=null, contact=null, tick=0, hold=null, declined=null;
function load() {
  try {
    const value=JSON.parse(localStorage.getItem(storageKey));
    if (value && Array.isArray(value.deck) && value.deck.length>=7 && value.deck.every(id=>cards[id]) &&
      Array.isArray(value.wins) && value.wins.every(id=>opponents.some(o=>o.id===id)) &&
      Number.isInteger(value.position?.x) && Number.isInteger(value.position?.y) &&
      (!value.companion||companions[value.companion]) &&
      (!value.gear||(cards[value.gear]?.travel && value.deck.includes(value.gear)))) {
      if(!story.some(entry=>entry.stage===value.stage))value.stage=value.companion?'trail':'town';
      value.position=migratePosition(value);
      value.mapLayout=2;
      if(!validPlayer(value.player))value.player=null;
      value.bridge=restoreBridge(value.bridge);
      migrateTownState(value);
      return migrateCompanionProgress(value);
    }
  } catch {}
  return fresh();
}
function store(requireWrite=false) {
  try {localStorage.setItem(storageKey,JSON.stringify(save));}
  catch(error){if(requireWrite)throw error;}
}
function playerName(){return save.player?.name||'Rowan';}
function personal(text){return text.replace(/\bRowan(?: Fell)?\b/g,()=>playerName());}
function html(text){return text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function tell(text){message.textContent=personal(text);}
function modalOpen(){return deckDialog.open||journal.open||menu.open||service.open;}
function canWalk(){return mode==='world'||mode==='interior';}
function storyHud(){
  objective.textContent=currentBeat(save).objective;
}
function renderWorld(){
  if(room){renderRoom();return;}
  overworld(field,save,companion,tick);
  const {x,y}=save.position;
  locationLabel.textContent=x>=33?'Honey Pot':x>=31?'East Watchtower':x>=18?'Alderwood':x>=13&&y<=9?'River Gate':alderwick;
  progress.textContent=save.companion
    ? `${companionFor(save).name} · Lv. ${companionProgress(save).level} · Wardens ${save.wins.length}/3`
    : 'Chapter One';
  storyHud();
  const entrance=entryAt(x,y);
  byId('door-hint').textContent=entrance?`${entrance.name} · Walk through the door or press A`:'';
  byId('door-hint').hidden=!entrance;
}
function showWorld(text){
  room=null;
  field.setAttribute('aria-label','3D map of Alderwick and the road to Honey Pot');
  mode='world';
  contact=null;
  battle=null;
  dialogue.hidden=true;
  encounter.hidden=true;
  encounter.replaceChildren();
  field.hidden=false;
  controls.hidden=false;
  if(text)tell(text);
  renderWorld();
}
function offerEvolution(){
  if(mode!=='world'||save.pending)return false;
  const evo=companionEvolution(save,()=>store(true));
  if(evo?.phase!=='offered')return false;
  stopHold();
  field.hidden=true;
  controls.hidden=true;
  mode='evolution';
  const species=save.companion==='rook'?'Rookback':'Emberfin';
  locationLabel.textContent=species+' Evolution';
  const oldHp=companionFor(save).hp;
  showEvolution(encounter,evo,{species:save.companion,portrait:drawPortrait,done:outcome=>{
    if(outcome==='evolved'&&Number.isFinite(save.companionHealth)){
      save.companionHealth=Math.min(companionFor(save).hp,
        Math.max(1,Math.round(save.companionHealth*companionFor(save).hp/oldHp)));
      store();
    }
    showWorld(outcome==='evolved'?`${species} evolved into ${species==='Rookback'?'his adult':'her adolescent'} form.`
      : outcome==='suspended'?`${species} is ready when you are. The evolution offer is still open.`
      : outcome==='save-error'?'The save could not be written. Your companion kept the previous form.'
      : `${species} stays ${species==='Rookback'?'a cub':'a pup'}. The evolution choice returns at the next level.`);
    if(outcome==='suspended'||outcome==='save-error')offerEvolution();
  },focusBack:()=>interactButton.focus({preventScroll:true})});
  return true;
}
function near(point){
  return Math.abs(save.position.x-point.x)+Math.abs(save.position.y-point.y)<=1;
}
function move(dir){
  if(!canWalk()||modalOpen()||!directions[dir])return;
  const [dx,dy]=directions[dir];
  if(room){moveInside(dx,dy);return;}
  const old=save.position;
  const x=old.x+dx,y=old.y+dy,ground=tile(x,y);
  lastPlayerMove=performance.now();
  nextRoam=lastPlayerMove+1850;
  nextPlay=lastPlayerMove+4600;
  if(companion.playing)companion={x:companion.x,y:companion.y};
  const atDoor=doorAt(x,y);
  if(atDoor&&entryAt(old.x,old.y)===atDoor){enterRoom(atDoor);return;}
  if(!passable(x,y,save)){
    const person=people.find(o=>o.x===x&&o.y===y);
    const opponent=opponents.find(o=>o.x===x&&o.y===y);
    if(person&&person.kind!=='busy')tell(`${person.name}, ${person.role}. Tap Talk / Act.`);
    if(opponent)tell(`${opponent.name}, ${opponent.rank}. Tap Talk / Act.`);
    if(ground==='bridge')tell(save.stage==='trail'?'The upper span is down. Use the temporary crossing one step south.':save.stage==='town'?'Tamsin is waiting in the Alderwick market.':'The bell tower is on this side of the bridge.');
    if(ground==='gate')tell('The east watchtower is closed. Win the three Alderwood duels to reopen it.');
    if(ground==='water')tell(save.stage==='trail'?'Siltfin can swim here. Other companions need the Reed Snorkel.':'Keep back from the river while the ferry hands prepare the ceremony.');
    if(ground==='gap')tell('Kitehare can glide across. Other companions need the Skyframe.');
    if(ground==='burrow')tell('Rookback can dig through this bank.');
    return;
  }
  const next={x,y};
  const wasRoaming=companion.wandering||distance(companion,old)>1;
  followTarget=companionStep(old,next,companion,save);
  save.position=next;
  if(!wasRoaming&&distance(companion,followTarget)<=2){
    companion=followTarget;
  }else advanceFollower();
  store();
  renderWorld();
  if(save.stage==='ceremony'&&near(ceremonySite)){showIntro();return;}
  const challenger=challengerAt(save.position,save);
  if(challenger&&challenger.id!==declined){challenge(challenger,true);return;}
  if(!challenger)declined=null;
  if(ground==='water')tell(['silt','emberfin'].includes(save.companion)?`${companionFor(save).name} guides you across the river.`:`${companions[save.companion].name} swims with the Reed Snorkel.`);
  if(ground==='gap')tell(save.companion==='kite'?'Kitehare glides over the ravine.':`${companions[save.companion].name} clears the ravine with the Skyframe.`);
  if(ground==='burrow')tell('Rookback digs through the soft bank and clears a passage.');
  if(x===gate.x&&y===gate.y)tell('The east road is open. Honey Pot is ahead.');
  if(x===town.x&&y===town.y)tell('You’ve reached Honey Pot. Elin is waiting by the honey barrel.');
}
function stopHold(){if(hold!==null){clearInterval(hold);hold=null;}}
function speak(person,lines,lastLabel='Done',after=null){
  stopHold();
  mode='dialogue';
  controls.hidden=true;
  dialogue.hidden=false;
  byId('speaker').textContent=`${person.name} · ${person.role||person.rank}`;
  let index=0;
  function line(){
    byId('speech').textContent=personal(lines[index]);
    nextLine.textContent=index===lines.length-1?lastLabel:'Continue';
  }
  nextLine.onclick=()=>{
    if(index+1<lines.length){index++;line();}
    else if(after)after();
    else showWorld();
  };
  line();
  nextLine.focus({preventScroll:true});
}
function talk(person){
  if(person.kind==='busy'){
    tell(person.lines[0]);
    return;
  }
  if(person.kind==='mentor'){
    if(save.stage==='town'){
      speak(person,person.first,'Head to the gate',()=>{
        save.stage='ceremony';
        store();
        showWorld('Follow the road north, then turn east at the fork.');
      });
    }else if(save.stage==='ceremony'){
      speak(person,['The bell is just this side of the bridge. Meet me there when you’re ready.']);
    }else speak(person,person.trail);
    return;
  }
  if(person.kind==='beekeeper'){
    speak(person,person.lines,'Read the card',finishGame);
    return;
  }
  if(person.kind==='thoughts'){
    const previous=thoughtIndex.get(person.id)??-1;
    const next=previous<0?Math.floor(Math.random()*person.lines.length):(previous+1+Math.floor(Math.random()*(person.lines.length-1)))%person.lines.length;
    thoughtIndex.set(person.id,next);
    speak(person,[person.lines[next]]);
    return;
  }
  speak(person,save.stage==='trail'&&person.after?person.after:person.lines);
}
function finishGame(){
  save.complete=true;
  store();
  mode='complete';
  stopHold();
  dialogue.hidden=true;
  field.hidden=false;
  controls.hidden=true;
  encounter.hidden=false;
  encounter.innerHTML='<section class="reward"><h2>Honey Pot</h2><p>Elin hands you a card that smells faintly of beeswax. Your sister has drawn the river gate again. This time there’s a second door beneath it.</p><p><strong>Chapter One complete.</strong> Your companion and claimed cards are saved in this browser.</p><button type="button" class="basic" id="keep-exploring">Keep exploring</button></section>';
  byId('keep-exploring').onclick=()=>{showWorld('You can still explore and rematch the Wardens.');offerEvolution();};
  renderWorld();
  tell('Rowan tucks the card away. The rest of the trail will have to wait.');
}
function challenge(opponent,automatic=false){
  stopHold();
  contact=opponent;
  mode='prompt';
  field.hidden=true;
  controls.hidden=true;
  encounter.hidden=false;
  const lines={
    kiln:'Hold there. If you’re taking a companion through these woods, show me how the two of you work together.',
    ford:'I saw your sister cross earlier. I’ll tell you which way she went after a fair duel.',
    keep:'The east road stays shut until I know you can handle what’s out there. One duel, Rowan.'
  };
  encounter.innerHTML=`<section class="reward"><h2>${opponent.name}, ${opponent.rank}</h2>
    <blockquote class="challenge-quote">“${html(personal(lines[opponent.id]))}”</blockquote>
    <p>${save.wins.includes(opponent.id)?'Win the rematch to gain one companion level. Claimed cards stay claimed.':`Win and choose one card from ${opponent.beast}’s deck.`}</p>
    <div class="card-list">${opponent.deck.map(id=>cardMarkup(id,{},true)).join('')}</div>
    <div class="battle-buttons"><button class="end" id="fight" type="button">Accept duel</button><button class="basic" id="leave" type="button">Back away</button></div></section>`;
  byId('fight').onclick=()=>startDuel(opponent);
  byId('leave').onclick=()=>declineChallenge();
  tell(automatic?`${opponent.name} calls out and challenges you.`:`${opponent.name} is ready to duel.`);
  byId('fight').focus({preventScroll:true});
}
function declineChallenge(){
  declined=contact?.id;
  showWorld('The Warden lets you back away. Talk to them when you’re ready.');
}
function interact(){
  if(!canWalk()||modalOpen())return;
  if(room){useRoom();return;}
  const entrance=entryAt(save.position.x,save.position.y);
  if(entrance){enterRoom(entrance);return;}
  if(save.stage==='ceremony'&&near(ceremonySite)){showIntro();return;}
  const person=people.find(near);
  if(person){talk(person);return;}
  const opponent=opponents.find(near);
  if(opponent){
    if(save.wins.includes(opponent.id)){
      const line=opponent.id==='ford'?'Your sister headed east toward Honey Pot. Ask for Elin at the market.':'You earned my card. The rest of the road is yours to walk.';
      speak(opponent,[line,'If you want more training, we can duel again.'], 'Offer rematch',()=>challenge(opponent));
    }else challenge(opponent);
    return;
  }
  if(near(gate)){
    tell(save.wins.length===3?'The gate is open. Follow the road to Honey Pot.':'The gate is locked. Win all three Warden duels to reopen it.');
    return;
  }
  tell('Walk beside someone, then tap Talk / Act.');
}
function startDuel(opponent) {
  mode='battle';
  battle=duel(opponent,save.deck,save.companion,Math.random,save);
  battle.rematch=save.wins.includes(opponent.id);
  skillsOpen=false;
  battle.hp=Math.min(battle.data.hp,save.companionHealth??battle.data.hp);
  field.hidden=true;
  controls.hidden=true;
  encounter.hidden=false;
  locationLabel.textContent=opponent.rank;
  renderBattle(`${battle.data.name} steps forward. Spells change status, gear stays attached for this duel, and strikes deal damage.`);
}
function cardMarkup(id,attrs={},display=false) {
  const card=cards[id], cls=card.type==='Equipment'?' equip':'';
  const mark=card.type==='Spell'?({'Fierce':'✦','Braced':'⬢','Regrowth':'✿','Weakened':'◈'}[card.status]||'✧'):
    ({Shield:'⬟',Armor:'▥',Weapon:'⭒',Travel:card.travel==='fly'?'⟐':'≋'}[card.slot]||'◇');
  const detail=card.type==='Spell'?(card.effect|| (card.second?`${card.status} + ${card.second}`:`${card.status} · ${card.turns} ${card.turns===1?'round':'rounds'}`)):
    `${card.slot}${card.travel?` / ${card.travel==='fly'?'Glide':'Swim'}`:''}`;
  const tags=`<small class="card-kind">${card.type}<b>${card.cost} EN</b></small>
    <div class="card-heading"><i aria-hidden="true">${mark}</i><strong>${card.name}</strong></div>
    <span class="card-detail">${detail}</span><span class="card-effect">${card.text}</span>`;
  if(display)return `<div class="card${cls}">${tags}</div>`;
  return `<button type="button" class="card${cls}" ${attrs.data||''} ${attrs.disabled?'disabled':''}>${tags}</button>`;
}
function statusLine(status,gear){
  const items=[...Object.entries(status).map(([name,turns])=>`${name} ${turns}`),
    ...Object.values(gear).map(id=>cards[id].name)];
  return items.join(' · ')||'Ready';
}
let skillsOpen=false;
function renderBattle(text,cue){
  const move=intent(battle);
  encounter.innerHTML=`
    <canvas id="arena" class="battle-art" width="256" height="86" aria-label="${battle.data.name} faces ${battle.opponent.beast}"></canvas>
    <div class="stats">
      <div><strong>${battle.data.name}</strong>${battle.hp}/${battle.data.hp} HP<div class="health"><span style="width:${battle.hp/battle.data.hp*100}%"></span></div><span class="statuses">${statusLine(battle.status,battle.gear)}</span></div>
      <div><strong>${battle.opponent.beast}</strong>${battle.foe}/${battle.opponent.hp} HP<div class="health"><span style="width:${battle.foe/battle.opponent.hp*100}%"></span></div><span class="statuses">${statusLine(battle.foeStatus,battle.foeGear)}</span></div>
    </div>
    <p class="turn">${battle.energy} / 3 energy · Next: ${move.skipped?'the rival loses its action':move.card.name+', then a '+move.damage+'-damage strike'}</p>
    <div class="card-list">${battle.hand.map((id,i)=>cardMarkup(id,{data:`data-hand="${i}"`,disabled:cards[id].cost>battle.energy})).join('')}</div>
    ${battle.skills.length?`<button type="button" class="basic" data-skills aria-expanded="${skillsOpen}">Companion skills</button>
      <div class="companion-skills" ${skillsOpen?'':'hidden'}>${battle.skills.map(move=>
        `<button class="basic" type="button" data-skill="${move.id}" title="${html(move.text)}" ${move.locked||battle.struck||battle.energy<move.cost?'disabled':''}>
          ${move.name} · ${move.locked?'Lv. 6':move.cost+' energy'}</button>`).join('')}</div>`:''}
    <div class="battle-buttons"><button type="button" class="basic" data-strike ${battle.struck||!battle.energy?'disabled':''}>${battle.data.move} · 1 energy</button><button type="button" class="end" data-end>End turn</button></div>`;
  arena(byId('arena'),battle.opponent,battle.round,battle.progress.stage==='adult'?'rook-adult':battle.progress.stage==='adolescent'?'emberfin-adolescent':battle.companionId,battle.gear,battle.foeGear,cue);
  if(text)tell(text);
}
function advance(text,cue) {
  if(!text)return;
  if(battle.state==='won'){
    if(battle.rematch){
      save.companionHealth=battle.hp;
      awardCompanionLevels(save,true);
      store();
      showWorld(`${companionFor(save).name} gained one level from the rematch.`);
      offerEvolution();
      return;
    }
    save.pending=battle.opponent.id;
    save.companionHealth=battle.hp;
    store();
    showReward(battle.opponent);
  } else if(battle.state==='lost'){
    mode='lost';
    save.playerHealth=Math.max(1,save.playerHealth-6);
    save.companionHealth=Math.ceil(battle.data.hp/2);
    save.position={...start};
    store();
    encounter.innerHTML='<section class="reward"><h2>Back to Alderwick</h2><p>Your companion has received first aid. Visit the Medical Center for a full recovery.</p><button type="button" class="dialog-action" id="return">Return to Alderwick</button></section>';
    byId('return').onclick=()=>{
      save.position={...start};
      companion=nearCompanion(start);
      followTarget=companion;
      resetWorldCamera(field);
      store();
      showWorld(`${companions[save.companion].name} is stable. The Medical Center can treat you both.`);
    };
    tell(text);
  } else renderBattle(text,cue);
}
function showReward(opponent) {
  mode='reward';
  stopHold();
  contact=opponent;
  field.hidden=true;
  controls.hidden=true;
  encounter.hidden=false;
  locationLabel.textContent='Victory';
  encounter.innerHTML=`<section class="reward"><h2>Claim one card</h2><p>${opponent.name} offers you a choice from ${opponent.beast}’s deck. Your pick joins your deck for the next duel.</p>
  <div class="card-list">${opponent.deck.map(id=>cardMarkup(id,{data:`data-reward="${id}"`})).join('')}</div></section>`;
  tell(`${companions[save.companion].name} defeated ${opponent.beast}. Choose one spell or equipment card.`);
}
encounter.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||button.disabled)return;
  if(mode==='avatar'&&Object.hasOwn(avatars,button.dataset.avatar)){
    save.draftAvatar=button.dataset.avatar;
    store();
    showName();
  } else if(mode==='bridge'&&button.hasAttribute('data-bridge')){
    const next=advanceBridge(save.bridge,button.dataset.bridge);
    if(!next)return;
    save.bridge=next;
    store();
    showIntro(button.dataset.bridge);
  } else if(mode==='bridge'&&save.bridge.beat==='choose'&&Object.hasOwn(companions,button.dataset.companion)){
    save.companion=button.dataset.companion;
    migrateCompanionProgress(save);
    save.stage='rescue';
    store();
    showRescue();
  } else if(mode==='battle'){
    if(button.hasAttribute('data-hand')){
      const index=Number(button.dataset.hand);
      const cue=cards[battle.hand[index]]?.type==='Spell'?'spell':null;
      advance(playCard(battle,index),cue);
    }
    else if(button.hasAttribute('data-skills')){
      skillsOpen=!skillsOpen;renderBattle();encounter.querySelector('[data-skills]').focus();
    }else if(button.hasAttribute('data-skill')){
      const result=useSkill(battle,button.dataset.skill);
      if(result)advance(result,{kind:'skill',move:battle.lastSkill});
    }else if(button.hasAttribute('data-strike'))advance(strike(battle),'strike');
    else if(button.hasAttribute('data-end'))advance(endTurn(battle),'counter');
  } else if(mode==='reward'&&button.hasAttribute('data-reward')){
    const id=button.dataset.reward;
    if(!reward(save,contact.id,id))return;
    store();
    const won=contact.id;
    const hint=won==='ford'?'Orin says your sister headed for Honey Pot. Ask for Elin.':won==='kiln'?'Mara opens the first stretch of woodland trail.':'The east watchtower opens the road to Honey Pot.';
    showWorld(`${cards[id].name} added to your deck. You earned 20 coins. ${hint}`);
    offerEvolution();
  }
});
for(const button of controls.querySelectorAll('[data-dir]')) {
  button.addEventListener('pointerdown',event=>{
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    stopHold();
    move(button.dataset.dir);
    if(canWalk())hold=setInterval(()=>move(button.dataset.dir),145);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,stopHold);
  button.addEventListener('click',event=>{if(event.detail===0)move(button.dataset.dir);});
}
// Spyder-Net reusable drag movement input; keyboard remains available.
let drag=null, dragDir=null;
function endDrag(){drag=null;dragDir=null;stopHold();}
field.addEventListener('pointerdown',e=>{
 if(!canWalk()||e.button!==0)return;
 e.preventDefault();field.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
});
field.addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(Math.hypot(dx,dy)<16){stopHold();dragDir=null;return;}
 drag.moved=true;const dir=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');
 if(dir!==dragDir){stopHold();dragDir=dir;move(dir);if(canWalk())hold=setInterval(()=>move(dir),145);}
});
field.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const tap=!drag.moved;endDrag();if(tap)interact();});
for(const type of ['pointercancel','lostpointercapture'])field.addEventListener(type,endDrag);
window.addEventListener('blur',endDrag);
interactButton.addEventListener('click',interact);
document.addEventListener('keydown',event=>{
  if(modalOpen()||event.altKey||event.ctrlKey||event.metaKey)return;
  const key=event.key.length===1?event.key.toLowerCase():event.key;
  if(canWalk()&&keys[key]){
    event.preventDefault();
    move(keys[key]);
  } else if(canWalk()&&(key==='e'||key==='Enter'&&!(event.target instanceof HTMLButtonElement))){
    event.preventDefault();
    interact();
  } else if(mode==='prompt'&&key==='Escape')declineChallenge();
  else if(mode==='dialogue'&&(key==='e'||key==='Enter')&&event.target!==nextLine){
    event.preventDefault();
    nextLine.click();
  }
});
function scenePanel(nextMode,title){
  stopHold();
  mode=nextMode;
  dialogue.hidden=true;
  field.hidden=true;
  controls.hidden=true;
  encounter.hidden=false;
  locationLabel.textContent=title;
  progress.textContent='Chapter One';
}
function showAvatar(){
  scenePanel('avatar','Character creation');
  byId('player-tools').hidden=true;
  objective.textContent='Choose an appearance.';
  tell('Your name comes next.');
  encounter.innerHTML=`<section class="creation" aria-labelledby="avatar-title">
    <h2 id="avatar-title">Choose your avatar</h2>
    <div class="avatar-options">${Object.entries(avatars).map(([id,a])=>`
      <button type="button" class="avatar-option" data-avatar="${id}">
        <span class="avatar-image avatar-${id}" style="--portrait:url('${a.image}')" aria-hidden="true"></span>
        <strong>${a.label}</strong><span>${a.detail}</span>
      </button>`).join('')}</div>
  </section>`;
}
function showName(){
  const avatar=avatars[save.draftAvatar];
  if(!avatar){showAvatar();return;}
  scenePanel('name','Character creation');
  byId('player-tools').hidden=true;
  objective.textContent='Enter your character’s name.';
  tell('This is the name people in Veyra will use.');
  encounter.innerHTML=`<section class="creation name-screen" aria-labelledby="name-title">
    <div class="avatar-image avatar-${save.draftAvatar}" style="--portrait:url('${avatar.image}')" aria-hidden="true"></div>
    <form id="name-form">
      <h2 id="name-title">Name your character</h2>
      <label for="character-name">Character name</label>
      <input id="character-name" name="character-name" type="text" maxlength="32" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Rowan Fell" aria-describedby="name-error">
      <p id="name-error" class="name-error" role="status"></p>
      <div class="battle-buttons"><button type="button" class="basic" id="avatar-back">Back</button><button type="submit" class="end">Begin journey</button></div>
    </form>
  </section>`;
  byId('avatar-back').onclick=()=>{
    save.draftAvatar=null;
    store();
    showAvatar();
  };
  byId('name-form').onsubmit=event=>{
    event.preventDefault();
    const name=normalizeName(byId('character-name').value);
    if(!name){
      byId('name-error').textContent='Enter a name to begin.';
      byId('character-name').focus();
      return;
    }
    save.player={avatar:save.draftAvatar,name};
    delete save.draftAvatar;
    store();
    resumeGame();
  };
}
let bridgeTimer;
function showIntro(cue){
  clearTimeout(bridgeTimer);
  scenePanel('bridge','Alderwick River Bridge');
  save.bridge=restoreBridge(save.bridge);
  const {done}=save.bridge;
  const finalRescue=save.bridge.beat==='choose'&&cue==='kite';
  const beat=finalRescue?'rescue':save.bridge.beat;
  const canvas='<canvas class="intro-art" id="bridge-scene" width="640" height="360" aria-label="The 3D bridge and the three starter companions"></canvas>';
  let title='',copy='',choices='';
  if(beat==='warning'){
    title='The second bell';
    copy=`<p>At the companion ceremony, a blank card turns warm in ${html(playerName())}’s hand. It’s your missing sister’s handwriting.</p>
      <blockquote>“I’m beneath the gate. If the bell rings again, get the people off the bridge.”</blockquote>
      <p>Across the water, a Warden presses an obedience card into the ferry beast’s harness.</p>`;
    choices='<p>Opening cinematic plays automatically…</p>';
    tell('The bell rings before you can turn the card over.');
  }else if(beat==='collapse'){
    title='The span gives way';
    copy='<p>The ferry beast hauls the floodgate chain tight. It catches under the old bridge. A pier twists, the middle deck drops, and two ferry hands are stranded on the far span.</p><p>All three companions are close enough to help.</p>';
    choices='<p>The companions rush to help…</p>';
    tell('Get a line across before the rest of the deck goes.');
  }else if(beat==='rescue'){
    title='Get them off the bridge';
    copy='<p>The three companions work together to rescue the ferry hands.</p>';
    choices='<p role="status">Rescue in progress: '+done.length+' of 3</p>';
    tell(rescueActions[cue]?.outcome||`Rescue tasks complete: ${done.length} of 3.`);
  }else{
    title='Choose your companion';
    copy='<p>The three starters help bring the ferry hands to safety. Tamsin frees the ferry beast. With the danger past, the starters turn back toward you.</p>';
    choices='<p class="touch-hint">Tap a companion to inspect it.</p><div class="companion-tabs"><button data-inspect="rook">Rookback</button><button data-inspect="silt">Siltfin</button><button data-inspect="kite">Kitehare</button><button data-inspect="emberfin">Emberfin Pup</button></div><div id="touch-choice" aria-live="polite"></div>';
    tell(rescueActions[cue]?.outcome||'Choose the companion who will travel with you.');
  }
  objective.textContent=beat==='choose'?'Choose your traveling companion.':beat==='rescue'?'Complete all three rescue tasks.':'Follow the bridge ceremony.';
  const image=canvas;
  encounter.innerHTML=`<section class="story bridge-story ${beat==='choose'?'choosing':'cinematic'}">${image}<div class="bridge-caption"><h2>${title}</h2>${copy}${choices}</div></section>`;
  bridgeScene(byId('bridge-scene'),beat,done,cue,save.player.avatar);
  if(beat==='choose'){
    const view=byId('bridge-scene');
    view.tabIndex=0;
    const inspect=id=>{
      const c=companions[id]; if(!c)return;
      byId('touch-choice').innerHTML=`<strong>${c.name}</strong><p>${c.trait}</p><button class="dialog-action" data-companion="${id}">Choose ${c.name}</button>`;
    };
    encounter.querySelectorAll('[data-inspect]').forEach(b=>b.onclick=()=>inspect(b.dataset.inspect));
    view.addEventListener('pointerup',e=>{
      const r=view.getBoundingClientRect(), x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
      const targets=view.companionTargets||[{id:'rook',x:.2,y:.6},{id:'silt',x:.5,y:.6},{id:'kite',x:.8,y:.6}];
      const nearest=targets.map(t=>({...t,d:Math.hypot((t.x-x)*r.width,(t.y-y)*r.height)})).sort((a,b)=>a.d-b.d)[0];
      if(nearest&&nearest.d<r.width*.20)inspect(nearest.id);
    });
    view.addEventListener('keydown',e=>{const id=({'1':'rook','2':'silt','3':'kite','4':'emberfin'})[e.key];if(id)inspect(id);});
  }
  if(finalRescue){bridgeTimer=setTimeout(()=>{if(mode==='bridge')showIntro();},4200);return;}
  if(beat!=='choose'){
    const action=beat==='warning'?'ring':beat==='collapse'?'help':['rook','silt','kite'].find(id=>!done.includes(id));
    bridgeTimer=setTimeout(()=>{
      if(mode!=='bridge'||save.bridge.beat!==beat)return;
      const next=advanceBridge(save.bridge,action);
      if(next){save.bridge=next;store();showIntro(action);}
    },beat==='warning'?6500:5200);
  }
}

function showRescue(){
  mode='rescue';
  stopHold();
  field.hidden=true;
  controls.hidden=true;
  encounter.hidden=false;
  locationLabel.textContent='The bridge rescue';
  progress.textContent='Chapter One';
  storyHud();
  const chosen=companionFor(save);
  encounter.innerHTML=`<section class="story rescue">
    <canvas width="220" height="120" id="rescue-portrait" aria-label="${chosen.name}"></canvas>
    <h2>${chosen.name} at the bridge</h2>
    <p>${save.companion==='emberfin'?'A young Emberfin emerges downstream and pauses beside you.':`${chosen.name} stays beside you as the other rescuers return to Tamsin.`}</p>
    <p>The Warden who placed the obedience card has vanished down the east road.</p>
    <p>On the back of your sister’s warning is a honeycomb seal. Tamsin recognizes it. Someone in Honey Pot knows where she went.</p>
    <button type="button" class="basic" id="companion-back">← Back to companions</button>
    <button type="button" class="dialog-action" id="woodland">Take the woodland road</button>
  </section>`;
  drawPortrait(byId('rescue-portrait'),save.companion);
  tell('The ferry hands are safe. Tamsin has rigged a temporary crossing along the lower span.');
  byId('companion-back').onclick=()=>{save.companion=null;save.stage='ceremony';store();showIntro();};
  byId('woodland').onclick=()=>{
    save.stage='trail';
    store();
    showWorld(`${chosen.name} follows you toward the temporary crossing on the south side of the bridge.`);
  };
}
byId('journal-button').onclick=()=>{
  byId('journal-title').textContent=`${playerName()}’s journal`;
  const present=currentBeat(save);
  let index=story.findIndex(entry=>entry.title===present.title);
  if(save.complete)index=story.length-1;
  if(index<0)index=0;
  byId('journal-entries').innerHTML=story.slice(0,index+1).map(entry=>`<li><strong>${entry.title}</strong><p>${html(personal(entry.summary))}</p></li>`).join('')+`<li class="journal-objective"><strong>${present.objective}</strong></li>`;
  journal.showModal();
};
byId('close-journal').onclick=()=>journal.close();
byId('deck-button').onclick=()=>{
  const counts=Object.create(null);
  for(const id of save.deck)counts[id]=(counts[id]||0)+1;
  const gear=Object.keys(counts).filter(id=>cards[id].travel);
  const onLand=!['water','gap'].includes(tile(save.position.x,save.position.y));
  byId('deck-list').innerHTML=`
    <div class="gear-row"><label for="travel-gear">Travel equipment</label>
      <select id="travel-gear" ${!gear.length||!onLand||mode!=='world'?'disabled':''}>
        <option value="">No travel gear</option>
        ${gear.map(id=>`<option value="${id}" ${id===save.gear?'selected':''}>${cards[id].name}</option>`).join('')}
      </select>
      <p>${gear.length?(onLand?'Switch travel gear here. Play the card in a duel to equip its battle effect.':'Step onto land before switching gear.'):'Win a Reed Snorkel or Skyframe to equip it for travel.'}</p>
    </div>
    <div class="card-list">${Object.entries(counts).map(([id,count])=>cardMarkup(id,{},true).replace('</strong>',` ×${count}</strong>`)).join('')}</div>`;
  byId('travel-gear').onchange=event=>{
    const id=event.target.value;
    save.gear=gear.includes(id)?id:null;
    store();
    tell(save.gear?`${companions[save.companion].name} equips ${cards[id].name} for travel.`:'Travel gear removed.');
    renderWorld();
  };
  deckDialog.showModal();
};
byId('close-deck').onclick=()=>deckDialog.close();
byId('menu-button').onclick=()=>{
  endDrag();
  releaseStick();
  byId('confirm-new-game').hidden=true;
  byId('menu-actions').hidden=false;
  menu.showModal();
};
byId('close-menu').onclick=()=>menu.close();
byId('restart-app').onclick=()=>{
  const update=byId('live-update');
  if(!update.hidden)update.click();
  else window.location.reload();
};
byId('new-game').onclick=()=>{
  byId('menu-actions').hidden=true;
  byId('confirm-new-game').hidden=false;
  byId('cancel-new-game').focus();
};
byId('cancel-new-game').onclick=()=>{
  byId('menu-actions').hidden=false;
  byId('confirm-new-game').hidden=true;
  byId('new-game').focus();
};
byId('start-new-game').onclick=()=>{
  save=fresh();
  room=null;
  companion=nearCompanion(start);
  followTarget=companion;
  battle=null;
  contact=null;
  declined=null;
  thoughtIndex.clear();
  resetWorldCamera(field);
  store();
  menu.close();
  showAvatar();
};
const rosterButton=document.createElement('button');
rosterButton.type='button';
rosterButton.className='basic';
rosterButton.textContent='Review companion roster';
const roster=document.createElement('div');
roster.className='companion-roster';
roster.hidden=true;
byId('menu-actions').append(rosterButton,roster);
rosterButton.onclick=()=>{
  const terrain=tile(save.position.x,save.position.y);
  if(mode!=='world'||!save.companion||['water','gap','burrow'].includes(terrain)){
    roster.hidden=false;roster.textContent='Return to dry land with your companion to review the roster.';return;
  }
  roster.hidden=!roster.hidden;
  if(roster.hidden)return;
  roster.replaceChildren(...Object.keys(companions).map(id=>{
    const b=document.createElement('button');
    b.type='button';b.className='basic';
    const progress=companionProgress(save,id);
    b.textContent=`${companionFor({...save,companion:id}).name} · Lv. ${progress.level}`;
    b.disabled=id===save.companion;
    b.onclick=()=>{
      const old=save.companion;
      save.companionBenchHealth={...save.companionBenchHealth,[old]:save.companionHealth};
      save.companion=id;
      save.companionHealth=save.companionBenchHealth[id]??null;
      if(!Object.hasOwn(save.companionProgress??{},id)){
        save.companionProgress={...save.companionProgress,[id]:progress};
      }
      companion=nearCompanion(save.position);
      followTarget=companion;
      store();menu.close();roster.hidden=true;
      showWorld(`${companionFor(save).name} is active in the review roster.`);
      offerEvolution();
    };
    return b;
  }));
};

function resumeGame(){
  if(!save.player){
    if(Object.hasOwn(avatars,save.draftAvatar))showName();
    else showAvatar();
    return;
  }
  byId('player-tools').hidden=false;
  if(save.complete){finishGame();return;}
  if(save.stage==='rescue'){showRescue();return;}
  if(save.stage==='ceremony'&&near(ceremonySite)){showIntro();return;}
  if(save.stage==='town')showWorld('The market is waking up. Find Tamsin before the companion ceremony.');
  else if(save.stage==='ceremony')showWorld('Follow the road north, then turn east at the fork.');
  else showWorld(`${companions[save.companion].name} is ready. Follow the woodland road to Honey Pot.`);
  if(save.pending){
    const opponent=opponents.find(o=>o.id===save.pending&&!save.wins.includes(o.id));
    if(opponent)showReward(opponent);
  }else{
    if(offerEvolution())return;
    const opponent=challengerAt(save.position,save);
    if(opponent)challenge(opponent,true);
  }
}
resumeGame();
setInterval(()=>{
  if(document.hidden)return;
  if(mode==='world'&&!modalOpen()&&save.companion){
    const now=performance.now();
    if(companion.playing){
      if(now-companion.playing.started>2470){
        companion={x:companion.x,y:companion.y};
        nextRoam=now+650;
      }
    }else if(now-lastPlayerMove<1400||distance(companion,save.position)>2){
      advanceFollower();
    }else if(save.companion==='rook'&&now>=nextPlay&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){
      const free=adjacent(companion).find(point=>distance(point,save.position)>1&&companionCanRoam(point,save));
      nextPlay=now+(free?10000:2300);
      if(free)companion={x:companion.x,y:companion.y,playing:{...free,started:now}};
    }else if(now>=nextRoam){
      companion={...idleCompanionStep(companion,save),wandering:true};
      nextRoam=now+1050+Math.random()*650;
    }
  }
  if(mode==='world'||mode==='dialogue'){tick=(tick+1)%64;renderWorld();}
},350);

// Spyder-Net mobile HUD: pointer ownership and directional repeat.
const hudRoot=document.querySelector('.game'), stick=byId('stick'), nub=byId('nub');
let stickId=null, stickDir=null, stickTimer=null;
function releaseStick(){stickId=null;stickDir=null;clearInterval(stickTimer);stickTimer=null;nub.style.transform='';}
function aimStick(e){if(e.pointerId!==stickId)return;const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,d=Math.hypot(x,y),k=Math.min(1,30/Math.max(1,d));nub.style.transform=`translate(${x*k}px,${y*k}px)`;const dir=d<12?null:Math.abs(x)>Math.abs(y)?(x>0?'right':'left'):(y>0?'down':'up');if(dir!==stickDir){clearInterval(stickTimer);stickDir=dir;if(dir){move(dir);stickTimer=setInterval(()=>{if(canWalk()&&!modalOpen())move(dir);else releaseStick();},145);}}}
stick.addEventListener('pointerdown',e=>{if(!canWalk()||stickId!==null)return;e.preventDefault();stickId=e.pointerId;stick.setPointerCapture(e.pointerId);aimStick(e);});stick.addEventListener('pointermove',aimStick);for(const ev of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(ev,e=>{if(e.pointerId===stickId)releaseStick();});window.addEventListener('blur',releaseStick);
function syncHUD(){
  hudRoot.classList.toggle('playfield',canWalk()||mode==='dialogue');
  hudRoot.classList.toggle('inside',mode==='interior');
  hudRoot.classList.toggle('bridge-mode',mode==='bridge');
  byId('ab').hidden=mode==='battle';
  stick.hidden=!canWalk();
  if(!canWalk()&&stickId!==null)releaseStick();
}
new MutationObserver(syncHUD).observe(encounter,{childList:true});new MutationObserver(syncHUD).observe(field,{attributes:true,attributeFilter:['hidden']});new MutationObserver(syncHUD).observe(dialogue,{attributes:true,attributeFilter:['hidden']});syncHUD();
byId('action-a').onclick=()=>{if(modalOpen())return;if(canWalk())interact();else if(mode==='dialogue')nextLine.click();else if(mode==='bridge'&&save.bridge.beat==='choose')encounter.querySelector('[data-companion]')?.click();else if(mode==='rescue')encounter.querySelector('button:not(#companion-back)')?.click();else if(mode==='prompt')encounter.querySelector('button:not(#leave)')?.click();};
byId('action-b').onclick=()=>{releaseStick();if(deckDialog.open){deckDialog.close();return;}if(journal.open){journal.close();return;}if(service.open){service.close();return;}if(menu.open){menu.close();return;}if(room){leaveRoom();return;}if(mode==='dialogue')showWorld();else if(mode==='prompt')declineChallenge();else if(mode==='rescue')byId('companion-back')?.click();else if(mode==='bridge'&&save.bridge.beat==='choose'){const c=byId('touch-choice');if(c)c.replaceChildren();}};
byId('expand-game').onclick=async()=>{const note=byId('full-note');try{if(document.fullscreenElement){await document.exitFullscreen();return;}if(!document.documentElement.requestFullscreen)throw Error('unsupported');await document.documentElement.requestFullscreen();try{await screen.orientation?.lock?.('landscape');}catch{}}catch{note.textContent='Game already fits the available screen. For standalone play, open from your home screen.';note.hidden=false;setTimeout(()=>note.hidden=true,5000);}};

function advanceFollower(){
  if(distance(companion,followTarget)===0){
    companion=followTarget;
    return;
  }
  const enter=p=>distance(p,save.position)>0&&(companionCanRoam(p,save)||
    (['bridge','gate','water','gap'].includes(tile(p.x,p.y))&&passable(p.x,p.y,save)));
  companion=nextCompanionStep(companion,followTarget,enter);
  // A river crossing can put the player between the companion and the only
  // usable route. Give the companion the vacated foothold on the next step.
  if(distance(companion,save.position)>4&&distance(followTarget,save.position)<=1){
    const aroundPlayer=nextCompanionStep(companion,followTarget,p=>enter(p)||distance(p,save.position)===0);
    if(distance(aroundPlayer,save.position)>0)companion=aroundPlayer;
  }
}

function enterRoom(building){
  endDrag();
  releaseStick();
  resetWorldCamera(field);
  room={building,player:{...entry,yaw:Math.PI/2},companion:{x:3,y:6}};
  mode='interior';
  field.setAttribute('aria-label',`Walkable interior of ${building.name}`);
  renderRoom();
  syncHUD();
}
function leaveRoom(){
  if(!room)return;
  resetWorldCamera(field);
  companion=nearCompanion(save.position);
  followTarget=companion;
  lastPlayerMove=performance.now();
  nextRoam=lastPlayerMove+1900;
  nextPlay=lastPlayerMove+4600;
  showWorld();
  syncHUD();
}
function roomAction(){
  if(!room)return '';
  return adjacent(room.player).map(p=>interiorTile(room.building.id,p.x,p.y))
    .find(cell=>['C','H','D','B'].includes(cell))||'';
}
function renderRoom(){
  const {building,player,companion:friend}=room;
  townInterior(field,building,player,friend,save);
  objective.textContent=building.name;
  const action=roomAction();
  const exit=distance(player,interiorExit)===1;
  byId('door-hint').textContent=({C:'A · Browse cards',H:'A · Get treatment',D:'A · Read the town notices',
    B:building.id==='home'?'A · Rest':'Treatment is at the medical counter'})[action]||
    (exit?'Walk through the south door or press A to leave':building.room);
  byId('door-hint').hidden=false;
}
function moveInside(dx,dy){
  const {building,player}=room, next={x:player.x+dx,y:player.y+dy,yaw:Math.atan2(-dy,dx)};
  if(distance(next,interiorExit)===0){leaveRoom();return;}
  if(!interiorPassable(building.id,next.x,next.y))return;
  room.player=next;
  const canFollow=p=>interiorPassable(building.id,p.x,p.y)&&distance(p,interiorExit)>0&&distance(p,next)>0;
  const space=adjacent(next).filter(canFollow).sort((a,b)=>distance(a,room.companion)-distance(b,room.companion))[0];
  if(space)room.companion=nextCompanionStep(room.companion,space,canFollow);
  renderRoom();
}
function openService(title,markup){
  endDrag();
  releaseStick();
  byId('service-title').textContent=title;
  byId('service-content').innerHTML=markup;
  if(!service.open)service.showModal();
}
function shop(message=''){
  openService('Card Shop',`<p><strong>${save.coins} coins</strong>${message?' · '+message:''}</p>
    <div class="card-list">${Object.entries(shopStock).map(([id,price])=>
      `<div class="shop-offer">${cardMarkup(id,{},true)}<button class="basic" data-buy="${id}" ${save.coins<price?'disabled':''}>Buy · ${price} coins</button></div>`).join('')}</div>`);
}
function clinic(message=''){
  const friend=companionFor(save);
  const hp=friend?Math.min(friend.hp,save.companionHealth??friend.hp):0;
  const recovered=save.playerHealth===maxPlayerHealth&&(!friend||hp===friend.hp);
  openService('Medical Center',`<p>${html(playerName())} · ${save.playerHealth}/${maxPlayerHealth} HP
    ${friend?`<br>${friend.name} · ${hp}/${friend.hp} HP`:''}</p>
    <p>${message||'The clinic treats wayfarers and their companions for free.'}</p>
    <button class="dialog-action" id="treat-party" ${recovered?'disabled':''}>Treat party</button>`);
}
function useRoom(){
  const action=roomAction();
  if(!action&&distance(room.player,interiorExit)===1){leaveRoom();return;}
  if(action==='C')shop();
  if(action==='H')clinic();
  if(action==='D'){
    openService('Town Office',`<p>${html(playerName())} · ${save.coins} coins · ${save.wins.length}/3 Warden wins.</p>
      <p>The four market doors lead to the house, the office, the card shop, and the clinic, west to east.</p>
      <p>${html(personal(currentBeat(save).objective))}</p>`);
  }
  if(action==='B'&&room.building.id==='home'){
    save.playerHealth=maxPlayerHealth;
    store();
    openService('Market House','<p>You rested. Your health is full.</p>');
  }
}
byId('close-service').onclick=()=>service.close();
byId('service-content').onclick=event=>{
  const button=event.target.closest('button');
  if(!room||!button||button.disabled)return;
  const id=button.dataset.buy;
  if(room.building.id==='shop'&&Object.hasOwn(shopStock,id)&&save.coins>=shopStock[id]){
    save.coins-=shopStock[id];
    save.deck.push(id);
    store();
    shop(`${cards[id].name} added to your deck.`);
  }
  if(room.building.id==='clinic'&&button.id==='treat-party'){
    save.playerHealth=maxPlayerHealth;
    save.companionHealth=null;
    store();
    clinic('Everyone is back to full health.');
  }
};
