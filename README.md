# Münz-Konfigurator

Dreiteilige Spielgeld-Münzen für den 3D-Druck – **Rand plus zwei Mittel-Hälften, alles stützenfrei**. Im Browser einstellen, in 3D ansehen, als ZIP mit STL-Dateien speichern.

**Direkt benutzen:** Münzen https://stefan-hanke.github.io/boardgame-accessories/ · Schalen https://stefan-hanke.github.io/boardgame-accessories/schalen/

![Münz-Konfigurator](docs/screenshot.png)

## Was er kann

- **Dreiteiliger Aufbau ohne Stützen:** Der Rand hat innen einen V-Steg mit 45°-Flanken. Die beiden Hälften liegen von oben und unten darauf und werden Rücken an Rücken verklebt. Passstifte aus 1,75-mm-Filament richten sie zueinander aus.
- **Formen:** Kreis, Oval, Rechteck, Vieleck, Gleichdick. Größe, Dicke, Randbreite, Spiel und Fasen sind einstellbar.
- **Motive & Texte:** 15 Motive (Rose, Fabrik, Bohrturm, Zahnrad, Anker, Krone, Schlägel & Eisen, Dampflok, Segelschiff, Kleeblatt, Hufeisen, Bienenkorb, Kompassrose, Leuchtturm, Waage), Bogenschrift oder Text in der Mitte, Rahmen (Zahnkranz, Ring, Perlkreis). Drei Schriften, eigene TTF/OTF ladbar.
- **Randkante:** Riffelung oder umlaufender Text. Die Schrift bleibt automatisch auf der glatten Kante zwischen den Fasen.
- **UV-Druck-Seiten** (z. B. xTool): Die Seite wird flach und liegt beim Druck mit der Druckfläche auf dem Bett. Dazu gibt es ein UV-PNG mit 720 dpi, einen SVG-Umriss in Originalgröße und eine Druckschablone.
- **Stahlscheibe als Gewicht:** Die Unterlegscheibe sitzt in einer Ringtasche zwischen den Hälften. 1 oder 2 Scheiben, die Auswahl passt automatisch zur Münzgröße. Eigene Scheiben mit eigenen Maßen lassen sich anlegen.
- **Loch in der Mitte:** rund, eckig oder genau so groß wie das Loch der Stahlscheibe. Im letzten Fall halten Zentrierrippen die Scheibe mittig.
- **Düse 0,4 / 0,2:** Mindestschrifthöhen und eine Prüfung auf Details, die schmaler sind als die Düse druckt.
- **Gewicht je Münzwert:** Kunststoff aus dem echten Volumen, Stahl aus den Scheibenmaßen. Zum Vergleich daneben echte Münzen (Euro, Pfund, Pokerchip …).
- **Export:** ZIP mit STL-Dateien für jeden Wert, UV-Vorlagen und einer Anleitung (`LIESMICH.txt`).

Alles läuft im Browser. Es gibt keinen Server, keine Anmeldung, und keine Daten verlassen den Rechner. Einstellungen bleiben im Browser gespeichert und lassen sich als JSON sichern.

## Schalen-Generator

Unter [`schalen/`](schalen/) liegt ein zweiter Generator für Münz-, Token- und Ressourcenschalen: rechteckig, rund oder sechseckig, mit Fächern bzw. Sektoren, Ausrollrundung am Fachboden, gerundeten Kanten, Außenwand-Schräge, Stapelfuß und Griffmulden. Export als ZIP mit STL. Er nutzt denselben Rechenkern (manifold-3d) und liegt auf GitHub Pages unter https://stefan-hanke.github.io/boardgame-accessories/schalen/.

## Drucken – kurz

Ausführliche Drucktipps, passend zu den eigenen Einstellungen, stehen im Konfigurator unter **Drucktipps** und in der `LIESMICH.txt` im ZIP.

- Wandgenerator auf **Arachne** stellen (Bambu Studio: Prozess → Qualität → Wandgenerator). Arachne passt die Linienbreite an und druckt schmale Schrift deutlich sauberer. Bambu Studio steht ab Werk auf Classic.
- Rand flach drucken. Mit Kantentext 0,12 mm Schichthöhe, mit 0,2er-Düse 0,08 mm.
- Relief-Hälften: Rückseite aufs Bett. UV-Hälften: Druckfläche aufs Bett. Die Dateien liegen schon richtig gedreht im ZIP.
- Für zweifarbige Hälften nennt die Anleitung die Höhe für den Filamentwechsel.
- Zusammenbau: Stifte stecken, Scheibe einlegen, Avers in den Rand setzen, Kleber drauf, Revers von unten einsetzen.

## Selbst starten

Die Seite besteht nur aus statischen Dateien. Die ES-Module brauchen aber einen Webserver, ein Doppelklick auf `index.html` reicht nicht. Lokal zum Ausprobieren:

```sh
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

| Datei | Inhalt |
|---|---|
| `index.html` | Seite und Gestaltung |
| `app.js` | Bedienung, 3D-Vorschau (three.js), Export |
| `coin-core.js` | Geometrie: Rand, Hälften, Schablone, Prüfungen (manifold-3d) |
| `presets.js` | Vorlagen |
| `assets.js` | eingebettete WebAssembly von manifold-3d, Schriften, Motive |
| `manifold.js` | JavaScript-Teil von manifold-3d |
| `schalen/` | Schalen-Generator (`index.html`, `app.js`, `schalen-core.js`) |

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Alle Motive sind eigene Zeichnungen und stehen ebenfalls unter MIT.

Eingebettete und geladene Fremdkomponenten haben eigene Lizenzen, siehe [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) und den Ordner `licenses/`.
