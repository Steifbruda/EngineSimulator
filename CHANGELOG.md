# Changelog / Patchnotes – Real Engine Simulator

## v0.2.2-beta – 27.12.2026

### 🛠️ Umfassende 3D-Clipping-, Kinematik-, Physik- & UI-Korrekturen (#175–#185)
- **Engine3D Custom & Kinematik (`#175`, `#176`):** Steuerkettenabdeckung vs. Riementrieb (`accX4T`) & Boxer-H-/T-Deckel korrigiert; Kompressor-Höhe & V-Tal ohne hohes Saugplenum (0 % Kopf-/Ventildeckel-Clipping); Boxer-Sauger-Abgas horizontal unter Block; Inline-Twin-Turbo-Staffelung & `quad_turbo` V/W; Anlasser-Teilkreisabstand; Engwinkel-V-Blockkontur (VR6); Boxer-`oil_filter` & V-`alternator_housing`; 2T-`intake_rubber`; Wankel-Turbo auf `+Y` (inkl. Twin) + Epitrochoid-/Rotor-/Apex-Seal-Ausrichtung + `-T/3`-Phase + Zuganker; 4T-Ventilfedern (`dir=1`) & Stößel/Teller auf echter Ventilachse; W12/W16 `y0Mm=0` + breitere Köpfe/Kopfdichtung; Sternmotor `crank_pin`, `master_rod_flange`, Abgasrohre, Vergasergehäuse & Kipphebel; Simson `carb_body_1` `housing: true`, Stutzen & `clutch_drum`-Übersetzung.
- **Engine3D Core & Bolt-Ons (`#177`, `#178`, `#179`):** `_torqueRoll` auf `rotation.x`; Cutaway-Raycaster-ClipPlane-Check; Double-Dispose-Guard in `replaceBaseMounts()`; `turbine_housing` glüht wieder; Custom-Turbo-Rückbau (`tc_none`/`sc_none`); 5 fehlende V6/V12 in `VALLEY_BLOWER`; toter Legacy-Code (`parts-core.js`, `createMaterials`, `_buildReciprocating`/`_buildWankel`/`_buildRadial`) entfernt; `rotaryValve`-Scheibe korrekt in `+Y`; `itbPlenum` mit `applyMatrix4`; `radial-9` Turbo-Filter kollisionsfrei; `wmi_meth` Halter/Pumpe; `wastegates` lokale Obstacles + `nearestOn`-Feed; `headValvetrain` Halbschalen-`hump` & korrekte Öldeckel-/Spulenring-Höhe; `carGearbox + torqueConverter` Glocke über Wandler; `bikeDrive` Custom-2T-Guard; `carRadiator` EWP hinter Outlet + Halter; `bikeRadiator` Custom-2T-Delegation.
- **Drive3D Fahrzeuge, Strecke & Laufzeit (`#180`, `#181`):** Legacy-Haube öffnet korrekt nach oben (`HOOD_OPEN`) & `engineBay.max.y = 0.74`; V1-Innenraumteile animiert; `lkw` `hoodEye` & `motorrad` `exhaustTips` korrigiert; `makeWheelWellArch` ohne Null-Normalen (`DoubleSide`); `makeCurvedFender` geschlossene Kanten; `makeCarWheel` `swRing` außen; S51-`rFend`, Trabant-Unterboden/Spritzwand, Bierkasten-Spur & Monstertruck-Spur/Fahrwerk korrigiert; `track-props.js` Leitplanken-/Tribünen-/Flutlicht-/Boxen-Kollisionen & Fahnen/Off-Track-Props auf `y = -0.06`; Launch-Qualm-Guard; 144-Hz-Fix in `_animateEngine(physics, step)` & `_loadEngine`-Fehlerpfad.
- **Physik, OBD2, ECU, Builder, Audio & 2D-Renderer (`#182`, `#183`):** Kein Phantom-Klopfen/`P0325` ohne Kraftstoff oder bei `0 U/min`; `P0172`-Schwelle auf `lambda < 0.68` (Stage 4 ohne Falsch-DTC); Getriebe-Chips zählen Neutral nicht mehr mit (`cvt` = `Stufenlos`); Wankel-`customRotaryLiters`-Reset; dynamischer Dyno-Start-Cutoff; E85/Methanol in `computeEngineAnalysis`; dynamisches Anlasser-Limit in Audio/HUD & Audio-Cut bei Motorschaden/Spark-Blowout; 2T ohne Öldruck-Fehlalarm; 2D-Renderer Gegengewicht, Vergaser ohne übermalendes EFI-Plenum & Boxer-Kurbelwangen.
- **App UI, CSS, Dev-Server & Paket (`#184`, `#185`):** `res_last_preset`-Restore aktualisiert ECU/OBD2; Light-Mode Dyno-PNG & `.part-card.equipped .part-badge`; Drive3D-Modal-Tastatur- & `Space`-Button-Guard; Drive3D-HUD-Breakpoint (`1380px`); Favoriten/Löschen-Buttons barrierefrei (`<div class="preset-item">`); Patchnotes-Backticks in `**...**`; Async-Race in `setCutawayMode`; `start-server.ps1` `.md`-MIME & `WaitHandle.Close()`; `package.json` `"type": "module"` + `"version": "0.2.2-beta"`.

### 🚀 Audio, Profi-HUD, Cockpit-Instrumente, Werkstatt & Komfort
- **3D-Testfahrt Audio & Profi-HUD:** Synthetisches **Reifenquietschen** (zweistimmige Bandpass-Resonanz auf Asphalt/Curb, Schotter-/Gras-Rauschen auf Wiese) und geschwindigkeitsabhängiges **Fahrtwind-Rauschen** (`js/audio-dsp.js`, `js/audio.js`); Live-**Drehzahlband**, **TC- & Untergrund-Anzeige**, sichtbare **Bestzeiten (`PB`)** und **2D-Streckenkarte (Minimap)** im HUD.
- **Cockpit-Instrumente & 3D-Komfort:** Neue **Thermal- & Öldruck-Leiste** (`Wasser`, `Öl`, `Öldruck`, `EGT`) mit Warn-/Kritisch-Farben und realistischem **Öldruck-Modell** in `js/physics.js` (Viskosität, Drehzahl, Trockensumpf, Motorschaden); **360° Auto-Rotate** (`🔄 Drehen`) in der 3D-Ansicht; **Dyno PNG-Export** (`📷 PNG`).
- **Werkstatt & Bedienung:** Kompakte **Stat-Delta-Chips** direkt auf jeder Teilekarte (z. B. `+1.55 bar`, `+12% Flow`, `+1200 U/min`, `−20% Masse`, `ROZ`/`cc/min`/`i`), **Motoren-Favoriten (`★`)** mit Filter `★ Favoriten`, sowie automatisches Speichern von **2D/3D-Ansicht**, **Lautstärke** und **zuletzt gewähltem Motor**.

### 🎬 Vollständige 3D-Modelle & Realismus-Animationen für alle Motoren und Teile
- **Lückenlose 360°-Gehäusekapselung für 2-Takt, Boxer & Sternmotor (`js/engine3d/custom-engine.js`):** 2-Takt-Zylinder sitzen jetzt mit Fußflansch, Muttern, Überströmkanal-Wülsten und vollflächigen Kühlrippen tief und spaltfrei im skulptierten Kurbelgehäuse (auch bei extremen Langpleueln wie `rod=140 mm` – keine sichtbaren Pleuelstangen mehr); Membranblöcke sind bündig am Zylinder verankert; das 2T-Turbo-Druckplenum besitzt gewölbte Endkappen und gebogene Runners. Boxer-4-Takter (`halfW = deckDist`) und Sternmotor-Zylinder (`cylBot = rM * 1.85` bis `cylTop` über OT) sind ebenfalls zu 100 % abgedichtet. Neuer automatischer 360°-Kapselungstest über 11 Bauarten in `tests/custom-engine-3d.test.mjs`.
- **1:1 `i4-sport.glb`-CAD-Proportionen & echte Blender-GLB-Turbolader für alle Custom-Motoren (`js/engine3d/custom-engine-parts.js`, `js/engine3d/custom-engine.js`, `js/engine3d/engine-models.js`, `js/engine3d/engine3d-view.js`):** Exakte Vermessung und Übernahme der Proportionen von `2.0L R4 Sport DOHC` (`i4-sport.glb`): taillierter Motorblock, zweistufige gestufte Ölwanne, breiter muskulöser DOHC-Zylinderkopf, skulptierter Doppel-Nockenwellen-Ventildeckel mit vertieftem Zündkerzental, birnenförmige Steuerkettenabdeckung, geschwungene Guss-Ansaugbrücke mit gebogenen Runners, kompakter Turbo-Abgaskrümmer ohne Überhang über Zyl. 1/N sowie symmetrische Doppel-FMICs für V-/W-/Boxer-Biturbos. Echte Blender-Einheiten (`units/turbo.glb`, `turbo-m.glb`, `turbo-vtg.glb`) werden asynchron über `replaceBaseMounts()` nahtlos in Custom-Motoren eingesetzt (inkl. sauberer Ressourcen-Freigabe).
- **Werkstatt Wasser/Luft-Ladeluftkühler (`water_air` / `wmi_meth`) repariert (`js/engine3d/bolt-ons-induction.js`):** Der W2A-Chargecooler wird nun kollisionsfrei auf der Ansaugseite statt vor der Steuerkette positioniert; der Front-Wärmetauscher misst `bodyFrontX()` ohne alten FMIC (schwebt nicht mehr auf dem Raster), und beide Kühlwasserschläuche laufen sauber außen um Lichtmaschine und Riementrieb herum.
- **Blender-GLB-Qualität für alle Custom- & Motorenbauer-Motoren (`js/engine3d/custom-engine-parts.js`, `js/engine3d/custom-engine.js`):** Kompletter CAD-Neuaufbau für alle 6 Bauarten (Reihen-, V-, W-, Boxer-, Stern- und Wankel-Motoren), 2-Takt/4-Takt, Otto/Diesel sowie Sauger/Turbo/Biturbo/Kompressor/Twincharged – mit exakter linearer PBR-Materialpalette (`FrontSide`, transparente Gehäuse ohne Doppelwand-Schleier), skulptierten Motorblöcken/Ölwannen/Ventildeckeln (rubinrot bei Otto), Pent-Roof-Ventilen & Nockenwellen-Lagerbrücken, gelochten Kettenrädern & Riemenscheiben, echter Einzelglied-Rollenkette, flachem Tangenten-Keilrippenriemen, geschlitzter Lichtmaschine mit sichtbarem Kupferrotor, Spiral-Turboladern inkl. Downpipe/Kat/Lambdasonde, 28-Falten-Kegelfiltern und Bar-and-Plate-Ladeluftkühler mit Zickzack-Wellrippen.
- **2-Takt Turbo & Proportionen korrigiert:** Aufgeladene 2-Takter (inkl. Multi-Bank V/Boxer) nutzen ein geschlossenes Druckplenum & Sammelkrümmer statt offener Einzelfilter, nicht-überlappende Kühlrippen-Zylinder und kompakte Polradzündung; 2-Takt-Sauger zeigen sauber aufgefächerte Resonanzbirnen; Biturbo-LLK trennt heißen & kalten Anschluss am Endkasten (kein toter Extra-Stutzen bei Single-Turbo); COP-Zündspulen sitzen bündig auf dem Ventildeckel; `head_gasket` mit echten Zylinderbohrungen, `valve_cover_bolts`, `timing_cover`, Diesel-Hochdruckleitungen & gestaffelte Multi-Bank-Steuerketten; **echte geschwungene Fächerkrümmer mit Kopfflansch/Stehbolzen, koaxiale vertikale Downpipe + verschweißter Katalysator + Sechskant-Messing-Lambdasonde** für alle Sauger/Turbos/Wankel (keine offenen Rohre oder querliegenden Kats mehr), **verschraubter T3/T4-Turbo-Flanschübergang**, plastische **Block-Gussrippen, Froststopfen & Ölwannen-Kühlrippen** für den Solid-Modus; Sternmotor mit aerodynamischen Propellerblättern & Endrohr-Kragen; Wankel mit 96-Segment-Epitrochoide, hellen Rotoren, gebogenen Runners & Fuel-Rail; `bolt-ons.js` BOV proportional skaliert; FMIC-Verrohrung weicht Kompressorriemen aus; Template-Geometrien sauber freigegeben; UI-Anzeige **Bauart** & W-Motor-Umschaltung im Motorenbauer sowie 3D-Testfahrt Cache-Key korrigiert.
- **Animierte Werkstatt-Anbauteile & bisher statische GLB-Teile:** Kühlerlüfter (`fan`), Kardanwelle & Antriebsritzel (`drive`), Drehmomentwandler & Kupplungspaket, Nockenwellenversteller (VVT), aktive Auspuffklappen (`exv`), Diesel-Stack-Regenklappen (`flap`), Vergaser-/ITB-/EFI-Drosselklappen, Drehschieberscheibe, Trockensumpf-Riemenscheibe mit Zahnriemen, Blow-Off-Kolben (`bov`), Wastegate-Ventilstößel (`wg`), Benzindruck-Manometernadel (`gauge`), einrückendes Anlasserritzel (`starter`), VTG-Leitschaufeln (`vtg`) und komprimierende Vergaser-Schieberfedern (`spr_sl`).
- **Wankel- & 3D-Auspuffflammen:** Sichtbare Zündblitze an den Zündkerzen jedes Wankel-Rotors sowie zweischichtige Auspuffflammen (orange-goldener Außenkegel + blau-weißer Innenkern) an den Endrohren bei Backfire/Launch Control – auch in der **3D-Testfahrt** und im **Motorenbauer**.
- **Motorenbauer Live-Vorschau & 3D-Testfahrt:** Eigene/umgebaute Motoren sitzen jetzt als echtes animiertes `EngineModel` inkl. Werkstatt-Umbauten im 3D-Motorraum; die Motorenbauer-Vorschau simuliert Turbo-Spool, Wastegate, BOV, Krümmerglühen und ein **live rotierendes Kurbelwellen-Phasendiagramm**.
- **Realistisches Motor-Feedback:** Subtiles Drehmoment-Kippmoment und Zündpuls-Mikrovibration je nach Zylinderzahl, Nockenwellen-Überlappung und Anlasser-Betrieb.

### 🧩 Jedes Werkstatt-Teil im 3D-Modell
- **Keine „nicht dargestellt“-Hinweise mehr:** Alle Teile aller 63 Detailmodelle werden jetzt dreidimensional gezeigt – geprüft mit über 14.000 Umbau-Kombinationen (jede Option einzeln und mit nachgerüstetem Turbo).
- **Zylinderkopf-Bauart:** OHV, SOHC 2V/3V, DOHC 4V/5V, Desmo und Freevalve bekommen eigene Ventildeckel auf der vermessenen Grundfläche, inklusive Spulenschächten, Nockenbuckeln, Typenschild; Freevalve mit Aktuator je Ventil ohne Nockenwellen, Sternmotoren mit Königswelle.
- **Variable Ventilsteuerung:** Nockenwellenversteller mit Ölsteuerventil (Einlass-/Dual-VVT), VTEC-Schieberventil mit Öldruckschalter, Valvetronic-Stellmotor.
- **Abgasanlage hinter dem Kat:** Mittelschalldämpfer (Serie, Sport, H-Pipe, X-Pipe, Ersatzrohr) und alle Endschalldämpfer (Touring, Twin-Loop, Sport, Klappe, Titan, Side-Pipes, TDI-Eule, 5"-Stacks, Hood-Exit, Akrapovič), bei V-Motoren zweiflutig.
- **Antriebsstrang:** Getriebe je Bauart (H-Schaltung, Dogleg, sequenziell, F1-Paddle, DSG, Wandlerautomatik, LKW, CVT, Powerglide) mit Typenschild, Kardanwelle und Differential mit Übersetzungsschild, Drehmomentwandler statt Kupplung; Motorräder mit Ritzel, Kette und Schalthebel, Sternmotoren mit Untersetzungsschild.
- **Kühlung:** Wasserkühler (Serie, Alu, Dual-Pass) mit Lüftern, Schläuchen, E-Wasserpumpe und Ausgleichsbehälter; Motorrad-Kühler; NACA-Haube und Leitbleche am Sternmotor.
- **Aufladung ohne Umbausatz:** Turbolader-Nachrüstung an Zweitaktern, Motorrad und Sternmotoren mit den echten Lader-Einheiten, Ölleitung, Filter und Ladeluftrohr; Ladeluftkühler neu, vergrößert, als Wasser/Luft-Kühler mit Wärmetauscher, mit Wasser-Methanol-Einspritzung oder als direktes Ladeluftrohr ohne Kühler.
- **Gemischaufbereitung:** Blow-Through-Vergaser mit Druckhaube unter Ladedruck, Vergaser ohne Umbausatz, Einspritzung statt Vergaser am Motorrad und Sternmotor, größere Motorrad-/Zweitaktvergaser, Einzeldrosseln an Wankel und Motorrad sowie Druckplenum für Turbo-ITB.
- **Diesel:** CP3/CP4-Hochdruckpumpen, Dual-CP3, P7100-Reihenpumpe mit Einspritzleitungen, Bosio/Firad-Düsen und Tandempumpe.
- **Zweitakt & Wankel:** Resonanzbirne (Form und Oberfläche) mit passendem Endschalldämpfer, Drehschieber-Einlass, Membranen und Porting; Peripheralport-Trichter, Bridgeport-Gehäuse und Apex-Dichtleisten.
- **Weitere Fälle:** Downpipe mit Kat bzw. Testrohr am Turbinenauslass (W16, Triturbo-Diesel), Lachgasflasche bei Vergasermotoren, Ölkühler/Trockensumpf ohne Ölfilter/Ölwanne, Druckregler ohne Benzinverteiler, Rutschkupplung am Sternmotor, Einspritzdüsen- und Zündanlagen-Farben für alle Größen.

### 🧊 3D-Modelle für alle Motoren
- **67 Motoren-Presets insgesamt:** 63 GLB-Detailmodelle (17.120 Einzelteile), 3 prozedurale Simson-3D-Modelle sowie der Trabant-Alias. Jedes Motorteil der Detailmodelle ist ein eigener, benannter Knoten mit Explosionsrichtung und Werkstatt-Kategorie. Geladen wird nur das Modell des gewählten Motors (0,2–1,6 MB).
- **Bewegung aus der Simulation:** Kurbeltrieb, Ventiltrieb, Drosselklappen, Lader und Wankelläufer werden direkt aus dem Kurbelwinkel berechnet, inkl. Nebenpleuel beim Sternmotor.

### 🔧 Umbauteile im 3D-Modell (#49)
- **Umbauten erscheinen am Detailmodell:** Turbolader (klein/groß/Biturbo/Quad), Kompressoren, Twincharger, Vergaser, Einzeldrosselklappen, Luftfilter und Krümmer ersetzen das Serienteil; der Rückbau stellt den Serienstand wieder her. Bisher fiel die Ansicht beim Laderwechsel auf das einfache Modell zurück.
- **Kamera** passt den Ausschnitt an und schwenkt zum neuen Teil, wenn es auf der abgewandten Seite sitzt.
- **Hinweis** nennt Umbauten, die das Modell nicht oder nur vereinfacht zeigt.
- Einspritzdüsen, Zündanlage und scharfe Nockenwellen färben Kraftstoffleiste, Zündspulen und Ventildeckel ein.
- Geladen werden nur die Dateien des gewählten Umbaus.
- **Neue Anbauteile am Modell:** externe Wastegates (44 mm Screamer, Dual 50 mm V-Band; kollisionsgeprüft an jedem Turbinengehäuse), Blow-Off-/Schubumluftventile am Ladeluftrohr, Lachgas (Dry-Nozzle, Plate, Direct-Port mit Düse pro Runner, 250er mit Solenoid-Batterie), Ölkühler mit Sandwichplatte & Stahlflexleitungen, 4-stufige Trockensumpfpumpe, Benzindruckregler mit Manometer, Catless-Testpipe statt Kat.
- **Materialwechsel sichtbar:** Schmiedekolben/Titanpleuel, Ventilfedern, Schwungrad, Kupplung, Blockmaterial, Ansaugbrücke, Drosselklappe, Ölwanne und Sport-Kats ändern Farbe/Oberfläche des betroffenen Bauteils.
- **Behoben:** Umbau-Kits blendeten den kompletten Ventiltrieb (Nockenwellen, Ventile, Federn) und bei Dieseln die Injektoren ohne Ersatz aus – Ventiltrieb bleibt jetzt immer sichtbar, Injektoren nur bei Vergaser-Umbauten ausgeblendet.

### 🏁 3D-Testfahrt mit Detailfahrzeug (#46)
- **Sportcoupé aus 186 benannten Einzelteilen** (`assets/models/car.glb`, 0,8 MB): Karosserie, Verglasung, Leuchten, Innenraum, Fahrwerk, Bremsen und Abgasanlage. Räder drehen und lenken, Lenkrad, Schalthebel und Pedale bewegen sich, Bremslichter und glühende Scheiben folgen der Simulation.
- **17 wählbare Fahrzeuge:** 11 GLB-Detailfahrzeuge (`assets/models/vehicles/`: Kompaktsport, Sportwagen, Supersportwagen, Muscle Car, Sport-Coupé, Sportlimousine, Klassiker GT, Performance-SUV, Heavy-Duty Pickup, Schwerlast-LKW und Superbike / Motorrad), 5 prozedurale Fahrzeuge sowie das bisherige Simulator-Coupé (`car.glb`, dient auch als Fallback) – mit automatischer Zuordnung zum aktiven Motor-Preset sowie manueller Auswahl im HUD.
- **16 Rennstrecken-3D-Assets** (`assets/models/track/`: Startbrücke, Startampel, Boxengaragen, Kontrollturm, Tribünen, Beton- und Kunststoffbarrieren, Reifenstapel, Leitkegel, Flutlichtmasten, Werbebanner, Fahnen, Streckenposten, Bäume und Büsche) über `InstancedMesh` asynchron nachgeladen.
- **Der Motor der Werkstatt sitzt im Motorraum**, inklusive Umbauteilen. Haube schließen, öffnen oder durchsichtig schalten.
- **Fahrdynamik:** Querkräfte und Schräglauf je Achse, Handbremse, Nicken und Wanken, Schlupfanzeige, unterschiedliche Haftung auf Asphalt, Randstein und Wiese.
- **Geschlossene Strecke** mit ¼-Meile, Kurven, Randsteinen, Leitplanken und Pylonen.
- **Bedienung:** Kupplung, Handbremse, Rückwärtsgang, Automatik, ESP/TC umschaltbar (`[F]`), Launch Control; Tasten und mehrere Finger gleichzeitig.
- Beim Verlassen des Tabs wird die Szene vollständig freigegeben.

### ⛽ Vergaser
- Neu: Weber 32/36 DGV, 40/45/48 DCOE, 40/44 IDF, 48 IDA (V8) und Mikuni/Solex 40/44 PHH.
- „Bedüsung: Optimal“ und die Bedüsungs-Kits richten sich jetzt nach dem verbauten Vergaser statt nach einem festen 38-mm-Vergaser.

### 🐛 Behoben
- Turbolader oder Kompressor wechseln brach mit `prevForced is not defined` ab.

## Beta 0.2.1 – 23.12.2026 (3D-Motormodell, 12 neue Presets, Suche, Metriken & Issue-Fixes)

### 🧊 Interaktive 3D-Ansicht (`Three.js r170`)
- **Neuer 2D/3D-Umschalter** im Cockpit mit lokal gebündeltem `Three.js r170` (`OrbitControls`, `GLTFLoader`).
- **202-teiliges animiertes Blender-R4-GLB-Modell** (`assets/models/engine-r4.glb`) für den serienmäßigen `i4-sport` (inkl. Ladeanzeige für 10,3 MB, automatischer Wechsel auf das prozedurale 3D-Modell bei verbautem Turbo/Kompressor).
- **Prozedurale 3D-Ansicht** für alle übrigen 62 Motoren (inkl. Wankel, Sternmotor, Kompressor, Nockenwellen, Steuerkette/Zahnriemen, Downpipe & ESD).
- **Steuerung & Inspektor:** Explosionsansicht, Transparenz, **Schnittansicht** (`clippingPlanes`), Krümmerglühen & Schadens-Einfärbung auch im GLB-Pfad, **Einzelteile ausblenden / isolieren / alle anzeigen**, Raycast-Klick-Info mit korrektem Werkstatt-Sprung (englische & deutsche GLB-Gruppen auf `PART_CATEGORIES`).

### 🏎️ 12 neue reale Motoren-Presets (jetzt **63 Presets**)
Aus `EngineCalculator-1.0.18` übernommen (`js/presets.js`):
- **Reihenmotoren:** `Nissan RB26DETT`, `Mitsubishi 4G63T`, `BMW S54B32`, `BMW B58B30`, `Audi 2.5 TFSI (DAZA)`, `VW 2.0 TFSI (EA888 Gen3)`, `Honda F20C`
- **V-Motoren:** `VW VR6 2.8 (AAA)`, `Mercedes M156 6.2 AMG`, `Ferrari F140 6.3 V12`
- **Boxermotor:** `Porsche 4.0 (991 GT3)`
- **Dieselmotor:** `Cummins 5.9 6BT`

### 🔍 Logische Motoren-Suche & neue Engineering-Metriken
- **Intelligentes Suchfeld** (`#presetSearchInput`) mit Synonymen (`r6`/`i6`, `sauger`/`na`, `2t`, `wankel`/`brap`, `eule`/`tdi`, `f1`, …), Multi-Token-AND, numerischen Vergleichen (`>6L`, `<100cc`, `>500nm`, `>10000rpm`) und `Enter`-Schnellauswahl.
- **Neue Kennwerte in `Tech. Daten`** (`js/engine-calc.js`, `js/app.js`):
  - **Verbrauch / η:** dynamischer spezifischer Verbrauch (`g/kWh`), thermischer Wirkungsgrad (`%`) und geschätzter Praxisverbrauch (`L/100km`).
  - **Laufkultur & Zuverlässigkeit (`0–100`):** basierend auf Bauform, Zylinderzahl, Zündfolge, Pleuelverhältnis, Kolbengeschwindigkeit/-beschleunigung, Ladedruck, Verdichtung und Ventil-Freigang.
  - **Schallpegel (`dB`):** Volllast-Schätzung inkl. Auspuff-Offenheit, Drehzahl und Turbo-Dämpfung.

### ⚙️ Physik, ECU & Werkstatt
- **Exakte Serien-Drehmoment-Kalibrierung (`#9`):** `_stockTorqueScale` kalibriert per Headless-Lauf direkt gegen `peakTorqueNm` → **`AUDIT_TORQUE_ERR(0)`** über alle 63 Presets.
- **Motorenbauer (`#8`, `#11`, `#31`):** `isCustom = true` + `_calibratingBase` bereits bei „Motor simulieren“ (Verdichtung wirkt sofort auf Leistung & Klopfen), Headless-Dyno-Leistungsschätzung und korrigierte R4/R6-Kurbelzapfenwinkel (`crankThrowsDeg`).
- **Schubknallen (Pops & Bangs)** ab Werk deaktiviert (jederzeit in der ECU wieder einschaltbar).
- **E85-/Methanol-Handling (`#6`, `#19`, `#35`):** Lambda-basiertes `P0172`, automatisches Wiederherstellen des Kraftstoffs beim Verlassen einer E85-Map, Warnbanner direkt in der ECU-Ansicht (`#ecuFuelWarnBanner`) mit eigenem Methanol-Hinweis.
- **Schutz & Stabilität (`#4`, `#12`, `#13`, `#16`, `#17`, `#22`, `#23`, `#24`, `#26`, `#29`, `#32`, `#33`, `#34`, `#36`):** gültige Düsen-/Pumpen-IDs + Warnung in `findPartOption()`, Propellerlast für Sternmotoren & Reifen-Traktionslimit, `localStorage`-Sanitizing, strenger ECU-JSON-Import per Deep-Merge auf Kopie, Kopfdichtungswechsel repariert keinen festgefressenen Block mehr, Auspuff-Regler bleibt beim Tausch anderer Teile erhalten, In-Place-Updates in OBD-II (Fokus & Textauswahl bleiben erhalten), sauberes `releaseAllHolds()`, getrennte `userMuted`-Logik, `calibrationGain`-Deckel auf `1.48`, `releasePointerCapture` für Touch-Drag im Kennfeld und CSS-Fixes für `390 px`-Displays.

### ♿ Ergonomie & Barrierefreiheit (DGUV 215-450, `#37` – `#44`)
- **Tastaturbedienung (`#37`):** `Space` blockiert keine fokussierten Buttons/Zellen mehr; `ArrowUp`/`ArrowDown` auf Slidern lösen kein Gas/Bremse mehr aus; `.ecu-cell`-Zellen sind per Tastatur erreichbar.
- **ARIA & Labels (`#38`):** `role="tablist"`/`role="tab"`/`aria-selected`, `role="img"` + `aria-label` auf allen 7 `<canvas>` (inkl. `#bldCrankCanvas`), `aria-label` auf zentralen Such-/Auswahl-/Kennfeld-Feldern, `aria-live="polite"` für Status-/Warnmeldungen.
- **Kontrast & Layout (`#39`, `#41`):** Bessere Kontraste bei aktiven Tabs/Buttons und Hinweistexten; kein Abschneiden mehr in `.specs-grid-wide`, `scope-panel`-Header und Dyno-Hinweis.
- **Sicherheit & Rückmeldung (`#42`, `#43`, `#44`):** `confirm()`-Abfragen bei Löschen/Reset/Map laden, Ladeanzeige für `engine-r4.glb`, längerer 3D-Toast mit Hover-Pause & `✕`-Button, eindeutiges Label `🧬 Motor-Setup`, `prefers-reduced-motion`, **⏸/▶ Pause**-Button und Audio-Start nur noch bei echten Bedienelementen.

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
