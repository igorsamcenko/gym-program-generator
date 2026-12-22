// Малюнки з public/exercise-media, для яких є ролик у public/exercise-motion.
// Ролик показує дві справжні пози з малюнка: миттєва зміна, стрілка напрямку, підсвічений м’яз.
// Без ролика: статичні вправи (планка, бічна планка, присід біля стіни)
// і сім вправ, для яких ще немає фото реалістичної моделі.
const names = new Set(`
  band-abduct-seated band-curl band-face-pull band-fly band-gm band-ham-curl band-lat-raise band-ohp
  band-overhead-ext band-pulldown band-pushdown band-row band-squat band-straight-arm-v2 bb-bench bb-curl
  bb-incline bb-row bb-squat bulgarian bw-calf bw-rear-raise bw-skull bw-sl-rdl bw-squat cable-crunch
  cable-face-pull cable-fly cable-kickback cable-lat-raise cable-pushdown cable-row chest-row close-pushup
  db-bench db-calf db-hammer db-hip-thrust db-incline db-lat-raise db-lunge db-ohp db-overhead-ext
  db-pullover-v2 db-rear-fly db-row-v2 db-seated-calf db-skull-v2 dead-bug-v2 deadlift-v2 decline-pushup
  elevated-pike ext-rotation ez-curl front-squat glute-bridge glute-machine goblet hack-squat hammer-row
  hanging-leg hip-thrust hyperext incline-db-curl incline-fly-v2 incline-machine incline-pushup inverted-row
  kickback lat-pulldown leg-curl leg-ext leg-press-calf-v4 leg-press-v2 low-high-fly machine-lat-raise
  machine-press machine-shoulder nordic ohp pallof pec-deck pike-pushup pistol-box preacher-curl pullup
  pullup-band pushup pushup-band rdl-bb rdl-db rev-lunge-bw reverse-pecdeck rope-overhead-v2 seated-calf
  seated-lat-raise seated-leg-curl single-bridge slider-curl slider-rollout split-band standing-calf step-up
  straight-arm superman t-bar-row trap-bar-deadlift vgrip-pulldown weighted-dips wide-pulldown
`.trim().split(/\s+/));

export const motionFor = (mediaSrc = '') => {
  const name = /^exercise-media\/(.+)\.webp$/.exec(mediaSrc)?.[1];
  return names.has(name) ? `exercise-motion/${name}.mp4` : null;
};
