# Periodentracker mit Kinderwunsch – Marktanalyse (02.12.2026)

Grundlage: bekannte Funktionen, Preise und dokumentierte Datenschutzfälle der großen Apps (Stand Wissensbasis 2026). Preise schwanken je Land und Aktion.

## Die Apps am Markt

| App | Stärke | Schwäche | Kosten |
|---|---|---|---|
| **Flo** | Riesige Nutzerbasis, schöne Oberfläche, Schwangerschaftsmodus, Partner-App | FTC-Vergleich 2021 wegen Weitergabe von Gesundheitsdaten an Facebook/Google; 2025 Urteil in US-Sammelklage (Meta haftet). Viele Funktionen hinter Abo, viel Werbung für Premium | Gratis-Basis, Premium ca. 40–60 €/Jahr |
| **Clue** (Berlin) | DSGVO, sachlich, wissenschaftlicher Ton, „Clue Conceive“ für Kinderwunsch | Konto nötig, Kinderwunsch-Teil kostenpflichtig, Vorhersage rein aus Kalenderdaten | Clue Plus ca. 30–40 €/Jahr |
| **Natural Cycles** | Zertifiziertes Medizinprodukt, Temperatur-Algorithmus, Modus „Schwanger werden“ | Teuer, braucht Thermometer oder Wearable, Konto, Cloud | ca. 100 €/Jahr |
| **Premom / Ovia** | LH-Teststreifen abfotografieren, Kurven, Kinderwunsch-Fokus | Premom: FTC-Verfahren 2023 wegen Datenweitergabe; viel Werbung | gratis/Abo |
| **Apple Health / Samsung Health** | Gratis, im System, mit Uhr rückwirkende Eisprung-Schätzung über Hauttemperatur | Kein echter Kinderwunsch-Begleiter, wenig Erklärung, Partner nicht eingebunden | gratis |
| **drip.** (Open Source, DE) | Alles lokal, symptothermal, kein Konto | Bewusst keine Vorhersage der fruchtbaren Tage als Kinderwunsch-Hilfe, nüchtern, kein Schwangerschaftsmodus | gratis |
| **myNFP / Lady Cycle** (NFP, DE) | Sensiplan-Auswertung der Temperatur, sehr genau bei sauberer Messung | Lernkurve, altmodische Bedienung, teils kostenpflichtig | Abo |

## Was Nutzerinnen immer wieder bemängeln

1. **Datenschutz:** Zyklus- und Kinderwunschdaten sind hochsensibel. Mehrere große Anbieter haben Daten an Werbenetzwerke gegeben.
2. **Bezahlschranke** genau bei den Funktionen, die man beim Kinderwunsch braucht (fruchtbares Fenster genau, LH-Auswertung, Temperaturkurve).
3. **Scheingenauigkeit:** ein einziges Datum für Eisprung und Periode, obwohl reine Kalenderrechnung um mehrere Tage daneben liegen kann.
4. **Signale werden nicht kombiniert:** LH-Test, Temperatur und Zervixschleim landen in Listen, verschieben aber die Vorhersage nicht.
5. **Druck beim Kinderwunsch:** dauernde Prozent-Anzeigen „Chance heute 33 %“ stressen.
6. **Partner bleibt außen vor** oder braucht ein eigenes Konto.

## Was die eigene App deshalb macht (Verbesserungen)

| Lücke | Lösung in „Zyklus“ |
|---|---|
| Datenschutz | Alles bleibt am Handy. Kein Konto, kein Server, keine Werbung, kein Tracking. Optional PIN mit echter Verschlüsselung (AES-GCM). Backup als Datei. |
| Bezahlschranke | Alles drin, gratis. |
| Scheingenauigkeit | Periode mit Spanne (± Tage aus der eigenen Schwankung), Eisprung gekennzeichnet als *geschätzt*, *LH* oder *bestätigt*. |
| Signale kombinieren | Positiver LH-Test → Eisprung ≈ Folgetag. Temperatur: 3-über-6-Regel bestätigt den Eisprung. Die App lernt daraus die eigene Lutealphase und rechnet die nächste Periode genauer. |
| Kinderwunsch | Beste Tage hervorgehoben, Testdatum, Folsäure-Abhaken, Hinweis wann zum Arzt, Schwangerschaftsmodus mit SSW und Geburtstermin. |
| Druck | Ruhemodus: Prozente aus (Standard), nur „hohe / mittlere Chance“. |
| Partner | Kalender-Datei (.ics) mit fruchtbaren Tagen und Periode für den Kalender des Partners. |

## Fachliche Grundlagen in der App

- Fruchtbares Fenster: 5 Tage vor bis 1 Tag nach dem Eisprung. Empfängnis-Chancen je Tag nach Wilcox et al., NEJM 1995 (rund 10 % fünf Tage vorher bis rund 33 % am Eisprungtag, danach kaum).
- Eisprung ≈ nächste Periode minus Lutealphase (Standard 14 Tage, wird gelernt).
- Temperatur: vereinfachte 3-über-6-Regel (drei Werte über dem Höchstwert der sechs davor, der dritte mindestens 0,2 °C darüber). Ausnahmeregeln von Sensiplan sind nicht drin.
- Geburtstermin: Naegele (erster Tag der letzten Periode + 280 Tage), korrigiert um die eigene Zykluslänge.
- Folsäure 400 µg täglich, ab mindestens 4 Wochen vor der Empfängnis bis Ende des ersten Drittels.
- Arzt: nach 12 Monaten ohne Schwangerschaft (ab 35: nach 6 Monaten), bei Zyklen unter 21 oder über 35 Tagen, Blutung über 7 Tage.

**Grenze:** Die App ist kein Verhütungsmittel und kein Medizinprodukt. Sie hilft beim Planen, ersetzt keine Frauenärztin.
