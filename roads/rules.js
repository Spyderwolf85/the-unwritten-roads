import {people} from 'roads/story.js';
import {adjacent,distance,townFootprint} from 'roads/town.js';
import {applyCompanionSkill,battleLoadout,nextEnemyDamage} from './companions/battle.mjs';
import {awardCompanionLevels,companionProgress} from './companions/progress.mjs';

export const companions = {
  rook: {name:'Rookback', hp:30, move:'Bash', damage:5, trait:'Burrows through soft earth', rescue:'Rookback braces the cracked span while the last ferry hands scramble to shore.'},
  silt: {name:'Siltfin', hp:27, move:'Tail Sweep', damage:5, trait:'Swims without gear', rescue:'Siltfin dives through the current and guides the trapped ferry hands to the steps.'},
  emberfin: {name:'Emberfin Pup', hp:28, move:'Paw Strike', damage:4, trait:'Water / Fire / Ice · swims without gear', rescue:'Emberfin watches from the riverbank.'},
  kite: {name:'Kitehare', hp:25, move:'Swoop', damage:6, trait:'Glides across ravines', rescue:'Kitehare carries a rescue line across the broken span. The stranded ferry hands climb to safety.'},
};
export function companionFor(save){
  const base=companions[save.companion];
  if(!base)return null;
  const progress=companionProgress(save);
  if(save.companion==='emberfin'&&progress.stage==='adolescent')return {...base,name:'Emberfin Adolescent'};
  return save.companion==='rook'&&progress.stage==='adult'
    ? {...base,name:'Rookback Adult',hp:38,speed:68} : save.companion==='rook'
      ? {...base,name:'Rookback Cub'} : base;
}
import {SPELL_CARDS,playElementalSpell} from './companions/spell-cards.mjs';
export const cards = {
  ...SPELL_CARDS,
  focus:{name:'Iron Resolve',type:'Spell',cost:1,text:'Give your companion Fierce. Its next strike deals +4.',status:'Fierce',turns:1},
  brace:{name:'Stone Ward',type:'Spell',cost:1,text:'Give your companion Braced for 2 rounds. Reduces incoming damage by 4.',status:'Braced',turns:2},
  moss:{name:'Moss Renewal',type:'Spell',cost:1,text:'Give your companion Regrowth. Heal 4 at the start of each of its next 2 turns.',status:'Regrowth',turns:2},
  dim:{name:'Dimming Mist',type:'Spell',cost:1,text:'Give the rival companion Weakened for 2 rounds. Its strikes deal 3 less.',status:'Weakened',turns:2,target:'enemy'},
  fury:{name:'Ember Courage',type:'Spell',cost:2,text:'Give your companion Fierce and Braced for 2 rounds.',status:'Fierce',turns:2,second:'Braced'},
  renewal:{name:'Honeybloom',type:'Spell',cost:1,text:'Give your companion Regrowth for 3 turns.',status:'Regrowth',turns:3},
  shield:{name:'Bark Shield',type:'Equipment',cost:1,text:'Attach a shield. Take 2 less damage per hit.',slot:'Shield',guard:2},
  armor:{name:'Slate Armor',type:'Equipment',cost:2,text:'Fit armor to your companion. Take 3 less damage per hit.',slot:'Armor',guard:3},
  claws:{name:'Flint Claws',type:'Equipment',cost:2,text:'Attach flint claws. Strikes deal +2 damage.',slot:'Weapon',boost:2},
  wing:{name:'Skyframe',type:'Equipment',cost:1,text:'Attach glider wings. Cross marked ravines and add +1 strike damage when played in a duel.',slot:'Travel',travel:'fly',boost:1},
  fin:{name:'Reed Snorkel',type:'Equipment',cost:1,text:'Fit a snorkel and swim harness. Swim in river tiles and take 1 less damage when played in a duel.',slot:'Travel',travel:'swim',guard:1},
  steel:{name:'Warden’s Buckler',type:'Equipment',cost:2,text:'Attach a reinforced shield. Take 4 less damage per hit.',slot:'Shield',guard:4},
};
export const opponents=[
  {id:'kiln',name:'Mara',beast:'Kilnback',rank:'Trail Warden',x:19,y:8,hp:18,base:4,deck:['fin','claws','fury'],palette:['#9f4c43','#dc8961','#f2b76c']},
  {id:'ford',name:'Orin',beast:'Reedback',rank:'Ford Warden',x:23,y:9,hp:22,base:5,deck:['wing','dim','armor'],palette:['#396460','#69a491','#a0d0a3']},
  {id:'keep',name:'Sera',beast:'Ironmane',rank:'Gate Warden',x:28,y:8,hp:26,base:6,deck:['steel','renewal','wing'],palette:['#45465c','#757593','#b7a7c3']},
];
export const startingDeck=['focus','focus','brace','moss','shield','armor','dim'];
export const start={x:6,y:15};
export const gate={x:31,y:8};
export const town={x:38,y:8};
export const worldWidth=46;
export const worldDepth=22;

export function fresh(){
  return {position:{...start},mapLayout:2,stage:'town',player:null,bridge:null,companion:null,deck:[...startingDeck],gear:null,wins:[],pending:null,complete:false,coins:50,playerHealth:30,companionHealth:null,companionProgress:{}};
}
export function reward(save,opponentId,cardId){
  const o=opponents.find(item=>item.id===opponentId);
  if(!o?.deck.includes(cardId)||save.pending!==opponentId||save.wins.includes(opponentId))return false;
  save.deck.push(cardId);
  if(cards[cardId].travel&&!save.gear)save.gear=cardId;
  save.wins.push(opponentId);
  save.coins=(save.coins??50)+20;
  save.pending=null;
  awardCompanionLevels(save);
  return true;
}
function shuffle(array,rng){
  const result=[...array];
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
export function duel(opponent,deck,companionId,rng=Math.random,save=null){
  const snapshot={companion:companionId,companionProgress:save?.companionProgress};
  const data=companionFor(snapshot), progress=companionProgress(snapshot);
  const skills=battleLoadout(companionId,progress);
  const b={opponent,companionId,data,progress,skills,hp:data.hp,foe:opponent.hp,energy:3,struck:false,round:0,
    deck:shuffle(deck,rng),hand:[],discard:[],gear:{},foeGear:{},status:{},foeStatus:{},state:'playing'};
  draw(b,rng);
  return b;
}
function draw(b,rng){
  while(b.hand.length<4){
    if(!b.deck.length){
      if(!b.discard.length)return;
      b.deck=shuffle(b.discard,rng);
      b.discard=[];
    }
    b.hand.push(b.deck.pop());
  }
}
function applySpell(card,status){
  status[card.status]=Math.max(status[card.status]||0,card.turns);
  if(card.second)status[card.second]=Math.max(status[card.second]||0,card.turns);
}
function equip(id,gear){
  const slot=cards[id].slot;
  const replaced=gear[slot];
  gear[slot]=id;
  return replaced;
}
function total(gear,property){
  return Object.values(gear).reduce((sum,id)=>sum+(cards[id][property]||0),0);
}
function damage(base,sourceGear,sourceStatus,targetGear,targetStatus){
  return Math.max(1,base+total(sourceGear,'boost')+(sourceStatus.Fierce?4:0)-
    (sourceStatus.Weakened?3:0)-total(targetGear,'guard')-(targetStatus.Braced?4:0));
}
export function playCard(b,index){
  const id=b.hand[index],card=cards[id];
  if(b.state!=='playing'||!card||card.cost>b.energy)return null;
  b.energy-=card.cost;
  b.hand.splice(index,1);
  if(card.type==='Equipment'){
    const removed=equip(id,b.gear);
    if(removed)b.discard.push(removed);
    return `${b.data.name} equips ${card.name}.`;
  }
  b.discard.push(id);
  if(card.effect)return playElementalSpell(b,card);
  applySpell(card,card.target==='enemy'?b.foeStatus:b.status);
  return `${card.target==='enemy'?b.opponent.beast:b.data.name} gains ${card.status}${card.second?' and '+card.second:''}.`;
}
export function strike(b){
  if(b.state!=='playing'||b.struck||b.energy<1)return null;
  b.energy--;
  b.struck=true;
  const amount=damage(b.data.damage,b.gear,b.status,b.foeGear,b.foeStatus);
  delete b.status.Fierce;
  b.foe=Math.max(0,b.foe-amount);
  if(!b.foe)b.state='won';
  return `${b.data.name} uses ${b.data.move} for ${amount} damage.`;
}
export function useSkill(b,id){
  return applyCompanionSkill(b,id,amount=>damage(amount,b.gear,b.status,b.foeGear,b.foeStatus));
}
export function intent(b){
  const id=b.opponent.deck[b.round%b.opponent.deck.length],card=cards[id];
  const foeGear={...b.foeGear},foeStatus={...b.foeStatus},status={...b.status};
  if(card.type==='Equipment')equip(id,foeGear);
  else applySpell(card,card.target==='enemy'?status:foeStatus);
  const attack=damage(b.opponent.base,foeGear,foeStatus,b.gear,status);
  return {card,foeGear,foeStatus,status,attack,damage:nextEnemyDamage({status,foeStatus},attack),
    skipped:Boolean(foeStatus.Frozen||foeStatus.Fear)};
}
function decay(status,keys){
  for(const key of keys)if(status[key] && --status[key]===0)delete status[key];
}
export function endTurn(b,rng=Math.random){
  if(b.state!=='playing')return null;
  decay(b.status,['Weakened']);
  decay(b.foeStatus,['Braced']);
  if(b.foeStatus.Burning&&!b.foeStatus.Wet){
    b.foe=Math.max(0,b.foe-2);
    if(!b.foe){b.state='won';return `${b.opponent.beast} is overcome by the embers.`;}
  }
  const move=intent(b);
  if(!move.skipped){
    b.foeGear=move.foeGear;
    b.foeStatus=move.foeStatus;
    b.status=move.status;
  }
  if(!move.skipped&&b.foeStatus.Regrowth)b.foe=Math.min(b.opponent.hp,b.foe+4);
  const braced=b.status.BasaltBrace&&!move.skipped&&move.attack>0;
  if(braced){delete b.status.BasaltBrace;b.status.Stoked=2;}
  b.hp=Math.max(0,b.hp-move.damage);
  delete b.foeStatus.Fierce;
  decay(b.foeStatus,['Regrowth','Weakened','Wet','Burning','Fear','Frozen','OffBalance']);
  decay(b.status,['Braced','Fierce','EarthWall','SteamVeil','Stoked']);
  if(!move.skipped)delete b.status.BoulderGuard;
  if(!b.hp){
    b.state='lost';
    return `${b.opponent.beast} wins the duel.`;
  }
  b.round++;
  b.discard.push(...b.hand);
  b.hand=[];
  b.energy=3;
  b.struck=false;
  if(b.status.Regrowth)b.hp=Math.min(b.data.hp,b.hp+4);
  decay(b.status,['Regrowth']);
  draw(b,rng);
  return move.skipped?`${b.opponent.beast} loses its action. Your turn.`
    : `${b.opponent.beast} uses ${move.card.name} and strikes for ${move.damage}. Your turn.`;
}

const alderwickHouses=new Set(['2,18','6,19','10,19','13,18']);
const honeyPotHouses=new Set(['34,5','38,5','42,5','34,13','38,14','42,13']);
export function tile(x,y){
  if(x<=0||x>=worldWidth-1||y<=0||y>=worldDepth-1)return 'tree';
  if(x===16||x===17)return y===8||y===9?'bridge':'water';
  if(x===31)return y===8||y===9?'gate':'wall';
  if(x>=32){
    if(honeyPotHouses.has(`${x},${y}`))return 'house';
    if((x===43&&y===7)||(x===42&&y===11))return 'apiary';
    if((x===34&&y===7)||(x===40&&y===11))return 'stall';
    if(x===35&&y===11)return 'garden';
    if(x===33&&y===7)return 'sign';
    if(x>=34&&x<=42&&y>=6&&y<=12)return 'town';
    if(y===8||y===9)return 'path';
    return y<=3||y>=16?'tree':'grass';
  }
  if(townFootprint(x,y)||alderwickHouses.has(`${x},${y}`))return 'house';
  if((x===3&&y===14)||(x===12&&y===15))return 'stall';
  if(x===4&&y===15)return 'well';
  if((x===3&&y===17)||(x===11&&y===17))return 'garden';
  if((x===2&&y===14)||(x===13&&y===12))return 'bench';
  if(x===13&&y===11)return 'sign';
  if(x>=2&&x<=13&&y>=11&&y<=18)return 'market';
  if((x===21||x===22)&&y===6)return 'gap';
  if(x===12&&y===9)return 'burrow';
  if((x===10&&y>=8&&y<=12)||((y===8||y===9)&&x>=10&&x<=30)||(x===14&&y>=5&&y<=8))return 'path';
  if((x>=1&&x<=4&&y>=2&&y<=7)||(x>=7&&x<=9&&y>=1&&y<=6)||
      (x>=19&&x<=30&&y>=2&&y<=5)||(x>=19&&x<=30&&y>=13&&y<=20)||
      (x>=25&&x<=27&&y===7)||(x<=14&&y===20))return 'tree';
  if((x===9&&y===8)||(x===19&&y===10)||(x===24&&y===6)||(x===22&&y===11)||(x===27&&y===10))return 'rock';
  return 'grass';
}
export function passable(x,y,save){
  const t=tile(x,y);
  const gear=cards[save.gear]?.travel;
  if(['tree','wall','rock','house','well','stall','bench','garden','apiary','sign'].includes(t)||
      people.some(person=>person.x===x&&person.y===y)||
      opponents.some(enemy=>enemy.x===x&&enemy.y===y))return false;
  if(t==='bridge')return save.stage==='trail'&&y===9;
  if(t==='water')return save.stage==='trail'&&((save.companion==='silt'||save.companion==='emberfin')||gear==='swim');
  if(t==='gap')return save.companion==='kite'||gear==='fly';
  if(t==='burrow')return save.companion==='rook';
  if(t==='gate')return save.wins.length===opponents.length;
  return true;
}
export function companionStep(old,next,current,save){
  const ground=tile(next.x,next.y);
  if(!save.companion||['bridge','gate','water','gap','burrow'].includes(ground))return old;
  const dx=next.x-old.x,dy=next.y-old.y;
  const sides=[{x:next.x+dy,y:next.y-dx},{x:next.x-dy,y:next.y+dx}];
  return sides.filter(p=>companionCanRoam(p,save)).sort((a,b)=>distance(a,current)-distance(b,current))[0]||old;
}
export function companionCanRoam({x,y},save){
  return ['grass','path','market','town'].includes(tile(x,y))&&passable(x,y,save);
}
export function idleCompanionStep(current,save){
  const player=save.position;
  const options=adjacent(current).filter(p=>distance(p,player)<=2&&distance(p,player)>0&&companionCanRoam(p,save));
  return options.length?options[Math.floor(Math.random()*options.length)]:current;
}
export function activeTravel(save,point){
  const ground=tile(point.x,point.y);
  return save.gear==='fin'&&ground==='water'||save.gear==='wing'&&ground==='gap'?save.gear:null;
}
export function migratePosition(save){
  if(save.complete)return {...town};
  if(save.mapLayout===2&&passable(save.position.x,save.position.y,save))return save.position;
  const {x,y}=save.position;
  const target=save.mapLayout===2?save.position:{x:x>=29?x+6:x>=10?x+4:x,y};
  const safe=p=>passable(p.x,p.y,save)&&!['water','gap','burrow'].includes(tile(p.x,p.y));
  if(safe(target))return target;
  for(let radius=1;radius<=3;radius++){
    for(let dx=-radius;dx<=radius;dx++){
      const dy=radius-Math.abs(dx);
      for(const sign of [-1,1]){
        const point={x:target.x+dx,y:target.y+dy*sign};
        if(safe(point))return point;
      }
    }
  }
  return {...start};
}
export function challengerAt(position,save){
  if(save.stage!=='trail')return;
  const ground=tile(position.x,position.y);
  if(!['path','grass','bridge'].includes(ground))return;
  return opponents.find(o=>!save.wins.includes(o.id)&&
    Math.abs(position.x-o.x)+Math.abs(position.y-o.y)<=1);
}
