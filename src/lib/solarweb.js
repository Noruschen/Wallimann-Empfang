// Baustein «Solar.web»: liest die Werte der Solaranlage über den Präsentations-Link von Fronius.
//
// Fronius bietet mit Solar.web Premium eine Seite für Bildschirme an («PublicDisplay»). Sie lässt sich
// nicht in eine andere Seite einbetten. Darum fragt der Server dieselben vier Datenadressen ab, die
// auch jene Seite benutzt, und die Anzeige zeichnet die Werte in der Gestaltung von Wallimann.
//
// Zwei Dinge sind wichtig:
//   1. Der Link enthält einen geheimen Teil («token»). Er steht nie im Code, nie in einer
//      Fehlermeldung und wird nie an die Anzeige weitergegeben.
//   2. Fronius beschreibt diese Adressen nirgends. Ändert sich ihr Aufbau, meldet dieser Baustein
//      einen Fehler, und die Solar-Seite fällt von selbst weg.
//
// Reine Rechenfunktionen ohne Netz und ohne Datenbank, damit sie sich gut testen lassen.

const BASIS = 'https://www.solarweb.com';
const KENNUNG_FORM = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Holt den geheimen Teil aus dem Link. Erlaubt ist der ganze Link oder nur der geheime Teil.
// Alles andere, auch ein Link zu einem fremden Server, ergibt null.
export function leseSolarwebLink(link) {
  const t = String(link ?? '').trim();
  if (KENNUNG_FORM.test(t)) return t.toLowerCase();
  try {
    const u = new URL(t);
    if (u.protocol !== 'https:' || !/^(?:www\.)?solarweb\.com$/i.test(u.hostname)) return null;
    const teil = u.searchParams.get('token') || '';
    return KENNUNG_FORM.test(teil) ? teil.toLowerCase() : null;
  } catch {
    return null;
  }
}

// Die vier Datenadressen. «sprache» bestimmt, wie Fronius Zahlen und Texte schreibt:
// Bei der Produktion kommen die Zahlen als Text, darum immer in derselben Schreibweise (294.80).
// Beim Wetter kommen die Zahlen als Zahlen, und der Text soll deutsch sein.
export function solarwebAdressen(teil) {
  const t = encodeURIComponent(teil);
  return {
    jetzt: { url: `${BASIS}/ActualData/GetCompareDataForPublicDisplay?PublicDisplayToken=${t}`, sprache: 'en-US' },
    produktion: { url: `${BASIS}/PvSystems/GetPvSystemProductionsAndEarningsForPublicDisplay?token=${t}`, sprache: 'en-US' },
    verlauf: { url: `${BASIS}/Chart/GetWidgetChartForPublicDisplay?publicDisplayToken=${t}`, sprache: 'en-US' },
    wetter: { url: `${BASIS}/PvSystems/GetWeatherWidgetDataForPublicDisplay?publicDisplayToken=${t}`, sprache: 'de-CH,de;q=0.9' },
  };
}

// Fehler mit einem Text, der auf der Statusseite stehen darf (er enthält nie den Link)
function unbekannt(was) {
  const f = new Error(`Fronius Solar.web liefert ${was} in einer unbekannten Form. Vermutlich hat Fronius die Seite geändert.`);
  f.oeffentlich = true;
  return f;
}

// Zahl in englischer Schreibweise: «29,405.26», «294.80» oder «0». Mehr als zwei Stellen nach dem
// Punkt und die deutsche Schreibweise («29.405,26») gelten nicht: lieber kein Wert als ein falscher.
export function leseZahl(wert) {
  if (typeof wert === 'number') return Number.isFinite(wert) ? wert : null;
  const t = String(wert ?? '').trim();
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(t)) return null;
  return Number(t.replace(/,/g, ''));
}

const EINHEITEN = { Wh: 0.001, kWh: 1, MWh: 1000, GWh: 1_000_000 };

function kwh(wert, einheit) {
  const zahl = leseZahl(wert);
  const faktor = Object.prototype.hasOwnProperty.call(EINHEITEN, einheit) ? EINHEITEN[einheit] : null;
  if (zahl === null || faktor === null || zahl < 0) return null;
  return Math.round(zahl * faktor * 1000) / 1000;
}

// Aktuelle Leistung. Nachts ist die Anlage «offline»: Das ist kein Fehler, es gibt dann einfach keinen Wert.
export function leseJetzt(json) {
  if (!json || typeof json !== 'object' || typeof json.IsOnline !== 'boolean') throw unbekannt('die aktuelle Leistung');
  const watt = json.P_PV;
  if (!json.IsOnline || typeof watt !== 'number' || !Number.isFinite(watt) || Math.abs(watt) > 10_000_000) {
    return { online: json.IsOnline, leistungKw: null };
  }
  return { online: true, leistungKw: Math.round(Math.max(0, watt)) / 1000 };
}

// Produktion heute, in diesem Monat, in diesem Jahr und seit Inbetriebnahme, alles in kWh.
// Der Ertrag in Franken steht ebenfalls in der Antwort. Er wird bewusst nicht übernommen.
export function leseProduktion(json) {
  const p = json && json.data && json.data.Productions;
  if (!p || typeof p !== 'object') throw unbekannt('die Produktion');
  const aus = {
    heuteKwh: kwh(p.Today, p.TodayUnit),
    monatKwh: kwh(p.Month, p.MonthUnit),
    jahrKwh: kwh(p.Year, p.YearUnit),
    gesamtKwh: kwh(p.Total, p.TotalUnit),
  };
  if (Object.values(aus).every((w) => w === null)) throw unbekannt('die Produktion');
  return aus;
}

function punkt(p) {
  const x = Array.isArray(p) ? p[0] : p && p.x;
  const y = Array.isArray(p) ? p[1] : p && p.y;
  return typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y) ? [x, y] : null;
}

// Verlauf der Leistung zwischen zwei Zeitpunkten als Liste [Millisekunden, kW], höchstens maxPunkte.
// Solange es heute noch keine Werte gibt, fehlt die Kurve in der Antwort: Das ergibt eine leere Liste.
export function leseVerlauf(json, vonMs, bisMs, maxPunkte = 96) {
  const chart = json && json.chart;
  if (!chart || typeof chart !== 'object') throw unbekannt('den Tagesverlauf');
  const kurve = Array.isArray(chart.series) ? chart.series.find((s) => s && Array.isArray(s.data) && s.data.length > 1) : null;
  if (!kurve) return [];
  const punkte = kurve.data.map(punkt)
    .filter((p) => p && p[0] >= vonMs && p[0] <= bisMs)
    .sort((a, b) => a[0] - b[0])
    .map(([x, y]) => [x, Math.round(Math.max(0, y)) / 1000]);
  const schritt = Math.ceil(punkte.length / maxPunkte);
  if (schritt <= 1) return punkte;
  // Ausdünnen, der letzte Punkt bleibt erhalten
  return punkte.filter((_, i) => i % schritt === 0 || i === punkte.length - 1);
}

// Ordnet die Wettersymbole von Fronius (zum Beispiel «cloud_sun» oder «cloud_rain») einer Zeichnung zu
export function wetterArt(symbol) {
  const s = String(symbol ?? '').toLowerCase();
  if (/thunder|lightning|storm|flash/.test(s)) return 'gewitter';
  if (/sleet|hail/.test(s)) return 'schneeregen';
  if (/snow/.test(s)) return 'schnee';
  if (/rain|drizzle|shower/.test(s)) return 'regen';
  if (/fog|mist|haze/.test(s)) return 'nebel';
  if (/cloud/.test(s)) return /sun|moon|partly|light/.test(s) ? 'leichtbewoelkt' : 'bewoelkt';
  if (/sun|clear|moon/.test(s)) return 'sonnig';
  return null;
}

// Wetter jetzt in Beromünster: Temperatur, Art und kurzer Text
export function leseWetter(json) {
  const w = json && json.data && json.data.Current;
  if (!w || typeof w !== 'object') throw unbekannt('das Wetter');
  const t = w.Temperature && w.Temperature.Value;
  const grad = typeof t === 'number' && Number.isFinite(t) && t > -60 && t < 60 ? Math.round(t) + 0 : null;
  const text = String(w.TextSummary ?? '').replace(/ß/g, 'ss').replace(/[^\p{L} ,-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return { grad, art: wetterArt(w.Image), text: text || null };
}
