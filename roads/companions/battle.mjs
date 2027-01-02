import {COMPANION_PROFILES,castOrigin} from './catalog.mjs';

const skill=(name,cost,text,fields={})=>Object.freeze({name,cost,text,...fields});
export const BATTLE_SKILLS=Object.freeze({
  stoneBash:skill('Stone Bash',1,'Strike with a basalt paw.',{damage:9,sourceDamage:90}),
  boulderGuard:skill('Boulder Guard',1,'Shield your companion through the next opposing turn.',{guard:5}),
  guardianRoar:skill('Guardian’s Roar',2,'Frighten a weaker enemy. Other enemies lose their next action.',{fear:1}),
  earthWall:skill('Earth Wall',2,'Raise basalt walls in front and on both sides. Cover for two opposing turns.',{wall:2}),
  fireball:skill('Fireball',2,'Launch a burning orb from the mouth.',{damage:7,burn:2}),
  basaltBrace:skill('Basalt Brace',1,'Reduce the next incoming hit and stoke Ember Spit.',{brace:1}),
  emberSpit:skill('Ember Spit',1,'Spit a short burst of embers. Dry foes burn.',{damage:3,burn:2}),
  waterJet:skill('Water Jet',1,'Wet the enemy, put out burns, and reduce its next attack.',{damage:3,wet:2,push:1}),
  tailSweep:skill('Tail Sweep',1,'Knock the enemy off balance and weaken its next attack.',{damage:6,push:1}),
  steamVeil:skill('Steam Veil',1,'Obscure Emberfin for the next opposing attack.',{veil:1}),
  waterCannon:skill('Water Cannon',2,'Drive the enemy back with a focused blast and put out burns.',{damage:5,wet:2,push:1}),
  volcanicBreath:skill('Volcanic Breath',2,'Burn dry enemies with a cone of heat.',{damage:6,burn:3}),
  glacialBeam:skill('Glacial Beam',2,'Slow the enemy. A soaked enemy freezes for its next action.',{damage:5,chill:1}),
});
export function battleLoadout(id,progress) {
  const p=COMPANION_PROFILES[id];
  if(!p)return [];
  const ids=p.loadouts[progress.stage]??[];
  return ids.map(skillId=>{
    const spec=BATTLE_SKILLS[skillId];
    const cub=skillId==='stoneBash'&&progress.stage==='cub';
    // Level six is earned at the first Warden in this review build.
    const locked=id==='emberfin'&&skillId!=='waterCannon'&&skillId!=='volcanicBreath'&&skillId!=='glacialBeam'
      &&!p.starters.includes(skillId)&&progress.level<6;
    return {id:skillId,...spec,...(cub?{damage:3,sourceDamage:30}:{}),
      ...(skillId==='boulderGuard'&&progress.stage==='cub'?{guard:3}:{}),
      locked,origin:castOrigin(id,skillId)};
  });
}
export function nextEnemyDamage(b,base) {
  if(b.foeStatus.Frozen||b.foeStatus.Fear)return 0;
  let d=base;
  if(b.foeStatus.OffBalance)d=Math.max(1,d-2);
  if(b.status.SteamVeil)d=Math.max(0,d-3);
  if(b.status.BasaltBrace)d=d>0?Math.max(1,Math.floor(d*.35)):0;
  if(b.status.EarthWall)d=Math.max(0,d-3);
  return Math.max(0,d-(b.status.BoulderGuard??0));
}
export function applyCompanionSkill(b,id,computeDamage) {
  const move=b.skills.find(s=>s.id===id);
  if(!move||move.locked||b.state!=='playing'||b.struck||b.energy<move.cost)return null;
  b.energy-=move.cost;
  b.struck=true;
  const ally=b.status,foe=b.foeStatus;
  let damage=0;
  if(move.damage) {
    damage=computeDamage(move.damage);
    if(id==='emberSpit'&&ally.Stoked) {
      damage+=2;
      delete ally.Stoked;
    }
    delete ally.Fierce;
    b.foe=Math.max(0,b.foe-damage);
  }
  if(move.brace)ally.BasaltBrace=move.brace;
  if(move.guard)ally.BoulderGuard=move.guard;
  if(move.wall)ally.EarthWall=move.wall;
  if(move.veil)ally.SteamVeil=move.veil;
  if(move.wet){foe.Wet=move.wet;delete foe.Burning;}
  if(move.burn&&!foe.Wet)foe.Burning=move.burn;
  if(move.push)foe.OffBalance=move.push;
  if(move.chill) {
    if(foe.Wet)foe.Frozen=move.chill;
    else foe.OffBalance=move.chill;
  }
  if(move.fear) {
    if(b.foe<=Math.floor(b.opponent.hp/4)) {
      foe.Fled=1;
      b.foe=0;
    } else foe.Fear=move.fear;
  }
  if(!b.foe)b.state='won';
  b.lastSkill=move;
  const route=move.origin?.kind==='mouth'?' from the mouth':move.origin?.kind==='midpoint'?' from between the forepaws':'';
  return `${b.data.name} uses ${move.name}${route}${damage?` for ${damage} damage`:''}.${foe.Fled?' The rival retreats.':''}`;
}
