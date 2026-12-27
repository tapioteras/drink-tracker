// Drink catalog: generic presets + Open Food Facts snapshot (grocery stores) + imported Alko price list
// + live Open Food Facts search. Alko's list is imported by the user (xlsx from alko.fi) and kept in IndexedDB.
import { idbGet, idbSet } from './idb.js';
import { alkoTuotteet, lueXlsx } from './xlsx.js';

export const PERUSJUOMAT = [
  ['Olut III', 330, 4.7, 'olut'], ['Olut III', 500, 4.7, 'olut'], ['Olut IV A', 330, 5.5, 'olut'],
  ['Olut, vahva', 330, 7.5, 'olut'], ['Alkoholiton olut', 330, 0.5, 'olut'], ['Siideri', 330, 4.7, 'siideri'],
  ['Siideri', 500, 4.7, 'siideri'], ['Lonkero', 330, 5.5, 'lonkero'], ['Lonkero', 500, 5.5, 'lonkero'],
  ['Lonkero, vahva', 330, 7.5, 'lonkero'], ['Punaviini, lasi', 160, 13, 'viini'], ['Punaviini, pieni lasi', 120, 13, 'viini'],
  ['Valkoviini, lasi', 160, 12, 'viini'], ['Valkoviini, pieni lasi', 120, 12, 'viini'], ['Kuohuviini, lasi', 120, 11.5, 'viini'],
  ['Viinipullo', 750, 13, 'viini'], ['Viina, ravintola-annos', 40, 40, 'vakevat'], ['Shotti', 20, 40, 'vakevat'],
  ['Drinkki (4 cl väkevää)', 40, 40, 'drinkki'], ['Likööri', 40, 20, 'vakevat'], ['Glögi, vahva', 150, 15, 'viini'],
  ['Hard seltzer', 330, 4.5, 'lonkero'], ['Kossu-shotti', 40, 38, 'vakevat'], ['Jaloviina', 40, 38, 'vakevat'],
].map(([nimi, ml, pct, tyyppi]) => ({ id: `perus:${nimi}:${ml}`, nimi, ml, pct, tyyppi, lahde: 'Perus' }));

let kauppa = [], alko = [], alkoInfo = null;

export async function lataa(base) {
  try {
    const r = await fetch(base + 'data/kauppa-off.json');
    if (r.ok) kauppa = (await r.json()).tuotteet.filter((p) => p.ml);
  } catch { /* offline: presets still work */ }
  const a = await idbGet('alko');
  if (a) { alko = a.tuotteet; alkoInfo = { maara: a.tuotteet.length, tuotu: a.tuotu }; }
}

export const alkoTila = () => alkoInfo;

export async function tuoAlko(tiedosto) {
  const rivit = await lueXlsx(await tiedosto.arrayBuffer());
  const tuotteet = alkoTuotteet(rivit);
  if (tuotteet.length < 10) throw new Error('Tiedostosta löytyi vain ' + tuotteet.length + ' tuotetta');
  const tuotu = new Date().toISOString();
  await idbSet('alko', { tuotteet, tuotu });
  alko = tuotteet;
  alkoInfo = { maara: tuotteet.length, tuotu };
  return alkoInfo;
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9.,% ]/g, ' ');

function pisteet(t, sanat) {
  const h = norm(t.nimi + ' ' + (t.valmistaja || '') + ' ' + (t.tyyppi || '') + ' ' + t.ml + 'ml ' + (t.ml / 1000) + 'l');
  let s = 0;
  for (const w of sanat) {
    const i = h.indexOf(w);
    if (i < 0) return -1;
    s += i === 0 || h[i - 1] === ' ' ? 3 : 1;
  }
  if (t.lahde === 'Perus') s += 2;
  if (norm(t.nimi).startsWith(sanat[0])) s += 3;
  return s;
}

/** Search all local sources; omat = user's recent drinks (ranked first). */
export function hae(q, omat = [], max = 30) {
  const sanat = norm(q).split(/\s+/).filter(Boolean);
  const lahteet = [...omat.map((o) => ({ ...o, lahde: 'Viimeksi', id: 'oma:' + o.nimi + o.ml + o.pct })), ...PERUSJUOMAT, ...kauppa, ...alko];
  if (!sanat.length) return lahteet.slice(0, max);
  const osumat = [];
  const nahty = new Set();
  for (const t of lahteet) {
    const s = pisteet(t, sanat);
    const avain = t.nimi + '|' + t.ml + '|' + t.pct;
    if (s >= 0 && !nahty.has(avain)) { nahty.add(avain); osumat.push([s + (t.lahde === 'Viimeksi' ? 5 : 0), t]); }
  }
  return osumat.sort((a, b) => b[0] - a[0] || a[1].nimi.length - b[1].nimi.length).slice(0, max).map((x) => x[1]);
}

/** A drink defined by hand from the typed name; size and % are a sensible guess by type, edited before adding. */
export function omaJuoma(nimi) {
  const n = norm(nimi);
  const [ml, pct, tyyppi] = /kuohu|samppan|cava|prosecco/.test(n) ? [120, 11.5, 'viini']
    : /viini|wine|rose|glog/.test(n) ? [160, 12.5, 'viini']
    : /viina|vodka|kossu|konjak|viski|whisky|rommi|gin|likoori|shot/.test(n) ? [40, 40, 'vakevat']
    : /lonkero/.test(n) ? [330, 5.5, 'lonkero']
    : /siideri|cider/.test(n) ? [330, 4.7, 'siideri']
    : [330, 4.7, 'olut'];
  return { id: 'oma-uusi:' + nimi, nimi, ml, pct, tyyppi, lahde: 'Oma' };
}

/** Live Open Food Facts search (Finland, alcoholic beverages). */
export async function haeVerkosta(q, signal) {
  const u = new URL('https://world.openfoodfacts.org/cgi/search.pl');
  Object.entries({
    search_terms: q, json: 1, page_size: 20, tagtype_0: 'categories', tag_contains_0: 'contains', tag_0: 'alcoholic-beverages',
    fields: 'code,product_name,product_name_fi,brands,quantity,product_quantity,nutriments',
  }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { signal });
  if (!r.ok) return [];
  const d = await r.json();
  return (d.products || []).map((p) => {
    const q2 = String(p.quantity || '').toLowerCase().replace(',', '.');
    const m = /([\d.]+)\s*(ml|cl|dl|l)\b/.exec(q2);
    const ml = m ? Math.round(Number(m[1]) * { ml: 1, cl: 10, dl: 100, l: 1000 }[m[2]]) : Number(p.product_quantity) || null;
    const pct = p.nutriments?.alcohol ?? p.nutriments?.alcohol_100g;
    return { id: 'off:' + p.code, nimi: (p.product_name_fi || p.product_name || '').trim(), valmistaja: (p.brands || '').split(',')[0],
      ml, pct: pct > 0 ? Number(pct) : null, lahde: 'Verkko' };
  }).filter((p) => p.nimi && p.pct > 0.5 && p.ml);
}
