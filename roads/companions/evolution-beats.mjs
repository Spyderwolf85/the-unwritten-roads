const clamp = v => Math.min(1, Math.max(0, v));
const smooth = (t, a, b) => {
  const x = clamp((t-a)/(b-a));
  return x*x*(3-2*x);
};
const pulses = Object.freeze([
  {grow:2.42, retreat:3.16},
  {grow:4.10, retreat:4.93},
  {grow:5.87, retreat:null}
]);

export function evolutionBeat(t, reduced=false) {
  const final = pulses[2].grow;
  const active = pulses.find(p => t>=p.grow && (p.retreat===null||t<p.retreat));
  const adult = reduced?t>=final:Boolean(active);
  const finalGrowth = smooth(t,final-.28,final+1.22);
  if (reduced) return {adult,reveal:adult?1:0,adultScale:1,cubScale:1,flash:0,white:false};

  let reveal=finalGrowth, flash=0, cubScale=1;
  for (const p of pulses) {
    flash=Math.max(flash,Math.exp(-1*((t-p.grow)/.155)**2)*.94);
    if(p.retreat!==null) {
      reveal=Math.max(reveal,.62*smooth(t,p.grow-.46,p.grow+.21)
        *(1-smooth(t,p.retreat-.20,p.retreat+.28)));
      flash=Math.max(flash,Math.exp(-1*((t-p.retreat)/.175)**2)*.77);
      cubScale=Math.max(cubScale,1+.19*smooth(t,p.retreat-.06,p.retreat+.02)
        *(1-smooth(t,p.retreat+.03,p.retreat+.29)));
    }
  }
  const adultScale=!active?1:active.retreat===null
    ? .69+.31*smooth(t,active.grow,active.grow+1.3)
    : .50+.22*smooth(t,active.grow,active.grow+.30)-.18*smooth(t,active.retreat-.30,active.retreat);
  return {adult,reveal,adultScale,cubScale,flash,white:flash>.37};
}
