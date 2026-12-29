/*
  Empfangsbildschirm Wallimann, Steuerung der Anzeige.

  Bewusst in altem JavaScript (ES5) geschrieben: kein fetch, keine Pfeilfunktionen,
  kein let oder const. So läuft die Seite auch in älteren Browsern von Fernsehern.

  Ablauf:
  1. Jede Minute holt die Seite neue Daten vom Server (Adresse /api/anzeige).
  2. Der Server sagt, wer begrüsst wird. Die Seite zeigt eine Begrüssung nur,
     wenn sie in den letzten 2 Minuten Daten vom Server bekommen hat.
  3. Ohne Begrüssung wechseln News, Agenda und Solarstrom ab.
  4. Fällt das Internet aus, laufen die zuletzt gespeicherten News weiter.

  Aufruf: /anzeige/#k=GEHEIMER-SCHLUESSEL
  Vorschau ohne Server: /anzeige/?demo=news (oder begruessung, solar, standard, alles)
*/
(function () {
  'use strict';

  var ABFRAGE_MS = 60 * 1000;          // jede Minute neue Daten holen
  var FRISCH_MS = 2 * 60 * 1000;       // Begrüssung nur mit Daten, die jünger sind als 2 Minuten
  var SOLAR_MAX_ALTER_MS = 10 * 60 * 1000;
  var ABFRAGE_TIMEOUT_MS = 15 * 1000;
  var VERSCHIEBEN_MS = 4 * 60 * 1000;  // feste Elemente leicht verschieben, gegen Einbrennen
  var BILD_MAX_VERGROESSERN = 2.2;     // Bilder höchstens so stark vergrössern
  var BILD_MIN_SICHTBAR = 0.7;         // füllt das Bild sein Feld, muss mindestens so viel davon sichtbar bleiben
  var LUECKE_MS = 40 * 60 * 1000;      // fehlen Messungen länger, bleibt der Verlauf der Solaranlage dort offen
  var SPEICHER = 'empfang.';

  var STANDARD = {
    dauerAnsichtSek: 12,
    dauerBesuchSek: 10,
    solarNachArtikeln: 4,
    agendaNachArtikeln: 2,
    dauerAgendaSek: 20,
    design: 1,
    drehung: 0,
    betrieb: { tage: [1, 2, 3, 4, 5], von: '07:00', bis: '19:00' }
  };

  var WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var KLEINES_WORT = /^[«"(]?(der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|und|oder|mit|ohne|für|im|in|ins|am|an|auf|aus|bei|beim|nach|seit|vom|von|vor|zu|zum|zur|über|unter|um|als|wie)$/i;
  var VERSCHIEBUNGEN = [[0, 0], [6, 4], [-6, 4], [-6, -4], [6, -4], [0, 6], [8, 0], [0, -6], [-8, 0]];

  // ---------- kleine Helfer ----------

  function el(id) { return document.getElementById(id); }

  function zwei(n) { return n < 10 ? '0' + n : '' + n; }

  function text(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Zahl mit Schweizer Tausendertrennung, zum Beispiel 1'920
  function zahl(n, stellen) {
    if (typeof n !== 'number' || isNaN(n)) { return ''; }
    var fest = n.toFixed(stellen || 0).split('.');
    var ganz = fest[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\'');
    return fest.length > 1 ? ganz + '.' + fest[1] : ganz;
  }

  function merke(name, wert) {
    try { window.localStorage.setItem(SPEICHER + name, JSON.stringify(wert)); } catch (e) { /* Speicher voll oder gesperrt */ }
  }
  function lies(name) {
    try {
      var s = window.localStorage.getItem(SPEICHER + name);
      return s ? JSON.parse(s) : null;
    } catch (e) { return null; }
  }

  // Zeit, die nicht springt, wenn jemand die Uhr des Geräts verstellt
  function laufzeit() {
    if (window.performance && typeof window.performance.now === 'function') { return window.performance.now(); }
    return new Date().getTime();
  }

  function parameter(name) {
    var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }

  // ---------- Zustand ----------

  var schluessel = null;       // geheimer Schlüssel aus dem Link
  var demo = parameter('demo');
  var halt = parameter('halt') === '1';
  var designWunsch = parseInt(parameter('design'), 10) || 0;
  var drehungWunsch = parameter('drehung') === null ? null : (parseInt(parameter('drehung'), 10) || 0);
  var hochkant = false;        // true: Bühne 1'080 x 1'920
  var letzteLage = '';         // zuletzt gesetzte Lage der Bühne, damit sie nicht jede Sekunde neu gesetzt wird

  var daten = null;            // letzte Antwort des Servers (ohne Begrüssungen aus dem Speicher)
  var begruessungen = [];      // nur im Arbeitsspeicher, nie auf dem Gerät gespeichert
  var letzterErfolg = null;    // Laufzeit beim letzten erfolgreichen Abruf
  var zeitAnker = null;        // { server: Millisekunden, laufzeit: Wert von laufzeit() }
  var geladeneVersion = null;
  var versionsUhr = null;      // läuft, sobald eine neue Fassung veröffentlicht ist
  var gesperrt = false;        // Server hat den Schlüssel abgelehnt

  var modus = '';              // 'begruessung', 'inhalt', 'schwarz'
  var folien = [];             // aktuelle Abspielliste
  var folienSchluessel = '';
  var position = -1;
  var naechsterWechsel = 0;
  var standzeitMs = 0;         // so lange steht die laufende Seite
  var wechselUhr = null;       // löst den Wechsel aus, sobald die Zeitleiste voll ist
  var voraus = [];             // Bilder der nächsten Seite, schon geladen
  var obenA = true;            // welche Ebene gerade sichtbar ist
  var letzterTakt = laufzeit();
  var verschiebung = 0;

  // ---------- Zeit ----------

  function serverJetzt() {
    if (zeitAnker) { return zeitAnker.server + (laufzeit() - zeitAnker.laufzeit); }
    return new Date().getTime(); // nur ganz ohne Serverkontakt: Uhr des Geräts
  }

  // Versatz der Zürcher Zeit zu UTC in Minuten, vom Server mitgeliefert
  function versatzMin(jetzt) {
    var z = daten && daten.zone;
    if (!z) { return 60; }
    if (z.wechsel && jetzt >= z.wechsel.zeit) { return z.wechsel.versatzMin; }
    return z.versatzMin;
  }

  // Zürcher Ortszeit als Date, dessen UTC-Felder die Ortszeit enthalten
  function ortszeit(jetzt) {
    return new Date(jetzt + versatzMin(jetzt) * 60000);
  }

  function zeigeUhr() {
    var o = ortszeit(serverJetzt());
    el('datum').innerHTML = WOCHENTAGE[o.getUTCDay()] + ', ' + zwei(o.getUTCDate()) + '.' + zwei(o.getUTCMonth() + 1) + '.' + o.getUTCFullYear();
    el('zeit').innerHTML = zwei(o.getUTCHours()) + ':' + zwei(o.getUTCMinutes());
  }

  function inBetriebszeit(jetzt) {
    var b = einstellungen().betrieb || STANDARD.betrieb;
    var o = ortszeit(jetzt);
    var tag = o.getUTCDay() === 0 ? 7 : o.getUTCDay();
    var drin = false;
    for (var i = 0; i < b.tage.length; i++) { if (b.tage[i] === tag) { drin = true; } }
    if (!drin) { return false; }
    var minuten = o.getUTCHours() * 60 + o.getUTCMinutes();
    var von = String(b.von).split(':');
    var bis = String(b.bis).split(':');
    return minuten >= (+von[0]) * 60 + (+von[1]) && minuten < (+bis[0]) * 60 + (+bis[1]);
  }

  function einstellungen() {
    var e = (daten && daten.einstellungen) || {};
    var aus = {};
    for (var k in STANDARD) { if (STANDARD.hasOwnProperty(k)) { aus[k] = e[k] !== undefined && e[k] !== null ? e[k] : STANDARD[k]; } }
    aus.dauerAnsichtSek = Math.min(15, Math.max(10, +aus.dauerAnsichtSek || 12));
    aus.dauerBesuchSek = Math.min(30, Math.max(5, +aus.dauerBesuchSek || 10));
    aus.solarNachArtikeln = Math.max(1, +aus.solarNachArtikeln || 4);
    var nachAgenda = parseInt(aus.agendaNachArtikeln, 10);
    aus.agendaNachArtikeln = isNaN(nachAgenda) ? 2 : Math.min(10, Math.max(0, nachAgenda)); // 0: keine Agenda
    aus.dauerAgendaSek = Math.min(40, Math.max(10, +aus.dauerAgendaSek || 20));
    return aus;
  }

  // ---------- Grösse und Design ----------

  // Ausrichtung: Die Bühne ist quer 1'920 x 1'080 oder hochkant 1'080 x 1'920.
  // Hochkant gilt in zwei Fällen:
  //   1. Das Fenster selbst ist höher als breit (das Gerät dreht das Bild schon selbst).
  //   2. Auf der Statusseite ist eine Drehung eingestellt. Ein gewöhnlicher Fernseher, der hochkant
  //      an der Wand hängt, zeigt sein Bild weiter quer. Dann dreht die Seite ihren Inhalt um 90 Grad.
  function drehung() {
    var d = drehungWunsch !== null ? drehungWunsch : (+einstellungen().drehung || 0);
    return d === 90 || d === 270 ? d : 0;
  }

  // Lage eines gemessenen Rechtecks auf der Bühne: Dreht die Seite ihren Inhalt, misst der Browser im gedrehten Bild
  function aufBuehne(r) {
    var d = drehung();
    if (d === 90) { return { left: r.top, right: r.bottom, top: -r.right, bottom: -r.left }; }
    if (d === 270) { return { left: -r.bottom, right: -r.top, top: r.left, bottom: r.right }; }
    return r;
  }

  function passeGroesseAn() {
    var b = window.innerWidth || document.documentElement.clientWidth || 1920;
    var h = window.innerHeight || document.documentElement.clientHeight || 1080;
    var dreh = drehung();
    var hoch = dreh ? true : h > b;
    var bb = hoch ? 1080 : 1920;   // Breite der Bühne
    var bh = hoch ? 1920 : 1080;   // Höhe der Bühne
    // Nach einer Drehung liegt die Breite der Bühne entlang der Höhe des Fensters
    var f = dreh ? Math.min(h / bb, b / bh) : Math.min(b / bb, h / bh);
    // Von rechts nach links gelesen: Bühne auf ihre Mitte setzen, skalieren, drehen, in die Fenstermitte schieben
    var t = 'translate(' + Math.round(b / 2) + 'px,' + Math.round(h / 2) + 'px) rotate(' + dreh + 'deg) scale(' + f + ') translate(' + (-bb / 2) + 'px,' + (-bh / 2) + 'px)';
    if (t !== letzteLage) {
      var s = el('buehne').style;
      s.webkitTransform = t;
      s.transform = t;
      letzteLage = t;
    }
    if (hoch !== hochkant) {
      hochkant = hoch;
      setzeDesign();
      // Die laufende Ansicht für die neue Ausrichtung neu aufbauen
      if (modus && modus !== 'schwarz' && folien[position]) { zeigeFolie(); }
    }
  }

  function setzeDesign() {
    var d = designWunsch || einstellungen().design || 1;
    if (d < 1 || d > 4) { d = 1; }
    var k = 'd' + d + (hochkant ? ' hoch' : '');
    if (document.body.className !== k) { document.body.className = k; }
  }

  function verschiebe() {
    verschiebung = (verschiebung + 1) % VERSCHIEBUNGEN.length;
    var v = VERSCHIEBUNGEN[verschiebung];
    var t = 'translate(' + v[0] + 'px,' + v[1] + 'px)';
    var s = el('rahmen').style;
    s.webkitTransform = t;
    s.transform = t;
  }

  // ---------- Ansichten bauen ----------

  function htmlBegruessung(b) {
    var h = '<div class="ansicht begruessung"><div class="mitte">';
    h += '<div class="gruss">Herzlich willkommen</div>';
    h += '<div class="firma passend" data-min="84" data-wort="52">' + text(b.firma) + '</div>';
    if (b.name) { h += '<div class="besuch">' + text(b.name) + '</div>'; }
    h += '</div>';
    h += '<div class="stoerer"><span>Wir freuen<br>uns auf Sie!</span></div>';
    h += '</div>';
    return h;
  }

  // News wie auf den Bildschirmen in Bus und Poststelle: Das Bild füllt den Bildschirm, darin stehen
  // die Rubrik auf Rot und die Schlagzeile gross und fett. Zeichen, Rot und Schrift sind von michelnews.ch.
  function htmlNews(n) {
    var meta = [];
    if (n.ort) { meta.push(text(n.ort)); }
    if (n.datum) { meta.push(text(n.datum)); }
    var h = '<div class="ansicht news' + (n.bild ? '' : ' ohnebild') + '">';
    h += '<div class="hinten"></div><div class="dunkel"></div>';
    h += '<div class="bildfeld"><div class="bild"></div></div>';
    h += '<div class="verlauf"></div>';
    h += '<img class="mzeichen" src="/bild/michelnews-m.png" alt="michelnews">';
    h += '<div class="text">';
    h += '<div class="marke">';
    if (n.rubrik) { h += '<span class="rubrik">' + text(n.rubrik) + '</span>'; }
    if (meta.length) { h += '<span class="meta">' + meta.join(', ') + '</span>'; }
    h += '</div>';
    h += '<div class="titel passend" data-min="52" data-max="' + (hochkant ? 560 : 362) + '">' + text(String(n.titel || '').replace(/ ([\u2013\u2014-]) /g, '\u00A0$1 ')) + '</div>';
    h += '</div></div>';
    return h;
  }

  // Heutiges Datum in Zürcher Zeit als JJJJ-MM-TT
  function heuteIso(jetzt) {
    var o = ortszeit(jetzt);
    return o.getUTCFullYear() + '-' + zwei(o.getUTCMonth() + 1) + '-' + zwei(o.getUTCDate());
  }

  function tagMonat(iso) {
    var t = String(iso).split('-');
    return t[2] + '.' + t[1] + '.';
  }

  // Tag als Date (UTC), auf Wunsch einige Tage später
  function alsTag(iso, tageSpaeter) {
    var t = String(iso).split('-');
    return new Date(Date.UTC(+t[0], +t[1] - 1, +t[2] + (tageSpaeter || 0)));
  }

  // Datum einer Veranstaltung, erste Zeile gross, zweite klein: «28.11.» und «Samstag», «Heute» und «25.11.»,
  // «28.11.» und «bis 29.11.» (mehrere Tage) oder «bis 29.11.» und «Sonntag» (läuft schon).
  function agendaDatum(a, heute) {
    var von = String(a.von || '');
    var bis = String(a.bis || von);
    if (von < heute) {
      return bis === heute ? ['Heute', 'letzter Tag'] : ['bis ' + tagMonat(bis), WOCHENTAGE[alsTag(bis).getUTCDay()]];
    }
    var name = von === heute ? 'Heute' : von === alsTag(heute, 1).toISOString().substring(0, 10) ? 'Morgen' : '';
    if (bis !== von) { return [name || tagMonat(von), 'bis ' + tagMonat(bis)]; }
    return name ? [name, tagMonat(von)] : [tagMonat(von), WOCHENTAGE[alsTag(von).getUTCDay()]];
  }

  // Agenda von michelnews.ch, gezeichnet wie die Anzeige der nächsten Halte im Bus: eine Linie mit
  // Punkten, links das Datum, rechts Titel und Ort. Die nächste Veranstaltung ist weiss hinterlegt.
  function htmlAgenda(liste, heute, mehr) {
    var h = '<div class="ansicht agenda n' + liste.length + '">';
    h += '<img class="mzeichen" src="/bild/michelnews-m.png" alt="michelnews">';
    h += '<div class="atitel">Agenda<span>michelnews.ch</span></div>';
    for (var i = 0; i < liste.length; i++) {
      var a = liste[i];
      var letzter = i === liste.length - 1;
      var datum = agendaDatum(a, heute);
      var wo = [];
      if (a.ort) { wo.push(text(a.ort)); }
      if (a.rubrik) { wo.push(text(a.rubrik)); }
      h += '<div class="halt h' + (i + 1) + (i ? '' : ' erster') + (letzter ? ' letzter' : '') + (datum[0] === 'Heute' ? ' heute' : '') + (a.bild ? '' : ' ohne') + '">';
      h += '<div class="linie"></div>';
      if (letzter && mehr) { h += '<div class="linie weiter"></div>'; } // es gibt noch mehr Veranstaltungen
      h += '<div class="punkt"></div>';
      h += '<div class="wann"><b>' + text(datum[0]) + '</b> ' + text(datum[1]) + '</div>';
      h += '<div class="was"><div class="zelle"><div class="ktitel passend" data-min="36" data-max="' + (hochkant ? 184 : 130) + '">' + text(a.titel) + '</div>';
      h += '<div class="wo">' + wo.join(', ') + '</div></div></div>';
      h += '<div class="kbild"></div></div>';
    }
    return h + '</div>';
  }

  // ---------- Solar-Seite ----------
  // Gezeichnet wie die Wallimann-Website: das Haus mit der Solaranlage als Bleistiftzeichnung, die
  // Sonne als roter Kreis auf ihrem Tagesbogen, die Zahlen in weissen Karten.
  // Farben stehen als Attribute in den Zeichnungen (fill, stroke), nicht als Stil-Angabe: Der Schutz
  // der Seite (Content-Security-Policy) lässt keine Stil-Angaben im HTML zu.

  var HAUS_BILD = '/bild/haus-solar.png';
  var STIFT = '#3a3937';
  var ROT = '#d10a11';
  var PAPIER = '#faf8f3';
  var STUNDE_MS = 60 * 60 * 1000;
  var LEISTUNG_MIN_KW = 0.05;          // darunter steht «0.0 kW», das sagt niemandem etwas

  function uhrzeit(ms) {
    var o = ortszeit(ms);
    return zwei(o.getUTCHours()) + ':' + zwei(o.getUTCMinutes());
  }

  // Energie in kWh: unter 10 mit einer Stelle nach dem Punkt, sonst ganze Zahlen
  function kwh(n) { return zahl(n, n > 0 && n < 9.95 ? 1 : 0); }

  function linie(d, breite, farbe) {
    return '<path d="' + d + '" fill="none" stroke="' + (farbe || STIFT) + '" stroke-width="' + breite + '" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  // Lage der Sonne auf ihrem Tagesbogen über dem Haus, t von 0 (Aufgang) bis 1 (Untergang)
  function sonnenbogen(t) {
    return [156 + t * 918, 262 - Math.sin(Math.PI * t) * 154];
  }

  function weite(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }

  // Wetter als kleine Zeichnung, die mit der Sonne über den Bogen wandert. Der Mittelpunkt 0/0 liegt auf der
  // Mitte der Sonne, die Wolke deckt einen Teil von ihr zu. Sie ist ein eigenes Bild über dem Himmel:
  // So kann sie sich leicht bewegen, ohne dass der Fernseher den ganzen Himmel neu zeichnen muss.
  var WOLKE = 'M-62 40 C-94 42 -102 6 -73 -4 C-78 -38 -35 -53 -12 -33 C2 -64 53 -61 61 -25 C95 -29 106 36 65 40 Z';

  function svgWetter(art, nacht) {
    var i, h = '';
    if (!art || art === 'sonnig') { return ''; }
    if (art === 'nebel') {
      // Schwaden vor der unteren Hälfte: breite Striche in Papierfarbe, darauf dünne Bleistiftstriche
      var schwaden = [[-96, 74, 8], [-70, 98, 34], [-92, 56, 60]];
      for (i = 0; i < schwaden.length; i++) {
        var z = schwaden[i];
        h += '<g class="schwade w' + (i + 1) + '">' + linie('M' + z[0] + ' ' + z[2] + ' H' + z[1], 30, PAPIER)
          + linie('M' + z[0] + ' ' + z[2] + ' H' + (z[0] + 34) + ' M' + (z[0] + 54) + ' ' + z[2] + ' H' + z[1], 6) + '</g>';
      }
    } else {
      // Leicht bewölkt: Die Wolke steht seitlich vor der Sonne. Sonst liegt sie fast ganz davor.
      // Nachts steht sie immer seitlich, sonst wäre vom Mond nichts mehr zu sehen.
      h += '<g transform="' + (art === 'leichtbewoelkt' || nacht ? 'translate(44 34) scale(0.86)' : 'translate(14 14) scale(1.12)') + '">';
      if (art !== 'leichtbewoelkt' && art !== 'bewoelkt') {
        // Tropfen und Flocken fallen hinter der Wolke hervor
        for (i = 0; i < 4; i++) {
          var x = -48 + i * 31;
          var tief = i % 2 ? 66 : 58;
          var flocke = art === 'schnee' || (art === 'schneeregen' && i % 2 === 1);
          h += '<g class="' + (flocke ? 'flocke' : 'tropfen') + ' w' + (i + 1) + '">' + (flocke
            ? linie('M' + (x - 9) + ' ' + tief + ' h18 M' + (x - 5) + ' ' + (tief - 8) + ' l10 16 M' + (x + 5) + ' ' + (tief - 8) + ' l-10 16', 4)
            : linie('M' + (x + 6) + ' ' + (tief - 8) + ' l-10 22', 5)) + '</g>';
        }
      }
      h += '<path d="' + WOLKE + '" fill="#ffffff" stroke="' + STIFT + '" stroke-width="6" stroke-linejoin="round"/>';
      // Schraffur wie auf der Zeichnung des Hauses
      h += linie(art === 'leichtbewoelkt'
        ? 'M30 28 L52 -2 M46 30 L68 0 M62 30 L78 8'
        : 'M-58 28 L-34 -4 M-40 30 L-10 -12 M-22 30 L14 -20 M-4 30 L32 -20 M14 30 L48 -18 M32 30 L64 -14 M50 30 L76 -6', 3);
      if (art === 'gewitter') {
        h += '<path class="blitz" d="M12 30 L-14 68 L4 68 L-8 104 L34 58 L14 58 L28 30 Z" fill="' + ROT + '" stroke="' + PAPIER + '" stroke-width="5" stroke-linejoin="round"/>';
      }
      h += '</g>';
    }
    return '<svg class="wetterbild' + (art === 'nebel' ? '' : ' treibt') + '" viewBox="-150 -100 300 250" xmlns="http://www.w3.org/2000/svg">' + h + '</svg>';
  }

  // Himmel über dem Haus: Tagesbogen, Sonne oder Mond
  function svgHimmel(s, jetzt) {
    var auf = s.sonne.auf, unter = s.sonne.unter;
    var tag = jetzt >= auf && jetzt < unter;
    var t = Math.min(1, Math.max(0, (jetzt - auf) / (unter - auf)));
    var art = s.wetter && s.wetter.art;
    var i, p, letzter = null;
    var mitte = sonnenbogen(tag ? t : 0.5);
    var h = '<svg class="himmel" viewBox="0 0 1232 690" xmlns="http://www.w3.org/2000/svg">';
    // Der Bogen besteht aus einzelnen Punkten: rot bis zur Sonne, danach grau. Rund um die Sonne fehlen sie,
    // und beim Wetterschild lässt setzeSchild() sie weg.
    for (i = 0; i <= 1200; i++) {
      p = sonnenbogen(i / 1200);
      if (letzter && weite(p, letzter) < 18) { continue; }
      letzter = p;
      var schon = tag && i / 1200 <= t;
      h += '<circle class="bogenpunkt" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (schon ? 4.4 : 2.8) + '" fill="' + (schon ? ROT : STIFT) + '"'
        + (schon ? '' : ' opacity="0.55"') + (weite(p, mitte) < (tag ? 112 : 88) ? ' visibility="hidden"' : '') + '/>';
    }
    if (tag) {
      p = mitte;
      h += '<g transform="translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')">';
      // Ein schmaler heller Rand hebt die Sonne ab. Grösser darf er nicht sein: Am Abend würde er die Dachkante unterbrechen.
      h += '<circle r="68" fill="' + PAPIER + '"/>';
      var strahlen = '';
      // Strahl 0 zeigt nach rechts, 3 nach unten, 6 nach links, 9 nach oben
      var verdeckt = !art || art === 'sonnig' ? 0 : art === 'leichtbewoelkt' ? 4 : 7;
      for (i = verdeckt; i < 12; i++) {
        var w = i * Math.PI / 6 + (i % 3 - 1) * 0.045;   // leicht unregelmässig, wie von Hand
        var lang = i % 2 ? 92 : 100;
        strahlen += 'M' + (Math.cos(w) * 76).toFixed(1) + ' ' + (Math.sin(w) * 76).toFixed(1) + ' L' + (Math.cos(w) * lang).toFixed(1) + ' ' + (Math.sin(w) * lang).toFixed(1);
      }
      h += linie(strahlen, 7, ROT) + '<circle r="60" fill="' + ROT + '"/></g>';
    } else {
      p = mitte;
      h += '<g transform="translate(' + p[0] + ' ' + p[1] + ')"><circle r="80" fill="' + PAPIER + '"/>';
      h += '<path d="M24 -56 A60 60 0 1 0 56 24 A46 46 0 1 1 24 -56 Z" fill="#ffffff" stroke="' + STIFT + '" stroke-width="6" stroke-linejoin="round"/>';
      if (art !== 'nebel') { h += linie('M-46 16 L-30 -30 M-38 32 L-14 -36 M-24 44 L-6 4 M-8 52 L2 30', 3); }
      h += '</g>';
      var sterne = [[372, 78, 12], [486, 42, 8], [738, 30, 8], [1168, 30, 11], [262, 150, 8]];
      for (i = 0; i < sterne.length; i++) {
        var a = sterne[i];
        h += linie('M' + (a[0] - a[2]) + ' ' + a[1] + ' h' + (2 * a[2]) + ' M' + a[0] + ' ' + (a[1] - a[2]) + ' v' + (2 * a[2]), 4);
      }
    }
    return h + '</svg>';
  }

  // Verlauf der Leistung von Sonnenaufgang bis Sonnenuntergang, schraffiert wie die Zeichnung
  function svgVerlauf(s, jetzt) {
    var auf = s.sonne.auf, unter = s.sonne.unter;
    var breit = hochkant ? 760 : 640, grund = 158;
    var laeuft = jetzt > auf && jetzt < unter;
    var spitze = 2, gemessen = 0, stuecke = [];
    // Fehlen Messungen länger als 40 Minuten, bleibt die Kurve dort offen, statt Werte vorzutäuschen.
    // Auch bei Sonnenaufgang und Sonnenuntergang steht sie nur dann bei null, wenn gleich daneben gemessen wurde.
    function setze(ms, kw) {
      var stueck = stuecke[stuecke.length - 1];
      if (stueck && ms - stueck[stueck.length - 1][0] <= LUECKE_MS) { stueck.push([ms, kw]); } else { stuecke.push([[ms, kw]]); }
      spitze = Math.max(spitze, kw);
    }
    var i, j, alle = s.verlauf || [];
    setze(auf, 0);
    for (i = 0; i < alle.length; i++) {
      if (alle[i][0] > auf && alle[i][0] < unter && alle[i][0] <= jetzt) { setze(alle[i][0], alle[i][1]); gemessen++; }
    }
    if (laeuft && typeof s.leistungKw === 'number') { setze(jetzt, s.leistungKw); gemessen++; }
    if (!gemessen) { return ''; }
    if (jetzt >= unter) { setze(unter, 0); }
    function x(ms) { return (6 + (ms - auf) / (unter - auf) * (breit - 12)).toFixed(1); }
    function y(kw) { return (grund - kw / spitze * 102).toFixed(1); } // darüber bleibt Platz für die Beschriftung
    var h = '<svg class="verlauf" viewBox="0 0 ' + breit + ' 204" xmlns="http://www.w3.org/2000/svg">';
    h += '<defs><pattern id="schraffur" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M3 0 V11" stroke="' + ROT + '" stroke-width="3"/></pattern></defs>';
    for (i = 0; i < stuecke.length; i++) {
      var teil = stuecke[i], kurve = '';
      if (teil.length < 2) { // eine Messung ganz allein: nur ein kleiner Punkt
        if (teil[0][1] > 0) { h += '<circle cx="' + x(teil[0][0]) + '" cy="' + y(teil[0][1]) + '" r="5" fill="' + ROT + '"/>'; }
        continue;
      }
      for (j = 0; j < teil.length; j++) { kurve += (j ? 'L' : 'M') + x(teil[j][0]) + ' ' + y(teil[j][1]); }
      h += '<path d="' + kurve + 'L' + x(teil[j - 1][0]) + ' ' + grund + 'L' + x(teil[0][0]) + ' ' + grund + 'Z" fill="url(#schraffur)" opacity="0.6"/>';
      h += linie(kurve, 6, ROT);
    }
    // Abends leitet quer schon der Satz darüber die Kurve ein
    if (hochkant || jetzt < unter) { h += '<text class="titel2" x="4" y="' + (hochkant ? 38 : 26) + '">Verlauf heute</text>'; }
    h += linie('M4 ' + grund + ' H' + (breit - 4), 4);
    // Mittag als Anhaltspunkt, dazu Auf- und Untergang an den Enden
    var o = ortszeit(auf);
    var mittag = Date.UTC(o.getUTCFullYear(), o.getUTCMonth(), o.getUTCDate(), 12) - (ortszeit(auf).getTime() - auf);
    h += linie('M' + x(mittag) + ' ' + (grund - 9) + ' v18', 4);
    h += '<text x="4" y="196">' + uhrzeit(auf) + '</text>';
    h += '<text x="' + x(mittag) + '" y="196" text-anchor="middle">12:00</text>';
    h += '<text x="' + (breit - 4) + '" y="196" text-anchor="end">' + uhrzeit(unter) + '</text>';
    if (laeuft && typeof s.leistungKw === 'number') {
      h += '<circle cx="' + x(jetzt) + '" cy="' + y(s.leistungKw) + '" r="13" fill="' + ROT + '" stroke="#ffffff" stroke-width="5"/>';
    }
    return h + '</svg>';
  }

  // Die Hauptaussage links: am Tag die aktuelle Leistung, nachts ein Satz, sonst die beste vorhandene Zahl.
  // So steht hier nie eine Fehlermeldung.
  function solarAussage(s, jetzt) {
    var auf = s.sonne.auf, unter = s.sonne.unter;
    if (typeof s.leistungKw === 'number' && s.leistungKw >= LEISTUNG_MIN_KW) {
      return { wert: zahl(s.leistungKw, s.leistungKw < 100 ? 1 : 0), einheit: 'kW', satz: 'liefert unsere Solaranlage gerade' };
    }
    var heute = s.heuteKwh > 0 ? s.heuteKwh : 0;
    if (jetzt < auf) { return { text: 'Die Sonne<br>macht Pause.', satz: 'Sonnenaufgang um ' + uhrzeit(auf) + ' Uhr' }; }
    if (jetzt < auf + STUNDE_MS && !heute) { return { text: 'Guten Morgen,<br>Sonne.', satz: 'Gleich fliesst wieder Strom' }; }
    if (jetzt >= unter - STUNDE_MS) {
      return { text: 'Die Sonne<br>macht Pause.', satz: heute ? 'Das war der Solarstrom von heute' : 'Morgen geht es weiter' };
    }
    var o = ortszeit(jetzt);
    if (heute) { return { wert: kwh(heute), einheit: 'kWh', satz: 'hat unser Dach heute geliefert' }; }
    if (s.monatKwh > 0) { return { wert: kwh(s.monatKwh), einheit: 'kWh', satz: 'hat unser Dach im ' + MONATE[o.getUTCMonth()] + ' geliefert' }; }
    return { text: 'Unser Dach<br>macht Strom.', satz: '' };
  }

  function htmlSolar(s, jetzt) {
    var o = ortszeit(jetzt);
    var tag = jetzt >= s.sonne.auf && jetzt < s.sonne.unter;
    var a = solarAussage(s, jetzt);
    var h = '<div class="ansicht solar"><div class="solarfeld">';
    h += '<img class="haus" src="' + HAUS_BILD + '" alt="">';
    // Sonne und Wetter: Die Wolke wandert mit der Sonne, das Schild steht daneben, auf der Seite mit mehr Platz
    var w = s.wetter || {};
    var p = sonnenbogen(tag ? (jetzt - s.sonne.auf) / (s.sonne.unter - s.sonne.auf) : 0.5);
    h += '<div class="himmelfeld" data-x="' + Math.round(p[0]) + '" data-y="' + Math.round(p[1]) + '">' + svgHimmel(s, jetzt) + svgWetter(w.art, !tag);
    if (typeof w.grad === 'number') {
      var wort = !tag && w.art === 'sonnig' ? 'klar' : w.text; // nachts scheint keine Sonne
      h += '<div class="schild ' + (p[0] < 640 ? 'rechts' : 'links') + '"><b>' + zahl(w.grad, 0) + ' °C</b>' + (wort ? '<span>' + text(wort) + '</span>' : '') + '</div>';
    }
    h += '</div>';
    h += '<div class="saussage"><div class="skicker">Strom vom eigenen Dach</div>';
    if (a.wert) { h += '<div class="swert">' + a.wert + '<span>' + a.einheit + '</span></div>'; }
    else { h += '<div class="stext">' + a.text + '</div>'; }
    if (a.satz) { h += '<div class="ssatz">' + a.satz + '</div>'; }
    h += '</div>';
    h += svgVerlauf(s, jetzt);

    var karten = [];
    if (s.heuteKwh > 0) { karten.push(['Heute', s.heuteKwh]); } // erst, wenn es etwas zu zeigen gibt
    if (typeof s.monatKwh === 'number') { karten.push([MONATE[o.getUTCMonth()], s.monatKwh]); }
    if (typeof s.jahrKwh === 'number') { karten.push(['Jahr ' + o.getUTCFullYear(), s.jahrKwh]); }
    if (typeof s.gesamtKwh === 'number') { karten.push(['Seit Inbetriebnahme', s.gesamtKwh]); }
    h += '<div class="skarten n' + karten.length + '">';
    for (var i = 0; i < karten.length; i++) {
      h += '<div class="skarte s' + (i + 1) + '"><div class="slabel">' + karten[i][0] + '</div><div class="szahl">' + kwh(karten[i][1]) + '<span>kWh</span></div></div>';
    }
    h += '</div>';
    h += '<div class="squelle">' + (s.beispiel ? 'Beispieldaten' : 'Werte: ' + text(s.herkunft || 'eigene Solaranlage')) + '</div>';
    return h + '</div></div>';
  }

  // Setzt das Wetter vor die Sonne und das Wetterschild daneben. Die Lage steht in Einheiten der Zeichnung (1'232 breit).
  function setzeSchild(ebene) {
    var feld = ebene.querySelector('.himmelfeld');
    if (!feld) { return; }
    var f = feld.offsetWidth / 1232;
    var x = +feld.getAttribute('data-x'), y = +feld.getAttribute('data-y');
    var bild = ebene.querySelector('.wetterbild');
    if (bild) {
      bild.style.left = Math.round((x - 150) * f) + 'px';
      bild.style.top = Math.round((y - 100) * f) + 'px';
      bild.style.width = Math.round(300 * f) + 'px';
      bild.style.height = Math.round(250 * f) + 'px';
    }
    var schild = ebene.querySelector('.schild');
    if (!schild) { return; }
    // Steht die Sonne tief, bleibt das Schild höher als sie: Sonst würde es das Dach zudecken
    schild.style.top = Math.round(Math.min(y * f - schild.offsetHeight / 2, 204 * f - schild.offsetHeight)) + 'px';
    schild.style.left = Math.round(schild.className.indexOf('rechts') >= 0 ? (x + 154) * f : (x - 126) * f - schild.offsetWidth) + 'px';
    // Punkte des Sonnenbogens hinter dem Schild oder knapp daneben verschwinden, ebenso einzelne Punkte,
    // die zwischen Schild und Sonne übrig bleiben
    var links = schild.offsetLeft / f - 16, rechts = links + schild.offsetWidth / f + 32;
    var oben = schild.offsetTop / f - 14, unten = oben + schild.offsetHeight / f + 28;
    var punkte = ebene.querySelectorAll('.bogenpunkt');
    var i, j;
    for (i = 0; i < punkte.length; i++) {
      var cx = +punkte[i].getAttribute('cx'), cy = +punkte[i].getAttribute('cy');
      if (cx > links && cx < rechts && cy > oben && cy < unten) { punkte[i].setAttribute('visibility', 'hidden'); }
    }
    for (i = 0; i < punkte.length; i = j + 1) {
      for (j = i; j < punkte.length && punkte[j].getAttribute('visibility') !== 'hidden'; j++) { /* Gruppe sichtbarer Punkte */ }
      if (i > 0 && j < punkte.length && j - i < 3) { while (i < j) { punkte[i++].setAttribute('visibility', 'hidden'); } }
    }
  }

  function htmlStandard() {
    return '<div class="ansicht standard"><img class="gross" src="/bild/logo-wallimann.png" alt="Wallimann"></div>';
  }

  // Schrift eines Textes verkleinern, bis er in sein Feld passt. Liefert die Grösse.
  function verkleinere(t, min) {
    var maxHoehe = parseInt(t.getAttribute('data-max'), 10) || (hochkant ? 660 : 380);
    var wortMin = parseInt(t.getAttribute('data-wort'), 10) || min; // ein langes Wort darf kleiner werden als ein langer Text
    var groesse = parseInt(window.getComputedStyle(t).fontSize, 10) || 100;
    // Zuerst: Das längste Wort soll auf eine Zeile passen. Dafür das Umbrechen im Wort ausschalten und messen,
    // ob der Text über das Feld hinausragt.
    t.style.wordWrap = 'normal';
    t.style.overflowWrap = 'normal';
    while (t.scrollWidth > t.clientWidth + 1 && groesse > wortMin) {
      groesse -= 4;
      t.style.fontSize = groesse + 'px';
    }
    if (t.scrollWidth > t.clientWidth + 1) { // selbst in der kleinsten Schrift zu lang: Nur dann darf es umbrechen
      t.style.wordWrap = '';
      t.style.overflowWrap = '';
    }
    while (t.offsetHeight > maxHoehe && groesse > min) {
      groesse -= 4;
      t.style.fontSize = groesse + 'px';
    }
    return groesse;
  }

  // Steht ein kleines Wort wie «Das» allein auf einer Zeile, hält es ein festes Leerzeichen beim nächsten Wort,
  // sofern beide auf eine Zeile passen und die Schrift dafür nicht viel kleiner wird
  function bindeKleineWorte(t, min, groesse) {
    var knoten = t.firstChild, bereich = document.createRange();
    if (!knoten) { return; }
    function hoeheBei(stelle) { // auf welcher Höhe steht dieser Buchstabe?
      bereich.setStart(knoten, stelle);
      bereich.setEnd(knoten, stelle + 1);
      return Math.round(aufBuehne(bereich.getBoundingClientRect()).top);
    }
    for (var runde = 0; runde < 3; runde++) {
      var satz = knoten.nodeValue, finde = /\S+/g, worte = [], treffer, i;
      while ((treffer = finde.exec(satz))) {
        worte.push({ wort: treffer[0], ende: finde.lastIndex, oben: hoeheBei(treffer.index) });
      }
      for (i = 0; i < worte.length - 1; i++) {
        if (KLEINES_WORT.test(worte[i].wort) && worte[i + 1].oben !== worte[i].oben && (!i || worte[i - 1].oben !== worte[i].oben)) { break; }
      }
      if (i >= worte.length - 1) { return; }
      knoten.nodeValue = satz.slice(0, worte[i].ende) + '\u00A0' + satz.slice(worte[i].ende + 1);
      var neu = verkleinere(t, min);
      if (neu < groesse * 0.8 || hoeheBei(worte[i].ende - 1) !== hoeheBei(worte[i + 1].ende - 1)) {
        knoten.nodeValue = satz;
        t.style.fontSize = groesse + 'px';
        return;
      }
      groesse = neu;
    }
  }

  function passeTextAn(ebene) {
    var teile = ebene.querySelectorAll('.passend');
    for (var i = 0; i < teile.length; i++) {
      var t = teile[i];
      var min = parseInt(t.getAttribute('data-min'), 10) || 40;
      var groesse = verkleinere(t, min);
      if (t.className.indexOf('titel') === 0) { bindeKleineWorte(t, min, groesse); }
      var runden = 0;
      // Begrüssung: Der ganze Block (Gruss, Firma, Name) muss auf den Bildschirm passen
      if (t.className.indexOf('firma') >= 0) {
        var block = t.parentNode;
        var ansicht = block.parentNode;
        var platz = hochkant ? 1250 : ansicht.clientHeight - 170;
        while (block.offsetHeight > platz && groesse > min && runden < 80) {
          groesse -= 4;
          t.style.fontSize = groesse + 'px';
          runden++;
        }
        var besuch = block.querySelector('.besuch');
        var klein = besuch ? (parseInt(window.getComputedStyle(besuch).fontSize, 10) || 92) : 0;
        while (besuch && block.offsetHeight > platz && klein > 56 && runden < 100) {
          klein -= 4;
          besuch.style.fontSize = klein + 'px';
          runden++;
        }
      }
    }
  }

  // Der runde Störer «Wir freuen uns auf Sie!» verschwindet, wenn Firma oder Name so lang sind,
  // dass sie ihn berühren würden.
  function pruefeStoerer(ebene) {
    var stoerer = ebene.querySelector('.stoerer');
    if (!stoerer || !stoerer.getBoundingClientRect || !document.createRange) { return; }
    var s = aufBuehne(stoerer.getBoundingClientRect());
    // Der Störer ist ein Kreis, um 8 Grad gedreht. Sein umschliessendes Rechteck ist darum
    // etwas grösser als der Kreis selbst (Faktor 1.129).
    var mx = (s.left + s.right) / 2, my = (s.top + s.bottom) / 2;
    var radius = (s.right - s.left) / 2 / 1.129;
    var teile = ebene.querySelectorAll('.firma, .besuch');
    for (var i = 0; i < teile.length; i++) {
      var bereich = document.createRange();
      bereich.selectNodeContents(teile[i]);
      // Jede Textzeile einzeln messen, nicht den ganzen Block
      var zeilen = bereich.getClientRects ? bereich.getClientRects() : [bereich.getBoundingClientRect()];
      for (var z = 0; z < zeilen.length; z++) {
        var t = aufBuehne(zeilen[z]);
        // Die Zeile ist höher als die Buchstaben selbst: oben und unten je 15 Prozent abziehen
        var rand = (t.bottom - t.top) * 0.15;
        var dx = mx - Math.max(t.left, Math.min(mx, t.right));
        var dy = my - Math.max(t.top + rand, Math.min(my, t.bottom - rand));
        if (dx * dx + dy * dy < radius * radius * 1.12) {
          stoerer.style.display = 'none';
          return;
        }
      }
    }
  }

  // Bild der News setzen. Es füllt sein Feld, wenn es dafür nicht zu stark vergrössert werden muss
  // und genug davon sichtbar bleibt. Sonst erscheint es ganz, und rundherum liegt dasselbe Bild
  // unscharf im Hintergrund. Quer ist das Feld der ganze Bildschirm. Hochkant ist es zuerst der
  // ganze Bildschirm (für Bilder im Hochformat), dann die oberen zwei Drittel.
  function setzeBild(ebene, folie, bild) {
    var feld = ebene.querySelector('.bildfeld');
    var div = ebene.querySelector('.bild');
    var hinten = ebene.querySelector('.hinten');
    var ansicht = ebene.querySelector('.ansicht');
    if (!feld || !div || !ansicht) { return; }
    var adresse = 'url("' + folie.daten.bild + '")';
    div.style.backgroundImage = adresse;
    // Der unscharfe Hintergrund kostet Rechenzeit. Es gibt ihn nur, wenn er zu sehen ist.
    var mitRand = function () {
      if (ansicht.className.indexOf('mitrand') < 0) { ansicht.className += ' mitrand'; }
      if (hinten) { hinten.style.backgroundImage = adresse; }
    };
    var b = bild.naturalWidth || bild.width || folie.daten.bildBreite || 0;
    var h = bild.naturalHeight || bild.height || folie.daten.bildHoehe || 0;
    var fb = feld.clientWidth;
    var hoehen = hochkant ? [ansicht.clientHeight, feld.clientHeight] : [feld.clientHeight];
    if (!b || !h || !fb || !hoehen[0]) { if (hochkant) { mitRand(); } return; }
    var fh, decken, ganz;
    for (var i = 0; i < hoehen.length; i++) {
      fh = hoehen[i];
      decken = Math.max(fb / b, fh / h);   // Faktor, mit dem das Bild das Feld füllt
      ganz = Math.min(fb / b, fh / h);     // Faktor, mit dem das Bild ganz ins Feld passt
      if (decken <= BILD_MAX_VERGROESSERN && ganz / decken >= BILD_MIN_SICHTBAR) {
        feld.style.height = fh + 'px';      // Feld füllen
        if (hochkant && i === 0 && ansicht.className.indexOf('ganzschirm') < 0) { ansicht.className += ' ganzschirm'; }
        if (hochkant && i > 0) { mitRand(); } // unter dem Bild bleibt ein Drittel frei
        return;
      }
    }
    mitRand();
    var f = Math.min(ganz, BILD_MAX_VERGROESSERN);
    div.className = 'bild ganz';
    div.style.backgroundSize = Math.round(b * f) + 'px ' + Math.round(h * f) + 'px';
  }

  // Kopfzeile passend zur Ansicht: über News und Agenda durchsichtig, sonst weiss mit Logo.
  // Die Solar-Seite ist immer im hellen Wallimann-Design, auch wenn für die Begrüssung ein anderes gewählt ist.
  function setzeRahmen(folie, ohneBild) {
    var k = 'rahmen';
    if (folie && folie.art === 'news') { k = 'rahmen voll ' + (ohneBild ? 'vblau' : 'vnews'); }
    if (folie && folie.art === 'agenda') { k = 'rahmen voll vblau'; }
    if (folie && folie.art === 'solar') { k = 'rahmen vsolar'; }
    if (folie && folie.art === 'standard') { k = 'rahmen vstandard'; }
    if (el('rahmen').className !== k) { el('rahmen').className = k; }
  }

  var ebenenLauf = 0;

  function zeigeEbene(html, folie) {
    var neu = obenA ? el('ebeneB') : el('ebeneA');
    var alt = obenA ? el('ebeneA') : el('ebeneB');
    // Wird eine Ansicht neu aufgebaut, bevor die Bilder der vorherigen geladen sind, zählt nur die neuste
    var lauf = ++ebenenLauf;
    neu.innerHTML = html;
    try { passeTextAn(neu); pruefeStoerer(neu); setzeSchild(neu); } catch (e) { /* alter Browser: Text bleibt in Standardgrösse */ }

    function einblenden() {
      if (lauf !== ebenenLauf) { return; }
      neu.className = 'ebene sichtbar';
      alt.className = 'ebene';
      obenA = !obenA;
      setzeRahmen(folie, !!neu.querySelector('.ohnebild'));
      // Die Seite steht ab jetzt ihre volle Zeit, auch wenn das Laden des Bildes gedauert hat
      naechsterWechsel = laufzeit() + standzeitMs;
      window.clearTimeout(wechselUhr);
      wechselUhr = window.setTimeout(takt, standzeitMs + 20); // der Takt allein käme bis zu eine Sekunde zu spät
      zeigeLeiste();
      ladeVoraus();
      // Die alte Ebene leeren, sobald sie ausgeblendet ist. Hat unterdessen die nächste Seite begonnen, steht
      // deren Inhalt schon in dieser Ebene (sie wartet vielleicht noch auf ihr Bild) und muss bleiben.
      window.setTimeout(function () { if (lauf === ebenenLauf && alt.className === 'ebene') { alt.innerHTML = ''; } }, 1500);
    }

    if (folie && folie.art === 'news' && folie.daten.bild) {
      var fertig = false;
      var bild = new Image();
      var weiter = function (ok) {
        if (fertig || lauf !== ebenenLauf) { return; }
        fertig = true;
        if (ok) {
          try { setzeBild(neu, folie, bild); } catch (e) { /* egal */ }
        } else {
          var a = neu.querySelector('.ansicht');
          if (a) { a.className = 'ansicht news ohnebild'; try { passeTextAn(neu); } catch (e) { /* egal */ } }
        }
        einblenden();
      };
      bild.onload = function () { weiter(true); };
      bild.onerror = function () { weiter(false); };
      window.setTimeout(function () { weiter(false); }, 4000);
      bild.src = folie.daten.bild;
    } else if (folie && folie.art === 'agenda') {
      // Die Bilder der Veranstaltungen laden. Eingeblendet wird, sobald alle da sind, spätestens nach 3 Sekunden.
      var felder = neu.querySelectorAll('.kbild');
      var offen = 0;
      var gezeigt = false;
      var zeige = function () { if (!gezeigt) { gezeigt = true; einblenden(); } };
      var lade = function (feld, adresse) {
        var b = new Image();
        var erledigt = false;
        var ende = function (ok) {
          if (erledigt) { return; }
          erledigt = true;
          if (ok) { feld.style.backgroundImage = 'url("' + adresse + '")'; } else { feld.parentNode.className += ' ohne'; }
          offen--;
          if (offen <= 0) { zeige(); }
        };
        b.onload = function () { ende(true); };
        b.onerror = function () { ende(false); };
        b.src = adresse;
      };
      for (var i = 0; i < felder.length; i++) { if (folie.daten[i] && folie.daten[i].bild) { offen++; } }
      if (!offen) { zeige(); }
      for (var j = 0; j < felder.length; j++) { if (folie.daten[j] && folie.daten[j].bild) { lade(felder[j], folie.daten[j].bild); } }
      window.setTimeout(zeige, 3000);
    } else if (folie && folie.art === 'solar') {
      // Erst einblenden, wenn die Zeichnung des Hauses da ist, spätestens nach 3 Sekunden
      var haus = new Image();
      var bereit = false;
      var los = function () { if (!bereit) { bereit = true; einblenden(); } };
      haus.onload = los;
      haus.onerror = los;
      window.setTimeout(los, 3000);
      haus.src = HAUS_BILD;
    } else {
      einblenden();
    }
  }

  // Die Bilder der nächsten Seite schon jetzt laden, damit der Wechsel pünktlich kommt
  function ladeVoraus() {
    var f = folien.length > 1 ? folien[(position + 1) % folien.length] : null;
    var i, bilder = !f ? [] : f.art === 'news' ? [f.daten] : f.art === 'agenda' ? f.daten : f.art === 'solar' ? [{ bild: HAUS_BILD }] : [];
    voraus = [];
    for (i = 0; i < bilder.length; i++) {
      if (bilder[i].bild) { var b = new Image(); b.src = bilder[i].bild; voraus.push(b); }
    }
  }

  // Die Zeitleiste unten läuft einmal von links nach rechts durch, solange die Seite steht. Ist sie voll,
  // kommt die nächste Seite. Bei einer einzigen Seite gibt es keine Leiste.
  function zeigeLeiste() {
    var feld = el('leiste');
    feld.innerHTML = folien.length > 1 ? '<div class="lauf"></div>' : '';
    feld.className = folien.length > 1 ? 'leiste an' : 'leiste';
    var lauf = feld.firstChild;
    if (lauf && lauf.offsetWidth) { // das Lesen der Breite sorgt dafür, dass die Leiste bei null beginnt
      var s = lauf.style;
      s.webkitTransition = '-webkit-transform ' + standzeitMs + 'ms linear';
      s.transition = 'transform ' + standzeitMs + 'ms linear';
      s.webkitTransform = 'scaleX(1)';
      s.transform = 'scaleX(1)';
    }
  }

  // ---------- Abspielliste ----------

  function aktiveBegruessungen(jetzt) {
    if (demo) { return begruessungen; }
    if (letzterErfolg === null || laufzeit() - letzterErfolg > FRISCH_MS) { return []; }
    var aus = [];
    for (var i = 0; i < begruessungen.length; i++) {
      var b = begruessungen[i];
      if (jetzt >= b.von && jetzt < b.bis) { aus.push(b); }
    }
    return aus;
  }

  function solarGueltig(jetzt) {
    var s = daten && daten.solar;
    if (!s || !s.sonne || !(s.sonne.unter > s.sonne.auf)) { return null; } // ohne Tageszeiten lässt sich die Seite nicht zeichnen
    if (demo) { return s; }
    if (typeof s.zeit !== 'number' || jetzt - s.zeit > SOLAR_MAX_ALTER_MS) { return null; }
    return s;
  }

  function baueFolien(jetzt) {
    var liste = [];
    var begr = aktiveBegruessungen(jetzt);
    var neuerModus;
    var i;
    if (begr.length) {
      neuerModus = 'begruessung';
      for (i = 0; i < begr.length; i++) { liste.push({ art: 'begruessung', id: 'b' + i + '|' + begr[i].firma + '|' + (begr[i].name || ''), daten: begr[i] }); }
    } else if (demo || inBetriebszeit(jetzt)) {
      neuerModus = 'inhalt';
      var news = (daten && daten.news) || [];
      var solar = solarGueltig(jetzt);
      var nach = einstellungen().solarNachArtikeln;
      // Agenda: nur Veranstaltungen, die heute noch nicht vorbei sind, höchstens vier auf einer Seite
      var heute = heuteIso(jetzt);
      var alleAgenda = (daten && daten.agenda) || [];
      var nachAgenda = einstellungen().agendaNachArtikeln;
      var agenda = [];
      var mehrAgenda = !!(daten && daten.agendaMehr);
      var kennungAgenda = 'a' + heute + (mehrAgenda ? '+' : '');
      for (i = 0; i < alleAgenda.length && agenda.length < 4 && nachAgenda > 0; i++) {
        if (alleAgenda[i] && alleAgenda[i].von && String(alleAgenda[i].bis || alleAgenda[i].von) >= heute) {
          agenda.push(alleAgenda[i]);
          kennungAgenda += '|' + alleAgenda[i].id + (alleAgenda[i].bild ? 'b' : '');
        }
      }
      // Reihenfolge: zwei News, die Agenda, zwei News, der Solarstrom, zwei News, die Agenda und so weiter.
      // Fallen Agenda und Solarstrom auf dieselbe Stelle, kommt der Solarstrom. So folgen bei genug News
      // nie zwei solche Seiten direkt aufeinander.
      for (i = 0; i < news.length; i++) {
        liste.push({ art: 'news', id: 'n' + news[i].id + (news[i].bild ? 'b' : ''), daten: news[i] });
        if (solar && (i + 1) % nach === 0) {
          liste.push({ art: 'solar', id: 's' + i, daten: solar });
        } else if (agenda.length && (i + 1) % nachAgenda === 0) {
          liste.push({ art: 'agenda', id: kennungAgenda, daten: agenda, heute: heute, mehr: mehrAgenda });
        }
      }
      // Gibt es weniger News als der Abstand verlangt, kommt die Agenda einmal am Schluss
      if (agenda.length && news.length < nachAgenda) { liste.push({ art: 'agenda', id: kennungAgenda, daten: agenda, heute: heute, mehr: mehrAgenda }); }
      if (solar && news.length < nach) { liste.push({ art: 'solar', id: 's', daten: solar }); }
      if (!liste.length) { liste.push({ art: 'standard', id: 'standard', daten: null }); }
    } else {
      neuerModus = 'schwarz';
    }
    return { modus: neuerModus, liste: liste };
  }

  function kennung(liste) {
    var s = [];
    for (var i = 0; i < liste.length; i++) { s.push(liste[i].id); }
    return s.join(',');
  }

  // Was auf einer einzigen Seite steht, zum Vergleichen
  function inhaltVon(liste) { return liste.length === 1 && liste[0].daten ? JSON.stringify(liste[0].daten) : ''; }

  function zeigeFolie() {
    var f = folien[position];
    if (!f) { return; }
    var html;
    if (f.art === 'begruessung') { html = htmlBegruessung(f.daten); }
    else if (f.art === 'news') { html = htmlNews(f.daten); }
    else if (f.art === 'agenda') { html = htmlAgenda(f.daten, f.heute, f.mehr); }
    else if (f.art === 'solar') { html = htmlSolar(f.daten, serverJetzt()); }
    else { html = htmlStandard(); }
    var dauer = einstellungen().dauerAnsichtSek;
    if (f.art === 'begruessung') { dauer = einstellungen().dauerBesuchSek; }
    if (f.art === 'agenda' || f.art === 'solar') { dauer = einstellungen().dauerAgendaSek; } // hier gibt es mehr zu lesen
    standzeitMs = dauer * 1000;
    naechsterWechsel = laufzeit() + standzeitMs;
    zeigeEbene(html, f);
  }

  function takt() {
    letzterTakt = laufzeit();
    var jetzt = serverJetzt();
    zeigeUhr();
    setzeDesign();
    passeGroesseAn();

    var plan = baueFolien(jetzt);
    var neu = kennung(plan.liste);

    if (plan.modus !== modus) {
      modus = plan.modus;
      el('schwarz').className = modus === 'schwarz' ? 'schwarz an' : 'schwarz';
      folien = plan.liste;
      folienSchluessel = neu;
      position = 0;
      if (modus !== 'schwarz') { zeigeFolie(); }
      return;
    }
    if (modus === 'schwarz') { return; }

    if (modus === 'begruessung' && neu !== folienSchluessel) {
      // Besuch dazugekommen oder weggefallen: sofort neu aufbauen
      folien = plan.liste;
      folienSchluessel = neu;
      position = 0;
      zeigeFolie();
      return;
    }

    if (folien.length === 1 && folien[0].art === 'standard' && neu !== folienSchluessel) {
      // Bisher gab es nichts zu zeigen, jetzt sind Inhalte da: sofort wechseln
      folien = plan.liste;
      folienSchluessel = neu;
      position = 0;
      zeigeFolie();
      return;
    }

    if (halt) { return; }
    if (laufzeit() < naechsterWechsel) { return; }

    // Beim Wechsel immer die neuste Liste übernehmen, auch wenn dieselben Seiten darin stehen:
    // Nur so zeigt die Solar-Seite die Werte von jetzt. An derselben Stelle geht es weiter.
    var geaendert = neu !== folienSchluessel || inhaltVon(plan.liste) !== inhaltVon(folien);
    folien = plan.liste;
    folienSchluessel = neu;
    if (folien.length <= 1) {
      // Eine einzige Seite bleibt stehen. Neu gezeichnet wird sie, wenn die Liste oder ihr Inhalt sich
      // geändert hat, und die Solar-Seite immer, damit ihre Werte stimmen.
      position = 0;
      if (geaendert || (folien[0] && folien[0].art === 'solar')) { zeigeFolie(); }
      else { naechsterWechsel = laufzeit() + 5000; }
      return;
    }
    if (position >= folien.length) { position = -1; }
    position = (position + 1) % folien.length;
    zeigeFolie();
  }

  // ---------- Daten holen ----------

  function uebernimm(antwort, vomSpeicher) {
    daten = {
      zone: antwort.zone || (daten && daten.zone) || null,
      news: antwort.news || [],
      agenda: antwort.agenda || [],
      agendaMehr: !!antwort.agendaMehr,
      solar: antwort.solar || null,
      einstellungen: antwort.einstellungen || (daten && daten.einstellungen) || null
    };
    if (!vomSpeicher) {
      begruessungen = antwort.begruessungen || [];
      zeitAnker = { server: antwort.zeit, laufzeit: laufzeit() };
      letzterErfolg = laufzeit();
      // Auf dem Gerät gespeichert werden nur die Felder von «daten» oben, nie Namen von Besuchen
      merke('daten', daten);
      pruefeVersion(antwort.version);
    }
  }

  function hole() {
    if (demo || !schluessel || gesperrt) { return; }
    var x = new XMLHttpRequest();
    var erledigt = false;
    var uhr = window.setTimeout(function () {
      if (!erledigt) { erledigt = true; try { x.abort(); } catch (e) { /* egal */ } }
    }, ABFRAGE_TIMEOUT_MS);
    x.onreadystatechange = function () {
      if (x.readyState !== 4 || erledigt) { return; }
      erledigt = true;
      window.clearTimeout(uhr);
      if (x.status === 200) {
        try {
          var a = JSON.parse(x.responseText);
          if (a && a.ok) { uebernimm(a, false); }
        } catch (e) { /* kaputte Antwort: alte Daten behalten */ }
      } else if (x.status === 401 || x.status === 403) {
        // Schlüssel falsch oder gewechselt: nichts mehr zeigen ausser dem Logo
        gesperrt = true;
        daten = null;
        begruessungen = [];
        merke('daten', null);
        window.setTimeout(function () { gesperrt = false; }, 10 * 60 * 1000);
      }
    };
    try {
      x.open('GET', '/api/anzeige?t=' + new Date().getTime(), true);
      x.setRequestHeader('X-Anzeige-Schluessel', schluessel);
      x.send(null);
    } catch (e) { erledigt = true; window.clearTimeout(uhr); }
  }

  // ---------- Selbstheilung ----------

  // Merkt sich, wann zuletzt neu geladen wurde. Der Fenstername (window.name) übersteht ein Neuladen
  // auch in Browsern ohne Speicher. So kann die Anzeige nie in eine Schleife von Neuladen geraten.
  function liesNeuladen() {
    var aus = {};
    try {
      var roh = String(window.name || '');
      if (roh.indexOf('empfang:') === 0) { aus = JSON.parse(roh.substring(8)) || {}; }
    } catch (e) { aus = {}; }
    return aus;
  }

  function darfNeuLaden(grund, abstandMs) {
    var jetzt = new Date().getTime();
    var gemerkt = liesNeuladen();
    var letzte = Math.max(+gemerkt[grund] || 0, +lies('neuladen.' + grund) || 0);
    if (jetzt - letzte < abstandMs && jetzt >= letzte) { return false; }
    // Zusätzlich: höchstens ein Neuladen pro Minute, egal aus welchem Grund
    var irgendeins = Math.max(+gemerkt.alle || 0, +lies('neuladen.alle') || 0);
    if (jetzt - irgendeins < 60000 && jetzt >= irgendeins) { return false; }
    gemerkt[grund] = jetzt;
    gemerkt.alle = jetzt;
    try { window.name = 'empfang:' + JSON.stringify(gemerkt); } catch (e) { /* egal */ }
    merke('neuladen.' + grund, jetzt);
    merke('neuladen.alle', jetzt);
    return true;
  }

  function ladeNeu(grund, abstandMs) {
    if (demo) { return; }
    if (!darfNeuLaden(grund, abstandMs)) { return; }
    try { window.location.reload(); } catch (e) { /* egal */ }
  }

  function pruefeVersion(version) {
    if (!version) { return; }
    if (geladeneVersion === null) { geladeneVersion = version; return; }
    if (version !== geladeneVersion && !versionsUhr) {
      // Neue Fassung veröffentlicht: Die Seite holt sie von selbst, aber erst nach 2 Minuten.
      // Bis dahin ist sie auf allen Servern von Cloudflare angekommen.
      versionsUhr = window.setTimeout(function () { versionsUhr = null; ladeNeu('version', 10 * 60 * 1000); }, 2 * 60 * 1000);
    }
  }

  function wache() {
    // Hängt der Takt länger als 90 Sekunden, lädt sich die Seite neu
    if (laufzeit() - letzterTakt > 90 * 1000) { ladeNeu('haenger', 5 * 60 * 1000); return; }
    // Einmal pro Nacht frisch laden, aber nur wenn die Verbindung steht
    var o = ortszeit(serverJetzt());
    if (o.getUTCHours() === 3 && o.getUTCMinutes() >= 30 && o.getUTCMinutes() < 35 &&
        letzterErfolg !== null && laufzeit() - letzterErfolg < FRISCH_MS) {
      ladeNeu('nacht', 6 * 60 * 60 * 1000);
    }
  }

  window.onerror = function () {
    window.setTimeout(function () { ladeNeu('fehler', 5 * 60 * 1000); }, 15000);
    return true; // keine Fehlermeldung auf dem Bildschirm
  };

  // ---------- Vollbild ----------

  // Ein Druck auf OK an der Fernbedienung (oder ein Klick) schaltet auf Vollbild, falls der Browser das kann.
  // Von selbst darf eine Seite das nicht, der Browser verlangt dafür eine Eingabe.
  function vollbild() {
    try {
      var d = document.documentElement;
      if (document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement) { return; }
      var f = d.requestFullscreen || d.webkitRequestFullscreen || d.webkitRequestFullScreen || d.mozRequestFullScreen;
      if (!f) { return; }
      var zusage = f.call(d);
      if (zusage && zusage['catch']) { zusage['catch'](function () { /* abgelehnt: egal */ }); }
    } catch (e) { /* alter Browser */ }
  }

  // ---------- Start ----------

  function leseSchluessel() {
    var h = window.location.hash || '';
    var m = /[#&]k=([^&]+)/.exec(h);
    var k = m ? decodeURIComponent(m[1]) : (h.length > 12 && h.indexOf('=') < 0 ? h.substring(1) : null);
    if (k) { merke('schluessel', k); return k; }
    return lies('schluessel');
  }

  function start() {
    // Nie unverschlüsselt: Sonst ginge der geheime Schlüssel offen übers Netz. Ausnahme: lokales Testen.
    var ort = window.location;
    if (ort.protocol === 'http:' && ort.hostname !== 'localhost' && ort.hostname !== '127.0.0.1') {
      ort.replace('https://' + ort.host + ort.pathname + ort.search + ort.hash);
      return;
    }
    passeGroesseAn();
    window.onresize = passeGroesseAn;

    if (demo && typeof window.EMPFANG_DEMO === 'function') {
      var d = window.EMPFANG_DEMO(demo);
      daten = { zone: d.zone, news: d.news, agenda: d.agenda || [], agendaMehr: d.agendaMehr, solar: d.solar, einstellungen: d.einstellungen };
      begruessungen = d.begruessungen;
      zeitAnker = { server: d.zeit, laufzeit: laufzeit() };
    } else {
      schluessel = leseSchluessel();
      var alt = lies('daten');
      if (alt) { uebernimm(alt, true); }
    }

    if (document.addEventListener) {
      document.addEventListener('click', vollbild, false);
      document.addEventListener('keydown', vollbild, false);
    }

    takt();
    // Sobald die Schriften geladen sind, die erste Ansicht neu zeichnen: Erst dann stimmen die Masse
    // für das Einpassen langer Texte.
    var neuZeichnen = function () { if (modus && modus !== 'schwarz' && folien[position]) { zeigeFolie(); } };
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(neuZeichnen);
    } else {
      window.setTimeout(neuZeichnen, 2500);
    }
    window.setInterval(takt, 1000);
    window.setInterval(hole, ABFRAGE_MS);
    window.setInterval(wache, 20000);
    if (!halt) { window.setInterval(verschiebe, VERSCHIEBEN_MS); }
    hole();

    // Offline-Speicher: Die Seite legt sich selbst im Browser ab, wenn er das kann
    if (!demo && 'serviceWorker' in navigator) {
      try { navigator.serviceWorker.register('/sw.js'); } catch (e) { /* alter Browser */ }
    }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start); }
  else { start(); }
})();
