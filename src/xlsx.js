// Minimal .xlsx reader (first worksheet -> array of rows) without dependencies.
// Uses the ZIP central directory and DecompressionStream('deflate-raw') (browsers and Node 18+).

async function inflate(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function zipEntries(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Ei ZIP/XLSX-tiedosto');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const td = new TextDecoder();
  const entries = {};
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Viallinen ZIP-hakemisto');
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = td.decode(buf.subarray(p + 46, p + 46 + nlen));
    entries[name] = { method, csize, local };
    p += 46 + nlen + elen + clen;
  }
  return {
    has: (name) => name in entries,
    async text(name) {
      const e = entries[name];
      if (!e) return null;
      const lnlen = dv.getUint16(e.local + 26, true), lelen = dv.getUint16(e.local + 28, true);
      const start = e.local + 30 + lnlen + lelen;
      const raw = buf.subarray(start, start + e.csize);
      const data = e.method === 0 ? raw : await inflate(raw);
      return td.decode(data);
    },
  };
}

const unescape = (s) => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, c) => {
  const map = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
  if (map[c.toLowerCase()]) return map[c.toLowerCase()];
  return String.fromCodePoint(c[1].toLowerCase() === 'x' ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10));
});

function colIndex(ref) {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Read first sheet of an .xlsx file (ArrayBuffer/Uint8Array) -> rows (arrays of strings/numbers). */
export async function lueXlsx(data) {
  const buf = data instanceof Uint8Array ? data : new Uint8Array(data);
  const zip = zipEntries(buf);
  const shared = [];
  const ss = await zip.text('xl/sharedStrings.xml');
  if (ss) {
    for (const si of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      shared.push(unescape([...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join('')));
    }
  }
  const sheet = await zip.text('xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error('Taulukkoa ei löytynyt');
  const rows = [];
  for (const r of sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const type = /t="(\w+)"/.exec(attrs)?.[1];
      const inner = c[2] || '';
      let v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      if (type === 's') v = shared[Number(v)];
      else if (type === 'inlineStr') v = unescape([...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
      else if (type === 'str') v = v == null ? '' : unescape(v);
      else if (v != null && v !== '' && !isNaN(Number(v))) v = Number(v);
      row[ref ? colIndex(ref) : row.length] = v ?? '';
    }
    rows.push(row);
  }
  return rows;
}

const num = (v) => {
  if (typeof v === 'number') return v;
  const n = parseFloat(String(v ?? '').replace(',', '.').replace(/[^\d.]/g, ''));
  return isFinite(n) ? n : null;
};

/** Convert Alko price-list rows to compact catalog entries. */
export function alkoTuotteet(rows) {
  const h = rows.findIndex((r) => r && r.includes('Numero') && r.includes('Nimi'));
  if (h < 0) throw new Error('Alkon hinnaston otsikkoriviä (Numero, Nimi) ei löytynyt');
  const head = rows[h].map((x) => String(x ?? '').trim());
  const col = (...names) => head.findIndex((x) => names.some((n) => x.toLowerCase() === n.toLowerCase()));
  const c = {
    id: col('Numero'), nimi: col('Nimi'), valm: col('Valmistaja'), koko: col('Pullokoko'), hinta: col('Hinta'),
    tyyppi: col('Tyyppi'), alatyyppi: col('Alatyyppi'), pct: col('Alkoholi-%', 'Alkoholi %', 'Alkoholi'),
  };
  const out = [];
  for (const r of rows.slice(h + 1)) {
    if (!r || !r[c.nimi]) continue;
    const koko = num(r[c.koko]);
    const pct = num(r[c.pct]);
    if (!koko || pct == null || pct <= 0.5) continue;      // skip non-alcoholic
    out.push({
      id: 'alko:' + r[c.id], nimi: String(r[c.nimi]).trim(), valmistaja: c.valm >= 0 ? String(r[c.valm] || '') : '',
      ml: Math.round(koko * 1000), pct, tyyppi: [r[c.tyyppi], r[c.alatyyppi]].filter(Boolean).join(' / '),
      hinta: num(r[c.hinta]), lahde: 'Alko',
    });
  }
  return out;
}
