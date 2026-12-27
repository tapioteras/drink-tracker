// Local-first storage (localStorage) with optional Firestore sync behind Google sign-in.
// Without an account everything is kept on this device (guest store). A signed-in user has a separate local
// cache of their account; the guest data is moved to the account only when the user chooses to.
// Firestore layout: users/{uid} = {profiili}, users/{uid}/juomat/{id} = drink. Rules: only the owner can read/write.
import { emulaattori, firebaseConfig } from './firebase-config.js';

const VIERAS = 'tikka:v1';                       // guest data (no account) on this device
const tiliAvain = (uid) => `tikka:v1:u:${uid}`;  // local cache of a signed-in account
const OLETUSPROFIILI = { sukupuoli: 'mies', ika: 40, pituus: 180, paino: 80, palaminen: 0.1, ruoka: true };

let AVAIN = VIERAS;
let tila = lue();
const kuuntelijat = new Set();
let fb = null;           // {auth, db, fs, user}

function lue(avain = AVAIN) {
  try {
    const d = JSON.parse(localStorage.getItem(avain));
    if (d) return { ...d, profiili: { ...OLETUSPROFIILI, ...d.profiili }, juomat: d.juomat || [], profiiliAsetettu: !!d.profiiliAsetettu };
  } catch { /* corrupted -> defaults */ }
  return { profiili: { ...OLETUSPROFIILI }, juomat: [], profiiliAsetettu: false };
}

function tallenna() {
  localStorage.setItem(AVAIN, JSON.stringify(tila));
  kuuntelijat.forEach((f) => f(tila));
}

export const haeTila = () => tila;
export const kuuntele = (f) => { kuuntelijat.add(f); return () => kuuntelijat.delete(f); };
export const juomat = () => tila.juomat.filter((j) => !j.poistettu);

const uusiId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function lisaaJuomat(lista) {
  const nyt = Date.now();
  const uudet = lista.map((j) => ({ ...j, id: uusiId(), muokattu: nyt }));
  tila.juomat.push(...uudet);
  tallenna();
  uudet.forEach(pilveen);
  return uudet;
}

export function poistaJuoma(id) {
  const j = tila.juomat.find((x) => x.id === id);
  if (!j) return;
  Object.assign(j, { poistettu: true, muokattu: Date.now() });   // tombstone so deletion syncs
  tallenna();
  pilveen(j);
}

export function paivitaProfiili(p) {
  tila.profiili = { ...tila.profiili, ...p };
  tila.profiiliAsetettu = true;
  tila.profiiliMuokattu = Date.now();
  tallenna();
  if (fb?.user) fb.fs.setDoc(fb.fs.doc(fb.db, 'users', fb.user.uid), { profiili: tila.profiili, muokattu: tila.profiiliMuokattu }, { merge: true });
}

// ---------------------------------------------------------------- Apple Health export batches
// A batch is pending until confirmed (by the Shortcut opening ?terveysOk=<id>, or by the user). Only confirmed
// drinks get j.terveys = timestamp, so the next export contains only drinks not yet in Apple Health.
export const terveysEra = () => tila.terveysEra || null;

export function aloitaTerveysEra(ids) {
  tila.terveysEra = { id: uusiId(), ids, luotu: Date.now() };
  tallenna();
  return tila.terveysEra;
}

export function vahvistaTerveysEra(id) {
  const era = tila.terveysEra;
  if (!era || era.id !== id) return 0;
  const nyt = Date.now(), ids = new Set(era.ids);
  const merkityt = tila.juomat.filter((j) => ids.has(j.id));
  merkityt.forEach((j) => Object.assign(j, { terveys: nyt, muokattu: nyt }));
  tila.terveysEra = null;
  tila.terveysViimeksi = { aika: nyt, maara: merkityt.length };
  tallenna();
  merkityt.forEach(pilveen);
  return merkityt.length;
}

export function peruTerveysEra() {
  tila.terveysEra = null;
  tallenna();
}

export const terveysViimeksi = () => tila.terveysViimeksi || null;

// ---------------------------------------------------------------- Guest data -> account
/** Guest data on this device that is not on the signed-in account yet (null when nothing to move). */
export function laitteenTiedot() {
  if (!fb?.user) return null;
  const v = lue(VIERAS);
  const maara = v.juomat.filter((j) => !j.poistettu).length;
  if (!maara && !v.profiiliAsetettu) return null;
  return { maara, profiili: v.profiiliAsetettu, ohitettu: v.siirtoOhitettu === fb.user.uid };
}

/** Moves the guest data to the signed-in account (merge, newest wins) and clears it from the guest store. */
export async function siirraLaitteenTiedot() {
  if (!fb?.user) throw new Error('Ei kirjautunut');
  const v = lue(VIERAS);
  const ids = new Map(tila.juomat.map((j) => [j.id, j]));
  for (const j of v.juomat) {
    const oma = ids.get(j.id);
    if (!oma || (j.muokattu || 0) > (oma.muokattu || 0)) ids.set(j.id, j);
  }
  tila.juomat = [...ids.values()];
  if (v.profiiliAsetettu && (!tila.profiiliAsetettu || (v.profiiliMuokattu || 0) > (tila.profiiliMuokattu || 0))) {
    Object.assign(tila, { profiili: v.profiili, profiiliAsetettu: true, profiiliMuokattu: v.profiiliMuokattu || Date.now() });
  }
  tallenna();
  await synkronoi();
  localStorage.removeItem(VIERAS);
  tallenna();
  return v.juomat.filter((j) => !j.poistettu).length;
}

/** "Not now": don't ask again for this account on this device (the move stays available in the profile). */
export function ohitaSiirto() {
  if (!fb?.user) return;
  const v = lue(VIERAS);
  localStorage.setItem(VIERAS, JSON.stringify({ ...v, siirtoOhitettu: fb.user.uid }));
  kuuntelijat.forEach((f) => f(tila));
}

export function tuoJuomat(lista) {
  const ids = new Set(tila.juomat.map((j) => j.id));
  const uudet = lista.filter((j) => j && j.id && !ids.has(j.id) && typeof j.t === 'number');
  tila.juomat.push(...uudet);
  tallenna();
  uudet.forEach(pilveen);
  return uudet.length;
}

function pilveen(j) {
  if (!fb?.user) return;
  fb.fs.setDoc(fb.fs.doc(fb.db, 'users', fb.user.uid, 'juomat', j.id), j).catch((e) => console.warn('sync', e));
}

// ---------------------------------------------------------------- Firebase (optional)
export const kirjautuminenKaytossa = () => !!firebaseConfig;
export const kayttaja = () => fb?.user || null;

export async function alustaFirebase(onMuutos) {
  if (!firebaseConfig) return;
  const [{ initializeApp }, authM, fs] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = initializeApp(firebaseConfig);
  const auth = authM.getAuth(app);
  const db = fs.getFirestore(app);
  if (emulaattori) {
    authM.connectAuthEmulator(auth, `http://${emulaattori}:9099`, { disableWarnings: true });
    fs.connectFirestoreEmulator(db, emulaattori, 8080);
  }
  fb = { auth, authM, db, fs, user: null };
  authM.onAuthStateChanged(auth, async (user) => {
    fb.user = user;
    // Switch between the guest store and the account's own cache.
    AVAIN = user ? tiliAvain(user.uid) : VIERAS;
    tila = lue();
    tallenna();
    if (user) await synkronoi().catch((e) => console.warn('sync', e));
    onMuutos?.(user);
  });
}

export async function kirjaudu() {
  const { authM, auth } = fb;
  await authM.signInWithPopup(auth, new authM.GoogleAuthProvider());
}

export async function kirjauduUlos() {
  const uid = fb.user?.uid;
  await fb.authM.signOut(fb.auth);
  if (uid) localStorage.removeItem(tiliAvain(uid));   // the account stays in the cloud, not on a shared device
}

async function synkronoi() {
  const { fs, db, user } = fb;
  const kayttajaDoc = await fs.getDoc(fs.doc(db, 'users', user.uid));
  const etä = kayttajaDoc.exists() ? kayttajaDoc.data() : null;
  if (etä?.profiili && (!tila.profiiliAsetettu || (etä.muokattu || 0) > (tila.profiiliMuokattu || 0))) {
    tila.profiili = { ...OLETUSPROFIILI, ...etä.profiili };
    tila.profiiliAsetettu = true;
    tila.profiiliMuokattu = etä.muokattu;
  } else if (tila.profiiliAsetettu) {
    await fs.setDoc(fs.doc(db, 'users', user.uid), { profiili: tila.profiili, muokattu: tila.profiiliMuokattu || Date.now() }, { merge: true });
  }
  const snap = await fs.getDocs(fs.collection(db, 'users', user.uid, 'juomat'));
  const etaJuomat = new Map(snap.docs.map((d) => [d.id, d.data()]));
  const paikalliset = new Map(tila.juomat.map((j) => [j.id, j]));
  for (const [id, e] of etaJuomat) {
    const p = paikalliset.get(id);
    if (!p || (e.muokattu || 0) > (p.muokattu || 0)) paikalliset.set(id, e);
  }
  tila.juomat = [...paikalliset.values()];
  tallenna();
  // Upload everything newer than the cloud copy, in batches (Firestore allows 500 writes per batch).
  const lahetettavat = tila.juomat.filter((j) => { const e = etaJuomat.get(j.id); return !e || (j.muokattu || 0) > (e.muokattu || 0); });
  for (let i = 0; i < lahetettavat.length; i += 450) {
    const batch = fs.writeBatch(db);
    lahetettavat.slice(i, i + 450).forEach((j) => batch.set(fs.doc(db, 'users', user.uid, 'juomat', j.id), j));
    await batch.commit();
  }
}
