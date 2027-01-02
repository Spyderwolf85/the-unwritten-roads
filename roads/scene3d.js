import {activeTravel,tile,worldWidth,worldDepth,opponents,town} from 'roads/rules.js';
import {people,ceremonySite} from 'roads/story.js';
import {avatars} from 'roads/opening.js';
import * as fallback from 'roads/art.js';
import {doorAt,plans} from 'roads/town.js';
import {buildInterior,interiorBackdrop} from 'roads/interiors.js';
import {createRookbackRenderer} from 'roads/rookback-renderer.js';

const colors=new Map();
const angle=Math.PI*2;
const cameraState=new WeakMap();
const observedCanvases=new WeakSet();
const movement=new WeakMap();
const roomMotion=new WeakMap();
const reducedMotion=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches??false;
const worlds=new Map();
const palette={grass:['#82a660','#83a860','#7ea355','#87aa66'], path:['#cdb37b','#d3b981','#caaf78'], water:'#36a1aa', stone:'#858679', wood:'#6f513b', cream:'#dbcaa0'};
const tint=(hex,scale)=>rgb(hex).map(c=>Math.min(1,c*scale));
function rgb(hex){
  if(Array.isArray(hex))return hex;
  if(!colors.has(hex))colors.set(hex,[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
  return colors.get(hex);
}
function add(a,b){return a.map((x,i)=>x+b[i]);}
function diff(a,b){return a.map((x,i)=>x-b[i]);}
function dot(a,b){return a.reduce((n,x,i)=>n+x*b[i],0);}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function unit(a){const n=Math.hypot(...a)||1;return a.map(x=>x/n);}
function lookAt(eye,center){
  const z=unit(diff(eye,center)),x=unit(cross([0,1,0],z)),y=cross(z,x);
  return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
}
function perspective(aspect){
  const f=1/Math.tan(.64/2),near=.15,far=85;
  return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0];
}
function mult(a,b){
  return Array.from({length:16},(_,i)=>{
    const col=i>>2,row=i%4;
    return a[row]*b[4*col]+a[4+row]*b[4*col+1]+a[8+row]*b[4*col+2]+a[12+row]*b[4*col+3];
  });
}
const sun=unit([-.65,1,.42]);
class Mesh {
  data=[];
  rookbacks=[];
  transform=[0,0,0,0];
  at(x,y,z,yaw,draw){
    const old=this.transform;
    const pos=this.point([x,y,z]);
    this.transform=[...pos,old[3]+yaw];
    draw();
    this.transform=old;
  }
  point([x,y,z]){
    const [a,b,c,r]=this.transform;
    if(!r)return [a+x,b+y,c+z];
    const cos=Math.cos(r),sin=Math.sin(r);
    return [a+x*cos+z*sin,b+y,c+z*cos-x*sin];
  }
  tri(a,b,c,color,gloss=0){
    const normal=unit(cross(diff(b,a),diff(c,a)));
    const r=this.transform[3], cs=Math.cos(r), sn=Math.sin(r);
    const facing=[normal[0]*cs+normal[2]*sn,normal[1],normal[2]*cs-normal[0]*sn];
    const light=.38+.62*Math.max(0,dot(facing,sun));
    const lit=tint(color,light);
    for(const p of [a,b,c])this.data.push(...this.point(p),...lit,gloss);
  }
  quad(a,b,c,d,color,gloss=0){
    this.tri(a,b,c,color,gloss);
    this.tri(a,c,d,color,gloss);
  }
  plane(x,y,z,w,d,color,gloss=0){
    this.quad([x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],color,gloss);
  }
  box(x,y,z,w,h,d,color){
    const a=x-w/2,b=x+w/2,c=y-h/2,e=y+h/2,f=z-d/2,g=z+d/2;
    this.quad([a,e,f],[a,e,g],[b,e,g],[b,e,f],color);
    this.quad([a,c,g],[b,c,g],[b,e,g],[a,e,g],color);
    this.quad([b,c,f],[a,c,f],[a,e,f],[b,e,f],color);
    this.quad([b,c,g],[b,c,f],[b,e,f],[b,e,g],color);
    this.quad([a,c,f],[a,c,g],[a,e,g],[a,e,f],color);
    this.quad([a,c,f],[b,c,f],[b,c,g],[a,c,g],color);
  }
  ellipse(x,y,z,sx,sy,sz,color,segments=16,rings=8,tilt=0){
    segments=Math.max(segments,12); rings=Math.max(rings,6);
    const pts=[], c=Math.cos(tilt),s=Math.sin(tilt);
    for(let i=0;i<=rings;i++){
      const v=Math.PI*i/rings;
      for(let j=0;j<segments;j++){
        const u=angle*j/segments;
        const a=sx*Math.sin(v)*Math.cos(u), b=sy*Math.cos(v);
        pts.push([x+a*c-b*s,y+a*s+b*c,z+sz*Math.sin(v)*Math.sin(u)]);
      }
    }
    for(let i=0;i<rings;i++)for(let j=0;j<segments;j++){
      const a=i*segments+j,b=i*segments+(j+1)%segments;
      this.quad(pts[b],pts[a],pts[a+segments],pts[b+segments],color);
    }
  }
  taper(x,y,z,low,high,height,color,n=8){
    const points=[];
    for(let i=0;i<n;i++){
      const a=i*angle/n;
      points.push([[x+low*Math.cos(a),y,z+low*Math.sin(a)],[x+high*Math.cos(a),y+height,z+high*Math.sin(a)]]);
    }
    for(let i=0;i<n;i++){
      const [a,b]=points[i],[c,d]=points[(i+1)%n];
      this.quad(c,a,b,d,color);
      if(high)this.tri([x,y+height,z],d,b,color);
    }
  }
  dataArray(){return new Float32Array(this.data);}
}
function ribbon(mesh,x,y,z){
  mesh.tri([x,y,z-.19],[x-.32,y+.17,z],[x,y,z+.19],'#7ca5a2');
  mesh.tri([x-.32,y+.17,z],[x-.52,y+.38,z],[x,y,z+.19],'#609598');
  mesh.tri([x+.01,y,z+.12],[x-.35,y+.19,z+.012],[x-.52,y+.38,z+.012],'#9eb6a2');
}
function groundShadow(mesh,size){
  mesh.taper(0,.006,0,size,size,0,'#465a45',14);
}
function scout(mesh,cloak,pose=0,look='rowan'){
  groundShadow(mesh,.29);
  mesh.ellipse(0,.39,-.12,.11,.34,.1,'#3b3d36');
  mesh.ellipse(0,.39,.12,.11,.34,.1,'#3b3d36');
  mesh.box(.025,.11+pose*.025,-.12,.29,.17,.18,'#41342b');
  mesh.box(.025,.11-pose*.025,.12,.29,.17,.18,'#41342b');
  mesh.taper(0,.45,0,.255,.17,.47,cloak,8);
  mesh.ellipse(.02,.94,0,.2,.24,.197,'#b99273',10);
  mesh.ellipse(-.065,1.055,0,.188,.17,.2,cloak,10);
  if(look==='rowan'){
    mesh.ellipse(.067,1.185,-.12,.075,.18,.055,'#43392e',6,3,-.3);
    mesh.ellipse(.067,1.185,.12,.075,.18,.055,'#43392e',6,3,-.3);
  }else{
    mesh.taper(-.020,1.040,0,.216,.202,.115,tint(cloak,.87),9);
    mesh.ellipse(-.02,1.052,0,.252,.027,.250,tint(cloak,.75),10,3);
  }
  mesh.box(.04,.59,0,.37,.08,.39,'#584333');
  mesh.box(.24,.59,0,.025,.09,.1,'#c7a268');
  mesh.ellipse(.04,.69,-.22,.1,.25,.085,tint(cloak,.92));
  mesh.ellipse(.03,.69,.22,.1,.25,.085,tint(cloak,.92));
  mesh.ellipse(.05,.48,-.232,.07,.075,.067,'#ad8567');
  mesh.ellipse(.06,.48,.232,.07,.075,.067,'#ad8567');
  mesh.ellipse(-.19,.67,0,.13,.23,.19,'#876746',8);
  for(const z of [-.087,.087])mesh.ellipse(.191,1.0,z,.028,.025,.024,'#292f2c',6,3);
  if(look==='staff'||look==='pole'){
    mesh.taper(.18,.025,.32,.027,.024,look==='staff'?1.33:1.07,'#8d6647',6);
    if(look==='staff')mesh.ellipse(.18,1.36,.32,.055,.062,.053,'#c1ad6e',7,4);
  }else if(look==='basket'){
    mesh.taper(.19,.36,.293,.119,.164,.19,'#ae895b',9);
    mesh.taper(.19,.52,.293,.166,.166,.035,'#c09c6a',9);
    mesh.ellipse(.19,.555,.293,.132,.018,.117,'#655143',8,3);
  }else if(look==='hammer'){
    mesh.box(.173,.43,.245,.045,.24,.05,'#a17e51');
    mesh.box(.173,.55,.245,.155,.075,.077,'#777c73');
  }
}
function rook(mesh,coat,stone,phase){
  mesh.ellipse(0,.43,0,.58,.34,.323,coat,12,6);
  mesh.ellipse(.44,.49,0,.34,.27,.27,coat,10,5);
  mesh.ellipse(.665,.445,0,.20,.16,.192,tint(coat,1.35),10,5);
  mesh.ellipse(.827,.466,0,.07,.062,.105,'#3c302a',8);
  mesh.ellipse(-.6,.315,0,.24,.11,.14,coat,9,4,.25);
  for(const side of [-1,1]){
    mesh.ellipse(.65,.537,side*.172,.047,.041,.036,'#ba853f');
    mesh.ellipse(.665,.539,side*.195,.024,.033,.018,'#2d2722');
    for(const x of [-.39,.35]){
      const swing=phase*Math.sign(x)*side;
      const lift=.075*Math.max(0,swing);
      const step=.10*swing;
      mesh.ellipse(x+step*.5,.24+lift,side*.213,.15,.23,.138,coat);
      mesh.ellipse(x+.074+step,.092+lift,side*.222,.176,.092,.142,tint(coat,.85));
      for(let i=0;i<4;i++)mesh.ellipse(x+.21+step,.064+lift,side*.222+(i-1.5)*.051,.058,.038,.023,'#d7ba87',6,3);
    }
  }
  for(let i=0;i<5;i++){
    for(let j=-2;j<=2;j++){
      const x=-.47+i*.209,z=j*.125, y=.675-.040*Math.abs(j)-.036*Math.abs(i-2);
      mesh.ellipse(x,y,z,.177,.058,.105,tint(stone,.82+((i*3+j+9)%5)*.07),6,3,-.31);
      if((i+j+8)%3===0)mesh.ellipse(x+.025,y+.050,z-.013,.082,.027,.06,'#82834a',5,3,.1);
    }
  }
  for(const z of [-.115,0,.115])mesh.ellipse(.535,.71,z,.149,.050,.091,stone,6,3,-.21);
  for(const side of [-1,1])for(let i=0;i<3;i++){
    const y=.46+.014*i;
    mesh.tri([.752,y,.125*side],[.700,y+.025,side*(.26+.035*i)],[.740,y+.018,side*(.25+.035*i)],'#d4c5a7');
  }
}
function silt(mesh,phase){
  const wet='#4f8a8a',cream='#c4c1a0';
  mesh.ellipse(-.03,.31,0,.55,.255,.29,wet,12,6);
  mesh.ellipse(.28,.428,0,.21,.276,.225,wet,10,5,-.45);
  mesh.ellipse(.446,.633,0,.247,.198,.196,wet,11,5);
  mesh.ellipse(.61,.578,0,.133,.107,.158,cream,10,5);
  mesh.ellipse(.708,.608,0,.057,.048,.092,'#394449');
  mesh.ellipse(.265,.382,0,.16,.24,.199,cream,9,4,-.44);
  mesh.ellipse(-.57,.226,0,.34,.105,.16,wet,10,5,.19);
  ribbon(mesh,-.76,.16,phase*.06);
  for(const side of [-1,1]){
    mesh.ellipse(.48,.67,side*.164,.047,.043,.030,'#263637');
    mesh.ellipse(.467,.682,side*.182,.018,.018,.013,'#e2bc78',6,3);
    mesh.ellipse(.327,.498,side*.11,.035,.05,.038,wet,7,3);
    mesh.ellipse(.26+phase*side*.09,.091+Math.max(0,phase*side)*.055,side*.243,.22,.079,.15,'#568184');
    mesh.ellipse(-.42-phase*side*.09,.097+Math.max(0,-phase*side)*.055,side*.225,.21,.077,.146,'#568184');
    for(let i=0;i<7;i++){
      const x=-.42+i*.109;
      mesh.ellipse(x,.452+(i%3)*.032,side*(.20+(i%2)*.019),.043,.019,.024,'#accaaf',6,3);
    }
  }
}
function kite(mesh,phase,glide=false){
  const russet='#b87346', cream='#e1c29a';
  mesh.ellipse(-.155,.382,0,.42,.252,.236,russet,11,6);
  mesh.ellipse(.19,.439,0,.21,.299,.204,cream,10,5,-.4);
  mesh.ellipse(.374,.631,0,.243,.193,.186,russet,10,5);
  mesh.ellipse(.54,.575,0,.131,.094,.14,cream,9,4);
  mesh.ellipse(.644,.601,0,.035,.038,.064,'#54382d',7,4);
  mesh.ellipse(-.56,.34,0,.144,.132,.12,'#dfc29a',9,4);
  for(const side of [-1,1]){
    const z=side*.105;
    mesh.ellipse(.25,.936,z,.086,.295,.052,russet,8,5,.47);
    mesh.ellipse(.265,.946,z+side*.04,.044,.23,.018,'#d39370',7,4,.47);
    mesh.ellipse(.35,.663,side*.166,.045,.043,.035,'#4c352c',8,4);
    mesh.ellipse(.365,.676,side*.183,.019,.021,.014,'#e0a950',6,3);
    mesh.ellipse(-.34,.28,side*.182,.264,.228,.151,russet,10);
    mesh.ellipse(-.098-phase*.10,.078+Math.max(0,-phase)*.07,side*.218,.25,.067,.093,cream,8);
    mesh.ellipse(.365+phase*.10,.13+Math.max(0,phase)*.075,side*.181,.151,.089,.083,cream,8);
    const end=side*(glide?.94:.29);
    mesh.tri([-.39,.30,side*.20],[.30,.32,side*.159],[.32,glide?.31:.17,end],'#b57853');
    mesh.tri([-.39,.30,side*.20],[.32,glide?.31:.17,end],[-.20,glide?.25:.17,side*(glide?.62:.27)],'#d28d5d');
  }
}
function emberfin(mesh,phase){
  mesh.ellipse(-.06,.29,0,.53,.233,.24,'#3c2923',12,6);
  mesh.ellipse(.28,.40,0,.22,.24,.20,'#472e26',10,5,-.45);
  mesh.ellipse(.43,.52,0,.21,.18,.18,'#62402e',11,5);
  mesh.ellipse(.55,.47,0,.143,.085,.15,'#cdb28a',10,4);
  mesh.ellipse(.67,.50,0,.051,.035,.068,'#27221f',8,4);
  mesh.ellipse(.35,.344,0,.142,.15,.16,'#c1a681',9,4);
  mesh.ellipse(-.55,.20,0,.32,.084,.128,'#332820',9,4,.17);
  mesh.at(-.81,.15,0,phase*.38,()=>{
    mesh.ellipse(-.05,.025,0,.18,.038,.166,'#403e39',7,4,-.15);
  });
  for(const d of [-1,1]){
    mesh.ellipse(.35,.65,d*.138,.053,.058,.044,'#7a5137',7,4);
    mesh.ellipse(.48,.553,d*.157,.022,.023,.016,'#a87337',7,4);
    for(const x of [-.36,.30]){
      const step=phase*d*Math.sign(x);
      mesh.ellipse(x+step*.07,.094+Math.max(0,step)*.04,d*.185,.15,.08,.11,'#4c3028',8,4);
    }
    for(let i=0;i<5;i++){
      const x=-.45+i*.164,y=.47+.014*i;
      mesh.ellipse(x,y,d*.085,.119,.049,.101,'#4e4742',6,3,-.24);
      mesh.ellipse(x-.061,y-.010,d*.162,.065,.015,.032,'#c65c31',5,3,-.22);
    }
  }
}
function adultRook(mesh,phase){
  mesh.ellipse(0,.95,0,.42,.55,.39,'#544238',12,6,.14);
  mesh.ellipse(.20,1.51,0,.30,.28,.28,'#624837',10,5);
  mesh.ellipse(.44,1.46,0,.18,.13,.20,'#8f7052',9,4);
  mesh.ellipse(.58,1.49,0,.065,.045,.085,'#2f2825',7,4);
  mesh.ellipse(-.35,.47,0,.22,.36,.16,'#4f4e41',9,4,.55);
  for(const d of [-1,1]){
    mesh.ellipse(.079,1.69,d*.198,.085,.088,.065,'#72583c',9,4);
    mesh.ellipse(.361,1.555,d*.209,.025,.028,.019,'#7d5a3b',6,3);
    mesh.ellipse(.024,.44,d*.20,.21,.37,.18,'#574335',10,5);
    mesh.ellipse(.13,.112,d*.21,.245,.101,.168,'#41352c',9,5);
    const swing=phase*d*.09;
    mesh.ellipse(.12+swing,.91,d*.409,.18,.34,.165,'#695142',10,5,.08);
    mesh.ellipse(.19+swing,.59,d*.44,.148,.19,.13,'#504035',9,5,-.18);
    for(let i=0;i<4;i++){
      mesh.ellipse(-.25,.73+i*.171,d*.19,.195,.080,.175,'#595c4e',7,3,-.42);
      mesh.ellipse(.095,.80+i*.122,d*.49,.154,.067,.109,'#5c5d52',7,3,-.25);
      if(i%2===0)mesh.ellipse(-.24,.79+i*.171,d*.20,.118,.033,.106,'#647346',7,3,-.42);
    }
  }
  mesh.ellipse(.133,1.72,0,.245,.064,.241,'#666b59',8,4,-.24);
}
function animal(mesh,id,gear,phase=0,variant,glide=false,animation){
  const detailed=id==='rook'&&!variant&&rookbackRenderer?.ready;
  if(!detailed)groundShadow(mesh,id==='rook'?.57:.45);
  if(id==='emberfin'||id==='emberfin-adolescent'){
    if(id==='emberfin-adolescent')emberfin(mesh,phase);
    else emberfin(mesh,phase);
  }
  else if(id==='rook-adult')adultRook(mesh,phase);
  else if(id==='silt')silt(mesh,phase);
  else if(id==='kite')kite(mesh,phase,glide);
  else if(detailed){
    mesh.rookbacks.push({transform:mesh.transform, clip:animation?.clip||'Idle', progress:animation?.progress, look:animation?.look});
  }else rook(mesh,variant?.[0]||'#6e503b',variant?.[1]||'#81816c',phase);
  equipment(mesh,id,gear,detailed);
}
function equipment(mesh,id,gear={},bakedArmor=false){
  const height=id==='rook-adult'?1.20:id==='rook'?.76:id==='silt'?.60:.64;
  if(gear.Armor&&!bakedArmor){
    mesh.ellipse(-.06,height,0,.292,.073,.29,'#9b9d91',9,4);
    mesh.box(-.16,height+.016,0,.082,.070,.57,'#6c5a47');
    mesh.box(.06,height+.016,0,.066,.07,.56,'#6c5a47');
  }
  if(gear.Shield){
    mesh.ellipse(.34,.43,.284,.20,.192,.054,gear.Shield==='steel'?'#a0a5a1':'#bc935d',8,4);
    mesh.ellipse(.34,.43,.324,.075,.072,.037,'#8f6d49',8,4);
  }
  if(gear.Weapon)for(const z of [-.195,.195])mesh.box(.44,.115,z,.22,.059,.17,'#9a9f95');
  if(gear.Travel==='wing'){
    mesh.box(0,height,.0,.18,.108,.48,'#855d36');
    for(const d of [-1,1]){
      mesh.tri([.23,height+.08,0],[-.26,height+.05,d*.92],[-.49,height+.08,d*.39],'#d0b77c');
      mesh.tri([.24,height+.083,0],[.09,height+.08,d*.71],[-.26,height+.05,d*.92],'#b89c61');
    }
  }
  if(gear.Travel==='fin'){
    const x=id==='rook'?.54:.409,z=id==='rook'?.16:.215;
    mesh.taper(x,height-.25,z,.033,.033,.20,'#668c86',8);
    mesh.ellipse(x,height-.045,z,.040,.031,.041,'#d3bc78',8,5);
  }
}

function px(x,z){return ((x*73856093)^(z*19349663))>>>0;}
function tree(mesh,variant){
  const h=1.15+variant*.19;
  mesh.taper(0,-.04,0,.13,.065,h,'#72513b',10);
  for(let i=0;i<5;i++){
    const a=i*2.4, x=Math.cos(a)*.37,z=Math.sin(a)*.37;
    beam(mesh,[0,h*.58,0],[x,h*.98,z],.045,'#76563e');
    mesh.ellipse(x,h+.12+(i%2)*.19,z,.48,.48,.45,['#386b38','#548b42','#729e46'][i%3],12,7);
  }
  mesh.ellipse(0,h+.48,0,.52,.48,.51,'#679b48',14,8);
}
function rock(mesh,scale=1){
  mesh.ellipse(0,.14*scale,0,.33*scale,.253*scale,.23*scale,'#85867a',7,3,.22);
  mesh.ellipse(-.14*scale,.088*scale,.13*scale,.19*scale,.14*scale,.17*scale,'#929071',7,3);
  mesh.ellipse(.10*scale,.26*scale,.05*scale,.13*scale,.035*scale,.15*scale,'#839052',6,3);
}
function flowers(mesh,seed,color){
  for(let i=0;i<4;i++){
    const x=((seed+i*7)%9-4)*.087,z=((seed+i*3)%11-5)*.066,h=.09+((seed+i)%4)*.032;
    mesh.taper(x,.015,z,.014,.011,h,'#5a754a',4);
    mesh.ellipse(x,h+.018,z,.043,.031,.042,color,6,3);
  }
}
function barrel(mesh,x,y,z,size=.24){
  mesh.taper(x,y,z,size*.91,size,size*1.35,'#ad7d40',10);
  mesh.taper(x,y+size*.25,z,size*.95,size*.955,.035,'#685743',10);
  mesh.taper(x,y+size,z,size*1.01,size*1.01,.035,'#725b3f',10);
  mesh.taper(x,y+size*1.34,z,size*.83,size*.83,.025,'#c99855',10);
}
function roof(mesh,x,y,z,w,d,h,roofColor){
  const a=x-w/2,b=x+w/2,f=z-d/2,g=z+d/2;
  for(let k=0;k<5;k++){
    const q=k/5,r=(k+1)/5;
    const shade=tint(roofColor,.92+(k%3)*.045);
    const line=(z1,z2)=>[
      [a,y+h*q,z1],[a,y+h*r,z2],[b,y+h*r,z2],[b,y+h*q,z1]
    ];
    mesh.quad(...line(f+d/2*q,f+d/2*r).reverse(),shade);
    mesh.quad(...line(g-d/2*q,g-d/2*r),shade);
    for(let j=0;j<8;j++){
      const x1=a+w/8*(j+(k%2)*.45);
      if(x1>b)continue;
      const y1=y+h*q+.014;
      mesh.box(x1,y1,f+d/2*q+.02,.018,.011,.108,tint(roofColor,.76));
      mesh.box(x1,y1,g-d/2*q-.02,.018,.011,.108,tint(roofColor,.76));
    }
  }
  mesh.tri([a,y,f],[a,y,g],[a,y+h,z],'#b7976b');
  mesh.tri([b,y,g],[b,y,f],[b,y+h,z],'#b7976b');
  mesh.box(x,y+h+.025,z,w+.025,.072,.089,tint(roofColor,1.1));
}
function window(mesh,x,y,z){
  mesh.box(x,y,z,.27,.32,.047,'#624a3a');
  mesh.box(x,y,z+.026,.202,.248,.025,'#ddb97a');
  mesh.box(x,y,z+.042,.026,.256,.024,'#755945');
  mesh.box(x,y-.008,z+.042,.216,.026,.024,'#755945');
  mesh.box(x,y-.17,z+.03,.325,.045,.12,'#71523e');
}
function building(mesh,seed,honey){
  const roofColor=honey?(seed%2?'#b08047':'#996348'):(seed%2?'#a06449':'#627b68');
  mesh.box(0,.08,0,1.17,.16,.96,'#7e7a66');
  mesh.box(0,.598,0,1.14,.98,.91,honey?'#e1c79b':'#d2b589');
  for(const x of [-.54,.54]){
    mesh.box(x,.592,.456,.070,1.01,.055,'#7b5f47');
    mesh.box(x,.59,-.456,.070,1.01,.055,'#7b5f47');
  }
  mesh.box(0,.99,.466,1.18,.060,.055,'#7b5f47');
  mesh.box(0,.53,.466,1.16,.045,.044,'#9b7d55');
  mesh.box(.08,.315,.472,.29,.56,.047,'#79563b');
  mesh.box(.08,.315,.499,.217,.517,.018,'#986a43');
  mesh.ellipse(.15,.31,.519,.027,.028,.02,'#d4b56e',6,3);
  window(mesh,-.31,.64,.49);
  window(mesh,.34,.64,.49);
  roof(mesh,0,1.08,0,1.37,1.14,.49,roofColor);
  mesh.box(.36,1.47,-.22,.17,.49,.19,'#81796e');
  mesh.box(.36,1.72,-.22,.23,.071,.24,'#a29783');
  mesh.box(.07,.12,.58,.42,.12,.20,'#9c8c73');
  barrel(mesh,-.49,.06,.58,.13);
  for(const x of [-.31,.34]){
    mesh.box(x,.430,.53,.27,.077,.108,'#806949');
    mesh.box(x,.473,.54,.23,.015,.081,'#698052');
    for(let j=0;j<3;j++)mesh.ellipse(x+(j-1)*.076,.51,.55,.034,.034,.032,j===1?'#d9b857':'#b87e6f',6,3);
  }
  if(seed%3===0){
    mesh.box(-.44,.92,.51,.048,.051,.16,'#766347');
    mesh.box(-.44,.81,.58,.095,.126,.056,'#d8ac61');
    mesh.box(-.44,.887,.58,.106,.04,.071,'#685840');
  }
}
function tower(mesh,open){
  for(const z of [-.94,.94]){
    mesh.box(0,.29,z,.43,.58,.41,'#706b58');
    mesh.box(0,.61,z,.48,.11,.46,'#a19b85');
    mesh.box(0,.78,z,.13,.29,.14,'#715642');
    mesh.box(0,.95,z,.23,.09,.24,'#ae8e54');
    mesh.ellipse(0,.93,z,.065,.040,.065,'#ddbe70',8,4);
  }
  if(!open){
    for(const z of [-.69,-.34,0,.34,.69])mesh.box(0,.36,z,.10,.72,.085,'#835f40');
    for(const y of [.23,.54])mesh.box(.024,y,0,.14,.085,1.71,'#574232');
  }
}
function bridge(mesh,z){
  for(let i=0;i<6;i++)mesh.box(-.416+i*.165,-.016,0,.149,.05,.992,tint('#a78152',.92+(i%3)*.06));
  const rail=z===8?-.46:.46;
  for(const x of [-.44,.04,.45]){
    mesh.box(x,.167,rail,.087,.33,.089,'#78563b');
    mesh.box(x,.33,rail,.112,.055,.11,'#b89866');
  }
  mesh.box(0,.257,rail,.98,.071,.075,'#906e49');
}
function well(mesh){
  mesh.taper(0,.01,0,.32,.29,.30,'#8e8c79',10);
  mesh.taper(0,.304,0,.32,.32,.062,'#b2ada0',10);
  mesh.taper(0,.365,0,.240,.24,.015,'#466369',10);
  for(const a of [-.275,.275])mesh.box(a,.55,0,.075,.8,.068,'#7f6247');
  roof(mesh,0,.91,0,.82,.72,.34,'#8e614a');
  mesh.box(0,.61,0,.58,.07,.071,'#886a4d');
  mesh.box(.02,.51,0,.022,.19,.023,'#c7a978');
}
function stall(mesh,seed,honey){
  for(const x of [-.37,.37])for(const z of [-.24,.24])mesh.box(x,.42,z,.058,.84,.06,'#846445');
  mesh.box(0,.42,0,.78,.09,.54,'#a58355');
  for(let i=0;i<6;i++){
    const x=(i-2.5)*.132;
    const color=i%2?'#e1c192':honey?'#a87740':seed%2?'#9e6550':'#77947b';
    mesh.quad([x-.068,.92,-.31],[x-.068,.78,.31],[x+.068,.78,.31],[x+.068,.92,-.31],color);
    mesh.box(x,.753,.31,.13,.061,.026,color);
  }
  for(let i=0;i<3;i++)mesh.ellipse(i*.16-.16,.50,.11,.059,.036,.069,i%2?'#cda477':'#b7754c',7,3);
}
function paving(mesh,seed,honey){
  for(let r=0;r<3;r++)for(let j=0;j<3;j++){
    const x=(j-1)*.324+((r%2)*.045-.02),z=(r-1)*.326;
    const color=honey?'#a99976':'#a69a82';
    mesh.plane(x,-.025,z,.288,.27,tint(color,.95+((seed+r*7+j*3)%6)*.022));
  }
}
function garden(mesh,seed){
  mesh.box(0,.043,0,.90,.108,.77,'#8e826a');
  mesh.box(0,.111,0,.82,.037,.69,'#554b35');
  for(const [x,z] of [[-.187,-.13],[.195,.12]])mesh.at(x,.128,z,0,()=>flowers(mesh,seed+x*30|0,'#d7c585'));
}
function bench(mesh){
  for(const x of [-.28,.28]){
    mesh.box(x,.10,0,.092,.20,.18,'#665541');
    mesh.box(x,.24,-.12,.057,.44,.056,'#716044');
  }
  for(let i=0;i<3;i++)mesh.box(0,.214,(i-1)*.072,.74,.041,.061,'#b19064');
  for(let i=0;i<2;i++)mesh.box(0,.333+i*.085,-.12,.74,.064,.038,'#a78255');
}
function apiary(mesh){
  for(const x of [-.245,.245]){
    mesh.box(x,.08,0,.31,.16,.32,'#6f5a41');
    for(let i=0;i<3;i++)mesh.box(x,.225+i*.128,0,.37,.115,.40,i%2?'#c99b52':'#d8b174');
    mesh.box(x,.225,.217,.12,.026,.025,'#58432c');
    mesh.box(x,.579,0,.42,.074,.46,'#967049');
  }
}
function signpost(mesh,honey){
  mesh.box(0,.43,0,.073,.86,.078,'#866b4b');
  mesh.box(0,.665,.028,.49,.22,.081,honey?'#b99354':'#9f8058');
  mesh.box(0,.777,.061,.50,.035,.04,'#cfb382');
  if(honey){
    for(let i=0;i<3;i++)mesh.ellipse((i-1)*.107,.665,.076,.047,.048,.013,'#e8c67b',6,4);
  }else{
    mesh.box(.013,.656,.077,.231,.043,.013,'#d9c593');
    mesh.tri([.076,.602,.088],[.171,.656,.088],[.076,.706,.088],'#d9c593');
  }
}
function buildWorld(open,damaged){
  const ground=new Mesh(),chunks=new Map(),chunkSize=6;
  ground.plane(worldWidth/2-.5,-.21,worldDepth/2,worldWidth+24,worldDepth+24,'#75956b');
  for(let z=0;z<worldDepth;z++)for(let x=0;x<worldWidth;x++){
    const cx=Math.floor(x/chunkSize),cz=Math.floor(z/chunkSize),key=`${cx},${cz}`;
    if(!chunks.has(key))chunks.set(key,{x:(cx+.5)*chunkSize,z:(cz+.5)*chunkSize,mesh:new Mesh()});
    const m=chunks.get(key).mesh;
    const h=px(x,z),t=tile(x,z);
    m.at(x,0,z,0,()=>{
      if(t==='water'){
        m.plane(0,-.145,0,1.008,1.008,tint(palette.water,.92+(h%4)*.021),1);
        for(let i=0;i<3;i++){
          const dx=(((h>>i)&7)-3)*.119;
          m.plane(dx,-.142,-.31+i*.26,.23+(h%6)*.021,.023,'#8ab2a9',2);
        }
        return;
      }
      if(t==='bridge'){
        m.plane(0,-.145,0,1.007,1.007,palette.water,1);
        if(damaged&&z===8){
          const bank=x===16?-.37:.37;
          for(let i=0;i<3;i++)m.box(bank+i*.085,0,.07+i*.21,.28,.09,.24,tint('#9a754a',1-i*.10));
          m.plane(0,-.140,-.14,.48,.021,'#a6d5cd',2);
        }else{
          bridge(m,z);
          if(damaged){
            m.box(0,.033,-.43,.98,.045,.072,'#cbaf71');
            m.box(0,.040,.34,.98,.051,.072,'#ccb57d');
          }
        }
        return;
      }
      if(t==='gap'){
        m.plane(0,-.49,0,1.01,1.01,'#3f5248');
        for(const sign of [-1,1])m.box(0,-.25,sign*.455,1,.48,.10,'#79745e');
        m.plane(0,-.453,0,.48,.085,'#bba270');
        return;
      }
      const paved=['town','market','stall','well','bench'].includes(t);
      const path=paved||['path','gate','wall','house'].includes(t);
      m.plane(0,-.03,0,1.006,1.006,paved?'#8e836e':path?palette.path[h%3]:palette.grass[h%4]);
      if(paved)paving(m,h,x>=32);
      if(t==='tree'){
        m.at((h%5-2)*.063,0,((h>>4)%5-2)*.063,0,()=>tree(m,h%4));
        if(h%5===0)m.at(.29,0,-.23,0,()=>flowers(m,h,'#baac70'));
      }else if(t==='rock')rock(m);
      else if(t==='wall'){
        m.box(0,.18,0,.34,.36,1,'#7e7966');
        for(let k=0;k<3;k++)m.box(0,.37,-.33+k*.33,.39,.08,.31,tint('#aaa18a',.88+(h%7+k)%6*.034));
      }else if(t==='gate'){
        if(z===8)m.at(0,0,.5,0,()=>tower(m,open));
      }
      else if(t==='house'){
        const service=doorAt(x,z);
        if(service)marketBuilding(m,service);
        else if(z!==10||x<1||x>13)building(m,h,x>=32);
      }
      else if(t==='well')well(m);
      else if(t==='stall')stall(m,h,x>=32);
      else if(t==='bench')bench(m);
      else if(t==='garden')garden(m,h);
      else if(t==='apiary')apiary(m);
      else if(t==='sign')signpost(m,x>=32);
      else if(t==='town'&&x===town.x&&z===town.y){
        m.taper(0,-.026,0,.41,.41,.07,'#9f8d73',12);
        barrel(m,0,.044,0,.30);
        for(let j=0;j<5;j++)m.ellipse(-.13+j*.065,.485,.03+((j%3)-1)*.06,.037,.026,.041,'#e3b762',7,3);
      }else if(t==='burrow'){
        rock(m,.76);
        m.ellipse(.153,.093,0,.109,.115,.20,'#4c4b3d',8,4);
      }else{
        if(h%4===0)flowers(m,h,z>=7?'#d4b874':'#ded5bb');
        if(path){
          for(let i=0;i<2;i++){
            const xx=((h>>(i*4)&7)-3)*.105,zz=((h>>(i*5+3)&7)-3)*.09;
            m.plane(xx,-.024,zz,.08,.045,tint(palette.path[h%3],.87));
          }
        }
      }
    });
  }
  return {ground,chunks:[...chunks.values()]};
}
function yard(ceremony=false){
  const m=new Mesh();
  m.plane(0,-.04,0,18,14,'#74856c');
  m.taper(0,-.032,0,4.25,4.25,.043,'#b2a489',22);
  if(ceremony){
    m.plane(0,-.021,-2.8,18,1.76,'#618f95',1);
    m.at(0,0,-2.6,Math.PI/2,()=>{for(let i=-1;i<2;i++)m.at(i,0,0,0,()=>bridge(m,8));});
    m.at(2.7,0,-2.4,0,()=>tower(m,true));
  }else{
    for(let i=-2;i<=2;i++)m.at(i*1.7,0,-3,0,()=>rock(m,.88));
  }
  for(const [x,z] of [[-4,-2],[-3.1,-3.8],[-5,0],[4.4,-3],[5,-.7],[5.8,.7]])m.at(x,0,z,0,()=>tree(m,1));
  for(const [x,z] of [[-3.9,1.8],[3.6,1.9],[-4.4,-1],[4.5,.3]])m.at(x,0,z,0,()=>flowers(m,12,'#e2c178'));
  return m;
}
const arenaGround=yard(), ceremonyGround=yard(true);
const portraitGround=new Mesh();
portraitGround.plane(0,-.04,0,8,8,'#60786c');

const vertexSource=`
attribute vec3 aPosition;
attribute vec3 aColor;
attribute float aSurface;
uniform mat4 uMatrix;
varying vec3 vColor;
varying vec3 vPosition;
varying float vSurface;
varying float vFog;
void main(){
  vColor=aColor;
  vPosition=aPosition;
  vSurface=aSurface;
  gl_Position=uMatrix*vec4(aPosition,1.0);
  vFog=clamp((gl_Position.w-12.0)/32.0,0.0,0.38);
}`;
const fragmentSource=`
precision mediump float;
uniform float uTime;
uniform vec3 uSky;
uniform bool uInterior;
varying vec3 vColor;
varying vec3 vPosition;
varying float vSurface;
varying float vFog;
void main(){
  vec3 c=vColor;
  if(vSurface>0.5){
    float rip=sin(vPosition.x*8.0+sin(vPosition.z*3.0-uTime)*1.5-uTime*2.5)+sin(vPosition.z*13.0+vPosition.x*2.0+uTime*1.9);
    float wave=sin(vPosition.z*4.0+vPosition.x*2.0-uTime*2.0+sin(vPosition.x*3.0));
    c=mix(c*0.65,c*1.18,0.5+0.5*wave)+vec3(0.19,0.27,0.26)*pow(max(0.0,rip*0.5),6.0);
    if(vSurface>1.5)c*=0.96+0.21*sin(vPosition.z*5.0+uTime*2.7);
  }else{
    float grain=sin(vPosition.x*157.0+cos(vPosition.z*93.0))*sin(vPosition.z*119.0+vPosition.y*42.0);
    float broad=sin(vPosition.x*19.0+sin(vPosition.z*11.0))*sin(vPosition.z*23.0+vPosition.y*13.0);
    if(uInterior){
      float glow1=exp(-.18*distance(vPosition.xz,vec2(1.7,1.0)));
      float glow2=exp(-.18*distance(vPosition.xz,vec2(6.3,1.0)));
      c*=0.88+.030*grain+.029*broad;
      c*=vec3(1.05,1.02,.97)+vec3(.22,.14,.075)*(glow1+glow2);
    }else c*=1.0+.045*grain+.085*broad;
  }
  gl_FragColor=vec4(mix(c,uSky,uInterior?0.0:vFog),1.0);
}`;
let render3d,rookbackRenderer;
const waitingForRookback=new Set();
function setup(){
  const bufferCanvas=document.createElement('canvas');
  const gl=bufferCanvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:false});
  if(!gl)return null;
  function compile(type,source){
    const s=gl.createShader(type);
    gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const program=gl.createProgram();
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertexSource));
  gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragmentSource));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const position=gl.getAttribLocation(program,'aPosition'),color=gl.getAttribLocation(program,'aColor'),surface=gl.getAttribLocation(program,'aSurface');
  const matrix=gl.getUniformLocation(program,'uMatrix'),clock=gl.getUniformLocation(program,'uTime'),mist=gl.getUniformLocation(program,'uSky'),inside=gl.getUniformLocation(program,'uInterior');

  const staticMeshes=new WeakMap();
  const dynamicMesh=gl.createBuffer();
  const sky=rgb('#a4d8ec');
  rookbackRenderer=createRookbackRenderer(gl,compile,()=>{
    for(const canvas of waitingForRookback){
      if(!canvas.isConnected)continue;
      const redraw=cameraState.get(canvas);
      if(redraw)redraw(render3d);
      const state=movement.get(canvas);
      if(state&&!state.task)state.task=requestAnimationFrame(t=>frame(canvas,state,t,render3d));
    }
    waitingForRookback.clear();
  });
  function batch(mesh,temporary){
    if(!mesh.data.length)return;
    let b=staticMeshes.get(mesh);
    if(temporary||!b){
      b=temporary?dynamicMesh:gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,b);
      gl.bufferData(gl.ARRAY_BUFFER,mesh.dataArray(),temporary?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
      if(!temporary)staticMeshes.set(mesh,b);
    }else gl.bindBuffer(gl.ARRAY_BUFFER,b);
    for(const a of [position,color,surface])gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(position,3,gl.FLOAT,false,28,0);
    gl.vertexAttribPointer(color,3,gl.FLOAT,false,28,12);
    gl.vertexAttribPointer(surface,1,gl.FLOAT,false,28,24);
    gl.drawArrays(gl.TRIANGLES,0,mesh.data.length/7);
  }
  return (output,ground,figure,eye,center,time,roomColor)=>{
    const css=output.getBoundingClientRect();
    const aspect=css.width&&css.height?css.width/css.height:output.width/output.height;
    const width=Math.max(64,Math.min(1440,Math.round((css.width||output.width)*Math.min(window.devicePixelRatio||1,2))));
    const height=Math.max(40,Math.round(width/aspect));
    if(bufferCanvas.width!==width)bufferCanvas.width=width;
    if(bufferCanvas.height!==height)bufferCanvas.height=height;
    if(output.width!==width)output.width=width;
    if(output.height!==height)output.height=height;
    gl.viewport(0,0,width,height);
    const atmosphere=roomColor?rgb(roomColor):sky;
    gl.clearColor(...atmosphere,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    const view=new Float32Array(mult(perspective(aspect),lookAt(eye,center)));
    gl.uniformMatrix4fv(matrix,false,view);
    gl.uniform1f(clock,time);
    gl.uniform3fv(mist,atmosphere);
    gl.uniform1i(inside,roomColor?1:0);
    if(Array.isArray(ground))for(const section of ground)batch(section,false);
    else batch(ground,false);
    batch(figure,true);
    if(rookbackRenderer.ready)rookbackRenderer.draw(figure.rookbacks,view,atmosphere,performance.now()/1000,Boolean(roomColor));
    else {
      for(const canvas of waitingForRookback)if(!canvas.isConnected)waitingForRookback.delete(canvas);
      waitingForRookback.add(output);
    }
    const ctx=output.getContext('2d');
    ctx.drawImage(bufferCanvas,0,0);
  };
}
function renderer(){
  if(render3d===undefined){
    try{render3d=setup();}
    catch(error){console.warn('3D display unavailable',error);render3d=null;}
  }
  return render3d;
}
function marker(mesh,x,z,time){
  const y=1.46+Math.sin(time*3+x)*.075,r=.10,c='#f3c77c';
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,b=(i+1)*Math.PI/2;
    const p=[x+Math.cos(a)*r,y,z+Math.sin(a)*r];
    const q=[x+Math.cos(b)*r,y,z+Math.sin(b)*r];
    mesh.tri(p,q,[x,y+.168,z],c);
    mesh.tri(q,p,[x,y-.151,z],'#d5a351');
  }
}
function footing(x,y,t,id,gear){
  const terrain=tile(Math.round(x),Math.round(y));
  if(terrain==='water')return -.075+Math.sin(t*4)*.03;
  if(terrain==='gap'&&(id==='kite'||gear==='wing'))return .21+Math.sin(t*5)*.045;
  return 0;
}
function approach(a,b,k){return a+(b-a)*k;}
function turn(current,target,smooth){
  const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));
  return current+delta*smooth;
}
function companionLook(x,z,yaw,targetX,targetZ,moving,previous){
  const angle=Math.atan2(z-targetZ,targetX-x)-yaw;
  const relative=Math.atan2(Math.sin(angle),Math.cos(angle));
  const bounded=Math.max(-.60,Math.min(.60,relative));
  const focus=Math.abs(relative)<1.17&&Math.hypot(targetX-x,targetZ-z)<2.0?.59:0;
  return {yaw:approach(previous?.yaw??0,bounded,.13),
    focus:approach(previous?.focus??0,focus,.10),
    active:approach(previous?.active??0,moving?.08:1,.14)};
}
function frame(canvas,state,time,draw){
  state.task=0;
  if(canvas.hidden||document.hidden||!canvas.isConnected)return;
  if(time-state.last>32){
    state.last=time;
    const {save,companion}=state;
    const sx=save.position.x,sz=save.position.y;
    if(sx!==state.xTarget||sz!==state.zTarget){
      state.playerAngle=Math.atan2(state.zTarget-sz,sx-state.xTarget);
      state.xTarget=sx;state.zTarget=sz;
    }
    state.x=approach(state.x,sx,.44);
    state.z=approach(state.z,sz,.44);
    const dx=companion.x-state.fx,dz=companion.y-state.fz;
    if(Math.hypot(dx,dz)>.12)state.followerYaw=turn(state.followerYaw??state.yaw,Math.atan2(-dz,dx),.44);
    state.fx=approach(state.fx,companion.x,companion.wandering?.18:.48);
    state.fz=approach(state.fz,companion.y,companion.wandering?.18:.48);
    state.cx=approach(state.cx,state.x,.25);
    state.cz=approach(state.cz,state.z,.25);
    state.yaw=turn(state.yaw,state.playerAngle,.34);
    const activeGear=activeTravel(save,{x:Math.round(state.fx),y:Math.round(state.fz)});
    const travel=activeGear?{Travel:activeGear}:{};
    const phase=Math.sin(time*.012)*Math.min(1,Math.hypot(state.x-sx,state.z-sz)*3);
    const followerPhase=Math.sin(time*.013)*Math.min(1,Math.hypot(state.fx-companion.x,state.fz-companion.y)*3);
    const t=time/1000,m=new Mesh();
    for(const [i,o] of opponents.entries()){
      if(Math.abs(o.x-state.cx)>8||Math.abs(o.y-state.cz)>8)continue;
      m.at(o.x,0,o.y,-Math.PI*.42,()=>scout(m,['#a96956','#507f74','#827796'][i],0,'warden'));
      if(save.stage==='trail'&&!save.wins.includes(o.id))marker(m,o.x,o.y,t);
    }
    for(const person of people){
      if(Math.abs(person.x-state.cx)>8||Math.abs(person.y-state.cz)>8)continue;
      const nearby=Math.abs(state.x-person.x)+Math.abs(state.z-person.y)<1.45;
      const facing=nearby&&person.kind!=='busy'?Math.atan2(person.y-state.z,state.x-person.x):-.92;
      m.at(person.x,0,person.y,facing,()=>scout(m,person.color,Math.sin(t*2+person.x)*.15,person.prop));
      if(person.id==='tamsin'&&save.stage==='town'||
         person.kind==='beekeeper'&&save.stage==='trail'&&!save.complete&&save.wins.length===3)marker(m,person.x,person.y,t);
    }
    if(save.stage==='ceremony')marker(m,ceremonySite.x,ceremonySite.y,t);
    m.at(state.x,footing(state.x,state.z,t,save.companion,save.gear),state.z,state.yaw,()=>wayfarer(m,save.player?.avatar,phase));
    const companionHeight=footing(state.fx,state.fz,t,save.companion,save.gear);
    const advancing=Math.hypot(state.fx-companion.x,state.fz-companion.y)>.065;
    const activity=save.companion==='rook'?companion.playing:null;
    let playProgress;
    if(activity){
      const dx=activity.x-companion.x,dz=activity.y-companion.y;
      state.followerYaw=turn(state.followerYaw??state.yaw,Math.atan2(-dz,dx),.35);
      playProgress=Math.min(1,Math.max(0,(time-activity.started)/2470));
      const hit=Math.max(0,Math.min(1,(playProgress-.46)/.26));
      const reach=.54+.34*(1-(1-hit)**2);
      const roll=.10*Math.sin(Math.PI*hit);
      const x=companion.x+dx*reach-dz*roll,z=companion.y+dz*reach+dx*roll;
      m.ellipse(x,.040+.050*Math.sin(Math.PI*hit),z,.065,.048,.048,'#9f8a67',8,4,hit*5);
    }
    const followerYaw=state.followerYaw??state.yaw;
    if(save.companion==='rook'&&!reducedMotion()){
      state.look=companionLook(state.fx,state.fz,followerYaw,state.x,state.z,advancing||Boolean(activity),state.look);
    }
    if(save.companion)m.at(state.fx,companionHeight,state.fz,followerYaw,()=>animal(m,save.companion==='rook'&&save.companionProgress?.rook?.stage==='adult'?'rook-adult':save.companion==='emberfin'&&save.companionProgress?.emberfin?.stage==='adolescent'?'emberfin-adolescent':save.companion,travel,
      followerPhase,null,companionHeight>.1,{clip:activity?'PebblePlay':advancing?'Run':companion.wandering?'Sniff':'Idle',
        progress:playProgress,look:reducedMotion()||activity?null:state.look}));
    const damaged=save.stage==='trail',open=save.wins.length===3,key=`${open}/${damaged}`;
    if(!worlds.has(key))worlds.set(key,buildWorld(open,damaged));
    const inTown=sx<=13&&sz>=10||sx>=33;
    state.wide=approach(state.wide,inTown?1:0,.26);
    const center=[state.cx+.12,.65,state.cz-.85];
    const eye=add(center,[.85,3.05+state.wide*.65,5.2+state.wide*.55]);
    const world=worlds.get(key);
    const visible=world.chunks.filter(c=>Math.abs(c.x-state.cx)<14&&Math.abs(c.z-state.cz)<13);
    draw(canvas,[world.ground,...visible.map(c=>c.mesh)],m,eye,center,t);
  }
  const {position}=state.save;
  const moving=Math.hypot(state.x-position.x,state.z-position.y,state.fx-state.companion.x,state.fz-state.companion.y,state.cx-state.x,state.cz-state.z)>.025;
  if(moving||!reducedMotion())state.task=requestAnimationFrame(t=>frame(canvas,state,t,draw));
}
export function overworld(canvas,save,companion,time){
  const draw=renderer();
  if(!draw){fallback.overworld(canvas,save,companion,time);return;}
  let st=movement.get(canvas);
  if(!st){
    const {x,y:z}=save.position;
    st={x,z,cx:x,cz:z,fx:companion.x,fz:companion.y,xTarget:x,zTarget:z,playerAngle:Math.PI/2,yaw:Math.PI/2,wide:x<=13&&z>=10||x>=33?1:0,last:-100,task:0};
    movement.set(canvas,st);
  }
  st.save=save;st.companion=companion;
  if(!st.task)st.task=requestAnimationFrame(t=>frame(canvas,st,t,draw));
}
function staticScene(canvas,drawFrame){
  const draw=renderer();
  if(!draw)return false;
  drawFrame(draw);
  if(!observedCanvases.has(canvas)){
    observedCanvases.add(canvas);
    const observer=new ResizeObserver(()=>{
      if(!canvas.isConnected){observer.disconnect();return;}
      cameraState.get(canvas)?.(draw);
    });
    observer.observe(canvas);
  }
  cameraState.set(canvas,drawFrame);
  return true;
}
export function arena(canvas,opponent,round,companion,gear,foeGear,cue){
  const draw=renderer();
  if(!draw){
    fallback.arena(canvas,opponent,round,companion,gear,foeGear);
    return;
  }
  const start=performance.now(), duration=cue?365:0;
  function battleFrame(time){
    if(!canvas.isConnected)return;
    const step=duration?Math.min(1,(time-start)/duration):1;
    const swing=Math.sin(Math.PI*step);
    const skill=cue?.kind==='skill'?cue.move:null;
    const self=cue==='strike'?swing:skill?.origin?.kind==='body'&&skill.damage?swing*.50:0, foe=cue==='counter'?swing:0;
    const m=new Mesh();
    m.at(-1.44+self*.67-foe*.15,self*.13,.26,0,()=>animal(m,companion,gear,self,undefined,false,
      self>0?{clip:'Run',progress:step}:undefined));
    m.at(1.44-foe*.64+self*.15,foe*.13,-.23,Math.PI,()=>animal(m,'rook',foeGear,foe,[tint(opponent.palette[0],1.20),tint(opponent.palette[1],1.18)]));
    if(skill&&step<1){
      const mature=companion==='rook-adult';
      const castY=skill.origin.kind==='mouth'?(mature?1.49:.48):mature?.92:.45;
      const castX=skill.origin.kind==='mouth'?-1.44+.47:-1.44+.18;
      const kind=skill.id;
      const fire=['fireball','emberSpit','volcanicBreath'].includes(kind);
      const water=['waterJet','waterCannon','glacialBeam'].includes(kind);
      const tintColor=fire?'#ee7938':water?'#79cbe3':'#cab989';
      if(skill.origin.kind!=='body'){
        const travel=Math.max(0,(step-.22)/.78);
        const center=castX+travel*(1.29-castX);
        m.ellipse(center,castY+( .46-castY)*travel,.26-travel*.47,
          .12+swing*.065,.10+swing*.06,.11+swing*.05,tintColor,10,5);
      }
      if(kind==='earthWall')for(const [x,z] of [[-.77,.26],[-1.44,.76],[-1.44,-.25]]){
        const h=Math.max(.03,.63*swing);
        m.box(x,h*.5,z,x===-.77?.12:.66,h,x===-.77?.95:.12,'#757667');
      }
      if(['boulderGuard','basaltBrace','steamVeil'].includes(kind)){
        m.ellipse(-1.44,castY,.26,.64,.22+swing*.44,.56,tintColor,10,5);
      }
    }
    if(cue==='spell'&&step<1){
      const r=.58+swing*.13;
      for(let i=0;i<9;i++){
        const a=angle*i/9+step*.7;
        m.ellipse(-1.44+r*Math.cos(a),.23+swing*.45,r*Math.sin(a)+.26,.029,.065,.029,'#d5cb86',5,3);
      }
    }
    draw(canvas,arenaGround,m,[.56,2.16,4.46],[0,.43,0],round);
    if(step<1)requestAnimationFrame(battleFrame);
  }
  if(duration)requestAnimationFrame(battleFrame);
  else staticScene(canvas,()=>battleFrame(start));
}
export function ceremony(canvas){
  if(staticScene(canvas,draw=>{
    const m=new Mesh();
    for(const [i,id] of ['rook','silt','kite'].entries())m.at((i-1)*1.81,0,.16,.34,()=>animal(m,id,{}));
    draw(canvas,ceremonyGround,m,[.85,2.85,6.92],[0,.49,-.50],0);
  }))return;
  fallback.ceremony(canvas);
}
export function portrait(canvas,id){
  if(staticScene(canvas,draw=>{
    const m=new Mesh();
    m.at(0,0,0,-.27,()=>animal(m,id,{}));
    draw(canvas,portraitGround,m,[2.32,id==='rook-adult'?2.15:1.5,2.55],[0,id==='rook-adult'?.98:id==='kite'?.51:.42,0],0);
  }))return;
  fallback.creature(canvas.getContext('2d'),id,4,2);
}

function beam(mesh,a,b,r,color){
  const n=unit(diff(b,a));
  const u=unit(cross(n,Math.abs(n[1])>.85?[1,0,0]:[0,1,0]));
  const v=cross(n,u);
  const point=(p,k)=>add(p,u.map((x,i)=>r*(x*Math.cos(k*angle/6)+v[i]*Math.sin(k*angle/6))));
  for(let k=0;k<6;k++)mesh.quad(point(a,k),point(a,k+1),point(b,k+1),point(b,k),color);
}
function wayfarer(m,id,phase=0){
  const style=avatars[id]||avatars.male, female=id==='female';
  const coat=style.coat, skin=style.skin, hair=style.hair;
  const stride=.14*phase;
  groundShadow(m,.30);
  for(const side of [-1,1]){
    const shift=stride*side;
    const lift=.085*Math.max(0,phase*side);
    const hip=[0,.48,side*.109], knee=[shift*.55+.035,.28+lift*.5,side*.109], ankle=[shift,.12+lift,side*.109];
    beam(m,hip,knee,.092,'#413934'); beam(m,knee,ankle,.078,'#413934');
    m.box(.072+shift,.109+lift,side*.109,.261,.132,.177,'#382d29');
    m.box(.019+shift,.22+lift,side*.109,.175,.194,.162,'#514036');
    m.box(.06+shift,.216+lift,side*.109,.16,.036,.17,'#997b52');
  }
  m.taper(0,.394,0,female?.219:.249,.158,.426,female?'#49343e':'#542e32',10);
  m.taper(0,.705,0,.190,female?.217:.252,.181,coat,10);
  m.box(.013,.59,0,.382,.067,.423,'#4a382d');
  m.box(.214,.594,0,.033,.077,.089,'#bc975b');
  m.box(.08,.498,.221,.144,.193,.094,'#78563c');
  m.box(.094,.542,.270,.145,.073,.026,'#977354');
  m.box(.098,.565,.271,.049,.056,.029,'#e5cea1');
  for(const side of [-1,1]){
    m.ellipse(-stride*side*.45,.724,side*.224,.103,.176,.078,side===1&&!female?'#a7916d':coat,9,5);
    m.ellipse(.046-stride*side,.518,side*.252,.069,.123,.066,'#544236',8,4);
    m.ellipse(.068-stride*side*1.5,.417,side*.255,.066,.088,.054,skin,8,4);
  }
  m.ellipse(.055,1.014,0,.196,.226,.167,skin,12,6);
  m.ellipse(-.013,1.142,0,.217,.149,.177,hair,12,5);
  m.ellipse(-.146,.989,0,.107,female?.266:.21,.177,hair,10,6);
  m.ellipse(.247,1.015,0,.034,.049,.038,skin,8,5);
  for(const side of [-1,1]){
    m.ellipse(-.070,.987,side*.155,.116,female?.19:.146,.063,tint(hair,1.15),10,5,-.15);
    m.ellipse(.041,1.18,side*.10,.155,.065,.088,hair,10,5,-.28*side);
    m.ellipse(.046,1.026,side*.183,.097,.042,.075,skin,8,4);
    m.ellipse(.22,1.060,side*.092,.025,.023,.035,'#412922',8,5);
    m.ellipse(.238,1.064,side*.087,.011,.013,.014,'#d9a95c',7,4);
    const h=[-.029,1.215,side*.105],mid=[-.062,1.335,side*.182],tip=[-.181,1.392,side*.208];
    beam(m,h,mid,.057,'#453735');
    beam(m,mid,tip,.039,'#342d2e');
    m.ellipse(tip[0]-.031,tip[1]+.01,tip[2],.046,.025,.026,'#3c3330',8,3,-.24);
  }
  m.tri([-.08,.831,-.203],[-.252,.405,-.22],[-.228,.444,.255],coat);
  m.tri([-.08,.831,-.203],[-.228,.444,.255],[-.10,.817,.205],tint(coat,.86));
  const tail=[[-.136,.486,0],[-.263,.317,-.11+phase*.035],[-.427,.208,-.19+phase*.075],[-.525,.248,-.19+phase*.11]];
  for(let i=0;i<tail.length-1;i++)beam(m,tail[i],tail[i+1],.035-i*.007,skin);
  m.tri(tail[3],[-.594,.206,tail[3][2]],[-.582,.288,tail[3][2]],tint(skin,.91));
}
function trialLandscape(){
  const m=new Mesh();
  m.plane(0,-.315,0,23,24,'#439faa',1);
  for(let z=-8;z<=7;z++)for(let i=0;i<5;i++){
    const x=(i-2)*.88+((z+9)%4)*.14;
    m.plane(x,-.303,z*.87,.43+((z+i+13)%3)*.23,.044,'#9ad5c7',2);
  }
  for(const side of [-1,1]){
    m.box(side*6,-.20,0,6.1,.385,19,'#a89a69');
    m.plane(side*6,.005,0,6.0,18.8,'#8dab67');
    m.plane(side*5,.012,0,4.05,2.1,'#d3bc82');
    for(let z=-7;z<8;z++){
      for(const x of [side*(2.99+((z+13)%4)*.07),side*(3.23+((z+10)%4)*.12)]){
        m.at(x,-.105,z*.97,.14,()=>rock(m,.57));
      }
    }
    for(const [x,z] of [[4.7,-4.1],[5.5,-2.1],[6.5,-5.3],[7.3,2.3],[7.1,-1.1],[5.7,3.2],[8.1,-6.3]]){
      m.at(x*side,0,z,0,()=>tree(m,((x+9)*5|0)%4));
    }
    for(let i=0;i<6;i++)m.at(side*(3.53+i*.32),0,1.28+Math.sin(i)*.14,0,()=>flowers(m,i*9,'#e8ce8b'));
  }
  m.at(-3.75,.02,-3.3,.05,()=>building(m,2,false));
  m.at(3.81,0,-3.75,.3,()=>{
    m.box(0,.66,0,.72,1.32,.72,'#9c9381');
    m.box(0,1.34,0,.82,.12,.82,'#bcb29b');
    for(const x of [-.28,.28])for(const z of [-.28,.28])m.box(x,1.60,z,.126,.58,.128,'#b6a88a');
    m.taper(0,1.47,0,.185,.089,.225,'#b5a06a',8);
    roof(m,0,1.899,0,1.14,1.10,.53,'#80584b');
  });
  for(let i=0;i<11;i++){
    const h=.45+(i%4)*.17;
    m.ellipse((i-5)*2.3,-.24,-9.19,2.2,h*2,2.6,'#7ba390',8,4);
  }
  for(const side of [-1,1])for(let i=0;i<110;i++){
    const x=side*(3.15+((i*73)%490)/100),z=-7+((i*137)%1400)/100;
    if(Math.abs(z)<1.1)continue;
    const h=.09+(i%5)*.035;
    for(let j=0;j<3;j++)m.tri([x+j*.035,.012,z],[x+.055+j*.035,.012,z],[x+.025+j*.035,h,z+.05],['#527b36','#7fa34c','#a6b75b'][j]);
  }
  return m;
}
let trialGround;
function bridgeSpan(m,broken,t){
  for(const x of [-2.07,2.07]){
    m.box(x,-.092,0,.46,.65,1.4,'#958e7e');
    m.box(x,.17,0,.62,.12,1.54,'#bbb3a3');
  }
  const collapse=broken?Math.min(1,t):0;
  for(let j=0;j<24;j++){
    const x=(j-11.5)*.248, piece=Math.abs(x)<.98;
    if(piece&&collapse>.97)continue;
    const fall=piece?collapse*collapse*(.63+(j%3)*.28):0;
    const slope=piece?collapse*((j%3)-1)*.23:0;
    const y=.28-fall;
    const z1=-.73,z2=.73;
    const color=tint('#b99158',.88+(j%5)*.055);
    m.quad([x-.119,y-slope,z1],[x-.119,y-slope,z2],[x+.119,y+slope,z2],[x+.119,y+slope,z1],color);
    m.quad([x-.119,y-slope-.12,z2],[x+.119,y+slope-.12,z2],[x+.119,y+slope,z2],[x-.119,y-slope,z2],tint(color,.76));
  }
  for(const sign of [-1,1]){
    for(const x of [-2.84,-1.99,1.99,2.84]){
      m.box(x,.52,sign*.70,.10,.53,.1,'#806340');
      m.box(x,.803,sign*.70,.136,.066,.135,'#c29b63');
    }
    for(const side of [-1,1]){
      beam(m,[side*2.82,.729,sign*.70],[side*1.99,.674,sign*.70],.026,'#91724e');
      beam(m,[side*1.99,.674,sign*.70],[side*(1.05+.12*collapse),.562-.22*collapse,sign*.70],.026,'#aa8c61');
    }
    if(!broken||collapse<.08)beam(m,[-1.07,.56,sign*.70],[1.07,.56,sign*.70],.027,'#ac8a5d');
  }
  if(broken){
    for(let i=0;i<9;i++){
      const x=-.93+i*.24,z=.53+(i%4)*.16;
      m.ellipse(x,-.274+Math.sin(t*6+i)*.014,z,.113,.020,.055,'#b1dad0',7,3);
    }
  }
}
export function bridgeScene(canvas,beat,done,cue,avatar){
  const draw=renderer();
  if(!draw){fallback.ceremony(canvas);return;}
  if(!trialGround)trialGround=trialLandscape();
  const animate=true;
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches??false;
  const start=performance.now();
  let last=-100;
  const render=(time)=>{
    if(!canvas.isConnected)return;
    const animating=animate&&!reduced;
    const fraction=animating?Math.max(0,Math.min(1,(time-start)/3400)):1;
    if(time-last>40){
      last=time;
      const m=new Mesh(), choosing=beat==='choose';
      bridgeSpan(m,beat!=='warning',cue==='ring'?fraction:1);
      if(choosing){
        for(let i=0;i<24;i++)m.box(-2.875+i*.25,.108,1.49,.233,.10,1.16,tint('#b39058',.88+(i%5)*.041));
        m.box(0,.041,1.090,6.17,.08,.14,'#86683f');
        m.box(0,.041,1.89,6.17,.08,.14,'#86683f');
        for(const x of [-2.82,2.82])for(const z of [1.01,1.96])m.box(x,.201,z,.097,.40,.097,'#8e6b43');
      }
      const workerHome=done.length===3 ? 1.59+1.73*(cue==='kite'?fraction:1) : 1.59;
      m.at(workerHome,.29,-.36,Math.PI,()=>scout(m,'#a77852',0,'warden'));
      m.at(done.includes('silt')?1.87+1.62*(cue==='silt'?fraction:1):1.87,done.includes('silt')?.27*(1-(cue==='silt'?fraction:1)):.27,.21,Math.PI,()=>scout(m,'#536b79',0,'warden'));
      m.at(-3.85,.01,.96,-.33,()=>wayfarer(m,avatar));
      m.at(-3.57,.02,-.69,-.22,()=>scout(m,'#876d64',0,'staff'));
      const towards=(id,old,end)=>done.includes(id)&&!choosing?old+(end-old)*(cue===id?fraction:1):old;
      const rx=towards('rook',-2.96,-1.41),rz=towards('rook',.37,.12);
      m.at(choosing?-1.54:rx,choosing?.162:.285,choosing?1.43:rz,choosing?-Math.PI/2:0,()=>animal(m,'rook',{},cue==='rook'?Math.sin(fraction*18)*Math.sin(Math.PI*fraction):Math.sin(time*.003)*.06,
        undefined,false,cue==='rook'&&fraction<1?{clip:'Run'}:choosing?{clip:'Sniff',progress:fraction%1}:undefined));
      const sx=towards('silt',-2.96,1.05),sz=towards('silt',1.38,1.18);
      m.at(choosing?-.04:sx,choosing?.162:-.10,choosing?1.68:sz,choosing?-Math.PI/2:0,()=>animal(m,'silt',{},cue==='silt'?Math.sin(fraction*22)*Math.sin(Math.PI*fraction):0));
      const kx=towards('kite',-2.99,2.82),kz=towards('kite',-.98,-.74);
      const gliding=cue==='kite'&&fraction<1;
      const selecting=choosing&&(!gliding);
      const ky=gliding?.29+Math.sin(Math.PI*fraction)*1.08:.28;
      m.at(choosing?1.68:kx,choosing?.162:gliding?.29+Math.sin(Math.PI*fraction)*1.08:.28,choosing?1.28:kz,choosing?-Math.PI/2:0,()=>animal(m,'kite',{},0,null,gliding));
      if(done.includes('kite')){
        const anchor=[-2.84,.73,-.70];
        const end=gliding?[kx+.57,ky+.54,kz]:[2.84,.73,-.70];
        const sag=gliding?.12+.12*fraction:.12;
        let prev=anchor;
        for(let i=1;i<=32;i++){
          const u=i/32, next=anchor.map((v,j)=>v+(end[j]-v)*u);
          next[1]-=4*sag*u*(1-u);
          beam(m,prev,next,.014,'#d2b880');prev=next;
        }
      }
      const orbit=Math.sin((time-start)*.00045);
      const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
      const distance=Math.max(5.0,3.05/(Math.tan(.32)*Math.min(aspect,2)));
      const eye=choosing?[0,1.55,1.5+distance]:beat==='warning'?[-4+fraction*2,2.1,5.8]:cue==='rook'?[-2.5+fraction,1.45,4.3]:cue==='silt'?[.1+fraction,1.1,4.7]:cue==='kite'?[1.5,2.3,5.3]:[-.9+orbit*.85,2.3,6.4];
      if(choosing){
        const rect=canvas.getBoundingClientRect(), matrix=mult(perspective(rect.width/Math.max(1,rect.height)),lookAt(eye,[0,.62,1.5]));
        canvas.companionTargets=[['rook',-1.54,.48,1.43],['silt',-.04,.38,1.68],['kite',1.68,.53,1.28]].map(([id,x,y,z])=>{
          const v=[x,y,z,1],q=[0,1,2,3].map(r=>v.reduce((sum,n,c)=>sum+n*matrix[c*4+r],0));return {id,x:.5+.5*q[0]/q[3],y:.5-.5*q[1]/q[3]};
        });
      }
      draw(canvas,trialGround,m,eye,[0,choosing?.62:.16,choosing?1.5:0],time/1000);
    }
    if(!reduced&&canvas.isConnected)requestAnimationFrame(render);
  };
  if(animate&&!reduced)requestAnimationFrame(render);
  else staticScene(canvas,()=>render(start));
}

function marketBuilding(m,service){
  const clinic=service.id==='clinic',shop=service.id==='shop';
  const siding=clinic?'#ded0ac':shop?'#c49e8a':'#d3b493';
  const trim=clinic?'#526a64':shop?'#58364d':'#74503b';
  m.box(0,.107,-.03,2.63,.215,1.77,clinic?'#828d7e':'#837060');
  m.box(0,.88,-.03,2.53,1.53,1.64,siding);
  for(const x of [-1.20,1.20]){
    m.box(x,.96,.827,.11,1.46,.13,trim);
    m.box(x,.22,.881,.16,.19,.18,clinic?'#8f9d88':'#917857');
    m.box(x,1.59,.854,.21,.093,.20,trim);
  }
  m.box(0,1.49,.849,2.56,.097,.12,trim);
  m.box(0,.23,.834,2.56,.098,.10,trim);
  roof(m,0,1.67,-.03,2.76,1.96,clinic?.51:.68,service.color);
  for(const side of [-1,1]){
    for(let z=0;z<3;z++){
      m.box(side*1.267,.38+z*.28,.18,.019,.034,1.04,clinic?'#9eab96':'#927262');
    }
  }
  m.box(0,.686,.846,.79,1.10,.077,trim);
  m.box(0,.660,.894,.60,.986,.026,shop?'#844e66':clinic?'#648c7f':'#98704f');
  m.box(0,.624,.917,.43,.28,.020,trim);
  m.box(0,.956,.918,.36,.254,.018,clinic?'#a9c9b9':'#d2a873');
  m.box(.34,.63,.923,.067,.11,.025,'#322b25');
  m.ellipse(.267,.637,.942,.031,.027,.03,'#dbb474',8,5);
  m.box(0,.060,1.008,1.08,.12,.36,clinic?'#aeb5a2':'#8e7a65');
  m.box(0,.115,.971,.92,.078,.25,clinic?'#c6cbbb':'#af987a');
  if(shop){
    for(const x of [-.86,.86]){
      m.box(x,.847,.85,.61,.62,.068,trim);
      m.box(x,.855,.901,.47,.48,.024,'#d2a77f');
      m.box(x,.84,.917,.035,.49,.034,trim);
      m.box(x,.85,.922,.49,.033,.03,trim);
      m.box(x,.555,.932,.65,.063,.199,trim);
      m.at(x,1.22,.88,0,()=>{
        for(let i=0;i<6;i++){
          const dx=(i-2.5)*.113;
          m.quad([dx-.057,.13,0],[dx+.056,.13,0],[dx+.056,0,.31],[dx-.057,0,.31],
            i%2?'#ccaa90':'#75466e');
          m.box(dx,-.035,.313,.112,.087,.024,i%2?'#ccaa90':'#75466e');
        }
      });
    }
  }else{
    for(const x of [-.84,.84]){
      window(m,x,.90,.85);
      if(clinic){
        m.box(x-.197,.90,.908,.051,.324,.07,'#729b8e');
        m.box(x+.197,.90,.908,.051,.324,.07,'#729b8e');
        m.box(x,.723,.955,.33,.052,.125,'#516b5a');
      }else{
        m.box(x,.708,.99,.34,.087,.16,'#825647');
        m.ellipse(x,.78,1.0,.13,.07,.053,'#747e4b',8,4);
      }
    }
  }
  m.box(0,1.417,.943,.47,.274,.066,trim);
  m.box(0,1.417,.984,.389,.204,.028,service.color);
  if(clinic){
    m.box(0,1.418,1.010,.205,.046,.033,'#fff0cf');
    m.box(0,1.418,1.011,.046,.168,.033,'#fff0cf');
  }else{
    const swatches=shop?['#e8cc89','#b690ac']:['#e3c397','#d4af78'];
    for(const [i,x] of [-.064,.064].entries()){
      m.box(x,1.42,1.005,.101,.145,.018,swatches[i]);
    }
  }
  for(const side of [-1,1]){
    m.box(side*.49,1.185,.929,.071,.116,.077,'#64443a');
    m.box(side*.49,1.098,.985,.092,.124,.076,'#edc480');
  }
}

const interiorMeshes=new Map();
function flatInterior(canvas,building,player,companion){
  const ctx=canvas.getContext('2d');
  const rect=canvas.getBoundingClientRect();
  canvas.width=Math.max(256,Math.round(rect.width));
  canvas.height=Math.max(180,Math.round(rect.height));
  const size=Math.min(canvas.width/10,canvas.height/9);
  const left=(canvas.width-9*size)/2,top=(canvas.height-8*size)/2;
  ctx.fillStyle='#20302b';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  for(const [y,row] of plans[building.id].entries())for(const [x,c] of [...row].entries()){
    ctx.fillStyle=c==='#'?'#746954':c==='.'?'#ae936f':building.color;
    ctx.fillRect(left+x*size,top+y*size,size-1,size-1);
    if(c==='.')continue;
    ctx.fillStyle='#efe1bb';
    ctx.font=Math.floor(size*.42)+'px sans-serif';
    const glyph={B:'Bed',L:'Shelf',S:'Seat',D:'Desk',T:'Table',C:'Shop',H:'Care'}[c];
    if(glyph)ctx.fillText(glyph,left+x*size+3,top+y*size+size*.61,size-5);
  }
  ctx.fillStyle='#f7cf7c';
  ctx.beginPath();ctx.arc(left+(player.x+.5)*size,top+(player.y+.5)*size,size*.29,0,angle);ctx.fill();
  if(companion){
    ctx.fillStyle='#bada8e';
    ctx.beginPath();ctx.arc(left+(companion.x+.5)*size,top+(companion.y+.5)*size,size*.23,0,angle);ctx.fill();
  }
}

function drawInterior(canvas,state,time,draw){
  const {building,player,companion,save}=state;
  const figure=new Mesh();
  const tween=reducedMotion()?1:.43;
  state.x=approach(state.x,player.x,tween);
  state.z=approach(state.z,player.y,tween);
  state.yaw=turn(state.yaw,player.yaw,tween);
  const step=Math.hypot(player.x-state.x,player.y-state.z);
  figure.at(state.x,0,state.z,state.yaw,()=>wayfarer(figure,save.player?.avatar,Math.sin(time*.016)*Math.min(1,step*3)));
  if(save.companion&&companion){
    const dx=companion.x-state.fx,dz=companion.y-state.fz;
    const moving=Math.hypot(dx,dz)>.065;
    if(moving)state.followerYaw=turn(state.followerYaw,Math.atan2(-dz,dx),tween);
    state.fx=approach(state.fx,companion.x,tween);
    state.fz=approach(state.fz,companion.y,tween);
    if(save.companion==='rook'&&!reducedMotion()){
      state.look=companionLook(state.fx,state.fz,state.followerYaw,state.x,state.z,moving,state.look);
    }
    figure.at(state.fx,0,state.fz,state.followerYaw,()=>animal(figure,save.companion,{},0,null,false,
      {clip:moving?'Run':'Idle',look:reducedMotion()?null:state.look}));
  }
  const aspect=canvas.clientWidth/Math.max(canvas.clientHeight,1);
  const portrait=aspect<1.1;
  const cx=4+(state.x-4)*(portrait?.62:.29);
  const cz=3.36+(state.z-3.36)*(portrait?.58:.36);
  const center=[cx,.44,cz];
  const eye=add(center,portrait?[.42,6.70,7.55]:[1.03,6.13,7.74]);
  draw(canvas,interiorMeshes.get(building.id),figure,eye,center,time/1000,interiorBackdrop(building.id));
}

export function townInterior(canvas,building,player,companion,save){
  const draw=renderer();
  if(!draw){flatInterior(canvas,building,player,companion);return;}
  if(!interiorMeshes.has(building.id))interiorMeshes.set(building.id,buildInterior(Mesh,building));
  let state=roomMotion.get(canvas);
  if(!state){
    state={x:player.x,z:player.y,yaw:player.yaw,fx:companion?.x??player.x,
      fz:companion?.y??player.y,followerYaw:player.yaw,last:-100,task:0};
    roomMotion.set(canvas,state);
  }
  Object.assign(state,{building,player,companion,save});
  if(reducedMotion()){
    staticScene(canvas,render=>drawInterior(canvas,state,performance.now(),render));
    return;
  }
  if(state.task)return;
  const tick=time=>{
    state.task=0;
    if(roomMotion.get(canvas)!==state||canvas.hidden||!canvas.isConnected||document.hidden)return;
    if(time-state.last>=40){
      state.last=time;
      drawInterior(canvas,state,time,draw);
    }
    state.task=requestAnimationFrame(tick);
  };
  state.task=requestAnimationFrame(tick);
}

document.addEventListener('visibilitychange',()=>{
  if(document.hidden)return;
  const canvas=document.getElementById('field');
  const state=canvas&&roomMotion.get(canvas);
  if(state&&!state.task)townInterior(canvas,state.building,state.player,state.companion,state.save);
});

export function resetWorldCamera(canvas){
  for(const states of [movement,roomMotion]){
    const state=states.get(canvas);
    if(state?.task)cancelAnimationFrame(state.task);
    states.delete(canvas);
  }
  cameraState.delete(canvas);
}
