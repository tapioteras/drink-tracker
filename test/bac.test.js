import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grammat, kehonVesi, levita, promilleHetkella, simuloi, widmarkR } from '../src/bac.js';

const mies = { sukupuoli: 'mies', ika: 40, pituus: 180, paino: 80, palaminen: 0.1, ruoka: false };
const nainen = { sukupuoli: 'nainen', ika: 40, pituus: 165, paino: 60, palaminen: 0.1, ruoka: false };
const H = 3600e3;

test('grams of ethanol', () => {
  assert.equal(Math.round(grammat(330, 4.7) * 10) / 10, 12.2);
  assert.equal(Math.round(grammat(40, 40) * 10) / 10, 12.6);
});

test('Watson body water and Widmark r are in the usual range', () => {
  assert.ok(Math.abs(kehonVesi(mies) - 44.9) < 0.2);
  const rm = widmarkR(mies), rn = widmarkR(nainen);
  assert.ok(rm > 0.6 && rm < 0.8, String(rm));
  assert.ok(rn > 0.55 && rn < 0.7, String(rn));
});

test('one standard drink, 80 kg man: peak about 0.1-0.2 promille, gone in about 2 h', () => {
  const sim = simuloi([{ t: 0, g: 12 }], mies);
  assert.ok(sim.huippu.p > 0.11 && sim.huippu.p < 0.2, String(sim.huippu.p));
  const tunnit = sim.nolla / H;
  assert.ok(tunnit > 1.5 && tunnit < 2.6, String(tunnit));
});

test('six drinks in three hours: above 0.5, below 0.5 before zero, elimination ~8 g/h', () => {
  const juomat = levita(0, 3 * H, 6).map((t) => ({ t, g: 12 }));
  const sim = simuloi(juomat, mies);
  assert.ok(sim.huippu.p > 0.6 && sim.huippu.p < 1.2, String(sim.huippu.p));
  assert.ok(sim.alle05 < sim.nolla);
  // 72 g at 8 g/h -> ~9 h plus the slower low-concentration tail
  assert.ok(sim.nolla / H > 9 && sim.nolla / H < 11.5, String(sim.nolla / H));
});

test('woman reaches higher promille than man from the same amount', () => {
  const a = simuloi([{ t: 0, g: 24 }], mies).huippu.p;
  const b = simuloi([{ t: 0, g: 24 }], nainen).huippu.p;
  assert.ok(b > a * 1.3);
});

test('food slows absorption and lowers the peak', () => {
  const tyhja = simuloi([{ t: 0, g: 36 }], mies).huippu.p;
  const ruoka = simuloi([{ t: 0, g: 36 }], { ...mies, ruoka: true }).huippu.p;
  assert.ok(ruoka < tyhja);
});

test('interpolation and spreading', () => {
  const sim = simuloi([{ t: 0, g: 24 }], mies);
  assert.equal(promilleHetkella(sim, -1), 0);
  assert.ok(promilleHetkella(sim, H) > 0);
  assert.equal(promilleHetkella(sim, sim.nolla + H), 0);
  assert.deepEqual(levita(0, 4, 2), [1, 3]);
});
