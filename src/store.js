// Local-first storage (localStorage) with optional Firestore sync behind Google sign-in.
// Firestore layout: users/{uid} = {profiili}, users/{uid}/juomat/{id} = drink. Rules: only the owner can read/write.
import { firebaseConfig } from './firebase-config.js';

const AVAIN = 'tikka:v1';
const OLETUSPROFIILI = { sukupuoli: 'mies', ika: 40, pituus: 180, paino: 80, palaminen: 0.1, ruoka: true };

let tila = lue();
const kuuntelijat = new Set();
let fb = null;           // {auth, db, fs, user}

function lue() {
  try {
    const d = JSON.parse(localStorage.getItem(AVAIN));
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
  fb = { auth, authM, db, fs, user: null };
  authM.onAuthStateChanged(auth, async (user) => {
    fb.user = user;
    if (user) await synkronoi();
    onMuutos?.(user);
  });
}

export async function kirjaudu() {
  const { authM, auth } = fb;
  await authM.signInWithPopup(auth, new authM.GoogleAuthProvider());
}

export async function kirjauduUlos() {
  await fb.authM.signOut(fb.auth);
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
  const batch = fs.writeBatch(db);
  let n = 0;
  for (const j of tila.juomat) {
    const e = etaJuomat.get(j.id);
    if (!e || (j.muokattu || 0) > (e.muokattu || 0)) { batch.set(fs.doc(db, 'users', user.uid, 'juomat', j.id), j); n++; }
    if (n >= 450) break;
  }
  if (n) await batch.commit();
}
