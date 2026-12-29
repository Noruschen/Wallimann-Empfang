// Prüfungen der Anzeige in einem echten Browser (Chromium über Playwright), Teil 1.
// Begrüssung, Ausfall des Internets, Neuladen ohne Internet, Schlüssel, Betriebszeiten.
//
// Aufruf: zuerst «npm start» in einem zweiten Fenster, dann «npm run test:browser».
// Das startet alle Teile gleichzeitig.

import {
  starteBrowser, ende, gleichzeitig, pruefe, neueSeite, vor, sicht, antwort, besuch, solarwerte, MIN, START,
} from './hilfe.mjs';

const browser = await starteBrowser();
const teile = []; // unabhängig voneinander, sie laufen gleichzeitig

// ---------- 1. Begrüssung und Wechsel ----------
teile.push(async () => {
  const { ctx, seite, fehler } = await neueSeite(browser, { liefert: (z) => antwort(z, { begruessungen: [besuch(START, 'Muster Verpackungen AG', 'Frau Anna Beispiel')] }) });
  let s = await sicht(seite);
  pruefe('Begrüssung erscheint mit Firma und Name, ohne Ansprechperson', s.art === 'begruessung' && s.text.includes('Herzlich willkommen') && s.text.includes('Muster Verpackungen AG') && s.text.includes('Frau Anna Beispiel') && !s.text.includes('Ansprechperson'), s.text);
  pruefe('Datum und Uhrzeit kommen vom Server (Zürcher Zeit)', s.datum === 'Mittwoch, 25.11.2026' && s.uhr === '09:00', s.datum + ' ' + s.uhr);
  await vor(seite, 40000);
  s = await sicht(seite);
  pruefe('während der Begrüssung laufen keine News', s.art === 'begruessung', s.art);
  const gespeichert = await seite.evaluate(() => JSON.stringify(Object.assign({}, window.localStorage)));
  pruefe('Namen von Besuchen werden nicht auf dem Gerät gespeichert', !gespeichert.includes('Muster Verpackungen') && !gespeichert.includes('Beispiel'), gespeichert.slice(0, 200));
  pruefe('keine Skriptfehler', fehler.length === 0, fehler.join(' | '));
  await ctx.close();
});

// ---------- 2. Zwei Besuche wechseln alle 10 Sekunden ----------
teile.push(async () => {
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => antwort(z, { begruessungen: [besuch(START, 'Erste Firma AG'), besuch(START, 'Zweite Firma GmbH')] }) });
  const gesehen = [];
  for (let i = 0; i < 5; i++) { gesehen.push((await sicht(seite)).text.includes('Erste Firma') ? 1 : 2); await vor(seite, 8800); }
  pruefe('zwei Besuche gleichzeitig wechseln sich alle 10 Sekunden ab', gesehen.join('') === '12121' || gesehen.join('') === '21212', gesehen.join(''));
  await ctx.close();
});

// ---------- 3. Fremder Text wird nie als HTML ausgeführt ----------
teile.push(async () => {
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => antwort(z, { begruessungen: [besuch(START, '<img src=x onerror="window.gehackt=1"> Firma', '<script>window.gehackt=1</script>')] }) });
  await vor(seite, 3000);
  const r = await seite.evaluate(() => ({ gehackt: window.gehackt === 1, bilder: document.querySelectorAll('.begruessung img').length }));
  pruefe('Text aus dem Kalender wird nie als HTML ausgeführt', !r.gehackt && r.bilder === 0, JSON.stringify(r));
  await ctx.close();
});

// ---------- 4. Internet fällt aus ----------
teile.push(async () => {
  const { ctx, seite, zustand } = await neueSeite(browser, {
    liefert: (z) => antwort(z, { begruessungen: [besuch(START, 'Muster Verpackungen AG')], solar: solarwerte(z) }),
  });
  pruefe('vor dem Ausfall läuft die Begrüssung', (await sicht(seite)).art === 'begruessung');
  zustand.offline = true;
  await vor(seite, 100 * 1000);
  pruefe('100 Sekunden ohne Internet: Begrüssung bleibt noch (Grenze 2 Minuten)', (await sicht(seite)).art === 'begruessung');
  await vor(seite, 60 * 1000);
  let s = await sicht(seite);
  pruefe('nach 2 Minuten ohne Internet verschwindet die Begrüssung, News und Solar laufen', (s.art.startsWith('news') || s.art === 'solar') && !s.text.includes('Muster'), s.art + ' ' + s.text);
  pruefe('die Uhr läuft ohne Internet weiter', s.uhr === '09:02', s.uhr);
  const arten = new Set();
  for (let i = 0; i < 6; i++) { arten.add((await sicht(seite)).art); await vor(seite, 12000); }
  pruefe('Solar läuft kurz nach dem Ausfall noch mit (Werte jünger als 10 Minuten)', arten.has('solar'), [...arten].join(','));
  await vor(seite, 9 * MIN);
  const spaeter = new Set();
  for (let i = 0; i < 8; i++) { const x = await sicht(seite); spaeter.add(x.art); await vor(seite, 12000); }
  pruefe('10 Minuten alte Solarwerte werden ausgelassen, News laufen weiter', !spaeter.has('solar') && [...spaeter].every((a) => a.startsWith('news')), [...spaeter].join(','));
  pruefe('es erscheint nie eine Fehlermeldung', !(await seite.evaluate(() => document.body.innerText)).match(/fehler|error|offline/i));
  // Internet kommt zurück
  zustand.offline = false;
  await vor(seite, 65 * 1000);
  s = await sicht(seite);
  pruefe('sobald das Internet zurück ist, erscheint die Begrüssung wieder', s.art === 'begruessung', s.art);
  await ctx.close();
});

// ---------- 5. Neuladen ohne Internet (Offline-Speicher) ----------
teile.push(async () => {
  const { ctx, seite, zustand } = await neueSeite(browser, { liefert: (z) => antwort(z, { begruessungen: [besuch(START, 'Muster Verpackungen AG')] }) });
  // Warten, bis der Offline-Speicher bereit ist
  await seite.evaluate(() => navigator.serviceWorker.ready);
  await vor(seite, 3000);
  zustand.offline = true;
  await ctx.setOffline(true);
  let geladen = true;
  try { await seite.reload({ waitUntil: 'domcontentloaded' }); } catch { geladen = false; }
  await seite.clock.install({ time: new Date(START + 5 * MIN) }).catch(() => {});
  await seite.waitForTimeout(1500);
  await vor(seite, 3000);
  const s = geladen ? await sicht(seite) : { art: null, text: '' };
  pruefe('Neuladen ohne Internet: die Anzeige startet aus dem Offline-Speicher', geladen && s.art !== null, String(s.art));
  pruefe('nach dem Neuladen ohne Internet laufen die gespeicherten News, ohne Begrüssung', geladen && s.art.startsWith('news') && !s.text.includes('Muster'), s.art + ' ' + s.text);
  await ctx.close();
});

// ---------- 6. Ohne oder mit falschem Schlüssel ----------
teile.push(async () => {
  const { ctx, seite, zustand } = await neueSeite(browser, { liefert: (z) => antwort(z), mitSchluessel: false });
  const s = await sicht(seite);
  pruefe('ohne geheimen Schlüssel: nur das Logo, keine Abfrage beim Server', s.art === 'standard' && zustand.aufrufe === 0, s.art + ' ' + zustand.aufrufe);
  await ctx.close();
});
teile.push(async () => {
  const { ctx, seite, zustand } = await neueSeite(browser, { liefert: (z) => antwort(z, { begruessungen: [besuch(START, 'Muster Verpackungen AG')] }) });
  zustand.status = 401;
  await vor(seite, 65 * 1000);
  const s = await sicht(seite);
  const gespeichert = await seite.evaluate(() => window.localStorage.getItem('empfang.daten'));
  pruefe('Server lehnt den Schlüssel ab (gewechselt): nur noch das Logo, gespeicherte Inhalte sind gelöscht', s.art === 'standard' && gespeichert === 'null', s.art + ' ' + gespeichert);
  await ctx.close();
});

// ---------- 7. Betriebszeiten ----------
teile.push(async () => {
  const abend = Date.UTC(2026, 10, 25, 19, 0, 0); // Mittwoch, 20:00 Zürcher Zeit
  const { ctx, seite, zustand } = await neueSeite(browser, { zeit: abend, liefert: (z) => antwort(z) });
  pruefe('ausserhalb der Betriebszeiten bleibt der Bildschirm schwarz', (await sicht(seite)).schwarz === true);
  zustand.liefert = (z) => antwort(z, { begruessungen: [besuch(abend, 'Abendbesuch AG')] });
  await vor(seite, 65 * 1000);
  const s = await sicht(seite);
  pruefe('eine Begrüssung hat Vorrang und erscheint auch ausserhalb der Betriebszeiten', !s.schwarz && s.art === 'begruessung' && s.text.includes('Abendbesuch'), JSON.stringify(s));
  await ctx.close();
});
teile.push(async () => {
  const samstag = Date.UTC(2026, 10, 28, 9, 0, 0);
  const { ctx, seite } = await neueSeite(browser, { zeit: samstag, liefert: (z) => antwort(z) });
  pruefe('am Samstag bleibt der Bildschirm schwarz', (await sicht(seite)).schwarz === true);
  await ctx.close();
});

// ---------- 8. Leere Daten, lange Texte, Fenster der Begrüssung ----------
teile.push(async () => {
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => antwort(z, { news: [] }) });
  pruefe('gibt es gar nichts, erscheint die ruhige Standardfolie mit Logo', (await sicht(seite)).art === 'standard');
  await ctx.close();
});
teile.push(async () => {
  const lang = 'Genossenschaft für nachhaltige Verpackungslösungen Zentralschweiz';
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => antwort(z, { begruessungen: [besuch(START, lang, 'Herr Dr. Maximilian von Beispielhausen')] }) });
  const m = await seite.evaluate(() => {
    const f = document.querySelector('.ebene.sichtbar .firma'); const r = f.getBoundingClientRect();
    const b = document.querySelector('.ebene.sichtbar .besuch').getBoundingClientRect();
    const skala = document.getElementById('buehne').getBoundingClientRect().width / 1920;
    return { rechts: r.right / skala, hoehe: r.height / skala, besuchUnten: b.bottom / skala, schrift: parseInt(getComputedStyle(f).fontSize, 10) };
  });
  pruefe('ein sehr langer Firmenname passt auf den Bildschirm (Schrift wird kleiner, nichts überlappt)', m.rechts <= 1830 && m.besuchUnten <= 1050 && m.schrift < 168 && m.schrift >= 84, JSON.stringify(m));
  await ctx.close();
});
teile.push(async () => {
  // Besuch um 10:00: Die Anzeige bekommt ihn kurz vorher und schaltet genau zur Fensterzeit um
  const termin = START + 60 * MIN;
  const { ctx, seite } = await neueSeite(browser, { zeit: START + 29 * MIN, liefert: (z) => antwort(z, { begruessungen: [{ von: termin - 30 * MIN, bis: termin + 15 * MIN, firma: 'Pünktlich AG', name: null }] }) });
  pruefe('31 Minuten vor dem Termin: noch News', (await sicht(seite)).art.startsWith('news'));
  await vor(seite, 62 * 1000);
  pruefe('30 Minuten vor dem Termin: Begrüssung', (await sicht(seite)).art === 'begruessung');
  await vor(seite, 44 * MIN);
  pruefe('14 Minuten nach Terminbeginn: Begrüssung läuft noch', (await sicht(seite)).art === 'begruessung');
  await vor(seite, 75 * 1000);
  pruefe('15 Minuten nach Terminbeginn: wieder News', (await sicht(seite)).art.startsWith('news'));
  await ctx.close();
});

teile.push(async () => {
  // Hochkant ist wenig Platz: Ein langes Wort im Firmennamen wird kleiner, aber nicht mitten drin getrennt
  const { ctx, seite } = await neueSeite(browser, { breite: 1080, hoehe: 1920, liefert: (z) => antwort(z, { begruessungen: [besuch(z, 'Einwohnergemeindeverwaltung Beromünster', 'Frau Anna Beispiel')] }) });
  const m = await seite.evaluate(() => {
    const f = document.querySelector('.ebene.sichtbar .firma');
    const bereich = document.createRange();
    const hoehe = (stelle) => {
      bereich.setStart(f.firstChild, stelle);
      bereich.setEnd(f.firstChild, stelle + 1);
      return Math.round(bereich.getBoundingClientRect().top);
    };
    const wort = f.firstChild.nodeValue.indexOf(' ');
    return { erster: hoehe(0), letzter: hoehe(wort - 1), zweites: hoehe(wort + 1), rechts: Math.round(f.getBoundingClientRect().right), schrift: parseInt(window.getComputedStyle(f).fontSize, 10) };
  });
  pruefe('Begrüssung hochkant: Ein langes Wort im Firmennamen steht auf einer Zeile', m.erster === m.letzter && m.zweites > m.erster && m.rechts <= 1080 - 60 && m.schrift >= 56, JSON.stringify(m));
  await ctx.close();
});

await gleichzeitig(teile);
await ende(browser);
