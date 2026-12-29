// Prüfungen der Anzeige in einem echten Browser (Chromium über Playwright), Teil 2.
// News, Agenda, der Wechsel dazwischen und der Balken unten.
//
// Aufruf: zuerst «npm start» in einem zweiten Fenster, dann «npm run test:browser».
// Das startet die drei Dateien anzeige.mjs, inhalte.mjs und solar.mjs gleichzeitig.

import {
  starteBrowser, ende, pruefe, neueSeite, vor, sicht, antwort, besuch, solarwerte, mitAgenda, balken, BILD, START, NEWS,
} from './hilfe.mjs';

const browser = await starteBrowser();

// ---------- 1. News und Solar wechseln ----------
{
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
}

// ---------- 2. News und Agenda wie auf den Bildschirmen in Bus und Poststelle ----------
const kopf = (seite) => seite.evaluate(() => ({
  rahmen: document.getElementById('rahmen').className,
  logo: window.getComputedStyle(document.querySelector('.logo')).opacity,
  uhr: ['fontFamily', 'fontSize', 'color'].map((x) => window.getComputedStyle(document.getElementById('zeit'))[x]).join(' '),
}));
{
  const { ctx, seite, fehler } = await neueSeite(browser, { liefert: (z) => mitAgenda(z) });
  // Alle 4 Sekunden nachsehen, was läuft. Gleiche Ansichten hintereinander zählen als eine.
  const proben = [];
  const balkenFolge = [];
  let agendaSicht = null;
  let agendaKopf = null;
  let newsKopf = null;
  for (let i = 0; i < 26; i++) {
    const s = await sicht(seite);
    // Das Ausblenden des Logos dauert 0.9 Sekunden echte Zeit, darum kurz warten
    if (s.art.startsWith('agenda') && !agendaSicht) { await seite.waitForTimeout(1100); agendaSicht = s; agendaKopf = await kopf(seite); }
    if (s.art.startsWith('news') && i === 1) { await seite.waitForTimeout(1100); newsKopf = await kopf(seite); }
    const b = await balken(seite);
    if (balkenFolge[balkenFolge.length - 1] !== b.text + ' ' + b.dauer) { balkenFolge.push(b.text + ' ' + b.dauer); }
    proben.push(s.art.startsWith('agenda') ? 'A' : s.text.split(' ').find((w) => /Erster|Zweiter|Dritter|Vierter/.test(w))?.[0] || '?');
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
  pruefe('Kopfzeile über der Agenda: durchsichtig, ohne Logo', agendaKopf && agendaKopf.rahmen === 'rahmen voll vagenda' && agendaKopf.logo === '0', JSON.stringify(agendaKopf));
  pruefe('Kopfzeile über den News ohne Bild: durchsichtig, ohne Logo', newsKopf && newsKopf.rahmen === 'rahmen voll vnews vrot' && newsKopf.logo === '0', JSON.stringify(newsKopf));
  pruefe('die Uhr hat auf News und Agenda dieselbe Schrift und Grösse',
    newsKopf && agendaKopf && newsKopf.uhr.replace(/ rgb.*/, '') === agendaKopf.uhr.replace(/ rgb.*/, '') && newsKopf.uhr.includes('Nunito'), JSON.stringify([newsKopf, agendaKopf]));
  pruefe('Balken unten: ein Abschnitt pro Seite bis zur Agenda, der laufende füllt sich so lange, wie die Seite steht',
    balkenFolge.slice(0, 6).join(' | ') === '>.. 12000 | x>. 12000 | xx> 20000 | >.. 12000 | x>. 12000 | xx> 20000', balkenFolge.join(' | '));
  const r = await seite.evaluate(() => ({ gehackt: window.gehackt === 1 }));
  pruefe('Text aus der Agenda wird nie als HTML ausgeführt', !r.gehackt, JSON.stringify(r));
  pruefe('keine Skriptfehler mit Agenda', fehler.length === 0, fehler.join(' | '));
  await ctx.close();
}
{
  // News mit Bild: Das Bild füllt den Bildschirm, der Text steht im Bild
  const news = [{ id: 'x', titel: 'Artikel mit Bild', ort: 'Gunzwil', rubrik: 'Mosaik', datum: '25.11.2026', bild: BILD, bildBreite: 1200, bildHoehe: 900 }];
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => antwort(z, { news }) });
  const m = await seite.evaluate(() => {
    const a = document.querySelector('.ebene.sichtbar .ansicht');
    const r = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
    return {
      klasse: a.className,
      bild: a.querySelector('.bild').style.backgroundImage.slice(0, 15),
      feld: r(a.querySelector('.bildfeld')),
      titel: r(a.querySelector('.titel')),
      meta: a.querySelector('.meta').innerText,
      rubrik: a.querySelector('.rubrik').innerText,
      zeichen: !!a.querySelector('.mzeichen'),
      schrift: window.getComputedStyle(a.querySelector('.titel')).fontFamily,
      fett: window.getComputedStyle(a.querySelector('.titel')).fontWeight,
      geladen: document.fonts.check('800 100px Inter'),
    };
  });
  pruefe('News mit Bild: Bild über den ganzen Bildschirm, Titel im Bild, Rubrik, Ort und Datum, Zeichen von michelnews',
    m.klasse.startsWith('ansicht news') && !m.klasse.includes('ohnebild') && m.bild.startsWith('url("data:') && m.feld.l <= 0 && m.feld.t <= 0 && m.feld.r >= 1920 && m.feld.b >= 1080
    && m.titel.t > 540 && m.titel.b < 1080 && m.meta === 'Gunzwil, 25.11.2026' && m.rubrik === 'Mosaik' && m.zeichen && m.schrift.startsWith('Inter') && m.fett === '800' && m.geladen, JSON.stringify(m));
  pruefe('eine einzige Seite: kein Balken', (await balken(seite)).text === '');
  await ctx.close();
}
{
  // Begrüssung behält die weisse Kopfzeile mit Logo
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => mitAgenda(z, { begruessungen: [besuch(START, 'Muster Verpackungen AG')] }) });
  await seite.waitForTimeout(1100); // beim Start blendet das Logo in 0.9 Sekunden ein
  const k = await kopf(seite);
  pruefe('Begrüssung: Kopfzeile mit Logo bleibt, auch wenn News und Agenda bereitstehen', (await sicht(seite)).art === 'begruessung' && k.rahmen === 'rahmen' && k.logo === '1', JSON.stringify(k));
  await ctx.close();
}
{
  // Agenda ausgeschaltet: nur News
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => mitAgenda(z, { einstellungen: { agendaNachArtikeln: 0 } }) });
  const arten = [];
  for (let i = 0; i < 5; i++) { arten.push((await sicht(seite)).art.split(' ')[0]); await vor(seite, 10800); }
  pruefe('Agenda ausgeschaltet (0): es laufen nur News', arten.every((a) => a === 'news'), arten.join(','));
  await ctx.close();
}
{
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
}
{
  // Der unscharfe Hintergrund ist nur da, wenn das Bild den Schirm nicht füllt
  const quer = [{ id: 'q', titel: 'Bild im Querformat', ort: 'Gunzwil', rubrik: 'Mosaik', datum: '25.11.2026', bild: BILD }];
  const { ctx, seite } = await neueSeite(browser, { liefert: (z) => antwort(z, { news: quer }) });
  const messe = () => seite.evaluate(() => {
    const a = document.querySelector('.ebene.sichtbar .ansicht');
    return { klasse: a.className, hinten: window.getComputedStyle(a.querySelector('.hinten')).display };
  });
  const m = await messe();
  // Das Testbild ist winzig (4 × 3 Pixel): Es müsste zu stark vergrössert werden und erscheint darum ganz, mit Hintergrund
  pruefe('kleines Bild: erscheint ganz, mit unscharfem Hintergrund', m.klasse.includes('mitrand') && m.hinten === 'block', JSON.stringify(m));
  await ctx.close();
}
{
  // Der Balken bei vielen News ohne Agenda, bei mehreren Besuchen und bei einem einzigen Besuch
  const viele = Array.from({ length: 10 }, (_, i) => ({ ...NEWS[0], id: 'n' + i, titel: 'Artikel ' + (i + 1) }));
  const { ctx, seite, zustand } = await neueSeite(browser, { liefert: (z) => antwort(z, { news: viele }) });
  const folge = [];
  for (let i = 0; i < 11; i++) { folge.push((await balken(seite)).text); await vor(seite, 10800); }
  pruefe('Balken bei zehn News ohne Agenda: zwei Blöcke zu fünf Abschnitten', folge.join(' ') === '>.... x>... xx>.. xxx>. xxxx> >.... x>... xx>.. xxx>. xxxx> >....', folge.join(' '));
  zustand.liefert = (z) => antwort(z, { news: viele, begruessungen: [besuch(z, 'Muster Verpackungen AG'), besuch(z, 'Beispiel Verlag AG')] });
  await vor(seite, 61000);
  const zwei = await balken(seite);
  pruefe('Balken bei zwei Besuchen: zwei Abschnitte zu je 10 Sekunden', (await sicht(seite)).art === 'begruessung' && zwei.text.length === 2 && zwei.text.includes('>') && zwei.dauer === 10000, JSON.stringify(zwei));
  zustand.liefert = (z) => antwort(z, { news: viele, begruessungen: [besuch(z, 'Muster Verpackungen AG')] });
  await vor(seite, 75000);
  pruefe('ein einziger Besuch: kein Balken', (await sicht(seite)).art === 'begruessung' && (await balken(seite)).text === '', JSON.stringify(await balken(seite)));
  await ctx.close();
}
{
  // Wenige News: Folgen Agenda und Solar-Seite direkt aufeinander, gehören beide zum selben Block
  const { ctx, seite, zustand } = await neueSeite(browser, { liefert: (z) => mitAgenda(z, { news: NEWS.slice(0, 2), solar: solarwerte(z) }) });
  const folge = [];
  for (const dauer of [12, 12, 20, 20, 12]) { folge.push((await balken(seite)).text + (await sicht(seite)).art[0]); await vor(seite, dauer * 1000 - 1200); }
  pruefe('Balken bei zwei News, Agenda und Solar: ein Block mit vier Abschnitten', folge.join(' ') === '>...n x>..n xx>.a xxx>s >...n', folge.join(' '));
  // Bleibt nur noch eine Seite übrig, verschwindet der Balken. Ändert sich ihr Inhalt, wird sie neu gezeichnet.
  zustand.liefert = (z) => mitAgenda(z, { news: [] });
  await vor(seite, 85000);
  pruefe('nur noch die Agenda: sie erscheint, ohne Balken', (await sicht(seite)).art.startsWith('agenda') && (await balken(seite)).text === '', JSON.stringify([await sicht(seite), await balken(seite)]));
  zustand.liefert = (z) => antwort(z, { news: [NEWS[2]] });
  await vor(seite, 85000);
  pruefe('kommt statt der Agenda ein einziger Artikel, erscheint er', (await sicht(seite)).text.includes('Dritter Artikel'), JSON.stringify(await sicht(seite)));
  zustand.liefert = (z) => antwort(z, { news: [{ ...NEWS[2], titel: 'Dritter Artikel, korrigiert' }] });
  await vor(seite, 85000);
  pruefe('wird der Titel dieses Artikels korrigiert, erscheint der neue', (await sicht(seite)).text.includes('korrigiert'), JSON.stringify(await sicht(seite)));
  await ctx.close();
}
{
  // Jahreswechsel: Donnerstag, 31.12.2026, 09:00
  const liste = [['2026-12-30', '2027-01-03'], ['2026-12-31', '2026-12-31'], ['2027-01-01', '2027-01-01'], ['2027-01-02', '2027-01-04']]
    .map(([von, bis], i) => ({ id: 'j' + i, titel: 'Termin ' + i, ort: 'Beromünster', rubrik: 'Kultur', von, bis, bild: null }));
  const { ctx, seite } = await neueSeite(browser, { zeit: Date.UTC(2026, 11, 31, 8), liefert: (z) => mitAgenda(z, { news: [], agenda: liste }) });
  const wann = await seite.evaluate(() => [...document.querySelectorAll('.ebene.sichtbar .wann')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '));
  pruefe('Agenda über den Jahreswechsel: Heute, Morgen und die Wochentage stimmen', wann === 'bis 03.01. Sonntag | Heute 31.12. | Morgen 01.01. | 02.01. bis 04.01.', wann);
  await ctx.close();
}
// Lage der Zeilen auf der Agenda: alles auf dem Bildschirm, nichts liegt aufeinander
const lage = (seite) => seite.evaluate(() => {
  const r = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
  const v = document.querySelector('.ebene.sichtbar');
  return {
    hoch: document.body.className.includes('hoch'), balken: r(document.getElementById('balken')), kopf: r(document.getElementById('zeit')),
    zeilen: [...v.querySelectorAll('.halt')].map((h) => ({ klasse: h.className, zeile: r(h), wann: r(h.querySelector('.wann')), was: r(h.querySelector('.zelle')), bild: r(h.querySelector('.kbild')), punkt: r(h.querySelector('.punkt')) })),
    zuBreit: [...v.querySelectorAll('.ktitel')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
    weiter: v.querySelectorAll('.weiter').length,
  };
});
for (const [name, breite, hoehe] of [['quer', 1920, 1080], ['hochkant', 1080, 1920]]) {
  const lang = 'Adventskonzert der Musikgesellschaft mit anschliessender Festwirtschaft im Mehrzweckgebäude';
  const { ctx, seite } = await neueSeite(browser, { breite, hoehe, liefert: (z) => { const a = mitAgenda(z); a.news = []; a.agenda[3] = { ...a.agenda[3], titel: lang }; return a; } });
  const m = await lage(seite);
  const z = m.zeilen;
  pruefe('Agenda ' + name + ': vier Zeilen untereinander, alles auf dem Bildschirm und über dem Balken',
    m.hoch === (name === 'hochkant') && z.length === 4 && z.every((x, i) => (i === 0 || x.zeile.t >= z[i - 1].zeile.b) && x.was.t >= x.zeile.t && x.was.b <= x.zeile.b && x.bild.r <= breite && x.bild.b <= x.zeile.b)
    && z[0].zeile.t > m.kopf.b && z[3].bild.b < m.balken.t && z[3].was.b < m.balken.t, JSON.stringify(m));
  pruefe('Agenda ' + name + ': Text und Bild berühren sich nicht, ohne Bild gehört dem Text die ganze Breite',
    m.zuBreit === 0 && z.filter((x) => !x.klasse.includes('ohne')).length === 3 && z.every((x) => (x.klasse.includes('ohne') ? x.was.r > x.bild.l && x.was.r <= breite - 60 : x.was.r < x.bild.l) && x.punkt.r < x.was.l), JSON.stringify(z));
  pruefe('Agenda ' + name + ': nur der Punkt von heute ist rot, die Linie geht weiter, weil es mehr Termine gibt',
    m.weiter === 1 && z.filter((x) => x.klasse.includes('heute')).length === 1 && z[0].klasse.includes('erster heute'), JSON.stringify(z.map((x) => x.klasse)));
  await ctx.close();
}

await ende(browser);
