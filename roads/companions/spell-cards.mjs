// Turn-based review prices and numbers. These effects map the existing
// Studio Spell Forge spells into the PWA's energy and enemy-action system.
const card=(name, cost, coins, effect, text, tuning)=>Object.freeze({
  name,cost,coins,effect,text,type:'Spell',...tuning
});
export const SPELL_CARDS=Object.freeze({
  spellFireball:card('Fireball',2,24,'Fire','Deal 5 damage and burn a dry foe.',{damage:5,burn:2}),
  spellArrow:card('Psychic Arrow',1,16,'Mind','Deal 3 damage with a guided projectile.',{damage:3}),
  spellWater:card('Water Cannon',2,22,'Water','Deal 4 damage, wet the foe, and reduce its next attack.',{damage:4,wet:2,push:1}),
  spellIceFormation:card('Ice Formation',1,17,'Frost','Freeze a wet foe or reduce its next attack.',{freeze:1}),
  spellIceShard:card('Ice Shard',2,21,'Frost','Deal 4 damage and freeze a wet foe.',{damage:4,freeze:1}),
  spellWindGust:card('Wind Gust',1,16,'Wind','Reduce the enemy’s next attack.',{push:1}),
  spellTelekinesis:card('Telekinesis',2,25,'Mind','Hold the enemy through its next action.',{hold:1}),
  spellTornado:card('Tornado',3,34,'Wind','Deal 5 damage and leave the enemy off balance.',{damage:5,push:2}),
  spellEarth:card('Earth Manipulation',2,24,'Earth','Raise cover for the next two enemy turns.',{wall:2}),
  spellVolcano:card('Volcanic Eruption',3,36,'Earth / Fire','Deal 7 damage and burn a dry foe.',{damage:7,burn:3}),
});
export const SPELL_STOCK=Object.freeze(Object.fromEntries(
  Object.entries(SPELL_CARDS).map(([id,card])=>[id,card.coins])
));
export function playElementalSpell(b,card){
  const foe=b.foeStatus;
  if(card.damage)b.foe=Math.max(0,b.foe-card.damage);
  if(card.wet){foe.Wet=card.wet;delete foe.Burning;}
  if(card.burn&&!foe.Wet)foe.Burning=card.burn;
  if(card.push)foe.OffBalance=Math.max(foe.OffBalance??0,card.push);
  if(card.freeze){
    if(foe.Wet)foe.Frozen=card.freeze;
    else foe.OffBalance=Math.max(foe.OffBalance??0,card.freeze);
  }
  if(card.hold)foe.Frozen=Math.max(foe.Frozen??0,card.hold);
  if(card.wall)b.status.EarthWall=Math.max(b.status.EarthWall??0,card.wall);
  if(!b.foe)b.state='won';
  return `You cast ${card.name}${card.damage?` for ${card.damage} damage`:''}.`;
}
