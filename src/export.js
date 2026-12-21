// Export: CSV, JSON (backup/import) and an Apple Health file for an iOS Shortcut.
// A web page cannot write to HealthKit; the Shortcut "Tikka → Terveys" reads the file, logs
// "Alcoholic Beverages" samples (one per drink, value = standard drinks) and opens the `paluu` URL to confirm.
import { ANNOS_G } from './bac.js';

const pvm = (t) => new Date(t).toISOString();
const paikallinen = (t) => {
  const d = new Date(t);
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;
};

function lataaTiedosto(nimi, sisalto, tyyppi) {
  const blob = new Blob([sisalto], { type: tyyppi });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nimi;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return blob;
}

const csvSolu = (v) => {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export function csv(juomat) {
  const rivit = [['aika', 'juoma', 'tilavuus_ml', 'alkoholi_pct', 'alkoholi_g', 'annokset', 'lahde', 'aikavali', 'apple_terveyteen']];
  for (const j of [...juomat].sort((a, b) => a.t - b.t)) {
    rivit.push([paikallinen(j.t), j.nimi, j.ml, String(j.pct).replace('.', ','), j.g.toFixed(1).replace('.', ','),
      (j.g / ANNOS_G).toFixed(2).replace('.', ','), j.lahde || '', j.vali ? `${paikallinen(j.vali[0])}–${paikallinen(j.vali[1])}` : '',
      j.terveys ? paikallinen(j.terveys) : '']);
  }
  // semicolon + BOM: opens correctly in Finnish Excel / Numbers
  return lataaTiedosto(`tikka-juomat-${paikallinen(Date.now()).slice(0, 10)}.csv`, '﻿' + rivit.map((r) => r.map(csvSolu).join(';')).join('\n'), 'text/csv');
}

export function json(juomat, profiili) {
  const data = { sovellus: 'Tikka', versio: 1, viety: pvm(Date.now()), profiili, juomat };
  return lataaTiedosto(`tikka-varmuuskopio-${paikallinen(Date.now()).slice(0, 10)}.json`, JSON.stringify(data, null, 1), 'application/json');
}

/**
 * Apple Health file for the Shortcut "Tikka → Terveys". `paluu` is the URL the Shortcut opens at the end
 * (Tikka then marks the batch as exported). Uses the Web Share sheet when available (https), else downloads.
 */
export async function terveys(juomat, era, paluu) {
  const lista = [...juomat].sort((a, b) => a.t - b.t).map((j) => ({
    aika: pvm(j.t), annokset: Math.round(j.g / ANNOS_G * 100) / 100, grammat: Math.round(j.g * 10) / 10, juoma: j.nimi, id: j.id,
  }));
  const sisalto = JSON.stringify({ tyyppi: 'tikka-terveys', era, paluu, maara: lista.length, juomat: lista });
  const nimi = 'tikka-terveys.json';
  const file = new File([sisalto], nimi, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Tikka → Apple Terveys' }); return 'jaettu'; } catch (e) {
      if (e.name === 'AbortError') return 'peruttu';
    }
  }
  lataaTiedosto(nimi, sisalto, 'application/json');
  return 'ladattu';
}
