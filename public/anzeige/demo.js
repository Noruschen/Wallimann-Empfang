/*
  Beispieldaten für die Vorschau der Anzeige ohne Server.
  Aufruf: /anzeige/?demo=alles (News, Agenda und Solarstrom im Wechsel), ?demo=news, ?demo=agenda,
          ?demo=begruessung, ?demo=standard, ?demo=solar (am Vormittag)
          Solar in anderen Lagen: solarmittag, solarmorgen, solarabend, solarregen, solarohnewert
  Zusätze: &design=1 bis 4 (Design wählen), &halt=1 (erste Ansicht stehen lassen),
           &drehung=90 oder 270 (Inhalt für einen hochkant montierten Fernseher drehen)

  Alle Firmen und Personen in den Begrüssungen sind erfunden. Die Artikel sind zehn Beispiele
  von michelnews.ch vom 24. und 25.11.2026, die Agenda zeigt Veranstaltungen von dort mit Stand
  25.11.2026. Die Bilder werden direkt von michelnews.ch geladen. Die Solarwerte sind erfunden.
*/
window.EMPFANG_DEMO = function (art) {
  var b = 'https://michelnews.ch/fileadmin/';
  var p = b + '_processed_/';
  var news = [
    { id: 1, titel: '6000 Franken für zwei Vereine aus Gunzwil', ort: 'Gunzwil', rubrik: 'Mosaik', datum: '25.11.2026',
      bild: p + 'f/0/csm_VOI_Berom%C3%BCnster-SVKT-Gunzwil_a47b02465a.jpeg', bildBreite: 1200, bildHoehe: 900 },
    { id: 2, titel: 'Mit dem Chlaus-Höck das 90jährige Jubiläumsjahr abgeschlossen', ort: 'Rickenbach', rubrik: 'Vereinsleben', datum: '25.11.2026',
      bild: p + 'e/e/csm_Bild_1_9764b3892c.jpg', bildBreite: 1200, bildHoehe: 900 },
    { id: 3, titel: 'Neues Ehrenmitglied aus Beromünster', ort: 'Kanton Luzern', rubrik: 'Sport', datum: '25.11.2026',
      bild: p + 'a/f/csm_KathrinBecker_6338_1f1a52f9f1.jpg', bildBreite: 721, bildHoehe: 554 },
    { id: 4, titel: 'Einstimmigkeit an der Kirchgemeindeversammlung', ort: 'Beromünster', rubrik: 'Religion', datum: '25.11.2026',
      bild: b + 'user_upload/News-Artikel/2026/KW48/Einstimmigkeit_an_der_Kirchgemeindeversammlung/Budgetversammlung2026.jpg', bildBreite: 810, bildHoehe: 1080 },
    { id: 5, titel: 'Unangemeldete Brandschutzkontrollen', ort: 'Kanton Luzern', rubrik: 'Blaulicht', datum: '25.11.2026',
      bild: p + '8/7/csm_Unangemeldete_Brandschutzkontrollen__Rettungszeichen_Feuerl%C3%B6scher_5aff5e55ae.png', bildBreite: 1200, bildHoehe: 800 },
    { id: 6, titel: 'Zauberhafte Stimmung am Räbeliechtli-Umzug', ort: 'Beromünster', rubrik: 'Vereinsleben', datum: '24.11.2026',
      bild: p + 'a/1/csm_Zauberhafte_Stimmung_am_R%C3%A4beliechtli-Umzug_R%C3%A4beliechtli_26_c4423418e9.jpeg', bildBreite: 1200, bildHoehe: 900 },
    { id: 7, titel: 'Grenzenloses Abenteuer im Europapark erlebt', ort: 'Beromünster', rubrik: 'Sport', datum: '24.11.2026',
      bild: p + '3/e/csm_9S0A8586_f128202b52.jpg', bildBreite: 1200, bildHoehe: 800 },
    { id: 8, titel: 'Erfolgreiches Pilotprojekt geht zu Ende', ort: 'Eich', rubrik: 'Aus der Gemeinde', datum: '24.11.2026',
      bild: p + '1/8/csm_20250527_095538_c2ac6fd049.jpg', bildBreite: 1200, bildHoehe: 555 },
    { id: 9, titel: 'Männerriege Rickenbach feiert Turniersieg', ort: 'Rickenbach', rubrik: 'Sport', datum: '24.11.2026',
      bild: p + '5/4/csm_01_8a140bf472.jpg', bildBreite: 1200, bildHoehe: 730 },
    { id: 10, titel: '«Eine Messerspitze Safran» mit Michelsämter Note', ort: 'Beromünster', rubrik: 'Kultur', datum: '24.11.2026',
      bild: p + 'a/f/csm_Arancini_039_8ccb1cf1a4.jpg', bildBreite: 720, bildHoehe: 600 }
  ];
  var agenda = [
    { id: 'a1', titel: 'Lesung mit Laura Vogt aus «Das Jahr des Kalks»', ort: 'Beromünster', rubrik: 'Kultur', von: '2026-11-26', bis: '2026-11-26',
      bild: p + '9/e/csm_laura-vogt_hannes_thalmann_bb147cb56e.jpeg' },
    { id: 'a2', titel: 'Christmas in Beromünster', ort: 'Beromünster', rubrik: 'Kultur', von: '2026-11-28', bis: '2026-11-28',
      bild: p + 'a/7/csm_FINAL-Werbebanner-weiss-langer-Kupfer-Turmhelm-ohne-Ziegel_04_5c28f6e42d.png' },
    { id: 'a3', titel: 'Adventsmarkt', ort: 'Beromünster', rubrik: 'Sonstiges', von: '2026-11-28', bis: '2026-11-28',
      bild: p + '8/0/csm_Adventsmarkt-26_Karussell_Bild1_01_c69e545671.png' },
    { id: 'a4', titel: 'Adventskonzert 2026', ort: 'Beromünster', rubrik: 'Musik', von: '2026-11-29', bis: '2026-11-29',
      bild: p + '3/2/csm_adventskonzert-mgberom%C3%BCnster-2025-kw49-14_6120ba25d4.jpg' }
  ];
  // Schwierige Fälle für die Agenda: sehr langer Titel in Grossbuchstaben, Zeitraum, kein Bild
  var agendaSchwierig = [
    { id: 'b1', titel: 'BLECHWEIHNACHTEN AM ADVENTSZAUBER IM DEMENZENTRUM', ort: 'Rickenbach LU', rubrik: 'Musik', von: '2026-11-25', bis: '2026-11-25',
      bild: p + 'e/b/csm_Logo_18.03.2025_03_a22339cae1.jpg' },
    { id: 'b2', titel: 'Geboren werden', ort: 'Beromünster', rubrik: 'Kultur', von: '2026-10-10', bis: '2026-11-29', bild: null },
    { id: 'b3', titel: 'Heimrunde Unihockey Beromünster, Junioren/innen E', ort: 'Beromünster', rubrik: 'Sport & Freizeit', von: '2026-11-28', bis: '2026-11-29',
      bild: p + 'a/b/csm_Teamfotos_STV_Berom_C3_BCnster_2026-13_01_577ba020b4.jpg' }
  ];
  // Erfundene Solarwerte für den 25.11.2026: eine Glockenkurve mit ein paar Wolken.
  // Sonnenaufgang 07:45, Sonnenuntergang 16:43 (Zürcher Zeit, eine Stunde vor UTC)
  function solarUm(stunde, minute, wetter) {
    var auf = Date.UTC(2026, 10, 25, 6, 45), unter = Date.UTC(2026, 10, 25, 15, 43);
    var jetzt = Date.UTC(2026, 10, 25, stunde - 1, minute);
    var wolken = [1, 0.96, 0.9, 1, 0.97, 0.72, 0.6, 0.88, 1, 0.98, 1, 0.95, 0.78, 0.9, 1, 0.97, 1, 0.93];
    // Bei schlechtem Wetter liefert die Anlage weniger
    var licht = { bewoelkt: 0.6, regen: 0.25, schnee: 0.2, gewitter: 0.3, nebel: 0.35 }[wetter ? wetter.art : ''] || 1;
    function kw(ms) {
      if (ms <= auf || ms >= unter) { return 0; }
      return Math.round(21.6 * licht * Math.pow(Math.sin(Math.PI * (ms - auf) / (unter - auf)), 1.35) * wolken[Math.floor((ms - auf) / 900000) % wolken.length] * 1000) / 1000;
    }
    var verlauf = [], summe = 0;
    for (var ms = auf + 900000; ms < unter && ms <= jetzt; ms += 900000) { verlauf.push([ms, kw(ms)]); summe += kw(ms) / 4; }
    var tag = jetzt > auf && jetzt < unter;
    return {
      zeit: 0, beispiel: true, leistungKw: tag ? kw(jetzt) : null,
      heuteKwh: Math.round(summe * 10) / 10, monatKwh: 742.3, jahrKwh: 24180, gesamtKwh: 251340,
      verlauf: verlauf, sonne: { auf: auf, unter: unter }, wetter: wetter || { grad: 6, art: 'leichtbewoelkt', text: 'leicht bewölkt' },
      um: jetzt
    };
  }
  var besuche = [
    { von: 0, bis: 9e15, firma: 'Muster Verpackungen AG', name: 'Frau Anna Beispiel' },
    { von: 0, bis: 9e15, firma: 'Beispiel Handwerk GmbH', name: null }
  ];

  // Mittwoch, 25.11.2026, 09:42 Zürcher Zeit (Winterzeit, eine Stunde vor UTC)
  var d = {
    zeit: Date.UTC(2026, 10, 25, 8, 42, 0),
    zone: { versatzMin: 60, wechsel: null },
    einstellungen: { dauerAnsichtSek: 12, dauerBesuchSek: 10, solarNachArtikeln: 4, agendaNachArtikeln: 2, dauerAgendaSek: 20, design: 1, drehung: 0, betrieb: { tage: [1, 2, 3, 4, 5, 6, 7], von: '00:00', bis: '23:59' } },
    begruessungen: [],
    news: [],
    agenda: [],
    agendaMehr: true,
    solar: null
  };
  if (art === 'begruessung') { d.begruessungen = [besuche[0]]; }
  else if (art === 'begruessung2') { d.begruessungen = besuche; }
  else if (art === 'begruessunglang') { d.begruessungen = [{ von: 0, bis: 9e15, firma: 'Genossenschaft für nachhaltige Verpackungslösungen Zentralschweiz', name: 'Herr Dr. Maximilian von Beispielhausen' }]; }
  else if (art === 'news') { d.news = news; d.agenda = agenda; }
  else if (art === 'nurnews') { d.news = news; }
  else if (art === 'agenda') { d.agenda = agenda; }
  else if (art === 'agendaschwierig') { d.agenda = agendaSchwierig; d.agendaMehr = false; }
  else if (art === 'newsklein') { d.news = [news[9]]; }
  else if (art === 'newshoch') { d.news = [news[3]]; }
  else if (art === 'newsohnebild') { d.news = [{ id: 99, titel: 'Gemeindeversammlung genehmigt das Budget 2027 ohne Gegenstimme', ort: 'Beromünster', rubrik: 'Politik', datum: '25.11.2026', bild: null }]; }
  else if (art === 'solar') { d.solar = solarUm(9, 42); }
  else if (art === 'solarmittag') { d.solar = solarUm(12, 10, { grad: 9, art: 'sonnig', text: 'sonnig' }); }
  else if (art === 'solarnachmittag') { d.solar = solarUm(15, 5); }
  else if (art === 'solarmorgen') { d.solar = solarUm(7, 12, { grad: -3, art: 'nebel', text: 'Nebel' }); }
  else if (art === 'solarabend') { d.solar = solarUm(17, 40, { grad: 3, art: 'bewoelkt', text: 'bewölkt' }); }
  else if (art === 'solarregen') { d.solar = solarUm(10, 30, { grad: 7, art: 'regen', text: 'leichter Regen' }); }
  else if (art === 'solarschnee') { d.solar = solarUm(13, 20, { grad: -1, art: 'schnee', text: 'Schneefall' }); }
  else if (art === 'solargewitter') { d.solar = solarUm(14, 20, { grad: 21, art: 'gewitter', text: 'Gewitter' }); }
  else if (art === 'solarnebel') { d.solar = solarUm(9, 10, { grad: 2, art: 'nebel', text: 'Nebel' }); }
  else if (art === 'solarohnewert') { d.solar = solarUm(11, 20); d.solar.leistungKw = null; }
  else if (art === 'standard') { /* nichts: ruhige Standardfolie */ }
  else { d.news = news; d.agenda = agenda; d.solar = solarUm(9, 42); }
  if (d.solar) { d.zeit = d.solar.um; } // die Uhr der Vorschau passt zu den Solarwerten
  return d;
};
