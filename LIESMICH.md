# Zyklus – Periodentracker mit Kinderwunsch

Eigene Web-App (PWA): läuft im Handy-Browser, lässt sich wie eine App auf den Startbildschirm legen, funktioniert danach offline. **Alle Daten bleiben auf dem Handy.** Kein Konto, kein Server, keine Werbung.

Marktvergleich und Begründung: `MARKTANALYSE.md`.

## Funktionen

- **Heute:** Zyklustag, Status (Periode / fruchtbar / Eisprung / überfällig), nächste Periode mit ± Spanne, Eisprung mit Kennzeichnung *geschätzt / LH-Test / Temperatur bestätigt*, fruchtbares Fenster mit den besten Tagen.
- **Kinderwunsch:** Folsäure abhaken, Testdatum, Ein-Tipp „LH positiv“, Tipps, Hinweis wann zum Arzt (12 bzw. ab 35: 6 Monate), Ruhemodus ohne Prozente.
- **Eintragen je Tag:** Blutung (inkl. Schmierblutung), Basaltemperatur, LH-Test, Zervixschleim, Sex, Folsäure, Schwangerschaftstest, Körper, Stimmung, Notiz.
- **Kalender:** Periode, erwartete Periode, fruchtbare Tage, Eisprung, Einträge; Tippen zum Nachtragen.
- **Verlauf:** Ø Zykluslänge, Schwankung, gelernte Lutealphase, Temperaturkurve mit Hilfslinie, Tabelle aller Zyklen.
- **Schwangerschaftsmodus:** SSW (z. B. 6+3), Drittel, Geburtstermin, nächste Schritte (Ersttermin, Eltern-Kind-Pass).
- **Partner:** Kalenderdatei (.ics) mit fruchtbaren Tagen, Eisprung und Periode für 6 Zyklen; neutrale Titel möglich.
- **Datenschutz:** optionale PIN mit AES-256-Verschlüsselung, Backup speichern/laden, alles löschen.

## Aufs Handy bringen

Die App braucht eine **https-Adresse**, damit sie sich installieren lässt und offline läuft. Die Daten wandern dabei nicht mit: die Adresse liefert nur den Programmcode, gespeichert wird im Browser des Handys.

1. Ordner `apps/zyklus` auf einen kostenlosen statischen Hoster legen (z. B. GitHub Pages oder Netlify Drop: Ordner ins Browserfenster ziehen).
2. Adresse am Handy öffnen.
   - **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“.
   - **Android (Chrome):** Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.
3. Ab dann über das Symbol starten. Unter „Mehr“ gleich eine PIN setzen und ab und zu „Backup speichern“.

Wichtig: Immer dieselbe Adresse und denselben Browser verwenden, sonst sieht die App die Daten nicht. Beim Handywechsel: Backup speichern → am neuen Handy „Backup laden“.

## Am PC testen

```
npx --yes http-server@14.1.1 apps/zyklus -p 5180 -c-
```
dann http://localhost:5180 öffnen. Berechnungen prüfen: `node apps/zyklus/test/logik.test.js` (14 Tests).

## Grenzen

- Kein Verhütungsmittel, kein Medizinprodukt.
- Temperaturauswertung ist die vereinfachte 3-über-6-Regel ohne die Ausnahmeregeln von Sensiplan.
- Bei unregelmäßigen Zyklen (Schwankung über 7–9 Tage) sind Kalender-Vorhersagen unsicher, LH-Tests sind dann verlässlicher.
