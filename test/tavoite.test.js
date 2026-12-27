import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kokoVaihtoehdot, viikonAlku, viikonAnnokset, viikot } from '../src/tavoite.js';

const pv = (s) => new Date(s).getTime();

test('week starts on Monday 00:00 local time', () => {
  assert.equal(viikonAlku(pv('2026-12-27T15:00')), pv('2026-12-21T00:00'));   // Sunday -> previous Monday
  assert.equal(viikonAlku(pv('2026-12-28T00:30')), pv('2026-12-28T00:00'));   // Monday
});

test('this week counts drinks from Monday on only', () => {
  const j = [{ t: pv('2026-12-20T20:00'), g: 24 }, { t: pv('2026-12-21T19:00'), g: 12 }, { t: pv('2026-12-27T12:00'), g: 18 }];
  assert.equal(viikonAnnokset(j, pv('2026-12-27T15:00')), 2.5);
});

test('weeks in a range, full weeks flagged', () => {
  const w = viikot([{ t: pv('2026-12-16T20:00'), g: 120 }], pv('2026-12-10T00:00'), pv('2026-12-27T23:59:59.999'));
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.taysi), [false, true, true]);
  assert.equal(w[1].annokset, 10);
});

test('size presets: wine glasses and half a bottle, fractions of a box', () => {
  const v = kokoVaihtoehdot({ tyyppi: 'viini', nimi: 'Viinipullo', pakkaus: 750 });
  assert.ok(v.some(([ml, l]) => ml === 375 && l === '½ pulloa'));
  assert.ok(v.some(([ml, l]) => ml === 160 && l === 'Lasi 16 cl'));
  assert.equal(v.filter(([ml]) => ml === 750).length, 1);
  const box = kokoVaihtoehdot({ tyyppi: 'punaviinit', nimi: 'Hanapakkaus', pakkaus: 3000 });
  assert.ok(box.some(([ml]) => ml === 1500) && box.some(([ml]) => ml === 160));
  assert.deepEqual(kokoVaihtoehdot({ tyyppi: 'vakevat', pakkaus: 40 }).map(([ml]) => ml), [20, 40, 60, 80]);
  assert.ok(kokoVaihtoehdot({ tyyppi: 'olut', pakkaus: 330 }).some(([ml]) => ml === 568));
});
