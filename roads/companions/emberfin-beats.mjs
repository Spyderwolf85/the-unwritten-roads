// Emberfin, stage 1 to 2: walk to the river, look around, dive, three struggles on Rookback's counts, leap out grown.
const clamp=v=>Math.min(1,Math.max(0,v)); export const ease=(t,a,b)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
const hump=(t,a,b)=>t<=a||t>=b?0:Math.sin(Math.PI*(t-a)/(b-a))**.7, mix=(a,b,k)=>a+(b-a)*k;
export const SHIFT=2.78, LEAP=4.05, SPLASH=4.72, BURST=5.87+SHIFT, LAND=BURST+.95, SECONDS=12.8;
export const COUNTS=[[2.42,3.16],[4.10,4.93],[5.22,5.87]].map(c=>c.map(t=>t+SHIFT));
export const SPOT=[1.5,.1], EDGE=-.3, HOME=-1.15, LEVEL=-.3;
// The swim: three straight runs across the river, each one a long arch out of the lava and back under. He turns around
// where nobody can see him. Every part of him passes the same points one after another, like a snake.
export const PACE=3.4;
export const RUNS=[{at:5.62,way:-1,x:1.75,z:-.55,high:.48,from:5.12},{at:7.20,way:1,x:1.75,z:-.2,high:.66,from:6.45},{at:8.27,way:-1,x:2.35,z:.1,high:.86,from:7.80}];
const DEEP=1, WIDE=.93;
export function swim(t,off=0) { // where the part `off` metres ahead of his middle is, its heading and its slope
  const run=RUNS.findLast(r=>t>=r.from);
  if(!run) {const s=(t-SPLASH)*3+off;return {x:SPOT[0]+.42*s,y:LEVEL-.25-.9*s,z:SPOT[1],yaw:Math.PI/2,pitch:1.15};}
  const s=(t-run.at)*PACE+off, rise=run.high+DEEP, h=rise*Math.exp(-((s/WIDE)**2));
  return {x:run.x+run.way*s,y:LEVEL-DEEP+h,z:run.z+.05*s,yaw:run.way*(Math.PI/2)-.05*run.way,pitch:Math.atan(2*s*h/WIDE**2)};
}
// Where his head breaks the surface: [time, place, upwards?]
export const BREAKS=RUNS.flatMap(r=>{const s=WIDE*Math.sqrt(Math.log((r.high+DEEP)/DEEP));return [-1,1].map(d=>[r.at+(d*s-.5)/PACE,[r.x+r.way*d*s,r.z],d<0]);});
export function emberBeat(t) {
  const struggle=COUNTS.map(([a,b],i)=>i<2?[.4,.7][i]*hump(t,a,b):ease(t,a,b-.05)*(t<b?1:0)), thrash=Math.max(...struggle), grown=t>=BURST;
  const o={grown,thrash,x:mix(-2.35,EDGE,ease(t,0,2.1)),y:0,z:0,yaw:Math.PI/2,pitch:0,roll:0,look:0,speed:t<2.1?2.05*6*clamp(t/2.1)*(1-clamp(t/2.1))/2.1:0,tuck:0,inside:false,scale:1,
    pose:{jaw:0,glow:0,crouch:0,draw:0,tail:.25*Math.sin(t*5)*(1-ease(t,LEAP,LEAP+.1)),shoulder:0,flinch:0},glow:ease(t,SPLASH,COUNTS[2][0])*(t<BURST?1:0)+(grown?1-ease(t,BURST+.3,BURST+2.6):0)};
  // left, right over the camera side, then down at the lava
  o.look=ease(t,2.1,2.4)*(1-2*ease(t,2.75,3.1)+ease(t,3.4,3.6));o.pose.draw=.55*hump(t,2.1,3.3);o.pose.crouch=.75*ease(t,3.35,3.6)*(1-ease(t,LEAP-.05,LEAP+.08));
  if(t>=LEAP&&t<SPLASH) {const k=(t-LEAP)/(SPLASH-LEAP);Object.assign(o,{x:mix(EDGE,SPOT[0],k),z:SPOT[1]*k,y:mix(0,LEVEL-.25,k)+3.1*k*(1-k),pitch:mix(-.45,1.15,ease(k,.05,1)),tuck:ease(k,0,.35),speed:0});}
  if(t>=SPLASH&&t<BURST) { // swimming like a snake: over and under, each rise higher than the last
    Object.assign(o,{inside:true,swim:t,...swim(t),scale:1+.12*ease(t,...COUNTS[0])+.16*ease(t,...COUNTS[1])+.14*ease(t,...COUNTS[2])});
    o.pose.jaw=.7*hump(t,COUNTS[2][0],COUNTS[2][1]-.1);o.pose.glow=thrash;
  }
  if(grown) {
    const k=clamp((t-BURST)/(LAND-BURST)), down=t-LAND;
    Object.assign(o,{x:mix(SPOT[0],HOME,k),z:mix(SPOT[1],.15,k),y:mix(LEVEL-.55,0,k)+4.9*k*(1-k),yaw:mix(-Math.PI/2,-.72,ease(t,LAND+.15,LAND+.85)),pitch:mix(-.95,.38,ease(k,.1,1))*(1-ease(down,0,.22)),tuck:ease(k,.05,.3)*(1-ease(k,.72,1)),speed:hump(t,LAND+.15,LAND+.85)*.6});
    const shake=hump(t,LAND+.9,LAND+1.65), cry=ease(t,LAND+1.75,LAND+2.0)*(1-ease(t,SECONDS-.75,SECONDS-.25));
    o.shaking=shake;o.roll=.16*shake*Math.sin(t*34);o.pose.crouch=.95*ease(down,-.02,.07)*(1-ease(down,.16,.5));o.pose.tail=.5*shake*Math.sin(t*34-1)+.2*Math.sin(t*3);o.pose.draw=1.1*cry;o.pose.jaw=cry;o.pose.glow=.55*cry;o.cry=cry;
  }
  return o;
}
// What gets thrown about: [time, how many, where, how hard, spread]
export const SPRAYS=[[SPLASH,130,SPOT,3.1,.3],...BREAKS.flatMap(([at,p,up],i)=>{const k=i>>1;return [[at,(up?[26,34,44]:[44,58,70])[k],p,(up?[2,2.4,2.8]:[2.7,3.2,3.7])[k],.2],[at+.13,[14,18,24][k],p,[1.8,2.2,2.6][k],.3],[at+.27,[10,14,18][k],p,[1.5,1.9,2.2][k],.3]];}),[BURST,330,SPOT,4.9,.42],[LAND,26,[HOME,.15],1.5,.45,0],[LAND+.95,12,[HOME,.15],2,.35,.55],[LAND+1.15,16,[HOME,.15],2.1,.35,.55],[LAND+1.35,12,[HOME,.15],1.9,.35,.55]];
