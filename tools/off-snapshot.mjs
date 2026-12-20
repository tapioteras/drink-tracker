// Fetch alcoholic beverages sold in Finland from Open Food Facts (ODbL) -> public/data/kauppa-off.json
// Usage: node tools/off-snapshot.mjs
import { writeFile } from 'node:fs/promises';

const UA = 'tikka-drink-tracker/1.0 (hobby project)';
const FIELDS = 'code,product_name,product_name_fi,brands,quantity,product_quantity,nutriments,stores,categories_tags';
const out = new Map();

function ml(p) {
  const pq = Number(p.product_quantity);
  const q = String(p.quantity || '').toLowerCase().replace(',', '.');
  let m = /([\d.]+)\s*(ml|cl|dl|l)\b/.exec(q);
  if (m) return Math.round(Number(m[1]) * { ml: 1, cl: 10, dl: 100, l: 1000 }[m[2]]);
  if (pq > 20 && pq < 5000) return Math.round(pq);
  return null;
}

for (let page = 1; page <= 20; page++) {
  const url = `https://world.openfoodfacts.org/api/v2/search?countries_tags_en=finland&categories_tags_en=alcoholic-beverages`
    + `&fields=${FIELDS}&page_size=100&page=${page}`;
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`OFF ${r.status}`);
  const d = await r.json();
  for (const p of d.products) {
    const pct = p.nutriments?.alcohol ?? p.nutriments?.alcohol_100g;
    const nimi = (p.product_name_fi || p.product_name || '').trim();
    if (!nimi || !(pct > 0.5)) continue;
    const tyyppi = (p.categories_tags || []).find((c) => /beers|ciders|wines|spirits|long-drinks|hard-seltzer/.test(c)) || '';
    out.set(p.code, { id: 'off:' + p.code, nimi, valmistaja: (p.brands || '').split(',')[0].trim(), ml: ml(p), pct: Number(pct),
      tyyppi: tyyppi.replace(/^en:/, ''), kaupat: p.stores || '', lahde: 'Kauppa' });
  }
  if (page * 100 >= d.count) break;
}
const lista = [...out.values()].sort((a, b) => a.nimi.localeCompare(b.nimi, 'fi'));
await writeFile(new URL('../public/data/kauppa-off.json', import.meta.url),
  JSON.stringify({ lahde: 'Open Food Facts (ODbL), https://world.openfoodfacts.org', haettu: new Date().toISOString(), tuotteet: lista }));
console.log('tuotteita', lista.length);
