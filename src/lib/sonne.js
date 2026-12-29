// Sonnenaufgang und Sonnenuntergang für die Solar-Seite.
// Reine Rechnung ohne Abruf (Sonnenaufgangsgleichung, auf rund zwei Minuten genau).
// Hügel und Häuser am Horizont sind nicht berücksichtigt.

const GRAD = Math.PI / 180;
const TAG_MS = 86_400_000;
const EPOCHE_MS = Date.UTC(2000, 0, 1, 12); // Bezugspunkt der Gleichung: 01.01.2000, 12:00

// Aargauerstrasse, Beromünster
export const BEROMUENSTER = Object.freeze({ breite: 47.21, laenge: 8.19 });

// Liefert { auf, unter } in Millisekunden für den Kalendertag (jahr, monat 1 bis 12, tag).
export function sonnenzeiten({ jahr, monat, tag }, ort = BEROMUENSTER) {
  const n = Math.round((Date.UTC(jahr, monat - 1, tag, 12) - EPOCHE_MS) / TAG_MS);
  const mittag = n - ort.laenge / 360;                       // mittlerer Sonnenmittag in Tagen
  const anomalie = (357.5291 + 0.98560028 * mittag) * GRAD;
  const mitte = 1.9148 * Math.sin(anomalie) + 0.02 * Math.sin(2 * anomalie) + 0.0003 * Math.sin(3 * anomalie);
  const laenge = anomalie + (mitte + 180 + 102.9372) * GRAD; // Stellung der Erde auf ihrer Bahn
  const hoechststand = mittag + 0.0053 * Math.sin(anomalie) - 0.0069 * Math.sin(2 * laenge);
  const neigung = Math.asin(Math.sin(laenge) * Math.sin(23.4397 * GRAD));
  const breite = ort.breite * GRAD;
  // -0.833 Grad: Lichtbrechung der Luft und halber Durchmesser der Sonne
  const cos = (Math.sin(-0.833 * GRAD) - Math.sin(breite) * Math.sin(neigung)) / (Math.cos(breite) * Math.cos(neigung));
  const halberTag = Math.acos(Math.min(1, Math.max(-1, cos))) / (2 * Math.PI);
  return {
    auf: Math.round(EPOCHE_MS + (hoechststand - halberTag) * TAG_MS),
    unter: Math.round(EPOCHE_MS + (hoechststand + halberTag) * TAG_MS),
  };
}
