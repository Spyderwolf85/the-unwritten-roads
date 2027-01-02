// Shared species and origin contract. Game turn tuning lives in battle.mjs.
// The real-time abilities remain in Studio Spell Forge, drafts #29 and #30.
const skills = (...list) => Object.freeze(list);
export const COMPANION_PROFILES = Object.freeze({
  rook: Object.freeze({
    name: 'Rookback',
    affinity: 'Ground / Steel',
    forms: skills('cub','adult'),
    adultSpeed: 68,
    loadouts: Object.freeze({
      cub: skills('stoneBash','boulderGuard'),
      adult: skills('stoneBash','boulderGuard','guardianRoar','earthWall','fireball'),
    }),
  }),
  emberfin: Object.freeze({
    name: 'Emberfin',
    affinity: 'Water / Fire / Ice',
    forms: skills('pup','adolescent','prime'),
    loadouts: Object.freeze({
      pup: skills('basaltBrace','emberSpit','waterJet','tailSweep','steamVeil',
        'waterCannon','volcanicBreath','glacialBeam'),
      adolescent: skills('basaltBrace','emberSpit','waterJet','tailSweep','steamVeil',
        'waterCannon','volcanicBreath','glacialBeam')
    }),
    starters: skills('basaltBrace','emberSpit','waterJet'),
  }),
});
export const FOREPAW_SOCKETS=skills('SpellHand.L','SpellHand.R');
export const MOUTH_SOCKET='MouthSocket';
const emberMouth=skills('emberSpit','waterJet','waterCannon','volcanicBreath','glacialBeam');
const physical=skills('basaltBrace','tailSweep','stoneBash','boulderGuard','guardianRoar','steamVeil');
export function castOrigin(species,skill) {
  if(physical.includes(skill))return {kind:'body',sockets:[]};
  if(species==='rook')return skill==='fireball'
    ? {kind:'mouth',sockets:[MOUTH_SOCKET]} : {kind:'midpoint',sockets:FOREPAW_SOCKETS};
  if(species==='emberfin'&&emberMouth.includes(skill))return {kind:'mouth',sockets:[MOUTH_SOCKET]};
  return null;
}
// Prime is registered for compatibility. Its unlock rule is pending.
