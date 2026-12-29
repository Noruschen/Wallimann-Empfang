// Prüfungen der Anzeige in einem echten Browser (Chromium über Playwright), Teil 3.
// Die Solar-Seite im Stil der Wallimann-Website.
//
// Aufruf: zuerst «npm start» in einem zweiten Fenster, dann «npm run test:browser».
// Das startet alle Teile gleichzeitig.

import {
  starteBrowser, ende, gleichzeitig, pruefe, neueSeite, vor, sicht, antwort, solarwerte, mitAgenda, MIN, SONNE,
} from './hilfe.mjs';

const browser = await starteBrowser();
const teile = []; // unabhängig voneinander, sie laufen gleichzeitig

// ---------- 1. Solar-Seite im Stil der Wallimann-Website ----------
teile.push(async () => {
  // Reihenfolge mit Agenda: zwei News, Agenda, zwei News, Solarstrom
  const { ctx, seite, fehler } = await neueSeite(browser, { liefert: (z) => {
    const a = mitAgenda(z, { solar: solarwerte(z) });
    a.einstellungen.solarNachArtikeln = 4;
    return a;
  } });
  const proben = [];
  for (let i = 0; i < 28; i++) {
    const s = await sicht(seite);
    proben.push(s.art.startsWith('agenda') ? 'A' : s.art === 'solar' ? 'S' : s.text.split(' ').find((w) => /Erster|Zweiter|Dritter|Vierter/.test(w))?.[0] || '?');
    await vor(seite, 2800);
  }
  const folge = proben.filter((x, i) => i === 0 || x !== proben[i - 1]).join('');
  pruefe('Reihenfolge: zwei News, Agenda, zwei News, Solarstrom, dann von vorn', folge.startsWith('EZADVSEZ'), folge);
  pruefe('keine Skriptfehler mit Solar und Agenda', fehler.length === 0, fehler.join(' | '));
  await ctx.close();
});

// Nur die Solar-Seite, zu einer bestimmten Zeit (Stunden und Minuten in Zürcher Zeit)
async function solarSeite(stunde, minute, zusatz = {}, optionen = {}) {
  const r = await neueSeite(browser, { zeit: Date.UTC(2026, 10, 25, stunde - 1, minute), ...optionen, liefert: (z) => {
    const a = antwort(z, { news: [], solar: solarwerte(z, zusatz) });
    a.einstellungen = { ...a.einstellungen, betrieb: { tage: [1, 2, 3, 4, 5], von: '07:00', bis: '19:00' }, ...(optionen.einstellungen || {}) };
    return a;
  } });
  await r.seite.waitForTimeout(1300); // beim Start blendet das Logo in 0.9 Sekunden ein
  return r;
}
teile.push(async () => {
  const { ctx, seite, zustand } = await solarSeite(11, 30);
  const s = await sicht(seite);
  pruefe('Solar am Tag: aktuelle Leistung gross, dazu Heute, Monat, Jahr und Gesamt mit Schweizer Zahlen',
    s.art === 'solar' && s.text.includes('Strom vom eigenen Dach') && /18\.4 ?kW liefert unsere Solaranlage gerade/.test(s.text) && /Heute 12 ?kWh/.test(s.text)
    && /November 742 ?kWh/.test(s.text) && /Jahr 2026 24'180 ?kWh/.test(s.text) && /Seit Inbetriebnahme 251'340 ?kWh/.test(s.text)
    && s.text.includes('4 °C wolkig') && s.text.includes('Werte: Fronius Solar.web'), s.text);
  const m = await seite.evaluate(() => {
    const v = document.querySelector('.ebene.sichtbar');
    const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    return {
      kopf: document.getElementById('rahmen').className, logo: window.getComputedStyle(document.querySelector('.logo')).opacity,
      haus: v.querySelector('.haus').naturalWidth, rot: v.querySelectorAll('.himmel g circle[fill="#d10a11"]').length,
      kurve: v.querySelectorAll('.verlauf circle').length, karten: v.querySelectorAll('.skarte').length,
      felder: Array.from(v.querySelectorAll('.skicker, .swert, .ssatz, .schild, .skarte, .verlauf, .squelle')).map(r),
      uebervoll: Array.from(v.querySelectorAll('.skarte')).filter((k) => r(k.querySelector('.szahl')).r > r(k).r - 20 || r(k.querySelector('.slabel')).r > r(k).r - 20).length,
    };
  });
  pruefe('Solar: weisse Kopfzeile mit Logo, Haus geladen, rote Sonne, Tageskurve, vier Karten',
    m.kopf === 'rahmen vsolar' && m.logo === '1' && m.haus === 2464 && m.rot === 1 && m.kurve === 1 && m.karten === 4, JSON.stringify({ ...m, felder: undefined }));
  pruefe('Solar quer: alles liegt auf dem Bildschirm, keine Zahl ragt aus ihrer Karte', m.uebervoll === 0 && m.felder.every((f) => f.l >= 0 && f.t >= 152 && f.r <= 1920 && f.b <= 1080), JSON.stringify(m.felder));
  // Neue Werte vom Server erscheinen, auch wenn sich an der Reihenfolge der Seiten nichts ändert
  zustand.liefert = (z) => { const a = antwort(z, { news: [], solar: solarwerte(z, { leistungKw: 7.25 }) }); return a; };
  await vor(seite, 85 * 1000);
  pruefe('Solar zeigt immer die neusten Werte', /7\.3 ?kW/.test((await sicht(seite)).text), (await sicht(seite)).text);
  await ctx.close();
});
teile.push(async () => {
  const { ctx, seite } = await solarSeite(11, 30, {}, { breite: 1080, hoehe: 1920 });
  const m = await seite.evaluate(() => {
    const v = document.querySelector('.ebene.sichtbar');
    const r = (e) => { const b = e.getBoundingClientRect(); return { n: e.className.baseVal || e.className, l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
    return Array.from(v.querySelectorAll('.skicker, .swert, .ssatz, .schild, .skarte, .verlauf, .squelle')).map(r);
  });
  const karten = m.filter((f) => f.n.startsWith('skarte '));
  pruefe('Solar hochkant: Karten zwei mal zwei, alles liegt auf dem Bildschirm',
    karten.length === 4 && karten[0].t === karten[1].t && karten[2].t > karten[0].b && karten[2].t === karten[3].t
    && m.every((f) => f.l >= 0 && f.t >= 190 && f.r <= 1080 && f.b <= 1920) && m.find((f) => f.n.includes('verlauf')).b <= karten[0].t, JSON.stringify(m));
  await ctx.close();
});
// Der Sonnenbogen: rote Punkte bis zur Sonne, danach graue. Beim Wetterschild fehlen sie, einzelne Reste auch.
for (const [name, stunde, minute, form] of [['quer am Morgen', 10, 0, {}], ['quer am Nachmittag', 14, 20, {}], ['hochkant am Nachmittag', 13, 20, { breite: 1080, hoehe: 1920 }]]) {
teile.push(async () => {
  const { ctx, seite } = await solarSeite(stunde, minute, {}, form);
  const m = await seite.evaluate(() => {
    const v = document.querySelector('.ebene.sichtbar');
    const s = v.querySelector('.schild').getBoundingClientRect();
    const sonne = v.querySelector('.himmel g circle[fill="#d10a11"]').getBoundingClientRect();
    const x = (sonne.left + sonne.right) / 2;
    const punkte = [...v.querySelectorAll('.bogenpunkt')].map((p) => ({ da: p.getAttribute('visibility') !== 'hidden', rot: p.getAttribute('fill') === '#d10a11', r: p.getBoundingClientRect() }));
    const da = punkte.filter((p) => p.da);
    return {
      gruppen: punkte.map((p) => (p.da ? 'x' : ' ')).join('').trim().split(/ +/).map((g) => g.length),
      amSchild: da.filter((p) => p.r.right > s.left - 4 && p.r.left < s.right + 4 && p.r.bottom > s.top - 4 && p.r.top < s.bottom + 4).length,
      falsch: da.filter((p) => p.rot !== (p.r.left + p.r.right) / 2 < x).length,
    };
  });
  pruefe('Sonnenbogen ' + name + ': kein Punkt am Wetterschild, keine einzelnen Reste, rot nur bis zur Sonne',
    m.gruppen.length >= 2 && m.gruppen.every((g) => g >= 3) && m.amSchild === 0 && m.falsch === 0, JSON.stringify(m));
  await ctx.close();
});
}
// Der Verlauf zeigt nur, was gemessen ist: Fehlen Messungen länger als 40 Minuten, bleibt die Kurve dort offen
teile.push(async () => {
  const um = (stunde, minute = 0) => Date.UTC(2026, 10, 25, stunde - 1, minute);
  const reihe = (von, bis) => { const r = []; for (let t = von; t <= bis; t += 10 * MIN) { r.push([t, 5]); } return r; };
  const strecken = async (stunde, minute, zusatz) => {
    const { ctx, seite } = await solarSeite(stunde, minute, zusatz);
    const einzelne = await seite.evaluate(() => document.querySelectorAll('.ebene.sichtbar svg.verlauf circle[r="5"]').length);
    const x = await seite.evaluate(() => [...document.querySelectorAll('.ebene.sichtbar svg.verlauf path[fill="none"][stroke="#d10a11"]')].map((p) => { const b = p.getBBox(); return [b.x, b.x + b.width]; }));
    await ctx.close();
    const uhr = (wert) => new Date(SONNE.auf + (wert - 6) / 628 * (SONNE.unter - SONNE.auf) + 60 * MIN + MIN / 2).toISOString().slice(11, 16);
    return x.map((s) => s.map(uhr).join(' bis ')).join(' | ') + (einzelne ? einzelne + ' Punkte' : '');
  };
  const faelle = await Promise.all([
    strecken(12, 0, { verlauf: [...reihe(um(8), um(9)), ...reihe(um(11), um(11, 50))] }),
    strecken(17, 30, { leistungKw: null, verlauf: reihe(um(9), um(14)) }),
    strecken(17, 30, { leistungKw: null, verlauf: reihe(um(8), um(16, 30)) }),
    strecken(17, 30, { leistungKw: null, verlauf: [[um(10), 5], [um(12), 6]] }),
  ]);
  pruefe('Verlauf: offen über Lücken, bei null nur mit einer Messung kurz nach dem Aufgang oder vor dem Untergang',
    faelle.join(' || ') === '07:45 bis 09:00 | 11:00 bis 12:00 || 09:00 bis 14:00 || 07:45 bis 16:43 || 2 Punkte', faelle.join(' || '));
});
// Die Wolke wandert mit der Sonne über den Tag und treibt leicht, das Schild daneben nennt Temperatur und Wetter
teile.push(async () => {
  const lagen = await Promise.all([[9, 0], [12, 14], [15, 30]].map(async ([stunde, minute]) => {
    const { ctx, seite } = await solarSeite(stunde, minute, { wetter: { grad: 4, art: 'bewoelkt', text: 'bewölkt' } });
    const m = await seite.evaluate(() => {
      const v = document.querySelector('.ebene.sichtbar');
      const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
      const bild = v.querySelector('.wetterbild');
      return {
        sonne: r(v.querySelector('.himmel g circle[fill="#d10a11"]')), wolke: r(bild.querySelector('g')), schild: r(v.querySelector('.schild')),
        text: v.querySelector('.schild').innerText.replace(/\s+/g, ' '), gross: parseInt(window.getComputedStyle(v.querySelector('.schild b')).fontSize, 10), treibt: window.getComputedStyle(bild).animationName,
      };
    });
    await ctx.close();
    return m;
  }));
  const mitte = (x) => (x.l + x.r) / 2;
  pruefe('Wolke steht vor der Sonne und wandert mit ihr von links nach rechts', lagen.every((m) => Math.abs(mitte(m.wolke) - mitte(m.sonne)) < 45 && m.wolke.t < m.sonne.b && m.wolke.b > m.sonne.t)
    && mitte(lagen[0].wolke) + 200 < mitte(lagen[1].wolke) && mitte(lagen[1].wolke) + 200 < mitte(lagen[2].wolke) && lagen[1].sonne.t < lagen[0].sonne.t && lagen[1].sonne.t < lagen[2].sonne.t, JSON.stringify(lagen));
  pruefe('Wetterschild: Temperatur gross, darunter das Wetter, neben der Wolke', lagen.every((m) => m.text === '4 °C bewölkt' && m.gross >= 56 && m.treibt === 'treiben' && (m.schild.l > m.wolke.r || m.schild.r < m.wolke.l)), JSON.stringify(lagen));
});
teile.push(async () => {
  const nacht = { leistungKw: null, heuteKwh: 0, verlauf: [] };
  let a = await solarSeite(7, 10, nacht);
  let s = await sicht(a.seite);
  let zeichen = await a.seite.evaluate(() => ({ sonne: document.querySelectorAll('.himmel circle[fill="#d10a11"]').length, kurve: document.querySelectorAll('.verlauf').length }));
  pruefe('Solar vor Sonnenaufgang: Pause mit Uhrzeit des Aufgangs, Mond statt Sonne, keine Karte «Heute»',
    s.text.includes('Die Sonne macht Pause.') && s.text.includes('Sonnenaufgang um 07:45 Uhr') && !s.text.includes('Heute') && !/\bkW\b/.test(s.text) && zeichen.sonne === 0 && zeichen.kurve === 0, s.text);
  await a.ctx.close();
  a = await solarSeite(8, 20, { leistungKw: 0.72, heuteKwh: 0 });
  s = await sicht(a.seite);
  pruefe('Solar am Morgen: Die Anlage liefert schon, Fronius meldet für heute noch 0: Leistung ja, Karte «Heute» nein',
    /0\.7 ?kW liefert unsere Solaranlage gerade/.test(s.text) && !s.text.includes('Heute') && s.text.includes('Seit Inbetriebnahme'), s.text);
  await a.ctx.close();
  a = await solarSeite(17, 30, { leistungKw: null, heuteKwh: 96.4, verlauf: [[Date.UTC(2026, 10, 25, 11), 18]] });
  s = await sicht(a.seite);
  pruefe('Solar nach Sonnenuntergang: Pause, der Ertrag von heute bleibt', s.text.includes('Das war der Solarstrom von heute') && /Heute 96 ?kWh/.test(s.text), s.text);
  await a.ctx.close();
  a = await solarSeite(12, 0, { leistungKw: null, wetter: null });
  s = await sicht(a.seite);
  pruefe('Solar am Tag ohne aktuelle Leistung: die Zahl von heute, nie eine Fehlermeldung, ohne Wetter kein Schild',
    /12 ?kWh hat unser Dach heute geliefert/.test(s.text) && !/fehl|keine|offline/i.test(s.text) && !s.text.includes('°C'), s.text);
  await a.ctx.close();
});
teile.push(async () => {
  // Fremder Text im Wetter wird nie als HTML ausgeführt, und ein dunkles Design ändert die Solar-Seite nicht
  const { ctx, seite } = await solarSeite(11, 30, { wetter: { grad: 4, art: 'regen', text: '<img src=x onerror="window.gehackt=1">' }, herkunft: '<b>x</b>' }, { einstellungen: { design: 3 } });
  await vor(seite, 2000);
  const m = await seite.evaluate(() => ({
    gehackt: window.gehackt === 1, bilder: document.querySelectorAll('.solar img').length, fett: document.querySelectorAll('.solar b').length,
    grund: window.getComputedStyle(document.querySelector('.ansicht.solar')).backgroundColor, kopf: window.getComputedStyle(document.querySelector('.kopf')).backgroundColor,
    zahl: window.getComputedStyle(document.querySelector('.swert')).color,
  }));
  pruefe('Solar: Text von aussen wird nie als HTML ausgeführt', !m.gehackt && m.bilder === 1 && m.fett === 1, JSON.stringify(m));
  pruefe('Solar sieht bei jedem Design der Begrüssung gleich aus', m.grund === 'rgb(250, 248, 243)' && m.kopf === 'rgb(255, 255, 255)' && m.zahl === 'rgb(29, 29, 27)', JSON.stringify(m));
  await ctx.close();
});
teile.push(async () => {
  // Gespeicherte Daten einer älteren Version (ohne Tageszeiten) bringen die Anzeige nicht aus dem Tritt
  const { ctx, seite, fehler } = await neueSeite(browser, { liefert: (z) => antwort(z, { solar: { zeit: z, leistungKw: 42.5, tagesertragKwh: 180 } }) });
  const arten = new Set();
  for (let i = 0; i < 5; i++) { arten.add((await sicht(seite)).art.split(' ')[0]); await vor(seite, 10800); }
  pruefe('Solarwerte in alter Form werden ausgelassen, die News laufen weiter', arten.size === 1 && arten.has('news') && fehler.length === 0, [...arten].join(',') + ' ' + fehler.join('|'));
  await ctx.close();
});

await gleichzeitig(teile);
await ende(browser);
