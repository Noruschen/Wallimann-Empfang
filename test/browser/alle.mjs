// Startet alle Browser-Prüfungen gleichzeitig und fasst das Ergebnis zusammen.
// Vorher muss «npm start» in einem zweiten Fenster laufen.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dateien = ['anzeige.mjs', 'inhalte.mjs', 'solar.mjs', 'gestaltung.mjs', 'stoerung.mjs'];

const laeufe = dateien.map((name) => new Promise((fertig) => {
  const p = spawn(process.execPath, [fileURLToPath(new URL(name, import.meta.url))]);
  let ausgabe = '';
  p.stdout.on('data', (d) => { ausgabe += d; });
  p.stderr.on('data', (d) => { ausgabe += d; });
  p.on('close', (code) => fertig({ name, code, ausgabe }));
}));

let schlecht = 0;
for (const { name, code, ausgabe } of await Promise.all(laeufe)) {
  console.log(`===== ${name}\n${ausgabe.trim()}\n`);
  if (code !== 0) schlecht++;
}
console.log(schlecht ? `${schlecht} von ${dateien.length} Dateien mit Fehlern` : 'Alle Browser-Prüfungen in Ordnung');
process.exit(schlecht ? 1 : 0);
