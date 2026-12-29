// Tests für das Lesen von Fronius Solar.web und für die Sonnenzeiten.
// Der Aufbau der Antworten entspricht jenem der Präsentations-Seite vom 29.12.2026, alle Werte sind erfunden.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  leseSolarwebLink, solarwebAdressen, leseZahl, leseJetzt, leseProduktion, leseVerlauf, wetterArt, leseWetter,
} from '../src/lib/solarweb.js';
import { sonnenzeiten } from '../src/lib/sonne.js';

const KENNUNG = '01234567-89ab-cdef-0123-456789abcdef';

describe('Präsentations-Link', () => {
  test('der ganze Link, die weitergeleitete Form und die Kennung allein gehen', () => {
    assert.equal(leseSolarwebLink(`https://www.solarweb.com/PublicDisplay?token=${KENNUNG}`), KENNUNG);
    assert.equal(leseSolarwebLink(`https://www.solarweb.com/PublicDisplay/PvSystem?token=${KENNUNG.toUpperCase()}`), KENNUNG);
    assert.equal(leseSolarwebLink(`  ${KENNUNG}\n`), KENNUNG);
  });

  test('fremde Server, unverschlüsselte Links und halbe Kennungen gelten nicht', () => {
    for (const falsch of [
      undefined, null, '', 'solarweb', `http://www.solarweb.com/PublicDisplay?token=${KENNUNG}`,
      `https://www.solarweb.com.fremd.example/PublicDisplay?token=${KENNUNG}`, `https://fremd.example/?token=${KENNUNG}`,
      'https://www.solarweb.com/PublicDisplay', 'https://www.solarweb.com/PublicDisplay?token=0123',
      `https://www.solarweb.com/Home/GuestLogOn?pvSystemId=${KENNUNG}`,
    ]) assert.equal(leseSolarwebLink(falsch), null, String(falsch));
  });

  test('alle vier Datenadressen liegen bei Solar.web, die Zahlen kommen in fester Schreibweise', () => {
    const a = solarwebAdressen(KENNUNG);
    assert.deepEqual(Object.keys(a), ['jetzt', 'produktion', 'verlauf', 'wetter']);
    for (const { url } of Object.values(a)) {
      assert.equal(new URL(url).origin, 'https://www.solarweb.com');
      assert.ok(url.endsWith('=' + KENNUNG));
    }
    assert.equal(a.produktion.sprache, 'en-US');
    assert.match(a.wetter.sprache, /^de-CH/);
  });
});

describe('Zahlen und Produktion', () => {
  test('englische Schreibweise wird gelesen, jede andere ergibt keinen Wert', () => {
    assert.equal(leseZahl('29,405.26'), 29405.26);
    assert.equal(leseZahl('1,234,567.8'), 1234567.8);
    assert.equal(leseZahl('294.80'), 294.8);
    assert.equal(leseZahl('0.00'), 0);
    assert.equal(leseZahl('512'), 512);
    assert.equal(leseZahl(12.5), 12.5);
    for (const falsch of ['294,80', '29.405,26', '29.405', '29 405.26', "29'405.26", '--', '', null, undefined, NaN, '1e5', '-3.00']) {
      assert.equal(leseZahl(falsch), null, String(falsch));
    }
  });

  const antwort = (p, e = { IsoCurrency: 'CHF', Total: '25,134.00', Month: '74.23', Year: '2,418.00', Today: '1.25' }) => ({ data: { Productions: p, Earnings: e } });

  test('Wh, kWh und MWh werden zu kWh, der Ertrag in Franken wird nicht übernommen', () => {
    const p = leseProduktion(antwort({ Total: '251.34', TotalUnit: 'MWh', Month: '742.30', MonthUnit: 'kWh', Year: '24.18', YearUnit: 'MWh', Today: '850.00', TodayUnit: 'Wh' }));
    assert.deepEqual(p, { heuteKwh: 0.85, monatKwh: 742.3, jahrKwh: 24180, gesamtKwh: 251340 });
    assert.ok(!JSON.stringify(p).includes('74.23'));
  });

  test('unbekannte Einheit oder Schreibweise: nur dieser Wert fehlt', () => {
    const p = leseProduktion(antwort({ Total: '251,34', TotalUnit: 'MWh', Month: '742.30', MonthUnit: 'PS', Year: '24.18', YearUnit: 'MWh', Today: '0.00', TodayUnit: 'Wh' }));
    assert.deepEqual(p, { heuteKwh: 0, monatKwh: null, jahrKwh: 24180, gesamtKwh: null });
  });

  test('ist nichts lesbar, gibt es einen Fehler mit verständlichem Text', () => {
    for (const falsch of [null, {}, { data: {} }, antwort({}), antwort({ Total: 'viel', TotalUnit: 'MWh' })]) {
      assert.throws(() => leseProduktion(falsch), (f) => f.oeffentlich === true && /Solar\.web/.test(f.message));
    }
  });
});

describe('Aktuelle Leistung', () => {
  test('am Tag die Leistung in kW, nachts ist die Anlage offline', () => {
    assert.deepEqual(leseJetzt({ IsOnline: true, AllOnline: true, P_PV: 18432.7, P_Grid: null, P_Load: null }), { online: true, leistungKw: 18.433 });
    assert.deepEqual(leseJetzt({ IsOnline: false }), { online: false, leistungKw: null });
    assert.deepEqual(leseJetzt({ IsOnline: true, P_PV: null }), { online: true, leistungKw: null });
    assert.deepEqual(leseJetzt({ IsOnline: true, P_PV: -4 }), { online: true, leistungKw: 0 });
    assert.deepEqual(leseJetzt({ IsOnline: true, P_PV: '18432' }), { online: true, leistungKw: null });
  });

  test('eine fremde Antwort ist ein Fehler, nicht «keine Leistung»', () => {
    for (const falsch of [null, {}, [], { online: true }, { IsOnline: 'ja' }]) assert.throws(() => leseJetzt(falsch), /unbekannten Form/);
  });
});

describe('Tagesverlauf', () => {
  const VON = Date.UTC(2026, 11, 28, 23);
  const BIS = VON + 12 * 3600000;

  test('ohne Kurve (nachts) ergibt eine leere Liste', () => {
    assert.deepEqual(leseVerlauf({ chart: { title: { text: '' } }, lastImportDate: '12/28/2026 03:00 PM', hasMeter: false }, VON, BIS), []);
    assert.deepEqual(leseVerlauf({ chart: { series: [] } }, VON, BIS), []);
    assert.deepEqual(leseVerlauf({ chart: { series: [{ data: [] }] } }, VON, BIS), []);
  });

  test('Punkte als Paare oder als Objekte, in Watt, nur zwischen den beiden Zeitpunkten', () => {
    const paare = [[VON - 1000, 5], [VON + 1000, 1500], [VON + 2000, 2499.6], [VON + 3000, null], [BIS + 1, 9000]];
    const soll = [[VON + 1000, 1.5], [VON + 2000, 2.5]];
    assert.deepEqual(leseVerlauf({ chart: { series: [{ type: 'bubble', data: [[VON, 1]] }, { data: paare }] } }, VON, BIS), soll);
    assert.deepEqual(leseVerlauf({ chart: { series: [{ data: paare.map(([x, y]) => ({ x, y })) }] } }, VON, BIS), soll);
  });

  test('viele Punkte werden ausgedünnt, der letzte bleibt', () => {
    const data = Array.from({ length: 700 }, (_, i) => [VON + i * 60000, i]);
    const v = leseVerlauf({ chart: { series: [{ data }] } }, VON, BIS);
    assert.ok(v.length <= 97 && v.length > 80, String(v.length));
    assert.deepEqual(v[v.length - 1], [VON + 699 * 60000, 0.699]);
  });

  test('ohne «chart» ist es ein Fehler', () => {
    assert.throws(() => leseVerlauf({ data: 1 }, VON, BIS), /unbekannten Form/);
  });
});

describe('Wetter', () => {
  test('die Symbole von Fronius werden einer Zeichnung zugeordnet', () => {
    const soll = {
      cloud_sun: 'leichtbewoelkt', cloud: 'bewoelkt', cloud_rain: 'regen', cloud_sleet: 'schneeregen', cloud_snow: 'schnee',
      sun: 'sonnig', moon: 'sonnig', cloud_moon: 'leichtbewoelkt', cloud_lightning: 'gewitter', fog: 'nebel', cloud_fog: 'nebel',
    };
    for (const [symbol, art] of Object.entries(soll)) assert.equal(wetterArt(symbol), art, symbol);
    for (const unbekannt of ['', null, undefined, 'wind']) assert.equal(wetterArt(unbekannt), null);
  });

  test('Temperatur gerundet, Text ohne Eszett und ohne HTML', () => {
    const w = (Current) => leseWetter({ data: { Current, Forecast: [] } });
    assert.deepEqual(w({ Temperature: { Value: 4.4, Unit: '°C' }, TextSummary: 'wolkig', Image: 'cloud_sun' }), { grad: 4, art: 'leichtbewoelkt', text: 'wolkig' });
    assert.equal(w({ Temperature: { Value: 1 }, TextSummary: 'mäßiger Regen', Image: 'cloud_rain' }).text, 'mässiger Regen');
    assert.equal(w({ Temperature: { Value: 1 }, TextSummary: '<img src=x onerror=1> Regen', Image: 'cloud_rain' }).text, 'img srcx onerror Regen');
    assert.ok(Object.is(w({ Temperature: { Value: -0.3 }, TextSummary: '', Image: 'x' }).grad, 0)); // nicht «-0»
    assert.deepEqual(w({ TextSummary: null }), { grad: null, art: null, text: null });
    assert.throws(() => leseWetter({ data: {} }), /unbekannten Form/);
  });
});

describe('Sonnenaufgang und Sonnenuntergang in Beromünster', () => {
  // Vergleichswerte nach dem Verfahren des Sonnenrechners der US-Wetterbehörde NOAA (in UTC)
  const soll = [
    [2026, 12, 29, '07:14', '15:45'], [2027, 3, 20, '05:31', '17:39'], [2027, 6, 21, '03:31', '19:27'],
    [2027, 10, 31, '06:08', '16:13'], [2028, 2, 29, '06:09', '17:12'],
  ];
  for (const [jahr, monat, tag, auf, unter] of soll) {
    test(`${String(tag).padStart(2, '0')}.${String(monat).padStart(2, '0')}.${jahr}: auf zwei Minuten genau`, () => {
      const s = sonnenzeiten({ jahr, monat, tag });
      const ms = (hhmm) => Date.UTC(jahr, monat - 1, tag, ...hhmm.split(':').map(Number));
      assert.ok(Math.abs(s.auf - ms(auf)) <= 120000, new Date(s.auf).toISOString());
      assert.ok(Math.abs(s.unter - ms(unter)) <= 120000, new Date(s.unter).toISOString());
    });
  }
});
