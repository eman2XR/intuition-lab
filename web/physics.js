/* Shared by the interactive renderer and executable numerical checks. */
(function(root) {
  const Physics = {
    m: mass => 0.025 * mass,
    deflection(mass, b) { return 4 * this.m(mass) / b; },
    deviation(x, mass, b) { return -2 * this.m(mass) / b * (Math.hypot(x, b) + x); },
    slope(x, mass, b) { return -2 * this.m(mass) / b * (x / Math.hypot(x, b) + 1); },
    // Optical geometry for the light mesh: distance is light travel time timed far away, n = 1 + 2mu/R
    // (weak field, isotropic radius R). Embedded as a surface of revolution: circumference radius R + 2mu,
    // height z with (dR)^2 + (dz)^2 = (n dR)^2, so straightest lines on the surface are light paths.
    meshHeight(mu, R) {
      if (mu < 1e-9) return 0;
      const q = Math.sqrt(mu * (R + mu));
      return 4 * (q + mu / 2 * Math.log((q - mu) / (q + mu)));
    },
    // Light path through n = 1 + 2mu/R, entering parallel to x at height b; returns [x, y] points.
    lightPath(mu, b, x0 = -7.5, x1 = 7.5, steps = 360) {
      const accel = (x, y) => { const r = Math.hypot(x, y), n = 1 + 2 * mu / r, g = -2 * mu / (r * r * r) * n; return [g * x, g * y]; };
      let x = x0, y = b, n = 1 + 2 * mu / Math.hypot(x, y), px = n, py = 0;
      const h = (x1 - x0) / steps, points = [[x, y]];
      for (let i = 0; i < steps * 3 && x < x1; i++) {
        // Hamiltonian ray tracing: dx/dt = p, dp/dt = n grad n, with |p| = n.
        const f = (X, Y, PX, PY) => { const [ax, ay] = accel(X, Y); return [PX, PY, ax, ay]; };
        const k1 = f(x, y, px, py), k2 = f(x + h / 2 * k1[0], y + h / 2 * k1[1], px + h / 2 * k1[2], py + h / 2 * k1[3]);
        const k3 = f(x + h / 2 * k2[0], y + h / 2 * k2[1], px + h / 2 * k2[2], py + h / 2 * k2[3]);
        const k4 = f(x + h * k3[0], y + h * k3[1], px + h * k3[2], py + h * k3[3]);
        x += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); y += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
        px += h / 6 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]); py += h / 6 * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);
        points.push([x, y]);
      }
      return points;
    },
    clockRatio(mass,r) { return Math.sqrt((1-2*this.m(mass)/r)/(1-2*this.m(mass)/(r+2))); },
    // Special relativity in units where light speed is 1 (years and light-years).
    speed: a => 0.9 * a,
    gamma(v) { return 1 / Math.sqrt(1 - v * v); },
    turnaround: b => 1.6 * b,
    agingGap(a) { return 1 - 1 / this.gamma(this.speed(a)); },
    // Light clock of height 1 moving sideways at v (light speed 1): one tick lasts T with T = hypot(1, v T).
    lightTick(v) { return 1 / Math.sqrt(1 - v * v); },
    // Spacetime length of a straight step: the time a clock carried along it shows.
    properTime(t, x) { return Math.sqrt(t * t - x * x); },
    // Two coherent sources or slits with amplitudes 1 and a.
    visibility: a => 2 * a / (1 + a * a),
    separation: b => 1.6 * b,
    // Absolute brightness relative to two equal in-phase sources at a bright stripe (maximum 1).
    brightness(a, phase) { return (1 + a * a + 2 * a * Math.cos(phase)) / 4; },
    intensity(a, phase) { return (1 + a * a + 2 * a * Math.cos(phase)) / ((1 + a) * (1 + a) || 1); },
    // The same, when something records which slit each particle took: the two slits' shares add with no stripes.
    knownPath(a, phase) { return (1 + a * a) / ((1 + a) * (1 + a) || 1); },
    // A rope shaken at one end and tied to a wall: the damped wave equation, rope length 1, waves at speed 2, so the
    // slowest in-step shaking is one shake a second (drawn slowed down). Friction gamma sets how big an in-step swing
    // grows (about 6 times the hand) and how fast it builds (a few seconds).
    ropeModel: {c: 2, gamma: .33, N: 100, A: .024},
    ropeStart() {
      const N = this.ropeModel.N;
      return {t: 0, y: new Float64Array(N + 1), old: new Float64Array(N + 1), nw: new Float64Array(N + 1)};
    },
    // Advance the rope to time t1. hand(t) is the hand's height; the wall end never moves.
    ropeStep(s, t1, hand) {
      const {c, gamma, N} = this.ropeModel, dx = 1 / N, dt = .4 * dx / c, r2 = (c * dt / dx) ** 2;
      while (s.t + dt <= t1 + 1e-9) {
        s.t += dt;
        const {y, old, nw} = s;
        for (let i = 1; i < N; i++) nw[i] = (2 * y[i] - (1 - gamma * dt) * old[i] + r2 * (y[i + 1] - 2 * y[i] + y[i - 1])) / (1 + gamma * dt);
        nw[0] = hand(s.t); nw[N] = 0;
        s.old = y; s.y = nw; s.nw = old;
      }
      return s;
    },
    // How far the rope swings, as a multiple of the hand's swing, from its total energy: steady through each swing,
    // and exact for a standing wave of height Y, whose energy is Y^2 w^2 / 4.
    ropeSize(s, rate) {
      const {c, N, A} = this.ropeModel, dx = 1 / N, dt = .4 * dx / c;
      let E = 0;
      for (let i = 0; i < N; i++) { const v = (s.y[i] - s.old[i]) / dt, g = (s.y[i + 1] - s.y[i]) / dx; E += (v * v + c * c * g * g) * dx / 2; }
      return 2 * Math.sqrt(E) / (2 * Math.PI * Math.max(rate, .25)) / A;
    },
    // The hand: one up-and-down shake, or steady shaking with rates [[from, shakes a second], ...], easing in and out.
    ropeHand(plan) {
      const {A} = this.ropeModel, ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
      // The single shake is bigger than steady shaking, so its hump is easy to follow.
      if (plan.pulse) return t => t > 0 && t < .3 ? 2.5 * A * Math.sin(Math.PI * t / .3) ** 2 : 0;
      const rates = plan.rates, start = rates[0][0];
      return t => {
        let phase = 0;
        for (let k = 0; k < rates.length; k++) {
          const [t0, r] = rates[k], t1 = k + 1 < rates.length ? rates[k + 1][0] : Infinity;
          if (t <= t0) break;
          phase += 2 * Math.PI * r * (Math.min(t, t1) - t0);
        }
        const on = ease((t - start) / .6) * (plan.stop != null ? 1 - ease((t - plan.stop) / .5) : 1);
        return (plan.amp ?? 1) * A * on * Math.sin(phase);
      };
    },
    // A plucked string: pulled into a sharp bend at fraction p of its ringing length and let go. Its shape is a sum of
    // in-step patterns n (sin(n pi u)) with heights 2 sin(n pi p) / (n^2 pi^2 p (1 - p)); each swings n times per slowest
    // swing and fades, the faster ones sooner, so the string settles into mostly the slowest pattern: its note.
    // Drawn slowed down: the slowest swing takes 1 second for the open string; length len scales it to 1 / len.
    stringPluckAt: .25,
    stringMode(n, p = .25) { return 2 * Math.sin(n * Math.PI * p) / (n * n * Math.PI * Math.PI * p * (1 - p)); },
    stringFade: n => .1 + .25 * (n - 1),
    // The slowest swing of the ringing part, in drawn swings a second: a shorter string swings faster.
    stringRate: len => 1 / len,
    // p: where the string was pulled, as a fraction of its ringing length.
    stringY(u, t, len = 1, M = 16, p = this.stringPluckAt) {
      let y = 0;
      for (let n = 1; n <= M; n++) y += this.stringMode(n, p) * Math.sin(n * Math.PI * u) * Math.cos(2 * Math.PI * n * this.stringRate(len) * t) * Math.exp(-this.stringFade(n) * t);
      return y;
    },
    stringChecks() {
      const p = this.stringPluckAt;
      // Share of the swing energy in the slowest pattern, at time t.
      const share = t => { let all = 0; for (let n = 1; n <= 16; n++) all += (this.stringMode(n, p) * n * Math.exp(-this.stringFade(n) * t)) ** 2; return (this.stringMode(1, p) * Math.exp(-this.stringFade(1) * t)) ** 2 / all; };
      return Object.entries({
        'A pluck starts as a sharp bend at the pluck point': Math.abs(this.stringY(p, 0, 1, 60) - 1) < .03 && Math.abs(this.stringY(.625, 0, 1, 60) - .5) < .03,
        'Both ends of the ringing string stay still': [0, 1].every(u => Math.abs(this.stringY(u, .37)) < 1e-9),
        'Faster patterns fade first, leaving mostly the slowest': share(0) < .8 && share(4) > .9,
        'Half the string rings twice as fast': this.stringRate(.5) === 2 * this.stringRate(1),
      }).map(([name, pass]) => ({name, pass}));
    },
    // Exact steady swing for steady shaking, as a multiple of the hand's swing: y(x) = sin(k(1 - x)) / sin(k) with the
    // complex wave number k^2 = (w^2 - 2 i gamma w) / c^2 of the damped rope.
    ropeSteady(rate) {
      const {c, gamma} = this.ropeModel, w = 2 * Math.PI * rate, re = w * w / (c * c), im = -2 * gamma * w / (c * c);
      const mod = Math.hypot(re, im), kr = Math.sqrt((mod + re) / 2), ki = -Math.sqrt((mod - re) / 2);
      const sinAbs = (a, b) => Math.hypot(Math.sin(a) * Math.cosh(b), Math.cos(a) * Math.sinh(b));
      let m = 0; for (let i = 0; i <= 100; i++) { const u = 1 - i / 100; m = Math.max(m, sinAbs(kr * u, ki * u)); }
      return m / sinAbs(kr, ki);
    },
    // Quantum models in units where hbar = 1 and 2m = 1, so energy E = k^2.
    cx: {
      add:(a,b)=>[a[0]+b[0],a[1]+b[1]], sub:(a,b)=>[a[0]-b[0],a[1]-b[1]],
      mul:(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]],
      div(a,b){const d=b[0]*b[0]+b[1]*b[1];return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];},
      exp:z=>{const m=Math.exp(z[0]);return [m*Math.cos(z[1]),m*Math.sin(z[1])];},
      scale:(a,s)=>[a[0]*s,a[1]*s], abs2:a=>a[0]*a[0]+a[1]*a[1],
    },
    barrier(a, b) {
      // Particle energy 1 (k = 1) meets a rectangular barrier of height 2a and width 0.6b.
      const C=this.cx, E=1, k=1, V=2*a+(Math.abs(2*a-1)<1e-6?1e-6:0), w=.6*b;
      const q=E>=V?[Math.sqrt(E-V),0]:[0,Math.sqrt(V-E)];
      const i=[0,1], iq=C.mul(i,q), eiqa=C.exp(C.scale(iq,w)), emiqa=C.exp(C.scale(iq,-w));
      const cosqa=C.scale(C.add(eiqa,emiqa),.5), sinqa=C.div(C.sub(eiqa,emiqa),[0,2]);
      const sHalf=C.scale(C.add(C.div([k,0],q),C.div(q,[k,0])),.5);
      const teika=C.div([1,0],C.sub(cosqa,C.mul(i,C.mul(sHalf,sinqa))));
      const t=C.mul(teika,C.exp([0,-k*w]));
      const c=C.mul(C.scale(teika,.5),C.mul(C.add([1,0],C.div([k,0],q)),emiqa));
      const d=C.mul(C.scale(teika,.5),C.mul(C.sub([1,0],C.div([k,0],q)),eiqa));
      const r=C.sub(C.add(c,d),[1,0]);
      const psi=x=>{
        if(x<0)return C.add(C.exp([0,k*x]),C.mul(r,C.exp([0,-k*x])));
        if(x<=w)return C.add(C.mul(c,C.exp(C.scale(iq,x))),C.mul(d,C.exp(C.scale(iq,-x))));
        return C.mul(t,C.exp([0,k*x]));
      };
      return {E,V,w,r,t,T:C.abs2(t),R:C.abs2(r),psi};
    },
    // A blend of waves k = kc + j*delta with amplitudes from a bell curve of width sk (all equal when sk = 0), every
    // wave at its crest at x = 0. Waves 2*pi/delta apart in x line up again, so delta keeps one burst in view.
    blendDelta: Math.PI / 16, blendCentre: 2.6,
    blendAmp(j, sk) { return sk > 0 ? Math.exp(-((j * this.blendDelta) ** 2) / (4 * sk * sk)) : 1; },
    blendRange(sk) { const n = sk > 0 ? Math.min(12, Math.ceil(3 * sk / this.blendDelta)) : 0; return Array.from({length: 2 * n + 1}, (_, i) => i - n); },
    blendWaves(comps) {
      const D = this.blendDelta, kc = this.blendCentre, tot = comps.reduce((s, [, a]) => s + a, 0) || 1;
      const sum = x => comps.reduce((s, [j, a]) => s + a * Math.cos((kc + j * D) * x), 0) / tot;
      const env = x => { let re = 0, im = 0; for (const [j, a] of comps) { const k = kc + j * D; re += a * Math.cos(k * x); im += a * Math.sin(k * x); } return Math.hypot(re, im) / tot; };
      return {sum, env};
    },
    blendSpread(sk, X = 16) {
      const B = this.blendWaves(this.blendRange(sk).map(j => [j, this.blendAmp(j, sk)]));
      let s = 0, s1 = 0, s2 = 0; const n = 4000;
      for (let i = 0; i < n; i++) { const x = -X + 2 * X * i / n, v = B.env(x) ** 2; s += v; s1 += v * x; s2 += v * x * x; }
      const m = s1 / s; return Math.sqrt(s2 / s - m * m);
    },
    // The spread of wave numbers (speeds) in a blend's recipe, each wave weighted by its share of the intensity.
    blendSpeedSpread(sk) {
      const js = this.blendRange(sk), w = js.map(j => this.blendAmp(j, sk) ** 2), all = w.reduce((s, x) => s + x, 0);
      return Math.sqrt(js.reduce((s, j, i) => s + w[i] * (j * this.blendDelta) ** 2, 0) / all);
    },
    blendChecks() {
      const D = this.blendDelta, two = this.blendWaves([[-1, 1], [1, 1]]);
      const spreads = [.12, .25, .5].map(sk => this.blendSpread(sk));
      return Object.entries({
        'Two waves line up at the centre and cancel halfway to the next line-up': Math.abs(two.sum(0) - 1) < 1e-12 && two.env(Math.PI / (2 * D)) < 1e-9,
        'A bell-curve blend leaves one burst in view': [.25, .5].every(sk => { const B = this.blendWaves(this.blendRange(sk).map(j => [j, this.blendAmp(j, sk)])), sx = this.blendSpread(sk);
          let side = 0; for (let i = 0; i <= 800; i++) { const x = -16 + 32 * i / 800; if (Math.abs(x) > 3 * sx) side = Math.max(side, B.env(x)); } return side < .12; }),
        'Burst width times blend width is the smallest allowed, one half': [.12, .25, .5].every((sk, i) => Math.abs(spreads[i] * sk - .5) < .02),
        'A wider blend gives a narrower burst': spreads[2] < spreads[1] && spreads[1] < spreads[0],
        'One wave alone is spread evenly everywhere': (() => { const B = this.blendWaves([[0, 1]]); return [0, 3.7, 11.2].every(x => Math.abs(B.env(x) - 1) < 1e-12); })(),
      }).map(([name, pass]) => ({name, pass}));
    },
    well(a, b) {
      // Bound states of a finite square well of depth 25a and width 1+(b-1); returns sorted levels.
      const V=25*a, L=1+(b-1), z0=L/2*Math.sqrt(V), levels=[];
      if(V<=0)return {V,L,levels};
      const root=(f,lo,hi)=>{for(let n=0;n<80;n++){const m=(lo+hi)/2;if(f(lo)*f(m)<=0)hi=m;else lo=m;}return (lo+hi)/2;};
      for(let n=0;;n++){
        const even=z=>z*Math.tan(z)-Math.sqrt(Math.max(0,z0*z0-z*z)), odd=z=>-z/Math.tan(z)-Math.sqrt(Math.max(0,z0*z0-z*z));
        let added=false;
        if(z0>n*Math.PI){const z=root(even,n*Math.PI+1e-9,Math.min(n*Math.PI+Math.PI/2-1e-9,z0));levels.push({z,parity:'even'});added=true;}
        if(z0>n*Math.PI+Math.PI/2){const z=root(odd,n*Math.PI+Math.PI/2+1e-9,Math.min(n*Math.PI+Math.PI-1e-9,z0));levels.push({z,parity:'odd'});added=true;}
        if(!added)break;
      }
      for(const l of levels){const k=2*l.z/L;l.E=k*k-V;l.k=k;l.kappa=Math.sqrt(Math.max(0,-l.E));}
      levels.sort((p,q)=>p.E-q.E);
      const psi=(l,x)=>{const h=L/2, inside=l.parity==='even'?Math.cos(l.k*x):Math.sin(l.k*x);
        if(Math.abs(x)<=h)return inside;
        const edge=l.parity==='even'?Math.cos(l.k*h):Math.sin(l.k*h)*Math.sign(x);
        return edge*Math.exp(-l.kappa*(Math.abs(x)-h));};
      return {V,L,levels,psi};
    },
    // The speed limit: a rocket fires the same push again and again, each leaving it at half light speed relative to a
    // marker it dropped just before. Every push adds the same rapidity, atanh(1/2), so seen from the ground the speed
    // after n pushes is tanh(n atanh(1/2)) and never reaches light speed, while everyday adding would give n/2. The
    // kinetic energy of each kilogram, seen from the ground, per unit of its rest energy, is cosh(n atanh(1/2)) - 1.
    // Units: c = 1.
    limitPush: Math.atanh(.5),
    limitSpeed(n) { return Math.tanh(n * this.limitPush); },
    limitEveryday(n) { return n * .5; },
    limitEnergy(n) { return Math.cosh(n * this.limitPush) - 1; },
    combine(u, v) { return (u + v) / (1 + u * v); },
    limitChecks() {
      const near = (a, b, e = 1e-12) => Math.abs(a - b) < e, v = n => this.limitSpeed(n), E = n => this.limitEnergy(n);
      return Object.entries({
        'One push from rest reaches half light speed': near(v(1), .5),
        'Two pushes reach 80% of light speed, not light speed': near(v(2), .8),
        'Speeds combine as (u + v) / (1 + uv)': [1, 2, 3, 5, 8].every(n => near(this.combine(v(n), .5), v(n + 1))),
        'No number of pushes reaches light speed': [1, 5, 10, 20].every(n => v(n) < 1),
        'Each push adds less speed than the one before': [1, 2, 3, 4, 5, 6].every(n => v(n + 1) - v(n) < v(n) - v(n - 1)),
        'Everyday adding would reach light speed after two pushes and pass it after three': near(this.limitEveryday(2), 1) && this.limitEveryday(3) > 1,
        'Light from a moving lamp still travels at light speed': [0, .5, .8, .99].every(u => near(this.combine(u, 1), 1)),
        'In the crew’s own view, light leaves at light speed after every push': [0, 1, 2, 3, 6, 10].every(n => near(this.combine(-v(n), 1), 1)),
        'Each push adds more energy than the one before': [1, 2, 3, 4, 5].every(n => E(n + 1) - E(n) > E(n) - E(n - 1)),
        'The energy grows without limit': E(20) > 1e4 && E(21) > E(20),
        'At everyday speeds the two ways of adding agree': near(this.combine(1e-6, 1e-6), 2e-6, 1e-15),
      }).map(([name, pass]) => ({name, pass}));
    },
    // Why the night sky is dark (Olbers' paradox), in light-years and years. Stars are treated as Sun-like and spread
    // evenly: about 1e22 of them in today's observable universe (radius 46.5 billion light-years), a common rough count
    // (estimates run from 1e22 to 1e24). A shell of radius r and thickness dr holds density 4 pi r^2 dr stars, each
    // seen 1 / (4 pi r^2) as bright, so every shell adds the same light and covers the same share of the sky. For stars
    // placed at random, the share of sky covered by discs closer than D is 1 - exp(-D / L), where L = 1 / (density pi R^2)
    // is the typical distance a sight line travels before meeting a star; the sky's brightness, as a fraction of a
    // star's surface, is that same share (distance does not dim a surface, it only shrinks it). In an unchanging
    // universe whose stars have shone for t years, only light from within D = t light-years has arrived. Expansion is
    // left out: it stretches and dims distant light further, a smaller effect.
    nightModel: {stars: 1e22, reach: 4.65e10, radius: 6.957e5 / 9.4607e12, age: 1.38e10, sunAngle: 6.957e5 / 1.496e8},
    nightDensity() { const {stars, reach} = this.nightModel; return stars / (4 / 3 * Math.PI * reach ** 3); },
    nightFree() { return 1 / (this.nightDensity() * Math.PI * this.nightModel.radius ** 2); },
    // Share of the sky covered by star discs closer than D light-years (exact for randomly placed stars).
    nightCover(D) { return D <= 0 ? 0 : D === Infinity ? 1 : -Math.expm1(-D / this.nightFree()); },
    // Stars in a thin shell, the light each sends you (per unit of one star's output), and the sky share it covers.
    nightShellStars(r, dr) { return this.nightDensity() * 4 * Math.PI * r * r * dr; },
    nightShellLight(r, dr) { return this.nightShellStars(r, dr) / (4 * Math.PI * r * r); },
    nightShellCover(r, dr) { return this.nightShellStars(r, dr) * Math.PI * this.nightModel.radius ** 2 / (4 * Math.PI * r * r); },
    // How many Sun discs fit in the half of the sky above you.
    nightSunDiscs() { return 2 / this.nightModel.sunAngle ** 2; },
    // The slider (steps of 0.01): 0 is no time at all; 0.07 is today, 13.8 billion years; each further 0.01 multiplies
    // the time by 10^0.17, up to about 10^26 years at 1.
    nightYears(a) { return a <= 0 ? 0 : this.nightModel.age * 10 ** (17 * (Math.min(1, a) - this.nightToday())); },
    nightToday() { return .07; },
    nightChecks() {
      const rel = (a, b, e = 1e-9) => Math.abs(a - b) <= e * Math.abs(b), L = this.nightFree(), {age, reach} = this.nightModel;
      return Object.entries({
        'Every shell of stars adds the same light, near or far': [1, 1e3, 1e9, 1e20].every(r => rel(this.nightShellLight(r, 1), this.nightShellLight(10, 1))),
        'Every shell covers the same share of the sky': [1, 1e6, 1e15].every(r => rel(this.nightShellCover(r, 1), this.nightShellCover(10, 1))),
        'A shell twice as far holds four times the stars, each a quarter as bright': (() => { const each = r => this.nightShellLight(r, 1) / this.nightShellStars(r, 1);
          return rel(this.nightShellStars(2e9, 1) / this.nightShellStars(1e9, 1), 4) && rel(each(2e9) / each(1e9), .25); })(),
        'Shells add up: the covered share is the sum of thin shells while it is small': rel(this.nightCover(1e12), 1e12 * this.nightShellCover(5e11, 1), 1e-6),
        'With stars forever and unchanging, every sight line ends on a star: the sky is as bright as a star’s surface': this.nightCover(Infinity) === 1 && this.nightCover(100 * L) === 1,
        'A sight line typically travels about 2 × 10^24 light-years before meeting a star': L > 1e24 && L < 1e25,
        'That is over ten trillion times farther than light travels in 13.8 billion years': L / age > 1e13,
        'Within 13.8 billion light-years, stars cover less than a ten-trillionth of the sky, but not none': this.nightCover(age) > 0 && this.nightCover(age) < 1e-13,
        'Even out to today’s 46.5 billion light-years, they cover less than a ten-trillionth': this.nightCover(reach) < 1e-13,
        'No time, no starlight: the slider’s zero covers nothing': this.nightYears(0) === 0 && this.nightCover(this.nightYears(0)) === 0,
        'The covered share grows with time and fills the sky after about 1e25 years': [0, .2, .5, .8, .9, .95].every(a => this.nightCover(this.nightYears(a + .05)) > this.nightCover(this.nightYears(a))) && this.nightCover(this.nightYears(1)) > .999,
        'The slider marks today at 13.8 billion years': rel(this.nightYears(this.nightToday()), age),
        'The half of the sky above you has room for about 92,000 Sun discs': this.nightSunDiscs() > 9e4 && this.nightSunDiscs() < 9.5e4,
      }).map(([name, pass]) => ({name, pass}));
    },
    // Attention for guessing the next word, on one hand-made sentence: "I grew up in France, so I speak fluent ___".
    // The guess (the query) is scored against every earlier word (its key) by a scaled dot product, and the scores
    // become shares by a softmax, as in "Attention Is All You Need" (2017). Key and query features: [a country,
    // a verb about language, a skill word, a small grammar word]. The vectors are hand-made, not from a trained model.
    lookWords: ['I', 'grew', 'up', 'in', 'France,', 'so', 'I', 'speak', 'fluent'],
    lookKeys: [[0,0,0,1], [0,0,0,.3], [0,0,0,1], [0,0,0,1], [1,0,0,0], [0,0,0,1], [0,0,0,1], [0,1,0,0], [0,0,1,0]],
    lookQuery: [6.4, 3.2, 2.4, 0],
    lookClue: 4,
    // Shares one query gives a list of keys: softmax of the scaled dot products; strength 0 gives equal shares.
    attend(query, keys, focus = 1) {
      const scores = keys.map(k => k.reduce((s, x, i) => s + x * query[i], 0) / Math.sqrt(query.length));
      const top = Math.max(...scores), raw = scores.map(s => Math.exp(focus * (s - top))), total = raw.reduce((s, x) => s + x, 0);
      return {scores, weights: raw.map(x => x / total)};
    },
    lookBack(strength = 1) { return this.attend(this.lookQuery, this.lookKeys, strength).weights; },
    // A one-at-a-time memory instead: each word read squeezes the older ones, so word j is kept with weight
    // fade^(words read since), and the clue is mostly gone by the end.
    memoryFade: .62,
    memoryKeeps(j) { return Math.pow(this.memoryFade, this.lookWords.length - j); },
    // A toy rule for the guess: the more of the clue reaches the guess, the surer "French" is. strength mixes the
    // memory alone (0) with attention (1).
    lookGuess(strength = 1) {
      const clue = strength * this.lookBack(1)[this.lookClue] + (1 - strength) * this.memoryKeeps(this.lookClue);
      const french = .2 + .7 * clue / (clue + .25);
      return [['French', french], ['English', (1 - french) * .55], ['Spanish', (1 - french) * .3]];
    },
    // A wave shot across a trap of depth V and width L at a trial energy E (-V < E < 0): it starts fading into the
    // left wall, wiggles inside, and in the right wall is part fading (C) and part growing (D). Only at the allowed
    // energies is the growing part zero, so the wave fades into both walls.
    wellShoot(E, V, L) {
      const h = L / 2, k = Math.sqrt(Math.max(1e-12, E + V)), kappa = Math.sqrt(Math.max(1e-12, -E));
      const P = Math.cos(k * L) + kappa / k * Math.sin(k * L), Q = -k * Math.sin(k * L) + kappa * Math.cos(k * L);
      const D = (P + Q / kappa) / 2, C = (P - Q / kappa) / 2;
      const psi = x => x < -h ? Math.exp(kappa * (x + h)) : x <= h ? Math.cos(k * (x + h)) + kappa / k * Math.sin(k * (x + h))
        : C * Math.exp(-kappa * (x - h)) + D * Math.exp(kappa * (x - h));
      // Largest size of the wave inside the trap, used to draw every trial wave at the same height.
      let top = 0; for (let i = 0; i <= 240; i++) top = Math.max(top, Math.abs(psi(-h + L * i / 240)));
      return {k, kappa, C, D, psi, h, top};
    },
    // The trap the guide sweeps: depth 16; width 2 holds three allowed energies.
    trapDepth: 16,
    trapLevels(L) { return this.well(this.trapDepth / 25, L).levels.map(l => l.E); },
    // Weak gravity, slow motion (schematic units): proper time = T + integral of (g h - v^2/2) dt.
    fall(a, b) {
      const g=.8*a, T=2+2*(b-1), ref=.8*T*T/8, best=g*T*T/8;
      const gain=apex=>(2/3)*g*apex*T-8*apex*apex/(3*T);
      const height=(apex,t)=>4*apex*t*(T-t)/(T*T);
      // The two parts of gain up to time t: height bonus g*integral(h), speed cost integral(v^2/2).
      const bonusUntil=(apex,t)=>g*4*apex/(T*T)*(T*t*t/2-t*t*t/3);
      const costUntil=(apex,t)=>8*apex*apex/Math.pow(T,4)*(T**3-Math.pow(T-2*t,3))/6;
      return {g,T,ref,best,gain,height,bonusUntil,costUntil};
    },
    // River model of a black hole (Painleve-Gullstrand, light speed 1): space flows inward at sqrt(rs/r).
    river(a, b) {
      const rs=a, re=.6+(b-1), flow=r=>rs>0?Math.sqrt(rs/r):0;
      // Light swims at light speed through the flowing space: dr/dt = +-1 - flow(r).
      const light=(r0,dir,t)=>{let r=r0;const n=Math.ceil(t/.01),h=t/Math.max(1,n),f=r=>dir-flow(Math.max(r,1e-4));
        for(let i=0;i<n&&r>.02&&r<12;i++){const k1=f(r),k2=f(r+h*k1/2),k3=f(r+h*k2/2),k4=f(r+h*k3);r+=h*(k1+2*k2+2*k3+k4)/6;}return r;};
      return {rs,re,flow,light};
    },
    // A swimmer in the river: it moves outward at speed 1 through the flowing medium while the medium flows in at
    // sqrt(rs/r), so dr/dt = 1 - sqrt(rs/r). Returns where it is after time t, and how long ago it reached the edge
    // (r = 0.05) if it was swept in. The same rule moves a fish near a waterfall and light near a black hole.
    riverSwim(r0, rs, t) {
      const f = r => 1 - Math.sqrt(rs / Math.max(r, 1e-4)), h = .01;
      let r = r0, u = 0;
      while (u < t - 1e-12) { const d = Math.min(h, t - u), k1 = f(r), k2 = f(r + d * k1 / 2), k3 = f(r + d * k2 / 2), k4 = f(r + d * k3);
        r += d * (k1 + 2 * k2 + 2 * k3 + k4) / 6; u += d; if (r <= .05) return {r: .05, fell: t - u}; }
      return {r, fell: -1};
    },
    // The speed at which space flows in at distance r from a black hole whose horizon is at rs, in light speeds.
    riverInflow(rs, r) { return rs <= 0 ? 0 : Math.sqrt(rs / Math.max(r, 1e-4)); },
    // One toss seen from the ground and from the ball (weak gravity, schematic units). The throw speed is fixed;
    // gravity g = 0.8*a, so with a = 0 the ball keeps going and with a = 1 it comes back after T.
    views(a, b) {
      const g=.8*a, T=2+2*(b-1), v0=.8*T/2;
      const h=t=>v0*t-g*t*t/2, v=t=>v0-g*t;
      return {g,T,v0,h,v};
    },
    // Two walkers start on the equator of a ball of radius 1, a longitude apart (radians), and each walks due north,
    // straight ahead on the ball: their distance apart along the surface once they reach latitude lat.
    walkersGap(lat, apart = .7) { return 2 * Math.asin(Math.cos(lat) * Math.sin(apart / 2)); },
    // Free fall from rest toward a planet of radius 1 (Newtonian, exact for weak gravity); stops at the surface.
    tides(a) {
      const GM=a;
      const fall=(x0,y0,t)=>{let x=x0,y=y0,vx=0,vy=0;const n=Math.ceil(t/.01),h=t/Math.max(1,n);
        const acc=(x,y)=>{const r=Math.hypot(x,y),k=-GM/(r*r*r);return [k*x,k*y];};
        for(let i=0;i<n&&Math.hypot(x,y)>1;i++){
          const [a1,b1]=acc(x,y),[a2,b2]=acc(x+vx*h/2,y+vy*h/2),[a3,b3]=acc(x+(vx+a1*h/2)*h/2,y+(vy+b1*h/2)*h/2),[a4,b4]=acc(x+(vx+a2*h/2)*h,y+(vy+b2*h/2)*h);
          const dx=(vx+2*(vx+a1*h/2)+2*(vx+a2*h/2)+(vx+a3*h))/6,dy=(vy+2*(vy+b1*h/2)+2*(vy+b2*h/2)+(vy+b3*h))/6;
          x+=h*dx;y+=h*dy;vx+=h*(a1+2*a2+2*a3+a4)/6;vy+=h*(b1+2*b2+2*b3+b4)/6;}
        const r=Math.hypot(x,y);return r<1?[x/r,y/r]:[x,y];};
      // Time to fall from rest at r0 to r (radial free fall).
      const fallTime=(r0,r)=>GM>0?Math.sqrt(r0**3/(2*GM))*(Math.sqrt((r/r0)*(1-r/r0))+Math.acos(Math.sqrt(r/r0))):Infinity;
      return {GM,fall,fallTime};
    },
    // The small ring of the tides chapter (radius 0.3 around a ball 3 Earth radii out), let go for as long as it takes
    // with the real mass to fall to 2.3: how much longer its height has grown than at the start (0 = still round).
    tideStretch(a) {
      const P=this.tides(a), t=this.tides(1).fallTime(3,2.3), top=P.fall(0,3.3,t), bottom=P.fall(0,2.7,t);
      return (top[1]-bottom[1])/(3.3-2.7)-1;
    },
    // A bathroom scale in a lift reads the floor's push: your weight times (g + a)/g, a being the lift's upward acceleration.
    lift() {
      const g=9.8, reading=a=>Math.max(0,(g+a)/g);
      // One ride up in seconds and metres per second squared, timed to the narration: rest, speed up, cruise, slow down, rest.
      const ride=[[1,0],[4,1],[2,0],[4,-1],[1.5,0]];
      const accelAt=t=>{let s=0;for(const [d,a] of ride){if(t<s+d)return a;s+=d;}return 0;};
      return {g,reading,ride,accelAt};
    },
    // The Moon's tidal stretch (Newtonian, exact): its pull at a point minus its pull at the Earth's centre.
    // Units: Earth radius 1, the Moon's GM = m (1 for the real Moon), the Moon on the +x axis at distance D (real distance about 60 Earth radii).
    moonTides(D = 60.3, m = 1) {
      const pull=(x,y)=>{const dx=D-x,dy=-y,r=Math.hypot(dx,dy);return [m*dx/r**3,m*dy/r**3];};
      const centre=pull(0,0), tide=(x,y)=>{const p=pull(x,y);return [p[0]-centre[0],p[1]-centre[1]];};
      // Ocean height along the surface (equilibrium tide shape), with the angle measured from the Earth-Moon line.
      const shape=angle=>(3*Math.cos(angle)**2-1)/2;
      return {D,pull,centre,tide,shape};
    },
    fallGain(a,b){const f=this.fall(a,b);return f.gain(f.best)/f.T;},
    fallChecks() {
      const f=this.fall(1,1.6), scan=Array.from({length:2001},(_,i)=>i/2000*2*f.ref), top=scan.reduce((m,x)=>f.gain(x)>f.gain(m)?x:m,0);
      const near=(x,y,e=1e-9)=>Math.abs(x-y)<e;
      return Object.entries({
        'Without gravity the straight path keeps the most time':this.fall(0,1.6).best===0&&this.fallGain(0,1.6)===0,
        'Most-time path peaks at the free-fall height gT²/8':Math.abs(top-f.best)<f.ref/1000,
        'Going higher or lower than free fall gains less':f.gain(f.best)>f.gain(f.best*.7)&&f.gain(f.best)>f.gain(f.best*1.3),
        'Time gained equals g²T²/24':near(this.fallGain(1,1.6),f.g*f.g*f.T*f.T/24,1e-12),
        'Stronger gravity throws the best path higher':this.fall(1,1.6).best>this.fall(.5,1.6).best,
        'Height bonus minus speed cost over the flight equals the gain':near(f.bonusUntil(f.best*1.3,f.T)-f.costUntil(f.best*1.3,f.T),f.gain(f.best*1.3),1e-12),
        'Throwing twice as high as free fall gains nothing':near(f.gain(2*f.best),0,1e-12),
        'Both paths start and end at the same events':near(f.height(f.best,0),0)&&near(f.height(f.best,f.T),0),
      }).map(([name,pass])=>({name,pass}));
    },
    // Single gap: width shrinks from 4.2 to 0.7 units as the first control rises (0 = no barrier); wavelength 0.7 to 1.15.
    gap(a, b) {
      const lambda=.7+.3*(b-1), width=a<.005?Infinity:.7*(6-5*a);
      return {lambda,width,sinMin:width===Infinity?0:Math.min(1,lambda/width)};
    },
    spreadAngle(a,b){const g=this.gap(a,b);return Math.asin(g.sinMin)*180/Math.PI;},
    singleSlit(a,b,sinTheta){const g=this.gap(a,b);if(g.width===Infinity)return sinTheta===0?1:0;const x=Math.PI*g.width*sinTheta/g.lambda;return x===0?1:(Math.sin(x)/x)**2;},
    gapChecks() {
      const near=(x,y,e=1e-9)=>Math.abs(x-y)<e, g=this.gap(.6,1.5);
      return Object.entries({
        'No barrier means no spreading':this.spreadAngle(0,1.5)===0,
        'First dark direction sits where sin(angle) = wavelength / gap':near(this.singleSlit(.6,1.5,g.lambda/g.width),0,1e-20),
        'A narrower gap spreads the wave wider':this.spreadAngle(1,1.5)>this.spreadAngle(.4,1.5),
        'A longer wavelength spreads wider':this.spreadAngle(.6,2.5)>this.spreadAngle(.6,1),
        'Straight ahead is the brightest direction':this.singleSlit(.6,1.5,0)===1&&this.singleSlit(.6,1.5,.05)<1,
        'A gap narrower than the wavelength spreads to every side':near(this.gap(1,1.5).sinMin,1),
      }).map(([name,pass])=>({name,pass}));
    },
    reflected(a,b){return this.barrier(a,b).R;},
    levelCount(a,b){return this.well(a,b).levels.length;},
    tunnelChecks() {
      const near=(x,y,e=1e-9)=>Math.abs(x-y)<e, cases=[[.8,1],[.8,2.5],[.3,1.6],[1,1.4]];
      const deep=this.barrier(1,2.5), C=this.cx, b=this.barrier(.8,1.7);
      const k=1,kappa=Math.sqrt(2*.8-1),w=.6*1.7, analytic=1/(1+(2*.8)**2*Math.sinh(kappa*w)**2/(4*1*(2*.8-1)));
      return Object.entries({
        'No barrier lets everything through':near(this.barrier(0,1.5).T,1),
        'Reflected plus transmitted is always 100%':cases.every(([a,c])=>near(this.barrier(a,c).T+this.barrier(a,c).R,1,1e-9)),
        'A wider barrier lets less through':this.barrier(.8,2.5).T<this.barrier(.8,1).T,
        'Some still gets through a barrier taller than the energy':deep.T>0&&deep.V>deep.E,
        'Wave is continuous at both barrier edges':C.abs2(C.sub(b.psi(-1e-9),b.psi(1e-9)))<1e-12&&C.abs2(C.sub(b.psi(b.w-1e-9),b.psi(b.w+1e-9)))<1e-12,
        'Transmission matches the textbook formula':near(b.T,analytic,1e-9),
      }).map(([name,pass])=>({name,pass}));
    },
    // The wave-packet guide draws blends of waves (blendWaves); its readout gives the blend's width as the spread of speeds.
    packetChecks() {
      return [...Object.entries({
        'A single momentum is one pure wave': this.blendRange(0).length === 1 && [0, 3.7, 11.2].every(x => Math.abs(this.blendWaves([[0, this.blendAmp(0, 0)]]).sum(x) - Math.cos(this.blendCentre * x)) < 1e-12),
        'The spread of speeds shown matches the mix of waves, and is zero for one wave': this.blendSpeedSpread(0) === 0 && [.12, .25, .5].every(sk => Math.abs(this.blendSpeedSpread(sk) / sk - 1) < .015),
      }).map(([name, pass]) => ({name, pass})), ...this.blendChecks()];
    },
    wellChecks() {
      const w=this.well(1,2.5), E=w.levels.map(l=>l.E), deep=this.well(1,2.5);
      return Object.entries({
        'No well holds no levels':this.levelCount(0,1.5)===0,
        'Any well in one dimension holds at least one level':this.levelCount(.02,1)>=1,
        'Deeper and wider wells hold more levels':this.levelCount(1,2.5)>this.levelCount(.3,1),
        'Levels sit between the well floor and zero':E.every(e=>e>-w.V&&e<0),
        'Levels alternate even and odd shapes':w.levels.every((l,i)=>l.parity===(i%2?'odd':'even')),
        'Lowest level lies below the infinite-well value':(deep.levels[0].E+deep.V)<(Math.PI/deep.L)**2,
        ...Object.fromEntries(this.shootChecks().map(c => [c.name, c.pass])),
      }).map(([name,pass])=>({name,pass}));
    },
    shootChecks() {
      const V = this.trapDepth, L = 2, E = this.trapLevels(L), S = e => this.wellShoot(e, V, L);
      const mids = [(-V + E[0]) / 2, ...E.slice(1).map((e, i) => (E[i] + e) / 2), E.at(-1) / 2];
      const humps = e => { const s = S(e); let n = 1, prev = s.psi(-s.h + 1e-9);
        for (let i = 1; i <= 400; i++) { const v = s.psi(-s.h + L * i / 400); if (v * prev < 0) n++; if (Math.abs(v) > 1e-9) prev = v; } return n; };
      const near = (a, b, e) => Math.abs(a - b) < e;
      return Object.entries({
        'The swept trap holds three allowed energies': E.length === 3,
        'At each allowed energy the wave fades into both walls': E.every(e => { const s = S(e); return Math.abs(s.D) / s.top < 1e-9 && Math.abs(s.psi(s.h + 3 / s.kappa)) < .06 * Math.abs(s.psi(s.h)); }),
        'Between allowed energies the wave grows in the right wall, flipping side each time': mids.every((e, i) => { const s = S(e); return Math.abs(s.psi(1.6 * L / 2 + .6)) > 2 * s.top && Math.sign(s.D) === (i % 2 ? -1 : 1); }),
        'The trial wave and its slope join smoothly at both trap edges': [-1, 1].every(side => { const s = S(-7), x = side * s.h, d = 1e-6;
          return near(s.psi(x - d), s.psi(x + d), 1e-4) && near((s.psi(x - d) - s.psi(x - 3 * d)) / (2 * d), (s.psi(x + 3 * d) - s.psi(x + d)) / (2 * d), 1e-3); }),
        'Each allowed wave has one more hump than the one below': E.every((e, i) => humps(e) === i + 1),
        'A wider trap holds more allowed energies, lower down': this.trapLevels(3).length > E.length && this.trapLevels(3)[0] < E[0] && this.trapLevels(1).length < E.length,
      }).map(([name, pass]) => ({name, pass}));
    },
    // Shared birthdays, with 365 equally likely birthdays. The chance that at least two of n people share one: each
    // newcomer must miss every birthday already in the room. And the chance that one of n - 1 others shares yours.
    birthdayShared(n) { let none = 1; for (let k = 0; k < n; k++) none *= (365 - k) / 365; return n > 365 ? 1 : 1 - none; },
    birthdayMine(n) { return n <= 1 ? 0 : 1 - Math.pow(364 / 365, n - 1); },
    birthdayPairs(n) { return n * (n - 1) / 2; },
    birthdayChecks() {
      const near = (x, y, e) => Math.abs(x - y) < e, P = n => this.birthdayShared(n);
      // Each newcomer pairs with everyone already in the room, as people arrive one at a time.
      const arriving = n => Array.from({length: n}, (_, k) => this.birthdayPairs(k + 1) - this.birthdayPairs(k)).every((added, k) => added === k);
      return Object.entries({
        'Someone among 22 others shares your birthday about 6% of the time': near(this.birthdayMine(23), .0586, 5e-4),
        '23 people make 253 pairs': this.birthdayPairs(23) === 253 && arriving(23),
        'With 23 people a shared birthday is just more likely than not (50.7%)': near(P(23), .5073, 5e-4),
        'With 22 people it is still less likely than not, so 23 is the smallest such group': P(22) < .5 && P(23) > .5,
        'With 30 people it is about 71%, and with 50 about 97%': near(P(30), .7063, 5e-4) && near(P(50), .9704, 5e-4),
        '50 people make 1,225 pairs': this.birthdayPairs(50) === 1225 && arriving(50),
        'The chance only grows as people arrive': Array.from({length: 60}, (_, n) => n + 1).every(n => P(n + 1) > P(n)),
        'One person alone shares a birthday with nobody': P(1) === 0,
        'Treating the 253 pairs as separate one-in-365 bets gives almost the same answer': near(1 - Math.pow(364 / 365, this.birthdayPairs(23)), P(23), .01),
      }).map(([name, pass]) => ({name, pass}));
    },
    // Sky colour: air molecules, far smaller than light's waves, scatter light as the inverse fourth power of its
    // wavelength (Rayleigh). Sea-level optical depth 0.0088 lambda^-4.05 (lambda in micrometres); the air crossed by
    // light from a Sun at elevation e degrees, in units of the air overhead, after Kasten and Young (1989).
    skyScatter(nm) { return Math.pow(700 / nm, 4); },
    skyDepth(nm) { return .0088 * Math.pow(nm / 1000, -4.05); },
    skyAirMass(e) { return 1 / (Math.sin(e * Math.PI / 180) + .50572 * Math.pow(e + 6.07995, -1.6364)); },
    skyThrough(nm, e) { return Math.exp(-this.skyDepth(nm) * this.skyAirMass(e)); },
    skyChecks() {
      const near = (a, b, e) => Math.abs(a - b) < e;
      return Object.entries({
        'Blue light (450 nm) is scattered about six times as much as red (700 nm)': near(this.skyScatter(450), 5.86, .01),
        'Blue light shakes about one and a half times as often as red, and scattering grows as the fourth power of that': (() => {
          const f = 700 / 450; return near(f, 1.56, .01) && near(this.skyScatter(450) / this.skyScatter(700), f ** 4, 1e-9) && near(this.skyDepth(450) / this.skyDepth(700), f ** 4, .2); })(),
        'With the Sun overhead, sunlight crosses one air mass': near(this.skyAirMass(90), 1, .002),
        'With the Sun on the horizon it crosses about 38 times as much air': near(this.skyAirMass(0), 38, 1),
        'Overhead, about four fifths of the blue gets through': near(this.skyThrough(450, 90), .8, .02),
        'At the horizon almost none of the blue gets through, but about a quarter of the red does': this.skyThrough(450, 0) < .001 && near(this.skyThrough(700, 0), .24, .03),
        'The lower the Sun, the less of its blue gets through': [90, 45, 20, 10, 5, 0].every((e, i, a) => i === 0 || this.skyThrough(450, e) < this.skyThrough(450, a[i - 1])),
        'Blue is always dimmed more than red': [90, 30, 5, 0].every(e => this.skyThrough(450, e) < this.skyThrough(700, e)),
      }).map(([name, pass]) => ({name, pass}));
    },
    /* AGENT-ENGINES: physics. Model functions and a <kind>Checks() method for engines the daily run builds from a
       research brief are spliced in above this line (lab/build_engine.py) as Physics object methods. */
    // Which checks belong to each visual model; light bending uses checks().
    // Relativity of simultaneity (Einstein's train), in units where light speed is 1: lengths in light-seconds, times in
    // seconds. A train whose own length is L passes a platform at speed v (positive: toward its front), and lightning
    // strikes both its ends at the same moment by the platform's clocks, when the train's centre passes the platform's
    // midpoint. The first control sets the speed (up to 0.8 of light speed), the second the train's own length.
    simulSpeed(a) { return .8 * a; },
    simulLength(b) { return b; },
    simulGamma(v) { return 1 / Math.sqrt(1 - v * v); },
    // Platform coordinates (x, t) as measured on a train moving at v: the Lorentz transformation.
    simulToTrain(x, t, v) { const g = this.simulGamma(v); return {x: g * (x - v * t), t: g * (t - v * x)}; },
    // The two strikes in platform coordinates: the moving train is L / gamma long there, centred on the midpoint.
    simulStrikes(v, L) { const h = L / this.simulGamma(v) / 2; return {front: {x: h, t: 0}, back: {x: -h, t: 0}}; },
    // By the train's clocks the front end is struck first, earlier by v L.
    simulGap(v, L) { return v * L; },
    // When each flash reaches the rider at the middle of the train (x = v t), by the platform's clocks.
    simulArrivals(v, L) { const h = L / this.simulGamma(v) / 2; return {front: h / (1 + v), back: h / (1 - v)}; },
    simulChecks() {
      const near = (a, b, e = 1e-12) => Math.abs(a - b) < e, speeds = [.1, .4, .6, .8], lengths = [1, 1.7, 2.5];
      const trainTimes = (v, L) => { const s = this.simulStrikes(v, L);
        return {front: this.simulToTrain(s.front.x, s.front.t, v), back: this.simulToTrain(s.back.x, s.back.t, v)}; };
      const c = 299792458;
      return Object.entries({
        'With the train at rest, platform and train agree the strikes were simultaneous': lengths.every(L => near(this.simulGap(0, L), 0) && near(trainTimes(0, L).front.t, trainTimes(0, L).back.t)),
        'By the train\u2019s clocks the front end is struck first, earlier by speed times length': speeds.every(v => lengths.every(L => { const T = trainTimes(v, L); return T.front.t < T.back.t && near(T.back.t - T.front.t, this.simulGap(v, L)); })),
        'At 40% of light speed a one-light-second train finds a 0.40 s gap': near(this.simulGap(this.simulSpeed(.5), this.simulLength(1)), .4),
        'On the train, both struck ends are half the train\u2019s length from the rider': speeds.every(v => lengths.every(L => { const T = trainTimes(v, L); return near(T.front.x, L / 2) && near(T.back.x, -L / 2); })),
        'Both flashes reach the platform\u2019s midpoint together': speeds.every(v => { const s = this.simulStrikes(v, 1); return near(s.front.t + Math.abs(s.front.x), s.back.t + Math.abs(s.back.x)); }),
        'The front flash reaches the moving rider first': speeds.every(v => { const a = this.simulArrivals(v, 1); return a.front < a.back; }),
        'Allowing for light\u2019s travel time on the train still puts the front strike first': speeds.every(v => lengths.every(L => { const a = this.simulArrivals(v, L), g = this.simulGamma(v);
          return near((a.back / g - L / 2) - (a.front / g - L / 2), this.simulGap(v, L)); })),
        'A real 300 m train at 30 m/s gives about a ten-trillionth of a second': Math.abs(this.simulGap(30 / c, 300 / c) - 1e-13) < 2e-15,
        'A cause stays before its effect for every observer': [-.9, -.5, 0, .5, .9].every(u => { const s = this.simulStrikes(.4, 1), a = this.simulArrivals(.4, 1);
          const strike = this.simulToTrain(s.front.x, s.front.t, u), effect = this.simulToTrain(.4 * a.front, a.front, u); return effect.t > strike.t; }),
        'A train moving the other way finds the opposite end struck first': speeds.every(v => { const T = trainTimes(-v, 1); return T.back.t < T.front.t; }),
      }).map(([name, pass]) => ({name, pass}));
    },
    // Eratosthenes: sunlight arrives parallel. On a round Earth of radius R, a stick at distance d along the ground from
    // the place where the Sun is overhead leans away from the light by d / R radians, so its shadow comes in at that
    // angle, and the whole way around is d times a full turn divided by the angle. The first control sets how sharply
    // the ground curves: 0 flat, 0.5 the real Earth, 1 an Earth half as big.
    earthAngle(d, R) { return d / R; },
    earthAround(d, angle) { return d * 2 * Math.PI / angle; },
    earthCurvature: a => 2 * a,
    earthChecks() {
      const near=(a,b,e=1e-9)=>Math.abs(a-b)<e, deg=Math.PI/180;
      // A stick of length L standing at angle phi from the overhead point, in coordinates centred on the Earth: follow
      // the light (straight down) past its tip to the ground's tangent line by solving the two lines, and read off the
      // shadow's length and the angle the light makes with the stick.
      const shadow=(phi,L=1)=>{const n=[Math.sin(phi),Math.cos(phi)], t=[Math.cos(phi),-Math.sin(phi)], down=[0,-1];
        const det=t[0]*-down[1]+down[0]*t[1], u=(L*n[0]*-down[1]+down[0]*L*n[1])/det;
        return {length:Math.abs(u),angle:Math.atan2(Math.abs(u),L)};};
      const real=this.earthAngle(800,6371);
      return Object.entries({
        'A stick under the overhead Sun casts no shadow':near(shadow(this.earthAngle(0,6371)).length,0),
        'On flat ground, parallel light gives every stick the same shadow':this.earthAngle(800,Infinity)===0&&this.earthAngle(1600,Infinity)===0,
        'The shadow comes in at the angle the two sticks make at the centre':near(shadow(real).angle,real)&&near(shadow(real).length,Math.tan(real)),
        'One fiftieth of a circle means fifty times the distance around':near(this.earthAround(800,2*Math.PI/50),40000,1e-6),
        'Fifty times 800 km is within 1% of the real Earth':Math.abs(this.earthAround(800,2*Math.PI/50)-40007)/40007<.01,
        'The real Earth leans a stick 800 km away by about 7 degrees':real/deg>7&&real/deg<7.3,
        'A smaller Earth leans the same stick further':this.earthAngle(800,3185)>this.earthAngle(800,6371),
      }).map(([name,pass])=>({name,pass}));
    },
    // The Monty Hall problem: n doors, a car behind one at random. You pick door 0 (by symmetry any door); the host
    // leaves one other door closed and opens the rest. A host who knows never opens the car's door, choosing at random
    // when he can; a careless host picks at random, and games where he shows the car are not counted. Every case is
    // weighed by its chance; returns the chances that staying and switching win.
    montyGames(n = 3, knows = true) {
      let stay = 0, swap = 0, shown = 0;
      for (let car = 0; car < n; car++) for (let keep = 1; keep < n; keep++) {
        let p = 1 / n;
        if (knows) { if (car !== 0 && keep !== car) continue; if (car === 0) p /= n - 1; }
        else { p /= n - 1; if (car !== 0 && car !== keep) continue; }
        shown += p; if (car === 0) stay += p; if (car === keep) swap += p;
      }
      return {stay: stay / shown, swap: swap / shown};
    },
    // The chance of winning when you switch in a share a of games.
    montyWin(a) { const g = this.montyGames(3); return (1 - a) * g.stay + a * g.swap; },
    // Seasons. Earth's axis leans seasonTilt degrees and keeps pointing the same way in space, so the Sun's declination
    // (how far north of the equator it stands overhead) is +tilt at the June solstice and -tilt at the December one.
    // Latitudes and declinations in degrees; distance in astronomical units. Sunlight is at the top of the air.
    seasonTilt: 23.44,
    seasonLat: 48.86,
    sunDistanceKm: { january: 147.1e6, july: 152.087e6 },
    // Height of the noon Sun above the horizon.
    noonSun(lat, dec) { return 90 - Math.abs(lat - dec); },
    // Ground covered by a beam of unit width arriving at this height above the horizon.
    beamSpread(elev) { return 1 / Math.sin(elev * Math.PI / 180); },
    // Hours between sunrise and sunset: cos(h0) = -tan(lat) tan(dec).
    dayHours(lat, dec) {
      const r = Math.PI / 180, c = -Math.tan(lat * r) * Math.tan(dec * r);
      return c <= -1 ? 24 : c >= 1 ? 0 : 2 * Math.acos(c) / r / 15;
    },
    // Sunlight a day on level ground, relative to the Sun overhead all day at 1 AU: (h0 sin lat sin dec + cos lat cos dec sin h0) / (pi d^2).
    dailySun(lat, dec, dist = 1) {
      const r = Math.PI / 180, c = -Math.tan(lat * r) * Math.tan(dec * r), h0 = c <= -1 ? Math.PI : c >= 1 ? 0 : Math.acos(c);
      return (h0 * Math.sin(lat * r) * Math.sin(dec * r) + Math.cos(lat * r) * Math.cos(dec * r) * Math.sin(h0)) / (Math.PI * dist * dist);
    },
    seasonChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, T = this.seasonTilt, lat = this.seasonLat;
      const june = this.noonSun(lat, T), dec = this.noonSun(lat, -T), d = this.sunDistanceKm;
      const sunRatio = this.dailySun(lat, T, 1.0167) / this.dailySun(lat, -T, 0.9837);
      return Object.entries({
        'In Paris the June noon Sun is about 65 degrees high and the December one about 18': near(june, 64.58, .01) && near(dec, 17.70, .01),
        'A beam from the low December Sun covers about three times the ground': near(this.beamSpread(dec) / this.beamSpread(june), 2.97, .03),
        'A beam straight from overhead covers the least ground': this.beamSpread(90) === 1 && this.beamSpread(30) > 1.99 && this.beamSpread(30) < 2.01,
        'Paris has about 16 hours of daylight in June and 8 in December': near(this.dayHours(lat, T), 15.97, .02) && near(this.dayHours(lat, -T), 8.03, .02),
        'The equator has 12 hours of daylight all year': near(this.dayHours(0, T), 12, 1e-9) && near(this.dayHours(0, -T), 12, 1e-9),
        'With no tilt, every day in Paris lasts 12 hours and the noon Sun keeps one height': near(this.dayHours(lat, 0), 12, 1e-9) && this.noonSun(lat, 0) === 90 - lat,
        'Paris gets about five times the sunlight a day in June as in December, distance included': sunRatio > 4.9 && sunRatio < 5.3,
        'Being nearest the Sun in January adds only about 7 percent more sunlight': near((d.july / d.january) ** 2, 1.069, .002),
        'Seasons in the south are the mirror of the north': this.noonSun(-lat, -T) === june && this.dayHours(-lat, -T) === this.dayHours(lat, T),
      }).map(([name, pass]) => ({ name, pass }));
    },
    // A passing siren: the Doppler effect for sound in still air. Each crest of squeezed air leaves the siren from where
    // it is at that moment and spreads at the speed of sound, however fast the siren moves. Speeds in metres a second,
    // notes in crests a second (hertz), for a listener standing still: a siren of 700 crests a second on an ambulance at
    // 30 metres a second (108 km/h), in air at 20 degrees C.
    soundSpeed: 343,
    sirenNote: 700,
    sirenSpeed: 30,
    // The note heard from a crest a siren sent while moving at speed v (slower than sound), at angle `angle` (radians)
    // between its direction of travel and the line to the listener: f c / (c - v cos angle).
    dopplerHeard(f, v, angle = 0) { return f * this.soundSpeed / (this.soundSpeed - v * Math.cos(angle)); },
    // How far apart neighbouring crests are in that direction.
    crestGap(f, v, angle = 0) { return (this.soundSpeed - v * Math.cos(angle)) / f; },
    // Semitones between two notes; a semitone is the step between neighbouring piano keys.
    semitones(f1, f2) { return 12 * Math.log2(f1 / f2); },
    // For a siren at x along a straight road, and a listener `side` metres from the road opposite x = 0: where the siren
    // was when it sent the crest the listener hears now. That crest took its distance over c to arrive while the siren
    // drove on, so x - xe = (v / c) * hypot(xe, side).
    sentFrom(v, side, x) { const b = v / this.soundSpeed; return (x - b * Math.sqrt(x * x + (1 - b * b) * side * side)) / (1 - b * b); },
    // The note the listener hears now, from a siren passing at speed v that is at x.
    passingNote(f, v, side, x) { const xe = this.sentFrom(v, side, x); return f * this.soundSpeed / (this.soundSpeed + v * xe / Math.hypot(xe, side)); },
    // The crests a siren has sent by time t (seconds), one every `period` from time 0 while it drives from x0 at speed
    // v: where each one started and how far it has spread, newest first.
    sirenCrests(v, period, t, x0 = 0, count = 60) {
      const out = [];
      for (let k = Math.floor(t / period); k >= 0 && out.length < count; k--) { const tk = k * period; out.push({ x: x0 + v * tk, r: this.soundSpeed * (t - tk) }); }
      return out;
    },
    dopplerChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, f = this.sirenNote, v = this.sirenSpeed, c = this.soundSpeed;
      const ahead = this.dopplerHeard(f, v, 0), behind = this.dopplerHeard(f, v, Math.PI);
      const [now, before] = this.sirenCrests(v, 1 / f, .1), slide = Array.from({ length: 81 }, (_, i) => this.passingNote(f, v, 7, -200 + 5 * i));
      return Object.entries({
        'Ahead of a 700-hertz siren at 108 km/h, 767 crests arrive each second': near(ahead, 767.1, .05) && near(v * 3.6, 108, 1e-9),
        'Behind it, 644 crests arrive each second': near(behind, 643.7, .05),
        'The notes ahead and behind are about three semitones apart': near(this.semitones(ahead, behind), 3.04, .01),
        'A parked siren sounds the same in every direction': this.dopplerHeard(f, 0, 0) === f && this.dopplerHeard(f, 0, Math.PI) === f && this.dopplerHeard(f, 0, 1) === f,
        'Crests sent from where the siren is bunch up ahead and spread out behind': near((before.x + before.r) - (now.x + now.r), this.crestGap(f, v, 0), 1e-9) && near((now.x - now.r) - (before.x - before.r), this.crestGap(f, v, Math.PI), 1e-9) && this.crestGap(f, v, 0) < c / f && this.crestGap(f, v, Math.PI) > c / f,
        'Crest spacing times crests a second is always the speed of sound': [0, 1, 2, Math.PI].every(a => near(this.crestGap(f, v, a) * this.dopplerHeard(f, v, a), c, 1e-9)),
        'Passing a listener 7 m from the siren’s line, the note slides steadily from the high note to the low one': slide.every((n, i) => i === 0 || n < slide[i - 1]) && near(slide[0], ahead, 1.5) && near(slide.at(-1), behind, 1.5),
        'The siren’s own note arrives just after it passes': near(this.passingNote(f, v, 7, v / c * 7), f, 1e-9) && this.passingNote(f, v, 7, 0) > f,
        'A faster siren spreads the two notes further apart': this.semitones(this.dopplerHeard(f, 60, 0), this.dopplerHeard(f, 60, Math.PI)) > this.semitones(ahead, behind),
        'At half the speed of sound, crests ahead are a third as far apart as crests behind': near(this.crestGap(f, c / 2, 0) / this.crestGap(f, c / 2, Math.PI), 1 / 3, 1e-12),
        'At 108 km/h crests ahead are less than a tenth closer together than a parked siren’s': near(1 - this.crestGap(f, v, 0) / this.crestGap(f, 0, 0), .087, .001),
      }).map(([name, pass]) => ({ name, pass }));
    },
    // Radio. A station pushes electrons up and down its mast; the changing push spreads as an electromagnetic wave at the
    // speed of light, and pushes the electrons in a far antenna in step, weaker with distance. A tuned circuit answers one
    // frequency; a voice rides on the wave by changing its strength (AM) or its frequency (FM). SI units.
    radioC: 299792458,
    radioWavelength(f) { return this.radioC / f; },
    radioTravelTime(d) { return d / this.radioC; },
    // A tuned circuit's swing when pushed at frequency f, relative to pushes at its own frequency f0, for quality Q:
    // 1 / sqrt(1 + Q^2 (f/f0 - f0/f)^2), the band-pass response of a resonator.
    tunedResponse(f, f0, Q = 30) { const r = f / f0; return 1 / Math.sqrt(1 + Q * Q * (r - 1 / r) ** 2); },
    // The wave's push at time t carrying a voice s(t) (between -1 and 1): AM changes its strength by depth m; FM changes
    // its frequency by up to dev around f, keeping its strength.
    amWave(t, f, s, m = .6) { return (1 + m * s(t)) * Math.sin(2 * Math.PI * f * t); },
    fmWave(t, f, sInt, dev) { return Math.sin(2 * Math.PI * (f * t + dev * sInt(t))); },
    // Why the ripple carries so far: a steady push from a charge that sits still falls as 1/r^2, the ripple's push
    // as 1/r; both are 1 at r0.
    steadyPush(r, r0) { return (r0 / r) ** 2; },
    ripplePush(r, r0) { return r0 / r; },
    // Around the Earth: a ray that leaves the ground at an angle beta above it and is bent back down by charged air at
    // height h lands 2 R (arccos(R cos(beta) / (R + h)) - beta) away, measured along the ground; grazing (beta = 0) it
    // goes furthest.
    earthR: 6371e3,
    hopDistance(h, beta = 0) { const R = this.earthR; return 2 * R * (Math.acos(R * Math.cos(beta) / (R + h)) - beta); },
    radioChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, voice = t => Math.sin(2 * Math.PI * 3 * t), voiceInt = t => (1 - Math.cos(2 * Math.PI * 3 * t)) / (2 * Math.PI * 3);
      // Envelope of an AM wave: the largest push in each carrier cycle follows 1 + m s(t).
      const f = 400, peaks = Array.from({length: 40}, (_, k) => { const t0 = k / f; let top = 0; for (let i = 0; i < 200; i++) top = Math.max(top, this.amWave(t0 + i / (200 * f), f, voice)); return [t0 + .5 / f, top]; });
      // Rhythm of an FM wave: upward crossings in a short window follow f + dev s(t).
      const crossings = (t0, t1) => { let n = 0, prev = this.fmWave(t0, f, voiceInt, 60); for (let t = t0; t < t1; t += 1 / (f * 400)) { const y = this.fmWave(t, f, voiceInt, 60); if (prev < 0 && y >= 0) n++; prev = y; } return n / (t1 - t0); };
      return Object.entries({
        'An FM wave at 100 million pushes a second is about 3 metres long': near(this.radioWavelength(100e6), 2.998, .001),
        'An AM wave at a million pushes a second is about 300 metres long': near(this.radioWavelength(1e6), 299.8, .1),
        'A radio wave crosses a 30 km city in about a ten-thousandth of a second': near(this.radioTravelTime(30e3), 1e-4, 1e-6),
        'A tuned circuit answers its own frequency in full': this.tunedResponse(1e6, 1e6) === 1,
        'A station 40% away in frequency moves the tuner by less than a twentieth as much': this.tunedResponse(1.4e6, 1e6) < .05 && this.tunedResponse(1e6 / 1.4, 1e6) < .05,
        'The further a station is from the tuned frequency, the less it moves the tuner': this.tunedResponse(1.1e6, 1e6) > this.tunedResponse(1.2e6, 1e6) && this.tunedResponse(1.2e6, 1e6) > this.tunedResponse(1.4e6, 1e6),
        'An AM wave keeps its rhythm while its strength follows the voice': peaks.every(([t, top]) => near(top, 1 + .6 * voice(t), .03)),
        'Twice as far, a steady push is a quarter as strong and the ripple half': this.steadyPush(2, 1) === .25 && this.ripplePush(2, 1) === .5,
        'Ten times as far, the ripple is ten times stronger than the steady push': near(this.ripplePush(10, 1) / this.steadyPush(10, 1), 10, 1e-9),
        'A grazing ray bent back by charged air 250 km up lands about 3,500 km away': near(this.hopDistance(250e3), 3.51e6, .01e6),
        'Launched 8 degrees up, it lands about 2,150 km away, and steeper rays land nearer': near(this.hopDistance(250e3, 8 * Math.PI / 180), 2.146e6, .01e6) && this.hopDistance(250e3, .3) < this.hopDistance(250e3, .1),
        'Six such hops reach halfway around the Earth, and five do not': 6 * this.hopDistance(250e3) > Math.PI * this.earthR && 5 * this.hopDistance(250e3) < Math.PI * this.earthR,
        'An FM wave keeps its strength while its rhythm follows the voice': near(crossings(.07, .09), f + 60 * voice(.08), 25) && near(crossings(.24, .26), f + 60 * voice(.25), 25) && Math.abs(this.fmWave(.123, f, voiceInt, 60)) <= 1,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // The Moon's phases. The Sun lights the half of the Moon that faces it; from Earth we see the share of that lit half
    // that faces us, which depends on the angle psi between the Sun and the Moon as seen from Earth (0 at new Moon, pi at
    // full). Earth's shadow points away from the Sun, so it can reach the Moon only near full Moon, and the Moon's orbit
    // is tilted 5.14 degrees to Earth's, so most full Moons pass above or below it.
    moonLit(psi) { return (1 - Math.cos(psi)) / 2; },
    synodicMonth(sidereal = 27.32, year = 365.25) { return 1 / (1 / sidereal - 1 / year); },
    moonTilt: 5.14, shadowReach: .96,
    // The share of full Moons at which the Moon passes close enough to the middle of Earth's shadow (within its umbra's
    // radius plus its own, about 0.96 degrees) to be at least partly eclipsed, for an evenly spread position along its orbit.
    eclipseShare(tilt = 5.14, reach = .96) { return Math.asin(Math.min(1, reach / tilt)) / (Math.PI / 2); },
    phaseChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, deg = Math.PI / 180, crescent = [...Array(60).keys()].map(i => i * deg), round = [...Array(360).keys()].map(i => i * deg);
      return Object.entries({
        'A new Moon shows none of its lit half, a half Moon half and a full Moon all': this.moonLit(0) === 0 && near(this.moonLit(Math.PI / 2), .5, 1e-12) && this.moonLit(Math.PI) === 1,
        'The more of its lit half faces us, the further the Moon is round from the Sun': crescent.every((p, i) => i === 0 || this.moonLit(p) > this.moonLit(crescent[i - 1])),
        'The phases repeat every 29.5 days, longer than one 27.3-day trip round Earth': near(this.synodicMonth(), 29.53, .02),
        'A thin crescent is under 60 degrees from the Sun, so at least 120 degrees from Earth\'s shadow': round.every(p => (this.moonLit(p) < .25 - 1e-9) === (p < 60 * deg || p > 300 * deg)) && round.filter(p => this.moonLit(p) < .25).every(p => Math.abs(Math.PI - p) >= 120 * deg),
        'With a 5 degree tilt, fewer than one full Moon in five meets the dark middle of Earth\'s shadow': this.eclipseShare() < .2 && this.eclipseShare() > .05,
        'With no tilt, every full Moon would meet it': this.eclipseShare(0) === 1,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // The expanding universe. Every distance between galaxies grows by the same share at once (a scale factor a), so seen
    // from any galaxy the others recede at speeds in proportion to their distance (Hubble's law, H0 near 70 km/s for each
    // megaparsec, 3.26 million light years). Light crossing the growing distances arrives stretched by the same factor.
    hubbleH0: 70, lyPerMpc: 3.2616e6,
    hubbleSpeed(dMpc, H0 = 70) { return H0 * dMpc; },
    // Recession speeds seen from galaxy `home` in a set of positions (Mpc), when distances grow at rate H.
    recession(points, home, H = 70) { const h = points[home]; return points.map(p => p.map((x, i) => H * (x - h[i]))); },
    hubbleTime(H0 = 70) { return 977.8 / H0; },
    stretch(aThen, aNow = 1) { return aNow / aThen; },
    // The Big Bang's glow: light released when space first turned clear, at about 3,000 kelvin, cools in step with the
    // stretch of its waves; Wien's law gives the wavelength where a glow at temperature T is brightest.
    glowTemp(T, stretch) { return T / stretch; },
    wienPeak(T) { return 2.898e-3 / T; },
    // The holographic principle. A black hole's entropy is a quarter of its horizon's area in Planck areas (Bekenstein
    // 1972, Hawking 1974); in bits, divide by ln 2: bits = A / (4 lP^2 ln 2), one bit per about 2.8 Planck areas. The
    // horizon's radius grows in step with the mass (r = 2GM/c^2), so the bits grow with the area, not the volume.
    // Units: SI (metres, kilograms).
    holoK: { G: 6.6743e-11, c: 2.99792458e8, hbar: 1.054571817e-34, Msun: 1.98847e30, Mearth: 5.9722e24 },
    holoPlanck() { const K = this.holoK; return Math.sqrt(K.hbar * K.G / K.c ** 3); },
    holoRadius(M) { const K = this.holoK; return 2 * K.G * M / K.c ** 2; },
    holoArea(M) { return 4 * Math.PI * this.holoRadius(M) ** 2; },
    holoBits(M) { const lp = this.holoPlanck(); return this.holoArea(M) / (4 * lp * lp * Math.LN2); },
    // The area one bit takes, in Planck areas.
    holoTile() { return 4 * Math.LN2; },
    // Cells in a box n cells wide, and tiles of a fixed size on a sphere's surface of radius r (in tile widths).
    holoBoxCells(n) { return n ** 3; },
    holoSurfaceCells(n) { return 6 * n * n; },
    holoChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, K = this.holoK;
      return Object.entries({
        'The Planck length is about 1.6 × 10^-35 m': near(this.holoPlanck() / 1e-35, 1.616, .002),
        'A black hole with the Sun\'s mass is about 3 km in radius': near(this.holoRadius(K.Msun), 2953, 2),
        'Squeezed into a black hole, Earth would be about 1.8 cm across, marble-sized': near(2 * this.holoRadius(K.Mearth) * 100, 1.77, .01),
        'A Sun-mass black hole holds about 10^77 bits': Math.floor(Math.log10(this.holoBits(K.Msun))) === 77,
        'Twice the mass gives twice the width and four times the bits': near(this.holoRadius(2 * K.Msun) / this.holoRadius(K.Msun), 2, 1e-12) && near(this.holoBits(2 * K.Msun) / this.holoBits(K.Msun), 4, 1e-9),
        'A box twice as wide holds eight times the cells': this.holoBoxCells(4) / this.holoBoxCells(2) === 8,
        'A box 100 cells wide holds a million cells inside but only 60,000 on its surface': this.holoBoxCells(100) === 1e6 && this.holoSurfaceCells(100) === 60000 && this.holoSurfaceCells(4) / this.holoSurfaceCells(2) === 4,
        'A box 16 cells wide: 4,096 inside, 1,536 on the surface': this.holoBoxCells(16) === 4096 && this.holoSurfaceCells(16) === 1536,
        'Each bit takes about 2.8 Planck areas of horizon': near(this.holoTile(), 2.77, .01),
      }).map(([name, pass]) => ({ name, pass }));
    },
    // What a particle is, in quantum field theory. A free field obeys a wave equation in which each ripple of wavenumber
    // k oscillates at omega = sqrt(k^2 + m^2) (natural units, c = hbar = 1; m is the field's mass), so lumps move at the
    // group velocity d omega / d k = k / omega: exactly light's speed for a massless field, slower for a massive one.
    // Each ripple is a quantum oscillator: its energy comes in equal steps of hbar omega (one step is one particle) above
    // a floor of hbar omega / 2 (the vacuum's jitter). Numbers in SI: an electron's rest energy is m c^2 = 0.511 MeV, an
    // electron and a positron at rest annihilate into two photons of 0.511 MeV each, and the Casimir pressure between
    // ideal mirrors a distance d apart is pi^2 hbar c / (240 d^4).
    qftK: { hbar: 1.054571817e-34, c: 2.99792458e8, me: 9.1093837015e-31, eV: 1.602176634e-19 },
    qftOmega(k, m) { return Math.sqrt(k * k + m * m); },
    qftGroup(k, m) { return k / this.qftOmega(k, m); },
    qftLevel(n, omega) { return (n + .5) * omega; },
    qftRestMeV(mass) { const K = this.qftK; return mass * K.c ** 2 / K.eV / 1e6; },
    qftCasimir(d) { const K = this.qftK; return Math.PI ** 2 * K.hbar * K.c / (240 * d ** 4); },
    // The picture's lumps: each lump is one quantum, drawn the same size (its height is a picture choice: a single
    // quantum has no definite height, and a photon's energy depends on its colour).
    // The equally spaced ladder above describes boson fields such as light's; each mode of the electron field holds at
    // most one quantum (Pauli exclusion), and its zero-point term has the opposite sign.
    qftLumpHeight(quanta) { return Math.max(0, Math.round(quanta)) * 1; },
    // A photon's energy in electronvolts from its wavelength in nanometres (E = h c / wavelength), and the three
    // colours chapter 4 draws, with their drawn heights in proportion to energy and wave spacing to wavelength.
    qftPhotonEV(nm) { return 1239.841984 / nm; },
    qftColour: { red: 700, blue: 450, ultraviolet: 300 },
    qftColourLump(nm) { return .55 * this.qftPhotonEV(nm) / this.qftPhotonEV(700); },
    qftColourK(nm) { return 22 * 700 / nm; },
    // The electron's magnetism (g/2): predicted by quantum field theory and measured with one trapped electron, as
    // 1 + the anomaly 0.001159652181643 and 0.00115965218059; the digits where both agree, as chapter 9 shows them.
    qftElectronG: { predicted: 1.001159652181643, measured: 1.00115965218059, agreed: '1.00115965218' },
    // How fast the pictures move their lumps, in sheet widths a second: light's lumps never stop and always outrun the
    // electron field's, as qftGroup says (light at exactly c, anything with mass slower).
    qftDraw: { photon: .4, electronIn: .17, electronOut: .06, drift: .01 },
    // Two-photon annihilation of an electron and a positron at rest: energy 2 m c^2 shared equally, momenta opposite.
    qftAnnihilate(mass) { const E = 2 * this.qftRestMeV(mass); return [{ MeV: E / 2, dir: 1 }, { MeV: E / 2, dir: -1 }]; },
    // Atoms: an electron's cloud is pulled in by the nucleus and pushed out by its own jiggle (squeezing it costs
    // energy, hbar^2 / (2 m r^2)); the balance sets the atom's size (the Bohr radius) and binding (13.6 eV). A cloud
    // holds at most two electrons, so pressing full atoms together costs energy (atomPushCost).
    atomK: { hbar: 1.054571817e-34, me: 9.1093837015e-31, e: 1.602176634e-19, k: 8.9875517923e9, protonWidth: 1.68e-15 },
    // The cost of fitting an electron's wave into a cloud of size r: a cloud half the size holds a wave half as long,
    // which carries four times the energy of motion (the drawn energy meter while a cloud is squeezed).
    atomJiggle(r) { const K = this.atomK; return K.hbar ** 2 / (2 * K.me * r * r); },
    atomEnergy(r) { return this.atomJiggle(r) - this.atomK.k * this.atomK.e ** 2 / r; },
    atomRadius() { const K = this.atomK; return K.hbar ** 2 / (K.me * K.k * K.e ** 2); },
    atomBindingEV() { return -this.atomEnergy(this.atomRadius()) / this.atomK.e; },
    atomSizeRatio() { return 2 * this.atomRadius() / this.atomK.protonWidth; },
    // The push between two atoms pressed together, as a share of the drawn meter: nothing until their clouds touch (at
    // squeeze atomTouch), then rising steeply, exponentially, as the extra electrons are forced into shorter waves.
    atomTouch: .35,
    atomPushCost(squeeze) { const s = Math.max(0, Math.min(1, squeeze)), o = Math.max(0, (s - this.atomTouch) / (1 - this.atomTouch)); return (Math.exp(4 * o) - 1) / (Math.exp(4) - 1); },
    atomChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e;
      const r = this.atomRadius(), E = r0 => this.atomEnergy(r0);
      return Object.entries({
        'The pull and the jiggle balance at the Bohr radius, 0.0529 nanometres': near(r * 1e9, .0529, .0002) && E(r) < E(r * .8) && E(r) < E(r * 1.25),
        'Halving a cloud quadruples the energy its squeezed wave carries': near(this.atomJiggle(r / 2) / this.atomJiggle(r), 4, 1e-9) && this.atomJiggle(r * .9) > this.atomJiggle(r),
        'Squeezing the cloud smaller raises the energy, so the electron does not fall in': E(r * .3) > E(r) && E(r * .1) > E(r * .3),
        'At that size the electron is bound by 13.6 electronvolts': near(this.atomBindingEV(), 13.6, .05),
        'About ten million hydrogen atoms side by side span a millimetre': near(1e-3 / (2 * r) / 1e7, 1, .08),
        'If the nucleus were a pea (5 to 7 mm), its cloud would be 300 to 450 m across, a football stadium': this.atomSizeRatio() * .005 > 300 && this.atomSizeRatio() * .007 < 450,
        'A hydrogen atom is about 60,000 times as wide as its nucleus': this.atomSizeRatio() > 55000 && this.atomSizeRatio() < 66000,
        'Pressing atoms together costs almost nothing until their clouds overlap, then more and more steeply': this.atomPushCost(.1) === 0 && this.atomPushCost(this.atomTouch) === 0 && this.atomPushCost(.5) > 0 && this.atomPushCost(1) - this.atomPushCost(.8) > this.atomPushCost(.6) - this.atomPushCost(.4),
      }).map(([name, pass]) => ({ name, pass }));
    },
    // Atomic energy: a nucleus's binding from the semi-empirical mass formula (MeV): a grip for every nucleon (volume),
    // less at the surface, less for every pair of protons pushing apart (Coulomb), less for an imbalance of neutrons and
    // protons, and a pairing term. Grip per nucleon peaks near iron; splitting uranium-236 into two halves releases about
    // 190 MeV, about a thousandth of its mass, most of it the electric push between the halves.
    nucK: { aV: 15.75, aS: 17.8, aC: 0.711, aA: 23.7, aP: 11.18, u: 931.494, ke2: 1.44, MeV: 1.602176634e-13, c: 299792458, NA: 6.02214076e23, kt: 4.184e12 },
    nucBind(A, Z) { const K = this.nucK, N = A - Z, d = Z % 2 === 0 && N % 2 === 0 ? K.aP / Math.sqrt(A) : Z % 2 === 1 && N % 2 === 1 ? -K.aP / Math.sqrt(A) : 0;
      return K.aV * A - K.aS * A ** (2 / 3) - K.aC * Z * (Z - 1) / A ** (1 / 3) - K.aA * (N - Z) ** 2 / A + d; },
    // The most stable number of protons for A nucleons (the valley of stability), and the grip per nucleon there.
    nucZ(A) { const K = this.nucK; return Math.max(1, Math.round(A / (2 + K.aC / (2 * K.aA) * A ** (2 / 3)))); },
    nucPerNucleon(A) { return this.nucBind(A, this.nucZ(A)) / A; },
    // The drawn curve of grip per nucleon: hydrogen holds nothing, helium-4 its measured 7.07 MeV, and from about A = 12
    // the formula without its odd-even pairing term (which would make the drawn line zigzag). The formula is rough for
    // the lightest nuclei, so they are not drawn from it.
    nucCurve(A) { if (A <= 1) return 0; if (A === 4) return 7.074; const Z = this.nucZ(A), K = this.nucK, N = A - Z;
      return (K.aV * A - K.aS * A ** (2 / 3) - K.aC * Z * (Z - 1) / A ** (1 / 3) - K.aA * (N - Z) ** 2 / A) / A; },
    // The pushes and grips one proton feels in a nucleus of Z protons: pushed by every other proton, gripped by about
    // twelve touching neighbours at most (the drawn counts).
    nucPushes(Z) { return Math.max(0, Z - 1); },
    nucGrips(A) { return Math.min(12, Math.max(0, A - 1)); },
    // Uranium-236 split into two equal halves: the energy released (MeV) and the share of the mass it was.
    nucFissionQ() { return 2 * this.nucBind(118, 46) - this.nucBind(236, 92); },
    nucMassShare() { return this.nucFissionQ() / (236 * this.nucK.u); },
    // The electric push between two halves of charge Z at distance d fm (MeV). At the 18 fm drawn for the moment the
    // halves part, it matches the measured 168 MeV of the fragments' motion; 18 fm is chosen to match, not predicted.
    nucPush(Z, d) { return this.nucK.ke2 * Z * Z / d; },
    // A blast of kt kilotons: the mass that became energy (grams) and the uranium-235 that split (kilograms) at 200 MeV each.
    nucBombGrams(kt) { return kt * this.nucK.kt / this.nucK.c ** 2 * 1000; },
    nucBombKg(kt) { const K = this.nucK; return kt * K.kt / (200 * K.MeV) * 235 / K.NA / 1000; },
    // Splits after g generations when each split sets off m more (the chain tree's count).
    nucSplits(g, m = 2) { let total = 0, now = 1; for (let i = 0; i <= g; i++) { total += now; now *= m; } return total; },
    nucChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e;
      let peak = 4; for (let A = 4; A < 250; A++) if (this.nucPerNucleon(A) > this.nucPerNucleon(peak)) peak = A;
      const Q = this.nucFissionQ(), splits = this.nucBombKg(15) * 1000 / 235 * this.nucK.NA;
      return Object.entries({
        'Grip per nucleon peaks in the iron region, near 8.8 MeV': peak >= 50 && peak <= 65 && near(this.nucPerNucleon(peak), 8.8, .2),
        'Uranium is held less tightly per nucleon than iron, about 7.6 MeV': near(this.nucBind(236, 92) / 236, 7.6, .1) && this.nucBind(236, 92) / 236 < this.nucPerNucleon(peak) - 1,
        'Splitting uranium-236 in two releases close to 200 MeV': Q > 170 && Q < 220,
        'The pieces weigh about a thousandth less than the nucleus': this.nucMassShare() > .0007 && this.nucMassShare() < .0012,
        'The electric push between the halves at 18 fm gives most of it, about 168 MeV': near(this.nucPush(46, 18), 168, 10) && this.nucPush(46, 18) > Q * .7,
        'The drawn curve starts at zero for hydrogen, puts helium-4 at 7.07 MeV, and peaks between them and uranium': this.nucCurve(1) === 0 && near(this.nucCurve(4), 7.07, .01) && this.nucCurve(58) > this.nucCurve(12) && this.nucCurve(58) > this.nucCurve(236),
        'In uranium each proton is pushed by 91 others but gripped by at most 12 neighbours': this.nucPushes(92) === 91 && this.nucGrips(236) === 12,
        'Hiroshima, about 15 kilotons: less than a gram of mass, less than a kilogram of uranium split': this.nucBombGrams(15) < 1 && near(this.nucBombGrams(15), .7, .02) && this.nucBombKg(15) < 1,
        'That many splits takes about 80 doublings, within the hundred a microsecond allows': near(Math.log2(splits), 81, 1) && Math.log2(splits) < 100,
        'A chain of doublings counts 1, 3, 7, 15 splits after 0 to 3 generations; a reactor\'s one more each counts 1, 2, 3, 4': this.nucSplits(3) === 15 && this.nucSplits(1) === 3 && this.nucSplits(3, 1) === 4,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // Quantum gravity: the Planck length from gravity's strength, light's speed and quantum theory's constant; the
    // wavelength below which a probing wave's energy would make a black hole larger than itself; Hawking's temperature
    // for a black hole of mass M (kg); and the fractional difference between gravity's speed and light's that a delay of
    // dt seconds over D megaparsecs allows (GW170817: gamma rays 1.74 s after the waves, from at least 26 Mpc).
    qgK: { hbar: 1.054571817e-34, h: 6.62607015e-34, G: 6.6743e-11, c: 299792458, kB: 1.380649e-23, sun: 1.989e30, protonD: 1.68e-15, cmb: 2.725, mpc: 3.0857e22, e: 1.602176634e-19, me: 9.1093837e-31, ke: 8.9875517923e9 },
    qgPlanck() { const K = this.qgK; return Math.sqrt(K.hbar * K.G / K.c ** 3); },
    qgProbeLimit() { const K = this.qgK; return Math.sqrt(2 * K.G * K.h / K.c ** 3); },
    qgHawkingK(M) { const K = this.qgK; return K.hbar * K.c ** 3 / (8 * Math.PI * K.G * M * K.kB); },
    // How many times stronger two electrons' electric push is than their gravitational pull (it does not depend on distance).
    qgForceRatio() { const K = this.qgK; return K.ke * K.e ** 2 / (K.G * K.me ** 2); },
    qgSpeedBound(dt, D) { const K = this.qgK; return K.c * dt / (D * K.mpc); },
    qgChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, lp = this.qgPlanck();
      return Object.entries({
        'The Planck length is about 1.616 × 10⁻³⁵ m': near(lp / 1.616255e-35, 1, .001),
        'It is about a hundred billion billion times smaller than a proton': lp / this.qgK.protonD > .7e-20 && lp / this.qgK.protonD < 1.4e-20,
        'A wave short enough to see detail near 3.5 Planck lengths carries energy enough to make a black hole that size': (() => { const K = this.qgK, L = this.qgProbeLimit(), rs = 2 * K.G * (K.h * K.c / L) / K.c ** 4; return near(rs / L, 1, .001) && near(L / lp, 3.545, .01); })(),
        'A black hole of the Sun\'s mass would glow at about 60 billionths of a degree, far colder than the sky': near(this.qgHawkingK(this.qgK.sun) / 6.17e-8, 1, .02) && this.qgHawkingK(this.qgK.sun) < this.qgK.cmb,
        'Between two electrons the electric push beats gravity by a 43-digit factor (about 4.2 × 10⁴²)': this.qgForceRatio() >= 1e42 && this.qgForceRatio() < 1e43 && near(this.qgForceRatio() / 4.17e42, 1, .01),
        'Gravitational waves travel at light\'s speed to within a few parts in a thousand million million': near(this.qgSpeedBound(1.74, 26) / 6.5e-16, 1, .03) && Math.abs(this.qgSpeedBound(1.74 - 10, 26)) < 4e-15,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // The tomato's first step: how strongly each kind of cone cell answers light of a given wavelength (nm), as a bell
    // curve around its peak (short 420, medium 534, long 564 nm), the measurable part of seeing red.
    mindCone(nm, peak) { return Math.exp(-(((nm - peak) / 60) ** 2)); },
    mindK: { mary: 1982, hard: 1995, test: { iit: [2, 3], gnwt: [0, 3], year: 2025 } },
    // Quarks: the charges of up (+2/3) and down (-1/3) quarks, adding to a proton's +1 and a neutron's 0; the energy (GeV)
    // stored in the gluon tube between a quark and an antiquark r femtometres apart, from the Cornell potential with a
    // string tension of 0.18 GeV squared and a short-range coupling of 0.3; the pull of that tube (its slope) and the
    // steady far-off pull in tonnes-force; and the share of a proton's mass that is its three quarks' own mass
    // (current masses up 2.16, down 4.70 MeV; proton 938.27 MeV).
    quarkK: { sigma: .18, hbarc: .19733, alpha: .3, up: 2.16, down: 4.70, proton: 938.272, GeVfmN: 1.602176634e5, g: 9.80665 },
    quarkCharge(list) { return [...list].reduce((s, q) => s + (q === 'u' ? 2 / 3 : q === 'd' ? -1 / 3 : 0), 0); },
    quarkStringGeV(r) { const K = this.quarkK; return K.sigma / K.hbarc * r - 4 / 3 * K.alpha * K.hbarc / Math.max(r, .02); },
    quarkPull(r) { const K = this.quarkK; return K.sigma / K.hbarc + 4 / 3 * K.alpha * K.hbarc / Math.max(r, .02) ** 2; },
    // The strong force's coupling strength at a distance r (fm): one-loop running with three light quarks and a QCD
    // scale of 0.21 GeV; small up close (asymptotic freedom), climbing steeply toward a femtometre.
    quarkCoupling(r) { const Q = this.quarkK.hbarc / r, L = .21; return 12 * Math.PI / (27 * Math.log(Q * Q / (L * L))); },
    quarkTensionTonnes() { const K = this.quarkK; return K.sigma / K.hbarc * K.GeVfmN / K.g / 1000; },
    quarkMassShare() { const K = this.quarkK; return (2 * K.up + K.down) / K.proton; },
    learnData() { const pts = []; for (let k = 0; k < 28; k++) { const s1 = Math.sin(k * 12.9898 + 1.3) * 43758.5453, s2 = Math.sin(k * 78.233 + 4.1) * 43758.5453;
        const x = .06 + .88 * (s1 - Math.floor(s1)), y = .06 + .88 * (s2 - Math.floor(s2)), m = x * .8 + y * 1.25 - 1; pts.push({ x, y, junk: Math.abs(m) < .07 ? k % 2 === 0 : m > 0 }); } return pts; },
    learnScore(w1, w2, p) { return 5 * (w1 * p.x + w2 * p.y - 1); },
    learnProb(w1, w2, p) { return 1 / (1 + Math.exp(-this.learnScore(w1, w2, p))); },
    learnError(w1, w2) { const d = this.learnData(); let e = 0; for (const p of d) { const q = Math.min(1 - 1e-9, Math.max(1e-9, this.learnProb(w1, w2, p))); e -= p.junk ? Math.log(q) : Math.log(1 - q); } return e / d.length; },
    learnGrad(w1, w2) { const d = this.learnData(); let g1 = 0, g2 = 0; for (const p of d) { const r = this.learnProb(w1, w2, p) - (p.junk ? 1 : 0); g1 += 5 * r * p.x; g2 += 5 * r * p.y; } return [g1 / d.length, g2 / d.length]; },
    learnPath(w1, w2, rate, steps) { const out = [[w1, w2]]; for (let i = 0; i < steps; i++) { const [g1, g2] = this.learnGrad(w1, w2); w1 -= rate * g1; w2 -= rate * g2; out.push([w1, w2]); } return out; },
    learnRight(w1, w2) { const d = this.learnData(); return d.filter(p => (this.learnScore(w1, w2, p) > 0) === p.junk).length / d.length; },
    learnValley(x, rate, steps) { const out = [x]; for (let i = 0; i < steps; i++) { x -= rate * 2 * x; out.push(x); } return out; },

    learnChecks() {
      const path = this.learnPath(2.2, .2, .5, 40), end = path.at(-1), h = 1e-5, g = this.learnGrad(1, 1.2), v = (r, n) => this.learnValley(1, r, n);
      let down = true; for (let i = 1; i < path.length; i++) if (this.learnError(...path[i]) > this.learnError(...path[i - 1]) + 1e-12) down = false;
      let best = [Infinity, 0, 0]; for (let a = 0; a <= 2.6; a += .02) for (let b = 0; b <= 2.6; b += .02) { const e = this.learnError(a, b); if (e < best[0]) best = [e, a, b]; }
      return Object.entries({
        'The slope worked out by formula matches the slope found by nudging each knob a little': Math.abs(g[0] - (this.learnError(1 + h, 1.2) - this.learnError(1 - h, 1.2)) / (2 * h)) < 1e-6 && Math.abs(g[1] - (this.learnError(1, 1.2 + h) - this.learnError(1, 1.2 - h)) / (2 * h)) < 1e-6,
        'Every downhill step at a step size of 0.5 lowers the error': down,
        'Forty steps take the sorter from about 68% right to about 93% right, two borderline emails still misread': Math.abs(this.learnRight(2.2, .2) - 19 / 28) < 1e-9 && Math.abs(this.learnRight(...end) - 26 / 28) < 1e-9,
        'The walk ends at the bottom of the valley found by searching the whole map': Math.hypot(end[0] - best[1], end[1] - best[2]) < .06 && this.learnError(...end) - best[0] < 1e-3,
        'In a bowl, a step a little under twice the ideal size bounces from side to side, a tiny one creeps, a middling one settles': v(.95, 3)[1] < 0 && v(.95, 3)[2] > 0 && Math.abs(v(.95, 24).at(-1)) > .05 && v(.01, 24).at(-1) > .6 && Math.abs(v(.3, 24).at(-1)) < 1e-3,
        'A step of exactly twice the ideal size, as drawn, bounces from wall to wall for ever': v(1, 24).every((x, i) => Math.abs(x - (i % 2 ? -1 : 1)) < 1e-12),
        'A step more than twice the ideal size makes each bounce bigger, so learning blows up': Math.abs(v(1.1, 10).at(-1)) > 1,
      }).map(([name, pass]) => ({ name, pass }));
    },
    mgK: { h: 4.135667696e-15, glue: 1700, proton: 938.272, hbarc: 197.327, pion: 139.57 },
    mgPhotonEV(f) { return this.mgK.h * f; },
    // The lowest n allowed energies up to top (MeV): light's run evenly down toward zero, glue's start at the lightest glueball.
    mgLadder(kind, n, top) { const lo = kind === 'glue' ? this.mgK.glue : 0, out = []; for (let i = 1; i <= n; i++) out.push(lo + (top - lo) * (kind === 'glue' ? (i - 1) : i) / n); return out; },
    mgRangeFm(massMeV) { return massMeV > 0 ? this.mgK.hbarc / massMeV : Infinity; },
    // Measuring consciousness by a knock (kind pci). A toy cortex of 48 patches seen from the side (u across from the
    // front, v down from the top) answers one magnetic knock, sampled every 7.5 ms for 300 ms; a patch is "on" where its
    // answer passes a threshold. The index reads the on/off grid moment by moment and counts how many new pieces it
    // takes to rebuild it (Lempel and Ziv, 1976), scaled so plain patterns score near 0 and noise about 1, as in Casali
    // et al. (2013). Measured values (Casarotto et al. 2016, Table 1) are kept in pciBench and pciPatients.
    pciK: { n: 48, bins: 40, ms: 300, cut: 0.31, knock: 0 },
    pciNodes() {
      const out = [];
      for (let k = 0; k < this.pciK.n; k++) {
        const row = Math.floor(k / 8), col = k % 8, j = Math.sin(k * 12.9898) * 43758.5453, jx = j - Math.floor(j), jy = (j * 7.13) % 1;
        out.push({ u: .1 + col * .115 + (jx - .5) * .05 + (row % 2) * .03, v: .14 + row * .12 + (jy - .5) * .04, area: Math.floor(col / 2) + 4 * Math.floor(row / 3) });
      }
      return out;
    },
    // How strongly patch i answers at time ms after the knock (signed). Awake or dreaming: the answer reaches each area
    // in turn and every area rings at its own pace; deep sleep: a strong answer near the knock that dies on the spot;
    // xenon: one big slow wave, nearly the same everywhere.
    pciAnswer(state, i, ms) {
      const N = this.pciNodes(), a = N[i], s = N[this.pciK.knock], d = Math.hypot(a.u - s.u, a.v - s.v), tau = 2 * Math.PI;
      if (state === 'sleep') { const amp = Math.exp(-(d * d) / (2 * .2 * .2)), x = ms - 3; return x < 0 || x > 200 ? 0 : amp * 1.8 * Math.sin(tau * x / 200); }
      if (state === 'xenon') { const x = ms - 10 - d * 20; return x < 0 || x > 220 ? 0 : 1.2 * Math.sin(Math.PI * x / 220); }
      const C = N.filter(b => b.area === a.area), cu = C.reduce((q, b) => q + b.u, 0) / C.length, cv = C.reduce((q, b) => q + b.v, 0) / C.length;
      const delay = Math.hypot(cu - s.u, cv - s.v) * 260 + (d < .05 ? 0 : 6 * (i % 3)), x = ms - delay; if (x < 0) return 0;
      const f = 4 + 1.5 * (a.area % 4) + Math.floor(a.area / 4), ph = a.area * 1.7 + i * .05;
      return (state === 'dream' ? .85 : 1) * Math.exp(-x / 140) * Math.sin(tau * f * x / 1000 + ph);
    },
    pciRaster(state) {
      const { n, bins, ms } = this.pciK, out = [];
      for (let i = 0; i < n; i++) { const row = []; for (let b = 0; b < bins; b++) row.push(Math.abs(this.pciAnswer(state, i, (b + .5) * ms / bins)) > .35 ? 1 : 0); out.push(row); }
      return out;
    },
    // The raster read moment by moment: every patch at the first moment, then every patch at the next.
    pciString(state) { const R = this.pciRaster(state), s = []; for (let b = 0; b < this.pciK.bins; b++) for (const row of R) s.push(row[b]); return s; },
    // Lempel-Ziv (1976) phrase count, as computed by Kaspar and Schuster (1987): the number of new pieces a reader
    // must store to rebuild the sequence, copying everything else from what came before.
    pciLZ(s) {
      const n = s.length; if (n < 2) return n; let c = 1, l = 1, i = 0, k = 1, kmax = 1;
      for (;;) {
        if (s[i + k - 1] === s[l + k - 1]) { k++; if (l + k > n) { c++; break; } }
        else { if (k > kmax) kmax = k; i++; if (i === l) { c++; l += kmax; if (l + 1 > n) break; i = 0; k = 1; kmax = 1; } else k = 1; }
      }
      return c;
    },
    // The phrase count scaled by what a random string of the same length and share of "on" cells would give.
    pciScore(s) {
      const L = s.length, p = s.reduce((a, b) => a + b, 0) / L; if (p === 0 || p === 1) return 0;
      const H = -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
      return this.pciLZ(s) * Math.log2(L) / (L * H);
    },
    pciIndex(state) { return this.pciScore(this.pciString(state)); },
    // Casarotto et al. (2016), Table 1: each person's highest score, by condition: [name, measurements, median, min,
    // max, reported an experience]. 200 measurements of 150 people.
    pciBench: [['deep sleep', 18, .25, .15, .31, 0], ['midazolam', 6, .30, .23, .31, 0], ['xenon', 6, .23, .11, .31, 0], ['propofol', 6, .26, .23, .31, 0],
      ['dreaming', 8, .48, .36, .56, 1], ['ketamine', 6, .43, .36, .52, 1], ['awake', 102, .53, .39, .70, 1], ['locked-in', 5, .47, .44, .60, 1],
      ['subcortical stroke', 16, .52, .36, .61, 1], ['cortical stroke', 18, .46, .34, .57, 1], ['recovered from coma', 9, .52, .39, .61, 1]],
    // The 43 patients judged unaware (vegetative state): no response at all, a simple echo, or a rich one; and how many
    // of the rich ones showed signs of awareness six months later (one unknown).
    pciPatients: { none: 13, simple: 21, rich: 9, richLater: 6 },
    // A measurement's place in its group: the j-th of n spread from the group's lowest through its median to its highest.
    pciSpread(min, med, max, j, n) { const q = n > 1 ? j / (n - 1) : .5; return q < .5 ? min + (med - min) * q * 2 : med + (max - med) * (q - .5) * 2; },
    pciChecks() {
      const K = this.pciK, aw = this.pciIndex('awake'), dr = this.pciIndex('dream'), sl = this.pciIndex('sleep'), xe = this.pciIndex('xenon');
      const rowsOn = s => this.pciRaster(s).filter(r => r.some(x => x)).length, B = this.pciBench, P = this.pciPatients;
      const rnd = []; let seed = 7; for (let i = 0; i < 1920; i++) { seed = (seed * 16807) % 2147483647; rnd.push(seed % 2); }
      return Object.entries({
        'The awake and dreaming echoes score above the 0.31 line; deep sleep\'s and xenon\'s score below it': aw > K.cut && dr > K.cut && sl < K.cut && xe < K.cut,
        'Awake, the echo reaches every patch; in deep sleep it stays within a few patches of the knock': rowsOn('awake') === K.n && rowsOn('sleep') <= 12,
        'Under xenon every patch answers, yet its echo scores lowest of all': rowsOn('xenon') === K.n && xe < sl && xe < aw,
        'The toy\'s scores sit inside the measured ranges: awake 0.39 to 0.70, deep sleep and xenon 0.11 to 0.31': aw >= .39 && aw <= .70 && sl >= .11 && sl <= .31 && xe >= .11 && xe <= .31,
        'Phrase counts: a blank string 2, a repeating one 3, Kaspar and Schuster\'s example 6, and a random string scores about 1': this.pciLZ([0, 0, 0, 0, 0, 0, 0, 0]) === 2 && this.pciLZ([0, 1, 0, 1, 0, 1, 0, 1]) === 3 && this.pciLZ('0001101001000101'.split('').map(Number)) === 6 && Math.abs(this.pciScore(rnd) - 1) < .1,
        'The awake echo barely shrinks next to the deep-sleep one: it needs more new pieces': this.pciLZ(this.pciString('awake')) > this.pciLZ(this.pciString('sleep')),
        'Benchmark: 200 measurements; every one with no report at or below 0.31, every one with a report above it': B.reduce((a, g) => a + g[1], 0) === 200 && B.every(g => g[5] ? g[3] > K.cut : g[4] <= K.cut),
        'The 43 patients judged unaware: 13 with no response, 21 simple, 9 rich, 6 of them later showing awareness': P.none + P.simple + P.rich === 43 && P.rich === 9 && P.richLater <= P.rich,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // How fast a field hears the news (kind fieldnews). A charge's field lines drawn the textbook way: each line leaves
    // the charge at a fixed angle, and every point on it travels straight out at the speed of light from where the charge
    // was when that point set off. A charge that jumps and stops leaves lines pointing at its new place inside a circle
    // growing at light speed, at its old place outside, and a kink joining them at the circle; shaken, it sends out kinks
    // one after another, a wave. A slow-motion construction (speeds well below light's) that puts the old lines, the new
    // lines and the join in the right places.
    fnK: { c: 299792458, mu0: 1.25663706212e-6, eps0: 8.8541878128e-12, moonM: 384400e3, sunM: 1.495978707e11, gwLy: 130e6, gwGap: 1.7, year: 3.15576e7 },
    fnLightFromConstants() { return 1 / Math.sqrt(this.fnK.mu0 * this.fnK.eps0); },
    fnDelay(m) { return m / this.fnK.c; },
    // Where the charge is at time tau for a motion: 'still', 'jump' (a distance d over time T from tau 0, then stops) or
    // 'wiggle' (back and forth with amplitude d and period T from tau 0). Units are the picture's own.
    fnPos(motion, tau) {
      const { kind, d = 1, T = 1 } = motion;
      if (tau <= 0 || kind === 'still') return [0, 0];
      if (kind === 'jump') { const u = Math.min(1, tau / T); return [d * u * u * (3 - 2 * u), 0]; }
      return [d * Math.sin(2 * Math.PI * tau / T), 0];
    },
    // One field line at angle th, seen at time t: points set off at times tau from t - R/c to t, each now c(t - tau) out
    // from where the charge was at tau.
    fnLine(motion, th, t, R, c, n = 120) {
      const out = [];
      for (let k = 0; k <= n; k++) { const age = R / c * (1 - k / n), tau = t - age, [x, y] = this.fnPos(motion, tau); out.push([x + c * age * Math.cos(th), y + c * age * Math.sin(th)]); }
      return out;
    },
    fieldNewsChecks() {
      const K = this.fnK, near = (a, b, e) => Math.abs(a - b) <= e, jump = { kind: 'jump', d: 1, T: .5 }, c = 2, t = 3, R = 10;
      const line = this.fnLine(jump, Math.PI / 3, t, R, c, 400);
      const dirFrom = ([x, y], o) => Math.atan2(y - o[1], x - o[0]);
      const outside = line.filter(([x, y]) => Math.hypot(x, y) > c * t + .05), inside = line.filter(([x, y]) => Math.hypot(x - 1, y) < c * (t - jump.T) - 1.05 && Math.hypot(x - 1, y) > .01);
      return Object.entries({
        'Light\'s speed comes out of two lab constants of electricity and magnetism: 1/sqrt(mu0 eps0) is 299,792,458 m/s': near(this.fnLightFromConstants(), K.c, 1),
        'Across a 10 m room the news takes about 33 billionths of a second': near(this.fnDelay(10) * 1e9, 33.4, .1),
        'Light to the Moon and back takes about 2.5 seconds; from the Sun about 8.3 minutes': near(2 * this.fnDelay(K.moonM), 2.56, .02) && near(this.fnDelay(K.sunM) / 60, 8.32, .02),
        'Gravity and light 1.7 s apart after 130 million years: even if all of it were the trip, their speeds differ by under a few parts in a million billion': K.gwGap / (K.gwLy * K.year) < 3e-15,
        'Outside the circle the news has reached, a jumped charge\'s lines still point at its old place': outside.length > 10 && outside.every(p => near(dirFrom(p, [0, 0]), Math.PI / 3, 1e-9)),
        'Well inside it, they point at the new place': inside.length > 10 && inside.every(p => near(dirFrom(p, [1, 0]), Math.PI / 3, 1e-9)),
        'Each line is unbroken: neighbouring points stay close, even across the kink': line.every((p, i) => i === 0 || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) < .1),
        'A shaken charge sends out one kink per shake, a wavelength apart: c times the period': (() => { const w = { kind: 'wiggle', d: .3, T: 1 }, L = this.fnLine(w, Math.PI / 2, 6, 10, c, 600); const xs = L.map(p => p[0]); let cross = 0; for (let i = 1; i < xs.length; i++) if ((xs[i - 1] < 0) !== (xs[i] < 0)) cross++; return cross >= 9 && cross <= 13; })(),
      }).map(([name, pass]) => ({ name, pass }));
    },
    // The colder spoon (kind heat). Skin, pine and steel as materials with a thermal conductivity k (W/m/K) and a
    // heat capacity per volume rc (J/m^3/K); their effusivity sqrt(k*rc) sets how fast each takes up heat. A fingertip
    // (skin, 33 C) touching a spoon (room, 20 C) is a row of cells 0.25 mm wide, insulated at both ends, stepped by the
    // explicit heat equation; tables are cached by their settings so every lookup is deterministic.
    htK: { skin: 33, room: 20, sun: 50, mat: { skin: { k: .37, rc: 3.6e6 }, pine: { k: .15, rc: 1.0e6 }, steel: { k: 14, rc: 3.8e6 } }, dx: 2.5e-4, finger: 5e-3, spoon: 2e-2 },
    htCache: {},
    htEff(m) { const M = this.htK.mat[m]; return Math.sqrt(M.k * M.rc); },
    // Two bodies brought into contact settle at once, at the touching surface, to the effusivity-weighted mean.
    htContact(T1, m1, T2, m2) { const e1 = this.htEff(m1), e2 = this.htEff(m2); return (e1 * T1 + e2 * T2) / (e1 + e2); },
    htRod(spoon, Ts, T) {
      const key = [spoon, Ts, T].join(':'); if (this.htCache[key]) return this.htCache[key];
      const K = this.htK, dx = K.dx, nf = Math.round(K.finger / dx), ns = Math.round(K.spoon / dx), n = nf + ns;
      const k = [], rc = [];for (let i = 0; i < n; i++) { const M = K.mat[i < nf ? 'skin' : spoon]; k.push(M.k); rc.push(M.rc); }
      // the conductance between neighbouring cells: the two half-cells in series
      const g = []; for (let i = 0; i < n - 1; i++) g.push(1 / (dx / 2 / k[i] + dx / 2 / k[i + 1]));
      let dt = Infinity; for (let i = 0; i < n; i++) dt = Math.min(dt, .4 * rc[i] * dx / ((i ? g[i - 1] : 0) + (i < n - 1 ? g[i] : 0) || 1));
      const every = .05, steps = Math.ceil(every / dt), h = every / steps; let u = []; for (let i = 0; i < n; i++) u.push(i < nf ? K.skin : Ts);
      const out = [{ t: 0, u: u.slice(), drawn: 0 }]; let drawn = 0;
      for (let s = 1; s * every <= T + 1e-9; s++) {
        for (let q = 0; q < steps; q++) {
          const f = []; for (let i = 0; i < n - 1; i++) f.push(g[i] * (u[i] - u[i + 1]));
          drawn += f[nf - 1] * h;
          const v = u.slice(); for (let i = 0; i < n; i++) v[i] += h * ((i ? f[i - 1] : 0) - (i < n - 1 ? f[i] : 0)) / (rc[i] * dx);
          u = v;
        }
        out.push({ t: s * every, u: u.slice(), drawn });
      }
      out.nf = nf; out.n = n; return (this.htCache[key] = out);
    },
    // The touching surface's temperature: the two touching cells weighted by their half-cell conductances.
    htFace(s, nf, m) { const a = this.htK.mat.skin.k, b = this.htK.mat[m].k; return (a * s.u[nf - 1] + b * s.u[nf]) / (a + b); },
    htAt(tab, t) { return tab[Math.max(0, Math.min(tab.length - 1, Math.round(t / .05)))]; },
    // The energy (J per m^2 of contact) held in the row, counting each cell's heat capacity.
    htHeld(tab, s, spoon) { const K = this.htK; return s.u.reduce((a, T, i) => a + T * (i < tab.nf ? K.mat.skin.rc : K.mat[spoon].rc) * K.dx, 0); },
    htChecks() {
      const K = this.htK, near = (a, b, e) => Math.abs(a - b) <= e;
      const st = this.htRod('steel', K.room, 8), pi = this.htRod('pine', K.room, 8), sun = this.htRod('steel', K.sun, 3), sunP = this.htRod('pine', K.sun, 3);
      const face = (s, m) => this.htFace(s, st.nf, m), cS = this.htContact(K.skin, 'skin', K.room, 'steel'), cP = this.htContact(K.skin, 'skin', K.room, 'pine');
      return Object.entries({
        'Touching steel, the skin surface drops nearly to room temperature; touching pine it stays near hand warmth': cS < 22.5 && cP > 28,
        'The simulated touching surface settles at the contact temperature the effusivities give': near(face(this.htAt(st, 1), 'steel'), cS, .3) && near(face(this.htAt(pi, 1), 'pine'), cP, .3),
        'Heat runs only from hot to cold: no cell ever gets hotter than the finger or colder than the spoon': [st, pi].every(tab => tab.every(s => s.u.every(T => T <= K.skin + 1e-9 && T >= K.room - 1e-9))),
        'No heat is made or lost: the row holds the same energy all through': [['steel', st], ['pine', pi]].every(([m, tab]) => near(this.htHeld(tab, tab.at(-1), m), this.htHeld(tab, tab[0], m), 1e-6 * this.htHeld(tab, tab[0], m))),
        'In the first second steel draws over three times as much heat from the finger as pine': this.htAt(st, 1).drawn > 3 * this.htAt(pi, 1).drawn && this.htAt(pi, 1).drawn > 0,
        'With both spoons heated alike the flow reverses, and steel pours heat into the finger faster than pine': this.htAt(sun, 1).drawn < 0 && this.htAt(sunP, 1).drawn < 0 && -this.htAt(sun, 1).drawn > -3 * this.htAt(sunP, 1).drawn,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // The ball that stops at your nose (kind energy). A ball on a rope of length L (metres) swings under gravity g;
    // its energy per kilogram is the height energy g*y (y above the lowest point) plus the motion energy v^2/2. A peg
    // a share `peg` of the rope below the pivot catches the rope on the right, so there the ball swings round the peg
    // on the shorter rope, keeping its energy as it changes circles. A damping rate k (per second) slows the ball by a
    // force k*v per kilogram, whose work k*v^2 goes into heat. Swings are stepped with RK4 at 1/240 s from rest, so
    // every lookup is deterministic; tables are cached by their settings.
    enK: { g: 9.81, L: 4, th0: .5, peg: .55, damp: .06, dt: 1 / 240 },
    enCache: {},
    enSwing(th0, T, k = 0, peg = 0) {
      const key = ['swing', th0, T, k, peg].join(':'); if (this.enCache[key]) return this.enCache[key];
      const { g, L, dt } = this.enK, p = peg * L, out = [];
      let a = -Math.abs(th0), w = 0, R = L, side = 'rope', heat = 0;
      const acc = (a, w) => -(g / R) * Math.sin(a) - k * w;
      const put = t => { const cy = side === 'peg' ? L - p : L, x = R * Math.sin(a), y = cy - R * Math.cos(a), v2 = R * R * w * w;
        out.push({ t, x, y, v2, heat, side, a }); };
      put(0);
      for (let n = 1; n * dt <= T + 1e-9; n++) {
        const a0 = a, w0 = w, h = dt;
        const k1a = w0, k1w = acc(a0, w0), k2a = w0 + h / 2 * k1w, k2w = acc(a0 + h / 2 * k1a, w0 + h / 2 * k1w),
          k3a = w0 + h / 2 * k2w, k3w = acc(a0 + h / 2 * k2a, w0 + h / 2 * k2w), k4a = w0 + h * k3w, k4w = acc(a0 + h * k3a, w0 + h * k3w);
        a = a0 + h / 6 * (k1a + 2 * k2a + 2 * k3a + k4a); w = w0 + h / 6 * (k1w + 2 * k2w + 2 * k3w + k4w);
        const v0 = R * w0, v1 = R * w; heat += k * h * (v0 * v0 + v1 * v1) / 2;
        if (p > 0 && (side === 'rope' && a > 0 || side === 'peg' && a < 0)) {
          // Crossing the bottom: the rope meets or leaves the peg. The distance past the bottom along the path is kept,
          // and the speed is set so no energy is made or lost in the swap.
          const y0 = R * (1 - Math.cos(a)), v0 = R * w, s = R * a;
          R = side === 'rope' ? L - p : L; side = side === 'rope' ? 'peg' : 'rope';
          a = s / R; const y1 = R * (1 - Math.cos(a)), v1 = Math.sign(v0) * Math.sqrt(Math.max(0, v0 * v0 + 2 * g * (y0 - y1)));
          w = v1 / R;
        }
        put(n * dt);
      }
      return (this.enCache[key] = out);
    },
    enAt(table, t) { const i = Math.max(0, Math.min(table.length - 1, Math.round(t / this.enK.dt))); return table[i]; },
    enEnergy(s) { return this.enK.g * s.y + s.v2 / 2; },
    // The highest points a swing reaches, one per turn (where the ball momentarily stops).
    enTurns(table) { const out = []; for (let i = 1; i < table.length - 1; i++) if (table[i].v2 <= table[i - 1].v2 && table[i].v2 < table[i + 1].v2 && table[i].y > 1e-6) out.push(table[i]); return out; },
    // A bead sliding without friction on a smooth track y = f(x) (metres), let go at x0: x'' = -f'(g + f'' x'^2) / (1 + f'^2).
    enTracks: { left: .3, steep: 1.1, gentle: .14, curved: [.04, .16] },
    enShape(name) {
      const T = this.enTracks, L = T.left;
      if (name === 'curved') { const [q, a] = T.curved; return { f: x => x < 0 ? L * x * x : a * x * x + q * x ** 4, fp: x => x < 0 ? 2 * L * x : 2 * a * x + 4 * q * x ** 3, fpp: x => x < 0 ? 2 * L : 2 * a + 12 * q * x * x }; }
      const R = T[name] ?? L; return { f: x => (x < 0 ? L : R) * x * x, fp: x => 2 * (x < 0 ? L : R) * x, fpp: x => 2 * (x < 0 ? L : R) };
    },
    enTrack(name, x0, T) {
      const key = ['track', name, x0, T].join(':'); if (this.enCache[key]) return this.enCache[key];
      const { g, dt } = this.enK, S = this.enShape(name), out = [];
      const acc = (x, v) => -S.fp(x) * (g + S.fpp(x) * v * v) / (1 + S.fp(x) ** 2);
      let x = x0, v = 0; out.push({ t: 0, x, y: S.f(x), v2: 0 });
      for (let n = 1; n * dt <= T + 1e-9; n++) {
        const h = dt, k1x = v, k1v = acc(x, v), k2x = v + h / 2 * k1v, k2v = acc(x + h / 2 * k1x, v + h / 2 * k1v),
          k3x = v + h / 2 * k2v, k3v = acc(x + h / 2 * k2x, v + h / 2 * k2v), k4x = v + h * k3v, k4v = acc(x + h * k3x, v + h * k3v);
        x += h / 6 * (k1x + 2 * k2x + 2 * k3x + k4x); v += h / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
        out.push({ t: n * dt, x, y: S.f(x), v2: v * v * (1 + S.fp(x) ** 2) });
      }
      return (this.enCache[key] = out);
    },
    // Joule's barrel: a weight of m kg falling h metres warms M kg of water (4186 J per kg per degree) by m g h / (M c).
    enJoule(m, h, M) { return m * this.enK.g * h / (M * 4186); },
    enMotion(v) { return v * v / 2; },
    enChecks() {
      const K = this.enK, near = (a, b, e) => Math.abs(a - b) <= e;
      const free = this.enSwing(K.th0, 12), top = K.L * (1 - Math.cos(K.th0)), E0 = K.g * top;
      const turns = this.enTurns(free), pegged = this.enTurns(this.enSwing(K.th0, 12, 0, K.peg)), damped = this.enSwing(K.th0, 30, K.damp);
      const runs = ['steep', 'gentle', 'curved'].map(n => { const tab = this.enTrack(n, -2, 6); return Math.max(...tab.filter(s => s.x > 0).map(s => s.y)); }), y0 = this.enShape('steep').f(-2);
      const dTurns = this.enTurns(damped);
      return Object.entries({
        'Let go with no push, the swing climbs back to its starting height and no higher': turns.length > 3 && turns.every(s => near(s.y, top, 1e-6 * K.L)),
        'Height energy plus motion energy stays the same all through a free swing': free.every(s => near(this.enEnergy(s), E0, 1e-6 * E0)),
        'With a peg catching the rope, the ball still rises to its starting height': pegged.some(s => s.side === 'peg') && pegged.every(s => near(s.y, top, 1e-5 * K.L)),
        'The peg makes the swing tighter: on that side the ball turns through a larger angle': pegged.some(s => s.side === 'peg' && s.a > K.th0 * 1.2),
        'On steep, gentle and curved ramps alike, a ball let go at one height rises to that same height': runs.every(y => near(y, y0, 1e-3 * y0)),
        'A swing that loses energy turns lower each time, and the energy lost equals the heat made': dTurns.length > 4 && dTurns.every((s, i) => i === 0 || s.y < dTurns[i - 1].y) && damped.every(s => near(this.enEnergy(s) + s.heat, E0, 1e-5 * E0)),
        'Twice the drop warms Joule\'s water twice as much': near(this.enJoule(13, 2, 6), 2 * this.enJoule(13, 1, 6), 1e-15) && this.enJoule(13, 1, 6) > 0,
        'Twice the speed holds four times the motion energy': near(this.enMotion(2) / this.enMotion(1), 4, 1e-12),
      }).map(([name, pass]) => ({ name, pass }));
    },
    // The cat that turns on nothing (kind cat): the cat as two halves on one spine, front and back, each with a moment
    // of inertia that is small with its legs tucked and large with them stretched (1 and 9 here). Twisting one half
    // against the other by R degrees keeps the total spin zero, If dF + Ib dB = 0, so the tucked half turns R Ib/(If+Ib)
    // and the stretched one R If/(If+Ib) the other way. Angles are the halves' roll from upright (0) to upside down (180).
    ctK: { tucked: 1, stretched: 9, twist: 100 },
    ctTwist(If, Ib, R) { return { front: R * Ib / (If + Ib), back: -R * If / (If + Ib) }; },
    // The moves that bring both halves from upside down (180) to upright (0): tuck front and twist, swap and twist back,
    // repeating, the last pair shortened to land exactly on 0. Each move lists its tucks and the halves' angles after it.
    ctMoves(start = 180) { const K = this.ctK, out = []; let f = start, b = start;
      while (f > 1e-9 || b > 1e-9) { const per = K.twist * (K.stretched - K.tucked) / (K.stretched + K.tucked), R = Math.min(K.twist, K.twist * f / per);
        const one = this.ctTwist(K.tucked, K.stretched, -R); f += one.front; b += one.back; out.push({ tuck: 'front', f, b });
        const two = this.ctTwist(K.stretched, K.tucked, R); f += two.front; b += two.back; out.push({ tuck: 'back', f, b });
        if (out.length > 20) break; }
      return out; },
    // The halves' angles at a fraction u (0 to 1) through the whole set of moves, each move eased.
    ctAt(u, start = 180) { const M = this.ctMoves(start), n = M.length, x = Math.max(0, Math.min(1, u)) * n, i = Math.min(n - 1, Math.floor(x)), k = x - i, e = k * k * (3 - 2 * k);
      const p0 = i ? M[i - 1] : { f: start, b: start }, p1 = M[i]; return { f: p0.f + (p1.f - p0.f) * e, b: p0.b + (p1.b - p0.b) * e, tuck: p1.tuck }; },
    ctChecks() {
      const K = this.ctK, one = this.ctTwist(K.tucked, K.stretched, K.twist), two = this.ctTwist(K.stretched, K.tucked, -K.twist), M = this.ctMoves();
      const spin = (If, Ib, d) => If * d.front + Ib * d.back;
      return Object.entries({
        'Front tucked, back stretched: a 100-degree twist turns the front 90 degrees and the back only 10 the other way': Math.abs(one.front - 90) < 1e-9 && Math.abs(one.back + 10) < 1e-9,
        'In each twist the two halves\' spins cancel: the total stays zero': Math.abs(spin(K.tucked, K.stretched, one)) < 1e-9 && Math.abs(spin(K.stretched, K.tucked, two)) < 1e-9,
        'After swapping and twisting back, both halves have turned the same way, by 80 degrees': Math.abs(one.front + two.front - 80) < 1e-9 && Math.abs(one.back + two.back - 80) < 1e-9,
        'Repeating the two moves brings both halves from upside down to upright, with the twist between them never over 100 degrees': Math.abs(M.at(-1).f) < 1e-6 && Math.abs(M.at(-1).b) < 1e-6 && M.every(m => Math.abs(m.f - m.b) <= K.twist + 1e-9) && M.length === 6,
        'Without tucking, the same two moves leave the cat where it began: shape is what turns it': (() => { const a = this.ctTwist(5, 5, K.twist), b = this.ctTwist(5, 5, -K.twist); return Math.abs(a.front + b.front) < 1e-12 && Math.abs(a.back + b.back) < 1e-12; })(),
        'In the model, the same spin turns a tucked half nine times faster than a stretched one': Math.abs((1 / K.tucked) / (1 / K.stretched) - 9) < 1e-12,
        'On a swivel chair, with both halves alike, twisting the shoulders one way turns the hips the same amount the other way': (() => { const c = this.ctTwist(1, 1, 60); return Math.abs(c.front - 30) < 1e-12 && Math.abs(c.back + 30) < 1e-12 && Math.abs(c.front - c.back - 60) < 1e-12; })(),
      }).map(([name, pass]) => ({ name, pass }));
    },
    // One photon, two slits (kind duality): light through two slits a distance d apart, each of width a, onto a screen
    // a distance L away. With both paths open and no record of which was used, the chance of landing at x follows
    // cos^2(pi d x / lambda L) times the single-slit envelope sinc^2(pi a x / lambda L) (the wave's strength there,
    // Born's rule); with the path recorded, the overlap term is gone and the chance is the envelope alone (the sum of
    // the two single-slit patterns). Photons are drawn one at a time from these odds with a fixed seed.
    duK: { lam: 600e-9, d: 0.25e-3, a: 0.05e-3, L: 1, red: 700e-9, blue: 450e-9 },
    duSinc(u) { return Math.abs(u) < 1e-12 ? 1 : Math.sin(u) / u; },
    duI(x, which = false, lam = this.duK.lam) { const K = this.duK, env = this.duSinc(Math.PI * K.a * x / (lam * K.L)) ** 2;
      return which ? env : env * Math.cos(Math.PI * K.d * x / (lam * K.L)) ** 2; },
    duSpacing(lam = this.duK.lam) { return lam * this.duK.L / this.duK.d; },
    // n photons drawn one at a time from the odds, within |x| < X, by rejection with a seeded generator.
    duSample(n, which = false, seed = 7, X = 3 * this.duSpacing()) { let s = seed >>> 0; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const out = []; while (out.length < n) { const x = (2 * r() - 1) * X; if (r() < this.duI(x, which)) out.push(x); } return out; },
    // How well a histogram of the photons matches the odds (correlation over bins).
    duMatch(xs, which = false, bins = 60, X = 3 * this.duSpacing()) { const h = Array(bins).fill(0); xs.forEach(x => { const i = Math.floor((x + X) / (2 * X) * bins); if (i >= 0 && i < bins) h[i]++; });
      const f = h.map((_, i) => this.duI(-X + (i + .5) * 2 * X / bins, which)), m = a => a.reduce((p, q) => p + q, 0) / a.length, mh = m(h), mf = m(f);
      let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < bins; i++) { sxy += (h[i] - mh) * (f[i] - mf); sxx += (h[i] - mh) ** 2; syy += (f[i] - mf) ** 2; } return sxy / Math.sqrt(sxx * syy || 1); },
    // Water ripples from two points: the wave's size at a point is |cos(pi (r1 - r2) / lambda)| times the ripple height.
    duRipple(r1, r2, lam) { return Math.abs(Math.cos(Math.PI * (r1 - r2) / lam)); },
    duChecks() {
      const K = this.duK, D = this.duSpacing(), xs = this.duSample(20000), few = this.duSample(40), wx = this.duSample(20000, true);
      const near = (arr, c, w) => arr.filter(x => Math.abs(x - c) < w).length;
      return Object.entries({
        'Bright stripes lie a spacing lambda L / d apart (2.4 mm here), and halfway between them the chance is zero': Math.abs(D - 2.4e-3) < 1e-9 && this.duI(D) > .8 && this.duI(D / 2) < 1e-12 && this.duI(1.5 * D) < 1e-12,
        'With the path recorded there are no dark places near the middle: the chance halfway between stripes is far from zero': this.duI(D / 2, true) > .8 && this.duI(1.5 * D, true) > .6,
        'Photons drawn one at a time fill bright stripes and leave the dark ones almost empty (20,000 photons)': near(xs, 0, D * .1) > 30 * Math.max(1, near(xs, D / 2, D * .1)),
        'The dots build the stripes: a histogram of 20,000 matches the odds closely, 40 dots barely': this.duMatch(xs) > .97 && this.duMatch(few) < this.duMatch(xs) - .2,
        'With the path recorded the dots match the plain envelope, not the stripes': this.duMatch(wx, true) > .97 && this.duMatch(wx, false) < .8,
        'Near the middle, averaged over one stripe, the striped pattern is half the recorded-path pattern: recording the path removes only the overlap': [.2, .4, .6].every(f => { let sum = 0; const N = 400; for (let k = 0; k < N; k++) sum += this.duI((f - .5 + (k + .5) / N) * D); return Math.abs(2 * sum / N - this.duI(f * D, true)) < .03; }),
        'Red light makes wider stripes than blue, in the ratio of their wavelengths (700 to 450)': Math.abs(this.duSpacing(K.red) / this.duSpacing(K.blue) - 700 / 450) < 1e-9,
        'Ripples from two pebbles cancel where one path is half a wavelength longer, and add where they are equal': this.duRipple(10, 10.5, 1) < 1e-12 && this.duRipple(10, 11, 1) > .999,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // Brighter isn't stronger (kind photon): light gives up its energy in photons, each carrying h f = h c / wavelength,
    // whatever the brightness. A clean metal holds its electrons by its work function W (about 2 eV for caesium, up
    // to about 6 eV for other clean metals): a photon frees an electron only if h f > W, and the electron leaves with
    // h f - W, rising in a straight line with frequency. Brightness sets how many photons arrive, not their size.
    // A kick below W only sets the electron jiggling, and the jiggle decays in a time tau far shorter than the gap
    // between photons in ordinary light; two kicks add up only if they land within about tau of each other.
    phK: { hc: 1239.84198, c: 2.99792458e8, h: 6.62607015e-34, e: 1.602176634e-19, red: 700, uva: 350, uvb: 300, violet: 400,
      work: 2.0, workMax: 6, visibleTHz: [400, 790] },
    phEnergy(nm) { return this.phK.hc / nm; },
    phFreqTHz(nm) { return this.phK.c / (nm * 1e-9) / 1e12; },
    phLeft(nm, W = this.phK.work) { return Math.max(0, this.phEnergy(nm) - W); },
    phFrees(nm, W = this.phK.work) { return this.phEnergy(nm) > W; },
    phThreshold(W = this.phK.work) { return this.phK.hc / W; },
    // Electrons freed per second and the energy each leaves with, for n photons a second of one wavelength.
    phResult(nm, n, W = this.phK.work) { const f = this.phFrees(nm, W); return { freed: f ? n : 0, each: this.phLeft(nm, W) }; },
    // The electron's jiggle at time t after kicks of energy E landing at the given times, each decaying with time tau.
    phJiggle(t, kicks, E, tau) { return kicks.reduce((a, k) => a + (t >= k ? E * Math.exp(-(t - k) / tau) : 0), 0); },
    phEscapes(kicks, E, tau, W = this.phK.work) { const T = [...kicks].sort((a, b) => a - b); return T.some(k => this.phJiggle(k, T, E, tau) > W); },
    phChecks() {
      const K = this.phK, red = this.phEnergy(K.red), uva = this.phEnergy(K.uva), uvb = this.phEnergy(K.uvb), f = nm => this.phFreqTHz(nm);
      const line = [K.uvb, 320, K.uva, K.violet].map(nm => [f(nm) * 1e12, this.phLeft(nm)]), slope = (line[3][1] - line[0][1]) / (line[3][0] - line[0][0]);
      return Object.entries({
        'A red photon (700 nm) carries 1.77 eV, less than even caesium\'s 2 eV, so red frees no electrons from any clean metal': Math.abs(red - 1.771) < .002 && red < K.work && !this.phFrees(K.red, K.work),
        'Ultraviolet at 350 nm has half red\'s wavelength, twice its frequency and twice its photon energy': Math.abs(f(K.uva) / f(K.red) - 2) < 1e-9 && Math.abs(uva / red - 2) < 1e-9,
        'Red\'s frequency, about 428 THz, lies in the visible band of about 400 to 790 THz': f(K.red) > K.visibleTHz[0] && f(K.red) < K.visibleTHz[1] && Math.abs(f(K.red) - 428.3) < .1,
        'Caesium\'s threshold is 620 nm, orange: red lies beyond it, ultraviolet well within': Math.abs(this.phThreshold() - 619.9) < .1 && K.red > this.phThreshold() && K.uvb < this.phThreshold(),
        'Brighter light frees more electrons, not faster ones: doubling the photons doubles the count, not the energy': (() => { const a = this.phResult(K.uvb, 1000), b = this.phResult(K.uvb, 2000), r = this.phResult(K.red, 1e9); return b.freed === 2 * a.freed && b.each === a.each && r.freed === 0; })(),
        'The leftover energy rises in a straight line with frequency, its slope Planck\'s constant': line.every(([F, E], i) => i === 0 || Math.abs((E - line[0][1]) / (F - line[0][0]) - slope) < 1e-12 * Math.abs(slope) + 1e-30) && Math.abs(slope * K.e / K.h - 1) < 1e-4,
        'Red kicks a microsecond apart, fading in a picosecond, never add up to an escape, however many arrive': !this.phEscapes(Array.from({ length: 1000 }, (_, i) => i * 1e-6), red, 1e-12),
        'Two red kicks landing together (3.54 eV) would free a caesium electron; one alone would not': this.phEscapes([0, 0], red, 1e-12) && !this.phEscapes([0], red, 1e-12),
        'A UVB photon (300 nm, 4.13 eV) carries more energy than a UVA one (350 nm, 3.54 eV)': uvb > uva && Math.abs(uvb - 4.133) < .002 && Math.abs(uva - 3.542) < .002,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // Electricity, seen on the move (kind mag): magnetism between currents as the electric force seen from a moving
    // frame. A copper wire 2 mm across carrying 1 A: its free electrons (one per atom) drift slowly through the fixed
    // positive ions. In the lab the wire is neutral. To a rider moving along with the electrons, the electrons are at
    // rest, so their spacing relaxes to its own rest value (wider by gamma), while the ions move and their spacing
    // shrinks by gamma: the wire carries a net positive charge per metre of lambda (gamma - 1/gamma), about
    // lambda v^2 / c^2. Its electric pull is the magnetic force the lab sees. SI units.
    magK: { e: 1.602176634e-19, c: 2.99792458e8, eps0: 8.8541878128e-12, mu0: 1.25663706212e-6, n: 8.5e28, r: 1e-3, I: 1,
      G: 6.674e-11, earth: 5.9722e24, moonShare: .0123, moonDist: 3.85e8, snail: 1e-3 },
    magPerMetre() { const K = this.magK; return K.n * Math.PI * K.r * K.r; },
    magLambda() { return this.magPerMetre() * this.magK.e; },
    magDrift(I = this.magK.I) { return I / this.magLambda(); },
    magGamma(v) { return 1 / Math.sqrt(1 - (v / this.magK.c) ** 2); },
    // Charge per metre the rider sees: ions (+lambda, moving at -v, contracted by gamma) and electrons (-lambda in the
    // lab, moving at v there; at rest to the rider, their spacing relaxed by gamma). Exact, and its small-v form.
    magRiderNet(v, lam = this.magLambda()) { const g = this.magGamma(v); return lam * g - lam / g; },
    magRiderNetSmall(v, lam = this.magLambda()) { return lam * (v / this.magK.c) ** 2; },
    // Spacing factors drawn for the rider's view: ions closer by 1/gamma, electrons wider by gamma.
    magSpacing(v) { const g = this.magGamma(v); return { ions: 1 / g, electrons: g }; },
    // Force per metre between two parallel line charges lam a distance d apart (Coulomb's law for lines).
    magLineForce(lam, d) { return lam * lam / (2 * Math.PI * this.magK.eps0 * d); },
    // Ampere's measured law: force per metre between parallel currents I a distance d apart.
    magAmpere(I, d) { return this.magK.mu0 * I * I / (2 * Math.PI * d); },
    magMoonPull() { const K = this.magK; return K.G * K.earth * K.earth * K.moonShare / K.moonDist ** 2; },
    magChecks() {
      const K = this.magK, lam = this.magLambda(), v = this.magDrift(), N = this.magPerMetre(), giant = this.magLineForce(lam, 1), amp = this.magAmpere(1, 1);
      const relativistic = giant * (v / K.c) ** 2, fast = .6 * K.c, sp = this.magSpacing(fast);
      return Object.entries({
        'A metre of 2 mm copper wire holds about 270 thousand billion billion free electrons (2.67e23)': Math.abs(N / 2.67e23 - 1) < .01,
        'One amp in that wire drifts at about 23 micrometres a second, a metre in about half a day, 40 times slower than a 1 mm/s snail': Math.abs(v / 2.34e-5 - 1) < .01 && Math.abs(1 / v / 3600 - 12) < .3 && Math.round(K.snail / v) >= 40 && Math.round(K.snail / v) <= 45,
        'At that speed the rider sees the wire charged by about six parts in a billion billion billion': Math.abs((v / K.c) ** 2 / 6.08e-27 - 1) < .01 && Math.abs(this.magRiderNet(fast, 1) / (1.25 - .8) - 1) < 1e-9,
        'The exact imbalance, lambda (gamma - 1/gamma), matches lambda v^2/c^2 to within a hundred-thousandth at a thousandth of light speed': Math.abs(this.magRiderNet(.001 * K.c) / this.magRiderNetSmall(.001 * K.c) - 1) < 1e-5,
        'Riding at 0.6 c the ions crowd to 0.8 of their spacing and the electrons spread to 1.25 of theirs': Math.abs(sp.ions - .8) < 1e-9 && Math.abs(sp.electrons - 1.25) < 1e-9,
        'At 0.8 c, the speed the rider\'s view is drawn for, the ions crowd to 0.6 and the electrons spread to 5/3': Math.abs(this.magSpacing(.8 * K.c).ions - .6) < 1e-9 && Math.abs(this.magSpacing(.8 * K.c).electrons - 5 / 3) < 1e-9,
        'Unbalanced, two such wires a metre apart would push with about 3.3e19 newtons per metre, a sixth of the Earth-Moon pull': Math.abs(giant / 3.29e19 - 1) < .01 && Math.abs(giant / this.magMoonPull() - 1 / 6) < .01,
        'The relativistic leftover of that giant equals Ampere\'s measured pull between 1 A wires a metre apart: 2e-7 N per metre': Math.abs(relativistic / amp - 1) < 2e-3 && Math.abs(amp / 2e-7 - 1) < 1e-3,
        'The leftover is the giant times (v/c)^2 for any current: doubling the current quadruples it, as Ampere\'s law does': Math.abs(this.magLineForce(lam, 1) * (this.magDrift(2) / K.c) ** 2 / this.magAmpere(2, 1) - 1) < 2e-3,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // A camera that sees nothing (kind iit): a toy of integrated information. Eight switches, each set at every tick to
    // the XOR (odd or even count of ons) of the switches that feed it, so each wiring is a matrix over 0 and 1 and every
    // information count is a rank. The whole's information is how many bits its next state carries about its last one;
    // a cut into two parts replaces the links that cross it with noise, and loses whatever the parts can no longer
    // carry alone. Phi is the loss at the weakest cut (the cut with the least loss for the size of its smaller part,
    // as in Tononi 2004). A much simplified relative of the theory's measure, not IIT 4.0's.
    iitK: { cerebRatio: 3.6, cogitate: 256, letter: 124, survey: { n: 60, full: .08, none: .20 }, pixels: 1e6 },
    iitNet(name) {
      const n = 8, R = f => Array.from({ length: n }, (_, i) => f(i).map(j => ((j % n) + n) % n));
      if (name === 'camera') return R(i => [i]);
      if (name === 'ring') return R(i => [i - 1]);
      if (name === 'pair') return R(i => [i < 4 ? (i + 3) % 4 : 4 + (i + 3) % 4]);
      if (name === 'alike') return R(() => [0]);
      return R(i => [i - 1, i + 1, i + 4]);
    },
    iitRows(net) { return net.map(inp => inp.reduce((m, j) => m ^ (1 << j), 0)); },
    iitRank(rows) {
      const basis = [];
      for (let x of rows) { for (const b of basis) x = Math.min(x, x ^ b); if (x) basis.push(x); }
      return basis.length;
    },
    iitWhole(net) { return this.iitRank(this.iitRows(net)); },
    // Bits lost by cutting net into the units in mask A and the rest.
    iitCut(net, A) {
      const M = this.iitRows(net), n = net.length, B = ((1 << n) - 1) ^ A;
      const part = (S, T) => { const rs = M.filter((_, i) => S >> i & 1); return this.iitRank(rs) - this.iitRank(rs.map(r => r & T)); };
      return this.iitWhole(net) - part(A, B) - part(B, A);
    },
    iitPhi(net) {
      const n = net.length; let best = null;
      for (let A = 1; A < 1 << (n - 1); A++) {
        const k = Math.min(this.iitOnes(A), n - this.iitOnes(A)), loss = this.iitCut(net, A), key = loss / k;
        if (!best || key < best.key - 1e-12 || (Math.abs(key - best.key) < 1e-12 && k > best.k)) best = { key, k, loss, A };
      }
      return best;
    },
    iitOnes(m) { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; },
    // The next state of every switch: the XOR of its inputs.
    iitStep(net, s) { return net.map(inp => inp.reduce((v, j) => v ^ s[j], 0)); },
    iitRun(net, s, k) { for (let i = 0; i < k; i++) s = this.iitStep(net, s); return s; },
    // Ways to split n things into groups of any number and size (Bell numbers, by the Bell triangle).
    iitBell(n) { let row = [1]; for (let i = 1; i <= n; i++) { const next = [row[row.length - 1]]; for (const v of row) next.push(next[next.length - 1] + v); row = next; } return row[0]; },
    iitChecks() {
      const N = k => this.iitNet(k), P = k => this.iitPhi(N(k)), half = 0b1111, alt = 0b01010101, K = this.iitK;
      return Object.entries({
        'The camera\'s eight sensors carry 8 bits, and every cut loses nothing: phi is 0': this.iitWhole(N('camera')) === 8 && P('camera').loss === 0 && this.iitCut(N('camera'), half) === 0,
        'The ring of copying switches carries 8 bits; its weakest cut, into two halves, loses 2: phi is 2 bits': this.iitWhole(N('ring')) === 8 && P('ring').loss === 2 && this.iitCut(N('ring'), half) === 2,
        'Cutting the ring into alternate switches cuts every link and loses all 8 bits': this.iitCut(N('ring'), alt) === 8,
        'Two separate rings of four: the cut between them loses nothing, so phi is 0': P('pair').loss === 0 && this.iitCut(N('pair'), half) === 0 && this.iitWhole(N('pair')) === 8,
        'Every switch copying one: the whole carries just 1 bit and phi is 0': this.iitWhole(N('alike')) === 1 && P('alike').loss === 0,
        'The web, linked near and far, has phi 6 bits, three times the ring\'s': P('web').loss === 6 && P('web').loss === 3 * P('ring').loss,
        'In the ring the pattern moves on by one switch each tick, and after eight ticks it is back': this.iitStep(N('ring'), [1, 0, 1, 1, 0, 0, 0, 0]).join('') === '01011000' && this.iitRun(N('ring'), [1, 0, 1, 1, 0, 0, 0, 0], 8).join('') === '10110000',
        'Ways to split into groups: 4 things 15, 8 things 4,140, 20 things over 51 trillion (51,724,158,235,372)': this.iitBell(4) === 15 && this.iitBell(8) === 4140 && this.iitBell(20) === 51724158235372,
        'A million on-or-off sensors can show 2 to the millionth pictures, a number of 301,030 digits, far more than about 10^80 atoms': Math.floor(K.pixels * Math.log10(2)) + 1 === 301030,
        'Survey of 60 researchers: about 5 fully agreed with the letter, 12 not at all, the rest in between': Math.round(K.survey.n * K.survey.full) === 5 && Math.round(K.survey.n * K.survey.none) === 12,
      }).map(([name, pass]) => ({ name, pass }));
    },
    massGapChecks() {
      const K = this.mgK, e1k = this.mgPhotonEV(1e3);
      return Object.entries({
        'A photon\'s energy halves when its frequency halves, and a 1 kHz photon carries under a billionth of an electronvolt': Math.abs(this.mgPhotonEV(5e14) * 2 - this.mgPhotonEV(1e15)) < 1e-12 && e1k < 1e-9,
        'Light has no smallest amount: a 1 Hz photon carries under 1e-14 eV, and a million fine steps start below 0.01 MeV': this.mgPhotonEV(1) < 1e-14 && this.mgLadder('light', 1e6, 3000)[0] < .01,
        'Light\'s lowest allowed step shrinks toward zero as the steps get finer; glue\'s never falls below the lightest glueball': this.mgLadder('light', 1000, 3000)[0] < this.mgLadder('light', 10, 3000)[0] && this.mgLadder('light', 1000, 3000)[0] < 5 && this.mgLadder('glue', 1000, 3000)[0] === K.glue,
        'The lightest glueball weighs about 1.8 protons': K.glue / K.proton > 1.7 && K.glue / K.proton < 1.9,
        'A weightless carrier reaches without limit; the lightest strong-force particle, the pion, gives a reach of about 1.4 femtometres, a proton\'s width': this.mgRangeFm(0) === Infinity && this.mgRangeFm(K.pion) > 1.3 && this.mgRangeFm(K.pion) < 1.5,
      }).map(([name, pass]) => ({ name, pass }));
    },
    quarkChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e;
      return Object.entries({
        'Two ups and a down add to a proton\'s charge of +1; one up and two downs to a neutron\'s 0': near(this.quarkCharge('uud'), 1, 1e-12) && near(this.quarkCharge('udd'), 0, 1e-12),
        'The tube\'s steady pull is about 15 tonnes-force (0.18 GeV squared, about 0.9 GeV per femtometre)': this.quarkTensionTonnes() > 14 && this.quarkTensionTonnes() < 16,
        'Far apart the stored energy grows steadily: each extra femtometre adds the same, about 0.9 GeV': near(this.quarkStringGeV(3) - this.quarkStringGeV(2), this.quarkStringGeV(4) - this.quarkStringGeV(3), .02) && near(this.quarkStringGeV(3) - this.quarkStringGeV(2), .912, .03),
        'The coupling is weak up close and grows with distance: about 0.2 at a fiftieth of a femtometre, past 1 at half a femtometre': this.quarkCoupling(.02) < .25 && this.quarkCoupling(.5) > 1 && this.quarkCoupling(.1) < this.quarkCoupling(.3),
        'Far apart the pull settles to the steady tension of the tube': this.quarkPull(2) / this.quarkPull(10) < 1.05,
        'The three quarks\' own masses make up only about 1% of the proton\'s mass': this.quarkMassShare() > .008 && this.quarkMassShare() < .012,
      }).map(([name, pass]) => ({ name, pass }));
    },
    mindChecks() {
      const c = nm => [this.mindCone(nm, 420), this.mindCone(nm, 534), this.mindCone(nm, 564)], r = c(650), g = c(530);
      return Object.entries({
        'Red light (650 nm) excites long-wavelength cones most, then medium, then short': r[2] > r[1] && r[1] > r[0],
        'Green light (530 nm) excites medium cones far more than red light does, so the medium-to-long balance tells red from green': g[1] > r[1] * 5 && g[1] / g[2] > r[1] / r[2],
        'From 500 to 650 nm the long cones\' answer grows steadily against the medium cones\'': [500, 550, 600, 650].every((nm, i, a) => i === 0 || this.mindCone(nm, 564) / this.mindCone(nm, 534) > this.mindCone(a[i - 1], 564) / this.mindCone(a[i - 1], 534)),
        'Mary\'s room (1982) came before the hard problem was first published (1995)': this.mindK.mary < this.mindK.hard,
        'In the 2025 test the integrated theory passed two of three predictions, the workspace theory none': this.mindK.test.iit[0] === 2 && this.mindK.test.gnwt[0] === 0 && this.mindK.test.year === 2025,
      }).map(([name, pass]) => ({ name, pass }));
    },
    qftChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, K = this.qftK;
      return Object.entries({
        'Ripples of a massless field, like light, travel at exactly the speed of light': [.5, 2, 9].every(k => near(this.qftGroup(k, 0), 1, 1e-12)),
        'Lumps of a field with mass travel slower than light, nearing it at high energy': this.qftGroup(1, 1) < .75 && this.qftGroup(100, 1) > .9999 && this.qftGroup(100, 1) < 1,
        'A field\'s energy comes in equal steps, one particle each': near(this.qftLevel(3, 2) - this.qftLevel(2, 2), 2, 1e-12) && near(this.qftLevel(1, 2) - this.qftLevel(0, 2), 2, 1e-12),
        'Even with no particles, a field keeps half a step of energy: the vacuum is never still': this.qftLevel(0, 2) === 1 && this.qftLevel(0, 2) > 0,
        'An electron\'s rest energy is 0.511 MeV': near(this.qftRestMeV(K.me), .511, .0005),
        'An electron and a positron at rest most often turn into two photons of 0.511 MeV each, flying apart': (() => { const g = this.qftAnnihilate(K.me); return g.length === 2 && g.every(x => near(x.MeV, .511, .0005)) && near(g[0].MeV + g[1].MeV, 2 * this.qftRestMeV(K.me), 1e-9) && g[0].MeV * g[0].dir + g[1].MeV * g[1].dir === 0; })(),
        'Mirrors 1 micrometre apart feel a Casimir pressure of about 1.3 thousandths of a pascal, 16 times more at half the gap': near(this.qftCasimir(1e-6) * 1e3, 1.30, .01) && near(this.qftCasimir(.5e-6) / this.qftCasimir(1e-6), 16, 1e-9),
        'In the pictures, light\'s lumps never stop and always move faster than any electron lump': (() => { const D = this.qftDraw; return D.photon > 0 && D.photon > Math.max(D.electronIn, D.electronOut, D.drift) && this.qftGroup(3, 0) > this.qftGroup(3, 1); })(),
        'Every lump of one field and one colour is one quantum, drawn the same size': this.qftLumpHeight(1) === this.qftLumpHeight(1.2) && this.qftLumpHeight(2) === 2 * this.qftLumpHeight(1),
        'A photon\'s energy grows as its wavelength shrinks: red light about 1.8 eV, blue 2.8 eV, ultraviolet at 300 nm 4.1 eV': near(this.qftPhotonEV(700), 1.77, .01) && near(this.qftPhotonEV(450), 2.76, .01) && near(this.qftPhotonEV(300), 4.13, .01),
        'The electron\'s magnetism, predicted and measured, agrees in every digit shown (12 significant digits); they differ by about one part in a trillion': (() => { const G = this.qftElectronG; const s = x => x.toFixed(15).slice(0, G.agreed.length); return s(G.predicted) === G.agreed && s(G.measured) === G.agreed && G.agreed.replace(/[^0-9]/g, '').length === 12 && Math.abs(G.predicted - G.measured) < 2e-12; })(),
        'Drawn photon lumps grow in proportion to energy and their waves shorten with wavelength': (() => { const C = this.qftColour; return near(this.qftColourLump(C.blue) / this.qftColourLump(C.red), C.red / C.blue, 1e-9) && near(this.qftColourK(C.ultraviolet) / this.qftColourK(C.red), C.red / C.ultraviolet, 1e-9) && this.qftColourLump(C.ultraviolet) > this.qftColourLump(C.blue); })(),
      }).map(([name, pass]) => ({ name, pass }));
    },
    // Why a flame points up. Burning heats the gas in the flame to about 1400 °C; at the same pressure a gas's density
    // falls as its temperature rises (ideal gas), so flame gas is about a sixth as dense as room air. Gravity pulls the
    // denser air down harder, and it pushes the hot gas up (Archimedes): the push on a volume is the weight of the air it
    // displaces. Without gravity there is no push, so nothing rises and the flame is round.
    // Units: kelvin, kg per cubic metre, litres, newtons; g as a share of Earth's gravity.
    flameAir: { Ta: 293.15, Th: 1673.15, rho: 1.204, g: 9.81 },
    flameDensity(T) { const A = this.flameAir; return A.rho * A.Ta / T; },
    // The upward push on, and the weight of, a volume (litres) of gas at temperature T, at a share g of Earth's gravity.
    flameLift(T, litres = 1, g = 1) { const A = this.flameAir; return (A.rho - this.flameDensity(T)) * litres / 1000 * A.g * g; },
    flameWeight(T, litres = 1, g = 1) { return this.flameDensity(T) * litres / 1000 * this.flameAir.g * g; },
    // Molecules' typical speed grows with the square root of temperature.
    flameSpeedRatio(T1, T2) { return Math.sqrt(T2 / T1); },
    // The drawn flame (a picture rule, not a combustion model): its height over its width, from round without gravity
    // to a tall point at Earth's gravity, growing with the rising stream's speed (the square root of g).
    flameAspect(g) { return 1 + 1.6 * Math.sqrt(Math.max(0, g)); },
    // A parcel of hot gas leaving the flame: it drifts up at a speed that grows with the square root of g, and wanders a
    // little at random (seeded, repeatable). Returns [x, y] in centimetres after t seconds, y up.
    flameParcel(g, seed, t) {
      let a = seed >>> 0; const rand = () => { a = (a + 0x6D2B79F5) >>> 0; let q = a; q = Math.imul(q ^ q >>> 15, q | 1); q ^= q + Math.imul(q ^ q >>> 7, q | 61); return ((q ^ q >>> 14) >>> 0) / 4294967296; };
      let x = 0, y = 0; const steps = Math.round(t * 20);
      for (let i = 0; i < steps; i++) { const th = rand() * 2 * Math.PI; x += .15 * Math.cos(th); y += .15 * Math.sin(th) + 2.5 * Math.sqrt(Math.max(0, g)) / 20; }
      return [x, y];
    },
    flameChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, A = this.flameAir;
      const ratio = this.flameDensity(A.Ta) / this.flameDensity(A.Th), push = this.flameLift(A.Th) / this.flameWeight(A.Th);
      const mean = g => { let sx = 0, sy = 0; for (let k = 1; k <= 200; k++) { const [x, y] = this.flameParcel(g, k, 2); sx += x; sy += y; } return [sx / 200, sy / 200]; };
      const [ex, ey] = mean(1), [zx, zy] = mean(0);
      return Object.entries({
        'Room air at 20 °C weighs about 1.2 kg per cubic metre': near(this.flameDensity(A.Ta), 1.204, 1e-9),
        'Flame gas at 1400 °C is about a sixth as dense as room air': ratio > 5.5 && ratio < 6,
        'The air\'s push up on flame gas is nearly six times the gas\'s weight (almost five times more than its weight)': (push + 1) > 5.5 && (push + 1) < 6 && push > 4.5 && push < 5,
        'Molecules in flame gas move about 2.4 times faster than in room air': near(this.flameSpeedRatio(A.Ta, A.Th), 2.39, .01),
        'In free fall (no felt gravity) there is no push at all': this.flameLift(A.Th, 1, 0) === 0 && this.flameLift(A.Th, 1, 1) > 0,
        'The drawn flame is round in free fall and over twice as tall as wide on Earth': this.flameAspect(0) === 1 && this.flameAspect(1) > 2.4,
        'Hot gas leaving the flame rises on Earth and wanders evenly without gravity': ey > 4 && Math.abs(zx) < .3 && Math.abs(zy) < .3,
      }).map(([name, pass]) => ({ name, pass }));
    },
    // Why time runs one way. Particles fly in a box, bouncing off its walls and eleven round posts; the round posts
    // scatter them chaotically, so a hair's-width difference grows with each bounce. Every bounce obeys laws that work
    // the same backwards, yet a box started sorted (all in the left half) mixes, because mixed arrangements vastly
    // outnumber sorted ones: n particles, each in the left or right half, have C(n, k) ways to put k on the left.
    // Units: the box is 1.6 by 1 (think metres), speeds 0.55 a second, particles 0.014 across in radius; they bounce at
    // their edge off the walls and eleven round posts, and do not hit each other.
    arrowBox: { w: 1.6, h: 1, speed: .55, pr: .014, posts: [[.24, .24, .075], [.62, .18, .075], [1.0, .26, .075], [1.38, .2, .075], [.42, .52, .075], [.88, .5, .075], [1.24, .56, .075], [.18, .8, .075], [.62, .8, .075], [1.04, .82, .075], [1.42, .8, .075]] },
    // Ways to put k of n particles in the left half, and its number of decimal digits (a log, for big n).
    arrowWays(n, k) { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; },
    arrowLog10Ways(n, k) { let s = 0; for (let i = 1; i <= k; i++) s += Math.log10((n - k + i) / i); return s; },
    arrowDigits(n, k) { return Math.floor(this.arrowLog10Ways(n, k) + 1e-9) + 1; },
    // A repeatable random start: n particles in the left half (or anywhere, if whole), clear of the posts, each heading a
    // random way.
    arrowStart(n, seed = 1, whole = false) {
      let a = seed >>> 0; const rand = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      const B = this.arrowBox, out = [];
      while (out.length < n) {
        const x = .04 + rand() * ((whole ? B.w : B.w / 2) - .08), y = .04 + rand() * (B.h - .08), th = rand() * 2 * Math.PI;
        if (B.posts.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + B.pr + .02)) continue;
        out.push([x, y, B.speed * Math.cos(th), B.speed * Math.sin(th)]);
      }
      return out;
    },
    // Moves one particle [x, y, vx, vy] on for time T exactly, bounce by bounce (mirror bounces off walls and posts).
    arrowMove(p, T) {
      const B = this.arrowBox, e = B.pr; let [x, y, vx, vy] = p, left = T;
      for (let guard = 0; guard < 100000 && left > 0; guard++) {
        let dt = Infinity, hit = null;
        const tx = vx > 0 ? (B.w - e - x) / vx : vx < 0 ? (e - x) / vx : Infinity, ty = vy > 0 ? (B.h - e - y) / vy : vy < 0 ? (e - y) / vy : Infinity;
        if (tx < dt) { dt = Math.max(0, tx); hit = 'x'; }
        if (ty < dt) { dt = Math.max(0, ty); hit = 'y'; }
        B.posts.forEach(([cx, cy, r0], i) => {
          const r = r0 + e, ox = x - cx, oy = y - cy, b = ox * vx + oy * vy; if (b >= 0) return;
          const a = vx * vx + vy * vy, c = ox * ox + oy * oy - r * r, disc = b * b - a * c; if (disc < 0) return;
          const t = (-b - Math.sqrt(disc)) / a; if (t >= -1e-12 && t < dt) { dt = Math.max(0, t); hit = i; }
        });
        if (dt >= left) { x += vx * left; y += vy * left; break; }
        x += vx * dt; y += vy * dt; left -= dt;
        if (hit === 'x') vx = -vx; else if (hit === 'y') vy = -vy;
        else { const [cx, cy, r0] = B.posts[hit], r = r0 + e, nx = (x - cx) / r, ny = (y - cy) / r, d = vx * nx + vy * ny; vx -= 2 * d * nx; vy -= 2 * d * ny; }
      }
      return [x, y, vx, vy];
    },
    // Positions of every particle at fps frames a second for T seconds: frames[f][2i], frames[f][2i+1].
    arrowTrack(start, T, fps = 30) {
      const n = Math.round(T * fps), frames = [];
      let state = start.map(p => p.slice());
      for (let f = 0; f <= n; f++) { frames.push(Float32Array.from(state.flatMap(p => [p[0], p[1]]))); state = state.map(p => this.arrowMove(p, 1 / fps)); }
      return { frames, end: state };
    },
    arrowReverse(state) { return state.map(([x, y, vx, vy]) => [x, y, -vx, -vy]); },
    // The same state with every particle shifted by d (a hair's width is about 0.0001 of a 1 m box) in a set direction.
    arrowNudge(state, d = 1e-4) { return state.map(([x, y, vx, vy], i) => [x + d * Math.cos(i * 2.39), y + d * Math.sin(i * 2.39), vx, vy]); },
    arrowLeft(frame) { let k = 0; for (let i = 0; i < frame.length; i += 2) if (frame[i] < this.arrowBox.w / 2) k++; return k; },
    arrowChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, s = this.arrowStart(30, 5), T = 6;
      // Reversal is checked over 3 s: the computer's own rounding errors also grow bounce by bounce, about thirtyfold a second.
      const run = (st, t = T) => st.map(p => this.arrowMove(p, t)), back = run(this.arrowReverse(run(s, 3)), 3);
      const gap = Math.max(...back.map((p, i) => Math.hypot(p[0] - s[i][0], p[1] - s[i][1])));
      const end = run(s), nudged = run(this.arrowNudge(s)), spread = Math.max(...end.map((p, i) => Math.hypot(p[0] - nudged[i][0], p[1] - nudged[i][1])));
      const big = this.arrowTrack(this.arrowStart(200, 7), 12, 2), share = this.arrowLeft(big.frames.at(-1)) / 200;
      const nudgedBack = this.arrowTrack(this.arrowNudge(this.arrowReverse(big.end)), 12, 2), mostLeft = Math.max(...nudgedBack.frames.slice(2).map(f => this.arrowLeft(f)));
      const energy = end.every(p => near(Math.hypot(p[2], p[3]), this.arrowBox.speed, 1e-9));
      return Object.entries({
        'Four particles: all on the left is 1 way out of 16, half and half is 6': this.arrowWays(4, 4) === 1 && 2 ** 4 === 16 && this.arrowWays(4, 2) === 6,
        'Twenty particles: 184,756 ways to be half and half': near(this.arrowWays(20, 10), 184756, 1e-6),
        'A hundred particles: sorted is one way in a 31-digit number': String(2n ** 100n).length === 31 && this.arrowDigits(100, 50) === 30,
        'Two hundred particles: a 59-digit number of ways to be half and half': this.arrowDigits(200, 100) === 59,
        'Reversing every motion brings each particle back to where it started, to within a billionth': gap < 1e-9,
        'Every bounce keeps each particle\'s speed': energy,
        'A hair\'s-width nudge grows, bounce by bounce, into a different path': spread > .05,
        'Started in the left half, 200 particles spread out to roughly half and half': share > .35 && share < .65,
        'Reversed after mixing but nudged a hair\'s width, 200 particles stay mixed (never more than 115 on the left)': mostLeft <= 115 && this.arrowLeft(big.frames[0]) === 200,
        'Waiting for all 200 to return, at one new arrangement a second, takes far longer than the universe\'s age': 2 ** 200 > 1e40 * 4.35e17,
      }).map(([name, pass]) => ({ name, pass }));
    },
    expansionChecks() {
      const near = (a, b, e) => Math.abs(a - b) <= e, pts = [[0, 0], [3, 1], [-2, 4], [5, -3], [1, 2]];
      const ratios = home => this.recession(pts, home).map((v, j) => j === home ? null : Math.hypot(...v) / Math.hypot(pts[j][0] - pts[home][0], pts[j][1] - pts[home][1])).filter(x => x !== null);
      return Object.entries({
        'Twice as far, a galaxy recedes twice as fast': this.hubbleSpeed(200) === 2 * this.hubbleSpeed(100),
        'From every galaxy, the others recede at speeds in proportion to their distance': [0, 1, 2, 3, 4].every(h => ratios(h).every(r => near(r, 70, 1e-9))),
        'From every galaxy, each other galaxy moves straight away': [0, 2, 4].every(h => this.recession(pts, h).every((v, j) => j === h || near(v[0] * (pts[j][1] - pts[h][1]) - v[1] * (pts[j][0] - pts[h][0]), 0, 1e-9))),
        'A galaxy 3.26 million light years away recedes about 70 km a second': near(this.hubbleSpeed(1), 70, 1e-12) && near(this.lyPerMpc, 3.26e6, .01e6),
        'That is about 21 km a second for each million light years': near(this.hubbleSpeed(1) / (this.lyPerMpc / 1e6), 21.46, .01),
        'Running the growth back at that rate gives about 14 billion years': near(this.hubbleTime(), 13.97, .05),
        'Light sent when distances were half as big arrives with waves twice as long': this.stretch(.5) === 2,
        'Glow released at 3,000 kelvin and stretched 1,100 times arrives at about 2.7 kelvin': near(this.glowTemp(3000, this.stretch(1 / 1100)), 2.73, .01),
        'Stretching the waves twice as long halves the glow\'s temperature': this.glowTemp(3000, this.stretch(.5)) === 1500,
        'At 2.7 kelvin the glow is brightest near 1 mm, in microwaves, far past visible light': near(this.wienPeak(2.725) * 1e3, 1.06, .01) && this.wienPeak(2.725) > 1000 * 750e-9,
        'At 3,000 kelvin it was brightest near 1 micrometre, just past red, glowing orange': near(this.wienPeak(3000) * 1e9, 966, 1),
      }).map(([name, pass]) => ({ name, pass }));
    },
    montyChecks() {
      const near=(a,b)=>Math.abs(a-b)<1e-12, g=this.montyGames(3), careless=this.montyGames(3,false);
      return Object.entries({
        'Staying wins one game in three':near(g.stay,1/3),
        'Switching wins two games in three':near(g.swap,2/3),
        'With 100 doors, switching wins 99 games in 100':near(this.montyGames(100).swap,.99),
        'If the host opens a door at random and shows a goat, switching gains nothing':near(careless.swap,.5)&&near(careless.stay,.5),
        'Never switching keeps the one-in-three chance':near(this.montyWin(0),1/3),
        'Always switching doubles the chance of winning':near(this.montyWin(1),2*this.montyWin(0)),
      }).map(([name,pass])=>({name,pass}));
    },
    // Simpson's paradox in a real kidney-stone study: successes and patients for each treatment and stone size. A share
    // f of a treatment's patients with large stones mixes its two group rates into its overall rate. The control a moves
    // A's share of large stones from B's share (0) to the study's (1); simpsonGap is how far B then leads overall.
    simpsonData: {A: {small: [81, 87], large: [192, 263]}, B: {small: [234, 270], large: [55, 80]}},
    simpsonRate(g) { return g[0] / g[1]; },
    simpsonOverall(t) { const d = this.simpsonData[t]; return (d.small[0] + d.large[0]) / (d.small[1] + d.large[1]); },
    simpsonMix(t, f) { const d = this.simpsonData[t]; return (1 - f) * this.simpsonRate(d.small) + f * this.simpsonRate(d.large); },
    simpsonGap(a) { const fB = 80 / 350, fA = fB + a * (263 / 350 - fB); return Math.max(0, this.simpsonMix('B', fB) - this.simpsonMix('A', fA)); },
    simpsonChecks() {
      const near=(a,b)=>Math.abs(a-b)<1e-12, d=this.simpsonData, r=g=>this.simpsonRate(g);
      return Object.entries({
        'A beats B on small stones':r(d.A.small)>r(d.B.small),
        'A beats B on large stones':r(d.A.large)>r(d.B.large),
        'Yet B beats A overall':this.simpsonOverall('B')>this.simpsonOverall('A'),
        'The overall rates are 78% and 83%':Math.round(this.simpsonOverall('A')*100)===78&&Math.round(this.simpsonOverall('B')*100)===83,
        'Each overall rate is its group rates mixed by how many large stones it treated':near(this.simpsonMix('A',263/350),this.simpsonOverall('A'))&&near(this.simpsonMix('B',80/350),this.simpsonOverall('B')),
        'With the same mix of stones, A wins overall too':this.simpsonMix('A',80/350)>this.simpsonMix('B',80/350),
        'The reversal needs the groups mixed differently':this.simpsonGap(0)===0&&this.simpsonGap(1)>0,
      }).map(([name,pass])=>({name,pass}));
    },
    // Positive velocity is up. k includes a nominal slip correction.
    // Balanced forks, angle in radians. The two outgoing signs differ.
    recoil(s) {
      const v=(2.1-s)/21;
      return {v,u:v+s,arrival:v<0?-2/v:Infinity};
    },
    recoilChecks(){
      const f=s=>this.recoil(s);
      return Object.entries({
       'Stop at threshold':f(2.1).v===0&&f(2.1).arrival===Infinity,
       'Wrong way triples drift':Math.abs(f(-4.2).v-.3)<1e-10,
       'Strong throw returns in twenty seconds':f(4.2).arrival===20,
       'Intermediate throw returns in forty':Math.abs(f(3.15).arrival-40)<1e-10,
       'Conserve momentum over signed releases':Array.from({length:201},(_,i)=>f((i-100)*.042)).every(p=>Math.abs(100*p.v+5*p.u-10.5)<1e-10)
      }).map(([name,pass])=>({name,pass}));
    },
    alarmOdds(blocked,angle=0) {
      const x=blocked?0:Math.cos(angle)/2, y=blocked?0:Math.sin(angle)/2;
      return {A:(.5+x)**2+y*y,B:(.5-x)**2+y*y,ring:blocked?.5:0};
    },
    alarmShot(blocked,angle,u) {
      const p=this.alarmOdds(blocked,angle);
      return u<p.ring?'ring':u<p.ring+p.B?'B':'A';
    },
    alarmChecks() {
      const p=(b,a)=>this.alarmOdds(b,a), near=(a,b)=>Math.abs(a-b)<1e-12;
      const sweep=Array.from({length:201},(_,i)=>Math.PI*i/200);
      const sample=Array.from({length:400},(_,i)=>this.alarmShot(true,0,(i+.5)/400));
      return Object.entries({
        'Tuned empty box is dark at B':p(false).B===0&&p(false).A===1,
        'Turning the phase by pi exchanges ports':near(p(false,Math.PI).B,1)&&near(p(false,Math.PI).A,0),
        'Quarter turn balances lamps':near(p(false,Math.PI/2).A,.5),
        'Absorption removes phase dependence':sweep.every(a=>{const v=p(true,a);return v.B===.25&&v.A===.25&&v.ring===.5;}),
        'Every photon accounted for':[true,false].every(b=>sweep.every(a=>{const v=p(b,a);return near(v.A+v.B+v.ring,1);})),
        'Stratified sample counts agree with odds':['ring','A','B'].every(k=>sample.filter(x=>x===k).length===400*p(true)[k]),
        'Empty shots never ring or click B':[0,.25,.5,.75,.999999].every(u=>this.alarmShot(false,0,u)==='A')
      }).map(([name,pass])=>({name,pass}));
    },
    oilDrift(n,f) {
      const r=5e-7, e=1.602176634e-19, k=6*Math.PI*1.81e-5*r/1.16;
      const weight=(4/3)*Math.PI*r**3*(900-1.2)*9.81, field=f*weight/(2*e);
      const lift=n*e*field, velocity=(lift-weight)/k, mark=weight/(2*k);
      return {weight,field,lift,velocity,mark,k,rate:velocity/mark};
    },
    oilChecks() {
      const v=(n,f=1)=>this.oilDrift(n,f), near=(a,b)=>Math.abs(a-b)<1e-8;
      const runs=Array.from({length:505},(_,i)=>v(i%5,Math.floor(i/5)/100));
      return Object.entries({
        'No field gives two marks down for every charge':[0,1,2,3,4].every(n=>near(v(n,0).rate,-2)),
        'Two charges at full voltage balance four at half':near(v(2).rate,0)&&near(v(4,.5).rate,0),
        'One electron cannot lift this drop at full field':near(v(1).rate,-1),
        'Two successive gains give one then two marks up':near(v(3).rate,1)&&near(v(4).rate,2),
        'A three-quarter field gives an intermediate speed':near(v(2,.75).rate,-.5),
        'Drag and effective weight balance lift at all 505 settings':runs.every(s=>near((s.weight+s.k*s.velocity)/s.weight,s.lift/s.weight)),
        'Mean speeds agree with the calibrated ruler':runs.every((s,i)=>near(s.rate,(i%5)*Math.floor(i/5)/100-2)),
        'Length and electric field have the expected SI scales':near(v(2).mark*1e6,15.6967226519337)&&Math.abs(v(2).field-14407.56)<.01
      }).map(([name,pass])=>({name,pass}));
    },
    // Observer moves at u times c relative to the hangar. Lengths in metres, time in ns.
    hangar(u,t) {
      const c=.299792458, f=Math.sqrt(1-u*u), beta=(.8-u)/(1-.8*u);
      const gates=[-1,1].map(d=>{
        const clock=t*f+d*4*u/c;
        return {x:d*4*f-u*c*t,clock,shut:Math.abs(clock)<=1.5,
          mid:-d*4*u/(c*f),half:1.5/f};
      });
      return {gates,centre:beta*c*t,length:10*Math.sqrt(1-beta*beta)};
    },
    hangarChecks() {
      const crew=this.hangar(0,0), pilot=this.hangar(.8,0);
      const near=(x,y)=>Math.abs(x-y)<1e-7;
      const clear=Array.from({length:81},(_,i)=>i/100).every(u=>
        this.hangar(u,0).gates.every(({mid,half},k)=>[-1,1].every(sign=>{
          const s=this.hangar(u,mid+sign*half);
          return (2*k-1)*(s.gates[k].x-s.centre)>s.length/2;
        })));
      return Object.entries({
        'Crew measures a six-metre ship':near(crew.length,6),
        'Both gates are shut at crew time zero':crew.gates.every(g=>g.shut&&g.clock===0),
        'Pilot measures a 4.8 m hangar and a 10 m ship':near(pilot.gates[1].x*2,4.8)&&near(pilot.length,10),
        'Exit shuts about 35.6 ns before entry for pilot':Math.abs(pilot.gates[0].mid-pilot.gates[1].mid-35.6)<.03,
        'Neither gate is shut at pilot time zero':pilot.gates.every(g=>!g.shut),
        'Each closure lasts 3 ns for crew and 5 ns for pilot':near(crew.gates[0].half,1.5)&&near(pilot.gates[0].half,2.5),
        'Ship clears both gates throughout closure in 81 frames':clear
      }).map(([name,pass])=>({name,pass}));
    },
    checkSets() {
      return {'recoil':this.recoilChecks,'amplitudes':this.alarmChecks,'oildrop':this.oilChecks,'hangar':this.hangarChecks,'gravity-clocks':this.clockChecks,'spacetime':this.spacetimeChecks,'interference':this.waveChecks,
        'two-slit-particles':this.waveChecks,'seasons':this.seasonChecks,'standing-waves':this.ropeChecks,'tunneling':this.tunnelChecks,'wave-packet':this.packetChecks,'quantum-well':this.wellChecks,'falling-time':this.fallChecks,'diffraction':this.gapChecks,'twin-trip':this.spacetimeChecks,'spacetime-paths':this.pathChecks,'light-clock':this.lightClockChecks,'river':this.riverChecks,'fall-views':this.viewsChecks,'tides':this.tidesChecks,'lift':this.liftChecks,'moon-tides':this.moonChecks,'attention':this.attentionChecks,'speed-limit':this.limitChecks,'birthdays':this.birthdayChecks,'sky-colour':this.skyChecks,'night-sky':this.nightChecks,'simultaneity':this.simulChecks,'eratosthenes':this.earthChecks,'monty-hall':this.montyChecks,'simpson':this.simpsonChecks,'doppler':this.dopplerChecks,'radio':this.radioChecks,'moon-phases':this.phaseChecks,'expansion':this.expansionChecks,'arrow-of-time':this.arrowChecks,'flame':this.flameChecks,'holography':this.holoChecks,'qft':this.qftChecks,'atoms':this.atomChecks,'nuclear':this.nucChecks,'mind':this.mindChecks,'quarks':this.quarkChecks,'confine':this.quarkChecks,'massgap':this.massGapChecks,'pci':this.pciChecks,'fieldnews':this.fieldNewsChecks,'iit':this.iitChecks,'mag':this.magChecks,'photon':this.phChecks,'duality':this.duChecks,'cat':this.ctChecks,'energy':this.enChecks,'heat':this.htChecks,'learn':this.learnChecks,'quantum-gravity':this.qgChecks,
        /* AGENT-ENGINES: checkSets. kind->checks entries for agent-built engines are spliced in above this line. */};
    },
    checksFor(kind) { return this.checkSets()[kind]?.call(this) || this.checks(); },
    // Every model's checks, run in CI.
    allChecks() { return [...this.checks(), ...Object.keys(this.checkSets()).flatMap(kind => this.checksFor(kind))]; },
    spacetimeChecks() {
      const near=(a,b)=>Math.abs(a-b)<1e-12;
      // The traveller's own time for the round trip: the spacetime length of each straight leg, out and back.
      const own=(a,b)=>{const v=this.speed(a),T=this.turnaround(b);return 2*this.properTime(T,v*T);};
      return Object.entries({
        'Zero speed gives equal ages':near(this.agingGap(0),0),
        'Faster trips widen the age gap':this.agingGap(1)>this.agingGap(.5),
        'Time-dilation factor at 0.6 light speed is 1.25':near(this.gamma(.6),1.25),
        'Traveller worldline stays inside the light cone':this.speed(1)<1,
        'Round-trip traveller time is home time divided by the factor':[.3,.7,1].every(a=>near(own(a,2.5),2*this.turnaround(2.5)/this.gamma(this.speed(a)))),
        'Trip length does not change the percentage gap':[1,1.6,2.5].every(b=>near(1-own(.7,b)/(2*this.turnaround(b)),this.agingGap(.7))),
      }).map(([name,pass])=>({name,pass}));
    },
    lightClockChecks() {
      const v=this.speed(1);
      return Object.entries({
        'At rest the two light clocks agree':this.lightTick(0)===1,
        'A faster rocket clock ticks less often':this.lightTick(this.speed(.9))>this.lightTick(this.speed(.4)),
        'The slanted path at light speed fits exactly one tick':[.3,.6,.8].every(u=>Math.abs(Math.hypot(1,u*this.lightTick(u))-this.lightTick(u))<1e-12),
        'The readout is one minus the tick ratio':Math.abs(this.agingGap(1)-(1-1/this.lightTick(v)))<1e-12,
      }).map(([name,pass])=>({name,pass}));
    },
    pathChecks() {
      const near=(a,b)=>Math.abs(a-b)<1e-12, T=this.turnaround(2.5), v=this.speed(8/9*1);
      const bent=(x,t,H)=>this.properTime(t,x)+this.properTime(H-t,x);
      const kinks=Array.from({length:50},(_,i)=>[(i%10)/10*.9*((i/10|0)+1)*.8,((i/10|0)+1)*.8]);
      return [...this.spacetimeChecks(),...Object.entries({
        'Worked example: 10 years out at 8 light-years gives 6 years':near(this.properTime(10,8),6),
        'Each leg holds the home time divided by the factor':near(this.properTime(T,v*T),T/this.gamma(v)),
        'Light’s path has zero length':this.properTime(3,3)===0,
        'Every bent path holds less time than the straight one':kinks.every(([x,t])=>x===0||bent(x,t,8)<8),
        'A wider turnaround holds less time':bent(2,4,8)<bent(1,4,8),
        'Moving light clock: the zigzag at light speed fits one tick':[.3,.6,.8].every(u=>Math.abs(Math.hypot(1,u*this.lightTick(u))-this.lightTick(u))<1e-12),
        'Moving light clock ticks slower by the same factor as the trip':near(this.lightTick(v),this.gamma(v)),
      }).map(([name,pass])=>({name,pass}))];
    },

    riverChecks() {
      const R=this.river(1,1.8), near=(x,y,e=1e-9)=>Math.abs(x-y)<e;
      return Object.entries({
        'Flow reaches light speed exactly at the horizon':near(R.flow(R.rs),1),
        'Flow equals the Newtonian escape speed sqrt(2GM/r)':near(R.flow(4),Math.sqrt(2*(R.rs/2)/4)),
        'Outgoing light just outside the horizon still escapes':R.light(1.2,1,4)>1.2,
        'Outgoing light at the horizon stands still':near(R.light(1,1,2),1,1e-6),
        'Outgoing light inside the horizon is swept inward':R.light(.8,1,.2)<.8,
        'With no mass, light moves at light speed':near(this.river(0,1.8).light(1,1,1.5),2.5,1e-9),
        'A swimmer at the point of no return stays in place':near(this.riverSwim(1.2,1.2,5).r,1.2,1e-9),
        'A swimmer outside it gets away; one just inside is swept to the edge':this.riverSwim(2.4,1.2,3).r>2.4&&this.riverSwim(.97,1.2,6).fell>0,
        'Space flows in at light speed at the horizon, and not at all without a black hole':this.riverInflow(1.2,1.2)===1&&this.riverInflow(0,1)===0,
      }).map(([name,pass])=>({name,pass}));
    },
    viewsChecks() {
      const V=this.views(1,1.6), near=(x,y,e)=>Math.abs(x-y)<e, n=4000, dt=V.T/n;
      let ground=0, ball=0;
      // From the ground: height gains time, speed loses it. From the ball: only the ground's motion costs time.
      for(let i=0;i<n;i++){const t=(i+.5)*dt;ground+=(V.g*V.h(t)-V.v(t)**2/2)*dt;ball+=(V.v(t)**2/2)*dt;}
      const gain=k=>{let s=0;for(let i=0;i<n;i++){const t=(i+.5)*dt;s+=(V.g*k*V.h(t)-(k*V.v(t))**2/2)*dt;}return s;};
      return Object.entries({
        'Without gravity the tossed ball keeps going in a straight line':near(this.views(0,1.6).h(2),2*this.views(0,1.6).h(1),1e-12),
        'With gravity the ball comes back to the hand at the catch':near(V.h(V.T),0,1e-12),
        'Seen from the ball, the ground speeds up at g (it is pushed)':near(-(V.h(1.01)-2*V.h(1)+V.h(.99))/1e-4,V.g,1e-6),
        'Ground view and ball view give the same extra time for the ball':near(ground,ball,1e-6)&&near(ball,V.g**2*V.T**3/24,1e-6),
        'The real toss keeps more time than a lower or higher one':gain(1)>gain(.7)&&gain(1)>gain(1.3),
      }).map(([name,pass])=>({name,pass}));
    },
    tidesChecks() {
      const P=this.tides(1), d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]), t=1.2;
      const side=[P.fall(-.1,3,t),P.fall(.1,3,t)], stack=[P.fall(0,3,t),P.fall(0,3.2,t)], e=1e-3, s=.2;
      const sq=P.fall(e,3,s)[0]-e, st=(P.fall(0,3+e,s)[1]-P.fall(0,3,s)[1])-e;
      return Object.entries({
        'Walkers heading north from the equator close their gap to zero at the pole':this.walkersGap(Math.PI/2)<1e-12&&this.walkersGap(1)<this.walkersGap(.5)&&Math.abs(this.walkersGap(0)-.7)<1e-12,
        'Balls released side by side drift together':d(...side)<.2,
        'Balls released one above the other drift apart':d(...stack)>.2,
        'Stretching starts at twice the squeezing':Math.abs(st/sq+2)<.05,
        'Without the planet nothing drifts':this.tides(0).fall(.1,3,2)[0]===.1&&this.tides(0).fall(.1,3,2)[1]===3,
        'Without the planet the small ring stays round; with it, it stretches':this.tideStretch(0)===0&&this.tideStretch(1)>0&&this.tideStretch(.5)<this.tideStretch(1),
        'Fall time from the formula matches the simulation':Math.abs(Math.hypot(...P.fall(0,2.3,P.fallTime(2.3,1.5)))-1.5)<1e-3,
      }).map(([name,pass])=>({name,pass}));
    },
    liftChecks() {
      const L=this.lift(), near=(x,y,e=1e-9)=>Math.abs(x-y)<e;
      const net=L.ride.reduce((s,[d,a])=>s+d*a,0);
      // How a released apple speeds up relative to you (downward negative): only its weight pulls it, while the scale
      // also pushes you. While the lift holds you it drops to the floor; falling freely, it stays where it is.
      const apart=a=>-L.g-L.g*(L.reading(a)-1);
      // The lift's speed during the ride, from its accelerations.
      const speed=t=>{let v=0;for(let q=.005;q<t;q+=.01)v+=L.accelAt(q)*.01;return v;};
      return Object.entries({
        'Parked, the scale reads your weight':near(L.reading(0),1),
        'Speeding up upward, it reads more':L.reading(2.5)>1,
        'Slowing on the way up, it reads less':L.reading(-2.5)<1,
        'With the cable snapped, it reads zero':L.reading(-L.g)===0,
        'A released apple keeps its place beside you':near(apart(-L.g),0)&&[1,0,-1].every(a=>apart(a)<0),
        'The ride starts and ends at rest':near(net,0),
        'Steady at any speed, the scale reads your weight; falling freely, zero':speed(6)>3.9&&near(L.reading(L.accelAt(6)),1)&&near(L.reading(L.accelAt(.5)),1)&&L.reading(-L.g)===0,
      }).map(([name,pass])=>({name,pass}));
    },
    moonChecks() {
      const M=this.moonTides(), far=this.moonTides(2*M.D), near=(x,y,e)=>Math.abs(x-y)<e;
      const a=M.tide(1,0)[0], b=-M.tide(-1,0)[0], side=-M.tide(0,1)[1];
      const peaks=Array.from({length:360},(_,i)=>M.shape(i*Math.PI/180)).filter((v,i,arr)=>v>arr[(i+359)%360]&&v>=arr[(i+1)%360]).length;
      return Object.entries({
        'The near side is pulled toward the Moon more than the centre':a>0,
        'The far side is pulled less than the centre, so it is left behind':b>0,
        'The sides are squeezed inward':side>0,
        'Near and far bulges are almost equal at the real distance':near(a/b,1,.06),
        'The squeeze is about half the stretch':near(side/((a+b)/2),.5,.03),
        'Twice as far away, the stretch is about eight times weaker':near(far.tide(1,0)[0]*8/a,1,.03),
        'Two high tides in one turn of the Earth':peaks===2,
        'No Moon, no stretch; half the Moon’s mass, half the stretch':this.moonTides(M.D,0).tide(1,0)[0]===0&&near(this.moonTides(M.D,.5).tide(1,0)[0]*2/a,1,1e-9),
      }).map(([name,pass])=>({name,pass}));
    },
    attentionChecks() {
      const near = (x, y, e = 1e-12) => Math.abs(x - y) < e, W = this.lookBack(1), Z = this.lookBack(0), n = this.lookWords.length;
      const sc = this.attend(this.lookQuery, this.lookKeys).scores;
      // Without position information, shuffling the words shuffles their shares in exactly the same way.
      const order = [3, 0, 8, 5, 1, 7, 2, 4, 6], mixed = this.attend(this.lookQuery, order.map(j => this.lookKeys[j])).weights;
      return Object.entries({
        'Shares are positive and add up to one': [0, .5, 1].every(k => { const v = this.lookBack(k); return v.every(x => x > 0) && near(v.reduce((s, x) => s + x, 0), 1); }),
        'With attention off every earlier word gets an equal share': Z.every(x => near(x, 1 / n)),
        'Scores are dot products divided by the square root of the vector size': near(sc[4], 6.4 / 2) && near(sc[7], 3.2 / 2) && near(sc[0], 0),
        'Shares follow the softmax of the scores': near(W[4] / W[7], Math.exp(sc[4] - sc[7]), 1e-9),
        'The guess looks hardest at the clue, “France”': W.indexOf(Math.max(...W)) === this.lookClue && W[this.lookClue] > .5,
        'A one-at-a-time memory keeps little of the clue': this.memoryKeeps(this.lookClue) < .1 && this.memoryKeeps(n - 1) > this.memoryKeeps(this.lookClue),
        'Looking straight back makes the right guess likelier': this.lookGuess(1)[0][1] > this.lookGuess(0)[0][1] + .2,
        'Without position information, word order does not change the shares': order.every((j, i) => near(mixed[i], W[j])),
      }).map(([name, pass]) => ({name, pass}));
    },
    waveChecks() {
      const near=(a,b)=>Math.abs(a-b)<1e-12;
      // The first dark stripe's distance from the middle of a screen 30 wavelengths away, from the brightness it shows.
      const firstDark=b=>{const d=this.separation(b), I=x=>this.brightness(1,2*Math.PI*(Math.hypot(x+d/2,30)-Math.hypot(x-d/2,30)));
        let x=0;while(x<30&&I(x+1e-3)<I(x))x+=1e-3;return x;};
      return Object.entries({
        'One source gives no stripes':near(this.visibility(0),0),
        'Equal sources give full-contrast stripes':near(this.visibility(1),1),
        'Equal path lengths give a bright stripe':near(this.intensity(1,0),1),
        'Half-wavelength path difference cancels equal waves':near(this.intensity(1,Math.PI),0),
        'Unequal sources leave dark stripes partly lit':this.intensity(.5,Math.PI)>0,
        'Opening a second slit leaves some spots darker than one slit alone':near(this.intensity(1,Math.PI),0)&&this.intensity(0,Math.PI)>0,
        'Two equal sources make bright stripes four times one source':near(this.brightness(1,0),4*this.brightness(0,0)),
        'Wider separation packs stripes closer':firstDark(2.5)<firstDark(1),
        'Knowing which slit each one took removes the stripes':near(this.knownPath(1,0),this.knownPath(1,Math.PI))&&this.intensity(1,0)-this.intensity(1,Math.PI)>.9,
        'With the path known, each spot gets the average of the stripes':near(Array.from({length:360},(_,i)=>this.intensity(1,i*Math.PI/180)).reduce((u,v)=>u+v)/360,this.knownPath(1,0)),
        'With the path known, no spot is darker than one slit alone gives':[0,1,2,3].every(k=>this.knownPath(1,k)*4>=this.knownPath(0,k)-1e-12),
      }).map(([name,pass])=>({name,pass}));
    },
    ropeChecks() {
      const A = this.ropeModel.A, N = this.ropeModel.N;
      // The largest swing anywhere on the rope during the last full shake.
      const swing = (rate, seconds) => {
        const hand = this.ropeHand({rates: [[0, rate]]}), st = this.ropeStep(this.ropeStart(), seconds - 1 / rate, hand);
        let m = 0; for (let k = 1; k <= 60; k++) { this.ropeStep(st, seconds - 1 / rate + k / (60 * rate), hand); for (const v of st.y) m = Math.max(m, Math.abs(v)); }
        return m / A;
      };
      const pulse = this.ropeHand({pulse: true}), at = (t, i) => this.ropeStep(this.ropeStart(), t, pulse).y[i];
      // Twice as fast: the middle hardly moves while a quarter of the way along swings fully.
      const s2 = this.ropeStep(this.ropeStart(), 12, this.ropeHand({rates: [[0, 2]]}));
      let mid = 0, quarter = 0;
      for (let k = 0; k < 50; k++) { this.ropeStep(s2, 12 + k * .02, this.ropeHand({rates: [[0, 2]]})); mid = Math.max(mid, Math.abs(s2.y[N / 2])); quarter = Math.max(quarter, Math.abs(s2.y[N / 4])); }
      return Object.entries({
        'One shake comes back upside down from the wall': at(.4, N / 2) > .5 * A && at(.9, N / 2) < -.3 * A,
        'Shaking in step builds a swing many times the hand': swing(1, 12) > 4.5,
        'Shaking out of step only jiggles': swing(1.5, 12) < 1.6,
        'Two and three times as fast are in step too': swing(2, 12) > 4.5 && swing(3, 12) > 4.5 && swing(2.5, 12) < 1.6,
        'Twice as fast leaves a still point in the middle': mid < .15 * quarter,
        'The simulation matches the exact steady swing': [1, 1.5, 2, 3].every(r => Math.abs(swing(r, 16) / this.ropeSteady(r) - 1) < .05),
        ...Object.fromEntries(this.stringChecks().map(c => [c.name, c.pass])),
        'The energy measure gives the swing in step': Math.abs(this.ropeSize(this.ropeStep(this.ropeStart(), 16, this.ropeHand({rates: [[0, 1]]})), 1) / this.ropeSteady(1) - 1) < .08,
      }).map(([name, pass]) => ({name, pass}));
    },

    clockChecks() {
      const q=(m,r)=>this.clockRatio(m,r), near=(a,b)=>Math.abs(a-b)<1e-12;
      return Object.entries({
        'Zero mass gives equal clock rates':near(q(0,1),1),
        'Lower stationary clock accumulates less time':q(1,1)<1 && q(1,1)>0,
        'More mass increases the clock difference':q(1,1)<q(.5,1),
        'Moving both clocks outward reduces the difference':q(1,2.5)>q(1,1),
        'Ratio matches analytic Schwarzschild value':near(q(1,1),Math.sqrt(57/59)),
        'Clock hand motion stays positive':1-12*(1-q(1,1))>0,
      }).map(([name,pass])=>({name,pass}));
    },
    checks() {
      const near = (a,b) => Math.abs(a-b) < 1e-10;
      const cases = {
        'No mass gives a straight ray': near(this.deviation(5,0,1),0),
        'Doubling mass doubles weak-field deflection': near(this.deflection(1,1),2*this.deflection(.5,1)),
        'Doubling passing distance halves deflection': near(this.deflection(.5,2),this.deflection(.5,1)/2),
        'Far-field slope agrees with 4m/b': Math.abs(this.slope(1e6,.7,1.25)+this.deflection(.7,1.25))<1e-9,
        'Bending points toward the mass': this.deviation(3,.7,1.25)<0,
        'Controls remain in the weak-field regime': (()=>{const mu=this.m(1),b=1,X=7.5,p=this.lightPath(mu,b,-X,X,2000),a=p.at(-1),c=p.at(-2),bend=-Math.atan2(a[1]-c[1],a[0]-c[0]);
          return Math.abs(bend/(4*mu/b*X/Math.hypot(X,b))-1)<.04;})(),
        'Flat mesh when there is no mass': this.meshHeight(0,3)===0 && this.lightPath(0,1).every(p=>p[1]===1),
        'Mesh distances equal light travel time': [.5,1,3,7].every(R=>{const mu=.15,d=1e-5,dz=this.meshHeight(mu,R+d)-this.meshHeight(mu,R);
          return Math.abs(Math.hypot(d,dz)-(1+2*mu/R)*d)<1e-8;}),
        'Straightest mesh line bends by 4m/b for a light mass': (()=>{const mu=1e-4,b=1.25,X=7.5,p=this.lightPath(mu,b,-X,X,2000),
          a=p.at(-1),c=p.at(-2),bend=-Math.atan2(a[1]-c[1],a[0]-c[0]);return Math.abs(bend/(4*mu/b*X/Math.hypot(X,b))-1)<.02;})(),
        'Mesh light path bends toward the mass': this.lightPath(.15,1).at(-1)[1]<1,
      };
      return Object.entries(cases).map(([name,pass])=>({name,pass}));
    }
  };
  root.Physics = Physics;
  if (typeof module !== 'undefined') module.exports = Physics;
})(typeof window === 'undefined' ? globalThis : window);
