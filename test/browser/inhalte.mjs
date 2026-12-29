// Prüfungen der Anzeige in einem echten Browser (Chromium über Playwright), Teil 2.
// News, Agenda, der Wechsel dazwischen und die Zeitleiste unten.
//
// Aufruf: zuerst «npm start» in einem zweiten Fenster, dann «npm run test:browser».
// Das startet alle Teile gleichzeitig.

import {
  starteBrowser, ende, gleichzeitig, pruefe, neueSeite, vor, sicht, antwort, besuch, solarwerte, mitAgenda, leiste, START, NEWS,
} from './hilfe.mjs';

const browser = await starteBrowser();
const teile = []; // unabhängig voneinander, sie laufen gleichzeitig

// ---------- 1. News und Solar wechseln ----------
teile.push(async () => {
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => antwort(z, { solar: solarwerte(z) }) });
  // Alle 4 Sekunden nachsehen. Gleiche Ansichten hintereinander zählen als eine.
  const proben = [];
  for (let i = 0; i < 24; i++) {
    const s = await sicht(seite);
    proben.push(s.art === 'solar' ? 'S' : s.text.split(' ').find((w) => /Erster|Zweiter|Dritter|Vierter/.test(w))?.[0] || '?');
    await vor(seite, 2800);
  }
  const folge = proben.filter((x, i) => i === 0 || x !== proben[i - 1]).join('');
  pruefe('ohne Agenda: Solar kommt nach dem dritten Artikel (Einstellung 3)', folge.startsWith('EZDSVEZ'), folge);
  pruefe('ein Artikel steht 12 Sekunden, die Solar-Seite 20', proben.filter((x) => x === 'S').length >= 4 && proben.slice(0, 5).filter((x) => x === 'E').length <= 4, proben.join(''));
  await ctx.close();
});

// ---------- 2. News und Agenda wie auf den News-Bildschirmen im Bus ----------
const kopf = (seite) => seite.evaluate(() => ({
  rahmen: document.getElementById('rahmen').className,
  logo: window.getComputedStyle(document.querySelector('.logo')).opacity,
  uhr: ['fontFamily', 'fontSize', 'color'].map((x) => window.getComputedStyle(document.getElementById('zeit'))[x]).join(' '),
}));
teile.push(async () => {
  const { ctx, seite, fehler } = await neueSeite(browser, { liefert: (z) => mitAgenda(z) });
  // Alle 4 Sekunden nachsehen, was läuft. Gleiche Ansichten hintereinander zählen als eine.
  const proben = [];
  const durchgaenge = [];
  let agendaSicht = null;
  let agendaKopf = null;
  let newsKopf = null;
  for (let i = 0; i < 26; i++) {
    const s = await sicht(seite);
    // Das Ausblenden des Logos dauert 0.9 Sekunden echte Zeit, darum kurz warten
    if (s.art.startsWith('agenda') && !agendaSicht) { await seite.waitForTimeout(1100); agendaSicht = s; agendaKopf = await kopf(seite); }
    if (s.art.startsWith('news') && i === 1) { await seite.waitForTimeout(1100); newsKopf = await kopf(seite); }
    proben.push(s.art.startsWith('agenda') ? 'A' : s.text.split(' ').find((w) => /Erster|Zweiter|Dritter|Vierter/.test(w))?.[0] || '?');
    const lauf = proben[i] + ' ' + await leiste(seite);
    if (durchgaenge[durchgaenge.length - 1] !== lauf) { durchgaenge.push(lauf); }
    await vor(seite, 2800);
  }
  const folge = proben.filter((x, i) => i === 0 || x !== proben[i - 1]).join('');
  const ersteAgenda = proben.indexOf('A');
  let dauerAgenda = 0;
  while (proben[ersteAgenda + dauerAgenda] === 'A') dauerAgenda++;
  pruefe('Reihenfolge: zwei News, Agenda, zwei News, Agenda, dann von vorn', folge.startsWith('EZADVAE'), folge + ' (' + proben.join('') + ')');
  pruefe('die Agenda bleibt 20 Sekunden stehen, ein Artikel 12', dauerAgenda >= 4 && dauerAgenda <= 6 && proben.filter((x) => x === 'E').length >= 3, proben.join(''));
  const t = agendaSicht ? agendaSicht.text : '';
  pruefe('Agenda zeigt die nächsten vier Veranstaltungen, vergangene und die fünfte fehlen',
    agendaSicht && agendaSicht.art === 'agenda n4' && t.includes('Agenda') && t.includes('Lesung im Gartensaal') && t.includes('Ausstellung im Stift')
    && t.includes('Adventsmarkt') && t.includes('Heimrunde') && !t.includes('Schon vorbei') && !t.includes('Fünfter Eintrag'), t);
  pruefe('Agenda nennt den Tag: Heute, Wochentag, Zeitraum mit «bis»',
    t.includes('Heute 25.11. Lesung') && t.includes('bis 29.11. Sonntag Ausstellung') && t.includes('28.11. Samstag Adventsmarkt') && t.includes('28.11. bis 29.11. Heimrunde'), t);
  pruefe('Kopfzeile über der Agenda: durchsichtig, ohne Logo', agendaKopf && agendaKopf.rahmen === 'rahmen voll vblau' && agendaKopf.logo === '0', JSON.stringify(agendaKopf));
  pruefe('Kopfzeile über den News ohne Bild: durchsichtig, ohne Logo', newsKopf && newsKopf.rahmen === 'rahmen voll vblau' && newsKopf.logo === '0', JSON.stringify(newsKopf));
  pruefe('die Uhr hat auf News und Agenda dieselbe Schrift und Grösse',
    newsKopf && agendaKopf && newsKopf.uhr.replace(/ rgb.*/, '') === agendaKopf.uhr.replace(/ rgb.*/, '') && newsKopf.uhr.includes('Nunito'), JSON.stringify([newsKopf, agendaKopf]));
  pruefe('Zeitleiste: Auf jeder Seite läuft sie einmal durch, genau so lange, wie die Seite steht',
    durchgaenge.slice(0, 6).join(' | ') === 'E 12000 | Z 12000 | A 20000 | D 12000 | V 12000 | A 20000', durchgaenge.join(' | '));
  const r = await seite.evaluate(() => ({ gehackt: window.gehackt === 1 }));
  pruefe('Text aus der Agenda wird nie als HTML ausgeführt', !r.gehackt, JSON.stringify(r));
  pruefe('keine Skriptfehler mit Agenda', fehler.length === 0, fehler.join(' | '));
  await ctx.close();
});
teile.push(async () => {
  // Begrüssung behält die weisse Kopfzeile mit Logo
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => mitAgenda(z, { begruessungen: [besuch(START, 'Muster Verpackungen AG')] }) });
  await seite.waitForTimeout(1100); // beim Start blendet das Logo in 0.9 Sekunden ein
  const k = await kopf(seite);
  pruefe('Begrüssung: Kopfzeile mit Logo bleibt, auch wenn News und Agenda bereitstehen', (await sicht(seite)).art === 'begruessung' && k.rahmen === 'rahmen' && k.logo === '1', JSON.stringify(k));
  await ctx.close();
});
teile.push(async () => {
  // Agenda ausgeschaltet: nur News
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => mitAgenda(z, { einstellungen: { agendaNachArtikeln: 0 } }) });
  const arten = [];
  for (let i = 0; i < 5; i++) { arten.push((await sicht(seite)).art.split(' ')[0]); await vor(seite, 10800); }
  pruefe('Agenda ausgeschaltet (0): es laufen nur News', arten.every((a) => a === 'news'), arten.join(','));
  await ctx.close();
});
teile.push(async () => {
  // Ungerade Anzahl News: Die Agenda kommt nie schon nach einem einzigen Artikel
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => { const a = mitAgenda(z); a.news = NEWS.slice(0, 3); return a; } });
  const proben = [];
  for (let i = 0; i < 24; i++) {
    const s = await sicht(seite);
    proben.push(s.art.startsWith('agenda') ? 'A' : s.text.split(' ').find((w) => /Erster|Zweiter|Dritter/.test(w))?.[0] || '?');
    await vor(seite, 2800);
  }
  const folge = proben.filter((x, i) => i === 0 || x !== proben[i - 1]).join('');
  pruefe('drei News: zwei News, Agenda, dritte News, dann von vorn', folge.startsWith('EZADEZA'), folge);
  await ctx.close();
});
teile.push(async () => {
  // Die Zeitleiste bei vielen News ohne Agenda, bei mehreren Besuchen und bei einem einzigen Besuch
  const viele = Array.from({ length: 10 }, (_, i) => ({ ...NEWS[0], id: 'n' + i, titel: 'Artikel ' + (i + 1) }));
  const { ctx, seite, zustand } = await neueSeite(browser, { liefert: (z) => antwort(z, { news: viele }) });
  const folge = [];
  for (let i = 0; i < 11; i++) { folge.push((await sicht(seite)).text.match(/Artikel (\d+)/)?.[1] + ':' + await leiste(seite)); await vor(seite, 10800); }
  pruefe('Zeitleiste bei zehn News ohne Agenda: Sie läuft bei jedem Artikel neu durch', folge.join(' ') === '1 2 3 4 5 6 7 8 9 10 1'.split(' ').map((n) => n + ':12000').join(' '), folge.join(' '));
  zustand.liefert = (z) => antwort(z, { news: viele, begruessungen: [besuch(z, 'Muster Verpackungen AG'), besuch(z, 'Beispiel Verlag AG')] });
  await vor(seite, 61000);
  pruefe('Zeitleiste bei zwei Besuchen: 10 Sekunden je Besuch', (await sicht(seite)).art === 'begruessung' && await leiste(seite) === 10000, String(await leiste(seite)));
  zustand.liefert = (z) => antwort(z, { news: viele, begruessungen: [besuch(z, 'Muster Verpackungen AG')] });
  await vor(seite, 75000);
  pruefe('ein einziger Besuch: keine Zeitleiste', (await sicht(seite)).art === 'begruessung' && await leiste(seite) === 0, String(await leiste(seite)));
  await ctx.close();
});
teile.push(async () => {
  // Zwei News, Agenda und Solar-Seite: Jede Seite hat ihre eigene Dauer
  const { ctx, seite, zustand } = await neueSeite(browser, { liefert: (z) => mitAgenda(z, { news: NEWS.slice(0, 2), solar: solarwerte(z) }) });
  const folge = [];
  for (const dauer of [12, 12, 20, 20, 12]) { folge.push((await sicht(seite)).art[0] + ':' + await leiste(seite)); await vor(seite, dauer * 1000 - 1200); }
  pruefe('Zeitleiste bei zwei News, Agenda und Solar: 12, 12, 20 und 20 Sekunden', folge.join(' ') === 'n:12000 n:12000 a:20000 s:20000 n:12000', folge.join(' '));
  // Bleibt nur noch eine Seite übrig, verschwindet die Zeitleiste. Ändert sich ihr Inhalt, wird sie neu gezeichnet.
  zustand.liefert = (z) => mitAgenda(z, { news: [] });
  await vor(seite, 85000);
  pruefe('nur noch die Agenda: sie erscheint, ohne Zeitleiste', (await sicht(seite)).art.startsWith('agenda') && await leiste(seite) === 0, JSON.stringify([await sicht(seite), await leiste(seite)]));
  zustand.liefert = (z) => antwort(z, { news: [NEWS[2]] });
  await vor(seite, 85000);
  pruefe('kommt statt der Agenda ein einziger Artikel, erscheint er', (await sicht(seite)).text.includes('Dritter Artikel'), JSON.stringify(await sicht(seite)));
  zustand.liefert = (z) => antwort(z, { news: [{ ...NEWS[2], titel: 'Dritter Artikel, korrigiert' }] });
  await vor(seite, 85000);
  pruefe('wird der Titel dieses Artikels korrigiert, erscheint der neue', (await sicht(seite)).text.includes('korrigiert'), JSON.stringify(await sicht(seite)));
  await ctx.close();
});
await gleichzeitig(teile);
await ende(browser);
