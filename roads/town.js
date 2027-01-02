import {SPELL_STOCK} from './companions/spell-cards.mjs';
// Alderwick's exterior doors and interior collision share this data.
export const buildings = [
  {id:'home', name:'Market House', x:2, y:10, color:'#865743', room:'Two bedrooms and a shared sitting room'},
  {id:'office', name:'Town Office', x:5, y:10, color:'#485e51', room:'Alderwick records and local notices'},
  {id:'shop', name:'Card Shop', x:8, y:10, color:'#674b66', room:'Cards for your deck'},
  {id:'clinic', name:'Medical Center', x:12, y:10, color:'#55788a', room:'Treatment for you and your companion'},
];

export const doorAt = (x,y) => buildings.find(b=>b.x===x&&b.y===y);
export const entryAt = (x,y) => buildings.find(b=>b.x===x&&b.y+1===y);
export const townFootprint = (x,y) => buildings.some(b=>b.y===y&&Math.abs(b.x-x)<=1);

export const entry = {x:4,y:6};
export const interiorExit = {x:4,y:7};
export const shopStock = {fury:22, renewal:18, shield:16, claws:24,...SPELL_STOCK};
export const maxPlayerHealth = 30;

export const plans = {
  home: [
    '#########',
    '#B..#..B#',
    '#...#...#',
    '##.###.##',
    '#F.....V#',
    '#.S...T.#',
    '#.......#',
    '####.####',
  ],
  office: [
    '#########',
    '#L.....L#',
    '#...D...#',
    '#.......#',
    '#.T...S.#',
    '#.......#',
    '#.......#',
    '####.####',
  ],
  shop: [
    '#########',
    '#LL...LL#',
    '#...C...#',
    '#.......#',
    '#.T...T.#',
    '#.......#',
    '#.......#',
    '####.####',
  ],
  clinic: [
    '#########',
    '#B.#.#.B#',
    '#..P.P..#',
    '#...H...#',
    '#.......#',
    '#.S...L.#',
    '#.......#',
    '####.####',
  ],
};

export const interiorTile = (id,x,y) => plans[id]?.[y]?.[x] || '#';
export const interiorPassable = (id,x,y) => interiorTile(id,x,y)==='.';
export const distance = (a,b) => Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
export const adjacent = ({x,y}) => [{x:x+1,y},{x:x-1,y},{x,y:y+1},{x,y:y-1}];

export function nextCompanionStep(from, target, canEnter, radius=6){
  if(distance(from,target)===0)return from;
  const queue=[{point:from,first:from}], seen=new Set([from.x+','+from.y]);
  let closest=queue[0];
  for(let i=0;i<queue.length;i++){
    const {point,first}=queue[i];
    if(distance(point,target)<distance(closest.point,target))closest=queue[i];
    if(distance(point,target)===0)return first;
    for(const p of adjacent(point)){
      const key=p.x+','+p.y;
      if(seen.has(key)||distance(from,p)>radius||!canEnter(p))continue;
      seen.add(key);
      queue.push({point:p,first:i===0?p:first});
    }
  }
  return closest.first;
}

export function migrateTownState(save){
  if(!Number.isSafeInteger(save.coins)||save.coins<0)save.coins=50+save.wins.length*20;
  if(!Number.isInteger(save.playerHealth)||save.playerHealth<1||save.playerHealth>maxPlayerHealth){
    save.playerHealth=maxPlayerHealth;
  }
  if(save.companionHealth!==null&&(!Number.isInteger(save.companionHealth)||save.companionHealth<1)){
    save.companionHealth=null;
  }
}
