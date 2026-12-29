// Bereitet das Einspielen eines geprüften Stands über den Cloudflare-Konnektor von Claude vor.
// Nur für den Übergang, bis GitHub und Cloudflare verbunden sind («Workers Builds»). Dieses Skript lädt nichts hoch.
//
// Ablauf:
//   1. Alle Tests laufen lassen und die Änderung auf GitHub sichern. Eingespielt wird nur, was dort liegt.
//   2. node werkzeuge/einspielen.mjs <Ordner>    schreibt alles.js und schritt2.js für den neusten Commit
//   3. Die angezeigte Adresse im Hintergrund alle paar Sekunden abrufen, bis alle Dateien mit ihrer Länge dastehen.
//      Sie ist jedes Mal zufällig, damit niemand sonst das Laden auslösen kann.
//   4. Gleichzeitig alles.js im Konnektor ausführen (Werkzeug «execute», Konto von Alexander): ein Aufruf, eine Freigabe.
//      Schritt 1 lässt die Website unverändert laufen und lädt den neuen Code. Schritt 2 vergleicht die Prüfsumme
//      und schaltet erst dann um. Hat das Laden zu lange gedauert: schritt2.js allein ausführen.
//   5. Nach einer Minute von aussen kontrollieren: Seiten erreichbar, ohne Schlüssel 401, Dateien gleich wie auf GitHub.
//
// Geheimnisse bleiben bei Cloudflare stehen (keep_bindings) und kommen hier nie vor.

import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

/* global cloudflare, accountId */

// ---------- Diese drei Funktionen laufen im Konnektor, nicht hier ----------

// Schritt 1: Die laufende Fassung bleibt, dazu kommt ein kleiner Zusatz. Er kopiert den neuen Code von GitHub in den Speicher.
async function schritt1({ stand, dateien, speicher, datenbank, datum, weg }) {
  const skript = `/accounts/${accountId}/workers/scripts/empfang`;
  const roh = await cloudflare.request({ method: 'GET', path: skript + '/content/v2' });
  const grenze = roh.slice(2, roh.indexOf('\r\n'));
  const laufend = await new Response(roh, { headers: { 'Content-Type': 'multipart/form-data; boundary=' + grenze } }).formData();
  const einst = await cloudflare.request({ method: 'GET', path: skript + '/settings' });
  const bisher = einst.result.bindings.find((b) => b.name === 'STAND');
  if (!laufend.get('einstieg-uebergang.js') || !bisher) return { bereit: false, grund: 'Die laufende Fassung ist unvollständig.' };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify({
    main_module: 'lader.js', compatibility_date: datum, observability: { enabled: false }, keep_bindings: ['secret_text'],
    bindings: [
      { type: 'd1', name: 'DB', id: datenbank },
      { type: 'kv_namespace', name: 'BILDER', namespace_id: speicher },
      { type: 'version_metadata', name: 'VERSION' },
      { type: 'plain_text', name: 'STAND', text: bisher.text },
    ],
  })], { type: 'application/json' }));
  const js = { type: 'application/javascript+module' };
  let module = 0;
  for (const [name, wert] of laufend.entries()) {
    if (name === 'lader.js') continue;
    form.append(name, new Blob([typeof wert === 'string' ? wert : await wert.text()], js), name);
    module++;
  }
  form.append('lader.js', new Blob([`import app from './einstieg-uebergang.js';
export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname !== '${weg}') return app.fetch(request, env, ctx);
    const aus = {};
    for (const d of ${JSON.stringify(dateien)}) {
      const r = await fetch('https://raw.githubusercontent.com/Noruschen/Wallimann-Empfang/${stand}/src/' + d);
      if (!r.ok) { aus[d] = 'FEHLER ' + r.status; continue; }
      const t = await r.text();
      await env.BILDER.put('quelle/${stand}/' + d, t, { expirationTtl: 3600 });
      aus[d] = t.length;
    }
    return new Response(JSON.stringify(aus), { headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store', 'Content-Type': 'application/json' } });
  },
  scheduled(ereignis, env, ctx) { return app.scheduled(ereignis, env, ctx); },
};
`], js), 'lader.js');
  const auf = await cloudflare.request({ method: 'PUT', path: skript, body: form });
  return { bereit: auf.success, module, bisher: bisher.text, zeit: auf.result && auf.result.modified_on };
}

// Schritt 2: liest den Code aus dem Speicher, vergleicht die Prüfsumme und schaltet um.
async function schritt2({ stand, dateien, pruefsumme, speicher, datenbank, datum }) {
  const skript = `/accounts/${accountId}/workers/scripts/empfang`;
  const summe = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify({
    main_module: 'einstieg-uebergang.js', compatibility_date: datum, observability: { enabled: false }, keep_bindings: ['secret_text'],
    bindings: [
      { type: 'd1', name: 'DB', id: datenbank },
      { type: 'kv_namespace', name: 'BILDER', namespace_id: speicher },
      { type: 'version_metadata', name: 'VERSION' },
      { type: 'plain_text', name: 'STAND', text: stand },
    ],
  })], { type: 'application/json' }));
  let summen = '';
  for (const name of dateien) {
    const inhalt = await cloudflare.request({ method: 'GET', path: `/accounts/${accountId}/storage/kv/namespaces/${speicher}/values/${encodeURIComponent('quelle/' + stand + '/' + name)}` });
    if (typeof inhalt !== 'string') return { eingespielt: false, grund: name + ' ist kein Text.' };
    form.append(name, new Blob([inhalt], { type: 'application/javascript+module' }), name);
    summen += await summe(inhalt);
  }
  if (await summe(summen) !== pruefsumme) return { eingespielt: false, grund: 'Die Prüfsumme weicht ab. Die bisherige Fassung läuft weiter.' };
  const auf = await cloudflare.request({ method: 'PUT', path: skript, body: form });
  // Nur zur Kontrolle. Klappt diese Abfrage nicht, ist die neue Fassung trotzdem eingespielt.
  const einst = await cloudflare.request({ method: 'GET', path: skript + '/settings' }).catch(() => null);
  return { eingespielt: auf.success, stand, zeit: auf.result && auf.result.modified_on, bindungen: einst ? einst.result.bindings.map((b) => b.type + ':' + b.name) : 'nicht abgefragt' };
}

// Beide Schritte in einem Aufruf. Dazwischen bleibt Zeit, bis der Code im Speicher angekommen ist.
async function alles(angaben) {
  const eins = await schritt1(angaben);
  if (!eins.bereit) return eins;
  let zwei = null;
  for (const sekunden of [20, 10, 10, 10]) {
    await new Promise((weiter) => { setTimeout(weiter, sekunden * 1000); });
    zwei = await schritt2(angaben).catch((e) => ({ eingespielt: false, grund: String(e.message).slice(0, 200) }));
    if (zwei.eingespielt) break;
  }
  return { ...eins, ...zwei };
}

// ---------- Ab hier läuft es auf diesem Rechner ----------

const ordner = process.argv[2];
if (!ordner) { console.log('Aufruf: node werkzeuge/einspielen.mjs <Ordner für die zwei Dateien> [Commit]'); process.exit(1); }
const git = (...angaben) => execFileSync('git', angaben, { encoding: 'utf8', maxBuffer: 1e8 });
const summe = (t) => createHash('sha256').update(t).digest('hex');
const stand = git('rev-parse', process.argv[3] || 'HEAD').trim();
if (!git('branch', '-r', '--contains', stand).trim()) { console.log('Dieser Stand liegt noch nicht auf GitHub. Zuerst «git push».'); process.exit(1); }
const dateien = git('ls-tree', '-r', '--name-only', stand, 'src').trim().split('\n').map((d) => d.slice('src/'.length));
const einstellungen = git('show', stand + ':wrangler.jsonc');
const aus = (muster) => { const m = muster.exec(einstellungen); if (!m) throw new Error('Nicht gefunden in wrangler.jsonc: ' + muster); return m[1]; };
const angaben = {
  stand, dateien,
  weg: '/__laden-' + randomBytes(12).toString('hex'),
  pruefsumme: summe(dateien.map((d) => summe(git('show', `${stand}:src/${d}`))).join('')),
  datenbank: aus(/"database_id":\s*"([0-9a-f-]{36})"/),
  speicher: aus(/"kv_namespaces"[\s\S]*?"id":\s*"([0-9a-f]{32})"/),
  datum: aus(/"compatibility_date":\s*"(\d{4}-\d{2}-\d{2})"/),
};
for (const start of [alles, schritt2]) {
  const teile = start === alles ? [schritt1, schritt2, alles] : [schritt2];
  writeFileSync(join(ordner, start.name + '.js'), `async () => {\n${teile.map(String).join('\n')}\nreturn ${start.name}(${JSON.stringify(angaben)});\n}\n`);
}
console.log(`Stand ${stand}\n${dateien.length} Dateien, Prüfsumme ${angaben.pruefsumme}\nGeschrieben: ${join(ordner, 'alles.js')} und schritt2.js\nLaden: https://empfang.wallimann.workers.dev${angaben.weg}`);
