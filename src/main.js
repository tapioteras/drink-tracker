import './style.css';
import { ANNOS_G, grammat, levita, promilleHetkella, relevantit, simuloi, widmarkR } from './bac.js';
import { alkoTila, hae, haeVerkosta, lataa, omaJuoma, tuoAlko } from './catalog.js';
import { annosPylvaat, klo, promilleKayra, pv } from './chart.js';
import * as vienti from './export.js';
import { maskotti } from './mascot.js';
import * as S from './store.js';
import { kokoVaihtoehdot, mlAskel, viikonAnnokset, viikot } from './tavoite.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fi = (x, d = 1) => Number(x).toFixed(d).replace('.', ',');
const z = (n) => String(n).padStart(2, '0');
const paikallinenInput = (t) => { const d = new Date(t); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
const vrkAlku = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const kokoTeksti = (ml) => ml >= 1000 ? fi(ml / 1000, 2).replace(/,?0+$/, '') + ' l' : ml >= 100 ? fi(ml / 1000, 2).replace(/0$/, '') + ' l' : ml / 10 + ' cl';
const paivaJaKlo = (t) => (vrkAlku(t) === vrkAlku(Date.now()) ? '' : pv(t) + ' ') + klo(t);

let nakyma = 'tanaan';
let valittu = null;              // drink chosen from search
let aikaTila = 'nyt';            // nyt | aika | vali
let historiaVali = 14;
let verkkoHaku = null;

// ---------------------------------------------------------------- Tänään
function tilanne() {
  const nyt = Date.now();
  const { profiili } = S.haeTila();
  const sim = simuloi(relevantit(S.juomat(), nyt), profiili);
  return { nyt, sim, p: promilleHetkella(sim, nyt) };
}

function renderOtsikko() {
  const { nyt, sim, p } = tilanne();
  let rivi;
  if (p <= 0.005 && !(sim.nolla > nyt)) rivi = 'Ei alkoholia veressä';
  else {
    rivi = sim.nolla ? `Selvä noin klo ${paivaJaKlo(sim.nolla)}` : 'Selviämisaika yli 72 h';
    if (p >= 0.5 && sim.alle05 > nyt) rivi += ` · alle 0,5 ‰ klo ${paivaJaKlo(sim.alle05)}`;
  }
  $('#otsikko-tila').innerHTML = `
    ${maskotti(p)}
    <div class="lukema">
      <div class="pieni">Arvioitu promille nyt</div>
      <div class="iso" aria-live="polite">${fi(p, 2)} ‰</div>
      <div class="rivi">${rivi}</div>
    </div>`;
  $('#kayra').innerHTML = promilleKayra(sim, nyt) + (sim.huippu ? `<p class="selite">Huippu ${fi(sim.huippu.p, 2)} ‰ klo ${paivaJaKlo(sim.huippu.t)} · katkoviiva 0,5 ‰</p>` : '');
}

function viimeisimmat() {
  const nahty = new Map();
  for (const j of [...S.juomat()].sort((a, b) => b.t - a.t)) {
    const k = j.nimi + j.ml + j.pct;
    if (!nahty.has(k)) nahty.set(k, { nimi: j.nimi, ml: j.ml, pct: j.pct, tyyppi: j.tyyppi });
    if (nahty.size >= 8) break;
  }
  return [...nahty.values()];
}

function tulosRivi(t, i) {
  const g = grammat(t.ml, t.pct);
  return `<li><button class="tulos" data-i="${i}">
    <span class="tagi ${t.lahde === 'Alko' ? 'alko' : t.lahde === 'Viimeksi' || t.lahde === 'Oma' ? 'oma' : 'kauppa'}">${esc(t.lahde === 'Perus' ? 'Yleinen' : t.lahde === 'Oma' ? 'Oma juoma' : t.lahde)}</span>
    <span class="nimi"><b>${esc(t.nimi)}</b><small>${kokoTeksti(t.ml)} · ${fi(t.pct)} % · ${fi(g / ANNOS_G, 1)} annosta${t.valmistaja ? ' · ' + esc(t.valmistaja) : ''}</small></span>
    <span class="plus" aria-hidden="true">+</span></button></li>`;
}

let tulokset = [];
function renderHaku() {
  const q = $('#haku').value;
  tulokset = hae(q, viimeisimmat(), q.trim() ? 12 : 6);
  // Always offer a hand-defined drink with the typed name (size and % editable in the next step).
  if (q.trim()) tulokset.push(omaJuoma(q.trim()));
  $('#tulokset').innerHTML = tulokset.map(tulosRivi).join('')
    + (q.trim() && !alkoTila() ? '<li class="verkko"><button class="linkki" data-n="profiili">Alkon tuotteita ei ole vielä haussa – tuo Alkon hinnasto Profiili-sivulla</button></li>' : '')
    + (q.trim().length >= 3 ? '<li id="verkko-tulokset" class="verkko">Haetaan kaupan tuotteita verkosta…</li>' : '');
  if (q.trim().length >= 3) haeVerkko(q.trim());
}

function haeVerkko(q) {
  verkkoHaku?.abort();
  verkkoHaku = new AbortController();
  const signal = verkkoHaku.signal;
  setTimeout(async () => {
    if (signal.aborted) return;
    try {
      const nimet = new Set(tulokset.map((t) => t.nimi.toLowerCase()));
      const lisaa = (await haeVerkosta(q, signal)).filter((t) => !nimet.has(t.nimi.toLowerCase())).slice(0, 6);
      const li = $('#verkko-tulokset');
      if (!li) return;
      if (!lisaa.length) { li.textContent = 'Ei lisätuloksia Open Food Factsista.'; return; }
      const alku = tulokset.length;
      tulokset.push(...lisaa);
      li.outerHTML = lisaa.map((t, i) => tulosRivi(t, alku + i)).join('');
    } catch (e) {
      if (e.name !== 'AbortError') { const li = $('#verkko-tulokset'); if (li) li.textContent = 'Verkkohaku ei onnistunut.'; }
    }
  }, 350);
}

function renderValinta() {
  const el = $('#valinta');
  if (!valittu) { el.hidden = true; return; }
  el.hidden = false;
  const nyt = Date.now();
  const alku = valittu.alku ?? nyt - 2 * 3600e3, loppu = valittu.loppu ?? nyt;
  el.innerHTML = `
    <div class="valinta-otsikko"><b>${esc(valittu.nimi)}</b><button class="linkki" id="peru">Peru</button></div>
    <label class="leveä">Nimi<input id="v-nimi" type="text" maxlength="80" value="${esc(valittu.nimi)}" autocomplete="off"></label>
    <div class="kentat">
      <label>Määrä<input id="v-maara" type="number" min="1" max="50" value="${valittu.maara ?? 1}" inputmode="numeric"></label>
      <label>Koko (ml)<input id="v-ml" type="number" min="10" max="5000" step="10" value="${valittu.ml}" inputmode="numeric"></label>
      <label>Alkoholi %<input id="v-pct" type="number" min="0.5" max="80" step="0.1" value="${valittu.pct}" inputmode="decimal"></label>
    </div>
    <div class="saato" role="group" aria-label="Hienosäätö">
      <span>Koko</span><button class="askel" data-saato="ml" data-suunta="-1" aria-label="Pienempi koko">−</button><button class="askel" data-saato="ml" data-suunta="1" aria-label="Suurempi koko">+</button>
      <span>Vahvuus</span><button class="askel" data-saato="pct" data-suunta="-1" aria-label="Miedompi">−</button><button class="askel" data-saato="pct" data-suunta="1" aria-label="Vahvempi">+</button>
    </div>
    <div class="napit pienet" role="group" aria-label="Valmiit koot">
      ${kokoVaihtoehdot(valittu).map(([ml, l]) => `<button class="pilleri ${Number(valittu.ml) === ml ? 'valittu' : ''}" data-koko="${ml}">${l}</button>`).join('')}
    </div>
    <div class="napit" role="group" aria-label="Milloin juotu">
      ${[['nyt', 'Juuri nyt'], ['aika', 'Tarkka aika'], ['vali', 'Aikavälillä']].map(([k, l]) =>
        `<button class="pilleri ${aikaTila === k ? 'valittu' : ''}" data-aika="${k}" aria-pressed="${aikaTila === k}">${l}</button>`).join('')}
    </div>
    ${aikaTila === 'aika' ? `<label class="leveä">Juotu<input id="v-aika" type="datetime-local" value="${paikallinenInput(valittu.aika ?? nyt)}"></label>` : ''}
    ${aikaTila === 'vali' ? `
      <div class="napit pienet">
        <button class="pilleri" data-vali="2h">Viimeiset 2 h</button>
        <button class="pilleri" data-vali="ilta">Tänä iltana 18–</button>
        <button class="pilleri" data-vali="eilen">Eilen illalla 19–24</button>
      </div>
      <div class="kentat kaksi">
        <label>Alkaen<input id="v-alku" type="datetime-local" value="${paikallinenInput(alku)}"></label>
        <label>Päättyen<input id="v-loppu" type="datetime-local" value="${paikallinenInput(loppu)}"></label>
      </div>
      <p class="selite">Juomat jaetaan tasaisesti aikavälille.</p>` : ''}
    <p class="selite" id="v-yhteenveto"></p>
    <button class="ensisijainen" id="lisaa">Lisää</button>`;
  paivitaYhteenveto();
}

function lueValinta() {
  const maara = Math.max(1, Math.min(50, parseInt($('#v-maara').value, 10) || 1));
  const ml = Number($('#v-ml').value) || valittu.ml;
  const pct = Number(String($('#v-pct').value).replace(',', '.')) || valittu.pct;
  const nimi = ($('#v-nimi')?.value ?? '').trim() || valittu.nimi;
  return { maara, ml, pct, nimi, g: grammat(ml, pct) };
}

function paivitaYhteenveto() {
  const { maara, ml, g } = lueValinta();
  const tavoite = S.haeTila().profiili.viikkotavoite;
  const viikko = viikonAnnokset(S.juomat()) + maara * g / ANNOS_G;
  $('#v-yhteenveto').textContent = `${maara} × ${fi(g, 1)} g = ${fi(maara * g / ANNOS_G, 1)} annosta (1 annos = 12 g alkoholia)`
    + (tavoite ? ` · viikko lisäyksen jälkeen ${fi(viikko)} / ${fi(tavoite, 0)}` : '');
  document.querySelectorAll('#valinta [data-koko]').forEach((b) => b.classList.toggle('valittu', Number(b.dataset.koko) === ml));
}

function lisaaValittu() {
  const { maara, ml, pct, nimi, g } = lueValinta();
  const nyt = Date.now();
  let ajat, vali = null;
  if (aikaTila === 'aika') ajat = Array(maara).fill(new Date($('#v-aika').value).getTime() || nyt);
  else if (aikaTila === 'vali') {
    const a = new Date($('#v-alku').value).getTime(), l = new Date($('#v-loppu').value).getTime();
    if (!(a < l)) { alert('Aikavälin alun pitää olla ennen loppua.'); return; }
    ajat = levita(a, l, maara);
    vali = [a, l];
  } else ajat = Array(maara).fill(nyt);
  S.lisaaJuomat(ajat.map((t) => ({ t, nimi, ml, pct, g, lahde: valittu.lahde, tyyppi: valittu.tyyppi || '', vali })));
  valittu = null;
  aikaTila = 'nyt';
  $('#haku').value = '';
  renderValinta();
  renderHaku();
  nokkaise();
}

function nokkaise() {
  const m = $('#otsikko-tila .maskotti');
  if (!m || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  m.classList.remove('nokkii'); void m.getBoundingClientRect(); m.classList.add('nokkii');
}

/** This week's standard drinks (Mon–Sun) against the weekly goal. */
function renderViikko() {
  const tavoite = S.haeTila().profiili.viikkotavoite;
  const a = viikonAnnokset(S.juomat());
  const el = $('#viikko');
  if (!tavoite) {
    el.innerHTML = `<div class="viikko-rivi"><span>Tällä viikolla <b>${fi(a)}</b> annosta</span>
      <button class="linkki" data-n="profiili">Aseta viikkotavoite</button></div>`;
    return;
  }
  const yli = a > tavoite;
  el.innerHTML = `
    <div class="viikko-rivi"><span>Tämä viikko <small>(ma–su)</small></span><span><b>${fi(a)}</b> / ${fi(tavoite, 0)} annosta</span></div>
    <div class="palkki ${yli ? 'yli' : a >= tavoite * 0.8 ? 'lahella' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="${tavoite}" aria-valuenow="${fi(a)}">
      <span style="width:${Math.min(100, a / tavoite * 100)}%"></span></div>
    <p class="selite">${yli ? `Viikkotavoite ylittyi ${fi(a - tavoite)} annoksella.` : `Tavoitteeseen on ${fi(tavoite - a)} annosta.`}</p>`;
}

function renderLista() {
  renderViikko();
  const nyt = Date.now();
  const lista = S.juomat().filter((j) => j.t >= nyt - 36 * 3600e3).sort((a, b) => b.t - a.t);
  const yht = lista.reduce((s, j) => s + j.g, 0);
  $('#lista-yht').textContent = lista.length ? `${fi(yht / ANNOS_G)} annosta` : '';
  $('#lista').innerHTML = lista.length ? lista.map((j) => `<li>
      <span>${paivaJaKlo(j.t)} · ${esc(j.nimi)} ${kokoTeksti(j.ml)} ${fi(j.pct)} %${j.vali ? ' <small>(aikaväli)</small>' : ''}${j.terveys ? ' <small class="terveys-merkki" title="Viety Apple Terveyteen">♥ Terveys</small>' : ''}</span>
      <span class="g">${fi(j.g)} g <button class="poista" data-id="${j.id}" aria-label="Poista ${esc(j.nimi)} klo ${klo(j.t)}">×</button></span></li>`).join('')
    : '<li class="tyhja">Ei juomia viimeisen 36 tunnin aikana.</li>';
}

// ---------------------------------------------------------------- Historia
function paivaSarja(alku, loppu) {
  const { profiili } = S.haeTila();
  const kaikki = S.juomat();
  const paivat = [];
  for (let t = vrkAlku(alku); t <= loppu; t = vrkAlku(t + 26 * 3600e3)) paivat.push({ t, annokset: 0, huippu: 0 });
  const indeksi = new Map(paivat.map((p, i) => [p.t, i]));
  for (const j of kaikki) {
    const i = indeksi.get(vrkAlku(j.t));
    if (i != null) paivat[i].annokset += j.g / ANNOS_G;
  }
  // session peaks: simulate each day's drinks with 24 h context
  for (const p of paivat) {
    if (!p.annokset) continue;
    const ikkuna = kaikki.filter((j) => j.t >= p.t - 12 * 3600e3 && j.t < p.t + 24 * 3600e3);
    const sim = simuloi(ikkuna, profiili);
    p.huippu = sim.huippu?.p || 0;
  }
  return paivat;
}

function renderHistoria() {
  const nyt = Date.now();
  let alku, loppu = nyt;
  if (historiaVali === 'oma') {
    if (!$('#h-alku').value) $('#h-alku').value = paikallinenInput(nyt - 29 * 864e5).slice(0, 10);
    if (!$('#h-loppu').value) $('#h-loppu').value = paikallinenInput(nyt).slice(0, 10);
    alku = new Date($('#h-alku').value + 'T00:00').getTime();
    loppu = new Date($('#h-loppu').value + 'T00:00').getTime() + 864e5 - 1;
  } else alku = vrkAlku(nyt) - (historiaVali - 1) * 864e5;
  const paivat = paivaSarja(alku, loppu);
  const yht = paivat.reduce((s, p) => s + p.annokset, 0);
  const nollat = paivat.filter((p) => p.annokset === 0).length;
  const huippu = Math.max(0, ...paivat.map((p) => p.huippu));
  const viikossa = yht / Math.max(1, paivat.length) * 7;
  $('#h-valit').innerHTML = [[7, '7 vrk'], [14, '14 vrk'], [30, '30 vrk'], [90, '90 vrk'], ['oma', 'Oma']].map(([k, l]) =>
    `<button class="pilleri ${historiaVali === k ? 'valittu' : ''}" data-hv="${k}" aria-pressed="${historiaVali === k}">${l}</button>`).join('');
  $('#h-oma').hidden = historiaVali !== 'oma';
  $('#h-kaavio').innerHTML = annosPylvaat(paivat);
  $('#h-luvut').innerHTML = `
    <div><b>${fi(yht)}</b><span>annosta (${paivat.length} vrk)</span></div>
    <div><b>${fi(viikossa)}</b><span>annosta / viikko</span></div>
    <div><b>${nollat}</b><span>nollapäivää</span></div>
    <div><b class="${huippu >= 1 ? 'punainen' : ''}">${fi(huippu, 2)} ‰</b><span>korkein huippu</span></div>`;
  const nainen = S.haeTila().profiili.sukupuoli === 'nainen';
  const [korkea, kohtalainen] = nainen ? [16, 7] : [24, 14];   // Käypä hoito, annosta / viikko
  renderTerveys();
  const tavoite = S.haeTila().profiili.viikkotavoite;
  const taydet = viikot(S.juomat(), alku, loppu).filter((w) => w.taysi);
  $('#h-tavoite').textContent = !tavoite ? ''
    : `Viikkotavoite ${fi(tavoite, 0)} annosta: keskimäärin ${fi(viikossa)} / viikko`
      + (taydet.length ? `, tavoitteessa ${taydet.filter((w) => w.annokset <= tavoite).length}/${taydet.length} täydestä viikosta.` : '.');
  $('#h-riski').textContent = viikossa >= korkea ? `Keskimääräinen viikkokulutus ylittää korkean riskin rajan (${korkea} annosta).`
    : viikossa >= kohtalainen ? `Keskimääräinen viikkokulutus on kohtalaisen riskin tasolla (yli ${kohtalainen} annosta).` : '';
}

// ---------------------------------------------------------------- Apple Terveys
const viemattomat = () => S.juomat().filter((j) => !j.terveys);

function renderTerveys() {
  const kaikki = S.juomat(), uudet = viemattomat(), era = S.terveysEra(), viim = S.terveysViimeksi();
  $('#terveys-tila').innerHTML = `${kaikki.length - uudet.length} / ${kaikki.length} juomaa viety Terveyteen`
    + (viim ? ` · viimeksi ${pv(viim.aika)} klo ${klo(viim.aika)} (${viim.maara} kpl)` : '')
    + (uudet.length ? ` · <b>${uudet.length} uutta odottaa vientiä</b>` : '');
  $('#vie-terveys').textContent = uudet.length ? `Vie ${uudet.length} uutta juomaa Apple Terveyteen` : 'Ei uusia juomia vietäväksi';
  $('#vie-terveys').disabled = !uudet.length || !!era;
  const k = $('#terveys-kuittaus');
  k.hidden = !era;
  if (era) {
    k.innerHTML = `<p><b>Onnistuiko vienti?</b> ${era.ids.length} juomaa lähetettiin pikakomennolle ${pv(era.luotu)} klo ${klo(era.luotu)}.
      Jos pikakomento palasi Tikkaan itse, vienti kuitattiin jo automaattisesti. Muuten tarkista Terveys-sovelluksesta
      (Selaa → Ravinto → Alkoholijuomat), näkyvätkö juomat siellä.</p>
      <div class="kentat kaksi"><button class="ensisijainen vihrea" id="terveys-ok">Kyllä, juomat näkyvät</button>
      <button class="toissijainen" id="terveys-ei">Ei onnistunut</button></div>`;
  }
}

async function vieTerveyteen() {
  const uudet = viemattomat();
  if (!uudet.length) return ilmoita('Ei uusia juomia vietäväksi');
  const era = S.aloitaTerveysEra(uudet.map((j) => j.id));
  const paluu = location.origin + location.pathname + '?terveysOk=' + era.id;
  const tulos = await vienti.terveys(uudet, era.id, paluu);
  if (tulos === 'peruttu') { S.peruTerveysEra(); return ilmoita('Vienti peruttu'); }
  ilmoita(tulos === 'jaettu' ? 'Valitse jakovalikosta Tikka → Terveys' : 'Tiedosto ladattu – avaa se Tiedostot-sovelluksesta ja jaa pikakomennolle');
}

function tarkistaPaluu() {
  const u = new URL(location.href);
  const id = u.searchParams.get('terveysOk');
  if (!id) return;
  u.searchParams.delete('terveysOk');
  history.replaceState(null, '', u.pathname + u.search + u.hash);
  const n = S.vahvistaTerveysEra(id);
  vaihdaNakyma('historia');
  ilmoita(n ? `Vienti kuitattu: ${n} juomaa on nyt Apple Terveydessä` : 'Tämä vienti oli jo kuitattu');
}

// ---------------------------------------------------------------- Profiili
function renderProfiili() {
  const { profiili: p, profiiliAsetettu } = S.haeTila();
  const kayttaja = S.kayttaja();
  const alko = alkoTila();
  $('#profiili-lomake').innerHTML = `
    ${!profiiliAsetettu ? '<p class="huomio">Täytä tiedot, jotta promillearvio on sinun mittojesi mukainen.</p>' : ''}
    <div class="kentat kaksi">
      <label>Sukupuoli<select id="p-sukupuoli"><option value="mies" ${p.sukupuoli === 'mies' ? 'selected' : ''}>Mies</option><option value="nainen" ${p.sukupuoli === 'nainen' ? 'selected' : ''}>Nainen</option></select></label>
      <label>Ikä<input id="p-ika" type="number" min="18" max="110" value="${p.ika}" inputmode="numeric"></label>
      <label>Pituus (cm)<input id="p-pituus" type="number" min="120" max="230" value="${p.pituus}" inputmode="numeric"></label>
      <label>Paino (kg)<input id="p-paino" type="number" min="35" max="250" step="0.5" value="${p.paino}" inputmode="decimal"></label>
    </div>
    <label class="leveä">Palamisnopeus: <span id="p-pal-arvo">${fi(p.palaminen * 10, 1)} g / 10 kg / h</span>
      <input id="p-palaminen" type="range" min="0.07" max="0.14" step="0.005" value="${p.palaminen}"></label>
    <label class="valinta-rivi"><input id="p-ruoka" type="checkbox" ${p.ruoka ? 'checked' : ''}> Syön yleensä juodessa (hitaampi imeytyminen)</label>
    <label class="leveä">Viikkotavoite (annosta / viikko)<input id="p-tavoite" type="number" min="0" max="100" step="1" inputmode="numeric" placeholder="Ei tavoitetta" value="${p.viikkotavoite ?? ''}"></label>
    <p class="selite">1 annos = 12 g alkoholia. Käypä hoito -suosituksen kohtalaisen riskin raja on ${p.sukupuoli === 'nainen' ? 7 : 14} annosta viikossa. Jätä tyhjäksi, jos et halua tavoitetta.</p>
    <p class="selite">Jakautumiskerroin r = ${fi(widmarkR(p), 2)} (Watsonin kehon vesi -kaava). Keskimäärin alkoholia palaa noin 1 g / 10 kg / h.</p>
    <button class="ensisijainen" id="p-tallenna">Tallenna</button>`;
  const laite = S.laitteenTiedot();
  $('#tili').innerHTML = !S.kirjautuminenKaytossa()
    ? '<p class="selite">Käytät Tikkaa ilman kirjautumista: tiedot tallentuvat vain tälle laitteelle (selaimen tallennustilaan). Google-kirjautuminen ja synkronointi otetaan käyttöön, kun sovellukselle on määritetty Firebase-projekti.</p>'
    : kayttaja ? `<p>Kirjautunut: <b>${esc(kayttaja.displayName || kayttaja.email)}</b>. Tiedot synkronoituvat laitteiden välillä.</p>
        ${laite ? `<p class="selite">Tällä laitteella on ${laite.maara ? kirjauksia(laite.maara) : 'profiili'} ilman tiliä.</p><button class="ensisijainen" id="siirra">Siirrä laitteen tiedot tilille</button>` : ''}
        <button class="toissijainen" id="ulos">Kirjaudu ulos</button>
        <p class="selite">Uloskirjautuminen poistaa tilin tiedot tältä laitteelta. Ne säilyvät tililläsi.</p>`
      : `<p class="selite">Voit käyttää Tikkaa ilman kirjautumista: tiedot tallentuvat vain tälle laitteelle. Kirjautumalla profiili ja juomat tallentuvat tilillesi ja näkyvät kaikilla laitteillasi – laitteelle tehdyt kirjaukset voit siirtää tilille kirjautumisen jälkeen.</p>
        <button class="ensisijainen" id="kirjaudu">Kirjaudu Googlella</button>`;
  $('#alko-tila').textContent = alko ? `Alkon valikoima tuotu: ${alko.maara} tuotetta (${pv(new Date(alko.tuotu).getTime())})` : 'Alkon valikoimaa ei ole vielä tuotu.';
}

function tallennaProfiili() {
  const n = (id) => Number(String($(id).value).replace(',', '.'));
  S.paivitaProfiili({ sukupuoli: $('#p-sukupuoli').value, ika: n('#p-ika'), pituus: n('#p-pituus'), paino: n('#p-paino'),
    palaminen: n('#p-palaminen'), ruoka: $('#p-ruoka').checked,
    viikkotavoite: $('#p-tavoite').value.trim() === '' ? null : Math.max(0, Math.round(n('#p-tavoite'))) });
  ilmoita('Profiili tallennettu');
}

// ---------------------------------------------------------------- yleinen
function ilmoita(teksti) {
  const el = $('#ilmoitus');
  el.textContent = teksti;
  el.hidden = false;
  clearTimeout(ilmoita.t);
  ilmoita.t = setTimeout(() => { el.hidden = true; }, 2600);
}

function vaihdaNakyma(n) {
  nakyma = n;
  for (const s of document.querySelectorAll('main > section[data-nakyma]')) s.hidden = s.dataset.nakyma !== n;
  for (const a of document.querySelectorAll('nav button')) a.setAttribute('aria-current', a.dataset.n === n ? 'page' : 'false');
  renderKaikki();
  window.scrollTo(0, 0);
}

const kirjauksia = (n) => `${n} ${n === 1 ? 'kirjaus' : 'kirjausta'}`;

/** After sign-in: offer to move the drinks recorded without an account to the account. */
function renderSiirto() {
  const el = $('#siirto');
  const t = S.laitteenTiedot();
  if (!t || t.ohitettu) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `
    <p><b>Siirretäänkö tämän laitteen tiedot tilillesi?</b></p>
    <p class="selite">Laitteella on ${t.maara ? kirjauksia(t.maara) : 'profiili'}, jotka on tehty ilman kirjautumista.
      Siirron jälkeen ne tallentuvat tilillesi ja näkyvät kaikilla laitteillasi.</p>
    <div class="napit-rivi">
      <button class="ensisijainen" id="siirra">Siirrä tilille</button>
      <button class="toissijainen" id="ohita-siirto">Ei nyt</button>
    </div>`;
}

function renderKaikki() {
  renderOtsikko();
  renderSiirto();
  if (nakyma === 'tanaan') renderLista();
  if (nakyma === 'historia') renderHistoria();
  if (nakyma === 'profiili') renderProfiili();
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.n) return vaihdaNakyma(b.dataset.n);
  if (b.classList.contains('tulos')) {
    const t = tulokset[Number(b.dataset.i)];
    valittu = { ...t, maara: 1, pakkaus: t.ml };
    renderValinta();
    $('#valinta').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  if (b.id === 'peru') { valittu = null; return renderValinta(); }
  if (b.dataset.koko) { $('#v-ml').value = b.dataset.koko; return paivitaYhteenveto(); }
  if (b.dataset.saato) {
    const s = Number(b.dataset.suunta);
    if (b.dataset.saato === 'ml') {
      const ml = Number($('#v-ml').value) || valittu.ml;
      $('#v-ml').value = Math.max(10, Math.min(5000, ml + s * mlAskel(s < 0 ? ml - 1 : ml)));
    } else {
      const pct = Number(String($('#v-pct').value).replace(',', '.')) || valittu.pct;
      $('#v-pct').value = Math.max(0.5, Math.min(80, Math.round((pct + s * 0.5) * 10) / 10));
    }
    return paivitaYhteenveto();
  }
  if (b.dataset.aika) {
    const { maara, ml, pct, nimi } = lueValinta();
    Object.assign(valittu, { maara, ml, pct, nimi });
    aikaTila = b.dataset.aika;
    return renderValinta();
  }
  if (b.dataset.vali) {
    const nyt = Date.now(), d = new Date(nyt);
    let a, l;
    if (b.dataset.vali === '2h') { a = nyt - 2 * 3600e3; l = nyt; }
    if (b.dataset.vali === 'ilta') { d.setHours(18, 0, 0, 0); a = d.getTime(); l = Math.max(nyt, a + 3600e3); }
    if (b.dataset.vali === 'eilen') { d.setHours(19, 0, 0, 0); a = d.getTime() - 864e5; l = a + 5 * 3600e3; }
    $('#v-alku').value = paikallinenInput(a);
    $('#v-loppu').value = paikallinenInput(l);
    return;
  }
  if (b.id === 'lisaa') { lisaaValittu(); return ilmoita('Lisätty'); }
  if (b.classList.contains('poista')) {
    const j = S.juomat().find((x) => x.id === b.dataset.id);
    if (j?.terveys && !confirm('Juoma on jo viety Apple Terveyteen. Tikka ei voi poistaa sitä sieltä: poista se myös Terveys-sovelluksesta käsin (Alkoholijuomat → Näytä kaikki tiedot). Poistetaanko Tikasta?')) return;
    S.poistaJuoma(b.dataset.id); return ilmoita('Poistettu');
  }
  if (b.id === 'terveys-ok') { const era = S.terveysEra(); const n = era ? S.vahvistaTerveysEra(era.id) : 0; return ilmoita(`Kuitattu: ${n} juomaa merkitty viedyksi`); }
  if (b.id === 'terveys-ei') { S.peruTerveysEra(); return ilmoita('Juomat jäivät odottamaan vientiä – yritä uudelleen'); }
  if (b.dataset.hv) { historiaVali = b.dataset.hv === 'oma' ? 'oma' : Number(b.dataset.hv); return renderHistoria(); }
  if (b.id === 'p-tallenna') return tallennaProfiili();
  if (b.id === 'kirjaudu') { try { await S.kirjaudu(); } catch (err) { ilmoita('Kirjautuminen ei onnistunut'); console.warn(err); } return; }
  if (b.id === 'ulos') { await S.kirjauduUlos(); return renderProfiili(); }
  if (b.id === 'siirra') {
    b.disabled = true;
    try { const n = await S.siirraLaitteenTiedot(); ilmoita(n ? `${kirjauksia(n)} siirretty tilillesi` : 'Profiili siirretty tilillesi'); }
    catch (err) { ilmoita('Siirto ei onnistunut – yritä uudelleen'); console.warn(err); b.disabled = false; }
    return renderKaikki();
  }
  if (b.id === 'ohita-siirto') { S.ohitaSiirto(); return ilmoita('Voit siirtää tiedot myöhemmin Profiili-sivulta'); }
  if (b.id === 'vie-csv') return vienti.csv(S.juomat());
  if (b.id === 'vie-json') return vienti.json(S.juomat(), S.haeTila().profiili);
  if (b.id === 'vie-terveys') return vieTerveyteen();
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'haku') renderHaku();
  if (['v-maara', 'v-ml', 'v-pct'].includes(e.target.id)) paivitaYhteenveto();
  if (e.target.id === 'p-palaminen') $('#p-pal-arvo').textContent = `${fi(e.target.value * 10, 1)} g / 10 kg / h`;
  if (e.target.id === 'h-alku' || e.target.id === 'h-loppu') renderHistoria();
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'alko-tiedosto' && e.target.files[0]) {
    $('#alko-tila').textContent = 'Luetaan hinnastoa…';
    try { const r = await tuoAlko(e.target.files[0]); ilmoita(`Alkon valikoima tuotu: ${r.maara} tuotetta`); } catch (err) { ilmoita(err.message); }
    renderProfiili();
    e.target.value = '';
  }
  if (e.target.id === 'tuo-json' && e.target.files[0]) {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      const n = S.tuoJuomat(d.juomat || []);
      if (d.profiili && confirm('Tuodaanko myös profiili varmuuskopiosta?')) S.paivitaProfiili(d.profiili);
      ilmoita(`Tuotu ${n} juomaa`);
    } catch { ilmoita('Tiedostoa ei voitu lukea'); }
    e.target.value = '';
  }
});

$('#haku-lomake').addEventListener('submit', (e) => {
  e.preventDefault();
  if (tulokset[0]) { valittu = { ...tulokset[0], maara: 1, pakkaus: tulokset[0].ml }; renderValinta(); }
});

S.kuuntele(() => renderKaikki());
setInterval(renderOtsikko, 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderOtsikko(); });

await lataa(import.meta.env.BASE_URL);
renderHaku();
vaihdaNakyma(S.haeTila().profiiliAsetettu ? 'tanaan' : 'profiili');
tarkistaPaluu();
S.alustaFirebase((user) => {
  renderKaikki();
  const t = user && S.laitteenTiedot();
  if (t && !t.ohitettu) $('#siirto').scrollIntoView({ block: 'start', behavior: 'smooth' });   // show the move prompt
}).catch((e) => console.warn('Firebase', e));
