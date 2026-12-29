# Empfangsbildschirm Wallimann

Eine kleine Website für den Fernseher am Empfang der Wallimann Druck AG. Sie läuft im Vollbild und wechselt zwischen vier Ansichten: Begrüssung von Besuch, die neusten Artikel von michelnews.ch, die Agenda von michelnews.ch und der Solarstrom der eigenen Anlage. Ohne Besuch laufen zwei Artikel, dann die Agenda mit den nächsten vier Veranstaltungen, dann zwei Artikel, dann der Solarstrom.

**Stand 29.12.2026:** Die Website ist unter `https://empfang.wallimann.workers.dev` veröffentlicht. Ohne geheimen Schlüssel und ohne Passwort gibt sie nichts heraus. Frei zugänglich sind nur die Testseite für den Fernseher (`/test/`) und eine Vorschau mit Beispieldaten (`/vorschau`). Die Solar-Seite und die neue Gestaltung von News und Agenda sind seit dem 29.12.2026 online. Am Fernseher am Empfang ist noch nichts davon geprüft, auch die Begrüssung nicht.

Dieses Projekt ist öffentlich einsehbar. Es enthält darum keine Geheimnisse und keine echten Kundennamen. Alle Besuche in Beispielen und Tests sind erfunden (Firmen und Personen). Die Artikel und Veranstaltungen in den Beispielen stammen von der öffentlichen Seite michelnews.ch.

## Ansehen am Mac

Voraussetzung: Node.js ab Version 22.

```
npm install     (nur beim ersten Mal)
npm start
```

Danach im Browser:

- Anzeige: `http://localhost:8787/anzeige/#k=beispiel-schluessel-nur-lokal`
- Statusseite: `http://localhost:8787/status/` (Passwort lokal: `beispiel`)
- Testseite für den Fernseher: `http://localhost:8787/test/`
- Vorschau mit News und Agenda im Wechsel: `http://localhost:8787/anzeige/?demo=news`, nur die Agenda: `?demo=agenda`
- Vorschau mit News, Agenda und Solarstrom im Wechsel: `?demo=alles`, nur die Solar-Seite: `?demo=solar`. Andere Tageszeiten und anderes Wetter: `solarmorgen`, `solarmittag`, `solarnachmittag`, `solarabend`, `solarregen`, `solarschnee`, `solargewitter`, `solarnebel`, `solarohnewert`
- Vorschau der vier Designs für die Begrüssung: `http://localhost:8787/anzeige/?demo=begruessung&design=1` (bis `design=4`)
- Hochkant: Fenster hochkant ziehen oder `&drehung=90` anhängen

In der Testversion wechseln Begrüssung und News alle 10 Minuten ab, damit man beides sieht.

## Tests

```
npm test
```

Die Tests prüfen Zeitlogik, Kalender, News, Solar, Schutz und Ausfälle. Sie brauchen kein Internet.

Zusätzlich gibt es Prüfungen im echten Browser (Ausfall des Internets, Neuladen ohne Internet, Wechsel der Ansichten). Sie brauchen das Werkzeug Playwright, das bewusst nicht zum Projekt gehört: zuerst `npm start`, dann in einem zweiten Fenster `npm run test:browser`. Das startet fünf Dateien gleichzeitig (Begrüssung und Ausfälle, News und Agenda, Gestaltung, Solar, Störungen beim Laden) und dauert rund eine halbe Minute.

## Dokumente

| Dokument | Für wen |
|---|---|
| [docs/anleitung.md](docs/anleitung.md) | Alexander: Statusseite, Passwort und Link wechseln, veröffentlichen, Störungen |
| [docs/mitarbeitende.md](docs/mitarbeitende.md) | Mitarbeitende: Besuch über Outlook anmelden |
| [docs/it.md](docs/it.md) | IT: Fernseher einrichten, Konto absichern, Umstieg auf Firmenpostfach |
| [docs/gl.md](docs/gl.md) | Geschäftsleitung: Daten, Kosten, Konten, Entscheide |
| [docs/rss-bestellung.md](docs/rss-bestellung.md) | Text für die Bestellung des RSS-Feeds bei Wallimann Medien |
| [docs/offene-punkte.md](docs/offene-punkte.md) | Was noch offen ist und wer am Zug ist |

## Aufbau

| Ordner oder Datei | Inhalt |
|---|---|
| `public/anzeige/` | Die Anzeige für den Fernseher (HTML, CSS, altes JavaScript für ältere TV-Browser) |
| `public/status/` | Statusseite mit Einstellungen, Hilfsseite für zufällige Schlüssel |
| `public/test/` | Testseite für den Browser des Fernsehers, ohne Besuchsdaten |
| `public/sw.js` | Offline-Speicher: Die Anzeige startet auch ohne Internet oder bei einer Störung des Servers |
| `src/worker.js` | Der Server bei Cloudflare: gibt Daten nur mit Schlüssel oder Passwort heraus |
| `src/aufgaben.js` | Zeitgesteuerte Abrufe: Kalender, News, Bilder, Aufräumen, Warnungen |
| `src/lib/kalender.js` | Liest den Kalender (ICS) und wendet die Regeln für Besuche an |
| `src/lib/news.js` | Die eine Funktion für News: Feed oder Auslesen der Startseite. Dazu das Auslesen der Agenda von der Startseite |
| `src/lib/solarweb.js` | Liest die Werte der Solaranlage von Fronius Solar.web |
| `src/lib/sonne.js` | Sonnenaufgang und Sonnenuntergang in Beromünster, für die Solar-Seite |
| `public/bild/haus-solar.png` | Zeichnung des Wallimann-Hauses mit der Solaranlage, aus dem 3D-Modell der Vorschau der neuen Wallimann-Website |
| `public/schrift/` | Schriften. Inter (wie michelnews.ch) sowie Nunito, Figtree und Architects Daughter, alle unter der SIL Open Font License |
| `src/lib/zeit.js` | Zeitlogik in der Zeitzone Europe/Zurich |
| `src/einstellungen.js` | Standardwerte aller Einstellungen |
| `src/einstieg-uebergang.js`, `werkzeuge/einspielen.mjs` | Nur für den Übergang, bis GitHub und Cloudflare verbunden sind: holt die Dateien für den Browser von GitHub, und bereitet das Einspielen über den Cloudflare-Konnektor vor |
| `test/` | Tests und gespeicherte Kopien (Startseite von michelnews.ch, Beispielkalender) |
| `wrangler.jsonc` | Einstellungen für Cloudflare, ohne Geheimnisse |

## Entscheide und ihre Gründe

**Cloudflare Workers mit Datenbank D1 und Bildspeicher KV.** Die Website braucht einen Server, der den Kalender liest und Daten nur mit Schlüssel herausgibt, und die Gratis-Stufe deckt den erwarteten Betrieb. Die Datenbank lässt sich auf den Speicherort EU festlegen, und KV speichert die News-Bilder, ohne dass im Konto eine Zahlungsart nötig ist.

**Werkzeug Wrangler statt des neueren «cf».** Wrangler ist ausgereift und kommt mit einer einzigen Abhängigkeit aus. Das neuere Werkzeug hätte sieben Abhängigkeiten und einen zusätzlichen Bauschritt gebracht.

**Kein Framework, einfaches HTML, CSS und altes JavaScript für die Anzeige.** Browser in Fernsehern sind oft alt, und jede neuere Funktion ist dort ein Risiko. Die Anzeige rechnet mit einer festen Bühne von 1'920 × 1'080 Pixeln und skaliert sie, so sieht sie auf jedem Gerät gleich aus.

**Geheimer Schlüssel hinter dem Zeichen # im Link.** Dieser Teil der Adresse wird vom Browser nicht an den Server geschickt und steht darum in keinem Protokoll. Die Anzeige schickt den Schlüssel bei jeder Abfrage in einer Kopfzeile mit, ohne ihn gibt der Server nichts heraus.

**Besuche über einen veröffentlichten Kalender-Link (ICS).** Dafür braucht es keine Anmeldung, die ablaufen kann, und die Website kann nur lesen. Der Link von Outlook.com liefert nicht mit, wer einen Termin angelegt hat. Die Website kann darum nicht prüfen, wer eingeladen hat, und zeigt jeden Termin im Kalender, ausser er ist privat, abgesagt oder ganztägig. Neue Termine standen im Test innert 5 Minuten im Link.

**Begrüssung nur mit frischen Daten.** Der Server gibt einen Namen erst kurz vor dem Zeitfenster heraus und nur, wenn der Kalender in den letzten 15 Minuten geladen wurde. Die Anzeige zeigt ihn nur, wenn sie in den letzten 2 Minuten Kontakt zum Server hatte, und speichert Namen nie auf dem Gerät.

**Aufbau wie auf den News-Bildschirmen in Bus und Poststelle.** Das Bild eines Artikels füllt den Bildschirm, darin stehen klein die Rubrik auf Rot, Ort und Datum und darunter eine grosse, weisse Schlagzeile. Die Agenda ist gezeichnet wie die Liste der nächsten Halte im Bus: eine Linie mit Punkten, links das Datum, rechts Titel, Ort und Bild, die nächste Veranstaltung auf Weiss. Unten läuft eine schmale Zeitleiste einmal durch: Ist sie voll, kommt sofort die nächste Seite. Bleibt nur eine Seite stehen (zum Beispiel ein einzelner Besuch), gibt es keine Zeitleiste. Datum und Uhrzeit stehen auf jeder Seite am selben Ort. Die Schrift Inter, das Rot, das Blau der Agenda und das rote M stammen von michelnews.ch. Auf michelnews.ch kennzeichnet das M nur Artikel für Abonnenten, hier steht es auf jedem Artikel und auf der Agenda. Ob das so bleiben darf, ist offen (siehe «docs/offene-punkte.md»). Passt ein Bild schlecht zum Bildschirm (Hochformat auf einem Fernseher im Querformat oder umgekehrt, oder sehr kleines Bild), erscheint es ganz, und rundherum liegt dasselbe Bild unscharf im Hintergrund. So wird selten ein Kopf abgeschnitten. Die Begrüssung behält ihre eigene Gestaltung.

**Dezent statt laut.** Am 29.12.2026 gab es einen Entwurf mit rotem Schild und Schlagzeilen in roten und weissen Streifen. Alexander hat ihn verworfen: zu viel Rot, zu blockig. Rot ist darum nur Akzent (M, Rubrik, Zeitleiste, Daten in der Agenda), Text steht ruhig auf dem Bild, ohne Kästen.

**Agenda ohne zusätzlichen Abruf.** Die Agenda steht auf der Startseite von michelnews.ch, die für die News ohnehin geholt wird. Gezeigt werden die nächsten vier Veranstaltungen, die noch nicht vorbei sind. Die Bilder der Agenda sind die kleinen Vorschaubilder der Startseite (360 × 272 Pixel), grössere liefert die Seite dort nicht.

**Zwei Schlüssel, zwei Bildschirme.** Mit dem Schlüssel `ANZEIGE_SCHLUESSEL` bekommt der Fernseher am Empfang alles, auch die Begrüssung. Mit dem freiwilligen zweiten Schlüssel `ANZEIGE_SCHLUESSEL_EXTERN` gibt der Server nur News und Agenda heraus. Die Besuche werden für diese Anfrage gar nicht erst aus der Datenbank gelesen. Lokal: `http://localhost:8787/anzeige/#k=beispiel-schluessel-extern-lokal`.

**Solarstrom über den Präsentations-Link von Fronius Solar.web.** Fronius verbietet das Einbetten seiner Seite, und ihr Design passt nicht zum Rest. Darum liest der Server dieselben Werte wie die Präsentations-Seite, und die Anzeige zeichnet sie im Stil der Wallimann-Website. Der Link steht als Geheimnis `SOLARWEB_LINK` bei Cloudflare. Es ist keine offizielle Schnittstelle: Jeder Wert wird geprüft, bevor er erscheint, und nach 10 Minuten ohne neue Leistung entfällt die Seite. Der Ertrag in Franken wird nie gespeichert und nie gezeigt. Den Tagesverlauf baut der Server aus seinen eigenen Messungen der Leistung: alle 3 Minuten eine, je 10 Minuten ein Mittelwert, jeden Tag neu. Die Kurve von Fronius ist dafür ungeeignet: Am 29.12.2026 kam sie über eine halbe Stunde verspätet, und ihre Uhrzeiten lagen knapp zwei Stunden daneben (Strom vor Sonnenaufgang). Auch «Heute» folgt diesen Messungen, bis Fronius aufgeholt hat, denn dort steht der Ertrag erst 40 bis 100 Minuten später. Die Zeiten für Sonnenaufgang und Sonnenuntergang rechnet der Server selbst.

**News über eine einzige Funktion.** Heute liest sie jeden Tag zu jeder vollen Stunde von 07:00 bis 20:00 die Startseite von michelnews.ch aus und holt das grösste Bild von der Artikelseite. Sobald die Adresse eines RSS-Feeds eingetragen ist, nimmt dieselbe Funktion den Feed.

**Einstellungen auf der Statusseite statt im Code.** So lassen sich Zeiten, Filter und Design am iPhone ändern, ohne etwas zu veröffentlichen. Geheimnisse sind davon getrennt und stehen nur in den geschützten Einstellungen von Cloudflare.

**Design 1 «Papier» als Standard.** Es übernimmt Farben, Schriften und Formen der Vorschau der neuen Wallimann-Website. Drei weitere Designs für die Begrüssung sind eingebaut und auf der Statusseite umschaltbar. Die Solar-Seite hat immer diesen Stil.

## Kosten

| Posten | Kosten |
|---|---|
| Cloudflare, Gratis-Stufe | CHF 0, reicht voraussichtlich |
| Cloudflare «Workers Paid», falls die Rechenzeit der Gratis-Stufe nicht reicht | USD 5 pro Monat |
| GitHub, Outlook.com | CHF 0 |
| Eigene Domain für Warn-E-Mails (freiwillig) | grob CHF 10 bis 20 pro Jahr |
| Fronius Solar.web Premium, nötig für den Präsentations-Link | im ersten Jahr CHF 0 (laut E-Mail zum Link), danach offen |

## Was noch nicht getestet werden konnte

- Wie schnell gelöschte Termine aus dem Kalender-Link von Outlook.com verschwinden, ob Outlook.com Einladungen fremder Absender von selbst in den Kalender stellt, und ob Einladungen im Junk-Ordner landen.
- Die Rechenzeit bei Cloudflare über längere Zeit.
- Der Browser des Fernsehers am Empfang und die Begrüssung auf diesem Fernseher.
- Der E-Mail-Versand.
- Die neue Gestaltung mit der Zeitleiste und die Solar-Seite auf dem Fernseher am Empfang. Geprüft sind sie im Browser Chromium, quer und hochkant.
- Die Werte von Fronius über mehrere Tage.
