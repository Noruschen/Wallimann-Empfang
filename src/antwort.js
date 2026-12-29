// Baut die Antwort, die sich die Anzeige jede Minute holt.
// Reine Rechenfunktionen ohne Datenbank, damit sie sich gut testen lassen.

import { zuerichTeile } from './lib/zeit.js';
import { sonnenzeiten } from './lib/sonne.js';

export const SOLAR_MAX_ALTER_MS = 10 * 60 * 1000;
const SOLAR_PRODUKTION_MAX_ALTER_MS = 2 * 60 * 60 * 1000; // Fronius selbst führt diese Zahlen nur etwa stündlich nach
const WETTER_MAX_ALTER_MS = 3 * 60 * 60 * 1000;
const MESSLUECKE_MS = 40 * 60 * 1000; // so lange ohne Messung: Die Kurve bleibt offen, und es zählt kein Ertrag
export const KALENDER_MAX_ALTER_MS = 15 * 60 * 1000;

// Versatz der Zürcher Zeit zu UTC in Minuten (Winter 60, Sommer 120)
export function versatzMin(ms) {
  const t = zuerichTeile(new Date(ms));
  const alsUtc = Date.UTC(t.jahr, t.monat - 1, t.tag, t.stunde, t.minute, t.sekunde);
  return Math.round((alsUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

// Zeitzonen-Angaben für die Anzeige: aktueller Versatz und die nächste Zeitumstellung
// innerhalb der kommenden 8 Tage. So stimmt die Uhr auch, wenn das Internet ausfällt.
export function zoneInfo(jetzt) {
  const jetztVersatz = versatzMin(jetzt);
  const spaeter = jetzt + 8 * 24 * 60 * 60 * 1000;
  const spaeterVersatz = versatzMin(spaeter);
  if (spaeterVersatz === jetztVersatz) return { versatzMin: jetztVersatz, wechsel: null };
  let unten = jetzt;
  let oben = spaeter;
  // Auf die Sekunde genau eingrenzen: «unten» liegt vor der Umstellung, «oben» danach
  unten = Math.floor(unten / 1000);
  oben = Math.ceil(oben / 1000);
  while (oben - unten > 1) {
    const mitte = Math.floor((unten + oben) / 2);
    if (versatzMin(mitte * 1000) === jetztVersatz) unten = mitte; else oben = mitte;
  }
  return { versatzMin: jetztVersatz, wechsel: { zeit: oben * 1000, versatzMin: spaeterVersatz } };
}

function datumSchweiz(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null;
}

function kurzKennung(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// Begrüssungen, die jetzt laufen oder in den nächsten 3 Minuten beginnen.
// Mehr wird nicht herausgegeben: Die Anzeige erfährt einen Namen erst kurz vor der Begrüssung.
export function begruessungenFuerAnzeige(besuche, jetzt, e) {
  const aus = [];
  for (const b of besuche) {
    const von = b.start - e.vorlaufMin * 60000;
    const bis = b.start + e.nachlaufMin * 60000;
    if (bis > jetzt && von <= jetzt + 3 * 60000) {
      aus.push({ von, bis, firma: b.firma, name: b.name ?? null });
    }
  }
  return aus;
}

const zahlOderNull = (w) => (typeof w === 'number' && Number.isFinite(w) ? w : null);

// Ertrag des Tages aus den eigenen Messungen: die Fläche unter der Kurve seit Sonnenaufgang, in kWh.
export function eigenerErtrag(punkte, sonnenaufgang) {
  let summe = 0;
  let [zeit, kw] = [sonnenaufgang, 0];
  for (const [ms, leistung] of punkte) {
    const bis = Math.max(ms, sonnenaufgang); // vorher scheint keine Sonne
    const dauer = bis - zeit;
    if (dauer > 0 && dauer <= MESSLUECKE_MS) summe += (dauer / 3600000) * ((kw + leistung) / 2);
    [zeit, kw] = [bis, leistung];
  }
  return Math.round(summe * 10) / 10;
}

// Fronius trägt den Ertrag erst 40 bis 100 Minuten später nach (gemessen am 29.12.2026). Bis dahin gilt, was die
// eigenen Messungen ergeben, sonst stünde am Morgen «Heute 0.3 kWh» neben einer Kurve über zwei Stunden.
// Es gilt immer der höhere Wert: So springt «Heute» nicht zurück, und nach einer Messlücke zählt die Zahl von Fronius.
function ertraege(p, punkte, sonnenaufgang) {
  const aus = { heuteKwh: p.heuteKwh, monatKwh: p.monatKwh, jahrKwh: p.jahrKwh, gesamtKwh: p.gesamtKwh };
  const mehr = typeof p.heuteKwh === 'number' ? eigenerErtrag(punkte, sonnenaufgang) - p.heuteKwh : 0;
  if (mehr <= 0) return aus;
  // Was heute noch fehlt, fehlt bei Fronius auch im Monat, im Jahr und im Ganzen
  for (const feld of Object.keys(aus)) if (typeof aus[feld] === 'number') aus[feld] = Math.round((aus[feld] + mehr) * 1000) / 1000;
  return aus;
}

// Werte von Fronius Solar.web: jeder Teil (Leistung, Produktion, Verlauf, Wetter) hat sein eigenes Alter.
function solarwebWerte(s, jetzt, sonnenaufgang) {
  const frisch = (teil, maxAlterMs) => (teil && typeof teil.zeit === 'number' && jetzt - teil.zeit <= maxAlterMs ? teil : null);
  const gleicherTag = (teil) => teil && typeof teil.zeit === 'number' && tagKennung(teil.zeit) === tagKennung(jetzt);
  const p = frisch(s.produktion, SOLAR_PRODUKTION_MAX_ALTER_MS);
  const v = s.verlauf; // bleibt auch abends stehen, wenn keine neuen Messungen mehr dazukommen
  const w = frisch(s.wetter, WETTER_MAX_ALTER_MS);
  // Nur eigene Messungen: Sie haben drei Werte, siehe ergaenzeVerlauf
  const verlauf = gleicherTag(v) && Array.isArray(v.punkte) ? v.punkte.filter((x) => x.length === 3).map(([ms, kw]) => [ms, kw]) : [];
  return {
    leistungKw: s.jetzt.online ? zahlOderNull(s.jetzt.leistungKw) : null,
    // Produktion von gestern Abend hiesse am Morgen fälschlich «Heute»: nur Zahlen vom selben Tag
    ...(gleicherTag(p) ? ertraege(p, verlauf, sonnenaufgang) : {}),
    verlauf,
    wetter: w ? { grad: zahlOderNull(w.grad), art: w.art ?? null, text: w.text ?? null } : null,
    herkunft: 'Fronius Solar.web',
  };
}

function tagKennung(ms) {
  const t = zuerichTeile(new Date(ms));
  return `${t.jahr}-${t.monat}-${t.tag}`;
}

// Die Solarwerte für die Anzeige. Jede Quelle liefert dieselbe Form. Fehlt ein Wert, ist er null,
// und die Anzeige lässt ihn weg. Gibt es weder eine Leistung noch eine Produktion, entfällt die Seite.
export function solarFuerAnzeige(solar, jetzt, e) {
  if (e.solarQuelle === 'aus' || !solar || typeof solar.zeit !== 'number') return null;
  if (jetzt - solar.zeit > SOLAR_MAX_ALTER_MS) return null; // lieber keine als alte Zahlen
  // Die Werte müssen zur gewählten Quelle passen: Beispielwerte erscheinen nie als echte Werte
  const quelle = solar.quelle || (solar.beispiel === true ? 'beispiel' : 'empfang');
  if (quelle !== e.solarQuelle) return null;
  const sonne = sonnenzeiten(zuerichTeile(new Date(jetzt)));
  const werte = quelle === 'solarweb' ? solarwebWerte(solar, jetzt, sonne.auf) : {
    leistungKw: solar.leistungKw,
    heuteKwh: solar.tagesertragKwh,
    monatKwh: solar.monatKwh,
    jahrKwh: solar.jahrKwh,
    gesamtKwh: typeof solar.gesamtMwh === 'number' ? solar.gesamtMwh * 1000 : null,
    verlauf: solar.verlauf || [],
    wetter: solar.wetter || null,
    herkunft: 'eigene Solaranlage',
  };
  const aus = { zeit: solar.zeit, beispiel: quelle === 'beispiel' };
  for (const feld of ['leistungKw', 'heuteKwh', 'monatKwh', 'jahrKwh', 'gesamtKwh']) aus[feld] = zahlOderNull(werte[feld]);
  if (aus.leistungKw === null && aus.monatKwh === null && aus.jahrKwh === null && aus.gesamtKwh === null) return null;
  return {
    ...aus,
    verlauf: werte.verlauf,
    wetter: werte.wetter,
    herkunft: werte.herkunft,
    sonne,
  };
}

export function newsFuerAnzeige(zeilen) {
  return zeilen.map((n) => ({
    id: kurzKennung(n.link),
    titel: n.titel,
    ort: n.ort ?? null,
    rubrik: n.rubrik ?? null,
    datum: datumSchweiz(n.datum),
    bild: n.bild ? (/^https?:/.test(n.bild) ? n.bild : '/newsbild/' + n.bild) : null,
    bildBreite: n.bild_breite ?? null,
    bildHoehe: n.bild_hoehe ?? null,
  }));
}

// Die nächsten Veranstaltungen für die Agenda-Seite. Datum bleibt in der Form JJJJ-MM-TT,
// die Anzeige schreibt es aus (mit Wochentag und «Heute»).
export function agendaFuerAnzeige(zeilen) {
  return zeilen.map((a) => ({
    id: kurzKennung(a.link),
    titel: a.titel,
    ort: a.ort ?? null,
    rubrik: a.rubrik ?? null,
    von: a.von,
    bis: a.bis,
    bild: a.bild ? (/^https?:/.test(a.bild) ? a.bild : '/newsbild/' + a.bild) : null,
  }));
}

export function baueAnzeigeAntwort({ jetzt, einstellungen: e, besuche, news, agenda, solar, kalenderErfolg, version }) {
  // Ist der letzte erfolgreiche Abruf des Kalenders älter als 15 Minuten, gibt es keine
  // Begrüssung: Ein abgesagter Besuch soll nicht stehen bleiben.
  const kalenderFrisch = typeof kalenderErfolg === 'number' && jetzt - kalenderErfolg <= KALENDER_MAX_ALTER_MS;
  const veranstaltungen = e.agendaNachArtikeln > 0 ? agendaFuerAnzeige(agenda || []) : [];
  return {
    ok: true,
    zeit: jetzt,
    zone: zoneInfo(jetzt),
    begruessungen: e.begruessungAn && kalenderFrisch ? begruessungenFuerAnzeige(besuche, jetzt, e) : [],
    news: newsFuerAnzeige(news),
    agenda: veranstaltungen.slice(0, e.agendaAnzahl),
    agendaMehr: veranstaltungen.length > e.agendaAnzahl, // die Linie auf der Agenda-Seite geht dann weiter
    solar: solarFuerAnzeige(solar, jetzt, e),
    einstellungen: {
      dauerAnsichtSek: e.dauerAnsichtSek,
      dauerBesuchSek: e.dauerBesuchSek,
      solarNachArtikeln: e.solarNachArtikeln,
      agendaNachArtikeln: e.agendaNachArtikeln,
      dauerAgendaSek: e.dauerAgendaSek,
      design: e.design,
      drehung: e.drehung,
      betrieb: { tage: e.betriebTage, von: e.betriebVon, bis: e.betriebBis },
    },
    version: version || 'lokal',
  };
}
