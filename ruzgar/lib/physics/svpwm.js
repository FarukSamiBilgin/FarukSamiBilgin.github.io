// Space-vector PWM of a two-level three-phase voltage-source converter (pure functions, no DOM).
//
// Conventions. Switching state S = (Sa, Sb, Sc), Sx = 1 when the upper switch of leg x conducts.
// Space vector of a voltage set, amplitude-invariant:  V = (2/3)(v_a + v_b e^{j2π/3} + v_c e^{j4π/3}),
// so a balanced set of phase-voltage amplitude V̂ gives |V| = V̂.
// The eight states give six active vectors V1..V6 of length (2/3)Vdc at 0°, 60°, ..., 300° and two zero vectors V0 (000), V7 (111).
// Modulation index m = V̂ / (Vdc/2): sine-triangle PWM is linear up to m = 1, space-vector PWM up to m = 2/√3 = 1.1547
// (the circle inscribed in the hexagon has radius Vdc/√3).
// References: Holmes & Lipo, Pulse Width Modulation for Power Converters (2003), ch. 3 and 5;
//             Yazdani & Iravani, Voltage-Sourced Converters in Power Systems (2010), ch. 4.

export const SQ3 = Math.sqrt(3);
export const M_MAX_SVPWM = 2 / SQ3;
/** Switching states V0..V7 as [Sa, Sb, Sc]. */
export const STATES = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]];

/** Space vector (αβ) of switching state k for a DC voltage Vdc. */
export function stateVector(k, Vdc) {
  const [a, b, c] = STATES[k];
  return [2 / 3 * Vdc * (a - 0.5 * b - 0.5 * c), 2 / 3 * Vdc * (SQ3 / 2) * (b - c)];
}
/** Phase-to-neutral (load star point) voltages of switching state k: v_an = Vdc/3 (2Sa - Sb - Sc), ... */
export function phaseVoltages(k, Vdc) {
  const [a, b, c] = STATES[k];
  return [Vdc / 3 * (2 * a - b - c), Vdc / 3 * (2 * b - a - c), Vdc / 3 * (2 * c - a - b)];
}

/** Sector 1..6 of an angle (rad): sector n covers [(n-1)·60°, n·60°). */
export function sectorOf(theta) {
  const th = ((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return Math.min(6, Math.floor(th / (Math.PI / 3)) + 1);
}

/**
 * Dwell times for a reference vector (Va, Vb) in a switching period Ts.
 *   T1 = Ts (√3 |V|/Vdc) sin(60° − θ'),   T2 = Ts (√3 |V|/Vdc) sin θ',   T0 = Ts − T1 − T2
 * θ' is the angle inside the sector. T1 belongs to V_n, T2 to V_{n+1}. Beyond the hexagon (T1+T2 > Ts)
 * the vector is pulled onto the hexagon edge with its angle kept (overmodulation mode I) and T0 = 0.
 */
export function dwell(Va, Vb, Vdc, Ts) {
  const mag = Math.hypot(Va, Vb), theta = Math.atan2(Vb, Va);
  const n = sectorOf(theta), thp = ((theta + 2 * Math.PI) % (2 * Math.PI)) - (n - 1) * Math.PI / 3;
  const k = SQ3 * mag / Vdc;
  let T1 = Ts * k * Math.sin(Math.PI / 3 - thp), T2 = Ts * k * Math.sin(thp), over = false;
  if (T1 + T2 > Ts) { const s = Ts / (T1 + T2); T1 *= s; T2 *= s; over = true; }
  return { sector: n, T1, T2, T0: Ts - T1 - T2, mag, theta, thetaPrime: thp, m: 2 * mag / Vdc, over };
}

/**
 * Seven-segment symmetric sequence of one period: 0 - A - B - 7 - B - A - 0, durations T0/4, Ta/2, Tb/2, T0/2, Tb/2, Ta/2, T0/4.
 * Odd sectors start with the one-bit vector V_n (time T1), even sectors with V_{n+1} (time T2), so only one leg switches
 * at a time. Returns [{ k: state index, t: duration }, ...].
 */
export function sequence7(d) {
  const a = d.sector, b = d.sector % 6 + 1;
  const first = a % 2 === 1 ? { k: a, t: d.T1 } : { k: b, t: d.T2 };
  const second = a % 2 === 1 ? { k: b, t: d.T2 } : { k: a, t: d.T1 };
  return [{ k: 0, t: d.T0 / 4 }, { k: first.k, t: first.t / 2 }, { k: second.k, t: second.t / 2 }, { k: 7, t: d.T0 / 2 },
    { k: second.k, t: second.t / 2 }, { k: first.k, t: first.t / 2 }, { k: 0, t: d.T0 / 4 }];
}

/** Average vector produced by a sequence over its period: Σ t_i V_i / Ts. */
export function averageVector(seq, Vdc) {
  let x = 0, y = 0, T = 0;
  for (const s of seq) { const v = stateVector(s.k, Vdc); x += s.t * v[0]; y += s.t * v[1]; T += s.t; }
  return [x / T, y / T];
}
/** Leg duty ratios (fraction of the period with Sx = 1) of a sequence. */
export function dutiesOf(seq) {
  const d = [0, 0, 0]; let T = 0;
  for (const s of seq) { T += s.t; for (let j = 0; j < 3; j++) d[j] += STATES[s.k][j] * s.t; }
  return d.map(v => v / T);
}
/** Switching state at time fraction u in [0,1) of a sequence. */
export function stateAt(seq, u) {
  let T = 0; for (const s of seq) T += s.t;
  let acc = 0; const x = u * T;
  for (const s of seq) { acc += s.t; if (x < acc) return s.k; }
  return seq[seq.length - 1].k;
}

/** Sine-triangle PWM duties for phase angle θ and modulation index m (no zero-sequence injection). */
export function spwmDuties(theta, m) {
  return [0, 1, 2].map(j => 0.5 + 0.5 * m * Math.cos(theta - j * 2 * Math.PI / 3));
}
/**
 * Duties of space-vector PWM written as sine PWM with a zero-sequence term:
 *   d_x = 1/2 + (v_x - (max(v) + min(v))/2)/Vdc,
 * equal to the duties of the symmetric 7-segment sequence in the linear range (tested).
 */
export function svpwmDuties(theta, m) {
  const v = [0, 1, 2].map(j => 0.5 * m * Math.cos(theta - j * 2 * Math.PI / 3));       // v_x / Vdc
  const v0 = -(Math.max(...v) + Math.min(...v)) / 2;
  return v.map(x => 0.5 + x + v0);
}

/**
 * Peak-to-peak ripple of the phase current (A) for a series inductance L with the load voltage equal to the
 * reference: the integral of (v_an(t) − v_ref,a) over the seven segments of one period, v_an from the switching states.
 */
export function rippleSegments(d, Vdc, Ts, L, Va, Vb) {
  const seq = sequence7(d), vref = [Va, -0.5 * Va + SQ3 / 2 * Vb, -0.5 * Va - SQ3 / 2 * Vb];
  let i = 0, lo = 0, hi = 0;
  for (const s of seq) { i += (phaseVoltages(s.k, Vdc)[0] - vref[0]) * s.t / L; lo = Math.min(lo, i); hi = Math.max(hi, i); }
  return hi - lo;
}
/** Ripple (pp, A) of phase a over an electrical cycle at modulation index m: returns { max, rms-like mean }. */
export function rippleMax(m, Vdc, fsw, L, n = 720) {
  const Ts = 1 / fsw; let mx = 0;
  for (let i = 0; i < n; i++) {
    const th = 2 * Math.PI * (i + 0.5) / n, V = m * Vdc / 2, Va = V * Math.cos(th), Vb = V * Math.sin(th);
    const d = dwell(Va, Vb, Vdc, Ts); mx = Math.max(mx, rippleSegments(d, Vdc, Ts, L, Va, Vb));
  }
  return mx;
}

/**
 * Waveforms over one electrical period, N switching periods: instantaneous phase voltage v_an(t) and line voltage v_ab(t)
 * from the switching states of space-vector PWM (mode 'svpwm') or sine-triangle PWM (mode 'spwm', symmetric carrier).
 * Also the per-period averages (pole-voltage average v_a0 − Vdc/2 and phase reference).
 * Returns arrays of [angle, value] pairs with `per` samples per switching period.
 */
export function waveforms(m, Vdc, N = 24, mode = 'svpwm', per = 24) {
  const van = [], vab = [], pole = [], ref = [];
  for (let j = 0; j < N; j++) {
    const thc = 2 * Math.PI * (j + 0.5) / N;
    let duty, seq;
    if (mode === 'svpwm') {
      const V = m * Vdc / 2, d = dwell(V * Math.cos(thc), V * Math.sin(thc), Vdc, 1); seq = sequence7(d); duty = dutiesOf(seq);
    } else duty = spwmDuties(thc, Math.min(m, 1.0));
    // SPWM carrier comparison: leg x high while carrier (triangle, 0 at the ends) < duty; reproduce the symmetric centre-aligned pattern
    for (let i = 0; i < per; i++) {
      const u = (i + 0.5) / per, th = 2 * Math.PI * (j + u) / N;
      let S;
      if (mode === 'svpwm') S = STATES[stateAt(seq, u)];
      else { const tri = u < 0.5 ? 2 * u : 2 - 2 * u; S = duty.map(d => (d > tri ? 1 : 0)); }
      const vp = [Vdc / 3 * (2 * S[0] - S[1] - S[2]), Vdc / 3 * (2 * S[1] - S[0] - S[2])];
      van.push([th, vp[0]]); vab.push([th, Vdc * (S[0] - S[1])]);
    }
    pole.push([2 * Math.PI * (j + 0.5) / N, (duty[0] - 0.5) * Vdc]);
    ref.push([2 * Math.PI * (j + 0.5) / N, 0.5 * m * Vdc * Math.cos(thc)]);
  }
  return { van, vab, pole, ref };
}
