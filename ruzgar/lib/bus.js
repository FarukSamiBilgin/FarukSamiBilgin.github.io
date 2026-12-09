// Page-wide event bus linking simulations and 3-D models.
// Events in use:
//   'pmsg-params'  { Dg, Lstk, poles, slots, hm, g, ... }   generator designer → pmsg-radial model
//   'rotor-speed'  { rpm }                                   drive simulation → hawt / pmsg-radial models
//   'pq-point'     { P, Q } (per unit)                       P–Q chart → converter model
const subs = new Map(), lastVal = new Map();
export const bus = {
  on(ev, f) { if (!subs.has(ev)) subs.set(ev, new Set()); subs.get(ev).add(f); if (lastVal.has(ev)) f(lastVal.get(ev)); return () => subs.get(ev).delete(f); },
  emit(ev, v) { lastVal.set(ev, v); (subs.get(ev) || []).forEach(f => { try { f(v); } catch (e) { console.error(e); } }); }
};
