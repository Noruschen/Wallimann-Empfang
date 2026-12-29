// Prüfungen der Anzeige in einem echten Browser (Chromium über Playwright), Teil 4.
// Gestaltung von News und Agenda: Bild, Schlagzeile, Lage der Zeilen, quer und hochkant.
//
// Aufruf: zuerst «npm start» in einem zweiten Fenster, dann «npm run test:browser».
// Das startet alle Teile gleichzeitig.

import { starteBrowser, ende, pruefe, neueSeite, vor, antwort, mitAgenda, leiste, BILD } from './hilfe.mjs';

const browser = await starteBrowser();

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
  pruefe('eine einzige Seite: keine Zeitleiste', await leiste(seite) === 0);
  await ctx.close();
}
// Schlagzeilen aller Art: Der ganze Titel steht da, gross genug, über der Zeitleiste und unter der Kopfzeile
const TITEL = ['Einstimmigkeit an der Kirchgemeindeversammlung', 'Bei den Rickenbacher Schülerinnen und Schülern war der Biber los', '«Stille Nacht, Heilige Nacht» \u2013 Ein Lied geht um die Welt',
  'Mit dem Chlaus-Höck das 90jährige Jubiläumsjahr abgeschlossen', 'Adventsmarkt', 'Einwohnergemeindeversammlungsprotokollgenehmigung',
  'Die Musikgesellschaft lädt am kommenden Samstag zum grossen Jahreskonzert mit anschliessender Festwirtschaft in die Mehrzweckhalle ein, und alle sind herzlich willkommen',
  'Titel mit <b>HTML</b> & <img src=x onerror="window.gehackt=1"> Zeichen'];
await Promise.all([['quer', 1920, 1080], ['hochkant', 1080, 1920]].map(async ([name, breite, hoehe]) => {
  const liste = TITEL.map((titel, i) => ({ id: 't' + i, titel, ort: 'Beromünster', rubrik: 'Vereinsleben', datum: '25.11.2026', bild: i % 2 ? BILD : null }));
  const { ctx, seite, fehler } = await neueSeite(browser, { breite, hoehe, liefert: (z) => antwort(z, { news: liste }) });
  const funde = [];
  const messe = () => seite.evaluate(() => {
    const v = document.querySelector('.ebene.sichtbar');
    const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const t = v.querySelector('.titel');
    return { text: t.innerText.replace(/\s+/g, ' ').trim(), titel: r(t), marke: r(v.querySelector('.marke')), uhr: r(document.getElementById('zeit')), leiste: r(document.getElementById('leiste')), gross: parseInt(window.getComputedStyle(t).fontSize, 10), zuBreit: t.scrollWidth > t.clientWidth + 1 };
  });
  for (let i = 0; i < TITEL.length; i++) {
    for (let n = 0; n < 12 && (await messe()).text !== TITEL[i]; n++) { await vor(seite, 800); } // bis der nächste Titel steht
    await seite.waitForTimeout(1200); // der Text gleitet herein
    const m = await messe();
    if (m.text !== TITEL[i]) { funde.push(i + ' Text: ' + m.text); }
    if (m.zuBreit || m.titel.l < 40 || m.titel.r > breite - 40 || m.titel.b > m.leiste.t - 10 || m.marke.t < m.uhr.b || m.gross < 60) { funde.push(i + ' Lage: ' + JSON.stringify(m)); }
    await vor(seite, 7000);
  }
  const gehackt = await seite.evaluate(() => window.gehackt === 1);
  pruefe('Schlagzeilen ' + name + ': ganzer Titel, gross genug, alles auf dem Bildschirm, nie als HTML ausgeführt', !funde.length && !gehackt && !fehler.length, funde.concat(fehler).join(' || '));
  await ctx.close();
}));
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
    hoch: document.body.className.includes('hoch'), kopf: r(document.getElementById('zeit')),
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
  pruefe('Agenda ' + name + ': vier Zeilen untereinander, alles auf dem Bildschirm und über der Zeitleiste',
    m.hoch === (name === 'hochkant') && z.length === 4 && z.every((x, i) => (i === 0 || x.zeile.t >= z[i - 1].zeile.b) && x.was.t >= x.zeile.t && x.was.b <= x.zeile.b && x.bild.r <= breite && x.bild.b <= x.zeile.b)
    && z[0].zeile.t > m.kopf.b && z[3].bild.b < hoehe - 18 && z[3].was.b < hoehe - 18, JSON.stringify(m));
  pruefe('Agenda ' + name + ': Text und Bild berühren sich nicht, ohne Bild gehört dem Text die ganze Breite',
    m.zuBreit === 0 && z.filter((x) => !x.klasse.includes('ohne')).length === 3 && z.every((x) => (x.klasse.includes('ohne') ? x.was.r > x.bild.l && x.was.r <= breite - 60 : x.was.r < x.bild.l) && x.punkt.r < x.was.l), JSON.stringify(z));
  pruefe('Agenda ' + name + ': nur der Punkt von heute ist rot, die Linie geht weiter, weil es mehr Termine gibt',
    m.weiter === 1 && z.filter((x) => x.klasse.includes('heute')).length === 1 && z[0].klasse.includes('erster heute'), JSON.stringify(z.map((x) => x.klasse)));
  await ctx.close();
}

await ende(browser);
