import {activeTravel,tile, opponents, worldWidth, worldDepth, town} from 'roads/rules.js';
import {people,ceremonySite} from 'roads/story.js';

function rect(ctx,x,y,w,h,color) {
  ctx.fillStyle=color;
  ctx.fillRect(Math.round(x),Math.round(y),w,h);
}
function poly(ctx,color,points) {
  ctx.fillStyle=color;
  ctx.beginPath();
  for (const [i,[x,y]] of points.entries()) (i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
  ctx.fill();
}
function flip(ctx,x,width,mirrored) {
  ctx.translate(mirrored ? x+width : x,0);
  if (mirrored) ctx.scale(-1,1);
}
export function beast(ctx,x,y,scale=1,mirror=false,colors=['#56594e','#80816b','#aaa181'],step=0) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  flip(ctx,0,39,mirror);
  const [slate,light,edge]=colors;
  rect(ctx,1,25,35,2,'#1a2828');
  poly(ctx,'#282823',[[2,14],[0,17],[4,20],[7,19],[8,24],[14,25],[17,21],[23,21],[24,25],[31,25],[33,21],[35,20],[39,17],[39,13],[35,11],[34,8],[30,5],[22,3],[15,3],[10,5],[6,9],[4,13]]);
  poly(ctx,'#644630',[[3,15],[10,12],[24,10],[31,11],[37,14],[38,17],[33,19],[30,22],[30,24],[25,24],[23,20],[16,20],[13,24],[8,24],[7,19],[4,19]]);
  rect(ctx,10+step,20,4,4,'#896449');
  rect(ctx,26-step,20,5,4,'#866247');
  rect(ctx,11+step,23,2,1,'#c9b084');
  rect(ctx,28-step,23,2,1,'#d6bc88');
  poly(ctx,slate,[[5,14],[5,10],[11,5],[15,4],[23,4],[30,6],[34,10],[31,13],[26,17],[20,17],[16,16],[10,17]]);
  for (const [a,b] of [[9,8],[15,5],[22,6],[28,8],[6,12],[13,11],[19,10],[25,12]]) {
    poly(ctx,light,[[a,b+2],[a+3,b],[a+7,b],[a+6,b+3],[a+3,b+4],[a,b+4]]);
    rect(ctx,a+3,b,3,1,edge);
    rect(ctx,a+1,b+3,3,1,slate);
  }
  for (const [a,b] of [[11,8],[13,8],[18,5],[19,5],[23,8],[8,14],[21,12],[22,13]]) rect(ctx,a,b,2,1,'#667448');
  poly(ctx,'#9a7450',[[30,13],[34,11],[36,13],[37,15],[38,15],[38,17],[34,18],[30,16]]);
  rect(ctx,33,13,2,2,'#252821');
  rect(ctx,33,13,1,1,'#f2bd63');
  rect(ctx,37,15,2,1,'#352e28');
  rect(ctx,35,17,3,1,'#c8a67c');
  ctx.restore();
}

export function creature(ctx,id,x,y,scale=1,mirror=false) {
  if(id==='rook'){beast(ctx,x,y,scale,mirror);return;}
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  flip(ctx,0,39,mirror);
  rect(ctx,2,25,35,2,'#253433');
  if(id==='rook-adult'){
    poly(ctx,'#48483e',[[4,18],[8,7],[13,5],[15,1],[26,1],[29,6],[33,8],[36,19],[31,20],[30,25],[23,25],[22,21],[18,21],[17,25],[10,25],[9,20]]);
    poly(ctx,'#876c4c',[[15,6],[24,6],[28,11],[25,18],[16,18],[12,11]]);
    rect(ctx,22,4,2,1,'#bea67f');
  }else if(id==='silt'||id==='emberfin'||id==='emberfin-adolescent'){
    const ember=id!=='silt';
    poly(ctx,'#273d43',[[0,15],[5,13],[9,15],[13,17],[19,16],[21,12],[23,7],[25,5],[30,5],[35,8],[39,10],[39,14],[36,16],[31,16],[30,20],[27,24],[21,25],[16,24],[11,24],[7,21],[3,22],[0,20]]);
    poly(ctx,ember?'#553a32':'#588e91',[[1,16],[5,14],[10,17],[14,19],[19,18],[23,14],[23,10],[26,6],[30,6],[36,9],[38,11],[35,13],[31,13],[29,18],[26,22],[21,23],[16,22],[11,23],[7,19],[3,20],[1,19]]);
    poly(ctx,'#c5c59b',[[37,12],[33,11],[29,14],[28,19],[24,22],[20,23],[23,24],[27,23],[29,21],[31,15],[35,15]]);
    for(const [a,b] of [[8,17],[12,19],[16,20],[20,18],[23,17],[24,13],[26,9]])rect(ctx,a,b,2,1,ember?'#de743e':'#9ebeb0');
    poly(ctx,'#40747b',[[22,19],[18,21],[15,24],[23,24],[26,21]]);
    rect(ctx,31,9,2,2,'#1f3032');
    rect(ctx,31,9,1,1,'#f1d17e');
    rect(ctx,36,11,3,1,'#d5d5a6');
  }else{
    poly(ctx,'#352d29',[[3,20],[7,14],[13,10],[20,9],[24,8],[22,1],[22,0],[25,0],[30,7],[32,0],[35,0],[34,8],[37,10],[39,13],[38,16],[32,18],[31,23],[34,24],[34,25],[25,25],[23,20],[17,23],[13,25],[5,25],[5,23],[10,19]]);
    poly(ctx,'#a96743',[[5,19],[8,14],[15,11],[24,10],[24,4],[23,1],[25,2],[30,9],[33,2],[33,8],[36,11],[38,13],[36,15],[32,16],[28,20],[26,23],[23,19],[17,21],[13,23],[7,23],[10,18]]);
    poly(ctx,'#cf8955',[[7,18],[10,14],[18,12],[27,13],[23,17],[15,20],[9,23],[11,18]]);
    poly(ctx,'#ebc396',[[29,11],[33,10],[37,13],[36,15],[32,16],[29,20],[26,23],[25,21],[28,17]]);
    rect(ctx,33,12,2,2,'#3a2d26');
    rect(ctx,33,12,1,1,'#f2c47f');
    rect(ctx,31,24,3,1,'#c2ac87');
  }
  ctx.restore();
}
function attachedGear(ctx,x,y,scale,gear,companion){
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  if(gear.Armor){
    poly(ctx,'#555f61',[[8,12],[13,7],[24,7],[29,10],[27,13],[15,15]]);
    rect(ctx,14,8,10,2,'#a5a99b');
    rect(ctx,14,13,9,1,'#d1b67e');
  }
  if(gear.Shield){
    poly(ctx,'#43392e',[[22,16],[30,14],[34,16],[32,22],[28,25],[23,21]]);
    poly(ctx,gear.Shield==='steel'?'#8b9594':'#b18755',[[23,16],[29,15],[33,16],[31,21],[28,24],[24,21]]);
    rect(ctx,27,17,2,5,'#e0bb73');
  }
  if(gear.Weapon){
    for(const [a,b] of [[11,23],[27,23]])rect(ctx,a,b,5,1,'#eed4a3');
  }
  if(gear.Travel==='wing'){
    const h=companion==='kite'?4:0;
    poly(ctx,'#5b4c3b',[[6,12-h],[2,4-h],[15,3-h],[24,7-h],[34,2-h],[38,4-h],[31,12-h],[20,14-h]]);
    poly(ctx,'#bfaa75',[[4,5-h],[14,5-h],[23,9-h],[34,4-h],[36,5-h],[30,10-h],[20,12-h],[8,11-h]]);
    rect(ctx,18,10-h,4,6+h,'#77583d');
  }
  if(gear.Travel==='fin'){
    rect(ctx,26,13,8,2,'#82b5a7');
    rect(ctx,31,7,3,7,'#82b5a7');
    rect(ctx,31,6,5,2,'#d9ca8c');
    rect(ctx,27,12,3,5,'#61553e');
  }
  ctx.restore();
}

function person(ctx,x,y,cloak,face='#dbb17e') {
  rect(ctx,x+2,y+13,11,2,'#253c34');
  rect(ctx,x+5,y+3,7,5,'#272a29');
  rect(ctx,x+4,y+5,9,3,'#272a29');
  rect(ctx,x+6,y+5,5,3,face);
  rect(ctx,x+7,y+7,1,1,'#40302d');
  rect(ctx,x+3,y+8,11,5,'#222b2b');
  rect(ctx,x+4,y+8,9,4,cloak);
  rect(ctx,x+6,y+12,2,2,'#302a2a');
  rect(ctx,x+10,y+12,2,2,'#302a2a');
  rect(ctx,x+4,y+8,2,6,cloak);
}

function hash(x,y){return ((x+19)*17713 ^ (y+31)*31991)>>>0}
function mapTile(ctx,type,x,y,tx,ty,time,opened,damaged) {
  const h=hash(tx,ty);
  const turf=['#4b6750','#4d6a52','#506d53','#516e55'][(h>>3)&3];
  rect(ctx,x,y,16,16,turf);
  for (let i=0;i<4;i++) rect(ctx,x+((h>>(i*4))&13),y+((h>>(i*5+3))&13),2,1,i===2?'#70845a':'#3e5949');
  if (type==='grass' && h%6===0) {
    rect(ctx,x+8,y+8,1,5,'#334d3d');
    rect(ctx,x+7,y+7,3,2,h%2===0?'#d0a95b':'#bd927d');
  }
  if (type==='path' || type==='gate' || type==='town' || type==='market') {
    rect(ctx,x,y,16,16,['#a28d63','#9b875e','#ae976d'][(h>>2)%3]);
    rect(ctx,x+(h&12),y+((h>>5)&13),3,1,'#bfaa7f');
    rect(ctx,x+((h>>4)&11),y+((h>>8)&13),3,1,'#806f57');
  }
  if (type==='water') {
    rect(ctx,x,y,16,16,'#345f67');
    rect(ctx,x+(tx===12?0:14),y,2,16,'#69938a');
    for (let i=0;i<3;i++) rect(ctx,x+((h+i*13+time)&11),y+2+i*5,4+i,1,i===1?'#4a7f84':'#79a49b');
  }
  if(type==='bridge'&&damaged&&ty===8){
    rect(ctx,x,y,16,16,'#4c8d94');
    rect(ctx,x+(tx===16?0:12),y+3,4,10,'#a78054');
  }else if (type==='bridge') {
    rect(ctx,x,y,16,16,'#6e523c');
    for (let i=0;i<16;i+=4) {
      rect(ctx,x,y+i+1,16,2,'#a38458');
      rect(ctx,x+((h+i)&12),y+i+1,3,1,'#c39f65');
    }
    if (ty===8 || ty===9) rect(ctx,x,y+(ty===8?0:14),16,2,'#523d33');
  }
  if (type==='tree') {
    rect(ctx,x+1,y+9,14,6,'#354936');
    rect(ctx,x+7,y+9,3,6,'#604f3b');
    poly(ctx,'#2a423b',[[x+1,y+10],[x+2,y+6],[x+5,y+2],[x+9,y],[x+12,y+2],[x+15,y+7],[x+15,y+11],[x+10,y+13],[x+5,y+12]]);
    poly(ctx,'#3d5b43',[[x+2,y+8],[x+6,y+3],[x+9,y+1],[x+12,y+3],[x+13,y+6],[x+11,y+9],[x+6,y+10]]);
    rect(ctx,x+6,y+4,4,2,'#587653');
    rect(ctx,x+9,y+3,2,1,'#6a8355');
  }
  if (type==='rock' || type==='wall') {
    const wide=type==='wall';
    rect(ctx,x+(wide?0:3),y+(wide?2:6),wide?16:11,wide?13:8,'#59635d');
    rect(ctx,x+(wide?0:4),y+(wide?1:5),wide?16:9,wide?6:4,'#889083');
    rect(ctx,x+(wide?0:2),y+(wide?11:12),wide?16:12,2,'#414c47');
    rect(ctx,x+(wide?7:5),y+(wide?2:6),2,wide?5:1,'#a4a58c');
  }
  if(type==='gap'){
    rect(ctx,x,y,16,16,'#283b3a');
    rect(ctx,x,y,16,3,'#877b62');
    rect(ctx,x,y+13,16,3,'#877b62');
    rect(ctx,x+6,y+6,4,1,'#d3b975');
  }
  if(type==='burrow'){
    rect(ctx,x+2,y+7,12,7,'#9b7655');
    rect(ctx,x+4,y+8,8,5,'#40352b');
    rect(ctx,x+6,y+9,4,4,'#302d25');
  }
  if(type==='house'){
    rect(ctx,x+1,y+6,14,8,'#c9a16a');
    poly(ctx,'#724b35',[[x,y+7],[x+7,y],[x+10,y],[x+16,y+7]]);
    rect(ctx,x+6,y+8,4,6,'#654a34');
    rect(ctx,x+11,y+8,2,2,'#e9cb80');
  }
  if(type==='town'&&tx===town.x&&ty===town.y){
    rect(ctx,x+5,y+3,6,10,'#92623c');
    rect(ctx,x+4,y+5,8,1,'#eac775');
    rect(ctx,x+4,y+9,8,1,'#eac775');
  }
  if (type==='gate') {
    rect(ctx,x+1,y,3,15,'#4a5550');
    rect(ctx,x+12,y,3,15,'#4a5550');
    rect(ctx,x+1,y,14,3,'#949886');
    if (!opened) {
      for(let i=4;i<12;i+=2)rect(ctx,x+i,y+3,1,11,'#413a2f');
      rect(ctx,x+3,y+8,9,2,'#745b3d');
    }
  }
  if(type==='stall'){
    rect(ctx,x+2,y+5,12,9,'#98774c');
    rect(ctx,x+1,y+4,14,4,'#d5b17f');
    for(let i=0;i<3;i++)rect(ctx,x+2+i*5,y+3,2,5,'#a67156');
  }
  if(type==='garden'){
    rect(ctx,x+1,y+4,14,9,'#77684e');
    for(let i=0;i<4;i++)rect(ctx,x+3+i*3,y+6+i%2,2,3,i%2?'#b4a668':'#839950');
  }
  if(type==='bench'){
    rect(ctx,x+2,y+7,12,5,'#9b7d53');
    rect(ctx,x+2,y+6,12,2,'#bb9769');
  }
  if(type==='apiary'){
    for(const a of [3,9]){
      rect(ctx,x+a,y+4,5,8,'#ba914f');
      rect(ctx,x+a-1,y+4,7,2,'#d3ad65');
      rect(ctx,x+a+1,y+10,3,1,'#655035');
    }
  }
  if(type==='sign'){
    rect(ctx,x+7,y+4,2,8,'#816444');
    rect(ctx,x+3,y+3,10,5,'#c2a06e');
  }
  if(type==='well'){
    rect(ctx,x+3,y+7,10,7,'#8e8c79');
    rect(ctx,x+5,y+7,6,4,'#466369');
    rect(ctx,x+3,y+3,10,3,'#8e614a');
  }
}
export function overworld(canvas,save,companion,time) {
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  const left=Math.max(0,Math.min(worldWidth-16,save.position.x-7));
  const top=Math.max(0,Math.min(worldDepth-10,save.position.y-4));
  for(let row=0;row<10;row++) for(let col=0;col<16;col++) {
    const tx=left+col,ty=top+row;
    mapTile(ctx,tile(tx,ty),col*16,row*16,tx,ty,time,save.wins.length===3,save.stage==='trail');
  }
  const figures=opponents.map((o,i)=>({...o,cloak:['#a66149','#507f74','#756789'][i],npc:true}));
  figures.push({...save.position,cloak:'#638275',npc:false});
  for(const npc of people)figures.push({...npc,cloak:npc.color,npc:true,villager:true});
  if(save.companion)figures.push({...companion,animal:true});
  figures.sort((a,b)=>a.y-b.y);
  for(const p of figures) {
    const x=(p.x-left)*16,y=(p.y-top)*16;
    if(p.animal) {
      const mirrored=p.x>save.position.x;
      creature(ctx,save.companion,x-1,y+6,.44,mirrored);
      const travel=activeTravel(save,p);
      if(travel){
        ctx.save();
        ctx.translate(x-1+(mirrored?39*.44:0),y+6);
        if(mirrored)ctx.scale(-1,1);
        attachedGear(ctx,0,0,.44,{Travel:travel},save.companion);
        ctx.restore();
      }
    } else {
      person(ctx,x,y,p.cloak);
      if(p.npc&&(!p.villager&&save.stage==='trail'&&!save.wins.includes(p.id)||p.villager&&(p.id==='tamsin'&&save.stage==='town'||p.id==='elin'&&save.wins.length===3&&!save.complete))){
        const z=y+((time>>1)&1);
        rect(ctx,x+7,z-2,3,3,'#352b23');
        rect(ctx,x+8,z-3,1,5,'#e7b96b');
        rect(ctx,x+6,z-1,5,1,'#e7b96b');
      }
    }
  }
  if(save.stage==='ceremony')rect(ctx,(ceremonySite.x-left)*16+6,(ceremonySite.y-top)*16+4,4,5,'#e7b96b');
}
export function arena(canvas,opponent,round,companion,gear,foeGear) {
  const ctx=canvas.getContext('2d');
  rect(ctx,0,0,256,86,'#233735');
  rect(ctx,0,0,256,30,'#526d62');
  rect(ctx,0,30,256,12,'#638074');
  poly(ctx,'#3b5550',[[0,43],[0,31],[20,23],[49,31],[70,19],[96,28],[115,20],[146,33],[172,22],[195,28],[216,21],[255,32],[255,47]]);
  rect(ctx,0,46,256,40,'#415749');
  rect(ctx,0,65,256,21,'#465c4a');
  for (let i=0;i<22;i++) {
    const h=hash(i,16);
    rect(ctx,h%254,49+(h>>6)%34,3+(h&1),1,'#62735a');
  }
  poly(ctx,'#7c805b',[[16,78],[25,70],[76,69],[98,74],[92,81],[29,84]]);
  poly(ctx,'#7c805b',[[157,54],[176,47],[233,46],[247,50],[235,57],[173,59]]);
  creature(ctx,companion,20,24,2);
  attachedGear(ctx,20,24,2,gear,companion);
  beast(ctx,165,9,1.7,true,opponent.palette,round%2);
  ctx.save();
  ctx.translate(165+39*1.7,9);
  ctx.scale(-1,1);
  attachedGear(ctx,0,0,1.7,foeGear,'rook');
  ctx.restore();
}

export function ceremony(canvas){
  const ctx=canvas.getContext('2d');
  rect(ctx,0,0,256,94,'#678477');
  poly(ctx,'#476961',[[0,42],[0,22],[25,17],[49,24],[73,14],[98,28],[125,20],[157,11],[180,23],[219,14],[256,25],[256,61]]);
  rect(ctx,0,44,256,50,'#497d80');
  for(let i=0;i<31;i++)rect(ctx,(i*53)%251,46+(i*17)%45,6,1,'#7da49b');
  for(let i=0;i<256;i+=6)rect(ctx,i,49,5,14,'#a8875d');
  rect(ctx,0,47,256,2,'#624e3c');
  rect(ctx,0,63,256,2,'#624e3c');
  rect(ctx,26,6,22,39,'#5d6358');
  rect(ctx,24,6,26,4,'#949483');
  rect(ctx,32,12,10,12,'#333f38');
  rect(ctx,35,17,6,3,'#b49a61');
  rect(ctx,6,72,244,22,'#526651');
  creature(ctx,'rook',27,59,1.1);
  creature(ctx,'silt',105,60,1.1);
  creature(ctx,'kite',183,58,1.1);
}
