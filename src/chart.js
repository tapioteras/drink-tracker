// Small dependency-free SVG charts.
const z = (n) => String(n).padStart(2, '0');
export const klo = (t) => { const d = new Date(t); return `${z(d.getHours())}.${z(d.getMinutes())}`; };
export const pv = (t) => { const d = new Date(t); return `${d.getDate()}.${d.getMonth() + 1}.`; };
const fi = (x, d = 2) => x.toFixed(d).replace('.', ',');

/** Promille curve with 0.5 ‰ line, now-marker and hover-free labels. */
export function promilleKayra(sim, nyt, leveys = 600, korkeus = 150) {
  const ps = sim.pisteet;
  if (!ps.length) return '<p class="tyhja">Ei juomia viimeisen 48 tunnin aikana.</p>';
  const t0 = ps[0].t, t1 = Math.max(ps[ps.length - 1].t, nyt);
  const pmax = Math.max(0.6, sim.huippu.p * 1.15);
  const x = (t) => 8 + (t - t0) / (t1 - t0 || 1) * (leveys - 16);
  const y = (p) => korkeus - 22 - p / pmax * (korkeus - 34);
  const step = Math.max(1, Math.floor(ps.length / 300));
  const d = ps.filter((_, i) => i % step === 0 || i === ps.length - 1).map((q, i) => `${i ? 'L' : 'M'}${x(q.t).toFixed(1)} ${y(q.p).toFixed(1)}`).join(' ');
  const tunnit = [];
  const h = new Date(t0); h.setMinutes(0, 0, 0);
  const vali = (t1 - t0) / 3600e3 > 14 ? 4 : 2;
  for (let t = h.getTime() + 3600e3; t < t1; t += 3600e3) if (new Date(t).getHours() % vali === 0) tunnit.push(t);
  const nytX = nyt >= t0 && nyt <= t1 ? x(nyt) : null;
  return `<svg viewBox="0 0 ${leveys} ${korkeus}" class="kayra" role="img" aria-label="Promillekäyrä, huippu ${fi(sim.huippu.p)} promillea klo ${klo(sim.huippu.t)}">
  <line x1="8" x2="${leveys - 8}" y1="${y(0.5)}" y2="${y(0.5)}" class="raja"/>
  <text x="${leveys - 10}" y="${y(0.5) - 4}" text-anchor="end" class="rajateksti">0,5 ‰</text>
  <path d="${d} L${x(ps[ps.length - 1].t)} ${y(0)} L${x(t0)} ${y(0)} Z" class="alue"/>
  <path d="${d}" class="viiva"/>
  ${tunnit.map((t) => `<text x="${x(t)}" y="${korkeus - 6}" text-anchor="middle" class="akseli">${z(new Date(t).getHours())}</text>`).join('')}
  ${nytX != null ? `<line x1="${nytX}" x2="${nytX}" y1="8" y2="${korkeus - 22}" class="nyt"/><text x="${nytX + 4}" y="16" class="akseli">nyt</text>` : ''}
  <circle cx="${x(sim.huippu.t)}" cy="${y(sim.huippu.p)}" r="5" class="huippu"/>
</svg>`;
}

/** Standard drinks per day bars. paivat: [{t (day start), annokset, huippu}] */
export function annosPylvaat(paivat, leveys = 600, korkeus = 190) {
  if (!paivat.length) return '';
  const max = Math.max(4, ...paivat.map((p) => p.annokset)) * 1.1;
  const bw = (leveys - 16) / paivat.length;
  const y = (v) => korkeus - 24 - v / max * (korkeus - 40);
  const nayta = Math.ceil(paivat.length / 8);
  return `<svg viewBox="0 0 ${leveys} ${korkeus}" class="pylvaat" role="img" aria-label="Annokset päivittäin">
  ${[2, 4, 6, 8, 10, 12].filter((v) => v < max).map((v) => `<line x1="8" x2="${leveys - 8}" y1="${y(v)}" y2="${y(v)}" class="ruudukko"/><text x="10" y="${y(v) - 3}" class="akseli">${v}</text>`).join('')}
  ${paivat.map((p, i) => {
    const h = Math.max(p.annokset > 0 ? 3 : 1.5, korkeus - 24 - y(p.annokset));
    const luokka = p.annokset === 0 ? 'nolla' : p.annokset >= 5 ? 'paljon' : 'vahan';
    return `<rect x="${8 + i * bw + bw * 0.12}" y="${korkeus - 24 - h}" width="${bw * 0.76}" height="${h}" rx="3" class="${luokka}"><title>${pv(p.t)} ${fi(p.annokset, 1)} annosta${p.huippu ? `, huippu ${fi(p.huippu)} ‰` : ''}</title></rect>`
      + (i % nayta === 0 ? `<text x="${8 + i * bw + bw / 2}" y="${korkeus - 7}" text-anchor="middle" class="akseli">${pv(p.t)}</text>` : '');
  }).join('')}
</svg>`;
}
