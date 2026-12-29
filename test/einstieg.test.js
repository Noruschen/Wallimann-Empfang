// Tests für den Übergangs-Einstieg (src/einstieg-uebergang.js) und für die Kopfzeilen der Website.

import { test, describe, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import einstieg from '../src/einstieg-uebergang.js';

const lies = (pfad) => readFileSync(new URL('../' + pfad, import.meta.url), 'utf8');
const hole = (pfad, stand = 'a'.repeat(40)) => einstieg.fetch(new Request('https://empfang.test' + pfad), { STAND: stand }, { waitUntil() {} });
const quelle = (status, inhalt = 'Inhalt') => mock.method(globalThis, 'fetch', async () => new Response(inhalt, { status }));

afterEach(() => mock.restoreAll());

describe('Übergangs-Einstieg', () => {
  test('das Notfall-Skript der Anzeige ist in beiden Kopfzeilen mit seiner Prüfsumme erlaubt', async () => {
    const skripte = [...lies('public/anzeige/index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.equal(skripte.length, 1);
    const summe = `'sha256-${createHash('sha256').update(skripte[0][1]).digest('base64')}'`;
    const inDatei = /Content-Security-Policy: (.+)/.exec(lies('public/_headers'))[1];
    assert.ok(inDatei.includes(`script-src 'self' ${summe};`), summe);
    quelle(200);
    assert.equal((await hole('/anzeige/')).headers.get('Content-Security-Policy'), inDatei);
  });

  test('liefert Dateien vom festen Stand auf GitHub aus', async () => {
    const f = quelle(200, 'var a;');
    const antwort = await hole('/anzeige/anzeige.js');
    assert.equal(antwort.status, 200);
    assert.equal(await antwort.text(), 'var a;');
    assert.match(antwort.headers.get('Content-Type'), /javascript/);
    assert.equal(f.mock.calls[0].arguments[0], `https://raw.githubusercontent.com/Noruschen/Wallimann-Empfang/${'a'.repeat(40)}/public/anzeige/anzeige.js`);
  });

  test('ein kurzer Aussetzer bei GitHub fällt nicht auf, und Fehler bleiben nie im Zwischenspeicher', async () => {
    let mal = 0;
    const f = mock.method(globalThis, 'fetch', async () => new Response('var a;', { status: ++mal === 1 ? 429 : 200 }));
    const antwort = await hole('/anzeige/anzeige.js');
    assert.deepEqual([antwort.status, await antwort.text(), f.mock.callCount()], [200, 'var a;', 2]);
    assert.deepEqual(f.mock.calls[0].arguments[1].cf, { cacheEverything: true, cacheTtlByStatus: { '200-299': 86400, '300-599': -1 } });
    mal = 1;
    mock.method(globalThis, 'fetch', async () => { if (++mal === 2) throw new Error('keine Verbindung'); return new Response('var b;'); });
    assert.equal(await (await hole('/anzeige/anzeige.js')).text(), 'var b;');
  });

  test('bei einer Störung versucht es der Browser nach 30 Sekunden von selbst wieder, aber nur bei Seiten', async () => {
    quelle(502);
    const seite = await hole('/anzeige/');
    assert.deepEqual([seite.status, seite.headers.get('Refresh')], [503, '30']);
    const skript = await hole('/anzeige/anzeige.js');
    assert.deepEqual([skript.status, skript.headers.get('Refresh')], [503, null]);
  });

  test('ohne gültigen Stand und für unbekannte Dateien gibt es nichts', async () => {
    const f = quelle(200);
    assert.equal((await hole('/anzeige/', 'main')).status, 503);
    assert.equal((await hole('/wrangler.jsonc')).status, 404);
    assert.equal((await hole('/anzeige/../src/worker.js')).status, 404);
    assert.equal(f.mock.callCount(), 0);
  });
});
