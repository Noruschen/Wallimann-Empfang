import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  zuerichTeile,
  zuerichZuUtc,
  inBetriebszeit,
  formatDatum,
  formatZeit,
} from '../src/lib/zeit.js';
import { begruessungenFuerAnzeige } from '../src/antwort.js';

const iso = (d) => d.toISOString();

// Termin am Mittwoch, 11.11.2026, 14:30 Zürcher Zeit (Winterzeit, UTC+1) = 13:30 UTC
const START = '2026-11-11T13:30:00Z';
const vorher = (min, sek = 0) => new Date(Date.parse(START) - (min * 60 + sek) * 1000);
const nachher = (min, sek = 0) => new Date(Date.parse(START) + (min * 60 + sek) * 1000);

test('zuerichTeile: Winterzeit und Sommerzeit', () => {
  assert.deepEqual(zuerichTeile('2026-11-11T13:30:00Z'), {
    jahr: 2026, monat: 11, tag: 11, stunde: 14, minute: 30, sekunde: 0, wochentag: 3,
  });
  assert.deepEqual(zuerichTeile(new Date('2026-07-15T12:05:09Z')), {
    jahr: 2026, monat: 7, tag: 15, stunde: 14, minute: 5, sekunde: 9, wochentag: 3,
  });
});

test('zuerichTeile: Wochentag 1 = Montag bis 7 = Sonntag', () => {
  assert.equal(zuerichTeile('2026-11-09T12:00:00Z').wochentag, 1);
  assert.equal(zuerichTeile('2026-11-14T12:00:00Z').wochentag, 6);
  assert.equal(zuerichTeile('2026-11-15T12:00:00Z').wochentag, 7);
});

test('zuerichTeile: Mitternacht ist Stunde 0, nicht 24', () => {
  const t = zuerichTeile('2026-11-11T23:00:00Z');
  assert.equal(t.stunde, 0);
  assert.equal(t.tag, 12);
});

// Was die Anzeige zu einem Besuch bekommt. Sie zeigt ihn von «von» (einschliesslich) bis «bis» (ausschliesslich).
const UEBLICH = { vorlaufMin: 30, nachlaufMin: 15 };
const fenster = (jetzt, e = UEBLICH, start = START) =>
  begruessungenFuerAnzeige([{ firma: 'Muster AG', start: Date.parse(start) }], jetzt.getTime(), e);

test('Begrüssung: 30 Minuten vor bis 15 Minuten nach dem Beginn', () => {
  assert.deepEqual(fenster(vorher(10)), [
    { von: vorher(30).getTime(), bis: nachher(15).getTime(), firma: 'Muster AG', name: null },
  ]);
});

test('Begrüssung: Der Name geht erst 3 Minuten vor dem Fenster an die Anzeige', () => {
  assert.deepEqual(fenster(vorher(33, 1)), []);
  assert.equal(fenster(vorher(33)).length, 1);
});

test('Begrüssung: Mit dem Ende des Fensters ist der Name sofort weg', () => {
  assert.equal(fenster(nachher(14, 59)).length, 1);
  assert.deepEqual(fenster(nachher(15)), []);
});

test('Begrüssung: eigene Werte für Vorlauf und Nachlauf', () => {
  const kurz = { vorlaufMin: 10, nachlaufMin: 5 };
  assert.deepEqual(fenster(vorher(14), kurz), []);
  assert.equal(fenster(vorher(13), kurz)[0].von, vorher(10).getTime());
  assert.equal(fenster(nachher(4, 59), kurz)[0].bis, nachher(5).getTime());
  assert.deepEqual(fenster(nachher(5), kurz), []);
  const lang = { vorlaufMin: 60, nachlaufMin: 45 };
  assert.equal(fenster(vorher(60), lang)[0].von, vorher(60).getTime());
  assert.equal(fenster(nachher(44, 59), lang)[0].bis, nachher(45).getTime());
});

test('Begrüssung: nur die Besuche, die jetzt dran sind', () => {
  const besuche = [
    { firma: 'Zeta AG', name: 'Frau Anna Beispiel', start: Date.parse(START) },
    { firma: 'Alpha GmbH', start: Date.parse(START) },
    { firma: 'Spät AG', start: Date.parse('2026-11-11T20:00:00Z') },
  ];
  const jetzt = begruessungenFuerAnzeige(besuche, vorher(10).getTime(), UEBLICH);
  assert.deepEqual(jetzt.map((b) => [b.firma, b.name]), [['Zeta AG', 'Frau Anna Beispiel'], ['Alpha GmbH', null]]);
});

test('Zeitumstellung Frühling 2026: 08:00 Zürcher Zeit am 28.03., 29.03. und 30.03.', () => {
  assert.equal(iso(zuerichZuUtc(2026, 3, 28, 8, 0)), '2026-03-28T07:00:00.000Z'); // Winterzeit
  assert.equal(iso(zuerichZuUtc(2026, 3, 29, 8, 0)), '2026-03-29T06:00:00.000Z'); // Sommerzeit
  assert.equal(iso(zuerichZuUtc(2026, 3, 30, 8, 0)), '2026-03-30T06:00:00.000Z');
});

test('Zeitumstellung Herbst 2026: 08:00 Zürcher Zeit am 24.10., 25.10. und 26.10.', () => {
  assert.equal(iso(zuerichZuUtc(2026, 10, 24, 8, 0)), '2026-10-24T06:00:00.000Z'); // Sommerzeit
  assert.equal(iso(zuerichZuUtc(2026, 10, 25, 8, 0)), '2026-10-25T07:00:00.000Z'); // Winterzeit
  assert.equal(iso(zuerichZuUtc(2026, 10, 26, 8, 0)), '2026-10-26T07:00:00.000Z');
});

test('Zeitumstellung Frühling: nicht existierende Zeit 02:30 wird nach vorne geschoben', () => {
  const d = zuerichZuUtc(2026, 3, 29, 2, 30);
  assert.equal(iso(d), '2026-03-29T01:30:00.000Z');
  const t = zuerichTeile(d);
  assert.equal(t.stunde, 3);
  assert.equal(t.minute, 30);
  // Die Zeit liegt nicht vor der Lücke
  assert.ok(d.getTime() > zuerichZuUtc(2026, 3, 29, 1, 59).getTime());
});

test('Zeitumstellung Herbst: doppelte Zeit 02:30 nimmt das erste Vorkommen', () => {
  const d = zuerichZuUtc(2026, 10, 25, 2, 30);
  assert.equal(iso(d), '2026-10-25T00:30:00.000Z'); // 02:30 Sommerzeit
  assert.equal(zuerichTeile(d).stunde, 2);
});

test('Rundreise zuerichTeile(zuerichZuUtc(...)) an normalen Tagen und an den Umstellungstagen', () => {
  const faelle = [
    [2026, 11, 11, 14, 30],
    [2026, 7, 15, 0, 0],
    [2026, 3, 29, 1, 59],
    [2026, 3, 29, 3, 0],
    [2026, 3, 29, 8, 0],
    [2026, 10, 25, 1, 59],
    [2026, 10, 25, 2, 30], // doppelt: erstes Vorkommen
    [2026, 10, 25, 3, 0],
    [2026, 10, 25, 8, 0],
  ];
  for (const [j, m, t, h, mi] of faelle) {
    const teile = zuerichTeile(zuerichZuUtc(j, m, t, h, mi));
    assert.deepEqual(
      [teile.jahr, teile.monat, teile.tag, teile.stunde, teile.minute, teile.sekunde],
      [j, m, t, h, mi, 0],
      `Rundreise für ${j}-${m}-${t} ${h}:${mi}`,
    );
  }
});

test('Rundreise in der Lücke: 02:30 kommt als 03:30 zurück', () => {
  const t = zuerichTeile(zuerichZuUtc(2026, 3, 29, 2, 30));
  assert.deepEqual([t.tag, t.stunde, t.minute], [29, 3, 30]);
});

test('Begrüssung an der Zeitumstellung: Termin 08:00 am 29.03.2026 beginnt 07:30 Zürcher Zeit', () => {
  const [b] = fenster(zuerichZuUtc(2026, 3, 29, 7, 40), UEBLICH, zuerichZuUtc(2026, 3, 29, 8, 0).toISOString());
  assert.equal(formatZeit(new Date(b.von)), '07:30');
  assert.equal(formatZeit(new Date(b.bis)), '08:15');
});

// Montag bis Freitag, 06:30 bis 18:00
const WERKTAGS = { tage: [1, 2, 3, 4, 5], von: '06:30', bis: '18:00' };

test('Betriebszeit: Freitag 06:29 nein, 06:30 ja, 17:59 ja, 18:00 nein (Winterzeit)', () => {
  // Freitag, 13.11.2026
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 13, 6, 29), WERKTAGS), false);
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 13, 6, 30), WERKTAGS), true);
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 13, 17, 59), WERKTAGS), true);
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 13, 18, 0), WERKTAGS), false);
});

test('Betriebszeit: gleiche Grenzen in der Sommerzeit (Freitag, 17.07.2026)', () => {
  assert.equal(inBetriebszeit('2026-07-17T04:29:00Z', WERKTAGS), false); // 06:29
  assert.equal(inBetriebszeit('2026-07-17T04:30:00Z', WERKTAGS), true); // 06:30
  assert.equal(inBetriebszeit('2026-07-17T15:59:00Z', WERKTAGS), true); // 17:59
  assert.equal(inBetriebszeit('2026-07-17T16:00:00Z', WERKTAGS), false); // 18:00
});

test('Betriebszeit: Samstag und Sonntag nein', () => {
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 14, 10, 0), WERKTAGS), false); // Samstag
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 15, 10, 0), WERKTAGS), false); // Sonntag
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 16, 10, 0), WERKTAGS), true); // Montag
});

test('Betriebszeit: eigene Einstellungen mit Samstag', () => {
  const e = { tage: [6], von: '08:00', bis: '12:00' };
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 14, 10, 0), e), true);
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 13, 10, 0), e), false);
  assert.equal(inBetriebszeit(zuerichZuUtc(2026, 11, 14, 12, 0), e), false);
});

test('Betriebszeit richtet sich nach Zürcher Ortszeit, nicht nach UTC', () => {
  // Freitag 06:30 Zürcher Zeit ist noch Freitag 05:30 UTC; Samstag 00:30 Zürcher Zeit ist Freitag 23:30 UTC
  assert.equal(inBetriebszeit('2026-11-13T05:30:00Z', WERKTAGS), true);
  assert.equal(inBetriebszeit('2026-11-13T23:30:00Z', WERKTAGS), false);
});

test('Formatierung: Datum und Zeit in Zürcher Zeit', () => {
  const d = '2026-11-11T13:30:00Z';
  assert.equal(formatDatum(d), '11.11.2026');
  assert.equal(formatZeit(d), '14:30');
});

test('Formatierung: führende Nullen und Tageswechsel durch Zeitzone', () => {
  assert.equal(formatDatum(new Date('2026-03-05T08:05:00Z')), '05.03.2026');
  assert.equal(formatZeit(new Date('2026-03-05T08:05:00Z')), '09:05');
  // 23:30 UTC am Samstag ist in Zürich bereits Sonntag, 00:30
  assert.equal(formatDatum('2026-11-14T23:30:00Z'), '15.11.2026');
  assert.equal(formatZeit('2026-11-14T23:30:00Z'), '00:30');
});

test('Ungültiger Zeitpunkt wirft einen Fehler', () => {
  assert.throws(() => zuerichTeile('kein Datum'), RangeError);
});
