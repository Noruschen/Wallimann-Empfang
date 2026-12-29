// Gemeinsame Werkzeuge der Browser-Prüfungen (anzeige.mjs, inhalte.mjs, solar.mjs, gestaltung.mjs, stoerung.mjs).
// Playwright gehört bewusst nicht zu den Abhängigkeiten des Projekts. Fehlt es, bricht der Test mit einem Hinweis ab.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.log('Playwright ist nicht installiert. Dieser Test wird übersprungen.');
  process.exit(0);
}

export const BASIS = process.env.BASIS || 'http://127.0.0.1:8787';
export const SCHLUESSEL = 'beispiel-schluessel-nur-lokal';
export const MIN = 60000;
// Mittwoch, 25.11.2026, 09:00 Zürcher Zeit
export const START = Date.UTC(2026, 10, 25, 8, 0, 0);

const ergebnisse = [];
export function pruefe(name, bedingung, detail = '') {
  ergebnisse.push({ name, ok: Boolean(bedingung), detail });
  console.log((bedingung ? 'ok      ' : 'FEHLER  ') + name + (bedingung || !detail ? '' : '  -> ' + detail));
}

export const NEWS = [
  { id: 'a', titel: 'Erster Artikel aus Beromünster', ort: 'Beromünster', rubrik: 'Kultur', datum: '25.11.2026', bild: null },
  { id: 'b', titel: 'Zweiter Artikel aus Rickenbach', ort: 'Rickenbach', rubrik: 'Sport', datum: '25.11.2026', bild: null },
  { id: 'c', titel: 'Dritter Artikel aus Gunzwil', ort: 'Gunzwil', rubrik: 'Politik', datum: '24.11.2026', bild: null },
  { id: 'd', titel: 'Vierter Artikel aus Neudorf', ort: 'Neudorf', rubrik: 'Vereinsleben', datum: '24.11.2026', bild: null },
];

// Solarwerte, wie sie der Server für den 25.11.2026 schickt (Sonne von 07:45 bis 16:43)
export const SONNE = { auf: Date.UTC(2026, 10, 25, 6, 45), unter: Date.UTC(2026, 10, 25, 15, 43) };
export function solarwerte(zeit, zusatz = {}) {
  return {
    zeit, beispiel: false, leistungKw: 18.4, heuteKwh: 12.4, monatKwh: 742.3, jahrKwh: 24180, gesamtKwh: 251340,
    verlauf: [[zeit - 60 * MIN, 2], [zeit - 30 * MIN, 9.5], [zeit - 5 * MIN, 15.2]],
    wetter: { grad: 4, art: 'leichtbewoelkt', text: 'wolkig' }, herkunft: 'Fronius Solar.web', sonne: SONNE, ...zusatz,
  };
}

export function antwort(zeit, zusatz = {}) {
  return {
    ok: true, zeit, zone: { versatzMin: 60, wechsel: null }, begruessungen: [], news: NEWS, solar: null, version: 'v1',
    einstellungen: { dauerAnsichtSek: 12, dauerBesuchSek: 10, solarNachArtikeln: 3, design: 1, betrieb: { tage: [1, 2, 3, 4, 5], von: '06:30', bis: '18:00' } },
    ...zusatz,
  };
}

// Ein kleines Bild als data-Adresse, damit die Prüfung kein Internet braucht
export const BILD = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg==';
const AGENDA = [
  { id: 'v0', titel: 'Schon vorbei', ort: 'Beromünster', rubrik: 'Kultur', von: '2026-11-24', bis: '2026-11-24', bild: null },
  { id: 'v1', titel: 'Lesung im Gartensaal', ort: 'Beromünster', rubrik: 'Kultur', von: '2026-11-25', bis: '2026-11-25', bild: BILD },
  { id: 'v2', titel: 'Ausstellung im Stift', ort: 'Beromünster', rubrik: 'Kultur', von: '2026-10-10', bis: '2026-11-29', bild: null },
  { id: 'v3', titel: 'Adventsmarkt', ort: 'Rickenbach', rubrik: 'Sonstiges', von: '2026-11-28', bis: '2026-11-28', bild: BILD },
  { id: 'v4', titel: 'Heimrunde <img src=x onerror="window.gehackt=1">', ort: 'Gunzwil', rubrik: 'Sport', von: '2026-11-28', bis: '2026-11-29', bild: BILD },
  { id: 'v5', titel: 'Fünfter Eintrag', ort: 'Neudorf', rubrik: 'Musik', von: '2026-12-05', bis: '2026-12-05', bild: BILD },
];
export const mitAgenda = (z, zusatz = {}) => {
  const a = antwort(z, { agenda: AGENDA, agendaMehr: true, ...zusatz });
  a.einstellungen = { ...a.einstellungen, agendaNachArtikeln: 2, dauerAgendaSek: 20, ...(zusatz.einstellungen || {}) };
  return a;
};

export const besuch = (zeit, firma, name = null) => ({ von: zeit - 10 * MIN, bis: zeit + 30 * MIN, firma, name });

// Mit «beiBild» gibt es zu jeder Adresse /newsbild/… ein kleines Bild, und die Funktion erfährt, welches geholt wurde.
export async function neueSeite(browser, { zeit = START, liefert, mitSchluessel = true, breite = 1920, hoehe = 1080, beiBild, basis = BASIS } = {}) {
  const ctx = await browser.newContext({ viewport: { width: breite, height: hoehe } });
  if (beiBild) {
    await ctx.route('**/newsbild/*', (route) => {
      beiBild(route.request().url().split('/').pop());
      return route.fulfill({ contentType: 'image/png', headers: { 'Cache-Control': 'public, max-age=604800, immutable' }, body: Buffer.from(BILD.split(',')[1], 'base64') });
    });
  }
  const seite = await ctx.newPage();
  const fehler = [];
  seite.on('pageerror', (e) => fehler.push(String(e)));
  await seite.clock.install({ time: new Date(zeit) });
  const zustand = { liefert, aufrufe: 0, status: 200, offline: false };
  await ctx.route('**/api/anzeige*', async (route) => {
    zustand.aufrufe++;
    if (zustand.offline) return route.abort('internetdisconnected');
    if (zustand.status !== 200) return route.fulfill({ status: zustand.status, contentType: 'application/json', body: '{"ok":false}' });
    let jetzt;
    try {
      jetzt = await seite.evaluate(() => Date.now());
    } catch {
      return route.abort(); // die Seite lädt gerade neu, diese Antwort braucht niemand mehr
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(zustand.liefert(jetzt)) });
  });
  await seite.goto(basis + '/anzeige/' + (mitSchluessel ? '#k=' + SCHLUESSEL : ''));
  await vor(seite, 2500);
  return { ctx, seite, zustand, fehler };
}

// Stellt die Uhr im Browser vor. Danach bekommt der Browser kurz echte Zeit, damit
// Antworten des Servers ankommen, und die Uhr läuft noch gut eine Sekunde weiter.
export async function vor(seite, ms) {
  await seite.clock.runFor(ms);
  await seite.waitForTimeout(250);
  await seite.clock.runFor(1200);
  await seite.waitForTimeout(100);
}

export const sicht = (seite) => seite.evaluate(() => {
  const e = document.querySelector('.ebene.sichtbar .ansicht');
  return {
    art: e ? e.className.replace('ansicht ', '') : null,
    text: e ? e.innerText.replace(/\s+/g, ' ').trim() : '',
    schwarz: document.getElementById('schwarz').className.includes('an'),
    uhr: document.getElementById('zeit').innerText,
    datum: document.getElementById('datum').innerText,
  };
});

// Die Zeitleiste unten: Wie lange braucht sie für einen Durchgang (ms)? Ohne Leiste 0.
export const leiste = (seite) => seite.evaluate(() => {
  const feld = document.getElementById('leiste');
  const lauf = feld.querySelectorAll('.lauf');
  if (window.getComputedStyle(feld).display === 'none' || lauf.length !== 1 || lauf[0].style.transform !== 'scaleX(1)') { return 0; }
  return parseFloat(window.getComputedStyle(lauf[0]).transitionDuration) * 1000;
});

export const starteBrowser = () => chromium.launch();

// Lässt voneinander unabhängige Teile gleichzeitig laufen, höchstens vier auf einmal
export async function gleichzeitig(teile) {
  const offen = teile.slice();
  await Promise.all([0, 1, 2, 3].map(async () => { while (offen.length) await offen.shift()(); }));
}

// Am Schluss jeder Datei: Browser schliessen, Ergebnis nennen, bei Fehlern mit Fehlercode enden
export async function ende(browser) {
  await browser.close();
  const fehlgeschlagen = ergebnisse.filter((e) => !e.ok);
  console.log(`\n${ergebnisse.length} Prüfungen, ${ergebnisse.length - fehlgeschlagen.length} in Ordnung, ${fehlgeschlagen.length} fehlgeschlagen`);
  process.exit(fehlgeschlagen.length ? 1 : 0);
}
