// The rock cocoon: light wakes under his scales, rocks fly in and seal him up, the ball fights three times, then bursts.
// Everything is a function of the scene time, so it can be paused, scrubbed and recorded.
export const BURST=5.87, CRUMBLE=2.6; // CRUMBLE: seconds the rocks need to fall away after an interruption
const clamp=v=>Math.min(1,Math.max(0,v)), ease=(t,a,b)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
const hump=(t,a,b)=>t<=a||t>=b?0:Math.sin(Math.PI*(t-a)/(b-a))**.7;

export function cocoonBeat(t,reduced=false) {
  const adult=t>=BURST, flash=reduced?0:t<BURST?.5*ease(t,BURST-.12,BURST):Math.exp(-(((t-BURST)/.2)**2));
  return {
    adult, flash, white:!reduced&&adult&&t<BURST+.16,
    light:ease(t,.3,1.15)*(1-ease(t,BURST+.1,BURST+1.5)),
    curl:ease(t,1.2,1.85),
    // three struggles, on the same counts as the two false starts and the final surge, each one harder
    shake:reduced?0:.34*hump(t,2.42,3.16)+.66*hump(t,4.10,4.93)+ease(t,5.22,5.8)*(t<BURST?1:0),
    swell:1+.05*hump(t,2.42,3.16)+.09*hump(t,4.10,4.93)+.17*ease(t,5.2,BURST),
    wide:.2*ease(t,.8,2.3)+.8*ease(t,BURST-.34,BURST+.5),
    adultScale:reduced?1:.5+.5*(1-(1-clamp((t-BURST)/.7))**3)
  };
}

// An interruption. s: seconds since the player stopped it, t: the scene time it was stopped at.
// Before the burst the shell lets go and he is inside, curled up. After it, the adult turns to light and shrinks back first.
export function crumbleBeat(t,s) {
  const was=cocoonBeat(t), back=t>=BURST, swap=back?.5:0, k=ease(s,0,.5);
  return {...was,adult:back&&s<swap,white:back&&s<swap+.1,adultScale:was.adultScale+(.27-was.adultScale)*k,flash:back?.3*hump(s,.1,.9):0,
    shake:back?0:was.shake*(1-ease(s,0,.25))+.3*hump(s,0,.4),light:back?ease(s,0,.4)*(1-ease(s,.6,1.5)):was.light*(1-ease(s,.15,1.3)),
    curl:(back?1:was.curl)*(1-ease(s,swap+.45,swap+1.2)),wide:was.wide*(1-ease(s,.1,1.5)),swell:was.swell,done:s>=CRUMBLE};
}

