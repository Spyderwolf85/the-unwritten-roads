import {Evolution, ROOKBACK_RULE, EMBERFIN_PUP_RULE} from './evolution.mjs';

// Chapter One has three first victories. Review tuning reaches 16 after
// those wins, with one level per rematch to let a deferred offer return.
export const FIRST_VICTORY_LEVELS=5;
export const REMATCH_LEVELS=1;
export const XP_PER_LEVEL=10;
const validLevel=n=>Number.isSafeInteger(n)&&n>0;

export function companionProgress(save,id=save.companion) {
  if(!id) return {level:1,stage:null,resolvedLevel:0};
  const raw=Object.hasOwn(save.companionProgress??{},id)?save.companionProgress[id]:null;
  const stage=id==='rook'?(raw?.stage==='adult'?'adult':'cub'):id==='emberfin'?(['pup','adolescent','prime'].includes(raw?.stage)?raw.stage:'pup'):null;
  const level=validLevel(raw?.level)?raw.level:1;
  const baseXP=(level-1)*XP_PER_LEVEL;
  const xp=Number.isSafeInteger(raw?.xp)&&raw.xp>=baseXP&&raw.xp<baseXP+XP_PER_LEVEL?raw.xp:baseXP;
  return {level,xp,stage,resolvedLevel:validLevel(raw?.resolvedLevel)?Math.min(raw.resolvedLevel,level):0};
}
export function writeProgress(save,id,value) {
  save.companionProgress={...save.companionProgress,[id]:value};
}
export function migrateCompanionProgress(save) {
  if(!save.companion||Object.hasOwn(save.companionProgress??{},save.companion)) return save;
  const state=companionProgress(save);
  const wins=new Set(save.wins??[]);
  const earned=wins.size*FIRST_VICTORY_LEVELS;
  writeProgress(save,save.companion,{...state,level:1+earned,xp:earned*XP_PER_LEVEL});
  return save;
}
export function awardCompanionLevels(save,rematch=false) {
  const id=save.companion;
  if(!id)return null;
  const state=companionProgress(save,id);
  const xp=state.xp+(rematch?REMATCH_LEVELS:FIRST_VICTORY_LEVELS)*XP_PER_LEVEL;
  const next={...state,level:1+Math.floor(xp/XP_PER_LEVEL),xp};
  writeProgress(save,id,next);
  return next;
}
export function companionEvolution(save,onSave=()=>{}) {
  const id=save.companion;
  const current=companionProgress(save,id);
  const rule=id==='rook'?ROOKBACK_RULE:id==='emberfin'?EMBERFIN_PUP_RULE:null;
  if(!rule||![rule.from,rule.to].includes(current.stage))return null;
  return new Evolution(current,{rule,save:state=>{
    const previous=save.companionProgress;
    writeProgress(save,id,{...state,xp:current.xp+(state.level-current.level)*XP_PER_LEVEL});
    try {onSave();} catch(error) {save.companionProgress=previous;throw error;}
  }});
}
export const rookbackEvolution=(save,onSave)=>save.companion==='rook'?companionEvolution(save,onSave):null;
