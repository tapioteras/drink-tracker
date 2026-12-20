// Blood alcohol estimate: Watson total body water + Widmark-style distribution, first-order absorption,
// zero-order elimination. Results are estimates only (individual variation is large).

export const ETANOLI_TIHEYS = 0.789;   // g/ml
export const ANNOS_G = 12;            // Finnish standard drink (annos) = 12 g ethanol
const VERI_VESI = 0.8;                // water fraction of blood
const VERI_TIHEYS = 1.055;            // kg/l, Finnish promille is g/kg of blood
const KM = 0.02;                      // Michaelis constant for elimination, promille

/** Grams of ethanol in a drink. */
export function grammat(ml, pct) {
  return (ml * pct / 100) * ETANOLI_TIHEYS;
}

export const annokset = (g) => g / ANNOS_G;

/** Total body water (litres), Watson et al. 1980. */
export function kehonVesi({ sukupuoli, ika, pituus, paino }) {
  if (sukupuoli === 'nainen') return -2.097 + 0.1069 * pituus + 0.2466 * paino;
  return 2.447 - 0.09516 * ika + 0.1074 * pituus + 0.3362 * paino;
}

/** Promille (g/kg blood) per gram of ethanol in the body. */
export function promillePerGramma(profiili) {
  const tbw = Math.max(15, kehonVesi(profiili));
  return VERI_VESI / (tbw * VERI_TIHEYS);
}

/** Widmark r for display: body weight fraction that alcohol distributes into. */
export function widmarkR(profiili) {
  return 1 / (promillePerGramma(profiili) * profiili.paino);
}

/**
 * Simulate promille over time.
 * juomat: [{t: ms, g: grams}], profiili: {sukupuoli, ika, pituus, paino, palaminen (g/kg/h), ruoka (bool)}
 * Returns {pisteet: [{t, p}], huippu: {t, p}, nolla: ms|null, alle05: ms|null, alle02: ms|null}
 */
export function simuloi(juomat, profiili, { alku = null, askelMin = 2, maxTunnit = 72 } = {}) {
  const lista = juomat.filter((j) => j.g > 0).sort((a, b) => a.t - b.t);
  if (!lista.length) return { pisteet: [], huippu: null, nolla: null, alle05: null, alle02: null };
  const k = promillePerGramma(profiili);
  const poisto = (profiili.palaminen ?? 0.1) * profiili.paino;          // g/h
  const puoliaika = profiili.ruoka ? 20 : 8;                             // absorption half-life, min
  const ka = Math.LN2 / puoliaika;                                       // 1/min
  const dt = askelMin;
  const t0 = alku ?? lista[0].t;
  const loppuRaja = lista[lista.length - 1].t + maxTunnit * 3600e3;
  let vatsa = 0, keho = 0, i = 0;
  // drinks before t0 are absorbed/eliminated analytically-enough by simulating from the first drink
  let t = Math.min(t0, lista[0].t);
  const pisteet = [];
  let huippu = { t, p: 0 }, nolla = null, alle05 = null, alle02 = null;
  let edellinen = 0;
  while (t <= loppuRaja) {
    while (i < lista.length && lista[i].t <= t) vatsa += lista[i++].g;
    const imeytyy = vatsa * (1 - Math.exp(-ka * dt));
    vatsa -= imeytyy;
    // Michaelis–Menten elimination: full rate at normal levels, slows down at low concentrations (Km ~0.05 promille)
    const pNyt = keho * k;
    keho = Math.max(0, keho + imeytyy - poisto * dt / 60 * pNyt / (KM + pNyt));
    if (keho * k < 0.003 && vatsa < 0.05 && i >= lista.length) keho = 0;
    const p = keho * k;
    if (t >= t0) pisteet.push({ t, p });
    if (p > huippu.p) huippu = { t, p };
    if (i >= lista.length) {
      if (edellinen >= 0.5 && p < 0.5) alle05 = t;
      if (edellinen >= 0.2 && p < 0.2) alle02 = t;
      if (vatsa < 0.05 && keho <= 0) { nolla = t; break; }
    }
    edellinen = p;
    t += dt * 60e3;
  }
  return { pisteet, huippu, nolla, alle05, alle02 };
}

/** Promille at time t (interpolated from a simulation). */
export function promilleHetkella(sim, t) {
  const ps = sim.pisteet;
  if (!ps.length || t < ps[0].t) return 0;
  if (t >= ps[ps.length - 1].t) return sim.nolla && t >= sim.nolla ? 0 : ps[ps.length - 1].p;
  let lo = 0, hi = ps.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ps[m].t <= t) lo = m; else hi = m; }
  const a = ps[lo], b = ps[hi];
  return a.p + (b.p - a.p) * (t - a.t) / (b.t - a.t);
}

/** Drinks that still matter now: everything within the last 48 h (older ones have burned off). */
export function relevantit(juomat, nyt, tunnit = 48) {
  return juomat.filter((j) => j.t <= nyt + 6 * 3600e3 && j.t >= nyt - tunnit * 3600e3);
}

/** Spread n drinks evenly across an interval [alku, loppu]. */
export function levita(alku, loppu, n) {
  if (n <= 1 || loppu <= alku) return Array.from({ length: n }, () => alku + (loppu - alku) / 2);
  const v = (loppu - alku) / n;
  return Array.from({ length: n }, (_, i) => Math.round(alku + v * (i + 0.5)));
}
