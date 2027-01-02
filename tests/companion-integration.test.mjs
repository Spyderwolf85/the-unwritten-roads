import assert from 'node:assert/strict';
import test from 'node:test';
import {companions,companionFor,duel,endTurn,fresh,intent,opponents,passable,reward,startingDeck,strike,useSkill} from '../roads/rules.js';
import {awardCompanionLevels, companionProgress, migrateCompanionProgress,rookbackEvolution} from '../roads/companions/progress.mjs';
import {castOrigin,COMPANION_PROFILES} from '../roads/companions/catalog.mjs';
import {evolutionBeat} from '../roads/companions/evolution-beats.mjs';
const rng=()=>.31;
function fight(id,stage,level=1,enemy=opponents[0]){
  return duel(enemy,startingDeck,id,rng,{companionProgress:{[id]:{stage,level}}});
}
test('legacy starters retain IDs, equipment, cards and save state',()=>{
  assert.deepEqual(Object.keys(companions).sort(),['emberfin','kite','rook','silt']);
  const s={...fresh(),companion:'rook',wins:['kiln','ford','keep'],coins:92,companionHealth:9};
  delete s.companionProgress;
  migrateCompanionProgress(s);
  assert.equal(s.coins,92);
  assert.equal(s.companionHealth,9);
  assert.deepEqual(s.deck,startingDeck);
  assert.equal(rookbackEvolution(s).phase,'offered');
  assert.equal(companionProgress(s).stage,'cub');
});
test('three first wins reach level 16 without duplicating rewards',()=>{
  const s={...fresh(),companion:'rook'};
  migrateCompanionProgress(s);
  for(const [i,o] of opponents.entries()){
    s.pending=o.id;
    assert(reward(s,o.id,o.deck[0]));
    assert(!reward(s,o.id,o.deck[0]));
    assert.equal(companionProgress(s).level,1+(i+1)*5);
  }
  assert.equal(s.coins,110);
  assert.equal(rookbackEvolution(s).phase,'offered');
});
test('interrupt at adult reveal, reoffer after a rematch, then save adult',()=>{
  const s={...fresh(),companion:'rook',companionProgress:{rook:{level:16,stage:'cub'}}};
  const e=rookbackEvolution(s);
  const id=e.begin();
  assert(evolutionBeat(7).adult);
  assert(!e.advance(id,7));
  assert(e.interrupt(id));
  assert(!e.advance(id,10));
  assert.equal(rookbackEvolution(s).phase,'waiting');
  awardCompanionLevels(s,true);
  const reloaded=JSON.parse(JSON.stringify(s));
  const next=rookbackEvolution(reloaded);
  assert.equal(next.phase,'offered');
  assert(next.advance(next.begin(),9.6));
  assert.equal(companionFor(reloaded).name,'Rookback Adult');
  assert.equal(companionFor(reloaded).speed,68);
  assert.equal(rookbackEvolution(reloaded).phase,'evolved');
});
test('Rookback cub has just two draft moves and no adult access',()=>{
  const b=fight('rook','cub');
  assert.deepEqual(b.skills.map(s=>s.id),['stoneBash','boulderGuard']);
  assert.equal(useSkill(b,'guardianRoar'),null);
  assert.equal(useSkill(b,'earthWall'),null);
  assert.equal(useSkill(b,'fireball'),null);
  assert.equal(b.skills[0].sourceDamage,30);
  assert.equal(b.skills[0].damage,3);
  assert(useSkill(b,'boulderGuard'));
  assert.equal(intent(b).damage,1);
  assert.equal(strike(b),null);
  assert(endTurn(b,rng));
  assert.equal(b.status.BoulderGuard,undefined);
});
test('adult attacks, defense, fear and distinct casting routes',()=>{
  const b=fight('rook','adult',16);
  assert.equal(b.skills[0].sourceDamage,90);
  assert.equal(b.skills[0].damage,9);
  assert.equal(useSkill(b,'stoneBash').includes('9 damage'),true);
  assert.equal(b.foe,9);
  assert.equal(castOrigin('rook','fireball').kind,'mouth');
  assert.deepEqual(castOrigin('rook','earthWall').sockets,['SpellHand.L','SpellHand.R']);
  const guarded=fight('rook','adult',16);
  assert(useSkill(guarded,'earthWall').includes('between the forepaws'));
  assert.equal(guarded.status.EarthWall,2);
  endTurn(guarded,rng);
  assert.equal(guarded.status.EarthWall,1);
  const fear=fight('rook','adult',16);
  assert(useSkill(fear,'guardianRoar'));
  assert.equal(intent(fear).skipped,true);
  const hp=fear.hp;
  endTurn(fear,rng);
  assert.equal(fear.hp,hp);
  assert.equal(intent(fear).skipped,false);
});
test('Emberfin starter moves, training unlocks, and wet/fire/ice interactions',()=>{
  assert.deepEqual(COMPANION_PROFILES.emberfin.forms,['pup','adolescent','prime']);
  assert.equal(passable(16,10,{stage:'trail',companion:'emberfin',wins:[]}),true);
  const b=fight('emberfin','pup');
  assert.equal(useSkill(b,'tailSweep'),null);
  assert.equal(useSkill(b,'steamVeil'),null);
  b.foeStatus.Burning=2;
  assert(useSkill(b,'waterJet'));
  assert.equal(b.foeStatus.Burning,undefined);
  assert.equal(b.foeStatus.Wet,2);
  endTurn(b,rng);
  assert(useSkill(b,'glacialBeam').includes('from the mouth'));
  assert.equal(intent(b).skipped,true);
  const trained=fight('emberfin','pup',6);
  assert(useSkill(trained,'steamVeil'));
  const tail=fight('emberfin','pup',6);
  assert(useSkill(tail,'tailSweep'));
  const brace=fight('emberfin','pup');
  assert(useSkill(brace,'basaltBrace'));
  endTurn(brace,rng);
  assert.equal(brace.status.Stoked,1);
  assert(useSkill(brace,'emberSpit').includes('4 damage'));
});

import {playCard} from '../roads/rules.js';
import {shopStock} from '../roads/town.js';
test('new Spell Forge cards are purchasable without replacing the starter deck',()=>{
  assert.equal(Object.keys(shopStock).filter(id=>id.startsWith('spell')).length,10);
  assert(startingDeck.every(id=>!id.startsWith('spell')));
  const b=fight('rook','cub');
  b.hand=['spellWater','spellIceFormation'];
  assert(playCard(b,0).includes('Water Cannon'));
  assert.equal(b.energy,1);
  assert.equal(b.foeStatus.Wet,2);
  assert(playCard(b,0).includes('Ice Formation'));
  assert.equal(intent(b).skipped,true);
  assert.equal(b.struck,false);
});

import {companionEvolution,XP_PER_LEVEL} from '../roads/companions/progress.mjs';
import {cocoonBeat} from '../roads/companions/cocoon.mjs';
import {emberBeat} from '../roads/companions/emberfin-beats.mjs';
test('Emberfin reaches her lava-river offer at 10 and suspending saves the same offer',()=>{
 const save={...fresh(),companion:'emberfin',companionProgress:{emberfin:{level:9,stage:'pup'}}};
 assert.equal(companionEvolution(save).phase,'waiting');
 awardCompanionLevels(save,true);
 assert.equal(companionProgress(save).xp,9*XP_PER_LEVEL);
 const e=companionEvolution(save);
 const id=e.begin();
 assert(emberBeat(10).grown);
 assert(!e.advance(id,10));
 assert(e.suspend(id));
 assert.equal(companionEvolution(save).phase,'offered');
 assert(!e.advance(id,20));
 const retry=e.begin();
 assert(e.advance(retry,12.8));
 assert.equal(companionFor(save).name,'Emberfin Adolescent');
 assert.equal(companionEvolution(save).phase,'evolved');
 save.companionProgress.emberfin.stage='prime';
 assert.equal(companionEvolution(save),null);
});
test('unattended stops preserve the Rookback offer and the adult reveal is not the commit',()=>{
 const save={...fresh(),companion:'rook',companionProgress:{rook:{level:16,stage:'cub'}}};
 const e=companionEvolution(save);
 const attempt=e.begin();
 assert(cocoonBeat(6).adult);
 assert(!e.advance(attempt,6));
 assert(e.suspend(attempt));
 assert.equal(companionEvolution(save).phase,'offered');
 assert.equal(companionProgress(save).resolvedLevel,0);
});
