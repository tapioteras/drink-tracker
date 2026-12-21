# Tikka – juomaseuranta

Tikka on selainsovellus, johon kirjataan juodut juomat. Se arvioi promillet kehon mittojen perusteella ja laskee, milloin alkoholi on poistunut elimistöstä. Historia näytetään kaaviona, ja tiedot voi viedä tiedostona tai Apple Terveyteen.

Sovellus julkaistaan Firebase Hostingiin, kun Tikalle on luotu oma Firebase-projekti (tammikuu 2027). Siihen asti sitä ajetaan paikallisesti: `npm run build && npx vite preview --host 0.0.0.0 --port 4180` → `http://<koneen-ip>:4180/drink-tracker/`.

## Ominaisuudet

- **Pikahaku** hakee juomia neljästä lähteestä:
  - yleiset perusjuomat (olut, siideri, lonkero, viinilasit, viina-annokset)
  - kauppojen tuotteet [Open Food Factsista](https://world.openfoodfacts.org) (ODbL): tilannekuva sovelluksessa sekä live-haku
  - Alkon koko valikoima
  - omat viimeksi juodut juomat
- **Alkon valikoima:** lataa Alkon hinnasto xlsx-tiedostona alko.fi:stä ja tuo se Profiili-sivulla. Sovellus lukee tiedoston selaimessa ja tallentaa sen laitteelle (IndexedDB). Alko estää automaattisen latauksen, joten tiedosto ladataan itse.
- **S- ja K-ryhmä:** niillä ei ole avointa tuoterajapintaa. Kauppojen tuotteet tulevat Open Food Factsista ja Alkon hinnastosta, jossa on samat oluet, siiderit ja lonkerot.
- **Juomisaika:** valitse juuri nyt, tarkka aika tai aikaväli (esim. "eilen illalla 19–24"). Aikavälillä juomat jaetaan tasaisesti välin ajalle.
- **Promillearvio:**
  - Kehon vesimäärä lasketaan Watsonin kaavalla (sukupuoli, ikä, pituus, paino), ja alkoholin jakautuminen Widmarkin mallilla.
  - Imeytyminen on ensimmäisen kertaluvun prosessi: puoliintumisaika on 8 min tyhjällä vatsalla ja 20 min ruoan kanssa.
  - Poisto on Michaelis–Menten-tyyppinen. Oletus on 1 g / 10 kg / h, ja nopeutta voi säätää.
  - Sovellus näyttää promillet nyt, huipun, ajan alle 0,5 promillen ja selviämisajan.
- **Historia:**
  - annokset päivittäin 7, 14, 30 tai 90 vuorokauden ajalta tai omalta aikaväliltä (1 annos = 12 g alkoholia)
  - nollapäivät ja korkein huippu
  - Käypä hoito -suosituksen riskirajat
- **Vienti:**
  - CSV (suomalainen Excel)
  - JSON-varmuuskopio, joka voidaan myös tuoda takaisin
  - Apple Terveys -tiedosto pikakomentoa varten, ks. alla
- **Google-kirjautuminen (Firebase):** profiili (paino, pituus jne.) ja juomat synkronoituvat tilille. Firestore-säännöt sallivat käyttäjälle pääsyn vain omiin tietoihinsa. Ilman Firebase-asetuksia tiedot pysyvät vain laitteella.

Promillet ovat laskennallisia arvioita. Älä käytä niitä ajokunnon arviointiin.

## Apple Terveys

Selain ei voi kirjoittaa HealthKitiin. Siksi siirto tehdään iPhonen Pikakomennoilla. Tarkat ohjeet ovat sovelluksessa kohdassa Historia → Apple Terveys → *Ohje*.

- **Vain uudet juomat:** **Vie Apple Terveyteen** antaa tiedoston `tikka-terveys.json`, jossa on vain juomat, joita ei ole vielä viety:
  `{"era","paluu","maara","juomat":[{"aika","annokset","grammat","juoma","id"}]}`
- **Pikakomento *Tikka → Terveys*:** kirjaa jokaisen juoman *Alkoholijuomat*-näytteeksi (arvo = annokset, päivämäärä = aika) ja avaa lopuksi `paluu`-osoitteen (`?terveysOk=<era>`).
- **Kuittaus:** paluuosoitteen avautuessa Tikka merkitsee erän juomat viedyiksi (`terveys` = aikaleima). Tieto synkronoituu kirjautuneena.
- **Käsin kuittaus:** jos pikakomento ei palaa, kuittaus tehdään käsin (*Kyllä / Ei onnistunut*). Kuittaamaton erä ei merkitse mitään, vaan juomat jäävät odottamaan seuraavaa vientiä.
- **Merkintä:** viedyt juomat näkyvät listassa ♥-merkillä ja CSV:n sarakkeessa `apple_terveyteen`. Jos viedyn juoman poistaa Tikasta, sovellus muistuttaa poistamaan sen myös Terveydestä, koska Tikka ei voi poistaa sitä sieltä.

## Kehitys

```sh
npm install
npm run dev        # http://localhost:5173/drink-tracker/
npm test           # promillemallin ja xlsx-lukijan testit
npm run off        # päivittää Open Food Facts -tilannekuvan (public/data/kauppa-off.json)
```

Julkaisu: `npm run deploy` ajaa testit, buildaa juuripolkuun (`BASE=/`) ja julkaisee Firebase Hostingiin sekä Firestore-säännöt (`firebase.json`). Varalla: `npm run deploy:gh-pages` (GitHub Pages, polku `/drink-tracker/`) ja Actions-työnkulku `docs/github-pages-workflow.yml`.

### Google-kirjautumisen käyttöönotto

1. Luo Firebase-projekti (`firebase projects:create <id>`), lisää siihen web-sovellus ja kirjaa projekti: `firebase use --add`.
2. Ota käyttöön Authentication → Google ja Firestore.
3. Hosting-domainit (`<id>.web.app`, `<id>.firebaseapp.com`) ovat valmiiksi sallittuja. Lisää vain mahdollinen oma domain.
4. Kirjoita arvot tiedostoon `.env.local`: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` ja `VITE_FIREBASE_APP_ID`. Nämä ovat julkisia web-asetuksia, eivät salaisuuksia.
5. Aja `npm run deploy` (julkaisee myös säännöt).

## Maskotti

Tikka on sovelluksen oma piirros. Värit (punainen ja vihreä tikka) ovat 90-luvun Woodpecker-siiderin henkiset, mutta sovellus ei käytä brändin nimeä eikä logoa.
