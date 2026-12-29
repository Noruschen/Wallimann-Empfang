# Empfangsbildschirm Wallimann: Anleitung für die IT

Stand: 29.12.2026

## Worum es geht

Am Empfang der Wallimann Druck AG in Beromünster hängt ein Fernseher im Querformat (Full HD). Er zeigt im Vollbild eine Website. Sie wechselt zwischen der Begrüssung von Besuch, den neusten Artikeln und der Agenda von michelnews.ch und dem Solarstrom der eigenen Anlage (Fronius). Für einen Bildschirm an einem anderen Ort gibt es einen zweiten geheimen Link. Er zeigt nur News und Agenda, ohne Besuche. Alexander Fischer, Stv. Leiter Druck, betreut das Ganze. Er ist kein Programmierer.

Die Website läuft bei Cloudflare (ein Dienst, der Websites betreibt), der Code liegt auf GitHub. Der Fernseher braucht nur einen Browser und eine Internetverbindung. Die Website ist seit dem 25.11.2026 unter `https://empfang.wallimann.workers.dev` veröffentlicht. Ohne geheimen Schlüssel und ohne Passwort gibt sie nichts heraus. Hängt der Fernseher hochkant: Ein gewöhnlicher Fernseher dreht sein Bild nicht selbst. Dafür gibt es auf der Statusseite die Einstellung «Ausrichtung des Fernsehers», die den Inhalt um 90 Grad dreht.

Von euch brauchen wir den Fernseher richtig eingerichtet, Auskünfte zum Netzwerk und Hilfe bei den Konten.

## Fernseher einrichten

Marke und Modell des Fernsehers sind noch nicht bekannt. Darum steht hier alles allgemein. Bitte prüft jeden Punkt am Gerät.

1. **Testseite öffnen und Code melden.** Öffnet im Browser des Fernsehers die Adresse `https://empfang.wallimann.workers.dev/test/`. Die Testseite ist online und enthält keine Besuchsdaten. Die Testseite zeigt die Auflösung, die Schriften und was der Browser kann. Unten steht ein Code, zum Beispiel `1920x1080-11111111111`. Diesen Code meldet Alexander an Claude. Die Seite enthält keine Besuchsdaten.
2. **Anzeige-Adresse eintragen.** Die Adresse lautet `https://empfang.wallimann.workers.dev/anzeige/#k=GEHEIMER-SCHLUESSEL`. Der geheime Teil ist lang. Gebt ihn mit der Fernbedienung ein oder speichert die Adresse als Lesezeichen oder als Startseite. Ohne gültigen Schlüssel zeigt die Anzeige nur das Logo. Den echten Schlüssel gibt euch Alexander, er steht nirgends im Projekt. Schickt ihn nicht per E-Mail an Unbeteiligte.
3. **Energiesparen und Abschalten ausschalten.** Schaltet Energiesparen, automatisches Abschalten, den Bildschirmschoner und «Abschalten bei Inaktivität» aus. Die Bezeichnungen unterscheiden sich je nach Gerät.
4. **Timer stellen.** Stellt den Ein- und Aus-Timer passend zu den Betriebszeiten: einschalten kurz vor 07:00, ausschalten nach 19:00. Die Betriebszeiten sind Montag bis Freitag. Ausserhalb zeigt die Seite ein schwarzes Bild. Eine Begrüssung hat Vorrang und erscheint auch ausserhalb der Betriebszeiten, sofern der Fernseher dann eingeschaltet ist.
5. **Verhalten nach Stromausfall prüfen.** Schaltet der Fernseher von selbst wieder ein, und öffnet er die Anzeige wieder? Oft gibt es dafür eine Einstellung wie «Einschalten nach Stromausfall» oder ähnlich. Nicht bei allen Geräten ist sie vorhanden.
6. **Kann der Fernseher etwas nicht?** Die wichtigste Frage: Kann der Browser nach dem Einschalten von selbst eine Adresse öffnen? Viele TV-Browser können das nicht. Dann müsste nach jedem Einschalten und nach jedem Stromausfall jemand den Link von Hand starten, und es braucht ein Zusatzgerät, siehe unten. Dasselbe gilt, wenn die Testseite zeigt, dass der Browser zu wenig kann. Lassen sich Energiesparen oder automatisches Abschalten nicht ausschalten, meldet das bitte Alexander: Dann entscheiden wir gemeinsam, ob ein Zusatzgerät nötig ist.

Die Anzeige ist in einfachem HTML, CSS und altem JavaScript geschrieben, damit sie auch in älteren TV-Browsern läuft. Ob der Browser des Fernsehers reicht, zeigt die Testseite. Zur Information: Gegen Einbrennen verschieben sich alle Inhalte alle 4 Minuten um wenige Pixel. Datum und Uhrzeit kommen vom Server (Zeitzone Europe/Zurich), die Uhr des Fernsehers hat keinen Einfluss.

## Zusatzgerät, falls der Browser des Fernsehers nicht reicht

Zuerst wird der Browser des Smart-TV ausprobiert. Reicht er nicht, kommt ein Zusatzgerät dazu.

- Empfehlung: ein Raspberry Pi 5 (ein kleiner Computer) mit dem Browser Chromium im Kioskmodus. Kioskmodus heisst: Der Browser startet nach dem Einschalten von selbst und zeigt die Adresse im Vollbild.
- Es könnte auch die Solarwerte aus dem Firmennetz holen und an die Website schicken. Das braucht es nur, falls der Weg über Fronius Solar.web wegfällt.
- Ein Mini-PC ist ebenfalls denkbar.
- Der Preis hängt vom Gerät ab und ist nicht abgeklärt.
- Die Einrichtung des Zusatzgeräts ist noch nicht beschrieben. Sie wird erst festgelegt, wenn klar ist, ob es gebraucht wird.

## Netzwerk

Das Gerät am Fernseher braucht nur ausgehende Verbindungen ins Internet über HTTPS (verschlüsselte Verbindung, Port 443). Eingehende Verbindungen braucht es nicht.

| Was | Wofür |
|---|---|
| Ausgehend per HTTPS zur Website bei Cloudflare | Anzeige und Daten. Die Adresse lautet `https://empfang.wallimann.workers.dev`. |
| Nur falls die Solarwerte einmal von einem Zusatzgerät kommen: Verbindung zum Wechselrichter im Firmennetz | Abfrage der Solarwerte. Dafür brauchen wir die IP-Adresse des Wechselrichters. Heute ist das nicht nötig, siehe Abschnitt zu Solar. |

Hinweis: Welche Domains genau freigegeben werden müssen, ist noch offen, bis die Adresse bei Cloudflare bekannt ist. News, Kalender und Solarwerte holt nicht der Fernseher, sondern die Website bei Cloudflare.

## Konto empfang.wallimann@outlook.com absichern

Das Konto `empfang.wallimann@outlook.com` ist ein eigenes Outlook.com-Konto. Es gehört nicht zum Firmen-Outlook, liegt also bei Microsoft ausserhalb der Firmenumgebung. Mitarbeitende laden diese Adresse zu Terminen mit Besuch ein. Die Website liest daraus den Besuch.

Bitte helft sicherzustellen:

1. Starkes, einmaliges Passwort.
2. Anmeldung in zwei Schritten eingeschaltet.
3. Eine Wallimann-Adresse zur Wiederherstellung hinterlegt.
4. Zugangsdaten bei der Geschäftsleitung hinterlegt.
5. Mindestens einmal pro Jahr anmelden. Microsoft kann unbenutzte Konten nach längerer Zeit schliessen.
6. Zusätzlich möglich und noch zu testen: in Outlook.com unter «Junk-E-Mail» nur sichere Absender zulassen. Der Kalender-Link von Outlook.com liefert nämlich nicht mit, wer einen Termin angelegt hat (getestet am 25.11.2026). Die Website kann darum nicht prüfen, ob eine Einladung von einer Wallimann-Adresse stammt. Auf den Bildschirm kommt jeder Termin im Kalender des Kontos, ausser er ist privat, abgesagt oder ganztägig.

Bekannt und offen: Die Konten bei Outlook.com, Cloudflare und GitHub laufen auf Alexander als Privatperson, nicht auf die Firma. Die Geschäftsleitung muss das bestätigen, oder die Konten ziehen später um.

## Späterer Umstieg auf ein Postfach im Firmen-Outlook

Ein Umstieg auf Microsoft 365 der Firma ist möglich. Vorteil: Die Besuchsdaten bleiben in der Firmenumgebung.

1. Die IT legt ein Raumpostfach oder ein geteiltes Postfach an.
2. Der Kalender wird dann über Microsoft Graph (die Schnittstelle von Microsoft für Kalender und Postfächer) mit einer App-Registrierung im Firmenverzeichnis gelesen. Dieser Weg ist noch nicht gebaut.
3. Falls die Firma es erlaubt, geht es auch mit einem veröffentlichten ICS-Link (eine geheime Kalenderadresse) wie heute.
4. In der Website ändert sich nur die Kalenderquelle.

Ob und wann ihr das wollt, ist offen.

## Solar: woher die Werte kommen

Die Anlage ist von Fronius und in Fronius Solar.web registriert. Seit dem 29.12.2026 gibt es dafür einen Präsentations-Link («PublicDisplay») aus Solar.web Premium. Der Server der Website liest damit Leistung, Ertrag, Verlauf und Wetter und zeichnet daraus eine eigene Seite. Einbetten lässt sich die Seite von Fronius nicht, das verbietet Fronius technisch.

Von euch braucht es dafür nichts: kein Gerät, keine Freigabe im Firmennetz, keinen Zugriff auf den Wechselrichter. Der Link steht als `SOLARWEB_LINK` in den geschützten Einstellungen von Cloudflare.

| Weg | Stand |
|---|---|
| Präsentations-Link von Fronius Solar.web | Gewählt. Laut der E-Mail zum Link ein Jahr gratis, danach offen. Keine offizielle Schnittstelle: Baut Fronius die Seite um, muss die Website angepasst werden. |
| Fronius Solar.web, Schnittstelle (Query API) | Nicht nötig. Laut Fronius nur mit Vertrag, Preis offen. |
| Zusatzgerät im Firmennetz, das den Wechselrichter abfragt | Ausweichweg. Die Website ist vorbereitet (`/api/solar`, nur mit `SOLAR_SCHLUESSEL`). |

Nur für den Ausweichweg bräuchten wir vom Installateur:

1. Modell des Wechselrichters (Symo oder GEN24).
2. Seine IP-Adresse im Firmennetz, am besten fest vergeben.
3. Ob die «Solar API» eingeschaltet ist und wer sie einschalten darf. Bei einem GEN24 muss diese lokale Schnittstelle zuerst im Wechselrichter eingeschaltet werden (Menü «Kommunikation»). Ein GEN24 liefert den Tagesertrag nicht direkt, er wird aus dem Gesamtzähler gerechnet.

## Offene Fragen an die IT

1. Marke und Modell des Fernsehers? Kann der Browser nach dem Einschalten von selbst eine Adresse öffnen? Gibt es «Einschalten nach Stromausfall»?
2. Netzwerkanschluss am Fernseher: WLAN oder Kabel? Welche Einschränkungen gelten (Firewall, Filter)?
3. Erlaubte Domain: Welche E-Mail-Domain haben Mitarbeitende, die Besuch anmelden dürfen? Angenommen ist `wallimann.ch`. Bitte bestätigen.
4. Wer sorgt für das Konto `empfang.wallimann@outlook.com` (Absicherung, Zugangsdaten bei der Geschäftsleitung)?
5. Wollt ihr später ein Postfach im Firmen-Outlook anlegen?
6. Welche Domains müssen im Firmennetz freigegeben werden, sobald die Adresse bei Cloudflare bekannt ist?
