// Einstellungen des Empfangsbildschirms.
// Hier stehen die Standardwerte. Geänderte Werte liegen in der Datenbank
// und werden auf der Statusseite bearbeitet. Geheimnisse (Passwort, geheimer
// Link, Kalender-Link) stehen NIE hier, sondern in den geschützten
// Einstellungen von Cloudflare.

export const STANDARD = Object.freeze({
  // Begrüssung
  begruessungAn: false,        // bleibt aus, bis der Kalender mit echten Einladungen getestet ist
  vorlaufMin: 30,              // Begrüssung beginnt so viele Minuten vor dem Termin
  nachlaufMin: 15,             // und endet so viele Minuten nach Terminbeginn
  dauerBesuchSek: 10,          // Wechsel bei mehreren Besuchen gleichzeitig
  domains: ['wallimann.ch'],   // Termine von Organisatoren mit anderer Adresse werden weggelassen
  organisatorPflicht: false,   // true: Termine ohne Organisator weglassen. Der Kalender-Link von
                               // Outlook.com liefert keinen Organisator, darum steht das auf false.
  kalenderMinuten: 5,          // Kalender alle 5 Minuten holen

  // News
  newsAnzahl: 10,
  // News und Agenda jeden Tag zu diesen Uhrzeiten holen (Zürcher Zeit): jede volle Stunde von 07:00 bis 20:00
  newsZeiten: ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'],
  newsMinuten: 15,             // nur ohne Uhrzeiten: Abstand in Minuten, mindestens 15
  newsOrte: [],                // leer bedeutet alle Gemeinden
  newsRubriken: [],            // leer bedeutet alle Rubriken
  feedUrl: '',                 // Adresse des RSS-Feeds, sobald es ihn gibt

  // Agenda von michelnews.ch
  agendaNachArtikeln: 2,       // Agenda-Seite nach je so vielen Artikeln. 0 schaltet die Agenda aus
  agendaAnzahl: 4,             // so viele nächste Veranstaltungen auf einer Seite (1 bis 4)
  dauerAgendaSek: 20,          // Sekunden für die Agenda-Seite und die Solar-Seite

  // Solar
  solarQuelle: 'aus',          // 'aus', 'solarweb' (Präsentations-Link von Fronius Solar.web), 'beispiel'
                               // oder 'empfang' (Werte kommen von einem Zusatzgerät)
  solarNachArtikeln: 4,        // Solar-Seite nach jedem vierten Artikel. Zusammen mit der Agenda nach je
                               // zwei Artikeln ergibt das: zwei News, Agenda, zwei News, Solarstrom

  // Anzeige
  dauerAnsichtSek: 12,         // Sekunden pro Artikel
  design: 1,                   // 1 Papier, 2 Rot, 3 Dunkel, 4 Sprechblase
  drehung: 0,                  // 0 quer, 90 oder 270: Fernseher hängt hochkant, die Seite dreht ihren Inhalt
  betriebTage: [1, 2, 3, 4, 5],// 1 = Montag bis 7 = Sonntag
  betriebVon: '07:00',
  betriebBis: '19:00',

  // Warnungen per E-Mail
  alarmEmail: '',              // Empfänger
  alarmAbsender: '',           // Absender (Adresse einer Domain, die bei Cloudflare liegt)
});

const SOLAR_QUELLEN = ['aus', 'solarweb', 'beispiel', 'empfang'];

function ganzzahl(wert, min, max, ersatz) {
  const n = Math.round(Number(wert));
  if (!Number.isFinite(n)) return ersatz;
  return Math.min(max, Math.max(min, n));
}

function uhrzeit(wert, ersatz) {
  // Erlaubt sind 08:00 und die Schweizer Schreibweise 08.00
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(String(wert ?? '').trim());
  if (!m) return ersatz;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return ersatz;
  return String(h).padStart(2, '0') + ':' + m[2];
}

function liste(wert, maxEintraege, maxLaenge) {
  const roh = Array.isArray(wert) ? wert : String(wert ?? '').split(/[,;\n]/);
  const aus = [];
  for (const eintrag of roh) {
    const t = String(eintrag).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, maxLaenge);
    if (t && !aus.includes(t)) aus.push(t);
    if (aus.length >= maxEintraege) break;
  }
  return aus;
}

// Liste von Uhrzeiten, sortiert und ohne Doppelte. Ungültige Einträge fallen weg.
function zeitListe(wert) {
  const roh = Array.isArray(wert) ? wert : String(wert ?? '').split(/[,;\s]+/);
  const aus = [];
  for (const eintrag of roh) {
    const z = uhrzeit(eintrag, null);
    if (z && z !== '24:00' && !aus.includes(z)) aus.push(z);
    if (aus.length >= 24) break;
  }
  return aus.sort();
}

function domainListe(wert) {
  return liste(wert, 10, 100)
    .map((d) => d.toLowerCase().replace(/^@/, ''))
    .filter((d) => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d));
}

function email(wert) {
  const t = String(wert ?? '').trim().slice(0, 200);
  return /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(t) ? t : '';
}

function httpsAdresse(wert) {
  const t = String(wert ?? '').trim().slice(0, 500);
  if (!t) return '';
  try {
    const u = new URL(t);
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

// Macht aus beliebigen Eingaben gültige Einstellungen. Unbekannte Felder fallen weg,
// ungültige Werte werden durch den Standard ersetzt oder in den erlaubten Bereich geholt.
export function pruefeEinstellungen(roh) {
  const r = roh && typeof roh === 'object' ? roh : {};
  const s = STANDARD;
  const tage = (Array.isArray(r.betriebTage) ? r.betriebTage : s.betriebTage)
    .map((t) => Math.round(Number(t)))
    .filter((t, i, alle) => t >= 1 && t <= 7 && alle.indexOf(t) === i)
    .sort((a, b) => a - b);
  const domains = r.domains === undefined ? [...s.domains] : domainListe(r.domains);
  return {
    begruessungAn: r.begruessungAn === undefined ? s.begruessungAn : r.begruessungAn === true || r.begruessungAn === 'true',
    vorlaufMin: ganzzahl(r.vorlaufMin, 0, 240, s.vorlaufMin),
    nachlaufMin: ganzzahl(r.nachlaufMin, 0, 240, s.nachlaufMin),
    dauerBesuchSek: ganzzahl(r.dauerBesuchSek, 5, 30, s.dauerBesuchSek),
    domains: domains.length ? domains : [...s.domains],
    organisatorPflicht: r.organisatorPflicht === true || r.organisatorPflicht === 'true',
    kalenderMinuten: ganzzahl(r.kalenderMinuten, 1, 60, s.kalenderMinuten),
    newsAnzahl: ganzzahl(r.newsAnzahl, 1, 20, s.newsAnzahl),
    newsZeiten: r.newsZeiten === undefined ? [...s.newsZeiten] : zeitListe(r.newsZeiten),
    newsMinuten: ganzzahl(r.newsMinuten, 15, 240, s.newsMinuten),
    newsOrte: liste(r.newsOrte ?? s.newsOrte, 30, 60),
    newsRubriken: liste(r.newsRubriken ?? s.newsRubriken, 30, 60),
    feedUrl: httpsAdresse(r.feedUrl),
    agendaNachArtikeln: ganzzahl(r.agendaNachArtikeln, 0, 10, s.agendaNachArtikeln),
    agendaAnzahl: ganzzahl(r.agendaAnzahl, 1, 4, s.agendaAnzahl),
    dauerAgendaSek: ganzzahl(r.dauerAgendaSek, 10, 40, s.dauerAgendaSek),
    solarQuelle: SOLAR_QUELLEN.includes(r.solarQuelle) ? r.solarQuelle : s.solarQuelle,
    solarNachArtikeln: ganzzahl(r.solarNachArtikeln, 1, 10, s.solarNachArtikeln),
    dauerAnsichtSek: ganzzahl(r.dauerAnsichtSek, 10, 15, s.dauerAnsichtSek),
    design: ganzzahl(r.design, 1, 4, s.design),
    drehung: [90, 270].includes(Number(r.drehung)) ? Number(r.drehung) : 0,
    betriebTage: tage,
    betriebVon: uhrzeit(r.betriebVon, s.betriebVon),
    betriebBis: uhrzeit(r.betriebBis, s.betriebBis),
    alarmEmail: email(r.alarmEmail),
    alarmAbsender: email(r.alarmAbsender),
  };
}

// Form, wie sie die Zeitlogik in src/lib/zeit.js erwartet
export function fuerZeitlogik(e) {
  return {
    vorlaufMin: e.vorlaufMin,
    nachlaufMin: e.nachlaufMin,
    betriebszeiten: { tage: e.betriebTage, von: e.betriebVon, bis: e.betriebBis },
  };
}
