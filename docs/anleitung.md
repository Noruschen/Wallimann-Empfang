# Empfangsbildschirm Wallimann: Anleitung für Alexander

Stand: 29.12.2026

## Kurz erklärt

Am Empfang der Wallimann Druck AG hängt ein Fernseher im Querformat. Er zeigt im Vollbild eine Website. Die Website wechselt zwischen vier Ansichten: Begrüssung von Besuch, die neusten Artikel von michelnews.ch, die Agenda von michelnews.ch und Solarstrom der eigenen Anlage. Ohne Besuch laufen zwei Artikel, dann die Agenda mit den nächsten vier Veranstaltungen, dann zwei Artikel, dann der Solarstrom und so weiter. Unten läuft eine schmale Zeitleiste durch: Ist sie voll, kommt die nächste Seite. Bleibt nur eine Seite stehen (zum Beispiel ein einzelner Besuch), gibt es keine Zeitleiste. Die Website läuft bei Cloudflare (ein Dienst, der Websites betreibt) und ihr Code liegt auf GitHub (eine Plattform für Programmdateien). Den Besuch holt die Website aus einem eigenen Outlook.com-Kalender: Mitarbeitende laden die Adresse `empfang.wallimann@outlook.com` zum Termin ein. Bei dir am Mac läuft eine Testversion mit Beispieldaten. Die Website ist seit dem 25.11.2026 unter `https://empfang.wallimann.workers.dev` veröffentlicht. Ohne geheimen Schlüssel und ohne Passwort gibt sie nichts heraus. Die Solar-Seite und die neue Gestaltung von News und Agenda sind seit dem 29.12.2026 online. Die Begrüssung ist seit dem Test vom 25.11.2026 eingeschaltet, am Fernseher am Empfang aber noch nicht geprüft. Du betreust das Ganze. Programmieren musst du nichts: Claude führt dich durch alle Schritte.

## Lokal ansehen am Mac

Voraussetzung: Node.js (ein Programm, das den Code ausführt) ab Version 22 ist auf dem Mac installiert.

1. Öffne das Programm «Terminal» und wechsle in den Projektordner «Wallimann-Empfang».
2. Beim allerersten Mal: `npm install` eingeben und mit der Eingabetaste bestätigen. Das holt die Hilfsprogramme.
3. Starten: `npm start`. Das Terminal bleibt offen, solange die Seite läuft.
4. Anzeige ansehen: im Browser `http://localhost:8787/anzeige/#k=beispiel-schluessel-nur-lokal` öffnen.
5. Statusseite ansehen: `http://localhost:8787/status/` öffnen. Das Passwort lokal ist `beispiel`.
6. Die Tests laufen lassen (optional): `npm test`.

Am iPhone geht das nicht. Dort zeigt dir Claude Bildschirmfotos.

Eine Vorschau ohne Server gibt es auch: `/anzeige/?demo=alles`. Weitere Möglichkeiten sind `?demo=begruessung`, `?demo=news` und `?demo=solar`. Die Solar-Seite zu anderen Zeiten und bei anderem Wetter zeigen zum Beispiel `?demo=solarmittag`, `?demo=solarabend` und `?demo=solarregen`. Mit dem Zusatz `&design=1` bis `&design=4` siehst du die vier Designs der Begrüssung.

## Statusseite

Die Statusseite ist deine Kontrollstelle. Sie ist mit einem Passwort geschützt. Adresse: `https://empfang.wallimann.workers.dev/status/` (sie funktioniert erst, wenn die Website veröffentlicht ist).

### Was sie zeigt

- Wann Kalender, News und Solar zuletzt erfolgreich geladen wurden.
- Wann die Anzeige am Fernseher zuletzt Daten abgeholt hat.
- Wie viele Besuche heute anstehen.
- Die Besuche von heute und morgen, so wie die Website sie liest.
- Wie viele Termine aus welchem Grund nicht angezeigt werden.
- Hinweise und Störungen.

### Die Knöpfe

| Knopf | Wofür |
|---|---|
| Aktualisieren | Lädt die Anzeige der Statusseite neu. |
| Kalender jetzt abrufen | Holt den Kalender sofort. Praktisch beim Testen von Einladungen. |
| Abmelden | Beendet deine Anmeldung. Sie gilt sonst 12 Stunden. |

### Die Einstellungen

Der Fernseher übernimmt Änderungen innert einer Minute.

| Einstellung | Bedeutung | Standardwert |
|---|---|---|
| Begrüssung am Fernseher eingeschaltet | Schaltet die Begrüssung ein oder aus. | Aus, bis die Begrüssung am Fernseher am Empfang geprüft ist |
| Beginn vor dem Termin | Wie viele Minuten vor Terminbeginn die Begrüssung startet. | 30 Minuten |
| Ende nach Terminbeginn | Wie viele Minuten nach Terminbeginn sie endet. | 15 Minuten |
| Wechsel bei mehreren Besuchen | Sekunden pro Besuch, wenn mehrere gleichzeitig da sind. | 10 Sekunden |
| Erlaubte Adressen der Organisatoren | Wirkt nur, wenn der Kalender mitliefert, wer den Termin angelegt hat. Der Kalender-Link von Outlook.com tut das nicht (getestet am 25.11.2026). Die Einstellung hat darum im Moment keine Wirkung. | `wallimann.ch` (von dir bestätigt am 25.11.2026) |
| Termine ohne Organisator weglassen | Eingeschaltet erscheint mit dem Kalender-Link von Outlook.com kein einziger Besuch. | Aus |
| Kalender holen alle | Wie oft die Website den Kalender holt. | 5 Minuten |
| Anzahl Artikel | Wie viele News-Artikel gezeigt werden. | 10 |
| Nur diese Gemeinden | Filter nach Gemeinde. Leer heisst alle. | Leer (alle) |
| Nur diese Rubriken | Filter nach Rubrik. Leer heisst alle. | Leer (alle) |
| Adresse des RSS-Feeds | Sobald eingetragen, nimmt die Website den Feed statt der Startseite von michelnews.ch. | Leer (Startseite auslesen) |
| News und Agenda holen um | Zu diesen Uhrzeiten holt die Website jeden Tag die Artikel und die Agenda von michelnews.ch (bis zu 24 Uhrzeiten). Beim ersten Start holt sie sofort. Scheitert ein Abruf, versucht sie es alle 15 Minuten nochmals. Der Outlook-Kalender mit den Besuchen ist davon unabhängig, ihn holt die Website alle 5 Minuten. | Jede volle Stunde von 07:00 bis 20:00 |
| Nur ohne Uhrzeiten: News holen alle | Gilt nur, wenn das Feld mit den Uhrzeiten leer ist. Dann holt die Website im Abstand, mindestens alle 15 Minuten. | 15 Minuten |
| Agenda-Seite nach je wie vielen Artikeln | Nach so vielen Artikeln erscheint die Agenda. 0 schaltet die Agenda aus. | Nach je 2 Artikeln |
| Anzahl Veranstaltungen auf der Agenda-Seite | Wie viele der nächsten Veranstaltungen auf der Seite stehen (1 bis 4). | 4 |
| Sekunden für die Agenda-Seite und die Solar-Seite | Wie lange diese beiden Seiten stehen (10 bis 40). | 20 Sekunden |
| Quelle (Solar) | «ausgeschaltet», «Fronius Solar.web», «Beispieldaten» oder «Werte von einem Zusatzgerät». Siehe «Solarstrom». | Ausgeschaltet |
| Solar-Seite nach jedem wievielten Artikel | Wie oft der Solarstrom kommt. Trifft er auf die Agenda, kommt der Solarstrom. Mit den Standardwerten ergibt das: zwei Artikel, Agenda, zwei Artikel, Solarstrom. | Nach jedem 4. Artikel |
| Sekunden pro Artikel | Wie lange ein Artikel steht (10 bis 15). | 12 Sekunden |
| Design für die Begrüssung | 1 Papier, 2 Rot, 3 Dunkel, 4 Sprechblase. News und Agenda erscheinen immer im Stil von michelnews.ch, der Solarstrom immer im Stil der Wallimann-Website. | 1 Papier |
| Ausrichtung des Fernsehers | «quer» oder «hochkant» mit gedrehtem Inhalt. Hängt der Fernseher hochkant, dreht er sein Bild meist nicht selbst. Dann dreht die Seite ihren Inhalt um 90 Grad, im oder gegen den Uhrzeigersinn. Dreht das Gerät sein Bild selbst, stellt sich die Seite von allein auf hochkant um. | quer |
| Betriebstage und Betriebszeiten | Wann der Bildschirm etwas zeigt. Sonst bleibt er schwarz. | Montag bis Freitag, 07:00 bis 19:00 |
| Empfänger und Absender der Warn-E-Mails | Adressen für Warnungen per E-Mail. | Noch nicht eingerichtet, siehe «Was noch nicht getestet ist» |

### Die Bremse bei falschem Passwort

Nach 5 falschen Versuchen innert 15 Minuten ist der betreffende Absender (der Internetanschluss, von dem aus es versucht wurde) 15 Minuten gesperrt. Die Sperre gilt nur für diesen Absender. Andere können sich weiter anmelden. Warte einfach 15 Minuten und versuche es dann mit dem richtigen Passwort. Gespeichert wird nur ein unkenntlich gemachter Wert des Absenders, keine IP-Adresse.

## Besuch testen

Stand 25.11.2026: Der Kalender-Link ist eingetragen, und eine erste Testeinladung ist bis in die Liste der Besuche gekommen. Noch nicht fertig getestet ist, wie schnell gelöschte Termine verschwinden und ob fremde Einladungen im Kalender landen. Am Fernseher am Empfang ist die Begrüssung noch nicht geprüft.

1. Lege in Outlook einen Termin an und lade zusätzlich `empfang.wallimann@outlook.com` ein.
2. Schreibe den Betreff so: `Firmenname` oder `Firmenname | Name des Besuchs`. Das Zeichen `|` ist der senkrechte Strich. Beispiel: `Muster Verpackungen AG | Frau Anna Beispiel`. Steht nur die Firma im Betreff, zeigt der Bildschirm nur die Firma. Steht beides da, zeigt er beides.
3. Outlook zeigt beim Einladen vielleicht einen Hinweis auf eine externe Adresse. Das ist richtig so.
4. Öffne die Statusseite und drücke «Kalender jetzt abrufen».
5. Prüfe in der Liste der Besuche, ob dein Termin mit der richtigen Firma und dem Namen erscheint. Wer den Termin angelegt hat, steht nicht auf dem Bildschirm (dein Entscheid vom 25.11.2026).
6. Schalte erst «Begrüssung am Fernseher eingeschaltet» ein, wenn alles stimmt.

Was du beim Test genau beobachten sollst:

- Landet die Einladung von selbst im Kalender? Erledigt: Ja, eine Testeinladung aus dem Firmen-Outlook stand am 25.11.2026 von selbst im Kalender des Empfangskontos, nach etwa 30 Sekunden bis 1 Minute.
- Landet eine Einladung einmal im Junk-Ordner statt im Kalender?
- Wie schnell erscheinen neue, geänderte und abgesagte Termine? Zum Teil erledigt: Neue Termine standen am 25.11.2026 innert 5 Minuten im Kalender-Link. Noch offen: wie schnell gelöschte Termine aus dem Link verschwinden. Ein gelöschter Termin stand nach 5 Minuten noch im Link, länger wurde nicht gemessen. Dauert es länger als 10 Minuten, taugt dieser Weg nicht und Claude schlägt einen anderen vor.
- Erscheint der Organisator mit E-Mail-Adresse? Erledigt: Nein, der Kalender-Link von Outlook.com liefert keinen Organisator (getestet am 25.11.2026). Die Website zeigt solche Termine trotzdem an, kann aber nicht prüfen, wer eingeladen hat.
- Funktioniert die Markierung «privat»? Zum Teil erledigt: Ein als «privat» versendeter Termin stand am 25.11.2026 nach etwa 30 Sekunden als privat im Kalender des Empfangskontos. Die Markierung steht auch im veröffentlichten Kalender-Link. Die veröffentlichte Website hat den Termin weggelassen und auf der Statusseite als «Privater Termin» gezählt (getestet am 25.11.2026).
- Bleiben abgesagte Termine als «Abgesagt: …» stehen? Erledigt: Ja, getestet am 25.11.2026. Die Website erkennt das und zeigt solche Termine nicht an.
- Zieht der Kalender nach, wenn ein Termin verschoben wird? Erledigt: Ja, getestet am 25.11.2026.
- Wie schnell klappt ein Spontanbesuch? Die Begrüssung beginnt frühestens beim nächsten Abruf des Kalenders (alle 5 Minuten).

Nicht angezeigt werden: abgesagte Termine, als «privat» markierte Termine, ganztägige Termine und Termine ohne Firmenname im Betreff. Alle anderen Termine im Kalender des Empfangskontos erscheinen, egal wer eingeladen hat. Soll ein Termin nicht erscheinen (zum Beispiel ein vertraulicher Besuch), lade `empfang.wallimann@outlook.com` am sichersten gar nicht ein. Ein als «privat» markierter Termin erscheint ebenfalls nicht.

## Solarstrom

Die Solar-Seite zeigt gross, wie viel Strom die Anlage gerade liefert. Dazu kommen der Verlauf des Tages, der Sonnenstand, das Wetter mit der Temperatur und der Ertrag von heute, vom Monat, vom Jahr und seit Inbetriebnahme. Die Sonne wandert mit der Tageszeit auf ihrem Bogen über das Haus, die Wolke wandert mit. Die Zeichnung passt zum Wetter: Die Wolke treibt leicht, Regen und Schnee fallen, Nebel zieht. Auf dem Schild daneben stehen Temperatur und Wetter. Vor Sonnenaufgang und nach Sonnenuntergang steht «Die Sonne macht Pause.»

Die Werte stammen vom Präsentations-Link («PublicDisplay») von Fronius Solar.web. Die Seite von Fronius lässt sich nicht einbetten, das verbietet Fronius technisch. Darum liest unser Server die Werte und zeichnet sie im Wallimann-Stil. Den Ertrag in Franken zeigt die Seite bewusst nicht.

| Was | Wie oft der Server es holt |
|---|---|
| Aktuelle Leistung, daraus entsteht der Verlauf | alle 3 Minuten |
| Ertrag | alle 15 Minuten |
| Wetter | jede Stunde |

Geholt wird nur während der Betriebszeiten, ab 2 Stunden vorher, damit die Kurve auch im Sommer beim Sonnenaufgang beginnt. Fallen Messungen länger als 40 Minuten aus, bleibt die Kurve dort offen. Fronius trägt den Ertrag erst 40 bis 100 Minuten später nach. Bis dahin rechnet unser Server «Heute» aus seinen eigenen Messungen. Tagsüber zeigt der Bildschirm darum mehr als die App von Fronius, am Abend sind beide Zahlen in der Regel fast gleich.

So schaltest du die Seite ein:

1. Melde dich im Cloudflare-Konto an und öffne den Worker «empfang». Gehe zu «Settings», dann «Variables and Secrets».
2. Füge ein «Secret» mit dem Namen `SOLARWEB_LINK` hinzu. Der Wert ist der ganze Präsentations-Link. Er beginnt mit `https://www.solarweb.com/PublicDisplay?token=`. Speichere («Deploy»).
3. Wähle auf der Statusseite unter «Solarstrom» die Quelle «Fronius Solar.web» und speichere.
4. Nach etwa einer Minute steht auf der Statusseite in der Zeile «Solar» die aktuelle Leistung.

Der Link ist geheim: Wer ihn kennt, sieht die Werte der Anlage samt Ertrag in Franken.

Gut zu wissen:

- Der Zugang gehört zu Solar.web Premium. Laut der E-Mail zum Link ist er ein Jahr gratis. Läuft er ab, meldet das die Statusseite, und der Bildschirm lässt die Solar-Seite weg.
- Fronius hat für den 31.12.2026 bis 05.01.2027 Einschränkungen wegen Wartung angekündigt. Fallen die Werte aus, laufen News und Agenda weiter, und die Solar-Seite kommt danach von selbst zurück.
- Es ist keine offizielle Schnittstelle. Baut Fronius die Seite um, kann die Solar-Seite ausfallen, bis Claude sie anpasst. Falsche oder alte Zahlen erscheinen nicht: Nach 10 Minuten ohne neue Leistung entfällt die Seite.

## Zweite Anzeige an einem anderen Ort (ohne Begrüssung)

Es gibt zwei Schlüssel für zwei Bildschirme:

| Bildschirm | Geheimnis bei Cloudflare | Was er zeigt |
|---|---|---|
| Fernseher am Empfang | `ANZEIGE_SCHLUESSEL` | Begrüssung von Besuch, News, Agenda, Solarstrom |
| Bildschirm an einem anderen Ort | `ANZEIGE_SCHLUESSEL_EXTERN` | Nur News und Agenda. Nie Besuche, nie Solarwerte |

Der Server entscheidet anhand des Schlüssels, was er herausgibt. Der externe Bildschirm bekommt die Namen der Besuche gar nie geschickt, auch nicht versteckt.

So richtest du die externe Anzeige ein:

1. Öffne die Hilfsseite `https://empfang.wallimann.workers.dev/status/schluessel/` und kopiere den Wert aus dem Feld «Schlüssel für den externen Bildschirm» an einen sicheren Ort. Die Seite zeigt je einen eigenen Schlüssel für die Firma und für extern. Der Schlüssel muss mindestens 20 Zeichen haben und darf nicht derselbe sein wie der Schlüssel für den Empfang. Ist er derselbe, nimmt ihn der Server nicht an, und die Statusseite warnt.
2. Melde dich im Cloudflare-Konto an und öffne den Worker «empfang». Gehe zu «Settings», dann «Variables and Secrets».
3. Füge ein neues «Secret» mit dem Namen `ANZEIGE_SCHLUESSEL_EXTERN` hinzu, trage den Schlüssel als Wert ein und speichere («Deploy»).
4. Öffne am externen Bildschirm die Adresse `https://empfang.wallimann.workers.dev/anzeige/#k=EXTERNER-SCHLUESSEL`, mit deinem Schlüssel statt EXTERNER-SCHLUESSEL.
5. Prüfe auf der Statusseite die Zeile «Externe Anzeige»: Dort steht, wann sie zuletzt Daten geholt hat.

Für beide Bildschirme gelten dieselben Einstellungen (Betriebszeiten, Dauer, Agenda). Hängt der externe Bildschirm hochkant und dreht sein Bild nicht selbst, hänge `?drehung=90` an: `https://empfang.wallimann.workers.dev/anzeige/?drehung=90#k=EXTERNER-SCHLUESSEL`. Die Warnung «Anzeige holt keine Daten ab» gilt nur für den Empfang.

## Passwort und geheimen Link wechseln

Es gibt drei Geheimnisse, die du wechseln kannst: den geheimen Teil der Adresse für den Fernseher am Empfang (`ANZEIGE_SCHLUESSEL`, mindestens 20 Zeichen), den für die externe Anzeige (`ANZEIGE_SCHLUESSEL_EXTERN`, mindestens 20 Zeichen) und das Passwort der Statusseite (`STATUS_PASSWORT`, mindestens 12 Zeichen). Nichts davon darf im Chat oder auf GitHub stehen, denn das GitHub-Projekt ist öffentlich einsehbar.

1. Öffne die Hilfsseite `https://empfang.wallimann.workers.dev/status/schluessel/` (lokal: `http://localhost:8787/status/schluessel/`). Sie erzeugt in deinem Browser einen zufälligen Schlüssel und ein zufälliges Passwort. Nichts davon wird gesendet oder gespeichert.
2. Kopiere die neuen Werte an einen sicheren Ort, zum Beispiel in deinen Passwortmanager.
3. Melde dich im Cloudflare-Konto an und öffne den Worker «empfang» (so heisst das Serverprogramm). Gehe zu «Settings», dann «Variables and Secrets».
4. Trage den neuen Wert beim gleichen Namen als «Secret» ein, also `ANZEIGE_SCHLUESSEL`, `ANZEIGE_SCHLUESSEL_EXTERN` oder `STATUS_PASSWORT`, und speichere («Deploy»).
5. Nach einem Wechsel von `STATUS_PASSWORT` sind alle Anmeldungen an der Statusseite sofort ungültig. Melde dich mit dem neuen Passwort neu an.
6. Nach einem Wechsel von `ANZEIGE_SCHLUESSEL` zeigt der Fernseher nur noch das Logo, bis die neue Adresse eingetragen ist. Die neue Adresse lautet `https://empfang.wallimann.workers.dev/anzeige/#k=GEHEIMER-SCHLUESSEL`, mit deinem neuen Schlüssel statt GEHEIMER-SCHLUESSEL.
7. Trage die neue Adresse am Fernseher ein (mit der Fernbedienung, als Lesezeichen oder als Startseite). Ist ein Zusatzgerät am Fernseher, trägst du sie dort ein. Die IT hilft dabei.
8. Prüfe, ob der Fernseher wieder Inhalte zeigt.

Der geheime Kalender-Link (`KALENDER_URL`) und der Präsentations-Link von Fronius Solar.web (`SOLARWEB_LINK`) stehen an derselben Stelle in Cloudflare. Den Kalender-Link trägst du selbst ein und gibst ihn nie im Chat weiter.

## Eine Änderung veröffentlichen

Heute, im Übergang: Du sagst Claude, was sich ändern soll. Claude macht die Änderung, prüft sie, zeigt sie dir und spielt sie über den verbundenen Cloudflare-Konnektor auf die Website. Die Dateien für den Browser holt die Website dabei aus dem öffentlichen GitHub-Projekt, fest auf den geprüften Stand. Die Website läuft während des Einspielens weiter, und die Anzeige am Fernseher lädt sich danach von selbst neu: meist innert 3 Minuten, spätestens in der Nacht.

Fragt Claude dabei jedes Mal nach einer Freigabe: Auf `https://claude.ai/customize/connectors` bei Cloudflare das Werkzeug «Execute» auf «Immer erlauben» stellen. Das wirkt ab der nächsten Sitzung. Claude kann dann bei Cloudflare auch ohne Rückfrage ändern und löschen.

Später, sobald GitHub und Cloudflare verbunden sind:

1. Du sagst Claude, was sich ändern soll. Claude macht die Änderung, zeigt sie dir und legt sie nach deinem Einverständnis auf GitHub in den Hauptzweig («main»). Das ist die Hauptversion des Projekts.
2. Cloudflare bemerkt die Änderung und veröffentlicht sie automatisch. Du musst nichts tun. Die Funktion heisst «Workers Builds».
3. Die Anzeige am Fernseher lädt sich danach von selbst neu, meist innert 3 Minuten, spätestens in der Nacht.

Einstellungen auf der Statusseite brauchen das nicht. Sie gelten innert einer Minute.

## Stand der Einrichtung

| Schritt | Stand |
|---|---|
| Datenbank bei Cloudflare, Speicherort EU | erledigt am 25.11.2026 |
| Bildspeicher für die News-Bilder | erledigt am 25.11.2026 |
| Website veröffentlicht | erledigt am 25.11.2026, mit deiner Erlaubnis |
| News von michelnews.ch von Cloudflare aus holen | erledigt, getestet am 25.11.2026 |
| Geheimnisse `ANZEIGE_SCHLUESSEL` und `STATUS_PASSWORT` | erledigt am 25.11.2026, du hast eigene Werte eingetragen |
| Geheimnis `ANZEIGE_SCHLUESSEL_EXTERN` für die externe Anzeige | erledigt, du hast es eingetragen |
| Testseite am Fernseher des Empfangs öffnen und Code melden | offen. Adresse: `https://empfang.wallimann.workers.dev` |
| Kalender in Outlook.com als ICS-Link veröffentlichen (Berechtigung «Alle Details anzeigen») und als `KALENDER_URL` bei Cloudflare eintragen | erledigt am 25.11.2026 |
| Mit echten Einladungen testen, siehe «Besuch testen» | zum Teil erledigt, siehe dort |
| Begrüssung auf der Statusseite einschalten | seit dem Test vom 25.11.2026 eingeschaltet (Stand 29.12.2026). Offen ist die Prüfung am Fernseher am Empfang. Soll bis dahin kein Besuch erscheinen, schalte sie auf der Statusseite aus |
| Solar-Seite: Präsentations-Link von Fronius Solar.web als `SOLARWEB_LINK` eintragen und die Quelle auf der Statusseite wählen | erledigt am 29.12.2026, mit deiner Freigabe |
| GitHub mit Cloudflare verbinden, damit Änderungen automatisch veröffentlicht werden | offen, am grossen Bildschirm |

## Was tun bei Störungen

| Zeichen | Wahrscheinliche Ursache | Was tun |
|---|---|---|
| Bildschirm schwarz | Ausserhalb der Betriebszeiten (Montag bis Freitag, 07:00 bis 19:00) oder Fernseher ausgeschaltet oder nach Stromausfall nicht wieder eingeschaltet. | Betriebszeiten auf der Statusseite prüfen. Fernseher einschalten. Bei wiederholtem Problem die IT fragen (Timer, Verhalten nach Stromausfall). |
| Nur Logo | Der geheime Schlüssel in der Adresse fehlt oder ist falsch, zum Beispiel nach einem Wechsel. Oder es gibt noch gar keine Daten. | Adresse am Fernseher prüfen: `https://empfang.wallimann.workers.dev/anzeige/#k=GEHEIMER-SCHLUESSEL`. Danach auf der Statusseite schauen, ob die Anzeige Daten abholt. |
| Keine Begrüssung | Begrüssung ausgeschaltet. Oder Termin nicht im Kalender oder nicht erlaubt (privat, ganztägig, abgesagt, kein Firmenname im Betreff). Oder der letzte Kalenderabruf ist älter als 15 Minuten. Oder der Kalender-Link wurde zurückgesetzt. | Auf der Statusseite «Kalender jetzt abrufen» drücken und die Besuche und die Gründe für nicht angezeigte Termine ansehen. Einstellung «Begrüssung» prüfen. Ist der Link ungültig, meldet das die Statusseite: neuen Link veröffentlichen und eintragen. |
| Keine Agenda | Die Agenda ist ausgeschaltet (Einstellung 0). Oder auf michelnews.ch steht im Moment keine kommende Veranstaltung. Oder die Startseite von michelnews.ch wurde umgebaut und die Website findet die Agenda nicht mehr. | Auf der Statusseite die Zeile «Agenda zuletzt geladen» und die Hinweise ansehen. Steht dort eine Meldung zur Agenda, Claude melden. Die News laufen in jedem Fall weiter. |
| Alte News | michelnews.ch war nicht erreichbar, dann laufen die zuletzt gespeicherten Artikel weiter. Oder der Fernseher hat kein Internet. | Auf der Statusseite ansehen, wann News zuletzt geladen wurden. Internet am Empfang prüfen. Meist erledigt sich das von selbst. |
| Keine Solar-Seite | Die Quelle ist ausgeschaltet. Oder die Solarwerte sind älter als 10 Minuten, zum Beispiel weil Fronius Solar.web gewartet wird. Oder der Präsentations-Link ist abgelaufen. | Auf der Statusseite die Zeile «Solar» und die Hinweise ansehen. Einstellung «Quelle» bei Solar prüfen. Ist der Link abgelaufen, bei Fronius Solar.web einen neuen erstellen und als `SOLARWEB_LINK` eintragen. |
| Statusseite gesperrt | 5 falsche Passwörter innert 15 Minuten. | 15 Minuten warten, dann mit dem richtigen Passwort anmelden. |
| Fernseher zeigt etwas anderes | Der Fernseher hat eine andere Eingangsquelle oder eine andere Startseite gewählt. Oder eine Einstellung am Fernseher (Bildschirmschoner, Abschalten bei Inaktivität) greift ein. | Zuerst die Adresse am Fernseher prüfen und neu eintragen. Dann Energiespar- und Abschaltfunktionen prüfen. Im Zweifel die IT fragen. |

Der Bildschirm zeigt nie eine Fehlermeldung. Fällt das Internet am Empfang aus, laufen die zuletzt geladenen News weiter, aber ohne Begrüssung. Bei einem Hänger lädt sich die Anzeige selbst neu, zusätzlich einmal pro Nacht. Fehlt beim Laden eine Datei, versucht sie es nach 30 Sekunden von selbst nochmals. Warn-E-Mails sind noch nicht eingerichtet: Störungen stehen vorerst nur auf der Statusseite.

## Was noch nicht getestet ist

- Wie schnell gelöschte Termine aus dem Kalender-Link von Outlook.com verschwinden, und ob Outlook.com Einladungen fremder Absender von selbst in den Kalender stellt, und ob Einladungen im Junk-Ordner landen (siehe «Besuch testen»).
- Die neue Gestaltung (News als Vollbild, Agenda als Liste, Zeitleiste unten) auf dem Fernseher am Empfang. Geprüft ist sie nur im Browser am Rechner, quer und hochkant.
- Der Browser des Fernsehers am Empfang und die Begrüssung auf diesem Fernseher. Marke und Modell sind noch nicht bekannt.
- Die Rechenzeit bei Cloudflare über längere Zeit. Die Gratis-Stufe erlaubt 10 Millisekunden pro Aufruf. Reicht es nicht, kostet die nächste Stufe USD 5 pro Monat.
- Der E-Mail-Versand für Warnungen. Dafür braucht es eine eigene Domain im Cloudflare-Konto, die es noch nicht gibt. Ob eine neue Domain (grob CHF 10 bis 20 pro Jahr) angeschafft wird, ist offen.
- Die Solar-Seite auf dem Fernseher am Empfang, und die Werte von Fronius über mehrere Tage.

Ein Hinweis zu den Konten: Cloudflare und GitHub laufen auf dich als Privatperson, nicht auf die Firma, und auch das Outlook.com-Konto ist kein Firmenkonto. Das muss die GL bestätigen. Melde dich zudem mindestens einmal pro Jahr im Outlook.com-Konto an, sonst kann Microsoft es schliessen.
