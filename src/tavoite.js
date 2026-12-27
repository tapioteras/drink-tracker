// Weekly goal for standard drinks and size presets for fine-tuning a drink before adding it.
export const ANNOS = 12;   // g of alcohol in one Finnish standard drink

/** Monday 00:00 (local time) of the week that contains t. */
export function viikonAlku(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Standard drinks from Monday 00:00 of t's week up to t. */
export function viikonAnnokset(juomat, t = Date.now()) {
  const alku = viikonAlku(t);
  return juomat.reduce((s, j) => s + (j.t >= alku && j.t <= t ? j.g / ANNOS : 0), 0);
}

/** Full weeks (Mon–Sun) between alku and loppu with their totals, for comparing against the goal. */
export function viikot(juomat, alku, loppu) {
  const out = [];
  for (let a = viikonAlku(alku); a <= loppu; ) {
    const d = new Date(a); d.setDate(d.getDate() + 7);
    const l = d.getTime();
    out.push({ alku: a, annokset: juomat.reduce((s, j) => s + (j.t >= a && j.t < l ? j.g / ANNOS : 0), 0), taysi: a >= alku && l - 1 <= loppu });
    a = l;
  }
  return out;
}

const VIINI = /viini|wine|kuohu|samppan|glogi|glögi|cava|prosecco|rose|port|sherry/i;
const MIETO = /olut|oluet|siideri|lonkero|seltzer|juomasekoitu|long drink|beer|cider|ale|lager|ipa/i;
const VAKEVA = /vakev|väkev|viina|vodka|visk|whisk|rommi|gin|likoori|likööri|konjak|brandy|tequila|shot|drinkki|katker/i;

/**
 * Size presets for a drink: typical serving sizes by type, plus fractions of the package for bottles and
 * boxes (e.g. half a bottle of wine). Returns [[ml, label], ...] without duplicates, smallest first.
 */
export function kokoVaihtoehdot({ tyyppi = '', nimi = '', pakkaus }) {
  const s = `${tyyppi} ${nimi}`;
  let perus;
  if (VIINI.test(s)) perus = [[120, 'Lasi 12 cl'], [160, 'Lasi 16 cl'], [240, 'Iso lasi 24 cl'], [375, '½ pullo'], [750, 'Pullo']];
  else if (VAKEVA.test(s) || (pakkaus && pakkaus <= 100)) perus = [[20, '2 cl'], [40, '4 cl'], [60, '6 cl'], [80, '8 cl']];
  else if (MIETO.test(s) || !pakkaus || pakkaus <= 600) perus = [[330, '0,33 l'], [440, '0,44 l'], [500, '0,5 l'], [568, 'Tuoppi 0,568 l']];
  else perus = [];
  // Fractions of a bottle (up to 1 l) or a box / big bottle, e.g. half a bottle of wine.
  const pullo = pakkaus && pakkaus <= 1000, n = pullo ? 'pulloa' : 'pakkausta';
  const osat = pakkaus && pakkaus >= 700
    ? [[pakkaus / 4, `¼ ${n}`], [pakkaus / 3, `⅓ ${n}`], [pakkaus / 2, `½ ${n}`], [pakkaus * 3 / 4, `¾ ${n}`], [pakkaus, pullo ? 'Koko pullo' : 'Koko pakkaus']]
    : [];
  if (osat.length) perus = perus.filter(([ml]) => ml < 300);   // glasses stay, bottle sizes come from the package
  const nahty = new Set();
  return [...perus, ...osat]
    .map(([ml, l]) => [Math.round(ml), l])
    .filter(([ml]) => (nahty.has(ml) ? false : nahty.add(ml)))
    .sort((a, b) => a[0] - b[0]);
}

/** Step for the +/- buttons: small for spirits, bigger for long drinks. */
export const mlAskel = (ml) => (ml < 100 ? 10 : ml < 400 ? 20 : 50);
