const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => { v = clamp(v); return v*v*(3-2*v); };
const phase = (p,a,b) => ease((p-a)/(b-a));

export function envelopePose(progress) {
  const p = clamp(progress);
  const open = phase(p, .10, .43);
  const rise = phase(p, .46, .80);
  const exit = phase(p, .79, 1);
  return {
    flap: -Math.PI * 1.035 * open,
    cardY: -.075 + 1.94 * rise + .22 * exit,
    cardZ: .345 + .26 * phase(p,.80,.95),
    cardTilt: -.10 * phase(p,.80,.95),
    badgeX: 1.58 + .63 * phase(p,.08,.35),
    badgeY: .91 + .49 * phase(p,.08,.35),
    badgeZ: .59 + .19 * phase(p,.08,.35),
    yaw: -.22 + .39 * phase(p,0,.36) - .21 * phase(p,.56,1),
    pitch: .12 - .18 * phase(p,.16,.65),
    roll: -.16 + .13 * phase(p,.05,.43),
    camera: 9.8 - .9 * phase(p,.04,.41) + 1.1 * phase(p,.45,.95),
    focusY: .08 + .75 * rise,
  };
}
