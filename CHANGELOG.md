# Changelog / Patchnotes – Real Engine Simulator

## v2.0.0 – 23.12.2026 (Großes Realismus-, Audio-, Diesel- & Physik-Update)

### 🎧 Audio & Turbolader
- **Komplett neuer 3-Wege-Auspuff-Waveguide** (Hauptrohr, Sekundärrohr, Krümmer-/Sammler-Reflexion + Endrohr-Abstrahlung) in `js/audio-dsp.js`.
- **Zyklus-Streuung pro Zylinder:** Natürliche Schwankungen in Amplitude und Zündtiming für organischen Leerlauf.
- **Echtes Compressor-Surge (`STU-TU-TU-TU`):**
  - 3-Schicht-SVF-Resonanzmodell mit scharfem Blade-Stall-Anschlag, abfallendem Sweep pro Impuls, harter Trennung zwischen den Schlägen und langsamer werdendem Rhythmus.
  - Exklusiv aktiv bei **BOV-Delete (Compressor Flutter)**, **Externem 44mm Wastegate (Screamer)** und **Dual 50mm V-Band Wastegates (ALS)**.
  - Lautstärke, Tonhöhe und Impulszahl skalieren direkt mit dem echten **Ladedruck**.
- **Peak-Boost-Latch-Fix:** BOV und Turbo-Flutter lösen jetzt auch beim weichen Loslassen von `W`/Leertaste und beim Hochschalten zuverlässig aus.
- **Zweistufiges BOV (`PSSSHHHT`) & Noise-Excited Turbo-Spool:** Kein Sinus-Pfeifen mehr, inklusive realistischem Auslauf-Pfeifen (Coast-down).
- **Wankel `BRAP-BRAP-BRAP`:** Direkt an die gewählte Porting-Stufe (Werkstatt & ECU) gekoppelt – langsamer, drehzahlabhängiger Niederfrequenz-Rhythmus im Leerlauf.
- **Komplett überarbeiteter Diesel-Sound:** Tiefer TDI-Growl, realistisches PD-Leerlaufnageln, laute **„TDI Eule“ (VTG Owl-Hoot)** bei Straight-Pipes und trockener Stakkato-**Popcorn-Limiter** ohne Benziner-Backfire.
- **Master-Lautstärke um 50 % reduziert** für angenehmeren Standardpegel.

### 🏎️ Neue Motoren (jetzt 51 Presets)
18 neue reale & ikonische Motoren in `js/presets.js`:
- **Reihenmotoren:** `1.0L R4 Superbike (14.500 U/min)`, `3.2L R6 Sauger (ITB Racing)`, `3.0L Toyota 2JZ-GTE (R6 Twin-Turbo)`, `2.0L Honda K20A2 (R4 i-VTEC)`
- **V-Motoren:** `1.2L V2 90° L-Twin (Superbike)`, `6.2L V8 Kompressor (Muscle)`, `4.0L BMW S65B40 (V8 M3)`, `3.0L V10 Formel-1 (18.500 U/min)`, `3.5L V12 Formel-1 (14.500 U/min)`
- **Boxermotoren:** `3.8L Boxer-6 BiTurbo (Super-GT)`, `2.5L Subaru EJ257 (Boxer-4 Turbo UEL)`
- **Kreiskolben:** `2.0L Wankel 3-Rotor Turbo (20B)`
- **Zweitakter:** `500cc V4 Zweitakt (GP Legend)`, `88cc Airsal Xtrem (Minarelli LC 2-Takt)`
- **Sternmotor:** `29.8L 9-Zylinder Sternmotor`
- **Dieselmotoren:** `1.9L TDI Pumpe-Düse (PD130 / ARL)`, `1.9L VW TDI (ALH VEP-Diesel)`, `2.0L VW TDI (EA288 Common-Rail)`, `3.0L R6 Tri-Turbo Diesel`

### 🛠️ Neue Diesel-Tuningteile (`js/parts.js`)
- **Turbolader:** `Garrett GTB1756VK VTG`, `Garrett GTB2260VK Hybrid (1.9 TDI Legende)`, `Triple-Turbo Diesel Monster (S475 + Dual S369)`
- **Einspritzung / Pumpen:** `Bosio Race 520 Düsen`, `Firad +80% PD-Elemente`, `Firad +120% PD-Elemente + Billet Tandem-Pumpe`
- **Abgasanlage:** `2,5"–3" Straight-Pipe „TDI Eule“ (Owl-Pipe)`, `Dual 5" Chrome Diesel Stacks (Big-Rig)`

### 📐 Berechnungs-Engine (`js/engine-calc.js`) & Physik (`js/physics.js`)
- **Realistische BMEP / FMEP-Leistungsformel** mit exakter SI-Umrechnung (`P = T × RPM / 7023,5`), dichte-basierter Ladedruckskalierung, weicher `tanh`-Sättigung und zyklusgemitteltem Nutzmoment am Dyno.
- **Thermischer Verdichtungswirkungsgrad** (`1 - cr^-0.3`) & Einfluss auf die Klopfgrenze.
- **Lambda-basiertes AFR-Modell** (stetige Kurve mit Maximum bei `Lambda = 0,86`, kein doppelter E85-Faktor mehr).
- **Portierung aus `EngineCalculator-1.0.18`:** Bohrung/Hub, Pleuelverhältnis `L/S`, Seitenkraft-Index, dynamische Verdichtung (DCR), mittlere & maximale Kolbengeschwindigkeit, Beschleunigung in `g`, Luftbedarf (`kg/h`), Düsen-Empfehlung (`cc/min`), Ventil-/Kolben-Kollisionsprüfung (`720°`-Scan) und farbcodierte Konstruktions-Warnungen.
- **Realistische Fahrzeugklassen:** Masse, Radradius, `cw·A`, Rollwiderstand und kurze Endübersetzung für 50cc/125cc/250cc Zweitakter, Motorräder, PKW und LKW.
- **Sofortige Gasannahme ohne Nachlaufen (Rev-Hang)** im Neutralgang bei allen Motoren.
- **Saubere Schaltpause ohne Begrenzer-Hänger** (auch bei Manual + Flat-Foot Shift).

### 🎨 2D-Schnittmodell, UI, ECU & Komfort
- **2D-Renderer (`js/renderer.js`):** Studio-Vignette, Honkreuzschliff & Ölfilm-Glanz, animierte Einlass- **und** Auslass-Strömungen, Stehbolzen, Wankel-Innenzahnkranz + Exzenter-Markierung, mehrschichtige Auspuffflamme mit Funken.
- **Aufgeräumtes Cockpit-Layout:** **`Motoren-Auswahl`** wieder in voller Höhe; **`Technische Daten`** im unteren rechten Panel zweispaltig mit Reitern **`Tech. Daten`** | **`Audio`** | **`Kolben-Kurve`** (live mitlaufender Kolben-Kinematik-Graph!).
- **ECU:** Neuer **`Leerlaufdrehzahl (Idle RPM)`**-Regler für alle Motoren + **Mehrfachauswahl** im 8×8-Kennfeld (Drag / Touch-Drag, `Shift+Klick`, `Strg+Klick`, Zeilen-/Spaltenkopf, `Alle (64)`).
- **Motorenbauer:** Gewählter Motor wird automatisch in den Builder übernommen.

### 🐛 Alle 26 GitHub-Issues behoben (`#2` – `#27`)
Behoben in Commit `9337e56` (alle 26 Issues geschlossen, verifiziert mit Headless Chrome: **0 JS-Fehler**, `QA_SUMMARY: PASS=24 FAIL=0`):
- `#2`/`#3`: Drehzahlabhängige Klopfgrenze + Diesel-Klopfmodell deaktiviert.
- `#4`/`#5`: Luftmasse/Kraftstoff für Wankel & Zweitakter korrigiert + Seriendüsen/-pumpen mit ≥ 25 % Reserve.
- `#6`/`#7`: Lambda-Modell ohne doppelten E85-Faktor + stetige AFR-Kurve.
- `#8`/`#9`/`#10`: Verdichtungswirkungsgrad, weiche BMEP-Sättigung, angepasster Dyno-Sweep.
- `#11`/`#25`: Verbesserte PS-Schätzung im Builder + `crossplane`/`flatplane` nur für 8 Zylinder.
- `#12`/`#13`/`#14`: Klickbare OBD-Reparaturbuttons, kein hängendes Gas bei `blur`/`visibilitychange`, `Ctrl`/`Meta`/`Alt`-Kürzel ignoriert.
- `#15`/`#18`/`#19`: Auto/CVT startet im Automatikmodus, Reset erhält ungespeicherte Eigenbauten & Laufzustand, ECU-Presets setzen alles sauber zurück.
- `#16`/`#17`: Strenge JSON-Import-Validierung, geschützter `requestAnimationFrame`-Loop & **XSS-Schutz** per HTML-Escaping.
- `#20`/`#21`/`#22`: Vergaser-Idealbedüsung, OHV-V8/V10-Drehzahllimit, Fahrzeugklassen.
- `#23`/`#24`/`#26`/`#27`: Schadens-Logik, Auspuff-Regler-Minimum, mobiles Layout (`<= 640px`) + Pointer Events, Anlasser-Timeout (8 s), Launch Control nur im 1. Gang `< 10 km/h`, Schalt-Drehzahlbremse inkl. `omega`.
