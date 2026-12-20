import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { alkoTuotteet, lueXlsx } from '../src/xlsx.js';

// Build a minimal xlsx (zip with sharedStrings + sheet1) shaped like Alko's price list.
function zip(files) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameB = Buffer.from(name), data = deflateRawSync(Buffer.from(text));
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt16LE(nameB.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt16LE(nameB.length, 28);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, nameB, data);
    centrals.push(ch, nameB);
    offset += 30 + nameB.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

const strings = ['Alkon hinnasto', 'Numero', 'Nimi', 'Valmistaja', 'Pullokoko', 'Hinta', 'Tyyppi', 'Alkoholi-%',
  'Karhu III', 'Sinebrychoff', '0,33 l', 'oluet', 'Koskenkorva Viina', 'Altia', '0,5 l', 'viinat', 'Pommac', '0,33 l', 'alkoholittomat'];
const sst = `<sst>${strings.map((s) => `<si><t>${s.replace('&', '&amp;')}</t></si>`).join('')}</sst>`;
const s = (i) => `t="s"><v>${i}</v>`;
const sheet = `<worksheet><sheetData>
<row r="1"><c r="A1" ${s(0)}</c></row>
<row r="4"><c r="A4" ${s(1)}</c><c r="B4" ${s(2)}</c><c r="C4" ${s(3)}</c><c r="D4" ${s(4)}</c><c r="E4" ${s(5)}</c><c r="F4" ${s(6)}</c><c r="G4" ${s(7)}</c></row>
<row r="5"><c r="A5"><v>701234</v></c><c r="B5" ${s(8)}</c><c r="C5" ${s(9)}</c><c r="D5" ${s(10)}</c><c r="E5"><v>2.19</v></c><c r="F5" ${s(11)}</c><c r="G5"><v>4.6</v></c></row>
<row r="6"><c r="A6"><v>1</v></c><c r="B6" ${s(12)}</c><c r="C6" ${s(13)}</c><c r="D6" ${s(14)}</c><c r="E6"><v>19.98</v></c><c r="F6" ${s(15)}</c><c r="G6"><v>38</v></c></row>
<row r="7"><c r="A7"><v>2</v></c><c r="B7" ${s(16)}</c><c r="D7" ${s(17)}</c><c r="F7" ${s(18)}</c><c r="G7"><v>0</v></c></row>
</sheetData></worksheet>`;

test('reads Alko-shaped xlsx and skips non-alcoholic products', async () => {
  const rows = await lueXlsx(zip({ 'xl/sharedStrings.xml': sst, 'xl/worksheets/sheet1.xml': sheet }));
  const t = alkoTuotteet(rows);
  assert.equal(t.length, 2);
  assert.deepEqual(t[0], { id: 'alko:701234', nimi: 'Karhu III', valmistaja: 'Sinebrychoff', ml: 330, pct: 4.6, tyyppi: 'oluet', hinta: 2.19, lahde: 'Alko' });
  assert.equal(t[1].ml, 500);
  assert.equal(t[1].pct, 38);
});
