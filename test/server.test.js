// Tests für den Server: Schutz, Kalender-Ablauf, News, Solar, Ausfälle.
// Sie laufen gegen eine echte lokale Datenbank (D1) und einen echten lokalen Bildspeicher (KV),
// wie sie das Werkzeug wrangler bereitstellt. Ins Internet geht dabei nichts:
// Alle Abrufe (Kalender, michelnews.ch) sind durch Attrappen ersetzt.

import { test, describe, before, after, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPlatformProxy } from 'wrangler';

import worker from '../src/worker.js';
import { taktgeber, alarmeVerarbeiten, pruefeAlarme, bildSchritt } from '../src/aufgaben.js';
import { pruefeEinstellungen } from '../src/einstellungen.js';
import { zoneInfo, eigenerErtrag } from '../src/antwort.js';
import * as speicher from '../src/speicher.js';

const SCHLUESSEL = 'test-schluessel-mit-genug-zeichen';
const PASSWORT = 'test-passwort-lang';
const SOLAR = 'test-solar-schluessel-lang-genug';
const BASIS = 'https://empfang.test';

// Mittwoch, 25.11.2026, 09:00 Zürcher Zeit (Winterzeit)
const START = Date.UTC(2026, 10, 25, 8, 0, 0);
const MIN = 60000;

const STARTSEITE = readFileSync(new URL('./fixtures/michelnews-startseite.html', import.meta.url), 'utf8');
const ARTIKEL = readFileSync(new URL('./fixtures/michelnews-artikel.html', import.meta.url), 'utf8');

let plattform;
let env;
let wartend = [];
const ctx = { waitUntil: (p) => wartend.push(p) };

function setzeZeit(ms) { mock.timers.setTime(ms); }
function jetzt() { return Date.now(); }

async function rufe(pfad, { methode = 'GET', kopf = {}, daten, umgebung } = {}) {
  const antwort = await worker.fetch(new Request(BASIS + pfad, {
    method: methode,
    headers: { ...(daten ? { 'Content-Type': 'application/json' } : {}), ...kopf },
    body: daten ? JSON.stringify(daten) : undefined,
  }), umgebung || env, ctx);
  await Promise.all(wartend.splice(0));
  let inhalt = null;
  const typ = antwort.headers.get('content-type') || '';
  if (typ.includes('json')) inhalt = await antwort.json();
  return { status: antwort.status, inhalt, antwort };
}

const anzeige = (umgebung) => rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': SCHLUESSEL }, umgebung });

async function anmelden(passwort, ip = '203.0.113.10', umgebung) {
  return rufe('/api/status/anmelden', { methode: 'POST', kopf: { 'CF-Connecting-IP': ip }, daten: { passwort }, umgebung });
}

async function sitzung(ip) {
  const r = await anmelden(PASSWORT, ip);
  assert.equal(r.status, 200);
  return r.antwort.headers.get('set-cookie').split(';')[0];
}

async function setzeEinstellungen(werte) {
  await speicher.setzeZustand(env.DB, { einstellungen: pruefeEinstellungen(werte) });
}

async function wirksam() {
  return pruefeEinstellungen((await speicher.ladeZustand(env.DB)).einstellungen);
}

function icsZeit(ms) {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function ics(termine) {
  const zeilen = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Microsoft Corporation//Outlook 16.0 MIMEDIR//EN'];
  for (const t of termine) {
    zeilen.push('BEGIN:VEVENT', `UID:${t.uid}`, `DTSTART:${icsZeit(t.start)}`, `DTEND:${icsZeit(t.start + 60 * MIN)}`, `SUMMARY:${t.betreff}`);
    if (!t.ohneOrganisator) zeilen.push(`ORGANIZER;CN=${t.cn || 'Petra Muster'}:mailto:${t.von || 'petra.muster@wallimann.ch'}`);
    if (t.zusatz) zeilen.push(t.zusatz);
    zeilen.push('END:VEVENT');
  }
  zeilen.push('END:VCALENDAR');
  return zeilen.join('\r\n');
}

// Attrappe für Abrufe ins Internet: liefert je Adresse eine vorbereitete Antwort
function attrappe(antworten) {
  const aufrufe = [];
  const abruf = async (url) => {
    aufrufe.push(String(url));
    for (const [muster, wert] of antworten) {
      if (String(url).includes(muster)) {
        const w = typeof wert === 'function' ? wert() : wert;
        if (w instanceof Response) return w.clone();
        return new Response(w, { status: 200 });
      }
    }
    return new Response('nicht gefunden', { status: 404 });
  };
  abruf.aufrufe = aufrufe;
  return abruf;
}

const takt = async (abruf) => taktgeber(env, await wirksam(), jetzt(), { abruf, warte: async () => {} });

before(async () => {
  plattform = await getPlatformProxy({ persist: { path: mkdtempSync(join(tmpdir(), 'empfang-test-')) } });
  env = { ...plattform.env, ANZEIGE_SCHLUESSEL: SCHLUESSEL, STATUS_PASSWORT: PASSWORT, SOLAR_SCHLUESSEL: SOLAR, KALENDER_URL: 'https://kalender.invalid/geheim.ics' };
  env.ASSETS = { fetch: async () => new Response('Datei', { status: 200 }) };
  await speicher.stelleTabellenSicher(env.DB);
  mock.timers.enable({ apis: ['Date'], now: START });
});

after(async () => {
  mock.timers.reset();
  await plattform.dispose();
});

beforeEach(async () => {
  setzeZeit(START);
  await env.DB.batch(['besuche', 'news', 'agenda', 'zustand', 'versuche'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
});

// ---------------------------------------------------------------------------

describe('Fassung der Website', () => {
  test('im Übergang zählt der Stand auf GitHub, sonst die Kennung von Cloudflare', async () => {
    const stand = 'a'.repeat(40), kennung = { id: '11111111-2222-3333-4444-555555555555' };
    assert.equal((await anzeige({ ...env, STAND: stand, VERSION: kennung })).inhalt.version, stand);
    assert.equal((await anzeige({ ...env, VERSION: kennung })).inhalt.version, kennung.id);
    assert.equal((await anzeige({ ...env, VERSION: undefined })).inhalt.version, 'lokal');
  });
});

describe('Schutz der Anzeige', () => {
  test('ohne geheimen Schlüssel kommen keine Daten', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    await takt(attrappe([['kalender.invalid', ics([{ uid: 'a', start: START + 10 * MIN, betreff: 'Muster AG | Anna Beispiel' }])]]));
    const r = await rufe('/api/anzeige');
    assert.equal(r.status, 401);
    assert.deepEqual(Object.keys(r.inhalt).sort(), ['fehler', 'ok']);
    assert.ok(!JSON.stringify(r.inhalt).includes('Muster'));
  });

  test('falscher Schlüssel wird abgelehnt, auch als Teil der Adresse', async () => {
    assert.equal((await rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': SCHLUESSEL + 'x' } })).status, 401);
    assert.equal((await rufe('/api/anzeige?k=' + SCHLUESSEL)).status, 401);
  });

  test('ein zu kurzer oder fehlender Schlüssel in den Einstellungen öffnet nichts', async () => {
    for (const wert of [undefined, '', 'kurz']) {
      const r = await rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': wert || '' }, umgebung: { ...env, ANZEIGE_SCHLUESSEL: wert } });
      assert.equal(r.status, 401);
    }
  });

  test('mit richtigem Schlüssel kommt die Antwort, bei leerer Datenbank ohne Fehler', async () => {
    const r = await anzeige();
    assert.equal(r.status, 200);
    assert.equal(r.inhalt.ok, true);
    assert.deepEqual(r.inhalt.begruessungen, []);
    assert.deepEqual(r.inhalt.news, []);
    assert.equal(r.inhalt.solar, null);
    assert.equal(r.inhalt.zeit, START);
    assert.equal(r.inhalt.zone.versatzMin, 60);
    assert.equal(r.antwort.headers.get('cache-control'), 'no-store');
    assert.match(r.antwort.headers.get('x-robots-tag'), /noindex/);
  });

  test('zweiter Schlüssel für eine externe Anzeige: News und Agenda, aber nie Besuche und nie Solarwerte', async () => {
    const EXTERN = 'extern-schluessel-nur-fuer-tests-123';
    const mitExtern = { ...env, ANZEIGE_SCHLUESSEL_EXTERN: EXTERN };
    await setzeEinstellungen({ begruessungAn: true, solarQuelle: 'empfang' });
    await speicher.setzeZustand(env.DB, { solar: { zeit: START, leistungKw: 12.5 } });
    await takt(attrappe([['kalender.invalid', () => ics([{ uid: 'a', start: START + 10 * MIN, betreff: 'Muster AG | Anna Beispiel' }])], ['michelnews.ch', STARTSEITE]]));
    const empfang = await rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': SCHLUESSEL }, umgebung: mitExtern });
    assert.equal(empfang.inhalt.begruessungen.length, 1);
    assert.equal(empfang.inhalt.solar.leistungKw, 12.5);
    const extern = await rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': EXTERN }, umgebung: mitExtern });
    assert.equal(extern.status, 200);
    assert.deepEqual(extern.inhalt.begruessungen, []);
    assert.equal(extern.inhalt.solar, null);
    assert.equal(extern.inhalt.news.length, 10);
    assert.equal(extern.inhalt.agenda.length, 4);
    assert.ok(!JSON.stringify(extern.inhalt).includes('Muster'));
    assert.ok(!JSON.stringify(extern.inhalt).includes('Beispiel'));
    // Ohne eingerichteten externen Schlüssel öffnet derselbe Wert nichts
    assert.equal((await rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': EXTERN } })).status, 401);
    // Ein zu kurzer externer Schlüssel öffnet nichts, auch nicht mit leerem Wert
    for (const wert of ['', 'kurz']) {
      assert.equal((await rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': wert }, umgebung: { ...env, ANZEIGE_SCHLUESSEL_EXTERN: wert } })).status, 401);
    }
  });

  test('ist der externe Schlüssel derselbe wie der für den Empfang, gilt er nicht als extern und die Statusseite warnt', async () => {
    const doppelt = { ...env, ANZEIGE_SCHLUESSEL_EXTERN: SCHLUESSEL };
    await setzeEinstellungen({ begruessungAn: true });
    await takt(attrappe([['kalender.invalid', () => ics([{ uid: 'a', start: START + 10 * MIN, betreff: 'Muster AG' }])]]));
    // Der Empfang funktioniert weiter wie bisher
    assert.equal((await rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': SCHLUESSEL }, umgebung: doppelt })).inhalt.begruessungen.length, 1);
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie }, umgebung: doppelt })).inhalt;
    assert.equal(s.anzeigeExtern.eingerichtet, false);
    assert.ok(s.hinweise.some((h) => h.includes('ANZEIGE_SCHLUESSEL_EXTERN')));
  });

  test('die externe Anzeige hat ihr eigenes Lebenszeichen und löst keine Warnung für den Empfang aus', async () => {
    const EXTERN = 'extern-schluessel-nur-fuer-tests-123';
    const mitExtern = { ...env, ANZEIGE_SCHLUESSEL_EXTERN: EXTERN };
    await rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': EXTERN }, umgebung: mitExtern });
    const zustand = await speicher.ladeZustand(env.DB);
    assert.equal(zustand.anzeigeExtern.zuletzt, START);
    assert.equal(zustand.anzeige, undefined);
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie }, umgebung: mitExtern })).inhalt;
    assert.equal(s.anzeigeExtern.eingerichtet, true);
    assert.equal(s.anzeigeExtern.zuletzt.zeit, START);
    assert.equal(s.anzeige.zuletzt, null);
    assert.equal((await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt.anzeigeExtern.eingerichtet, false);
  });

  test('unverschlüsselte Aufrufe bekommen nie Daten und werden auf HTTPS umgeleitet', async () => {
    const unsicher = (pfad, init) => worker.fetch(new Request('http://empfang.test' + pfad, init), env, ctx);
    const a = await unsicher('/api/anzeige', { headers: { 'X-Anzeige-Schluessel': SCHLUESSEL } });
    assert.equal(a.status, 308);
    assert.equal(a.headers.get('location'), 'https://empfang.test/api/anzeige');
    assert.equal(await a.text(), '');
    const seite = await unsicher('/anzeige/');
    assert.equal(seite.status, 308);
    const post = await unsicher('/api/status/anmelden', { method: 'POST', body: JSON.stringify({ passwort: PASSWORT }) });
    assert.equal(post.status, 400);
    assert.equal(post.headers.get('set-cookie'), null);
    // Verschlüsselt: Der Browser bekommt die Anweisung, künftig nur noch HTTPS zu verwenden
    const sicher = await anzeige();
    assert.match(sicher.antwort.headers.get('strict-transport-security'), /max-age=31536000/);
    const datei = await rufe('/anzeige/');
    assert.match(datei.antwort.headers.get('strict-transport-security'), /max-age=31536000/);
  });

  test('kurze Adressen führen zur Testseite und zur Vorschau', async () => {
    const start = await rufe('/');
    assert.equal(start.status, 302);
    assert.equal(start.antwort.headers.get('location'), '/test/');
    const vorschau = await rufe('/vorschau');
    assert.equal(vorschau.status, 302);
    assert.equal(vorschau.antwort.headers.get('location'), '/anzeige/?demo=alles');
  });

  test('unbekannte Adressen unter /api/ geben nichts heraus', async () => {
    assert.equal((await rufe('/api/besuche')).status, 404);
    assert.equal((await rufe('/api/status/besuche')).status, 401);
  });
});

describe('Schutz der Statusseite', () => {
  test('ohne Anmeldung bleibt die Statusseite zu', async () => {
    assert.equal((await rufe('/api/status')).status, 401);
    assert.equal((await rufe('/api/status/einstellungen', { methode: 'POST', daten: { begruessungAn: true } })).status, 401);
    assert.equal((await rufe('/api/status/kalender-jetzt', { methode: 'POST', daten: {} })).status, 401);
    assert.equal((await wirksam()).begruessungAn, false);
  });

  test('mit Passwort kommt der Status, ein gefälschtes Sitzungszeichen wird abgelehnt', async () => {
    const cookie = await sitzung();
    const r = await rufe('/api/status', { kopf: { Cookie: cookie } });
    assert.equal(r.status, 200);
    assert.equal(r.inhalt.besucheHeute, 0);
    const gefaelscht = cookie.replace(/.$/, (z) => (z === 'a' ? 'b' : 'a'));
    assert.equal((await rufe('/api/status', { kopf: { Cookie: gefaelscht } })).status, 401);
    assert.equal((await rufe('/api/status', { kopf: { Cookie: 'empfang_sitzung=9999999999999.abc' } })).status, 401);
  });

  test('die Anmeldung läuft nach 12 Stunden ab', async () => {
    const cookie = await sitzung();
    setzeZeit(START + 12 * 60 * MIN + 1000);
    assert.equal((await rufe('/api/status', { kopf: { Cookie: cookie } })).status, 401);
  });

  test('nach einem Passwortwechsel sind alte Anmeldungen ungültig', async () => {
    const cookie = await sitzung();
    const neu = { ...env, STATUS_PASSWORT: 'ein-ganz-neues-passwort' };
    assert.equal((await rufe('/api/status', { kopf: { Cookie: cookie }, umgebung: neu })).status, 401);
  });

  test('die Bremse greift nach 5 falschen Versuchen und nur beim betroffenen Absender', async () => {
    const boese = '198.51.100.7';
    for (let i = 0; i < 5; i++) assert.equal((await anmelden('falsch' + i, boese)).status, 401);
    // Jetzt ist dieser Absender gesperrt, auch mit dem richtigen Passwort
    const gesperrt = await anmelden(PASSWORT, boese);
    assert.equal(gesperrt.status, 429);
    assert.ok(Number(gesperrt.antwort.headers.get('retry-after')) > 0);
    // Ein anderer Absender kann sich weiter anmelden
    assert.equal((await anmelden(PASSWORT, '203.0.113.99')).status, 200);
    // Nach 15 Minuten ist die Sperre vorbei
    setzeZeit(START + 16 * MIN);
    assert.equal((await anmelden(PASSWORT, boese)).status, 200);
  });

  test('vier falsche Versuche sperren noch nicht, ein Erfolg setzt den Zähler zurück', async () => {
    const ip = '198.51.100.8';
    for (let i = 0; i < 4; i++) assert.equal((await anmelden('falsch', ip)).status, 401);
    assert.equal((await anmelden(PASSWORT, ip)).status, 200);
    for (let i = 0; i < 4; i++) assert.equal((await anmelden('falsch', ip)).status, 401);
    assert.equal((await anmelden(PASSWORT, ip)).status, 200);
  });

  test('viele gleichzeitige Versuche: höchstens 5 Passwörter werden geprüft, auch das richtige hilft danach nicht', async () => {
    const ip = '198.51.100.20';
    const antworten = await Promise.all(Array.from({ length: 12 }, (_, i) => anmelden(i === 11 ? PASSWORT : 'falsch' + i, ip)));
    const geprueft = antworten.filter((a) => a.status === 401 || a.status === 200).length;
    assert.ok(geprueft <= 5, 'geprüft: ' + geprueft);
    assert.equal(antworten.filter((a) => a.status === 429).length, 12 - geprueft);
    assert.equal((await anmelden(PASSWORT, ip)).status, 429);
  });

  test('bei IPv6 zählt das Netz, nicht die einzelne Adresse', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await anmelden('falsch', '2001:db8:aa:bb::' + (i + 1))).status, 401);
    assert.equal((await anmelden(PASSWORT, '2001:db8:aa:bb:1234:5678:9abc:def0')).status, 429);
    // Ein anderes Netz ist nicht betroffen
    assert.equal((await anmelden(PASSWORT, '2001:db8:aa:cc::1')).status, 200);
  });

  test('IPv4-Adressen in IPv6-Schreibweise teilen sich keine Sperre', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await anmelden('falsch', '::ffff:198.51.100.30')).status, 401);
    assert.equal((await anmelden(PASSWORT, '198.51.100.30')).status, 429);       // dieselbe Adresse, andere Schreibweise
    assert.equal((await anmelden(PASSWORT, '::ffff:198.51.100.31')).status, 200); // eine andere Adresse
    assert.equal((await anmelden(PASSWORT, '::ffff:c633:641e')).status, 429);     // 198.51.100.30 in Hex-Schreibweise
    assert.equal((await anmelden(PASSWORT, '::ffff:c633:6420')).status, 200);     // 198.51.100.32 in Hex-Schreibweise
  });

  test('in der Datenbank steht keine IP-Adresse', async () => {
    await anmelden('falsch', '198.51.100.9');
    const { results } = await env.DB.prepare('SELECT absender FROM versuche').all();
    assert.equal(results.length, 1);
    assert.ok(!results[0].absender.includes('198.51'));
    assert.match(results[0].absender, /^[a-f0-9]{32}$/);
  });

  test('ein zu kurzes Passwort in den Einstellungen wird nie angenommen', async () => {
    const r = await anmelden('kurz', '203.0.113.1', { ...env, STATUS_PASSWORT: 'kurz' });
    assert.equal(r.status, 503);
  });

  test('Einstellungen von einer fremden Website werden abgelehnt', async () => {
    const cookie = await sitzung();
    const r = await rufe('/api/status/einstellungen', { methode: 'POST', kopf: { Cookie: cookie, Origin: 'https://boese.example' }, daten: { begruessungAn: true } });
    assert.equal(r.status, 403);
  });

  test('Einstellungen werden gespeichert und in den erlaubten Bereich geholt', async () => {
    const cookie = await sitzung();
    const r = await rufe('/api/status/einstellungen', {
      methode: 'POST', kopf: { Cookie: cookie, Origin: BASIS },
      daten: { dauerAnsichtSek: 99, design: 7, vorlaufMin: 45, newsMinuten: 1, betriebVon: '25:99', domains: 'Wallimann.ch, <script>', solarQuelle: 'irgendwas', feedUrl: 'http://unsicher.example/feed' },
    });
    assert.equal(r.status, 200);
    const e = await wirksam();
    assert.equal(e.dauerAnsichtSek, 15);
    assert.equal(e.design, 4);
    assert.equal(e.vorlaufMin, 45);
    assert.equal(e.newsMinuten, 15);
    assert.equal(e.betriebVon, '07:00');
    assert.deepEqual(e.domains, ['wallimann.ch']);
    assert.equal(e.solarQuelle, 'aus');
    assert.equal(e.feedUrl, '');
  });
});

describe('Besuche aus dem Kalender', () => {
  const kalender = (termine) => attrappe([['kalender.invalid', () => ics(termine)]]);

  test('die Begrüssung ist ausgeschaltet, bis sie auf der Statusseite eingeschaltet wird', async () => {
    await takt(kalender([{ uid: 'a', start: START + 10 * MIN, betreff: 'Muster AG | Anna Beispiel' }]));
    assert.deepEqual((await anzeige()).inhalt.begruessungen, []);
    await setzeEinstellungen({ begruessungAn: true });
    assert.equal((await anzeige()).inhalt.begruessungen.length, 1);
  });

  test('Begrüssung mit Firma, Name und Zeitfenster, ohne Ansprechperson', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    await takt(kalender([{ uid: 'a', start: START + 20 * MIN, betreff: 'Muster Verpackungen AG | Frau Anna Beispiel', cn: 'Paul Probe', von: 'paul.probe@wallimann.ch' }]));
    const b = (await anzeige()).inhalt.begruessungen;
    assert.deepEqual(b, [{ von: START - 10 * MIN, bis: START + 35 * MIN, firma: 'Muster Verpackungen AG', name: 'Frau Anna Beispiel' }]);
  });

  test('der Kalender-Link von Outlook.com liefert keinen Organisator: Solche Termine erscheinen trotzdem', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    await takt(kalender([
      { uid: 'ohne', start: START + 10 * MIN, betreff: 'Muster AG | Herr Probe', ohneOrganisator: true },
      { uid: 'nurfirma', start: START + 10 * MIN, betreff: 'Nur Firma GmbH', ohneOrganisator: true },
    ]));
    const b = (await anzeige()).inhalt.begruessungen;
    assert.deepEqual(b.map((x) => [x.firma, x.name]), [['Muster AG', 'Herr Probe'], ['Nur Firma GmbH', null]]);
    assert.ok(!('ansprechperson' in b[0]));
  });

  test('früher gespeicherte Einstellungen ohne das Feld organisatorPflicht: Termine ohne Organisator erscheinen', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    const alt = JSON.parse((await env.DB.prepare("SELECT wert FROM zustand WHERE name = 'einstellungen'").first()).wert);
    delete alt.organisatorPflicht;
    await env.DB.prepare("UPDATE zustand SET wert = ?1 WHERE name = 'einstellungen'").bind(JSON.stringify(alt)).run();
    await takt(kalender([{ uid: 'ohne', start: START + 10 * MIN, betreff: 'Muster AG', ohneOrganisator: true }]));
    assert.deepEqual((await anzeige()).inhalt.begruessungen.map((x) => x.firma), ['Muster AG']);
  });

  test('mit der Einstellung «Termine ohne Organisator weglassen» erscheinen sie nicht', async () => {
    await setzeEinstellungen({ begruessungAn: true, organisatorPflicht: true });
    await takt(kalender([{ uid: 'ohne', start: START + 10 * MIN, betreff: 'Muster AG', ohneOrganisator: true }]));
    assert.deepEqual((await anzeige()).inhalt.begruessungen, []);
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.equal(Object.fromEntries(s.kalender.verworfen.map((v) => [v.grund, v.anzahl]))['Organisator fehlt'], 1);
  });

  test('die Ansprechperson wird weder gespeichert noch herausgegeben', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    await takt(kalender([{ uid: 'a', start: START + 10 * MIN, betreff: 'Muster AG', cn: 'Geheimer Organisator' }]));
    const { results } = await env.DB.prepare('SELECT ansprechperson FROM besuche').all();
    assert.deepEqual(results, [{ ansprechperson: null }]);
    const cookie = await sitzung();
    const alles = JSON.stringify((await anzeige()).inhalt) + JSON.stringify((await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt);
    assert.ok(!alles.includes('Geheimer Organisator'));
  });

  test('ein Besuch wird erst kurz vor dem Fenster herausgegeben', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    await takt(kalender([{ uid: 'a', start: START + 120 * MIN, betreff: 'Spätere Firma AG' }]));
    assert.deepEqual((await anzeige()).inhalt.begruessungen, []);
    assert.ok(!JSON.stringify((await anzeige()).inhalt).includes('Spätere'));
    // 88 Minuten später: Das Fenster (ab 30 Minuten vorher) beginnt in 2 Minuten
    setzeZeit(START + 88 * MIN);
    await takt(kalender([{ uid: 'a', start: START + 120 * MIN, betreff: 'Spätere Firma AG' }]));
    assert.equal((await anzeige()).inhalt.begruessungen.length, 1);
  });

  test('fremde, private, abgesagte und ganztägige Termine erscheinen nicht, die Statusseite zählt sie', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    await takt(kalender([
      { uid: 'gut', start: START + 10 * MIN, betreff: 'Gute Firma AG' },
      { uid: 'fremd', start: START + 10 * MIN, betreff: 'Fremde Werbung https://boese.example', von: 'jemand@example.com' },
      { uid: 'taeuschung', start: START + 10 * MIN, betreff: 'Täuschung AG', von: 'x@wallimann.ch.example.com' },
      { uid: 'privat', start: START + 10 * MIN, betreff: 'Zahnarzt', zusatz: 'CLASS:PRIVATE' },
      { uid: 'abgesagt', start: START + 10 * MIN, betreff: 'Abgesagt: Alte Firma AG' },
    ]));
    const b = (await anzeige()).inhalt.begruessungen;
    assert.deepEqual(b.map((x) => x.firma), ['Gute Firma AG']);
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.equal(s.besucheHeute, 1);
    const verworfen = Object.fromEntries(s.kalender.verworfen.map((v) => [v.grund, v.anzahl]));
    assert.equal(verworfen['Organisator nicht aus erlaubter Domain'], 2);
    assert.equal(verworfen['Privater Termin'], 1);
    assert.equal(verworfen['Abgesagter Termin'], 1);
    assert.ok(!JSON.stringify(s).includes('Zahnarzt'));
  });

  test('ein abgesagter Besuch verschwindet beim nächsten Abruf', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    await takt(kalender([{ uid: 'a', start: START + 10 * MIN, betreff: 'Muster AG' }]));
    assert.equal((await anzeige()).inhalt.begruessungen.length, 1);
    setzeZeit(START + 5 * MIN);
    await takt(kalender([{ uid: 'a', start: START + 10 * MIN, betreff: 'Muster AG', zusatz: 'STATUS:CANCELLED' }]));
    assert.deepEqual((await anzeige()).inhalt.begruessungen, []);
  });

  test('der Kalender wird nur im eingestellten Abstand geholt', async () => {
    const abruf = kalender([]);
    await takt(abruf);
    setzeZeit(START + 2 * MIN);
    await takt(abruf);
    assert.equal(abruf.aufrufe.filter((u) => u.includes('kalender.invalid')).length, 1);
    setzeZeit(START + 5 * MIN);
    await takt(abruf);
    assert.equal(abruf.aufrufe.filter((u) => u.includes('kalender.invalid')).length, 2);
  });

  test('Kalender nicht erreichbar: nach 15 Minuten keine Begrüssung mehr, News laufen weiter', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    const gut = attrappe([['kalender.invalid', () => ics([{ uid: 'a', start: START + 40 * MIN, betreff: 'Muster AG' }])], ['michelnews.ch', STARTSEITE]]);
    await takt(gut);
    const kaputt = attrappe([['kalender.invalid', new Response('Fehler', { status: 500 })], ['michelnews.ch', STARTSEITE]]);
    setzeZeit(START + 12 * MIN);
    await takt(kaputt);
    // 12 Minuten nach dem letzten Erfolg: Begrüssung noch erlaubt
    assert.equal((await anzeige()).inhalt.begruessungen.length, 1);
    setzeZeit(START + 17 * MIN);
    await takt(kaputt);
    const r = (await anzeige()).inhalt;
    assert.deepEqual(r.begruessungen, []);
    assert.equal(r.news.length, 10);
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.ok(s.hinweise.some((h) => h.includes('Fehler 500')));
    assert.ok(s.hinweise.some((h) => h.includes('älter als 15 Minuten')));
    // Der geheime Link taucht nirgends auf
    assert.ok(!JSON.stringify(s).includes('kalender.invalid'));
  });

  test('ungültiger Kalender-Link (Fehlerseite statt Kalender): Statusseite meldet es', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    await takt(attrappe([['kalender.invalid', '<html><body>Diese Seite gibt es nicht</body></html>']]));
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.ok(s.kalender.fehler.includes('keinen gültigen Kalender'));
    assert.equal(s.kalender.letzterErfolg, null);
    assert.deepEqual((await anzeige()).inhalt.begruessungen, []);
  });

  test('Kalender über eine Stunde nicht erreichbar: eine E-Mail, keine Wiederholung, danach Entwarnung', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    const gesendet = [];
    const senden = async (e, einst, betreff, text) => { gesendet.push({ betreff, text }); return { gesendet: true }; };
    const lauf = async () => alarmeVerarbeiten(env, env.DB, await wirksam(), await speicher.ladeZustand(env.DB), jetzt(), senden);
    await takt(attrappe([['kalender.invalid', () => ics([])]]));
    const kaputt = attrappe([['kalender.invalid', new Response('weg', { status: 404 })]]);
    setzeZeit(START + 31 * MIN); await takt(kaputt); await lauf();
    assert.equal(gesendet.length, 0);
    setzeZeit(START + 66 * MIN); await takt(kaputt); await lauf();
    assert.equal(gesendet.length, 1);
    assert.match(gesendet[0].betreff, /Störung \(Kalender\)/);
    assert.ok(!gesendet[0].text.includes('kalender.invalid'));
    setzeZeit(START + 71 * MIN); await takt(kaputt); await lauf();
    assert.equal(gesendet.length, 1);
    setzeZeit(START + 76 * MIN); await takt(attrappe([['kalender.invalid', () => ics([])]])); await lauf();
    assert.equal(gesendet.length, 2);
    assert.match(gesendet[1].betreff, /wieder in Ordnung/);
  });

  test('Besuche von gestern werden gelöscht', async () => {
    await setzeEinstellungen({ begruessungAn: true });
    await takt(kalender([{ uid: 'a', start: START + 10 * MIN, betreff: 'Muster AG' }]));
    assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM besuche').first()).n, 1);
    // Am nächsten Tag liefert der Kalender-Link nichts mehr: Der Abruf scheitert, das Aufräumen löscht trotzdem
    const morgen = START + 24 * 60 * MIN + 7 * MIN; // Minute 7 der Stunde: Aufräumen läuft
    setzeZeit(morgen);
    await takt(attrappe([['kalender.invalid', new Response('weg', { status: 500 })]]));
    assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM besuche').first()).n, 0);
  });
});

describe('News', () => {
  const bildDaten = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  const news = () => attrappe([
    ['kalender.invalid', () => ics([])],
    ['/fileadmin/', () => new Response(bildDaten, { status: 200, headers: { 'content-type': 'image/jpeg' } })],
    ['/news/', ARTIKEL],
    ['michelnews.ch', STARTSEITE],
  ]);

  test('die 10 neusten Artikel aus der gespeicherten Startseite, neuster zuerst', async () => {
    await takt(news());
    const n = (await anzeige()).inhalt.news;
    assert.equal(n.length, 10);
    assert.equal(n[0].titel, '6000 Franken für zwei Vereine aus Gunzwil');
    assert.equal(n[0].ort, 'Gunzwil');
    assert.equal(n[0].rubrik, 'Mosaik');
    assert.equal(n[0].datum, '25.11.2026');
    assert.equal(n[0].bild, null); // Bild wird erst nachgeladen
  });

  test('Bilder werden einzeln nachgeladen: zuerst die Artikelseite, dann das grösste Bild', async () => {
    const abruf = news();
    await takt(abruf);
    assert.equal(await bildSchritt(env, env.DB, abruf), true); // Artikelseite
    assert.equal((await anzeige()).inhalt.news[0].bild, null);
    assert.equal(await bildSchritt(env, env.DB, abruf), true); // Bild
    const erster = (await anzeige()).inhalt.news[0];
    assert.match(erster.bild, /^\/newsbild\/[a-f0-9]{24}$/);
    assert.equal(erster.bildBreite, 721);
    assert.equal(erster.bildHoehe, 554);
    const bild = await rufe(erster.bild);
    assert.equal(bild.status, 200);
    assert.equal(bild.antwort.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(new Uint8Array(await bild.antwort.arrayBuffer()), bildDaten);
    assert.equal((await rufe('/newsbild/nichtda')).status, 404);
  });

  test('zwischen zwei Abrufen der Liste lädt der Taktgeber höchstens zwei Schritte pro Minute', async () => {
    const abruf = news();
    await takt(abruf);
    const vorher = abruf.aufrufe.length;
    setzeZeit(START + 1 * MIN);
    await takt(abruf);
    assert.equal(abruf.aufrufe.length - vorher, 2);
  });

  test('zwischen zwei Abrufen bei michelnews.ch liegen mindestens 10 Sekunden, auch über zwei Takte hinweg', async () => {
    const abruf = news();
    const pausen = [];
    const lauf = async () => taktgeber(env, await wirksam(), jetzt(), { abruf, warte: async (ms) => { pausen.push(ms); } });
    await lauf();                       // Liste um 09:00:00
    setzeZeit(START + 4000);            // der nächste Takt kommt schon 4 Sekunden später
    await lauf();
    // Vor dem ersten Abruf wird der Rest auf 11 Sekunden gewartet, vor dem zweiten nochmals 11 Sekunden
    assert.equal(pausen[0], 7000);
    assert.ok(pausen.length >= 2 && pausen.slice(1).every((p) => p >= 10000));
  });

  test('ohne Uhrzeiten wird die Liste im Abstand geholt, frühestens nach vollen 15 Minuten', async () => {
    await setzeEinstellungen({ newsZeiten: [] });
    const abruf = news();
    await takt(abruf);
    const listen = () => abruf.aufrufe.filter((u) => u === 'https://michelnews.ch/').length;
    assert.equal(listen(), 1);
    setzeZeit(START + 15 * MIN - 1000);
    await takt(abruf);
    assert.equal(listen(), 1);
    setzeZeit(START + 15 * MIN);
    await takt(abruf);
    assert.equal(listen(), 2);
  });

  test('Standard: News und Agenda werden jede volle Stunde von 07:00 bis 20:00 geholt', async () => {
    assert.deepEqual((await wirksam()).newsZeiten, ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00']);
    const abruf = news();
    const listen = () => abruf.aufrufe.filter((u) => u === 'https://michelnews.ch/').length;
    const um = async (stunde, minute, tag = 25) => { setzeZeit(Date.UTC(2026, 10, tag, stunde - 1, minute, 0)); await takt(abruf); return listen(); };
    assert.equal(await um(9, 0), 1);       // erster Start um 09:00: sofort holen
    assert.equal(await um(9, 30), 1);
    assert.equal(await um(9, 59), 1);
    assert.equal(await um(10, 0), 2);
    assert.equal(await um(10, 1), 2);
    assert.equal(await um(11, 0), 3);
    assert.equal(await um(11, 59), 3);
    assert.equal(await um(19, 59), 4);     // dazwischen lief der Taktgeber im Test nicht: ein einziger Abruf holt auf
    assert.equal(await um(20, 0), 4);      // der letzte Abruf ist erst eine Minute her: frühestens 15 Minuten danach
    assert.equal(await um(20, 14), 5);     // 20:14: der Abruf von 20:00 wird nachgeholt
    assert.equal(await um(21, 0), 5);      // nach 20:00 ist Ruhe
    assert.equal(await um(23, 30), 5);
    assert.equal(await um(6, 59, 26), 5);  // nächster Tag, kurz vor 07:00
    assert.equal(await um(7, 0, 26), 6);   // 07:00
    assert.equal(await um(7, 30, 26), 6);
    assert.equal(await um(8, 0, 28), 7);   // auch am Samstag
    // Bis zu 24 Uhrzeiten lassen sich einstellen
    assert.equal(pruefeEinstellungen({ newsZeiten: Array.from({ length: 30 }, (_, i) => `${String(i % 24).padStart(2, '0')}:00`) }).newsZeiten.length, 24);
  });

  test('mit zwei eingestellten Uhrzeiten (08:00 und 13:00) wird nur dann geholt, beim ersten Start sofort', async () => {
    await setzeEinstellungen({ newsZeiten: ['08:00', '13:00'] });
    const abruf = news();
    const listen = () => abruf.aufrufe.filter((u) => u === 'https://michelnews.ch/').length;
    const um = async (stunde, minute, tag = 25) => { setzeZeit(Date.UTC(2026, 10, tag, stunde - 1, minute, 0)); await takt(abruf); return listen(); };
    assert.equal(await um(9, 0), 1);       // erster Start um 09:00: sofort holen
    assert.equal(await um(9, 15), 1);
    assert.equal(await um(10, 0), 1);
    assert.equal(await um(12, 59), 1);
    assert.equal(await um(13, 0), 2);      // 13:00
    assert.equal(await um(13, 15), 2);
    assert.equal(await um(18, 0), 2);
    assert.equal(await um(7, 59, 26), 2);  // nächster Tag, kurz vor 08:00
    assert.equal(await um(8, 0, 26), 3);   // 08:00
    assert.equal(await um(8, 30, 26), 3);
    assert.equal(await um(13, 0, 28), 4);  // auch am Samstag
  });

  test('scheitert der Abruf um 13:00, wird alle 15 Minuten nochmals versucht, bis es klappt', async () => {
    const gut = news();
    await takt(gut);                                     // 09:00, erster Start
    const kaputt = attrappe([['kalender.invalid', () => ics([])], ['michelnews.ch', new Response('weg', { status: 503 })]]);
    const versuche = () => kaputt.aufrufe.filter((u) => u === 'https://michelnews.ch/').length;
    const dreizehn = START + 4 * 60 * MIN;
    setzeZeit(dreizehn); await takt(kaputt);
    assert.equal(versuche(), 1);
    setzeZeit(dreizehn + 5 * MIN); await takt(kaputt);
    assert.equal(versuche(), 1);                         // noch keine 15 Minuten
    setzeZeit(dreizehn + 15 * MIN); await takt(kaputt);
    assert.equal(versuche(), 2);
    assert.equal((await anzeige()).inhalt.news.length, 10); // die alten Artikel laufen weiter
    setzeZeit(dreizehn + 30 * MIN); await takt(gut);     // jetzt klappt es
    const erfolgreich = gut.aufrufe.filter((u) => u === 'https://michelnews.ch/').length;
    setzeZeit(dreizehn + 45 * MIN); await takt(gut);
    assert.equal(gut.aufrufe.filter((u) => u === 'https://michelnews.ch/').length, erfolgreich); // danach Ruhe bis 08:00
  });

  test('die Statusseite zeigt den nächsten Abruf der News, Uhrzeiten lassen sich einstellen', async () => {
    await setzeEinstellungen({ newsZeiten: ['08:00', '13:00'] });
    await takt(news());
    const cookie = await sitzung();
    let s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.equal(s.news.naechsterAbruf.text, '25.11.2026, 13:00');
    assert.deepEqual(s.einstellungen.newsZeiten, ['08:00', '13:00']);
    // Schweizer Schreibweise mit Punkt, unsortiert, mit einem ungültigen Eintrag
    const r = await rufe('/api/status/einstellungen', { methode: 'POST', kopf: { Cookie: cookie, Origin: BASIS }, daten: { newsZeiten: '17.30, 6.15, 25:00, mittag' } });
    assert.deepEqual(r.inhalt.einstellungen.newsZeiten, ['06:15', '17:30']);
    s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.equal(s.news.naechsterAbruf.text, '25.11.2026, 17:30');
  });

  test('Zeitumstellung: 08:00 bleibt 08:00 Zürcher Zeit (29.03.2026)', async () => {
    await setzeEinstellungen({ newsZeiten: ['08:00', '13:00'] });
    const abruf = news();
    const listen = () => abruf.aufrufe.filter((u) => u === 'https://michelnews.ch/').length;
    setzeZeit(Date.UTC(2026, 2, 28, 12, 0, 0)); await takt(abruf);  // Samstag, 13:00 Winterzeit
    assert.equal(listen(), 1);
    setzeZeit(Date.UTC(2026, 2, 29, 5, 59, 0)); await takt(abruf);  // Sonntag, 07:59 Sommerzeit
    assert.equal(listen(), 1);
    setzeZeit(Date.UTC(2026, 2, 29, 6, 0, 0)); await takt(abruf);   // Sonntag, 08:00 Sommerzeit
    assert.equal(listen(), 2);
  });

  test('was kein Bild ist, wird nicht gespeichert', async () => {
    const abruf = attrappe([
      ['kalender.invalid', () => ics([])],
      ['/fileadmin/', () => new Response('<html>kein Bild</html>', { status: 200, headers: { 'content-type': 'text/html' } })],
      ['/news/', ARTIKEL],
      ['michelnews.ch', STARTSEITE],
    ]);
    await takt(abruf);
    for (let i = 0; i < 6; i++) await bildSchritt(env, env.DB, abruf);
    assert.equal((await anzeige()).inhalt.news[0].bild, null);
  });

  test('michelnews.ch nicht erreichbar: die gespeicherten Artikel laufen weiter', async () => {
    await takt(news());
    setzeZeit(START + 4 * 60 * MIN); // 13:00: der nächste feste Abruf
    await takt(attrappe([['kalender.invalid', () => ics([])], ['michelnews.ch', new Response('weg', { status: 503 })]]));
    const r = (await anzeige()).inhalt;
    assert.equal(r.news.length, 10);
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.ok(s.news.fehler);
    assert.ok(s.hinweise.some((h) => h.includes('laufen weiter')));
  });

  test('Redesign der Startseite (keine Artikel gefunden): Fehler auf der Statusseite, alte Artikel bleiben', async () => {
    await takt(news());
    setzeZeit(START + 4 * 60 * MIN); // 13:00: der nächste feste Abruf
    await takt(attrappe([['kalender.invalid', () => ics([])], ['michelnews.ch', '<html><body><h1>Neues Design</h1></body></html>']]));
    assert.equal((await anzeige()).inhalt.news.length, 10);
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.match(s.news.fehler, /Keine Artikel/);
  });

  test('Filter nach Gemeinde und Anzahl', async () => {
    await setzeEinstellungen({ newsOrte: ['Rickenbach'], newsAnzahl: 3 });
    await takt(news());
    const n = (await anzeige()).inhalt.news;
    assert.ok(n.length >= 1 && n.length <= 3);
    assert.ok(n.every((a) => a.ort === 'Rickenbach'));
  });

  test('mit Adresse eines Feeds wird der Feed gelesen statt der Startseite', async () => {
    const feed = readFileSync(new URL('./fixtures/news-feed-beispiel.xml', import.meta.url), 'utf8');
    await setzeEinstellungen({ feedUrl: 'https://feed.example/michelnews.xml' });
    const abruf = attrappe([['kalender.invalid', () => ics([])], ['feed.example', feed]]);
    await takt(abruf);
    assert.ok(abruf.aufrufe.some((u) => u.includes('feed.example')));
    assert.ok(!abruf.aufrufe.some((u) => u.includes('michelnews.ch/')));
    assert.equal((await anzeige()).inhalt.news.length, 3);
  });
});

describe('Agenda von michelnews.ch', () => {
  const bildDaten = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7, 6]);
  const quelle = (startseite = STARTSEITE) => attrappe([
    ['kalender.invalid', () => ics([])],
    ['/fileadmin/', () => new Response(bildDaten, { status: 200, headers: { 'content-type': 'image/jpeg' } })],
    ['/news/', ARTIKEL],
    ['michelnews.ch', startseite],
  ]);
  const startseiteAbrufe = (abruf) => abruf.aufrufe.filter((u) => u === 'https://michelnews.ch/').length;

  test('die nächsten vier Veranstaltungen kommen mit den News im selben Abruf', async () => {
    const abruf = quelle();
    await takt(abruf);
    const r = (await anzeige()).inhalt;
    assert.deepEqual(r.agenda.map((a) => [a.von, a.bis, a.titel, a.rubrik, a.ort, a.bild]), [
      ['2026-11-26', '2026-11-26', 'Lesung mit Laura Vogt aus «Das Jahr des Kalks»', 'Kultur', 'Beromünster', null],
      ['2026-11-28', '2026-11-28', 'Christmas in Beromünster', 'Kultur', 'Beromünster', null],
      ['2026-11-28', '2026-11-28', 'Adventsmarkt', 'Sonstiges', 'Beromünster', null],
      ['2026-11-29', '2026-11-29', 'Adventskonzert 2026', 'Musik', 'Beromünster', null],
    ]);
    assert.equal(r.einstellungen.agendaNachArtikeln, 2);
    assert.equal(r.einstellungen.dauerAgendaSek, 20);
    assert.equal(startseiteAbrufe(abruf), 1);
    setzeZeit(START + 1 * MIN);
    await takt(abruf);
    assert.equal(startseiteAbrufe(abruf), 1); // kein zweiter Abruf der Startseite für die Agenda
  });

  test('vergangene Veranstaltungen fallen von selbst weg, laufende bleiben bis zum letzten Tag', async () => {
    await takt(quelle());
    setzeZeit(START + 2 * 24 * 60 * MIN); // Freitag, 27.11.2026
    let titel = (await anzeige()).inhalt.agenda.map((a) => a.titel);
    assert.equal(titel[0], 'Christmas in Beromünster');
    assert.equal(titel.includes('Lesung mit Laura Vogt aus «Das Jahr des Kalks»'), false);
    setzeZeit(START + 4 * 24 * 60 * MIN); // Sonntag, 29.11.2026: die Ausstellung bis 29.11. läuft noch
    titel = (await anzeige()).inhalt.agenda.map((a) => a.titel);
    // «Geboren werden» steht auf michelnews.ch dreimal mit demselben letzten Tag, auf dem Bildschirm nur einmal
    assert.deepEqual(titel, ['Adventskonzert 2026', 'Geboren werden', 'Heimrunde Unihockey Beromünster, Junioren/innen E', 'Kerzenziehen']);
    setzeZeit(START + 5 * 24 * 60 * MIN); // Montag, 30.11.2026: alles vorbei
    assert.deepEqual((await anzeige()).inhalt.agenda, []);
    assert.equal((await anzeige()).inhalt.agendaMehr, false);
  });

  test('die Antwort sagt, ob es mehr Veranstaltungen gibt, als auf die Seite passen', async () => {
    await takt(quelle());
    let r = (await anzeige()).inhalt;
    assert.deepEqual([r.agenda.length, r.agendaMehr], [4, true]);
    setzeZeit(START + 4 * 24 * 60 * MIN); // Sonntag, 29.11.2026: noch fünf verschiedene
    r = (await anzeige()).inhalt;
    assert.deepEqual([r.agenda.length, r.agendaMehr], [4, true]);
    await setzeEinstellungen({ agendaNachArtikeln: 0 });
    r = (await anzeige()).inhalt;
    assert.deepEqual([r.agenda.length, r.agendaMehr], [0, false]);
  });

  test('mit der Einstellung 0 gibt es keine Agenda, weniger als vier Einträge lassen sich einstellen', async () => {
    await takt(quelle());
    await setzeEinstellungen({ agendaAnzahl: 2 });
    assert.equal((await anzeige()).inhalt.agenda.length, 2);
    await setzeEinstellungen({ agendaNachArtikeln: 0 });
    const r = (await anzeige()).inhalt;
    assert.deepEqual(r.agenda, []);
    assert.equal(r.einstellungen.agendaNachArtikeln, 0);
    const p = pruefeEinstellungen({ agendaNachArtikeln: 99, agendaAnzahl: 9, dauerAgendaSek: 1 });
    assert.deepEqual([p.agendaNachArtikeln, p.agendaAnzahl, p.dauerAgendaSek], [10, 4, 10]);
    const alt = pruefeEinstellungen({}); // früher gespeicherte Einstellungen ohne diese Felder
    assert.deepEqual([alt.agendaNachArtikeln, alt.agendaAnzahl, alt.dauerAgendaSek], [2, 4, 20]);
  });

  test('die Bilder der Agenda werden nach den Bildern der News geholt und bleiben beim nächsten Abruf erhalten', async () => {
    const abruf = quelle();
    await takt(abruf);
    let schritte = 0;
    while (schritte < 80 && await bildSchritt(env, env.DB, abruf)) schritte++;
    assert.equal(schritte, 30); // 10 Artikel mit je zwei Schritten, dann 10 Bilder der Agenda
    const erster = (await anzeige()).inhalt.agenda[0];
    assert.match(erster.bild, /^\/newsbild\/[a-f0-9]{24}$/);
    const bild = await rufe(erster.bild);
    assert.equal(bild.status, 200);
    assert.deepEqual(new Uint8Array(await bild.antwort.arrayBuffer()), bildDaten);
    setzeZeit(START + 4 * 60 * MIN); // 13:00: nächster Abruf der Liste
    await takt(abruf);
    assert.equal((await anzeige()).inhalt.agenda[0].bild, erster.bild);
    assert.equal(await bildSchritt(env, env.DB, abruf), false);
  });

  test('ein Bild, das älter als 30 Tage ist, wird neu geholt (der Bildspeicher löscht nach 40 Tagen)', async () => {
    const abruf = quelle();
    await takt(abruf);
    while (await bildSchritt(env, env.DB, abruf)) { /* alle Bilder holen */ }
    const tag = 24 * 60 * MIN;
    const eintrag = [{ link: 'https://michelnews.ch/agenda/event/lesung-mit-laura-vogt-aus-das-jahr-des-kalks-40877', titel: 'Lesung', von: '2026-11-26', bis: '2027-01-31',
      bildUrl: 'https://michelnews.ch/fileadmin/_processed_/9/e/csm_laura-vogt_hannes_thalmann_bb147cb56e.jpeg' }];
    await speicher.ersetzeAgenda(env.DB, eintrag, START + 10 * tag, 30 * tag);
    assert.ok((await speicher.ladeAgenda(env.DB, '2026-11-25', 4))[0].bild);
    await speicher.ersetzeAgenda(env.DB, eintrag, START + 31 * tag, 30 * tag);
    assert.equal((await speicher.ladeAgenda(env.DB, '2026-11-25', 4))[0].bild, null);
    assert.equal((await speicher.naechsterBildSchritt(env.DB)).agenda, true);
  });

  test('ein Bild, das sich nicht holen lässt, wird nach drei Fehlversuchen nicht bei jedem Abruf neu versucht', async () => {
    const ohneBilder = attrappe([['kalender.invalid', () => ics([])], ['/fileadmin/', new Response('weg', { status: 404 })], ['/news/', ARTIKEL], ['michelnews.ch', STARTSEITE]]);
    await takt(ohneBilder);
    let schritte = 0;
    while (schritte < 200 && await bildSchritt(env, env.DB, ohneBilder)) schritte++;
    assert.equal(await bildSchritt(env, env.DB, ohneBilder), false);
    setzeZeit(START + 4 * 60 * MIN); // 13:00: die Liste wird neu geholt
    await takt(ohneBilder);
    const offen = await env.DB.prepare('SELECT COUNT(*) AS n FROM agenda WHERE bild IS NULL AND fehlversuche < 3').first();
    assert.equal(offen.n, 0);
  });

  test('fehlt die Agenda auf der Startseite, bleiben die gespeicherten Einträge und die Statusseite meldet es', async () => {
    await takt(quelle());
    setzeZeit(START + 4 * 60 * MIN);
    await takt(quelle(STARTSEITE.replace(/event-slider/g, 'anders')));
    assert.equal((await anzeige()).inhalt.agenda.length, 4);
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.equal(s.agenda.an, true);
    assert.equal(s.agenda.eintraege.length, 4);
    assert.ok(s.hinweise.some((h) => h.startsWith('Agenda:')));
    assert.equal((await anzeige()).inhalt.news.length, 10); // die News sind davon nicht betroffen
  });

  test('kommen die News aus dem RSS-Feed, holt die Agenda die Startseite in einem eigenen Abruf', async () => {
    const feed = readFileSync(new URL('./fixtures/news-feed-beispiel.xml', import.meta.url), 'utf8');
    await setzeEinstellungen({ feedUrl: 'https://feed.example/michelnews.xml' });
    const abruf = attrappe([
      ['kalender.invalid', () => ics([])],
      ['feed.example', feed],
      ['/fileadmin/', () => new Response(bildDaten, { status: 200, headers: { 'content-type': 'image/jpeg' } })],
      ['michelnews.ch', STARTSEITE],
    ]);
    await takt(abruf);
    assert.equal(startseiteAbrufe(abruf), 0);
    assert.deepEqual((await anzeige()).inhalt.agenda, []);
    setzeZeit(START + 1 * MIN);
    await takt(abruf);
    assert.equal(startseiteAbrufe(abruf), 1);
    assert.equal((await anzeige()).inhalt.agenda.length, 4);
    setzeZeit(START + 2 * MIN);
    await takt(abruf);
    assert.equal(startseiteAbrufe(abruf), 1); // danach erst wieder nach dem nächsten Abruf der News
  });

  test('scheitert der Abruf der News, gibt es keinen zusätzlichen Abruf für die Agenda', async () => {
    const kaputt = attrappe([['kalender.invalid', () => ics([])], ['michelnews.ch', new Response('weg', { status: 503 })]]);
    await takt(kaputt);
    setzeZeit(START + 1 * MIN);
    await takt(kaputt);
    assert.equal(startseiteAbrufe(kaputt), 1);
    assert.deepEqual((await anzeige()).inhalt.agenda, []);
  });
});

describe('Solar', () => {
  const sende = (werte, schluessel = SOLAR) => rufe('/api/solar', { methode: 'POST', kopf: { 'X-Solar-Schluessel': schluessel }, daten: werte });

  test('ohne Schlüssel nimmt die Website keine Solarwerte an', async () => {
    await setzeEinstellungen({ solarQuelle: 'empfang' });
    assert.equal((await rufe('/api/solar', { methode: 'POST', daten: { leistungKw: 10 } })).status, 401);
    assert.equal((await sende({ leistungKw: 10 }, 'falscher-schluessel-der-lang-ist')).status, 401);
    assert.equal((await anzeige()).inhalt.solar, null);
  });

  test('Solar ist ausgeschaltet, bis die Quelle gewählt ist', async () => {
    assert.equal((await sende({ leistungKw: 10 })).status, 409);
    assert.equal((await anzeige()).inhalt.solar, null);
  });

  test('Werte von einem Zusatzgerät erscheinen, unsinnige Werte werden abgelehnt', async () => {
    await setzeEinstellungen({ solarQuelle: 'empfang' });
    assert.equal((await sende({ leistungKw: 'viel' })).status, 400);
    assert.equal((await sende({ leistungKw: -5 })).status, 400);
    assert.equal((await sende({ leistungKw: 42.5, tagesertragKwh: 180, zeit: 1 })).status, 200);
    const s = (await anzeige()).inhalt.solar;
    assert.deepEqual([s.zeit, s.beispiel, s.leistungKw, s.heuteKwh, s.gesamtKwh, s.wetter], [START, false, 42.5, 180, null, null]);
    // Tageszeiten für den Sonnenbogen: 25.11.2026, 07:45 und 16:43 Zürcher Zeit
    assert.ok(Math.abs(s.sonne.auf - Date.UTC(2026, 10, 25, 6, 45)) < 3 * MIN);
    assert.ok(Math.abs(s.sonne.unter - Date.UTC(2026, 10, 25, 15, 43)) < 3 * MIN);
  });

  test('Werte älter als 10 Minuten: Solar-Ansicht wird ausgelassen', async () => {
    await setzeEinstellungen({ solarQuelle: 'empfang' });
    await sende({ leistungKw: 42.5, tagesertragKwh: 180 });
    setzeZeit(START + 10 * MIN);
    assert.ok((await anzeige()).inhalt.solar);
    setzeZeit(START + 10 * MIN + 1000);
    assert.equal((await anzeige()).inhalt.solar, null);
  });

  test('nach dem Umschalten von Beispieldaten auf das Zusatzgerät erscheinen keine alten Beispielwerte', async () => {
    await setzeEinstellungen({ solarQuelle: 'beispiel' });
    await takt(attrappe([['kalender.invalid', () => ics([])], ['michelnews.ch', STARTSEITE]]));
    assert.equal((await anzeige()).inhalt.solar.beispiel, true);
    await setzeEinstellungen({ solarQuelle: 'empfang' });
    assert.equal((await anzeige()).inhalt.solar, null);
    await sende({ leistungKw: 12 });
    const s = (await anzeige()).inhalt.solar;
    assert.deepEqual([s.beispiel, s.leistungKw, s.jahrKwh], [false, 12, null]);
  });

  test('Beispieldaten sind als Beispiel markiert', async () => {
    await setzeEinstellungen({ solarQuelle: 'beispiel' });
    await takt(attrappe([['kalender.invalid', () => ics([])], ['michelnews.ch', STARTSEITE]]));
    const s = (await anzeige()).inhalt.solar;
    assert.equal(s.beispiel, true);
    assert.equal(typeof s.leistungKw, 'number');
  });
});

describe('Solarwerte von Fronius Solar.web', () => {
  const KENNUNG_WEB = '01234567-89ab-cdef-0123-456789abcdef';
  const LINK = `https://www.solarweb.com/PublicDisplay?token=${KENNUNG_WEB}`;
  let mitLink;
  beforeEach(async () => {
    mitLink = { ...env, SOLARWEB_LINK: LINK, KALENDER_URL: undefined };
    await setzeEinstellungen({ solarQuelle: 'solarweb' });
  });

  // Attrappe für Solar.web: merkt sich Adresse und Sprache jedes Abrufs
  function solarweb(teile = {}) {
    const antworten = {
      GetCompareDataForPublicDisplay: { IsOnline: true, AllOnline: true, P_PV: 18432, P_Grid: null, P_Load: null },
      GetPvSystemProductionsAndEarningsForPublicDisplay: { data: {
        Productions: { Total: '251.34', TotalUnit: 'MWh', Month: '742.30', MonthUnit: 'kWh', Year: '24.18', YearUnit: 'MWh', Today: '12.40', TodayUnit: 'kWh' },
        Earnings: { IsoCurrency: 'CHF', Total: '25,134.00', Month: '74.23', Year: '2,418.00', Today: '1.24' },
      } },
      GetWeatherWidgetDataForPublicDisplay: { data: { Current: { Temperature: { Value: 4.0, Unit: '°C' }, TextSummary: 'wolkig', Image: 'cloud_sun' }, Forecast: [] } },
      ...teile,
    };
    const aufrufe = [];
    const abruf = async (url, init = {}) => {
      const u = new URL(url);
      const name = u.pathname.split('/').pop();
      if (u.hostname !== 'www.solarweb.com') return new Response('nicht gefunden', { status: 404 });
      aufrufe.push({ name, sprache: init.headers && init.headers['Accept-Language'], kennung: init.headers && init.headers['User-Agent'], url: String(url) });
      const w = typeof antworten[name] === 'function' ? antworten[name]() : antworten[name];
      return w instanceof Response ? w.clone() : new Response(JSON.stringify(w), { status: 200 });
    };
    abruf.aufrufe = aufrufe;
    abruf.anzahl = (name) => aufrufe.filter((x) => x.name.includes(name)).length;
    return abruf;
  }
  const taktSolar = async (abruf, umgebung = mitLink) => taktgeber(umgebung, await wirksam(), jetzt(), { abruf, warte: async () => {} });
  const status = async (umgebung = mitLink) => (await rufe('/api/status', { kopf: { Cookie: await sitzung() }, umgebung })).inhalt;

  test('Leistung, Produktion, Verlauf und Wetter erscheinen in der Antwort für die Anzeige', async () => {
    const abruf = solarweb();
    await taktSolar(abruf);
    const s = (await anzeige(mitLink)).inhalt.solar;
    assert.deepEqual([s.leistungKw, s.heuteKwh, s.monatKwh, s.jahrKwh, s.gesamtKwh], [18.432, 12.4, 742.3, 24180, 251340]);
    assert.deepEqual(s.verlauf, [[START, 18.432]]); // die erste Messung des Tages
    assert.deepEqual(s.wetter, { grad: 4, art: 'leichtbewoelkt', text: 'wolkig' });
    assert.equal(s.beispiel, false);
    assert.equal(s.herkunft, 'Fronius Solar.web');
    assert.equal(abruf.aufrufe.length, 3);
    assert.equal(abruf.aufrufe.find((a) => a.name.includes('Productions')).sprache, 'en-US');
    assert.match(abruf.aufrufe.find((a) => a.name.includes('Weather')).sprache, /^de/);
  });

  test('der Link und der Ertrag in Franken verlassen den Server nie, die Kennung nennt keine Firma', async () => {
    const abruf = solarweb();
    await taktSolar(abruf);
    const alles = JSON.stringify((await anzeige(mitLink)).inhalt) + JSON.stringify(await status());
    assert.ok(!alles.includes(KENNUNG_WEB));
    assert.ok(!/25,134|2,418|74\.23|1\.24|CHF/.test(alles));
    const { results } = await env.DB.prepare('SELECT wert FROM zustand').all();
    assert.ok(!JSON.stringify(results).includes(KENNUNG_WEB)); // auch nicht in der Datenbank
    assert.ok(abruf.aufrufe.every((a) => !/wallimann/i.test(a.kennung)));
  });

  test('Takt: Leistung alle 3 Minuten, Produktion alle 15, Wetter jede Stunde', async () => {
    const abruf = solarweb();
    for (let min = 0; min <= 60; min++) { setzeZeit(START + min * MIN); await taktSolar(abruf); }
    assert.equal(abruf.anzahl('Compare'), 21);
    assert.equal(abruf.anzahl('Productions'), 5);
    assert.equal(abruf.anzahl('Weather'), 2);
  });

  test('der Verlauf entsteht aus den eigenen Messungen und bleibt am Abend stehen', async () => {
    let watt = 0;
    const abruf = solarweb({ GetCompareDataForPublicDisplay: () => (watt === null ? { IsOnline: false } : { IsOnline: true, P_PV: watt }) });
    const um = (stunde, minute) => Date.UTC(2026, 10, 25, stunde - 1, minute);
    for (let min = 0; min < 30; min++) { watt = min * 100; setzeZeit(um(12, min)); await taktSolar(abruf); }
    // Gemessen wird alle 3 Minuten. Je 10 Minuten steht ein Punkt mit dem Mittelwert da.
    const kurve = [[um(12, 0) + 4.5 * MIN, 0.45], [um(12, 15), 1.5], [um(12, 24), 2.4]];
    assert.deepEqual((await anzeige(mitLink)).inhalt.solar.verlauf, kurve);
    watt = null; // nach Sonnenuntergang ist die Anlage offline
    for (const [stunde, minute] of [[17, 0], [18, 30], [18, 57]]) { setzeZeit(um(stunde, minute)); await taktSolar(abruf); }
    const s = (await anzeige(mitLink)).inhalt.solar;
    assert.equal(s.leistungKw, null);
    assert.deepEqual(s.verlauf, kurve);
  });

  test('nur eigene Messungen (drei Werte je Punkt) erscheinen im Verlauf', async () => {
    await taktSolar(solarweb());
    const { solar } = await speicher.ladeZustand(env.DB);
    solar.verlauf.punkte.unshift([START - 60 * MIN, 9.9]); // in dieser Form kam früher die Kurve von Fronius
    await speicher.setzeZustand(env.DB, { solar });
    assert.deepEqual((await anzeige(mitLink)).inhalt.solar.verlauf, [[START, 18.432]]);
  });

  test('«Heute» folgt den eigenen Messungen, bis Fronius aufgeholt hat, und springt nicht zurück', async () => {
    const um = (stunde, minute) => Date.UTC(2026, 10, 25, stunde - 1, minute);
    let heute = '0.30';
    let watt = 5000;
    const abruf = solarweb({
      GetCompareDataForPublicDisplay: () => (watt === null ? { IsOnline: false } : { IsOnline: true, P_PV: watt }),
      GetPvSystemProductionsAndEarningsForPublicDisplay: () => ({ data: { Productions: { Today: heute, TodayUnit: 'kWh', Month: '500.30', MonthUnit: 'kWh', Year: '24.18', YearUnit: 'MWh', Total: '251.34', TotalUnit: 'MWh' } } }),
    });
    const ertrag = async () => { const s = (await anzeige(mitLink)).inhalt.solar; return [s.heuteKwh, s.monatKwh, s.jahrKwh, s.gesamtKwh]; };
    // Knapp 2 Stunden lang 5 kW, Fronius meldet erst 0.3 kWh. Vor der ersten Messung wird nichts angenommen.
    for (let t = um(9, 0); t <= um(11, 0); t += 3 * MIN) { setzeZeit(t); await taktSolar(abruf); }
    assert.deepEqual(await ertrag(), [9.6, 509.6, 24189.3, 251349.3]);
    heute = '12.00'; setzeZeit(um(11, 15)); await taktSolar(abruf); // Fronius weiss mehr als wir, zum Beispiel nach einer Lücke
    assert.deepEqual(await ertrag(), [12, 500.3, 24180, 251340]);
    watt = null; heute = '8.00'; setzeZeit(um(17, 30)); await taktSolar(abruf); // Sonne weg, Fronius noch nicht so weit
    assert.deepEqual((await ertrag()).slice(0, 2), [10.9, 503.2]);
    heute = '10.50'; setzeZeit(um(17, 45)); await taktSolar(abruf); // fast aufgeholt: kein Schritt zurück
    assert.deepEqual((await ertrag()).slice(0, 2), [10.9, 500.7]);
    heute = '11.00'; setzeZeit(um(18, 0)); await taktSolar(abruf); // jetzt zählt die Zahl von Fronius
    assert.deepEqual((await ertrag()).slice(0, 2), [11, 500.3]);
  });

  test('eigener Ertrag: Fläche unter der Kurve ab Sonnenaufgang, über Lücken wird nichts angenommen', () => {
    const auf = START;
    const bei = (min, kw) => [auf + min * MIN, kw];
    assert.equal(eigenerErtrag([], auf), 0);
    assert.equal(eigenerErtrag([bei(10, 6), bei(40, 6)], auf), 3.5);               // 0.5 im Anstieg, dann 3
    assert.equal(eigenerErtrag([bei(10, 6), bei(70, 6), bei(100, 6)], auf), 3.5);  // 60 Minuten Lücke zählen nicht
    assert.equal(eigenerErtrag([bei(-10, 0), bei(20, 6), bei(50, 6)], auf), 4);    // vor Sonnenaufgang zählt nichts
    assert.equal(eigenerErtrag([bei(120, 6)], auf), 0);                            // eine Messung allein
  });

  test('ausserhalb der Betriebszeit gibt es keine Abrufe, 2 Stunden vorher beginnen sie', async () => {
    const abruf = solarweb();
    const um = async (tag, stunde, minute) => { setzeZeit(Date.UTC(2026, 10, tag, stunde - 1, minute)); await taktSolar(abruf); return abruf.aufrufe.length; };
    assert.equal(await um(26, 3, 0), 0);
    assert.equal(await um(26, 4, 59), 0);
    assert.equal(await um(26, 5, 0), 3);
    assert.equal(await um(26, 19, 0), 3);  // Betriebsschluss
    assert.equal(await um(28, 12, 0), 3);  // Samstag
  });

  test('ist die Quelle nicht Solar.web, wird nichts geholt', async () => {
    await setzeEinstellungen({ solarQuelle: 'aus' });
    const abruf = solarweb();
    await taktSolar(abruf);
    assert.equal(abruf.aufrufe.length, 0);
    assert.equal((await anzeige(mitLink)).inhalt.solar, null);
  });

  test('nachts ist die Anlage offline: keine Leistung, die Produktion bleibt, kein Hinweis auf einen Fehler', async () => {
    setzeZeit(Date.UTC(2026, 10, 25, 6, 5)); // 07:05, vor Sonnenaufgang
    await taktSolar(solarweb({ GetCompareDataForPublicDisplay: { IsOnline: false } }));
    const s = (await anzeige(mitLink)).inhalt.solar;
    assert.equal(s.leistungKw, null);
    assert.equal(s.gesamtKwh, 251340);
    assert.deepEqual(s.verlauf, []);
    assert.ok(s.sonne.auf > jetzt());
    assert.ok(!(await status()).hinweise.some((h) => /Solar/.test(h)));
  });

  test('Produktion von gestern Abend erscheint am Morgen nicht als «Heute»', async () => {
    setzeZeit(Date.UTC(2026, 10, 25, 17, 55)); // 18:55
    await taktSolar(solarweb());
    assert.equal((await anzeige(mitLink)).inhalt.solar.heuteKwh, 12.4);
    setzeZeit(Date.UTC(2026, 10, 26, 6, 0)); // nächster Morgen, 07:00: nur die Leistung kommt durch
    await taktSolar(solarweb({ GetPvSystemProductionsAndEarningsForPublicDisplay: new Response('weg', { status: 500 }) }));
    const s = (await anzeige(mitLink)).inhalt.solar;
    assert.deepEqual([s.leistungKw, s.heuteKwh, s.jahrKwh], [18.432, null, null]);
    assert.deepEqual(s.verlauf, [[jetzt(), 18.432]]); // auch der Verlauf beginnt neu
  });

  test('abgelaufener Link: die Statusseite sagt es, nach 10 Minuten entfällt die Solar-Seite, News laufen weiter', async () => {
    await taktSolar(solarweb());
    const zu = solarweb(Object.fromEntries(['GetCompareDataForPublicDisplay', 'GetPvSystemProductionsAndEarningsForPublicDisplay', 'GetWeatherWidgetDataForPublicDisplay']
      .map((n) => [n, new Response('<html>403</html>', { status: 403 })])));
    setzeZeit(START + 3 * MIN); await taktSolar(zu);
    assert.ok((await anzeige(mitLink)).inhalt.solar); // die letzten Werte sind noch frisch genug
    assert.ok((await status()).hinweise.some((h) => h.includes('ungültig oder abgelaufen')));
    setzeZeit(START + 11 * MIN); await taktSolar(zu);
    assert.equal((await anzeige(mitLink)).inhalt.solar, null);
    // Erholt sich Solar.web, ist alles wieder da und der Hinweis weg
    setzeZeit(START + 16 * MIN); await taktSolar(solarweb());
    assert.equal((await anzeige(mitLink)).inhalt.solar.leistungKw, 18.432);
    assert.ok(!(await status()).hinweise.some((h) => h.startsWith('Solar:')));
  });

  test('ein gestörter Teil bleibt auf der Statusseite stehen, auch wenn die anderen Teile laufen', async () => {
    const ohneWetter = solarweb({ GetWeatherWidgetDataForPublicDisplay: new Response('', { status: 502 }) });
    const gestoert = async () => (await status()).hinweise.some((h) => h.includes('Fehler 502'));
    await taktSolar(solarweb());
    setzeZeit(START + 58 * MIN); await taktSolar(solarweb());
    setzeZeit(START + 60 * MIN); await taktSolar(ohneWetter); // nur das Wetter ist fällig und fällt aus
    assert.equal(await gestoert(), true);
    setzeZeit(START + 61 * MIN); await taktSolar(ohneWetter); // nur die Leistung ist fällig, sie kommt durch
    assert.equal(await gestoert(), true);
    setzeZeit(START + 63 * MIN); await taktSolar(solarweb()); // das Wetter ist wieder da
    assert.equal(await gestoert(), false);
  });

  test('Wartungsseite statt Daten, geänderter Aufbau oder Ausfall: verständlicher Hinweis, kein Absturz, höchstens ein Versuch in 3 Minuten', async () => {
    const faelle = [
      [new Response('<html>Wartung</html>', { status: 200 }), /gewartet/],
      [{ Online: true }, /unbekannten Form/],
      [new Response('', { status: 502 }), /Fehler 502/],
      [() => { throw new TypeError(`fetch failed ${LINK}`); }, /Abruf fehlgeschlagen/],
    ];
    let zeit = START;
    for (const [wert, muster] of faelle) {
      await speicher.setzeZustand(env.DB, { solar: null });
      const abruf = solarweb({ GetCompareDataForPublicDisplay: wert });
      setzeZeit(zeit); await taktSolar(abruf);
      setzeZeit(zeit + 1 * MIN); await taktSolar(abruf);
      assert.equal(abruf.anzahl('Compare'), 1);
      const s = await status();
      assert.ok(s.hinweise.some((h) => h.startsWith('Solar: ') && muster.test(h)), s.hinweise.join(' | '));
      assert.ok(!JSON.stringify(s).includes(KENNUNG_WEB));
      assert.equal((await anzeige(mitLink)).inhalt.solar, null);
      zeit += 30 * MIN;
    }
  });

  test('fehlt der Link oder ist er falsch, weist die Statusseite darauf hin und es gibt keinen Abruf', async () => {
    const abruf = solarweb();
    await taktSolar(abruf, { ...mitLink, SOLARWEB_LINK: undefined });
    assert.ok((await status({ ...mitLink, SOLARWEB_LINK: undefined })).hinweise.some((h) => h.includes('noch nicht eingetragen')));
    const falsch = { ...mitLink, SOLARWEB_LINK: `https://www.solarweb.com/Home/GuestLogOn?pvSystemId=${KENNUNG_WEB}` };
    await taktSolar(abruf, falsch);
    const s = await status(falsch);
    assert.ok(s.hinweise.some((h) => h.includes('kein Präsentations-Link')));
    assert.ok(!JSON.stringify(s).includes(KENNUNG_WEB));
    assert.equal(abruf.aufrufe.length, 0);
  });

  test('die externe Anzeige bekommt keine Solarwerte', async () => {
    const EXTERN = 'extern-schluessel-nur-fuer-tests-123';
    await taktSolar(solarweb());
    const r = await rufe('/api/anzeige', { kopf: { 'X-Anzeige-Schluessel': EXTERN }, umgebung: { ...mitLink, ANZEIGE_SCHLUESSEL_EXTERN: EXTERN } });
    assert.equal(r.status, 200);
    assert.equal(r.inhalt.solar, null);
  });

  test('Werte einer anderen Quelle gelten nach dem Umschalten nicht', async () => {
    await speicher.setzeZustand(env.DB, { solar: { zeit: START, leistungKw: 5, quelle: 'empfang' } });
    assert.equal((await anzeige(mitLink)).inhalt.solar, null);
    await taktSolar(solarweb());
    assert.equal((await anzeige(mitLink)).inhalt.solar.leistungKw, 18.432);
    await setzeEinstellungen({ solarQuelle: 'empfang' });
    assert.equal((await anzeige(mitLink)).inhalt.solar, null);
  });

  test('die Einstellung «solarweb» wird angenommen, der Standard ist: Solar nach jedem vierten Artikel', () => {
    assert.equal(pruefeEinstellungen({ solarQuelle: 'solarweb' }).solarQuelle, 'solarweb');
    assert.equal(pruefeEinstellungen({}).solarNachArtikeln, 4);
    assert.equal(pruefeEinstellungen({}).solarQuelle, 'aus');
  });
});

describe('Lebenszeichen der Anzeige und Warnung', () => {
  test('die Statusseite zeigt, wann die Anzeige zuletzt Daten geholt hat', async () => {
    await anzeige();
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.equal(s.anzeige.zuletzt.zeit, START);
    assert.equal(s.anzeige.zuletzt.text, '25.11.2026, 09:00');
  });

  test('Anzeige holt während der Betriebszeit über eine Stunde keine Daten: Störung und E-Mail', async () => {
    await anzeige(); // Lebenszeichen um 09:00
    const e = await wirksam();
    const zustand = await speicher.ladeZustand(env.DB);
    assert.deepEqual(pruefeAlarme({ jetzt: START + 59 * MIN, e, zustand }), {});
    const spaeter = pruefeAlarme({ jetzt: START + 61 * MIN, e, zustand });
    assert.match(spaeter.anzeige, /seit über einer Stunde/);
    const gesendet = [];
    setzeZeit(START + 61 * MIN);
    await alarmeVerarbeiten(env, env.DB, e, zustand, jetzt(), async (a, b, betreff) => { gesendet.push(betreff); return { gesendet: true }; });
    assert.equal(gesendet.length, 1);
    const cookie = await sitzung();
    const s = (await rufe('/api/status', { kopf: { Cookie: cookie } })).inhalt;
    assert.ok(s.hinweise.some((h) => h.startsWith('Störung') && h.includes('Anzeige')));
  });

  test('ausserhalb der Betriebszeiten gibt es keine Warnung zur Anzeige', async () => {
    await anzeige(); // Lebenszeichen am Mittwoch um 09:00
    const e = await wirksam();
    const zustand = await speicher.ladeZustand(env.DB);
    const mittwochAbend = Date.UTC(2026, 10, 25, 19, 0, 0); // 20:00 Zürcher Zeit
    const donnerstagFrueh = Date.UTC(2026, 10, 26, 6, 15, 0); // 07:15: Betrieb läuft erst seit 15 Minuten
    const donnerstagSpaeter = Date.UTC(2026, 10, 26, 7, 15, 0); // 08:15
    assert.deepEqual(pruefeAlarme({ jetzt: mittwochAbend, e, zustand }), {});
    assert.deepEqual(pruefeAlarme({ jetzt: donnerstagFrueh, e, zustand }), {});
    assert.ok(pruefeAlarme({ jetzt: donnerstagSpaeter, e, zustand }).anzeige);
  });
});

describe('Zeit für die Anzeige', () => {
  test('Winterzeit ohne nahe Umstellung', () => {
    assert.deepEqual(zoneInfo(START), { versatzMin: 60, wechsel: null });
  });

  test('die nächste Zeitumstellung wird mitgeliefert (28.03.2027, 02:00 wird 03:00)', () => {
    const z = zoneInfo(Date.UTC(2027, 2, 25, 12, 0, 0));
    assert.equal(z.versatzMin, 60);
    assert.deepEqual(z.wechsel, { zeit: Date.UTC(2027, 2, 28, 1, 0, 0), versatzMin: 120 });
  });

  test('Umstellung im Herbst (25.10.2026, 03:00 wird 02:00)', () => {
    const z = zoneInfo(Date.UTC(2026, 9, 24, 12, 0, 0));
    assert.equal(z.versatzMin, 120);
    assert.deepEqual(z.wechsel, { zeit: Date.UTC(2026, 9, 25, 1, 0, 0), versatzMin: 60 });
  });
});

describe('Testversion mit Beispieldaten', () => {
  test('liefert ohne Abrufe ins Internet Begrüssung, News und Solar', async () => {
    const beispiel = { ...env, BEISPIELDATEN: '1', KALENDER_URL: undefined };
    setzeZeit(Math.floor(START / (20 * MIN)) * 20 * MIN + 3 * MIN); // im Begrüssungsfenster des Beispiels
    const r = (await anzeige(beispiel)).inhalt;
    assert.deepEqual(r.begruessungen.map((b) => b.firma).sort(), ['Beispiel Handwerk GmbH', 'Muster Verpackungen AG']);
    assert.equal(r.news.length, 5);
    assert.equal(r.solar.beispiel, true);
  });
});
