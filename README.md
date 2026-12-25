# Real Engine Simulator

Echtzeit-Motorensimulation im Browser mit 2D-Schnittmodell, prozeduralem Verbrennungssound (AudioWorklet / WebAudio), Werkstatt-Tuning, freiprogrammierbarem Steuergerät (ECU), eigenem Motorenbauer, Vergaser-Bedüsung, Leistungsprüfstand (Dyno), Zeitlupe und OBD-II-Diagnose.

## Funktionen
- **Cockpit & Prüfstand:** Animiertes 2D-Schnittmodell (anklickbare Baugruppen), Drehzahlmesser, digitale `km/h`-Anzeige mit `Vmax` und Gang-Info, Dyno mit 3-Kurven-Vergleich, stufenlose Zeitlupe (`2%–100%`) und Live-Schnelltuning.
- **3D-Ansicht:** Für alle 67 Motoren eine 3D-Ansicht mit einzeln anwählbaren Teilen (63 GLB-Detailmodelle unter `assets/models/engines/`, 3 prozedurale Simson-3D-Modelle sowie Trabant-Alias), angetrieben vom Kurbelwinkel der Simulation. Turbolader, Kompressoren, Vergaser, Luftfilter und Krümmer aus der Werkstatt werden am Modell getauscht (`assets/models/parts/`); alle übrigen Werkstatt-Teile (Zylinderkopf, VVT, Abgasanlage, Getriebe, Kühlung, Dieselpumpen, Zweitakt- und Wankelteile …) werden an den vermessenen Bauteilen des Modells gebaut (`js/engine3d/bolt-ons*.js`). Eigene Motoren nutzen die prozedurale Ansicht.
- **3D-Testfahrt:** Rundkurs mit ¼-Meile, 17 wählbaren Fahrzeugen (11 GLB-Detailfahrzeuge unter `assets/models/vehicles/*.glb`, 5 prozedurale Fahrzeuge, Fallback `assets/models/car.glb`) und 16 Strecken-Assets (`assets/models/track/*.glb`), angetrieben vom gewählten und umgebauten Motor, der auch im Motorraum sitzt. Tasten: WASD/Pfeile fahren, Leertaste Handbremse, C Kupplung, X rückwärts, L Launch Control, T Automatik, F ESP/TC umschalten, V Kamera, H Haube, Rücktaste Start.
- **Tests:** `npm test` (Node ab 22.7, keine Abhängigkeiten), `npm run check` prüft die Syntax.
- **Werkstatt (10 Kategorien, 190+ Teile):** Getrennte Kategorien für Turbolader, Kompressoren (inkl. Twin-Charged), Ladeluftkühlung & WMI, Ansaugung, Kraftstoff/Vergaser/Injektoren, Zündung & NOS, Motorblock/Zylinderkopf/VVL (OHV, SOHC, DOHC, Desmo, Freevalve, VTEC), Kühlung & Schmierung, Abgasanlage sowie Getriebe/Kupplung/Differential.
- **Steuergerät (ECU) & Vergaser:** 8×8-Kennfelder (Ziel-AFR, Zündwinkel/SOI, Ladedruck, VVT/Rail/PV/OMP, Gaspedal), Stage 1–4 Presets, Rolling Coal (Diesel), Anti-Lag, Launch Control & Schubknallen – im Vergaser-Modus automatisch umgeschaltet auf Bedüsung, Venturi, Nadelclip, Choke & Zündverteiler.
- **Motorenbauer:** Eigene Motoren konfigurieren (Bauart, Zylinder, Bohrung, Hub, Verdichtung, Aufladung u. v. m.) und lokal speichern/exportieren.
- **OBD-II & Schäden:** Zuschaltbare Verschleiß-/Schadenssimulation mit Fehlercodes, Live-PIDs und Reparaturfunktion.

## Steuerung
- **W / Leertaste / ↑**: Gas geben
- **S / ↓**: Bremse
- **C**: Kupplung
- **L**: Launch Control
- **Q / R**: Runter- / Hochschalten (`0`/`N` = Neutral, `1`–`8` = Gänge)
- **E**: Motor starten / stoppen
- **K**: Kraftstoff ein / aus
- **D**: Dyno-Lauf starten / stoppen
- **M**: Ton stumm / an

## Lokal starten
```powershell
powershell -ExecutionPolicy Bypass -File .\start-server.ps1 -Port 8080
```
Danach im Browser `http://localhost:8080/` öffnen.

## Hosting auf GitHub Pages
Alle Pfade im Projekt sind relativ – es ist kein Build-Schritt erforderlich. In den Repository-Einstellungen unter **Settings → Pages → Build and deployment** den Branch `main` und den Ordner `/ (root)` wählen.

## Patchnotes
Alle Änderungen und neuen Features findest du in der [CHANGELOG.md](CHANGELOG.md).
