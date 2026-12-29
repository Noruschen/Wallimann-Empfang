// Prüfungen der Anzeige in einem echten Browser (Chromium über Playwright), Teil 5: Störungen beim Laden.
// Während einer Aktualisierung oder bei einer Störung antwortet der Server für einzelne Dateien mit einem Fehler.
// Am Empfang drückt niemand auf «Neu laden»: Der Bildschirm muss sich selbst erholen.

import http from 'node:http';
import { starteBrowser, ende, gleichzeitig, pruefe, neueSeite, vor, antwort, BASIS, MIN } from './hilfe.mjs';

// Kleiner Zwischenserver: reicht alles an die Website weiter. Für Pfade, die «stoert» nennt, antwortet er mit Fehler 503.
async function zwischenserver(stoert = () => false) {
  const z = { stoert };
  const server = http.createServer(async (req, res) => {
    if (z.stoert(new URL(req.url, BASIS).pathname)) { res.writeHead(503, { 'Content-Type': 'text/plain' }); res.end('gestört'); return; }
    const a = await fetch(BASIS + req.url, { redirect: 'manual' });
    const kopf = Object.fromEntries(a.headers);
    for (const name of ['content-encoding', 'content-length', 'transfer-encoding']) delete kopf[name];
    res.writeHead(a.status, kopf);
    res.end(Buffer.from(await a.arrayBuffer()));
  });
  await new Promise((fertig) => server.listen(0, '127.0.0.1', fertig));
  z.basis = 'http://127.0.0.1:' + server.address().port;
  z.schliesse = () => { server.close(); server.closeAllConnections(); };
  return z;
}

// Läuft die Anzeige, und ist sie gestaltet? «neu»: Wurde die Seite seit dem letzten Merken neu geladen?
const lage = (seite) => seite.evaluate(() => {
  const buehne = document.getElementById('buehne'); // fehlt, wenn nur eine Fehlerseite dasteht
  return {
    laeuft: document.querySelector('.ebene.sichtbar .ansicht') !== null,
    gestaltet: buehne !== null && window.getComputedStyle(buehne).width === '1920px',
    neu: !window.gemerkt,
  };
});
const merke = (seite) => seite.evaluate(() => { window.gemerkt = true; });
// Uhr vorstellen, auch wenn die Seite dabei neu lädt
async function vorMitNeuladen(seite, ms) {
  await seite.clock.runFor(ms).catch(() => {});
  await seite.waitForTimeout(400);
  await seite.waitForLoadState('load');
  await vor(seite, 3000);
}

const browser = await starteBrowser();
const teile = [];

for (const [datei, was] of [['/anzeige/anzeige.js', 'das Programm'], ['/anzeige/anzeige.css', 'die Gestaltung']]) {
  teile.push(async () => {
    const z = await zwischenserver((pfad) => pfad === datei);
    const { ctx, seite } = await neueSeite(browser, { basis: z.basis, liefert: (t) => antwort(t) });
    const vorher = await lage(seite);
    await merke(seite);
    await vorMitNeuladen(seite, 31000);
    const noch = await lage(seite); // immer noch gestört: neu geladen, aber nichts gewonnen
    z.stoert = () => false;
    await vorMitNeuladen(seite, 31000);
    const nachher = await lage(seite);
    pruefe(`fehlt beim Laden ${was}, lädt sich die Seite alle 30 Sekunden neu, bis alles da ist`,
      !(vorher.laeuft && vorher.gestaltet) && noch.neu && !(noch.laeuft && noch.gestaltet) && nachher.laeuft && nachher.gestaltet, JSON.stringify([vorher, noch, nachher]));
    await ctx.close();
    z.schliesse();
  });
}

teile.push(async () => {
  const z = await zwischenserver();
  const { ctx, seite } = await neueSeite(browser, { basis: z.basis, liefert: (t) => antwort(t) });
  await seite.evaluate(() => navigator.serviceWorker.ready);
  await vor(seite, 3000);
  z.stoert = () => true; // der Server beantwortet jede Datei mit einem Fehler
  await merke(seite);
  await seite.reload();
  await vor(seite, 3000);
  const s = await lage(seite);
  pruefe('Neuladen bei gestörtem Server: die Anzeige startet aus dem Offline-Speicher', s.neu && s.laeuft && s.gestaltet, JSON.stringify(s));
  await ctx.close();
  z.schliesse();
});

teile.push(async () => {
  const { ctx, seite, zustand } = await neueSeite(browser, { liefert: (t) => antwort(t) });
  await merke(seite);
  let bemerkt = null; // Uhrzeit, zu der die Seite die neue Fassung zum ersten Mal gemeldet bekommt
  zustand.liefert = (t) => { bemerkt = bemerkt || t; return { ...antwort(t), version: 'v2' }; };
  let gewartet = null, laeuft = false;
  for (let i = 0; i < 12 && gewartet === null; i++) {
    await vorMitNeuladen(seite, 20 * 1000);
    const s = await lage(seite);
    if (s.neu) { gewartet = (await seite.evaluate(() => Date.now())) - bemerkt; laeuft = s.laeuft; }
  }
  await merke(seite);
  await vor(seite, 4 * MIN);
  const nochmals = (await lage(seite)).neu;
  pruefe('neue Fassung: Die Seite lädt sich genau einmal neu, erst rund 2 Minuten später',
    gewartet >= 2 * MIN && gewartet < 3.5 * MIN && laeuft && !nochmals, JSON.stringify({ gewartet, laeuft, nochmals }));
  await ctx.close();
});

await gleichzeitig(teile);
await ende(browser);
