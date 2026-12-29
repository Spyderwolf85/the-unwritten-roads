// Cutaway interior furniture and architecture. The same plan drives collision.
import {plans} from 'roads/town.js';

const finishes={
  home:{floor:['#815638','#946543','#9f714c','#744b33'], wall:'#d7b78d', wood:'#674332', cloth:'#a2503d', dusk:'#211c1b'},
  office:{floor:['#6d513b','#795c45','#896348','#78543c'], wall:'#c2b894', wood:'#483c2e', cloth:'#4d6f58', dusk:'#1c2422'},
  shop:{floor:['#62463a','#725344','#7f5949','#8d634d'], wall:'#c49b86', wood:'#54352e', cloth:'#794c79', dusk:'#24202a'},
  clinic:{floor:['#a2ad99','#b0b7a6','#b3beae','#96a38f'], wall:'#e0d8c0', wood:'#4a665e', cloth:'#518c88', dusk:'#202c2c'},
};
export const interiorBackdrop=id=>finishes[id].dusk;
const bone='#e9d8a6', brass='#bf9150';
const grain=(x,z)=>Math.abs(x*73+z*123+x*z*17);

function floor(m,id,theme){
  m.box(4,-.19,3.47,8.2,.28,7.23,theme.wood);
  if(id==='clinic'){
    for(let z=0;z<15;z++)for(let x=0;x<17;x++){
      const shade=theme.floor[(grain(x,z)+(x+z)%2)%4];
      m.plane(x*.5-.02,-.030,z*.48+.04,.488,.466,shade);
    }
  }else{
    for(let row=0;row<24;row++){
      const z=.02+row*.300;
      for(let x=0;x<5;x++){
        const start=Math.max(-.13,x*1.85-(row%2)*.88);
        const end=Math.min(8.13,(x+1)*1.85-(row%2)*.88);
        if(end-start>.04){
          m.plane((start+end)/2,-.029,z,end-start-.012,.292,theme.floor[grain(x,row)%4]);
        }
      }
    }
  }
}

function rug(m,x,z,w,d,base,edge,y=-.015){
  m.plane(x,y,z,w,d,edge);
  m.plane(x,y+.008,z,w-.16,d-.16,base);
  for(const side of [-1,1]){
    m.plane(x+side*(w/2-.14),y+.011,z,.027,d-.22,edge);
    m.plane(x,y+.012,z+side*(d/2-.14),w-.24,.033,edge);
  }
  for(let i=0;i<5;i++){
    const cx=x+(i-2)*w*.15;
    m.quad([cx-.06,y+.014,z],[cx,y+.014,z+.13],[cx+.06,y+.014,z],[cx,y+.014,z-.13],edge);
  }
}

function panel(m,x,z,length,h,angle,t){
  m.at(x,0,z,angle,()=>{
    m.box(0,h/2,0,length,h,.16,t.wall);
    m.box(0,.094,.089,length,.19,.04,t.wood);
    if(h>.65){
      m.box(0,.38,.086,length,.58,.036,t.wood);
      m.box(0,.69,.111,length,.055,.066,t.wood);
      for(let x=-length/2+.3;x<length/2-.12;x+=.61){
        m.box(x,.37,.113,.047,.46,.035,'#927463');
      }
    }
    m.box(0,h,.012,length+.013,.067,.205,t.wood);
  });
}

function rearWindow(m,x,z,width,warm){
  m.box(x,1.50,z,width+.14,.99,.08,'#4e382d');
  m.box(x,1.51,z+.051,width,.83,.03,warm?'#efca8c':'#c5e1db');
  m.box(x,1.51,z+.078,.055,.83,.03,'#5b4437');
  m.box(x,1.52,z+.079,width,.052,.03,'#5b4437');
  m.box(x,1.029,z+.147,width+.24,.092,.25,'#644735');
  m.box(x,2.065,z+.108,width+.37,.054,.054,brass);
  for(const side of [-1,1])for(let fold=0;fold<3;fold++){
    m.box(x+side*(width/2+.02+fold*.065),1.55,z+.126+(fold%2)*.022,.07,.83,.055,warm?'#9c5c54':'#6f968f');
  }
}

function fixture(m,x,z,type,t){
  const glass=type==='clinic'?'#b8d6c6':'#f4c685';
  m.box(x,1.68,z,.14,.25,.07,t.wood);
  m.box(x,1.62,z+.112,.145,.045,.22,brass);
  m.box(x,1.67,z+.22,.145,.20,.13,glass);
  m.box(x,1.79,z+.22,.18,.044,.17,t.wood);
  m.box(x,1.55,z+.22,.18,.034,.17,t.wood);
}

function architecture(m,id,t){
  panel(m,4,.41,7.19,2.36,0,t);
  panel(m,.45,3.52,6.22,1.66,Math.PI/2,t);
  panel(m,7.55,3.52,6.22,.86,-Math.PI/2,t);
  for(const x of [1.95,6.05])panel(m,x,6.63,3.05,.22,Math.PI,t);
  m.box(4,.048,6.82,1.02,.11,.38,t.wood);
  for(const x of [3.56,4.44])m.box(x,.52,6.78,.104,.96,.16,t.wood);
  m.plane(4,-.01,7.08,1.18,.48,'#a29173');
  for(const x of [.51,4.02,7.49])m.box(x,1.15,.51,.147,2.3,.166,t.wood);
  for(const x of [1.72,6.28])rearWindow(m,x,.51,1.05,id!=='clinic');
  for(const x of [2.87,5.13])fixture(m,x,.54,id,t);
  if(id==='home'){
    panel(m,4,1.55,2.28,1.21,Math.PI/2,t);
    for(const x of [1.04,6.96])panel(m,x,3,.79,.87,0,t);
    panel(m,4,3,2.79,.92,0,t);
    for(const door of [2,6]){
      for(const sign of [-1,1])m.box(door+sign*.46,.67,3,.082,1.33,.15,t.wood);
      m.box(door,1.39,3,.98,.12,.16,t.wood);
    }
  }
}

function smallPot(m,x,y,z,palette){
  m.box(x,y+.07,z,.25,.145,.25,'#a66b4b');
  for(let i=0;i<5;i++){
    const a=i*2.4,dx=Math.cos(a)*.116,dz=Math.sin(a)*.116;
    m.tri([x,y+.1,z],[x+dx,y+.30+i*.018,z+dz],[x+dz*.52,y+.18,z-dx*.52],palette[i%palette.length]);
  }
}

function bookcase(m,x,z,t,type,wide=false){
  const w=wide?1.12:.76;
  m.box(x,.62,z,w,1.23,.32,t.wood);
  for(const h of [.36,.68,1.0,1.25]){
    m.box(x,h,z+.13,w+.03,.047,.38,'#987059');
  }
  for(let row=0;row<3;row++)for(let i=0;i<(wide?6:4);i++){
    const px=x-w*.4+i*.156;
    const tone=['#b36b62','#78a99f','#d1a36d','#756a9c','#807e61'][grain(i,row)%5];
    if(type==='clinic'){
      m.box(px,.452+row*.32,z+.225,.102,.13,.093,tone);
      m.box(px,.535+row*.32,z+.225,.062,.037,.073,bone);
    }else{
      m.box(px,.452+row*.32,z+.243,.098,.145+(i%3)*.028,.135,tone);
      m.box(px,.47+row*.32,z+.315,.092,.019,.013,brass);
    }
  }
  for(const sign of [-1,1])m.box(x+sign*w*.48,.68,z+.17,.057,1.24,.33,t.wood);
}

function sofa(m,x,z,t){
  for(const sign of [-1,1])m.box(x+sign*.32,.13,z,.08,.23,.48,t.wood);
  m.box(x,.29,z,.79,.23,.62,t.cloth);
  m.box(x,.55,z-.241,.80,.41,.139,t.cloth);
  for(const sign of [-1,1]){
    m.box(x+sign*.39,.43,z,.11,.23,.59,t.wood);
    m.box(x+sign*.187,.44,z+.01,.355,.087,.43,t.cloth);
    m.box(x+sign*.20,.59,z-.134,.226,.157,.13,sign>0?'#c09b72':'#b3a272');
  }
}

function bed(m,x,z,t,clinic,variant){
  const cover=clinic?(variant?'#488885':'#648f9f'):(variant?'#6d7977':t.cloth);
  for(const sign of [-1,1])m.box(x+sign*.30,.13,z,.092,.25,.84,t.wood);
  m.box(x,.276,z,.76,.10,.88,t.wood);
  m.box(x,.37,z,.70,.15,.83,'#e7d7b7');
  m.box(x,.441,z+.13,.722,.057,.57,cover);
  m.box(x,.466,z-.143,.72,.045,.093,'#d6b581');
  m.box(x,.482,z-.255,.54,.092,.22,'#f2e1c1');
  m.box(x,.56,z-.42,.78,.31,.071,t.wood);
  m.box(x,.64,z-.435,.81,.069,.078,brass);
  if(clinic){
    m.box(x+.37,.53,z+.10,.047,.055,.51,brass);
    m.box(x-.37,.53,z+.10,.047,.055,.51,brass);
  }
}

function table(m,x,z,t,kind){
  const isService='CDH'.includes(kind);
  const w=isService?1.32:.77;
  const d=isService?.63:.64;
  for(const dx of [-1,1])for(const dz of [-1,1])m.box(x+dx*(w/2-.06),.25,z+dz*.22,.093,.50,.094,t.wood);
  if(isService){
    m.box(x,.31,z+.24,w,.53,.12,t.wood);
    for(const off of [-.36,.36])m.box(x+off,.31,z+.31,.37,.35,.033,t.cloth);
  }
  m.box(x,.541,z,w+.08,.083,d,t.wood);
  m.box(x,.584,z,w,.021,d-.025,'#a68060');
  if(kind==='C'){
    m.box(x,.602,z+.10,.84,.033,.27,t.cloth);
    for(let i=0;i<5;i++){
      const dx=(i-2)*.16;
      m.at(x+dx,.631,z+.09,(i-2)*.095,()=>{
        m.box(0,0,0,.111,.033,.16,bone);
        m.box(0,.018,0,.086,.005,.13,['#99734d','#726886','#839a7b'][i%3]);
      });
    }
    m.box(x+.52,.645,z-.154,.136,.11,.16,'#71513e');
  }else if(kind==='H'){
    m.box(x-.43,.666,z-.11,.24,.16,.24,'#b7c8b5');
    m.box(x-.43,.753,z-.11,.265,.042,.254,'#5b8374');
    for(let i=0;i<3;i++){
      m.box(x+.15+i*.13,.636,z-.04,.076,.095,.071,['#95704d','#759d9c','#a46652'][i]);
      m.box(x+.15+i*.13,.699,z-.04,.056,.034,.057,bone);
    }
    m.box(x,.31,z+.313,.22,.052,.016,bone);
    m.box(x,.31,z+.315,.054,.22,.016,bone);
  }else{
    m.box(x-.138,.608,z+.031,.24,.030,.23,bone);
    m.box(x+.21,.618,z-.11,.18,.062,.235,t.cloth);
    if(kind==='D')m.box(x+.43,.632,z+.07,.092,.09,.09,'#394743');
  }
}

function curtain(m,x,z,t){
  m.box(x,1.45,z,.058,.056,1.03,brass);
  for(let i=0;i<8;i++){
    m.box(x+(i%2)*.039,.831,z+(i-3.5)*.109,.067,1.15,.111,i%2?'#88ada0':'#6f988a');
  }
  for(const d of [-.51,.51])m.box(x,.74,z+d,.061,1.47,.061,t.wood);
}

function rearFeature(m,id,t){
  if(id==='home')return;
  if(id==='shop'){
    m.box(4,1.51,.52,1.38,.86,.13,t.wood);
    m.box(4,1.51,.607,1.22,.70,.041,t.cloth);
    for(const [i,x] of [3.70,4,4.3].entries()){
      m.at(x,1.52,.644,(i-1)*.07,()=>{
        m.box(0,0,0,.20,.33,.029,bone);
        m.box(0,0,.017,.144,.25,.012,['#b98360','#84976f','#696d9a'][i]);
        m.box(0,0,.027,.058,.090,.008,bone);
      });
    }
  }else if(id==='clinic'){
    m.box(4,1.60,.54,.98,.93,.19,t.wood);
    m.box(4,1.61,.65,.80,.75,.041,'#b0c8b6');
    m.box(4,1.61,.68,.30,.081,.032,'#50827b');
    m.box(4,1.61,.682,.082,.30,.031,'#50827b');
  }else{
    m.box(4,1.55,.53,1.43,.88,.09,t.wood);
    m.box(4,1.55,.586,1.26,.72,.028,'#c8ac76');
    for(let i=0;i<5;i++){
      const x=3.57+i*.216;
      m.tri([x,1.33,.605],[x+.04,1.67,.605],[x+.18,1.46+i*.02,.605],i%2?'#7c8d70':'#78836b');
    }
  }
}

export function buildInterior(Mesh,building){
  const m=new Mesh(), id=building.id, t=finishes[id];
  floor(m,id,t);
  architecture(m,id,t);
  rearFeature(m,id,t);
  if(id==='home'){
    rug(m,4,4.96,3.2,1.38,t.cloth,'#c08f63');
    for(const x of [2,6])rug(m,x,1.76,1.16,1.49,'#83624e','#cbaa7c');
    for(const x of [1.17,6.88])m.box(x,.55,.87,.38,.70,.65,t.wood);
  }else if(id==='shop'){
    rug(m,4,4.76,2.35,3.12,t.cloth,'#bc9e69');
    for(const x of [2,6])rug(m,x,3.8,1.24,1.58,'#77544d','#aa825e');
  }else if(id==='clinic'){
    rug(m,4,5.43,1.86,1.85,'#69988a','#beb991');
    for(const x of [1.21,6.79])rug(m,x,1.78,1.08,1.17,'#83a695','#d4c7a4');
    rug(m,6.16,4.25,1.29,.85,'#7c9e8e','#baa484'); // Companion treatment mat.
  }else{
    rug(m,4,4.68,2.4,2.20,t.cloth,'#ad926b');
  }
  for(const [z,row] of plans[id].entries())for(const [x,cell] of [...row].entries()){
    if(cell==='B')bed(m,x,z,t,id==='clinic',x>4);
    else if(cell==='L')bookcase(m,x,z,t,id,false);
    else if(cell==='S')sofa(m,x,z,t);
    else if('DCHT'.includes(cell))table(m,x,z,t,cell);
    else if(cell==='P')curtain(m,x,z,t);
    else if(cell==='F'){
      m.box(x,.41,z,.81,.82,.54,'#857264');
      m.box(x,.49,z+.283,.59,.43,.026,'#332929');
      m.box(x,.34,z+.315,.42,.10,.029,'#cb7442');
      m.box(x,.88,z+.035,.94,.098,.69,t.wood);
    }
    else if(cell==='V')smallPot(m,x,0,z,['#61785a','#8c9b66','#648662']);
    else if(id==='clinic'&&cell==='#'&&z===1&&[3,5].includes(x))panel(m,x,z-.08,.94,1.52,Math.PI/2,t);
  }
  return m;
}
