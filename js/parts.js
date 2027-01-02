(function (global) {
  'use strict';

  const EngineSim = (global.EngineSim = global.EngineSim || {});

  /**
   * Complete hardware tuning catalog organized across 8 modular categories
   * and 24 sub-assembly slots — from forced induction & nitrous to dry-sump & drivetrain.
   */
  EngineSim.PART_CATEGORIES = [
    {
      groupId: 'turbo',
      groupName: 'Turbolader',
      icon: '🐌',
      slots: [
        {
          slotId: 'turboCharger',
          label: 'Turbolader-System',
          options: [
            { id: 'tc_none', tier: 'stock', name: 'Kein Turbolader', badge: 'Ohne Turbo', isTurbo: false, visualKind: 'na', spoolThreshold: 0.13, maxBoostBar: 0.0, spoolRate: 1.0, turboWhistle: 0.0, flowBonus: 1.0, desc: 'Kein Abgasturbolader montiert.' },
            { id: 'turbo_gt15', tier: 'sport', profiles: ['twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple', 'moto_4t'], name: 'Garrett GT1544 Mini-Turbo (Moto / 2T)', badge: 'Mini GT15', isTurbo: true, visualKind: 'single', spoolThreshold: 0.12, maxBoostBar: 0.95, spoolRate: 1.65, turboWhistle: 0.65, flowBonus: 1.06, desc: 'Ultrakompakter Turbolader für Einzylinder-Motorräder & kleine Zweitakter.' },
            { id: 'ge_turbosuper', tier: 'race', profiles: ['radial_prop'], name: 'GE B-22 Abgas-Turbosupercharger (Höhenlader)', badge: 'Turbosuper', isTurbo: true, visualKind: 'single', spoolThreshold: 0.1, maxBoostBar: 1.45, spoolRate: 1.15, turboWhistle: 0.78, flowBonus: 1.12, desc: 'Historischer Flugzeug-Turbolader für volle Leistung in großer Höhe!' },
            { id: 'single_k04', tier: 'sport', profiles: ['moto_4t', 'twostroke_mx', 'twostroke_triple', 'auto_compact', 'auto_six', 'diesel_auto', 'rotary'], name: 'OEM+ K04 / Hybrid-Turbolader', badge: 'Stage 1', isTurbo: true, visualKind: 'single', spoolThreshold: 0.1, maxBoostBar: 1.15, spoolRate: 1.4, turboWhistle: 0.55, flowBonus: 1.03, desc: 'Extrem frühes Spoolen schon ab 1.800 U/min bis ca. 1,15 bar.' },
            { id: 'vtg_turbo', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'diesel_heavy'], name: 'VTG Variable-Geometrie-Lader (Porsche/VNT)', badge: 'VTG', isTurbo: true, visualKind: 'single', spoolThreshold: 0.06, maxBoostBar: 1.85, spoolRate: 1.65, turboWhistle: 0.72, flowBonus: 1.08, desc: 'Verstellbare Leitschaufeln für volles Ansprechverhalten ab 1.400 U/min.' },
            { id: 'gtb1756vk_tdi', tier: 'sport', profiles: ['diesel_auto'], name: 'Garrett GTB1756VK VTG (1.9 TDI Stage 2)', badge: 'GTB1756', isTurbo: true, visualKind: 'single', spoolThreshold: 0.05, maxBoostBar: 2.1, spoolRate: 1.72, turboWhistle: 0.90, flowBonus: 1.11, desc: 'Beliebtester 1.9 TDI Upgrade-VTG für 220+ PS und lautes Turbosummen.' },
            { id: 'gtb2260vk_tdi', tier: 'race', profiles: ['diesel_auto', 'diesel_heavy'], name: 'Garrett GTB2260VK Hybrid (1.9 TDI Legende)', badge: 'GTB2260', isTurbo: true, visualKind: 'single', spoolThreshold: 0.07, maxBoostBar: 2.55, spoolRate: 1.52, turboWhistle: 0.98, flowBonus: 1.16, desc: 'Legendärer Big-VTG-Umbau mit kultigem „TDI Eulen“-Pfeifen und 280–340 PS!' },
            { id: 'e_turbo', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: '48V E-Turbo / eBooster (Null Turboloch)', badge: 'E-Turbo', isTurbo: true, visualKind: 'single', spoolThreshold: 0.01, maxBoostBar: 2.05, spoolRate: 2.35, turboWhistle: 0.8, flowBonus: 1.1, desc: 'Elektrisch beschleunigte Welle – sofortiger Boost wie ein Kompressor!' },
            { id: 'single_gt30', tier: 'sport', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'rotary'], name: 'Garrett GT3076R Kugelgelagert', badge: 'Stage 2', isTurbo: true, visualKind: 'single', spoolThreshold: 0.13, maxBoostBar: 1.55, spoolRate: 1.18, turboWhistle: 0.74, flowBonus: 1.07, desc: 'Kugelgelagerter Allround-Lader mit sauberem Ansprechen bis ~1,55 bar.' },
            { id: 'single_gtx35', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_heavy', 'rotary'], name: 'Garrett G35-900 / BorgWarner S366', badge: 'Stage 3', isTurbo: true, visualKind: 'single', spoolThreshold: 0.18, maxBoostBar: 2.15, spoolRate: 0.88, turboWhistle: 0.88, flowBonus: 1.12, desc: 'CNC-Verdichterrad für 800+ PS bei starkem Top-End-Durchzug.' },
            { id: 'big_turbo', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_heavy', 'rotary'], name: 'Precision G42 / BorgWarner S475 Drag-Turbo', badge: 'Stage 4', isTurbo: true, visualKind: 'single', spoolThreshold: 0.25, maxBoostBar: 2.75, spoolRate: 0.62, turboWhistle: 0.96, flowBonus: 1.18, desc: 'Massiver Lader mit spätem Tritt ins Kreuz bis zu 2,75 bar.' },
            { id: 'twin_turbo', tier: 'race', profiles: ['auto_six', 'auto_v8_plus', 'diesel_auto', 'diesel_heavy', 'rotary'], name: 'Parallel Twin-Turbo Biturbo-Kit', badge: 'BiTurbo', isTurbo: true, visualKind: 'twin', spoolThreshold: 0.12, maxBoostBar: 2.2, spoolRate: 1.28, turboWhistle: 0.86, flowBonus: 1.13, desc: 'Zwei synchronisierte Lader für frühes Drehmoment & hohe Leistung.' },
            { id: 'seq_twin', tier: 'race', profiles: ['auto_six', 'auto_v8_plus', 'rotary'], name: 'Sequential Twin-Turbo Register (2JZ/RX7)', badge: 'Seq. Twin', isTurbo: true, visualKind: 'twin', spoolThreshold: 0.08, maxBoostBar: 2.35, spoolRate: 1.55, turboWhistle: 0.9, flowBonus: 1.15, desc: 'Kleiner Primärlader untenrum + großer Sekundärlader für Volllast.' },
            { id: 'compound_diesel', tier: 'pro', profiles: ['diesel_auto', 'diesel_heavy'], name: 'Compound Bi-Turbo (S363 + S480 / VTG+S400)', badge: 'Compound', isTurbo: true, visualKind: 'twin', spoolThreshold: 0.11, maxBoostBar: 3.2, spoolRate: 1.32, turboWhistle: 0.98, flowBonus: 1.17, desc: 'Zweistufige Reihenaufladung für brachiales Diesel-Drehmoment & über 3 bar.' },
            { id: 'triple_diesel_pro', tier: 'pro', profiles: ['diesel_auto', 'diesel_heavy'], name: 'Triple-Turbo Diesel Monster (S475 + Dual S369)', badge: 'Triple', isTurbo: true, visualKind: 'twin', spoolThreshold: 0.10, maxBoostBar: 3.9, spoolRate: 1.25, turboWhistle: 1.0, flowBonus: 1.24, desc: 'Extrem-Pulling & Drag-Diesel-Setup mit knapp 4 bar Ladedruck!' },
            { id: 'quad_turbo', tier: 'pro', profiles: ['auto_v8_plus'], name: 'Quad-Turbo Hypercar-Aufladung (4× Ball Bearing)', badge: 'Quad-Turbo', isTurbo: true, visualKind: 'twin', spoolThreshold: 0.14, maxBoostBar: 2.95, spoolRate: 1.38, turboWhistle: 0.95, flowBonus: 1.22, desc: 'Vier Turbolader wie im Bugatti W16 für gigantischen Luftdurchsatz.' }
          ]
        },
        {
          slotId: 'wastegate',
          label: 'Wastegate, Schubumluft & Blow-Off',
          options: [
            { id: 'internal_recirc', tier: 'stock', name: 'Internes WG + Schubumluftventil', badge: 'Serie', screamer: 0.0, bovGain: 0.25, flutter: 0.0, desc: 'Leises, geschlossenes Seriensystem.' },
            { id: 'forged_diverter', tier: 'sport', name: 'Billet Kolben-Schubumluftventil', badge: 'Billet DV', screamer: 0.0, bovGain: 0.45, flutter: 0.15, desc: 'Hält hohen Ladedruck absolut dicht ohne Membranriss.' },
            { id: 'open_bov', tier: 'sport', name: 'Offenes HKS / Tial Blow-Off Ventil', badge: 'Psshhh', screamer: 0.0, bovGain: 1.0, flutter: 0.0, desc: 'Klares, lautes Abblasen beim Gaswegnehmen.' },
            { id: 'turbo_flutter', tier: 'race', name: 'BOV-Delete (Compressor Flutter)', badge: 'Stututu', screamer: 0.1, bovGain: 0.9, flutter: 1.0, desc: 'Charakteristisches Verdichter-Zwitschern bei jedem Schaltvorgang.' },
            { id: 'external_screamer', tier: 'race', name: 'Externes 44mm Wastegate (Screamer)', badge: 'Screamer', screamer: 1.0, bovGain: 0.95, flutter: 0.35, desc: 'Brachiales Bypass-Fauchen ab Erreichen des Ziel-Ladedrucks.' },
            { id: 'dual_external_wg', tier: 'pro', name: 'Dual 50mm V-Band Wastegates (ALS)', badge: 'Pro Gate', screamer: 1.25, bovGain: 1.05, flutter: 0.45, desc: 'Präzise Ladedruckregelung auch bei hartem Rallye-Anti-Lag.' }
          ]
        }
      ]
    },
    {
      groupId: 'supercharger',
      groupName: 'Kompressoren',
      icon: '⚙️',
      slots: [
        {
          slotId: 'superCharger',
          label: 'Kompressor-System (Riemengetrieben – auch mit Turbo kombinierbar!)',
          options: [
            { id: 'sc_none', tier: 'stock', name: 'Kein Kompressor', badge: 'Ohne SC', isSuper: false, superKind: 'none', maxBoostBar: 0.0, spoolRate: 1.0, superWhine: 0.0, flowBonus: 1.0, desc: 'Kein mechanisch angetriebener Lader.' },
            { id: 'radial_blower', tier: 'sport', profiles: ['radial_prop'], name: 'Integrierter Höhen-Zentrifugallader (Wright/P&W)', badge: 'Radial SC', isSuper: true, superKind: 'centrifugal', maxBoostBar: 0.9, spoolRate: 2.5, superWhine: 0.65, flowBonus: 1.08, desc: 'Zahnradgetriebener Sternmotor-Lader direkt hinter dem Kurbelgehäuse.' },
            { id: 'g_lader', tier: 'sport', profiles: ['auto_compact', 'auto_six'], name: 'VW G60 Spiral-Verdränger (G-Lader)', badge: 'G60 Lader', isSuper: true, superKind: 'roots', maxBoostBar: 0.85, spoolRate: 2.4, superWhine: 0.55, flowBonus: 1.03, desc: 'Kultiger Spiralverdichter mit sehr frühem Druck & typischem Heulen.' },
            { id: 'supercharger', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary'], name: 'Eaton TVS Roots-Kompressor', badge: 'Roots SC', isSuper: true, superKind: 'roots', maxBoostBar: 1.05, spoolRate: 2.5, superWhine: 0.85, flowBonus: 1.05, desc: 'Sofortiger Ladedruck ab Leerlaufdrehzahl mit klassischem Surren.' },
            { id: 'lysholm_16', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'rotary'], name: 'Lysholm 1.6L Twin-Screw (Kompakt)', badge: 'Lysholm', isSuper: true, superKind: 'screw', maxBoostBar: 1.25, spoolRate: 2.6, superWhine: 0.78, flowBonus: 1.07, desc: 'Hoher innerer Wirkungsgrad und kühle Ladeluft.' },
            { id: 'whipple_29', tier: 'race', profiles: ['auto_six', 'auto_v8_plus'], name: 'Whipple 2.9L Twin-Screw Supercharger', badge: 'Whipple 2.9', isSuper: true, superKind: 'screw', maxBoostBar: 1.65, spoolRate: 2.7, superWhine: 0.96, flowBonus: 1.1, desc: 'Hochverdichtender Schraubenkompressor mit lautem Kreischen & 1,65 bar.' },
            { id: 'centrifugal_sc', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'ProCharger F-1A Zentrifugal-Lader', badge: 'ProCharger', isSuper: true, superKind: 'centrifugal', maxBoostBar: 1.85, spoolRate: 2.2, superWhine: 0.92, flowBonus: 1.12, desc: 'Riemengetriebener Verdichter mit drehzahlsteigendem Druckaufbau.' },
            { id: 'procharger_f3r', tier: 'pro', profiles: ['auto_v8_plus'], name: 'ProCharger F-3R-136 Billet Centrifugal', badge: 'F-3R Drag', isSuper: true, superKind: 'centrifugal', maxBoostBar: 2.75, spoolRate: 2.35, superWhine: 1.02, flowBonus: 1.18, desc: 'Brutaler Riemen-Zentrifugallader bis über 2.500 PS Durchsatz.' },
            { id: 'twin_screw_drag', tier: 'pro', profiles: ['auto_v8_plus'], name: 'Billet 14-71 Pro-Mod Drag Blower', badge: '14-71 Blower', isSuper: true, superKind: 'blower', maxBoostBar: 2.45, spoolRate: 2.9, superWhine: 1.05, flowBonus: 1.16, desc: 'Brutaler Drag-Kompressor mit Hutze (mit Turbo = Twin-Charged!).' }
          ]
        }
      ]
    },
    {
      groupId: 'intercooling',
      groupName: 'Ladeluftkühlung & WMI',
      icon: '❄️',
      slots: [
        {
          slotId: 'intercooler',
          label: 'Ladeluftkühlung & Wasser-Methanol',
          options: [
            { id: 'none', tier: 'stock', name: 'Kein Ladeluftkühler', badge: 'Direkt', iatPenaltyC: 48, pressureDropBar: 0.0, knockMargin: -2.0, desc: 'Ungekühlte Ladeluft – nur für Saugmotoren geeignet.' },
            { id: 'fmic_oem', tier: 'stock', name: 'OEM+ Upgrade-Ladeluftkühler', badge: 'OEM+', iatPenaltyC: 25, pressureDropBar: 0.05, knockMargin: 0.3, desc: 'Vollalu-Ausführung des Serien-LLK.' },
            { id: 'fmic_street', tier: 'sport', name: 'Front-Mount LLK (Straße)', badge: 'FMIC', iatPenaltyC: 18, pressureDropBar: 0.04, knockMargin: 0.9, desc: 'Gute Netzfläche für Alltags- & Stage 1–2 Setups.' },
            { id: 'fmic_race', tier: 'race', name: 'Race Bar-&-Plate XL LLK', badge: 'Race XL', iatPenaltyC: 8, pressureDropBar: 0.03, knockMargin: 2.2, desc: 'Maximaler Durchfluss & starke Wärmeabfuhr für hohen Boost.' },
            { id: 'water_air', tier: 'pro', name: 'Wasser-Ladeluftkühler (W2A Motorsport)', badge: 'W2A', iatPenaltyC: 3, pressureDropBar: 0.01, knockMargin: 3.4, desc: 'Kürzeste Ladeluftwege und extrem niedrige Ansaugtemperatur.' },
            { id: 'wmi_meth', tier: 'pro', name: 'W2A + Wasser-Methanol-Einspritzung (WMI)', badge: 'WMI +100', iatPenaltyC: -6, pressureDropBar: 0.01, knockMargin: 5.8, desc: 'Zerstäubt Methanol/Wasser vor der Drosselklappe – kühlt unter Umgebung!' }
          ]
        }
      ]
    },
    {
      groupId: 'intake',
      groupName: 'Ansaugung & Luftführung',
      icon: '💨',
      slots: [
        {
          slotId: 'airFilter',
          label: 'Luftfilter & Ansaugsystem',
          options: [
            { id: 'stock', tier: 'stock', name: 'Serien-Luftfilterkasten', badge: 'Serie', veBonus: 0.0, intakeGain: 0.45, itbRasp: 0.0, desc: 'Gedämpftes Ansauggeräusch mit Papierfilter.' },
            { id: 'moto_airbox', tier: 'stock', profiles: ['moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple'], name: 'MX / Moped Airbox + Twin Air Schaumfilter', badge: 'Twin Air', veBonus: 0.025, intakeGain: 0.68, itbRasp: 0.08, desc: 'Feinporiger Offroad-/Zweitakt-Schaumfilter mit hohem Luftdurchsatz.' },
            { id: 'radial_ram', tier: 'sport', profiles: ['radial_prop'], name: 'NACA Ram-Air Vergaser-Hutze', badge: 'Ram-Air', veBonus: 0.05, intakeGain: 0.9, itbRasp: 0.1, desc: 'Staudruck-Ansaughutze direkt auf der Motorhaube des Sternmotors.' },
            { id: 'sport_panel', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'diesel_heavy', 'rotary', 'twostroke_triple'], name: 'K&N / BMC Sport-Plattenfilter', badge: 'Sport', veBonus: 0.02, intakeGain: 0.62, itbRasp: 0.05, desc: 'Leicht erhöhter Luftdurchsatz im Seriengehäuse.' },
            { id: 'open_cone', tier: 'sport', name: 'Offener Pilz-Sportluftfilter', badge: 'Offen', veBonus: 0.04, intakeGain: 0.95, itbRasp: 0.12, desc: 'Kräftiges Ansaugröhren & deutliches Zischen.' },
            { id: 'dual_cone', tier: 'race', profiles: ['auto_six', 'auto_v8_plus', 'diesel_heavy', 'rotary'], name: 'Dual-Intake Twin-Cone Kit', badge: 'Twin-Cone', veBonus: 0.055, intakeGain: 1.08, itbRasp: 0.16, desc: 'Doppelfilter für Biturbo & Hubraummotoren.' },
            { id: 'carbon_cai', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'rotary'], name: 'Carbon Cold-Air-Intake (Ram-Air)', badge: 'Carbon', veBonus: 0.07, intakeGain: 0.9, itbRasp: 0.2, desc: 'Kühle Staudruckluft direkt von der Frontschürze.' },
            { id: 'itb', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'moto_4t'], name: 'Einzeldrosselklappen (ITB / Trichter)', badge: 'ITB Race', veBonus: 0.1, intakeGain: 1.38, itbRasp: 0.68, desc: 'Offene Ansaugtrichter pro Zylinder – giftigste Gasannahme.' },
            { id: 'turbo_velocity', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_heavy', 'rotary'], name: 'Carbon Turbo-Ansaugtrichter (Screen)', badge: 'Velocity', veBonus: 0.11, intakeGain: 1.25, itbRasp: 0.25, desc: 'Maximaler Verdichter-Flow ohne Filterdrossel für Drag/Track.' }
          ]
        },
        {
          slotId: 'throttleBody',
          label: 'Drosselklappe',
          options: [
            { id: 'stock', tier: 'stock', name: 'Serien-Drosselklappe', badge: 'Serie', responseScale: 1.0, flowScale: 1.0, desc: 'Standard-Querschnitt.' },
            { id: 'ported_oem', tier: 'sport', name: 'CNC-bearbeitete Serien-DK (+8%)', badge: '+8%', responseScale: 1.15, flowScale: 1.02, desc: 'Verjüngte Welle für feinere Teillast.' },
            { id: 'bored_15', tier: 'sport', name: 'Aufgeweitete Billet-DK (+15%)', badge: '+15%', responseScale: 1.28, flowScale: 1.04, desc: 'Direkteres Ansprechen bei mittlerer Last.' },
            { id: 'dbw_82mm', tier: 'race', name: '82mm Bosch Motorsport E-Gas DK', badge: '82mm Race', responseScale: 1.45, flowScale: 1.07, desc: 'Schneller Stellmotor & großer Querschnitt.' },
            { id: 'dual_plenum', tier: 'pro', name: '102mm Twin-Blade Drag-Drosselklappe', badge: '102mm Drag', responseScale: 1.65, flowScale: 1.1, desc: 'Kein Engpass bei über 1.200 PS Luftdurchsatz.' }
          ]
        },
        {
          slotId: 'intakeManifold',
          label: 'Ansaugbrücke & Sammler',
          options: [
            { id: 'stock', tier: 'stock', name: 'Kunststoff/Alu Serienbrücke', badge: 'Serie', topEndShift: 0.0, veBonus: 0.0, desc: 'Ausgewogenes Drehmoment im Alltag.' },
            { id: 'long_runner', tier: 'sport', name: 'Lange Drehmoment-Saugrohre (Long-Runner)', badge: 'Long-Runner', topEndShift: -0.06, veBonus: 0.03, desc: 'Maximiert die Zylinderfüllung bei niedrigen & mittleren Drehzahlen.' },
            { id: 'disa_variable', tier: 'sport', name: 'Variables Schaltsaugrohr (DISA Dual-Length)', badge: 'Schaltsaug.', topEndShift: 0.05, veBonus: 0.045, desc: 'Lange Wege untenrum, kurze Wege obenrum – wie in Automation!' },
            { id: 'ported_runners', tier: 'sport', name: 'Geportete & polierte Ansaugkanäle', badge: 'Ported', topEndShift: 0.03, veBonus: 0.02, desc: 'Gleichmäßigere Zylinderfüllung.' },
            { id: 'alu_highflow', tier: 'race', name: 'High-Flow CNC Aluminium-Sammler', badge: 'High-Flow', topEndShift: 0.07, veBonus: 0.04, desc: 'Hohe Druckfestigkeit bis >3 bar Ladedruck.' },
            { id: 'short_race_ram', tier: 'race', name: 'Kurze Trichter-Rennbrücke (Short Ram)', badge: 'Short Ram', topEndShift: 0.16, veBonus: 0.06, desc: 'Verschiebt die Spitzenleistung weit in den Hochdrehzahlbereich.' },
            { id: 'dual_plenum_race', tier: 'race', name: 'Dual-Plenum Billet-Ansaugbrücke', badge: 'Billet Twin', topEndShift: 0.1, veBonus: 0.055, desc: 'Gleichmäßige Luftverteilung auch auf 6–12 Zylindern.' },
            { id: 'carbon_plenum', tier: 'pro', name: 'Autoklav Carbon-Resonanzplenum', badge: 'Motorsport', topEndShift: 0.14, veBonus: 0.075, desc: 'Perfekte Schwingrohraufladung obenrum.' }
          ]
        },
        {
          slotId: 'twoStrokeReeds',
          label: '2T Membranblock & Einlass-Steuerung',
          options: [
            { id: 'reed_stock', tier: 'stock', name: 'Serien-Stahlmembranen', badge: 'Serie', veBonus: 0.0, responseScale: 1.0, safeRpmBonus: 0, desc: 'Robuste Stahlzungen für Alltag & lange Lebensdauer.' },
            { id: 'reed_carbon', tier: 'sport', name: 'Carbon-Rennmembranen (Malossi / Boyesen)', badge: 'Carbon', veBonus: 0.04, responseScale: 1.18, safeRpmBonus: 450, desc: 'Schnelleres Öffnen & kein Flattern bei hohen Drehzahlen.' },
            { id: 'reed_vforce', tier: 'race', name: 'V-Force 4 Doppel-Membranblock', badge: 'V-Force 4', veBonus: 0.075, responseScale: 1.32, safeRpmBonus: 850, desc: 'Doppelte Einlassfläche – spürbar schärferes Ansprechen!' },
            { id: 'reed_rotary', tier: 'pro', name: 'Drehschieber-Einlass (Aprilia RSA GP)', badge: 'Drehschieber', veBonus: 0.115, responseScale: 1.45, safeRpmBonus: 1400, desc: 'Direkter Einlass ohne Membranwiderstand für GP-Leistung!' }
          ]
        }
      ]
    },
    {
      groupId: 'fuel',
      groupName: 'Kraftstoff, Vergaser & Injektoren',
      icon: '⛽',
      slots: [
        {
          slotId: 'twoStrokeCarb',
          label: '2T Vergaser-Größe & Bauart (Dell’Orto / Mikuni / Keihin)',
          options: [
            { id: '2t_carb_12', tier: 'stock', profiles: ['twostroke_moped'], name: '12 mm Dell’Orto SHA (Serie 50cc Moped)', badge: '12 mm', isCarb: true, venturiMm: 12, mainJet: 54, pilotJet: 30, veBonus: -0.04, responseScale: 0.92, pressureProof: false, desc: 'Kleiner Serien-Mopedvergaser für 50cc – sparsam und sanfte Gasannahme.' },
            { id: '2t_carb_16', tier: 'stock', profiles: ['twostroke_moped'], name: '16 mm Dell’Orto PHBG / BVF (Sport 50cc)', badge: '16 mm', isCarb: true, venturiMm: 16, mainJet: 72, pilotJet: 34, veBonus: 0.0, responseScale: 1.0, pressureProof: false, desc: 'Klassisches 50cc-Tuning – spürbar mehr Drehmoment & Drehzahl.' },
            { id: '2t_carb_19', tier: 'sport', profiles: ['twostroke_moped'], name: '19 mm Dell’Orto PHBG (Tuning 50–80cc)', badge: '19 mm', isCarb: true, venturiMm: 19, mainJet: 88, pilotJet: 38, veBonus: 0.035, responseScale: 1.08, pressureProof: false, desc: 'Beliebter Tuning-Vergaser für sportliche 50–80cc Zweitakter.' },
            { id: '2t_carb_21', tier: 'sport', profiles: ['twostroke_moped'], name: '21 mm Dell’Orto PHBG / Arreche (Race 50–100cc)', badge: '21 mm', isCarb: true, venturiMm: 21, mainJet: 96, pilotJet: 40, veBonus: 0.055, responseScale: 1.14, pressureProof: false, desc: 'Bissiger Vergaser für scharfe 50–100cc Sport- & Midrace-Zylinder.' },
            { id: '2t_carb_24', tier: 'sport', profiles: ['twostroke_kart', 'twostroke_triple', 'twostroke_mx'], name: '24 mm Mikuni VM / Stage6 PWK (80–125cc)', badge: '24 mm', isCarb: true, venturiMm: 24, mainJet: 112, pilotJet: 42, veBonus: 0.07, responseScale: 1.18, pressureProof: false, desc: 'Flachschieber/Rundschieber für sportliche 80–125cc Motoren.' },
            { id: '2t_carb_28', tier: 'race', profiles: ['twostroke_kart', 'twostroke_mx', 'twostroke_triple'], name: '28 mm Keihin PWK Flachstrom (125cc / Twin / Triple)', badge: '28 mm', isCarb: true, venturiMm: 28, mainJet: 128, pilotJet: 45, veBonus: 0.085, responseScale: 1.24, pressureProof: false, desc: 'Direktes Flachschieber-Ansprechen mit sauberer Zerstäubung.' },
            { id: '2t_carb_30', tier: 'race', profiles: ['twostroke_kart', 'twostroke_triple', 'twostroke_mx'], name: '30 mm Dell’Orto VHSH (125cc Kart / GP)', badge: '30 mm', isCarb: true, venturiMm: 30, mainJet: 140, pilotJet: 48, veBonus: 0.1, responseScale: 1.3, pressureProof: false, desc: 'Legendärer Kart- & GP-Rennvergaser mit extrem starkem Durchzug.' },
            { id: '2t_carb_34', tier: 'race', profiles: ['twostroke_kart', 'twostroke_mx', 'twostroke_triple'], name: '34 mm Mikuni TMX Flachstrom (250cc / Twin)', badge: '34 mm', isCarb: true, venturiMm: 34, mainJet: 158, pilotJet: 50, veBonus: 0.115, responseScale: 1.34, pressureProof: false, desc: 'Großer MX/GP-Flachschiebervergaser mit PowerJet-Abstimmung.' },
            { id: '2t_carb_38', tier: 'pro', profiles: ['twostroke_mx'], name: '38 mm Keihin PWK Airstriker (250/500cc Factory)', badge: '38 mm', isCarb: true, venturiMm: 38, mainJet: 175, pilotJet: 52, veBonus: 0.135, responseScale: 1.38, pressureProof: false, desc: 'Maximaler Luftdurchsatz für 250cc–500cc Werks-Zweitakter!' },
            { id: '2t_carb_40', tier: 'pro', profiles: ['twostroke_mx'], name: '40 mm Lectron / SmartCarb PowerJet (Pro Race)', badge: '40 mm Pro', isCarb: true, venturiMm: 40, mainJet: 188, pilotJet: 54, veBonus: 0.15, responseScale: 1.44, pressureProof: false, desc: 'Hochpräzisions-Rennvergaser für maximale Spitzenleistung.' },
            { id: '2t_carb_blowthrough', tier: 'pro', profiles: ['twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple'], name: 'Blow-Through Druckvergaser (2T Turbo)', badge: '2T Turbo', isCarb: true, venturiMm: 32, mainJet: 152, pilotJet: 48, veBonus: 0.12, responseScale: 1.32, pressureProof: true, desc: 'Druckdichter 2T-Turbo-Vergaser mit Druckausgleich für aufgeladene Zweitakter.' }
          ]
        },
        {
          slotId: 'carbSystem',
          label: 'Gemischaufbereitung (Einspritzung vs. Vergaser)',
          options: [
            { id: 'efi', tier: 'stock', name: 'Elektronische Einspritzung (EFI / ECU)', badge: 'EFI / ECU', isCarb: false, venturiMm: 0, veBonus: 0.0, responseScale: 1.0, pressureProof: true, desc: 'Präzise kennfeldgesteuerte Saugrohr- oder Direkteinspritzung über das Steuergerät.' },
            { id: 'carb_fcr39', tier: 'stock', profiles: ['moto_4t'], name: 'Keihin FCR 39 mm Flachschieber (Serie 450cc MX)', badge: 'FCR 39', isCarb: true, venturiMm: 39, mainJet: 168, pilotJet: 45, veBonus: 0.02, responseScale: 1.24, pressureProof: false, desc: 'Originaler 450cc Motocross-Flachschieber mit Beschleunigerpumpe!' },
            { id: 'carb_fcr41', tier: 'race', profiles: ['moto_4t'], name: 'Keihin FCR-MX 41 mm Racing + PowerJet', badge: 'FCR 41', isCarb: true, venturiMm: 41, mainJet: 178, pilotJet: 48, veBonus: 0.07, responseScale: 1.36, pressureProof: false, desc: 'Großer MX/Supermoto-Rennvergaser für giftigste Gasannahme.' },
            { id: 'carb_tmr41', tier: 'pro', profiles: ['moto_4t'], name: 'Mikuni TMR-MJN 41 mm Yoshimura (Werks-Moto)', badge: 'TMR 41 MJN', isCarb: true, venturiMm: 41, mainJet: 182, pilotJet: 48, veBonus: 0.1, responseScale: 1.44, pressureProof: false, desc: 'Kugelgelagerter Flachschieber mit Mehrfach-Zerstäuberdüse (MJN)!' },
            { id: 'carb_marvel', tier: 'stock', profiles: ['radial_prop'], name: 'Marvel-Schebler HA-6 Fallstrom-Flugvergaser', badge: 'HA-6 Flug', isCarb: true, venturiMm: 46, mainJet: 175, pilotJet: 52, veBonus: 0.0, responseScale: 0.94, pressureProof: false, desc: 'Klassischer Schwimmer-Flugzeugvergaser mit manueller Gemischnachführung.' },
            { id: 'carb_bendix', tier: 'race', profiles: ['radial_prop'], name: 'Bendix-Stromberg Druckvergaser (Kunstflug)', badge: 'Bendix PS', isCarb: true, venturiMm: 50, mainJet: 192, pilotJet: 56, veBonus: 0.065, responseScale: 1.12, pressureProof: true, desc: 'Druckgeregelter Sternmotor-Vergaser – läuft auch bei Rückenflug & Boost!' },
            { id: 'carb_nikki4', tier: 'stock', profiles: ['rotary'], name: 'Nikki 4-Fach Wankel-Vergaser (Serie 12A/13B)', badge: 'Nikki 4-BBL', isCarb: true, venturiMm: 36, mainJet: 132, pilotJet: 45, veBonus: 0.0, responseScale: 1.0, pressureProof: false, desc: 'Klassischer Mazda-Serienvergaser mit progressiver Zweitstufe.' },
            { id: 'carb_weber48ida', tier: 'pro', profiles: ['rotary'], name: 'Weber 48 IDA Fallstrom (Classic Rotary Race)', badge: 'Weber 48 IDA', isCarb: true, venturiMm: 48, mainJet: 195, pilotJet: 60, veBonus: 0.1, responseScale: 1.38, pressureProof: false, desc: 'Der legendäre Wankel-Rennvergaser – unvergleichlicher Klang bei Bridge/Street-Port!' },
            { id: 'carb_single', tier: 'stock', profiles: ['auto_compact', 'auto_six'], name: 'Einvergaser Fallstrom (Weber 34 / Solex)', badge: '1x Vergaser', isCarb: true, venturiMm: 34, mainJet: 128, pilotJet: 42, veBonus: -0.02, responseScale: 0.92, pressureProof: false, desc: 'Klassischer Einzelvergaser mit Hauptdüse, Leerlaufdüse, Nadelclip & Choke.' },
            { id: 'carb_twinchoke', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Doppel-Flachstromvergaser (Weber 40/45 DCOE)', badge: 'Weber DCOE', isCarb: true, venturiMm: 40, mainJet: 145, pilotJet: 48, veBonus: 0.04, responseScale: 1.15, pressureProof: false, desc: 'Klassisches Sport-Tuning für R4, R6, Boxer & V6 mit typischem Ansaugschnorcheln.' },
            // Seriennahe Grundbedüsungen aus Hersteller-/Händlerunterlagen; venturiMm = Lufttrichter, nicht Drosselklappe
            { id: 'carb_dgv32', tier: 'sport', profiles: ['auto_compact', 'auto_six'], name: 'Weber 32/36 DGV Registervergaser', badge: '32/36 DGV', isCarb: true, venturiMm: 26, mainJet: 140, pilotJet: 55, veBonus: 0.018, responseScale: 1.0, pressureProof: false, desc: 'Fallstrom-Register mit 32er und 36er Drosselklappe, Lufttrichter 26/27 mm. Klassischer Umrüstvergaser.' },
            { id: 'carb_dcoe40', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Weber 40 DCOE Flachstrom (ein Trichter je Zylinder)', badge: '40 DCOE', isCarb: true, perCylinder: true, venturiMm: 30, mainJet: 115, pilotJet: 45, veBonus: 0.07, responseScale: 1.2, pressureProof: false, desc: 'Drosselklappe 40 mm, Lufttrichter 30 mm (24–36 lieferbar), Mischrohr F11, Luftkorrektur 200.' },
            { id: 'carb_dcoe45', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Weber 45 DCOE Flachstrom (ein Trichter je Zylinder)', badge: '45 DCOE', isCarb: true, perCylinder: true, venturiMm: 36, mainJet: 145, pilotJet: 55, veBonus: 0.082, responseScale: 1.28, pressureProof: false, desc: 'Drosselklappe 45 mm, Lufttrichter 36 mm, Mischrohr F16, Luftkorrektur 155.' },
            { id: 'carb_dcoe48', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Weber 48 DCOE Flachstrom (Rennsport)', badge: '48 DCOE', isCarb: true, perCylinder: true, venturiMm: 42, mainJet: 180, pilotJet: 55, veBonus: 0.09, responseScale: 1.34, pressureProof: false, desc: 'Drosselklappe 48 mm, Lufttrichter 42 mm, Luftkorrektur 160. Für hohe Drehzahlen.' },
            { id: 'carb_idf40', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Weber 40 IDF Fallstrom-Doppelvergaser', badge: '40 IDF', isCarb: true, perCylinder: true, venturiMm: 28, mainJet: 115, pilotJet: 50, veBonus: 0.068, responseScale: 1.16, pressureProof: false, desc: 'Kompakter Fallstromvergaser für Boxer- und V-Motoren, Lufttrichter 28 mm, Luftkorrektur 200.' },
            { id: 'carb_idf44', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Weber 44 IDF Fallstrom-Doppelvergaser', badge: '44 IDF', isCarb: true, perCylinder: true, venturiMm: 36, mainJet: 135, pilotJet: 50, veBonus: 0.08, responseScale: 1.26, pressureProof: false, desc: 'Drosselklappe 44 mm, Lufttrichter 36 mm, Mischrohr F11, Luftkorrektur 175.' },
            { id: 'carb_ida48', tier: 'pro', profiles: ['auto_six', 'auto_v8_plus'], name: 'Weber 48 IDA Fallstrom (V8-Rennsport)', badge: '48 IDA', isCarb: true, perCylinder: true, venturiMm: 37, mainJet: 135, pilotJet: 70, veBonus: 0.09, responseScale: 1.36, pressureProof: false, desc: 'Drosselklappe 48 mm, Lufttrichter 37 mm, Mischrohr F7, Luftkorrektur 120.' },
            { id: 'carb_phh40', tier: 'sport', profiles: ['auto_compact', 'auto_six'], name: 'Mikuni/Solex 40 PHH Flachstrom', badge: '40 PHH', isCarb: true, perCylinder: true, venturiMm: 32, mainJet: 140, pilotJet: 57.5, veBonus: 0.072, responseScale: 1.2, pressureProof: false, desc: 'Japanischer Doppel-Flachstromvergaser, Lufttrichter 32 mm, Luftkorrektur 180.' },
            { id: 'carb_phh44', tier: 'race', profiles: ['auto_compact', 'auto_six'], name: 'Mikuni/Solex 44 PHH Flachstrom', badge: '44 PHH', isCarb: true, perCylinder: true, venturiMm: 34, mainJet: 150, pilotJet: 57.5, veBonus: 0.08, responseScale: 1.26, pressureProof: false, desc: 'Große PHH-Ausführung, Lufttrichter 34 mm, Luftkorrektur 200.' },
            { id: 'carb_tri_power', tier: 'sport', profiles: ['auto_v8_plus'], name: 'Tri-Power 3×2-BBL Registervergaser (Muscle-V8)', badge: '3×2 Tri-Power', isCarb: true, venturiMm: 38, mainJet: 148, pilotJet: 48, veBonus: 0.055, responseScale: 1.18, pressureProof: false, desc: 'Drei gekoppelte Zweifachvergaser mit progressiver Zweitstufe (z. B. Pontiac GTO).' },
            { id: 'carb_4bbl_holley', tier: 'race', profiles: ['auto_v8_plus'], name: 'Holley 4150 / 4500 Dominator 4-Fach (V8/V10)', badge: 'Holley 4-BBL', isCarb: true, venturiMm: 46, mainJet: 182, pilotJet: 54, veBonus: 0.075, responseScale: 1.25, pressureProof: false, desc: 'Vierfach-Rennvergaser mit Dual-Beschleunigerpumpen für großvolumige V8/V10/V12.' },
            { id: 'carb_quad_itb', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Weber IDF / Jenvey Fallstrom-Batterie (Pro Zyl.)', badge: 'Weber IDF', isCarb: true, venturiMm: 44, mainJet: 162, pilotJet: 50, veBonus: 0.088, responseScale: 1.35, pressureProof: false, desc: 'Ein Vergasertrichter pro Zylinder (wie Busso V6 / B16A / GT3)!' },
            { id: 'mfi_kugelfischer', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Mechanische Einzeldrossel-MFI (Kugelfischer/Hilborn)', badge: 'Mech. MFI', isCarb: true, venturiMm: 45, mainJet: 168, pilotJet: 52, veBonus: 0.1, responseScale: 1.44, pressureProof: false, desc: 'Kultige mechanische Renneinspritzung mit offenen Trichtern!' },
            { id: 'carb_blowthrough', tier: 'pro', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus', 'rotary'], name: 'Blow-Through Turbo-Vergaser (Druckdicht >2,5 bar)', badge: 'Turbo-Verg.', isCarb: true, venturiMm: 42, mainJet: 186, pilotJet: 56, veBonus: 0.06, responseScale: 1.18, pressureProof: true, desc: 'Speziell abgedichteter Hochleistungsvergaser mit Boost-Referenz für Turbo/Kompressor.' }
          ]
        },
        {
          slotId: 'injectors',
          label: 'Einspritzdüsen (Injektoren)',
          options: [
            { id: 'inj_120', tier: 'stock', profiles: ['moto_4t'], name: 'Moto-Injektor 120 cc/min (Serie 450cc EFI)', badge: '120 cc', ccPerMin: 120, desc: 'Fein zerstäubender Serien-Motorradinjektor.' },
            { id: 'inj_180', tier: 'sport', profiles: ['moto_4t'], name: 'Upgrade Moto-Düse 180 cc/min (Keihin 12-Loch)', badge: '180 cc', ccPerMin: 180, desc: 'Sport-Düse für Nockenwelle, Akrapovič & E85 auf 450cc.' },
            { id: 'inj_240', tier: 'stock', profiles: ['moto_4t', 'auto_compact'], name: 'Eco-/Moto-Düsen 240 cc/min', badge: '240 cc', ccPerMin: 240, desc: 'Kleine Einspritzdüsen für Klein- und Einzylinder-Motoren.' },
            { id: 'inj_330', tier: 'stock', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_auto', 'moto_4t'], name: 'Serie 330 cc/min (Hochohmig)', badge: '330 cc', ccPerMin: 330, desc: 'Ausreichend für Serienleistung bis ~260 PS.' },
            { id: 'inj_550', tier: 'sport', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_auto', 'diesel_heavy'], name: 'Upgrade 550 cc/min Bosch EV14', badge: '550 cc', ccPerMin: 550, desc: 'Ideal für Stage 1–2 und moderate Turbo-Umbauten.' },
            { id: 'inj_850', tier: 'race', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_auto', 'diesel_heavy'], name: 'Performance 850 cc/min', badge: '850 cc', ccPerMin: 850, desc: 'Hohe Fördermenge bis ~650 PS.' },
            { id: 'inj_1200', tier: 'race', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_auto', 'diesel_heavy'], name: 'Motorsport 1200 cc/min Injector Dynamics', badge: '1200 cc', ccPerMin: 1200, desc: 'Präzise Dosierung für hohen Boost & E85.' },
            { id: 'inj_1700', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'], name: 'Drag-Spec 1700 cc/min Dual-Spray', badge: '1700 cc', ccPerMin: 1700, desc: 'Kraftstoffreserve für über 1.000 PS & E85.' },
            { id: 'inj_2600', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'], name: 'Pro-Mod 2600 cc/min Methanol Billet', badge: '2600 cc', ccPerMin: 2600, desc: 'Maximale Durchflussmenge für Methanol & Top-Drag.' },
            { id: 'inj_4000', tier: 'pro', profiles: ['rotary', 'auto_v8_plus', 'radial_prop'], name: 'Dual-Stage Primary+Secondary Rail 4000 cc/min', badge: '4000 cc', ccPerMin: 4000, desc: 'Zweistufige Motorsport-Einspritzleiste für Methanol, Wankel-Monster & Top-Drag.' }
          ]
        },
        {
          slotId: 'fuelPump',
          label: 'Kraftstoffpumpe & Catchtank',
          options: [
            { id: 'pump_60', tier: 'stock', profiles: ['moto_4t'], name: 'Moto-Intankpumpe (60 l/h)', badge: '60 l/h', lph: 60, desc: 'Kompakte Serien-Kraftstoffpumpe für Einzylinder-Motorräder.' },
            { id: 'pump_120', tier: 'sport', profiles: ['moto_4t', 'auto_compact'], name: 'Sport-Intankpumpe (120 l/h)', badge: '120 l/h', lph: 120, desc: 'Leichte Upgrade-Pumpe für 450cc Race & Kleinmotoren.' },
            { id: 'pump_180', tier: 'stock', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_auto'], name: 'Serien-Intankpumpe (180 l/h)', badge: '180 l/h', lph: 180, desc: 'Standard-Förderleistung.' },
            { id: 'pump_255', tier: 'sport', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_auto'], name: 'Walbro GSS342 (255 l/h)', badge: '255 l/h', lph: 255, desc: 'Bewährte Upgrade-Pumpe für Stage 1–2.' },
            { id: 'pump_340', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_auto', 'diesel_heavy'], name: 'AEM / DW340 High-Flow (340 l/h)', badge: '340 l/h', lph: 340, desc: 'Leise Hochdruckpumpe für sportliche Setups.' },
            { id: 'pump_450', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_auto', 'diesel_heavy'], name: 'Walbro Hellcat 525 (450 l/h E85)', badge: '450 l/h', lph: 450, desc: 'E85-feste Intank-Kraftstoffpumpe.' },
            { id: 'pump_900', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'], name: 'Dual-Catchtank System (900 l/h)', badge: '900 l/h', lph: 900, desc: 'Zwei Bosch 044 / Walbro Pumpen ohne Druckabfall.' },
            { id: 'pump_1600', tier: 'pro', profiles: ['auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'], name: 'Dual Brushless / Belt-Drive (1600 l/h)', badge: '1600 l/h', lph: 1600, desc: 'Mechanisch/Brushless für Methanol & Extreme-Drag.' },
            { id: 'pump_3000', tier: 'pro', profiles: ['auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'], name: 'Belt-Drive Pro-Mod Pumpe (3000 l/h)', badge: '3000 l/h', lph: 3000, desc: 'Mechanische Hochdruck-Rennpumpe für Methanol & Extreme-Boost über 2.500 PS.' }
          ]
        },
        {
          slotId: 'fuelType',
          label: 'Kraftstoff & Oktanzahl',
          options: [
            { id: 'ron95', tier: 'stock', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple', 'rotary', 'radial_prop'], name: 'Super 95 ROZ (E5/E10)', badge: '95 Okt', stoichAfr: 14.7, knockRes: 0.0, energyScale: 0.98, e85Factor: 1.0, desc: 'Alltagskraftstoff – frühere Klopfgrenze.' },
            { id: 'ron98', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple', 'rotary', 'radial_prop'], name: 'Super Plus 98 ROZ', badge: '98 Okt', stoichAfr: 14.7, knockRes: 2.2, energyScale: 1.01, e85Factor: 1.0, desc: 'Saubere Verbrennung für sportliche Serienmotoren.' },
            { id: 'ron102', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple', 'rotary', 'radial_prop'], name: 'Ultimate / V-Power 102 ROZ', badge: '102 Okt', stoichAfr: 14.7, knockRes: 3.8, energyScale: 1.03, e85Factor: 1.0, desc: 'Mehr Frühzündung & höherer Ladedruck ohne Klopfen.' },
            { id: 'e85', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple', 'rotary', 'radial_prop'], name: 'E85 Bioethanol (105+ ROZ)', badge: 'E85', stoichAfr: 9.8, knockRes: 6.8, energyScale: 1.09, e85Factor: 1.38, desc: 'Enorme Innenkühlung (+38 % Düsen-Bedarf!).' },
            { id: 'race110', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple', 'rotary', 'radial_prop'], name: 'VP Race Fuel C16 (116 Oktan)', badge: '116 Okt', stoichAfr: 14.5, knockRes: 9.2, energyScale: 1.12, e85Factor: 1.04, desc: 'Bleihaltiger Rennkraftstoff für maximalen Ladedruck.' },
            { id: 'avgas_100ll', tier: 'sport', profiles: ['radial_prop'], name: 'AvGas 100LL Flugbenzin (Sternmotor)', badge: '100LL', stoichAfr: 14.7, knockRes: 6.2, energyScale: 1.05, e85Factor: 1.0, desc: 'Originales blau gefärbtes Flugbenzin für klassische Sternmotoren.' },
            { id: 'methanol', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple', 'rotary', 'radial_prop'], name: 'M1 Renn-Methanol (Extreme Kühlung)', badge: 'Methanol', stoichAfr: 6.4, knockRes: 11.5, energyScale: 1.16, e85Factor: 1.75, desc: 'Maximaler Klopfschutz & Leistung – braucht sehr große Düsen!' },
            { id: 'diesel_std', tier: 'stock', profiles: ['diesel_auto', 'diesel_heavy'], name: 'Diesel / B7 / HVO100', badge: 'Diesel', stoichAfr: 14.5, knockRes: 10.0, energyScale: 1.0, e85Factor: 0.92, desc: 'Für Diesel-Selbstzünder (inkl. Rolling Coal fähig).' }
          ]
        },
        {
          slotId: 'fuelRegulator',
          label: 'Kraftstoffdruckregler',
          options: [
            { id: 'reg_30', tier: 'stock', name: 'Statisch 3,0 bar', badge: '3.0 bar', pressureBar: 3.0, risingRate: false, desc: 'Basis-Systemdruck.' },
            { id: 'reg_40', tier: 'sport', name: 'Erhöht 4,0 bar', badge: '4.0 bar', pressureBar: 4.0, risingRate: false, desc: '+15 % mehr Durchfluss aus gleichen Düsen.' },
            { id: 'reg_rising', tier: 'race', name: 'Einstellbar 1:1 Boost-Referenz', badge: '1:1 BDR', pressureBar: 4.2, risingRate: true, desc: 'Hebt Kraftstoffdruck linear mit dem Ladedruck an.' },
            { id: 'reg_race_50', tier: 'pro', name: 'Motorsport Billet 5,0 bar + 1:1', badge: '5.0 bar', pressureBar: 5.0, risingRate: true, desc: 'Feinste Zerstäubung auch bei 3+ bar Ladedruck.' }
          ]
        },
        {
          slotId: 'dieselPump',
          label: 'Diesel Hochdruckpumpe / Common-Rail',
          options: [
            { id: 'dpump_stock', tier: 'stock', name: 'Serien-CP4 / Standard-Rail (~1.800 bar)', badge: '1800 bar', railBonus: 0.0, lphBonus: 0, smokeBonus: 0.0, desc: 'Serien-Einspritzdruck für saubere Verbrennung.' },
            { id: 'dpump_cp3', tier: 'sport', name: 'Bosch CP3 Upgrade-Pumpe (2.200 bar)', badge: '2200 bar', railBonus: 0.06, lphBonus: 140, smokeBonus: 0.08, desc: 'Stabiler Druck bei Stage 1–3 ohne Druckeinbruch.' },
            { id: 'dpump_bosio_r520', tier: 'sport', name: 'Bosio Race 520 Einspritzdüsen (1.9 TDI Classic)', badge: 'Race 520', railBonus: 0.08, lphBonus: 180, smokeBonus: 0.16, desc: 'Kultige Tuner-Düsen für sofortiges Drehmoment und feine Rußfahne.' },
            { id: 'dpump_firad80', tier: 'race', name: 'Firad +80% PD-Elemente (1.9 TDI Race)', badge: 'Firad +80%', railBonus: 0.13, lphBonus: 310, smokeBonus: 0.24, desc: 'Hochdurchsatz-Pumpe-Düse-Elemente für 280+ PS mit GTB2260VK.' },
            { id: 'dpump_firad120', tier: 'pro', name: 'Firad +120% PD-Elemente + Billet Tandem-Pumpe', badge: 'Firad +120%', railBonus: 0.17, lphBonus: 440, smokeBonus: 0.34, desc: 'Maximale PD-Kraftstoffmenge für 350+ PS 1.9 TDI & Rolling Coal!' },
            { id: 'dpump_dual', tier: 'race', name: 'Dual-CP3 Motorsport-System (2.600 bar)', badge: '2600 bar', railBonus: 0.12, lphBonus: 360, smokeBonus: 0.16, desc: 'Maximale Fördermenge für große Turbos & 800+ PS.' },
            { id: 'dpump_p_pump', tier: 'pro', name: 'Mechanische P7100 Reihenpumpe (Pulling)', badge: 'P-Pump', railBonus: 0.16, lphBonus: 520, smokeBonus: 0.35, desc: 'Brachiale Kraftstoffmenge für Tractor-Pulling & Rolling Coal!' }
          ]
        }
      ]
    },
    {
      groupId: 'ignition',
      groupName: 'Zündung & Lachgas (NOS)',
      icon: '⚡',
      slots: [
        {
          slotId: 'ignitionSystem',
          label: 'Zündspulen & Zündkerzen',
          options: [
            { id: 'ign_stock', tier: 'stock', name: 'Serien-Zündanlage', badge: 'Serie', sparkEnergy: 1.0, misfireBoostLimit: 1.5, desc: 'Bei sehr hohem Ladedruck droht „Spark Blowout“.' },
            { id: 'ign_dual_mag', tier: 'sport', profiles: ['radial_prop'], name: 'Bendix Doppel-Magnetzündung (2× Kerzen/Zyl.)', badge: 'Doppel-Mag', sparkEnergy: 1.45, misfireBoostLimit: 3.5, desc: 'Unabhängige, ausfallsichere Doppelzündung für Sternmotoren!' },
            { id: 'ign_iridium', tier: 'sport', profiles: ['moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple', 'auto_compact', 'auto_six', 'auto_v8_plus', 'rotary'], name: 'Kältere NGK Iridium IX Rennkerzen', badge: 'Iridium', sparkEnergy: 1.15, misfireBoostLimit: 2.1, desc: 'Bessere Wärmeableitung gegen Glühzündungen.' },
            { id: 'ign_redtop', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary'], name: 'Performance Stabzündspulen (Red-Top)', badge: 'Red-Top', sparkEnergy: 1.26, misfireBoostLimit: 2.45, desc: 'Stärkerer Zündfunke für Stage 1–3.' },
            { id: 'ign_cop', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary'], name: 'High-Output Billet Einzelspulen (COP)', badge: 'High-Output', sparkEnergy: 1.38, misfireBoostLimit: 3.0, desc: 'Stabiler Funke selbst bei 2,8 bar Ladedruck.' },
            { id: 'ign_cdi', tier: 'pro', profiles: ['moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple', 'auto_compact', 'auto_six', 'auto_v8_plus', 'rotary'], name: 'Renn-CDI / MSD Hochleistungszündung', badge: 'CDI Race', sparkEnergy: 1.55, misfireBoostLimit: 4.0, desc: 'Brutaler Mehrfachfunke für hohe Drehzahlen, E85 & Methanol.' },
            { id: 'ign_magneto', tier: 'pro', profiles: ['auto_v8_plus', 'rotary'], name: 'Pro-Mag Magneto / Smart-Coils', badge: '4.5+ bar', sparkEnergy: 1.75, misfireBoostLimit: 5.0, desc: 'Kein Zündaussetzer unter extremsten Drag-Drücken.' }
          ]
        },
        {
          slotId: 'nitrous',
          label: 'Lachgas-Einspritzung (N2O / NOS ab 75% Gas)',
          options: [
            { id: 'nos_none', tier: 'stock', name: 'Kein Lachgassystem verbaut', badge: 'Ohne NOS', nosPs: 0, nosChargeCool: 0, nosKnockRes: 0, isWet: false, desc: 'Reiner Normal-/Laderbetrieb.' },
            { id: 'nos_50', tier: 'sport', name: 'Dry-Shot System (+50 PS)', badge: '+50 Shot', nosPs: 50, nosChargeCool: 5, nosKnockRes: 0.5, isWet: false, desc: 'Sanfte Zusatzleistung & schnelleres Turbolader-Spooling.' },
            { id: 'nos_100', tier: 'race', name: 'NX Wet-Shot N2O Kit (+100 PS)', badge: '+100 Shot', nosPs: 100, nosChargeCool: 11, nosKnockRes: 1.2, isWet: true, desc: 'Kräftiger N2O + Kraftstoff Schub unter Volllast, kühlt Ladeluft.' },
            { id: 'nos_175', tier: 'race', name: 'Direct-Port Wet-Shot (+175 PS)', badge: '+175 Shot', nosPs: 175, nosChargeCool: 16, nosKnockRes: 1.8, isWet: true, desc: 'Pro-Einspritzdüse pro Zylinder mit blauer Auspuff-Flamme.' },
            { id: 'nos_250', tier: 'pro', name: 'Dual-Stage Pro Fogger (+250 PS Drag)', badge: '+250 Drag', nosPs: 250, nosChargeCool: 22, nosKnockRes: 2.5, isWet: true, desc: 'Brachiale Drag-Lachgasanlage für maximale Beschleunigung.' }
          ]
        }
      ]
    },
    {
      groupId: 'internals',
      groupName: 'Zylinderkopf, Nocken & Kurbeltrieb',
      icon: '⚙️',
      slots: [
        {
          slotId: 'twoStrokePorting',
          label: '2T Ein- & Auslass-Steuerzeiten (Zylinder-Porting)',
          options: [
            { id: 'port_stock', tier: 'stock', name: 'Serie (ca. 170° Auslass / 118° Überströmer)', badge: '170°/118°', veBonus: 0.0, topEndShift: 0.0, safeRpmBonus: 0, desc: 'Breites, gutmütiges Drehzahlband für Alltag & Haltbarkeit.' },
            { id: 'port_enduro', tier: 'sport', name: 'Enduro Drehmoment-Port (174°/120° + Boost)', badge: '174°/120°', veBonus: 0.035, topEndShift: -0.04, safeRpmBonus: 200, desc: 'Zusätzlicher Stützkanal für kräftigen Durchzug von unten.' },
            { id: 'port_sport', tier: 'sport', name: 'Sport-Bearbeitung (ca. 180° / 124°)', badge: '180°/124°', veBonus: 0.055, topEndShift: 0.06, safeRpmBonus: 650, desc: 'Höher gesetzter Auslass für spürbar stärkeren Reso-Einsatz.' },
            { id: 'port_mx', tier: 'race', name: 'MX / Kart Race-Porting (ca. 192° / 128°)', badge: '192°/128°', veBonus: 0.095, topEndShift: 0.14, safeRpmBonus: 1350, desc: 'Aggressive Steuerzeiten mit hartem Zweitakt-Kick obenrum!' },
            { id: 'port_gp', tier: 'pro', name: 'GP Factory Werksschliff (ca. 198° / 132°)', badge: '198°/132°', veBonus: 0.14, topEndShift: 0.22, safeRpmBonus: 2200, desc: 'Maximale Kanalquerschnitte – brutale Spitzenleistung wie im GP-Renner!' }
          ]
        },
        {
          slotId: 'rotaryPorting',
          label: 'Wankel Ein- & Auslass-Porting (Gehäuse)',
          options: [
            { id: 'rport_stock', tier: 'stock', name: 'Serien-Seitenport (Sauberer Leerlauf)', badge: 'Serie', veBonus: 0.0, topEndShift: 0.0, camOverlap: 0.18, desc: 'Ruhiger Lauf und gute Alltagstauglichkeit.' },
            { id: 'rport_street', tier: 'sport', name: 'Street-Port (Vergrößerte Seitenkanäle)', badge: 'Street-Port', veBonus: 0.055, topEndShift: 0.06, camOverlap: 0.34, desc: 'Bessere Füllung über das gesamte Drehzahlband.' },
            { id: 'rport_half_bridge', tier: 'race', name: 'Half-Bridgeport (Klassisches Brap-Idle)', badge: 'Half-Bridge', veBonus: 0.095, topEndShift: 0.13, camOverlap: 0.56, desc: 'Unverkennbarer Brap-Brap Leerlauf & starke Top-End-Leistung!' },
            { id: 'rport_full_bridge', tier: 'race', name: 'Full Bridgeport (Motorsport Aggressive)', badge: 'Full-Bridge', veBonus: 0.125, topEndShift: 0.18, camOverlap: 0.72, desc: 'Sehr aggressives Pulsieren, hohe Drehzahl & Auspuff-Flammen.' },
            { id: 'rport_peripheral', tier: 'pro', name: 'Peripheral Port (Le Mans 787B Style)', badge: 'Peripheral', veBonus: 0.16, topEndShift: 0.24, camOverlap: 0.85, desc: 'Direkte Einlassöffnung im Trochoid-Mantel für maximale Leistung!' }
          ]
        },
        {
          slotId: 'rotarySeals',
          label: 'Wankel Apex-Leisten & Dichtleisten',
          options: [
            { id: 'apex_stock', tier: 'stock', name: 'Serie 2-Teilige Guss-Apex-Seals', badge: 'Serie', maxSafeBoostAdd: 0.0, safeRpmBonus: 0, desc: 'Bewährte Serien-Dichtleisten.' },
            { id: 'apex_carbon', tier: 'sport', name: '3mm Carbon/Kevlar Race-Apex-Seals', badge: 'Carbon', maxSafeBoostAdd: 0.4, safeRpmBonus: 650, desc: 'Sehr leicht, schont die Trochoid-Lauffläche bei hoher Drehzahl.' },
            { id: 'apex_inconel', tier: 'race', name: '2mm Billet-Stahl + Dowel-Pinning', badge: 'Billet/Pin', maxSafeBoostAdd: 1.4, safeRpmBonus: 400, desc: 'Hält über 2,5 bar Ladedruck ohne Dichtleistenbruch.' },
            { id: 'apex_ceramic', tier: 'pro', name: 'Siliziumnitrid Keramik-Apex (Le Mans)', badge: 'Keramik Pro', maxSafeBoostAdd: 1.1, safeRpmBonus: 1800, desc: 'Extrem verschleißarm selbst bei 11.000+ U/min Dauerlast!' }
          ]
        },
        {
          slotId: 'blockMaterial',
          label: 'Motorblock & Laufbuchsen (Automation-Bauart)',
          options: [
            { id: 'blk_cast_iron', tier: 'stock', name: 'Grauguss-Block (GG25 – Extrem Steif)', badge: 'Grauguss', maxSafeBoostAdd: 0.35, maxCylAdd: 35, inertiaMod: 1.05, coolBonus: -2, frictionMod: 0.0, blockColor: '#334155', desc: 'Schwerer, extrem verwindungssteifer Gussblock für hohe Zylinderdrücke.' },
            { id: 'blk_alu_open', tier: 'stock', name: 'Alu-Open-Deck Druckguss (Leichtbau)', badge: 'Alu Open', maxSafeBoostAdd: 0.0, maxCylAdd: 0, inertiaMod: 0.96, coolBonus: 3, frictionMod: 0.0, blockColor: '#64748b', desc: 'Leichter Serien-Alublock mit guter Wärmeabfuhr.' },
            { id: 'blk_alu_closed', tier: 'sport', name: 'Alu Closed-Deck + Darton Stahlbuchsen', badge: 'Closed-Deck', maxSafeBoostAdd: 0.65, maxCylAdd: 55, inertiaMod: 0.95, coolBonus: 5, frictionMod: 0.01, blockColor: '#94a3b8', desc: 'Verstärktes Deck gegen Kopfdichtungsschäden bei hohem Boost.' },
            { id: 'blk_alusil', tier: 'race', name: 'Alusil / Nikasil Leichtmetall-Monoblock', badge: 'Alusil', maxSafeBoostAdd: 0.3, maxCylAdd: 25, inertiaMod: 0.91, coolBonus: 7, frictionMod: 0.035, blockColor: '#cbd5e1', desc: 'Minimale Kolbenreibung & exzellente Hochdrehzahl-Kühlung.' },
            { id: 'blk_magnesium', tier: 'pro', name: 'Magnesium / F1 Sandguss-Block (Ultra-Leicht)', badge: 'Magnesium', maxSafeBoostAdd: 0.25, maxCylAdd: 20, inertiaMod: 0.85, coolBonus: 9, frictionMod: 0.05, blockColor: '#a8a29e', desc: 'Ultraleichter Rennblock für maximale Drehfreude.' },
            { id: 'blk_billet', tier: 'pro', name: 'CNC 7075 Billet-Alublock (Solid Fill)', badge: 'Billet CNC', maxSafeBoostAdd: 1.2, maxCylAdd: 110, inertiaMod: 0.93, coolBonus: 2, frictionMod: 0.02, blockColor: '#38bdf8', desc: 'Aus dem Vollen gefräst – unzerstörbar bis >3.000 PS!' }
          ]
        },
        {
          slotId: 'headValvetrain',
          label: 'Zylinderkopf & Ventiltrieb-Bauart',
          options: [
            { id: 'ohv_2v', tier: 'stock', name: 'OHV Stoßstangen-2V (Pushrod V8/Classic)', badge: 'OHV Pushrod', kind: 'ohv', veMod: -0.04, topEndMod: -0.06, rpmMod: -500, mechNoise: 0.12, desc: 'Kompakter Stoßstangen-Ventiltrieb mit sichtbaren Kipphebeln & Pushrods!' },
            { id: 'sohc_2v', tier: 'stock', name: 'SOHC 2-Ventil Obenliegende Nockenwelle', badge: 'SOHC 2V', kind: 'sohc', veMod: -0.015, topEndMod: -0.02, rpmMod: -200, mechNoise: 0.04, desc: 'Klassischer Einfach-Nockenwellen-Zylinderkopf.' },
            { id: 'sohc_3v', tier: 'sport', name: 'SOHC 3-Ventil (2× Einlass / 1× Auslass)', badge: 'SOHC 3V', kind: 'sohc', veMod: 0.015, topEndMod: 0.01, rpmMod: 100, mechNoise: 0.05, desc: 'Bessere Füllung bei kompakter Bauform.' },
            { id: 'dohc_4v', tier: 'sport', name: 'DOHC 4-Ventil-Zylinderkopf (Twin-Cam)', badge: 'DOHC 4V', kind: 'dohc', veMod: 0.045, topEndMod: 0.05, rpmMod: 500, mechNoise: 0.06, desc: 'Zwei obenliegende Nockenwellen für hohen Luftdurchsatz.' },
            { id: 'dohc_5v', tier: 'race', name: 'DOHC 5-Ventil Radialkopf (3× Einlass / 2× Auslass)', badge: 'DOHC 5V', kind: 'dohc', veMod: 0.075, topEndMod: 0.09, rpmMod: 850, mechNoise: 0.08, desc: 'Maximaler Ventilquerschnitt wie bei Ferrari F355 / Audi 1.8T / Yamaha!' },
            { id: 'desmo_4v', tier: 'pro', name: 'Desmodromik-Kopf (Zwangssteuerung ohne Flattern)', badge: 'Desmo', kind: 'desmo', veMod: 0.09, topEndMod: 0.13, rpmMod: 1800, mechNoise: 0.19, desc: 'Mechanische Zwangsöffnung & -schließung – dreht sauber ohne Ventilflattern!' },
            { id: 'freevalve', tier: 'pro', name: 'Freevalve Nockenlos Pneumatisch (Koenigsegg)', badge: 'Freevalve', kind: 'freevalve', veMod: 0.12, topEndMod: 0.16, rpmMod: 1400, mechNoise: 0.03, desc: 'Vollvariable Einzelventil-Aktuatoren ohne Nockenwelle – max. Füllung!' }
          ]
        },
        {
          slotId: 'vvlSystem',
          label: 'Variable Ventilsteuerung (VVT / VTEC / VVL)',
          options: [
            { id: 'vvl_none', tier: 'stock', name: 'Fixe Steuerzeiten (Keine Verstellung)', badge: 'Ohne VVL', vvlKind: 'none', lowTorque: 0.0, highPower: 0.0, kickRpm: 0, desc: 'Klassische starre Nockenwellen-Steuerzeiten.' },
            { id: 'vvt_intake', tier: 'sport', name: 'Einlass-VVT Phasensteller (Stufenlos)', badge: 'Einlass-VVT', vvlKind: 'vvt', lowTorque: 0.04, highPower: 0.025, kickRpm: 0, desc: 'Verschiebt den Einlassnocken für besseres Drehmoment.' },
            { id: 'vvt_dual', tier: 'sport', name: 'Dual-VVT (Einlass + Auslass unabhängig)', badge: 'Dual-VVT', vvlKind: 'dual_vvt', lowTorque: 0.065, highPower: 0.045, kickRpm: 0, desc: 'Optimale Überschneidung über das gesamte Drehzahlband.' },
            { id: 'vtec_2stage', tier: 'race', name: 'VTEC / VarioCam Plus (2-Stufen High-Cam @ 5.300)', badge: 'VTEC / VVL', vvlKind: 'vtec', lowTorque: 0.05, highPower: 0.135, kickRpm: 5300, desc: 'Schaltet ab 5.300 U/min sichtbar auf die scharfe Rennnocke um!' },
            { id: 'valvelift_full', tier: 'pro', name: 'Stufenloser Ventilhub + VVT (Valvetronic Pro)', badge: 'Full VVL', vvlKind: 'continuous', lowTorque: 0.085, highPower: 0.105, kickRpm: 4200, desc: 'Kombiniert maximalen Hub obenrum mit drosselfreiem Ansprechverhalten.' }
          ]
        },
        {
          slotId: 'camshaft',
          label: 'Nockenwellenprofil',
          options: [
            { id: 'cam_stock', tier: 'stock', name: 'Serien-Nockenwelle', badge: 'Serie', camOverlap: 0.22, topEndShift: 0.0, veBonus: 0.0, desc: 'Ruhiger Leerlauf, gutes Drehmoment untenrum.' },
            { id: 'cam_street', tier: 'sport', name: 'Mild-Sport Nockenwelle (252°)', badge: '252° Street', camOverlap: 0.31, topEndShift: 0.04, veBonus: 0.025, desc: 'Sauberer Leerlauf mit besserer Durchzugskraft.' },
            { id: 'cam_sport', tier: 'sport', name: 'Sport-Nockenwelle (264°)', badge: '264° Sport', camOverlap: 0.42, topEndShift: 0.09, veBonus: 0.05, desc: 'Leicht rauer Leerlauf, spürbar mehr Drehfreude.' },
            { id: 'cam_track', tier: 'race', name: 'Trackday Nockenwelle (276°)', badge: '276° Track', camOverlap: 0.54, topEndShift: 0.13, veBonus: 0.075, desc: 'Deutliches Leerlauf-Sägen und starker Schub obenrum.' },
            { id: 'cam_race', tier: 'race', name: 'Scharfe Renn-Nockenwelle (288°)', badge: '288° Race', camOverlap: 0.65, topEndShift: 0.18, veBonus: 0.095, desc: 'Unruhiger „Lope“-Leerlauf, volle Füllung über 5.500 U/min.' },
            { id: 'cam_drag', tier: 'pro', name: 'Pro-Drag Billet-Profil (304°)', badge: '304° Drag', camOverlap: 0.82, topEndShift: 0.25, veBonus: 0.13, desc: 'Brutales V8/Rallye-Sägen im Stand, maximale Hochdrehzahl-Leistung.' }
          ]
        },
        {
          slotId: 'valvesprings',
          label: 'Ventilfedern & Ventiltrieb',
          options: [
            { id: 'vs_stock', tier: 'stock', name: 'Serien-Ventilfedern', badge: 'Serie', safeRpmBonus: 0, mechNoise: 0.0, desc: 'Standard-Drehzahlfestigkeit.' },
            { id: 'vs_sport', tier: 'sport', name: 'Verstärkte Chrom-Silizium Federn', badge: '+600 RPM', safeRpmBonus: 600, mechNoise: 0.04, desc: 'Erhöhte Vorspannung für Stage 1–2 Drehzahlen.' },
            { id: 'vs_heavy', tier: 'race', name: 'Doppelte Renn-Ventilfedern', badge: '+1200 RPM', safeRpmBonus: 1200, mechNoise: 0.09, desc: 'Kein Ventilflattern bei scharfen Nocken.' },
            { id: 'vs_titanium', tier: 'pro', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Titan-Teller & Mechanische Stößel', badge: '+2500 RPM', safeRpmBonus: 2500, mechNoise: 0.18, desc: 'Hochdrehzahlfest mit mechanischem Ventiltickern.' },
            { id: 'vs_pneumatic', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: 'Pneumatischer F1-Ventiltrieb', badge: '+4500 RPM', safeRpmBonus: 4500, mechNoise: 0.24, desc: 'Kein Federflattern bis in extremste Renndrehzahlen!' }
          ]
        },
        {
          slotId: 'pistonsRods',
          label: 'Kolben, Pleuel & Kurbelwelle',
          options: [
            { id: 'pr_cast', tier: 'stock', name: 'Gusskolben & Serienpleuel', badge: 'Serie', maxSafeBoost: 0.9, maxSafeCylinderBar: 85, desc: 'Empfindlich bei hohem Boost oder starkem Klopfen.' },
            { id: 'pr_hypereutectic', tier: 'sport', name: 'Mahle OEM+ Verstärkter Kurbeltrieb', badge: 'OEM+', maxSafeBoost: 1.45, maxSafeCylinderBar: 105, desc: 'Ruhiger Lauf mit Sicherheitsreserve für Stage 1–2.' },
            { id: 'pr_forged', tier: 'race', name: 'Schmiedekolben + H-Schaft-Pleuel', badge: 'Geschmiedet', maxSafeBoost: 2.25, maxSafeCylinderBar: 140, desc: 'Hält hohen Ladedruck und scharfe Zündwinkel aus.' },
            { id: 'pr_billet', tier: 'pro', name: 'Billet I-Schaft-Pleuel & Stahlwelle', badge: 'Billet', maxSafeBoost: 3.5, maxSafeCylinderBar: 190, desc: 'Nahezu unzerstörbare Motorsport-Basis.' },
            { id: 'pr_titanium', tier: 'pro', name: 'Titan-Pleuel & Coated F1-Kolben', badge: 'Titan Pro', maxSafeBoost: 4.5, maxSafeCylinderBar: 230, desc: 'Maximale Festigkeit bei minimaler oszillierender Masse.' }
          ]
        },
        {
          slotId: 'compression',
          label: 'Verdichtungsverhältnis',
          options: [
            { id: 'cr_ultralow', tier: 'pro', name: 'Turbo-Drag Ultratief (-2.5 CR)', badge: '-2.5 CR', crDelta: -2.5, knockRes: 4.2, desc: 'Erlaubt extremste Ladedrücke (>2,5 bar) ohne Klopfen.' },
            { id: 'cr_low', tier: 'race', name: 'Niedrigverdichtet (-1.5 CR)', badge: 'Low CR', crDelta: -1.5, knockRes: 2.5, desc: 'Ideal für große Turbolader & Kompressoren.' },
            { id: 'cr_stock', tier: 'stock', name: 'Serien-Verdichtung', badge: 'Serie', crDelta: 0.0, knockRes: 0.0, desc: 'Werkseinstellung.' },
            { id: 'cr_high', tier: 'sport', name: 'Hochverdichtet (+1.5 CR)', badge: 'High CR', crDelta: 1.5, knockRes: -2.0, desc: 'Mehr Saugmotor-Drehmoment und schärferer Klang.' },
            { id: 'cr_race_high', tier: 'race', name: 'Saugmotor Domkolben (+2.8 CR)', badge: '+2.8 CR', crDelta: 2.8, knockRes: -3.5, desc: 'Brachiales Saugmotor-Ansprechen (102 Okt / E85 empfohlen!).' }
          ]
        },
        {
          slotId: 'flywheel',
          label: 'Schwungrad',
          options: [
            { id: 'fw_dual', tier: 'stock', name: 'Zweimassenschwungrad (Schwer)', badge: '140%', inertiaScale: 1.4, desc: 'Sehr ruhiger Lauf, träges Hochdrehen.' },
            { id: 'fw_stock', tier: 'stock', name: 'Serien-Schwungrad', badge: '100%', inertiaScale: 1.0, desc: 'Ausgewogenes Serienverhalten.' },
            { id: 'fw_chromoly', tier: 'sport', name: 'Chromoly Sport-Schwungrad', badge: '78%', inertiaScale: 0.78, desc: 'Schnelleres Hochdrehen ohne Rasseln.' },
            { id: 'fw_light', tier: 'race', name: 'Erleichtertes Einmassen-Stahlschwungrad', badge: '60%', inertiaScale: 0.6, desc: 'Spürbar bissigere Gasannahme.' },
            { id: 'fw_ultralight', tier: 'pro', name: 'Ultra-Light Alu/Carbon-Schwungrad', badge: '38%', inertiaScale: 0.38, desc: 'Explosives Hochdrehen wie ein Rennmotorrad.' }
          ]
        }
      ]
    },
    {
      groupId: 'coolingOil',
      groupName: 'Kühlung & Schmierung',
      icon: '🛢️',
      slots: [
        {
          slotId: 'coolingSystem',
          label: 'Kühlsystem & Wasserpumpe',
          options: [
            { id: 'cool_stock', tier: 'stock', name: 'Serien-Wasserkühler & Riemenpumpe', badge: 'Serie', coolMarginC: 0, coolRate: 1.0, desc: 'Ausreichend für Serien- & Alltagsbetrieb.' },
            { id: 'cool_alu', tier: 'sport', name: 'Vollalu Race-Wasserkühler (75°C Therm.)', badge: 'Alu Race', coolMarginC: 7, coolRate: 1.25, desc: 'Hält Wassertemperatur unter Volllast stabiler.' },
            { id: 'cool_ewp', tier: 'race', name: 'Elektrische High-Flow Wasserpumpe (EWP)', badge: 'E-Pumpe', coolMarginC: 12, coolRate: 1.45, desc: 'Volle Kühlleistung unabhängig von der Motordrehzahl.' },
            { id: 'cool_endurance', tier: 'pro', name: 'Langstrecken Dual-Pass Motorsport-Kühlung', badge: 'Endurance', coolMarginC: 18, coolRate: 1.7, desc: 'Null Temperaturprobleme auch bei Dauer-Volllast.' }
          ]
        },
        {
          slotId: 'oilSystem',
          label: 'Ölkreislauf, Ölkühler & Schmierung',
          options: [
            { id: 'oil_stock', tier: 'stock', name: 'Serien-Nasssumpf & 5W-30 Öl', badge: 'Serie', oilCoolMarginC: 0, frictionBonus: 0.0, safeRpmBonus: 0, desc: 'Standard-Ölkreislauf.' },
            { id: 'oil_cooler', tier: 'sport', name: 'Thermostat-Ölkühler + 10W-60 Racing', badge: 'Ölkühler', oilCoolMarginC: 9, frictionBonus: 0.04, safeRpmBonus: 100, desc: 'Senkt Öltemperatur und hält Öldruck im Hochsommer.' },
            { id: 'oil_baffled', tier: 'race', name: 'Schwallblech-Aluwanne + Billet Ölpumpe', badge: 'Schwallblech', oilCoolMarginC: 14, frictionBonus: 0.08, safeRpmBonus: 200, desc: 'Sicherer Öldruck bei schnellen Lastwechseln & Trackdays.' },
            { id: 'oil_drysump', tier: 'pro', name: '4-Stufen Trockensumpf-Schmierung', badge: 'Trockensumpf', oilCoolMarginC: 22, frictionBonus: 0.14, safeRpmBonus: 350, desc: 'Unterdruck im Kurbelgehäuse reduziert Pumpverluste & Reibung!' }
          ]
        }
      ]
    },
    {
      groupId: 'exhaust',
      groupName: 'Abgasanlage (Krümmer bis Endrohr)',
      icon: '🔥',
      slots: [
        {
          slotId: 'twoStrokePipe',
          label: '2T Resonanzauspuff (Auspuffbirne)',
          options: [
            { id: 'pipe_stock', tier: 'stock', name: 'Serien-Auspuff (Gedrosselt / Leise)', badge: 'Serie', veBonus: 0.0, openness: 0.0, topEndShift: 0.0, crackleScale: 0.65, desc: 'Standard-Abgasanlage mit kleinem Stinger.' },
            { id: 'pipe_touring', tier: 'sport', name: 'Sport-Reso (Drehmoment / Straße)', badge: 'Sport-Reso', veBonus: 0.045, openness: 0.14, topEndShift: 0.04, crackleScale: 0.95, desc: 'Guter Resonanz-Schub schon bei mittleren Drehzahlen.' },
            { id: 'pipe_hydro', tier: 'race', name: 'Hydroformed Race-Birne (FMF / JollyMoto)', badge: 'Race-Birne', veBonus: 0.095, openness: 0.28, topEndShift: 0.12, crackleScale: 1.3, desc: 'Deutlicher Zweitakt-Resonanzkick & scharfer blecherner Klang!' },
            { id: 'pipe_gp_cone', tier: 'pro', name: 'Handgeschweißter GP-Konus (Titan-Stinger)', badge: 'GP-Konus', veBonus: 0.14, openness: 0.4, topEndShift: 0.19, crackleScale: 1.6, desc: 'Segmentierte Rennbirne für maximale Spitzenleistung bei Top-Drehzahl!' }
          ]
        },
        {
          slotId: 'twoStrokeSilencer',
          label: '2T Endschalldämpfer (ESD / Stinger)',
          options: [
            { id: '2t_esd_stock', tier: 'stock', name: 'Serien-Absorptionsdämpfer (Leise)', badge: 'Serie', openness: 0.0, bassDelta: 0.0, crackleScale: 0.7, desc: 'Stark gedämpfter Straßen-Endschalldämpfer.' },
            { id: '2t_esd_alu', tier: 'sport', name: 'Alu Sport-ESD (FMF Powercore / Giannelli)', badge: 'Alu Sport', openness: 0.14, bassDelta: 0.08, crackleScale: 1.0, desc: 'Klassisch heller, knackiger Zweitakt-Sound.' },
            { id: '2t_esd_carbon', tier: 'race', name: 'Carbon Race-ESD (Kurz / Laut)', badge: 'Carbon', openness: 0.26, bassDelta: 0.04, crackleScale: 1.28, desc: 'Ultraleichter kurzer Dämpfer für giftiges Ansprechen.' },
            { id: '2t_esd_shorty', tier: 'pro', name: 'Shorty Titanium GP-Stinger', badge: 'Titan Shorty', openness: 0.38, bassDelta: -0.02, crackleScale: 1.55, desc: 'Minimaler Rückstau & echtes GP-Zweitakt-Kreischen!' }
          ]
        },
        {
          slotId: 'header',
          label: 'Abgaskrümmer',
          options: [
            { id: 'hdr_cast', tier: 'stock', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'diesel_heavy', 'rotary'], name: 'Serien-Gusskrümmer', badge: 'Serie', veBonus: 0.0, raspDelta: 0.0, uelMs: null, desc: 'Kompakt, stark gedämpfter Klang.' },
            { id: 'hdr_moto_single', tier: 'stock', profiles: ['moto_4t'], name: 'Einzelkrümmer Edelstahl / FMF PowerBomb', badge: 'PowerBomb', veBonus: 0.03, raspDelta: 0.1, uelMs: null, desc: 'Typischer 4-Takt Einzylinder-Krümmer mit Resonanzkammer.' },
            { id: 'hdr_moto_ti', tier: 'pro', profiles: ['moto_4t'], name: 'Titan-Megabomb Rennkrümmer (MX/SM)', badge: 'Titan Mega', veBonus: 0.085, raspDelta: 0.28, uelMs: null, desc: 'Ultraleichter Akrapovič/FMF Titan-Krümmer für 450cc Race.' },
            { id: 'hdr_collector', tier: 'stock', profiles: ['radial_prop'], name: 'Edelstahl Abgas-Sammelring (Sternmotor)', badge: 'Sammelring', veBonus: 0.02, raspDelta: 0.06, uelMs: null, desc: 'Runder Sammelring hinter dem Stern für gedämpfte Ableitung.' },
            { id: 'hdr_stubs', tier: 'race', profiles: ['radial_prop'], name: 'Offene Auspuff-Stutzen (Warbird Sound)', badge: 'Open Stubs', veBonus: 0.075, raspDelta: 0.26, uelMs: null, desc: 'Kurze Einzelstutzen direkt am Zylinderkopf – brutales Donnern!' },
            { id: 'hdr_shorty', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'rotary'], name: 'Shorty Edelstahl-Krümmer (Kompakt)', badge: 'Shorty', veBonus: 0.018, raspDelta: 0.06, uelMs: null, desc: 'Leichter Flow-Gewinn für enge Motorräume.' },
            { id: 'hdr_421', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus'], name: '4-2-1 / Tri-Y Edelstahl-Fächerkrümmer', badge: '4-2-1 Tri-Y', veBonus: 0.035, raspDelta: 0.1, uelMs: null, desc: 'Kräftigeres Drehmoment im mittleren Bereich.' },
            { id: 'hdr_41', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary'], name: 'Equal-Length Race-Krümmer (4-1 / 2-1)', badge: 'EL Race', veBonus: 0.06, raspDelta: 0.24, uelMs: 0.0, desc: 'Maximale Spitzenleistung & aggressiver metallischer Klang.' },
            { id: 'hdr_longtube', tier: 'race', profiles: ['auto_six', 'auto_v8_plus'], name: 'Long-Tube Drag-Fächerkrümmer', badge: 'Long-Tube', veBonus: 0.07, raspDelta: 0.2, uelMs: null, desc: 'Sehr lange Primärrohre für hohes Drehmoment & Spitzenleistung.' },
            { id: 'hdr_uel', tier: 'sport', profiles: ['auto_compact', 'auto_v8_plus'], name: 'Unequal-Length Krümmer (UEL)', badge: 'UEL Rumble', veBonus: 0.02, raspDelta: 0.08, uelMs: 4.6, desc: 'Ungleiche Rohrlängen erzeugen tiefes grollendes Blubbern.' },
            { id: 'hdr_topmount', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'diesel_heavy', 'rotary'], name: 'Top-Mount Tubular Turbo-Krümmer / Up-Pipe', badge: 'Top-Mount', veBonus: 0.055, raspDelta: 0.18, uelMs: null, desc: 'Kurze Gaswege zum Turbo mit sichtbarer Krümmerglut.' },
            { id: 'hdr_inconel', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary'], name: 'Inconel F1 Equal-Length Krümmer', badge: 'Inconel', veBonus: 0.085, raspDelta: 0.34, uelMs: 0.0, desc: 'Hauchdünne Hochtemperatur-Legierung für schreiende F1-Akustik!' }
          ]
        },
        {
          slotId: 'downpipe',
          label: 'Downpipe, Katalysator & DPF',
          options: [
            { id: 'dp_stock', tier: 'stock', name: 'Serien-Kat / DPF (600 Zellen)', badge: 'Serie', openness: 0.0, veBonus: 0.0, crackleScale: 0.5, desc: 'Stark gedämpft, hoher Gegendruck.' },
            { id: 'dp_300cell', tier: 'sport', name: '300-Zellen Euro-6 Sportkat', badge: '300 Zeller', openness: 0.09, veBonus: 0.02, crackleScale: 0.72, desc: 'Dezente Entlastung für Turbo und Klang.' },
            { id: 'dp_200cell', tier: 'sport', name: '200-Zellen HJS Sportkat', badge: '200 Zeller', openness: 0.15, veBonus: 0.035, crackleScale: 0.9, desc: 'Freierer Durchzug und kräftiges Auspuffgeräusch.' },
            { id: 'dp_100cell', tier: 'race', name: '100-Zellen Motorsport-Kat', badge: '100 Zeller', openness: 0.25, veBonus: 0.055, crackleScale: 1.12, desc: 'Minimaler Gegendruck.' },
            { id: 'dp_catless', tier: 'pro', name: 'Catless Downpipe / DPF-Ersatzrohr', badge: 'Catless', openness: 0.36, veBonus: 0.08, crackleScale: 1.4, desc: 'Voller Durchfluss, laute Fehlzündungen, Flammen & Ruß!' }
          ]
        },
        {
          slotId: 'midpipe',
          label: 'Mittelschalldämpfer (MSD / X-Pipe / H-Pipe)',
          options: [
            { id: 'mid_stock', tier: 'stock', name: 'Serien-Mittelschalldämpfer', badge: 'Serie', openness: 0.0, bassDelta: 0.0, desc: 'Filtert Dröhnen und hohe Frequenzen.' },
            { id: 'mid_sport', tier: 'sport', name: 'Absorptions-Sport-MSD', badge: 'Sport', openness: 0.12, bassDelta: 0.12, desc: 'Tiefer, sonorer Klang ohne Blech-Dröhnen.' },
            { id: 'mid_hpipe', tier: 'sport', name: 'Tiefer Muscle H-Pipe Resonator', badge: 'H-Pipe', openness: 0.2, bassDelta: 0.22, desc: 'Betont tiefes V8/Boxer-Bollern massiv.' },
            { id: 'mid_xpipe', tier: 'race', name: 'Edelstahl X-Pipe (High-Pitch)', badge: 'X-Pipe', openness: 0.25, bassDelta: -0.04, desc: 'Exotisches Hochdrehzahl-Schreien.' },
            { id: 'mid_straight', tier: 'pro', name: 'MSD-Ersatzrohr (Straight Midpipe)', badge: 'Straight', openness: 0.3, bassDelta: -0.06, desc: 'Ungefilterte Abgasimpulse mit scharfem Rascheln.' }
          ]
        },
        {
          slotId: 'muffler',
          label: 'Endschalldämpfer (ESD)',
          options: [
            { id: 'muf_stock', tier: 'stock', name: 'Serien-Endschalldämpfer', badge: 'Leise', openness: 0.0, bassDelta: 0.0, crackleScale: 0.6, desc: 'Alltagstauglich und dezent.' },
            { id: 'muf_akra', tier: 'race', profiles: ['moto_4t'], name: 'Akrapovič / Yoshimura Titan-ESD', badge: 'Akrapovič', openness: 0.32, bassDelta: 0.2, crackleScale: 1.38, desc: 'Legendärer tiefer 4-Takt Single-Schalldämpfer aus Titan & Carbon!' },
            { id: 'muf_touring', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'rotary'], name: 'Touring Sport-ESD', badge: 'Touring', openness: 0.1, bassDelta: 0.12, crackleScale: 0.8, desc: 'Satter Bass ohne Nachbarn zu wecken.' },
            { id: 'muf_twinloop', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'rotary'], name: 'Twin-Loop JDM Sport-ESD', badge: 'Twin-Loop', openness: 0.14, bassDelta: 0.1, crackleScale: 0.95, desc: 'Scharfer, sauberer Hochdrehzahl-Klang wie bei Type-R / Spoon.' },
            { id: 'muf_sport', tier: 'sport', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'diesel_heavy', 'rotary'], name: 'Performance Sport-Endschalldämpfer', badge: 'Sport', openness: 0.18, bassDelta: 0.18, crackleScale: 1.05, desc: 'Kräftiger, sportlicher Sound.' },
            { id: 'muf_sidepipes', tier: 'race', profiles: ['auto_v8_plus', 'diesel_heavy'], name: 'Side-Pipes (Viper / Shelby / Truck Stacks)', badge: 'Side-Pipes', openness: 0.28, bassDelta: 0.24, crackleScale: 1.25, desc: 'Kurze seitliche Abgasführung mit tiefem Grollen & Flammen.' },
            { id: 'muf_valve_open', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary'], name: 'Klappenauspuff (Klappe OFFEN)', badge: 'Klappe', openness: 0.29, bassDelta: 0.16, crackleScale: 1.3, desc: 'Direkter Bypass am Schalldämpfer vorbei.' },
            { id: 'muf_titanium', tier: 'pro', profiles: ['moto_4t', 'auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'diesel_heavy', 'rotary'], name: 'Titan-Straight-Pipe / Muffler Delete', badge: 'Straight', openness: 0.4, bassDelta: 0.08, crackleScale: 1.55, desc: 'Ungehemmter Rennsport-Sound mit maximalem Knallen.' },
            { id: 'muf_tdi_owl', tier: 'race', profiles: ['diesel_auto', 'diesel_heavy'], name: '2,5"–3" Straight-Pipe „TDI Eule“ (Owl-Pipe)', badge: 'TDI Eule', openness: 0.43, bassDelta: 0.26, crackleScale: 1.48, desc: 'Tiefes Diesel-Bollern mit legendärem VTG-Eulen-Heulen beim Schalten!' },
            { id: 'muf_dual_stacks', tier: 'pro', profiles: ['diesel_heavy'], name: 'Dual 5" Chrome Diesel Stacks (Big-Rig)', badge: '5" Stacks', openness: 0.46, bassDelta: 0.32, crackleScale: 1.52, desc: 'Riesige verchromte Auspuffrohre für maximalen Bass & Rolling Coal.' },
            { id: 'muf_hoodstack', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'diesel_heavy', 'rotary'], name: 'Hood-Exit / Fender-Dump Drag-Pipe', badge: 'Hood-Exit', openness: 0.44, bassDelta: 0.14, crackleScale: 1.65, desc: 'Kurzes Drag-Rohr direkt nach oben/Seite mit Flammen & Ruß!' }
          ]
        }
      ]
    },
    {
      groupId: 'drivetrain',
      groupName: 'Getriebe, Kupplung & Differential',
      icon: '🕹️',
      slots: [
        {
          slotId: 'transmission',
          label: 'Getriebeart',
          options: [
            { id: 'moto_5', tier: 'stock', profiles: ['moto_4t', 'twostroke_moped', 'twostroke_mx'], name: '5-Gang Motorrad-Klauengetriebe', badge: '5G Moto', kind: 'sequential', ratios: [0, 2.75, 1.92, 1.44, 1.15, 0.94], shiftTimeMs: 75, ignCutOnUpshift: false, revMatchDownshift: false, gearWhine: 0.18, converterStallRpm: 0, desc: 'Originales konstantes Motorrad-Klauengetriebe.' },
            { id: 'moto_6', tier: 'sport', profiles: ['moto_4t', 'twostroke_moped', 'twostroke_kart', 'twostroke_mx', 'twostroke_triple'], name: '6-Gang Moto / Kart-Schaltgetriebe (Close-Ratio)', badge: '6G Moto/Kart', kind: 'sequential', ratios: [0, 2.88, 2.15, 1.72, 1.42, 1.19, 1.0], shiftTimeMs: 55, ignCutOnUpshift: true, revMatchDownshift: false, gearWhine: 0.28, converterStallRpm: 0, desc: 'Eng gestuftes 6-Gang-Getriebe für 50cc, Kart, MX & GP-Zweitakter!' },
            { id: 'prop_direct', tier: 'stock', profiles: ['radial_prop'], name: 'Propeller-Untersetzungsgetriebe (Planeten)', badge: 'Propeller', kind: 'cvt', ratios: [0, 1.5, 1.0], shiftTimeMs: 120, ignCutOnUpshift: false, revMatchDownshift: false, gearWhine: 0.15, converterStallRpm: 800, desc: 'Direkte Kraftübertragung an den Verstellpropeller (ohne Pkw-Gänge).' },
            { id: 'truck_12', tier: 'stock', profiles: ['diesel_heavy'], name: '12-Gang Detroit / Eaton AMT LKW-Getriebe', badge: '12G LKW', kind: 'auto', ratios: [0, 11.6, 8.9, 6.8, 5.2, 4.0, 3.1, 2.4, 1.85, 1.42, 1.1, 0.85, 0.68], shiftTimeMs: 320, ignCutOnUpshift: false, revMatchDownshift: false, gearWhine: 0.22, converterStallRpm: 1100, desc: 'Schwerlast-LKW-Getriebe mit extrem kurzen Anfahrgängen.' },
            { id: 'manual_4', tier: 'stock', profiles: ['auto_compact', 'twostroke_mx'], name: '4-Gang Schaltgetriebe (Klassik / Trabant)', badge: '4G Manuell', kind: 'manual', ratios: [0, 4.08, 2.32, 1.52, 1.03], shiftTimeMs: 390, ignCutOnUpshift: false, revMatchDownshift: false, gearWhine: 0.04, converterStallRpm: 0, desc: 'Klassisches 4-Gang-Schaltgetriebe (z. B. Trabant 601 Krückstockschaltung).' },
            { id: 'manual_5', tier: 'stock', profiles: ['auto_compact', 'auto_six', 'diesel_auto', 'rotary', 'twostroke_mx', 'twostroke_triple'], name: '5-Gang Schaltgetriebe (H-Schaltung)', badge: '5G Manuell', kind: 'manual', ratios: [0, 3.55, 2.05, 1.38, 1.02, 0.81], shiftTimeMs: 360, ignCutOnUpshift: false, revMatchDownshift: false, gearWhine: 0.0, converterStallRpm: 0, desc: 'Klassische H-Schaltung mit Kupplungsweg.' },
            { id: 'manual_6', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'rotary', 'twostroke_mx', 'twostroke_triple'], name: '6-Gang Sport-Schaltgetriebe', badge: '6G Manuell', kind: 'manual', ratios: [0, 3.62, 2.18, 1.52, 1.16, 0.94, 0.78], shiftTimeMs: 290, ignCutOnUpshift: false, revMatchDownshift: false, gearWhine: 0.04, converterStallRpm: 0, desc: 'Knackig gestuftes 6-Gang-Getriebe (Flat-Foot-Shift fähig).' },
            { id: 'manual_6_dog', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'twostroke_triple'], name: '6-Gang Dog-Leg Close-Ratio Sportgetriebe', badge: '6G Close', kind: 'manual', ratios: [0, 2.9, 2.12, 1.64, 1.32, 1.1, 0.95], shiftTimeMs: 220, ignCutOnUpshift: false, revMatchDownshift: false, gearWhine: 0.16, converterStallRpm: 0, desc: 'Eng gestufte Rennübersetzung für minimale Drehzahlsprünge.' },
            { id: 'dct_7', tier: 'race', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'rotary', 'twostroke_triple'], name: '7-Gang Doppelkupplungsgetriebe (DSG/PDK)', badge: '7G DSG', kind: 'dct', ratios: [0, 3.91, 2.38, 1.65, 1.24, 0.98, 0.81, 0.67], shiftTimeMs: 65, ignCutOnUpshift: true, revMatchDownshift: true, gearWhine: 0.06, converterStallRpm: 0, desc: 'Ultraschnelle 65ms Schaltvorgänge mit DSG-Schaltknall.' },
            { id: 'auto_8', tier: 'sport', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'diesel_auto', 'diesel_heavy'], name: '8-/10-Gang Wandlerautomatik (ZF 8HP / TorqShift)', badge: '8G Auto', kind: 'auto', ratios: [0, 4.71, 3.14, 2.11, 1.67, 1.29, 1.0, 0.84, 0.67], shiftTimeMs: 115, ignCutOnUpshift: true, revMatchDownshift: true, gearWhine: 0.02, converterStallRpm: 2100, desc: 'Enge Übersetzung mit Drehmomentwandler & Zwischengas.' },
            { id: 'seq_6', tier: 'pro', profiles: ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'twostroke_triple'], name: '6-Gang Sequenzielles Renngetriebe', badge: '6G Seq.', kind: 'sequential', ratios: [0, 2.95, 2.15, 1.65, 1.32, 1.09, 0.92], shiftTimeMs: 52, ignCutOnUpshift: true, revMatchDownshift: true, gearWhine: 0.85, converterStallRpm: 0, desc: 'Geradverzahnte Rennräder mit lautem Getriebeheulen.' },
            { id: 'seq_7_f1', tier: 'pro', profiles: ['auto_six', 'auto_v8_plus'], name: '7-Gang F1 / GT3 Paddle-Shift (40ms)', badge: '7G GT3/F1', kind: 'sequential', ratios: [0, 3.18, 2.42, 1.88, 1.5, 1.24, 1.05, 0.9], shiftTimeMs: 40, ignCutOnUpshift: true, revMatchDownshift: true, gearWhine: 0.95, converterStallRpm: 0, desc: 'Brutale 40ms Pneumatik-Schaltung wie im GT3 / Formelwagen.' },
            { id: 'cvt', tier: 'stock', profiles: ['auto_compact', 'auto_six'], name: 'CVT Stufenloses Getriebe', badge: 'CVT', kind: 'cvt', ratios: [0, 2.85, 2.25, 1.75, 1.35, 1.02, 0.65], shiftTimeMs: 80, ignCutOnUpshift: false, revMatchDownshift: false, gearWhine: 0.14, converterStallRpm: 2300, desc: 'Hält die Motordrehzahl stufenlos auf Leistungsmaximum.' },
            { id: 'drag_2', tier: 'pro', profiles: ['auto_v8_plus', 'diesel_heavy'], name: '2-Gang Drag-Automatik (Powerglide)', badge: '2G Drag', kind: 'auto', ratios: [0, 1.76, 1.0], shiftTimeMs: 95, ignCutOnUpshift: false, revMatchDownshift: false, gearWhine: 0.25, converterStallRpm: 3400, desc: 'Unzerstörbare 2-Gang-Drag-Box mit 3.400 U/min Stall.' }
          ]
        },
        {
          slotId: 'finalDrive',
          label: 'Achsübersetzung (Differential)',
          options: [
            { id: 'fd_rally', tier: 'race', name: 'Rallye 4,88 (Ultra-Kurz / Berg)', badge: '4.88 Rallye', ratio: 4.88, desc: 'Maximale Beschleunigung, extrem kurze Gänge.' },
            { id: 'fd_short', tier: 'sport', name: 'Kurz 4,44 (Sprint / Beschleunigung)', badge: '4.44 Kurz', ratio: 4.44, desc: 'Brutaler Durchzug aus Kurven.' },
            { id: 'fd_stock', tier: 'stock', name: 'Serie 3,73 (Ausgewogen)', badge: '3.73 Serie', ratio: 3.73, desc: 'Alltags-Balance aus Anzug und Vmax.' },
            { id: 'fd_long', tier: 'sport', name: 'Lang 3,15 (High-Speed)', badge: '3.15 Lang', ratio: 3.15, desc: 'Lange Gänge für über 330 km/h Spitze.' },
            { id: 'fd_drag', tier: 'race', name: 'Drag 2,85 (High-Torque)', badge: '2.85 Drag', ratio: 2.85, desc: 'Für drehmomentstarke Turbos & Big-Blocks.' },
            { id: 'fd_topspeed', tier: 'pro', name: 'Bonneville Salt-Flat 2,52 (450+ km/h)', badge: '2.52 Vmax', ratio: 2.52, desc: 'Extrem lang übersetzt für jenseits 420 km/h.' }
          ]
        },
        {
          slotId: 'clutch',
          label: 'Kupplung / Drehmomentwandler',
          options: [
            { id: 'cl_stock', tier: 'stock', name: 'Serien-Einscheibenkupplung', badge: 'Serie', biteSpeed: 1.0, stallBonus: 0, desc: 'Weiches, komfortables Einkuppeln.' },
            { id: 'cl_sport', tier: 'sport', name: 'Organische Sportkupplung', badge: 'Sport', biteSpeed: 1.45, stallBonus: 0, desc: 'Straffer Druckpunkt, weniger Schlupf.' },
            { id: 'cl_twin', tier: 'race', name: 'Zweischeiben-Sintermetall (Motorsport)', badge: 'Sinter', biteSpeed: 2.1, stallBonus: 0, desc: 'Direktes, hartes Einkuppeln ohne Leistungsverlust.' },
            { id: 'cl_triple', tier: 'pro', name: 'Dreischeiben-Carbon-Kupplung (Pro)', badge: 'Carbon 3x', biteSpeed: 2.6, stallBonus: 0, desc: 'Hält über 2.500 Nm mit minimalem Massenträgheitsmoment.' },
            { id: 'cl_converter', tier: 'race', name: 'High-Stall Drag-Wandler (+1000 U/min)', badge: 'High-Stall', biteSpeed: 1.2, stallBonus: 1000, desc: 'Ermöglicht höheres Anfahrdrehmoment bei Automatik.' }
          ]
        }
      ]
    }
  ];

  // Quick lookup helper
  EngineSim.findPartOption = function (slotId, optionId) {
    for (const cat of EngineSim.PART_CATEGORIES) {
      for (const slot of cat.slots) {
        if (slot.slotId === slotId) {
          const hit = slot.options.find((o) => o.id === optionId);
          if (!hit && optionId !== undefined && optionId !== null && optionId !== '') {
            console.warn(`[Parts] Unbekannte Teile-ID "${optionId}" in Slot "${slotId}" – fallback auf "${slot.options[0].id}".`);
          }
          return hit || slot.options[0];
        }
      }
    }
    return null;
  };

  /**
   * Default installed parts matching a given engine preset.
   */
  EngineSim.getDefaultPartsForPreset = function (preset) {
    const dispL = EngineSim.getPresetDisplacementLiters
      ? EngineSim.getPresetDisplacementLiters(preset)
      : (Math.PI * Math.pow((preset.boreMm || 86) / 2, 2) * (preset.strokeMm || 86) * (preset.cylinders || 4)) / 1e6;
    const family = EngineSim.getEngineFamily(preset);
    const profile = EngineSim.getEngineProfile(preset);
    const isDiesel = family === 'diesel';
    const isTwoStroke = family === 'twostroke';
    const isRotary = family === 'rotary';
    const isRadial = profile === 'radial_prop';
    const isMoto4T = profile === 'moto_4t';
    const isTurbo = preset.aspiration === 'turbo';
    const isSuper = preset.aspiration === 'supercharger';
    const isV8Plus = preset.cylinders >= 8;
    const isHeavy = preset.peakTorqueNm >= 1000;
    const maxBoost = Number(preset.maxBoostBar) || 0;
    const exhaustOpenness = (preset.soundProfile && preset.soundProfile.exhaustOpenness) || 0.65;
    const canSuper = isSuper && !isTwoStroke && !isDiesel && (!isMoto4T || preset.cylinders >= 2);
    const cylDispL = dispL / Math.max(1, preset.cylinders || 1);

    const default2tCarb = isTurbo
      ? '2t_carb_blowthrough'
      : profile === 'twostroke_moped'
        ? preset.id === '2t-50-moped'
          ? '2t_carb_12'
          : preset.id === 'simson-s51-m541' || preset.id === 'simson-schwalbe-kr51'
          ? '2t_carb_16'
          : preset.redlineRpm >= 9500
          ? '2t_carb_12'
          : '2t_carb_16'
        : preset.id === '2t-125-kart' || preset.id === 'simson-bb130'
        ? '2t_carb_30'
        : preset.id === '2t-250-single' || preset.id === '2t-500-twin'
        ? '2t_carb_34'
        : preset.id === '2t-750-triple' || preset.id === 'trabant-601'
        ? '2t_carb_28'
        : cylDispL >= 0.2
        ? '2t_carb_34'
        : cylDispL >= 0.12 && preset.redlineRpm >= 11000
        ? '2t_carb_30'
        : preset.cylinders >= 2 && cylDispL >= 0.16
        ? '2t_carb_28'
        : '2t_carb_24';

    return {
      turboCharger: !isTurbo
        ? 'tc_none'
        : isTwoStroke
        ? 'turbo_gt15'
        : isRadial
        ? 'ge_turbosuper'
        : isMoto4T
        ? maxBoost > 1.15
          ? 'single_gt30'
          : maxBoost > 0.95
          ? 'single_k04'
          : 'turbo_gt15'
        : isDiesel
        ? maxBoost > 3.2
          ? 'triple_diesel_pro'
          : maxBoost > 2.2
          ? 'compound_diesel'
          : maxBoost > 1.85
          ? 'twin_turbo'
          : 'vtg_turbo'
        : preset.id === 'w16-80-quad' || preset.cylinders >= 16 || (preset.cylinders >= 8 && maxBoost > 2.2)
        ? 'quad_turbo'
        : maxBoost > 2.15 && preset.cylinders <= 6
        ? 'big_turbo'
        : preset.cylinders <= 4 && maxBoost > 1.75
        ? 'single_gtx35'
        : maxBoost > 1.5 && preset.cylinders >= 6
        ? 'twin_turbo'
        : 'single_gt30',
      superCharger: canSuper
        ? isRadial
          ? 'radial_blower'
          : maxBoost > 1.05
          ? 'whipple_29'
          : 'supercharger'
        : 'sc_none',
      intercooler: isTurbo || canSuper ? (isHeavy ? 'fmic_race' : 'fmic_street') : 'none',
      wastegate: isTurbo ? (isDiesel ? 'internal_recirc' : 'open_bov') : 'internal_recirc',
      airFilter: isRadial
        ? 'radial_ram'
        : isMoto4T || isTwoStroke
        ? 'moto_airbox'
        : isV8Plus
        ? 'sport_panel'
        : 'stock',
      throttleBody: 'stock',
      intakeManifold: 'stock',
      twoStrokeCarb: default2tCarb,
      carbSystem: isMoto4T
        ? isTurbo
          ? 'efi'
          : 'carb_fcr39'
        : isRadial
        ? 'carb_bendix'
        : 'efi',
      injectors: (() => {
        if (isMoto4T) return isTurbo ? 'inj_850' : 'inj_550';
        if (preset.id === 'w16-80-quad' || (preset.cylinders >= 16 && isHeavy)) return 'inj_1200';
        if (isHeavy) return 'inj_1200';
        // Power- & cylinder-count-based stock injector sizing using ONLY VALID catalog IDs (fixes #4 & #2!)
        const estStockPs = (preset.peakTorqueNm * Math.max(preset.torquePeakRpm * 1.15, preset.redlineRpm * 0.86)) / 7023.5;
        const bsfcMult = isDiesel ? 0.82 : isRotary ? 1.28 : isTurbo ? 1.08 : 0.96;
        const needPerCylCc = ((estStockPs * 6.4 * bsfcMult) / Math.max(1, preset.cylinders)) * 1.28;
        if (needPerCylCc > 2500 && ['rotary', 'auto_v8_plus', 'radial_prop'].includes(profile)) return 'inj_4000';
        if (needPerCylCc > 1650 && ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'].includes(profile)) return 'inj_2600';
        if (needPerCylCc > 1150 && ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'].includes(profile)) return 'inj_1700';
        if (needPerCylCc > 820) return 'inj_1200';
        if (needPerCylCc > 530) return 'inj_850';
        if (profile === 'diesel_heavy' || needPerCylCc > 320) return 'inj_550';
        return 'inj_330';
      })(),
      fuelPump: (() => {
        if (isMoto4T) return isTurbo ? 'pump_180' : 'pump_60';
        if (preset.id === 'w16-80-quad' || (preset.cylinders >= 16 && isHeavy)) return 'pump_1600';
        const estStockPs = (preset.peakTorqueNm * Math.max(preset.torquePeakRpm * 1.15, preset.redlineRpm * 0.86)) / 7023.5;
        const totalLph = (estStockPs * (isDiesel ? 0.32 : isRotary ? 0.56 : 0.44)) * 1.32;
        if (totalLph > 1550 && ['auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'].includes(profile)) return 'pump_3000';
        if (totalLph > 850 && ['auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'].includes(profile)) return 'pump_1600';
        if (totalLph > 420 && ['auto_compact', 'auto_six', 'auto_v8_plus', 'rotary', 'radial_prop', 'diesel_heavy'].includes(profile)) return 'pump_900';
        if (isHeavy || totalLph > 310) return 'pump_450';
        if (profile === 'diesel_heavy' || totalLph > 225) return 'pump_340';
        if (totalLph > 160) return 'pump_255';
        return 'pump_180';
      })(),
      fuelType:
        isDiesel
          ? 'diesel_std'
          : isRadial
          ? 'avgas_100ll'
          : preset.compressionRatio >= 11.0
          ? 'ron98'
          : 'ron95',
      fuelRegulator: 'reg_30',
      dieselPump: isHeavy ? 'dpump_cp3' : 'dpump_stock',
      ignitionSystem:
        isDiesel
          ? 'ign_stock'
          : isRadial
          ? 'ign_dual_mag'
          : isTurbo || canSuper
          ? 'ign_iridium'
          : 'ign_stock',
      nitrous: 'nos_none',
      twoStrokeReeds: isTwoStroke ? (preset.id === '2t-125-kart' ? 'reed_carbon' : 'reed_stock') : 'reed_stock',
      twoStrokePorting: isTwoStroke ? (preset.redlineRpm >= 11500 ? 'port_mx' : 'port_stock') : 'port_stock',
      twoStrokePipe: isTwoStroke ? (preset.redlineRpm >= 11500 ? 'pipe_hydro' : 'pipe_stock') : 'pipe_stock',
      twoStrokeSilencer: isTwoStroke ? (preset.redlineRpm >= 11500 ? '2t_esd_carbon' : '2t_esd_stock') : '2t_esd_stock',
      rotaryPorting: preset.id === 'wankel-26b' ? 'rport_peripheral' : isRotary ? 'rport_street' : 'rport_stock',
      rotarySeals: preset.id === 'wankel-26b' ? 'apex_ceramic' : 'apex_stock',
      blockMaterial: isDiesel || preset.id === 'v8-crossplane' ? 'blk_cast_iron' : isHeavy ? 'blk_alu_closed' : preset.redlineRpm >= 8800 ? 'blk_alusil' : 'blk_alu_open',
      headValvetrain:
        preset.id === 'v2-90-ltwin'
          ? 'desmo_4v'
          : preset.id === 'v8-crossplane' || preset.id === 'v10-84-viper' || isRadial
          ? 'ohv_2v'
          : isMoto4T
          ? 'dohc_4v'
          : isTwoStroke
          ? 'sohc_2v'
          : 'dohc_4v',
      vvlSystem:
        isDiesel || isTwoStroke || isRotary || isRadial
          ? 'vvl_none'
          : preset.id === 'v10-84-viper'
          ? 'vvt_intake'
          : preset.id === 'i4-16-vtec' || (preset.redlineRpm >= 8500 && !isTurbo)
          ? 'vtec_2stage'
          : preset.redlineRpm >= 7200
          ? 'vvt_dual'
          : 'vvt_intake',
      camshaft: preset.camOverlap >= 0.42 ? 'cam_sport' : 'cam_stock',
      valvesprings: preset.redlineRpm >= 8500 ? 'vs_heavy' : 'vs_stock',
      pistonsRods:
        isHeavy || (isDiesel && maxBoost >= 2.5)
          ? 'pr_billet'
          : isTurbo || canSuper || preset.redlineRpm >= 8800
          ? 'pr_forged'
          : 'pr_cast',
      flywheel: 'fw_stock',
      compression: 'cr_stock',
      coolingSystem: isHeavy ? 'cool_alu' : 'cool_stock',
      oilSystem: isHeavy || preset.redlineRpm >= 8800 ? 'oil_cooler' : 'oil_stock',
      header:
        isMoto4T
          ? 'hdr_moto_single'
          : isRadial
          ? 'hdr_collector'
          : preset.id === 'boxer-4' || preset.id === 'subaru-ej257'
          ? 'hdr_uel'
          : isTurbo
          ? 'hdr_topmount'
          : 'hdr_cast',
      downpipe:
        (EngineSim.isSlotCompatible && !EngineSim.isSlotCompatible('downpipe', preset)) ||
        isTwoStroke ||
        isRadial ||
        preset.redlineRpm >= 12000 ||
        exhaustOpenness >= 0.96
          ? 'dp_catless'
          : exhaustOpenness >= 0.8
          ? 'dp_200cell'
          : 'dp_stock',
      midpipe: exhaustOpenness >= 0.82 ? 'mid_sport' : 'mid_stock',
      muffler:
        isMoto4T && exhaustOpenness >= 0.8
          ? 'muf_akra'
          : preset.id === 'v10-84-viper'
          ? 'muf_sidepipes'
          : exhaustOpenness >= 0.75
          ? 'muf_sport'
          : 'muf_stock',
      transmission:
        isRadial
          ? 'prop_direct'
          : preset.id === 'r6-truck-diesel' || (isDiesel && dispL >= 9.0)
          ? 'truck_12'
          : preset.id === 'trabant-601'
          ? 'manual_4'
          : isMoto4T || preset.id === '2t-250-single'
          ? 'moto_5'
          : isTwoStroke && (dispL > 1.25 || (dispL > 0.85 && preset.redlineRpm < 9000))
          ? 'manual_6'
          : isTwoStroke
          ? 'moto_6'
          : preset.id === 'v10-30-f1' || preset.id === 'v12-35-f1'
          ? 'seq_7_f1'
          : preset.id === 'i4-1000-superbike' || preset.id === 'v2-90-ltwin'
          ? 'moto_6'
          : preset.id === 'v8-flatplane' || preset.id === 'v10-supercar' || preset.id === 'v12-exotic' || preset.id === 'v6-tt' || preset.id === 'v8-40-biturbo' || preset.id === 'w16-80-quad'
          ? 'dct_7'
          : preset.id === 'wankel-26b'
          ? 'seq_6'
          : isDiesel || preset.id === 'w12-60-tt'
          ? 'auto_8'
          : 'manual_6',
      finalDrive: isRadial || preset.id === 'r6-truck-diesel' || (isDiesel && dispL >= 9.0) ? 'fd_drag' : 'fd_stock',
      clutch: isHeavy ? 'cl_twin' : (isTurbo || canSuper) ? 'cl_sport' : 'cl_stock'
    };
  };

  EngineSim.getEngineFamily = function (preset, parts) {
    if ((parts && parts.fuelType === 'diesel_std') || preset.fuelType === 'diesel') return 'diesel';
    if (preset.isTwoStroke) return 'twostroke';
    if (preset.type === 'rotary') return 'rotary';
    return 'gasoline';
  };

  /**
   * Returns a granular real-world engine profile used to tailor EVERY category
   * (especially carburetors, injectors, fuel pumps, and fuels) to the exact engine.
   */
  EngineSim.getEngineProfile = function (preset, parts) {
    const family = EngineSim.getEngineFamily(preset, parts);
    const dispL = EngineSim.getPresetDisplacementLiters
      ? EngineSim.getPresetDisplacementLiters(preset)
      : (Math.PI * Math.pow((preset.boreMm || 86) / 2, 2) * (preset.strokeMm || 86) * (preset.cylinders || 4)) / 1e6;
    if (family === 'twostroke') {
      if (
        preset.id === '2t-50-moped' ||
        preset.id === 'simson-s51-m541' ||
        preset.id === 'simson-schwalbe-kr51' ||
        (preset.cylinders === 1 && dispL <= 0.075)
      ) {
        return 'twostroke_moped';
      }
      if (preset.id === '2t-125-kart') return 'twostroke_kart';
      if (preset.cylinders >= 3) return 'twostroke_triple';
      return 'twostroke_mx';
    }
    if (family === 'rotary') return 'rotary';
    if (family === 'diesel') {
      return preset.peakTorqueNm >= 1000 || preset.cylinders >= 8 || dispL >= 9.0 || preset.id === 'r6-truck-diesel'
        ? 'diesel_heavy'
        : 'diesel_auto';
    }
    if (preset.type === 'radial') return 'radial_prop';
    if (!preset.isTwoStroke && (preset.cylinders === 1 || (preset.cylinders <= 2 && dispL <= 0.65))) return 'moto_4t';
    if (preset.cylinders >= 8) return 'auto_v8_plus';
    if (preset.cylinders === 6) return 'auto_six';
    return 'auto_compact';
  };

  /**
   * Returns true if an individual part option is realistically compatible with this engine.
   */
  EngineSim.isOptionCompatible = function (slotId, opt, preset, parts) {
    if (!opt || !opt.profiles || opt.profiles.length === 0) return true;
    const profile = EngineSim.getEngineProfile(preset, parts);
    if (opt.profiles.includes(profile)) return true;
    if (
      preset &&
      (preset.id === 'i4-1000-superbike' || preset.id === 'v2-90-ltwin') &&
      ['moto_5', 'moto_6', 'muf_akra', 'moto_airbox'].includes(opt.id)
    ) {
      return true;
    }
    return false;
  };

  /**
   * Returns true if a hardware slot is physically valid for the current engine architecture.
   * E.g. no camshafts/valvetrains/oil sump on 2-stroke, no valves/cams on Wankel,
   * no spark plugs/carburetor/VTEC on Diesel, and exclusive special slots per engine family.
   */
  EngineSim.isSlotCompatible = function (slotId, preset, parts) {
    const family = EngineSim.getEngineFamily(preset, parts);
    const isCarb = Boolean(parts && parts.carbSystem && parts.carbSystem !== 'efi');

    const profile = EngineSim.getEngineProfile(preset, parts);

    if (family === 'twostroke') {
      if ([
        'superCharger',
        'carbSystem', 'injectors', 'fuelPump', 'fuelRegulator',
        'throttleBody', 'intakeManifold',
        'headValvetrain', 'vvlSystem', 'camshaft', 'valvesprings', 'oilSystem',
        'header', 'downpipe', 'midpipe', 'muffler',
        'rotaryPorting', 'rotarySeals', 'dieselPump'
      ].includes(slotId)) {
        return false;
      }
      return true;
    }

    if (profile === 'moto_4t') {
      if ([
        'superCharger', 'throttleBody', 'intakeManifold', 'downpipe', 'midpipe',
        'twoStrokeCarb', 'twoStrokePorting', 'twoStrokeReeds', 'twoStrokePipe', 'twoStrokeSilencer',
        'rotaryPorting', 'rotarySeals', 'dieselPump'
      ].includes(slotId)) {
        return false;
      }
      return slotId === 'injectors' || slotId === 'fuelRegulator' ? !isCarb : true;
    }

    if (profile === 'radial_prop') {
      if ([
        'throttleBody', 'intakeManifold', 'downpipe', 'midpipe', 'muffler', 'nitrous', 'vvlSystem',
        'twoStrokeCarb', 'twoStrokePorting', 'twoStrokeReeds', 'twoStrokePipe', 'twoStrokeSilencer',
        'rotaryPorting', 'rotarySeals', 'dieselPump'
      ].includes(slotId)) {
        return false;
      }
      return slotId === 'injectors' || slotId === 'fuelRegulator' ? !isCarb : true;
    }

    if (slotId === 'injectors' || slotId === 'fuelRegulator') {
      return !isCarb;
    }

    if (family === 'rotary') {
      if (['headValvetrain', 'vvlSystem', 'camshaft', 'valvesprings', 'twoStrokeCarb', 'twoStrokePorting', 'twoStrokeReeds', 'twoStrokePipe', 'twoStrokeSilencer', 'dieselPump'].includes(slotId)) {
        return false;
      }
      return true;
    }

    if (family === 'diesel') {
      if (['superCharger', 'throttleBody', 'carbSystem', 'twoStrokeCarb', 'ignitionSystem', 'vvlSystem', 'twoStrokePorting', 'twoStrokeReeds', 'twoStrokePipe', 'twoStrokeSilencer', 'rotaryPorting', 'rotarySeals'].includes(slotId)) {
        return false;
      }
      return true;
    }

    // 4-stroke gasoline
    if (['twoStrokeCarb', 'twoStrokePorting', 'twoStrokeReeds', 'twoStrokePipe', 'twoStrokeSilencer', 'rotaryPorting', 'rotarySeals', 'dieselPump'].includes(slotId)) {
      return false;
    }
    return true;
  };

  EngineSim.getAuxKindForFamily = function (family) {
    if (family === 'diesel') return 'rail';
    if (family === 'twostroke') return 'pv';
    if (family === 'rotary') return 'omp';
    return 'vvt';
  };

  /**
   * Builds a default 8x8 ECU calibration tailored to the exact engine preset
   * (Diesel, Two-Stroke, Rotary, Naturally Aspirated, or Boosted Gasoline).
   */
  EngineSim.createDefaultEcu = function (preset) {
    const redline = preset.redlineRpm;
    const family = EngineSim.getEngineFamily(preset);
    const auxKind = EngineSim.getAuxKindForFamily(family);
    const isDiesel = family === 'diesel';
    const minCol = Math.min(800, Math.round(preset.idleRpm / 100) * 100);
    const rpmCols = [];
    for (let c = 0; c < 8; c++) {
      rpmCols.push(Math.round((minCol + ((redline - minCol) * c) / 7) / 100) * 100);
    }
    const loadRowsKpa = [30, 55, 80, 100, 135, 175, 220, 270];
    const throttleRowsPct = [15, 28, 40, 55, 70, 82, 92, 100];
    const pedalRowsPct = [10, 20, 35, 50, 65, 80, 90, 100];

    const afrMap = [];
    const ignMap = [];
    const boostMap = [];
    const auxMap = [];
    const pedalMap = [];

    const maxRailBar =
      preset.id === 'r6-truck-diesel' || preset.id === 'v8-diesel-hd' ? 1850 : 2100;
    const pedalCurveExp =
      preset.id === 'r6-truck-diesel'
        ? 1.1
        : family === 'twostroke' || redline >= 8500
        ? 0.86
        : 0.94;

    for (let r = 0; r < 8; r++) {
      const kpa = loadRowsKpa[r];
      const afrRow = [];
      const ignRow = [];
      const boostRow = [];
      const auxRow = [];
      const pedalRow = [];
      const boostFrac = Math.max(0, (kpa - 100) / 170);
      const loadFrac = r / 7;
      const pedalInFrac = pedalRowsPct[r] / 100;

      for (let c = 0; c < 8; c++) {
        const rpmFrac = c / 7;

        // 1. Target AFR Map
        let afr = 14.7;
        if (family === 'diesel') {
          afr = 27.5 - loadFrac * 9.8 - rpmFrac * 1.4;
          afr = Math.max(15.2, Math.min(28.0, afr));
        } else if (family === 'twostroke') {
          afr = 13.4 - loadFrac * 1.1 - rpmFrac * 0.35;
          afr = Math.max(11.4, Math.min(14.5, afr));
        } else if (family === 'rotary') {
          afr = kpa >= 100 ? 12.1 - boostFrac * 1.2 - rpmFrac * 0.3 : 13.8 - loadFrac * 0.8;
          afr = Math.max(10.6, Math.min(14.6, afr));
        } else {
          if (kpa >= 100) afr = 13.0 - boostFrac * 1.9 - rpmFrac * 0.4;
          else if (kpa <= 40) afr = 15.1;
          afr = Math.max(10.5, Math.min(16.0, afr));
        }
        afrRow.push(Number(afr.toFixed(1)));

        // 2. Ignition Timing (Gas/2T/Rotary) or Start of Injection (SOI for Diesel)
        let ign;
        if (family === 'diesel') {
          ign = 4 + rpmFrac * 13 + loadFrac * 4.5;
        } else if (family === 'twostroke') {
          const midBell = Math.sin(Math.min(1, rpmFrac * 1.15) * Math.PI);
          ign = 13 + midBell * 14 - Math.max(0, kpa - 90) * 0.04;
        } else if (family === 'rotary') {
          ign = 11 + rpmFrac * 15 - Math.max(0, kpa - 85) * 0.08;
        } else {
          const highRevBonus = redline >= 8500 ? rpmFrac * 4 : 0;
          ign = 14 + rpmFrac * 18 + highRevBonus - Math.max(0, kpa - 80) * 0.085;
          if (kpa <= 55) ign += 6;
        }
        ignRow.push(Math.round(Math.max(-5, Math.min(44, ign))));

        // 3. Target Boost Map (bar) across Throttle% x RPM
        const thrFrac = r / 7;
        const baseBoost = preset.maxBoostBar || 0;
        const targetB =
          baseBoost *
          Math.pow(thrFrac, 1.15) *
          (0.45 + 0.55 * Math.sin(Math.min(1, rpmFrac * 1.3) * (Math.PI / 2)));
        boostRow.push(Number(targetB.toFixed(2)));

        // 4. Engine-Specific Aux Map (Rail bar | Power-Valve % | OMP % | VVT °KW)
        let auxVal = 0;
        if (auxKind === 'rail') {
          auxVal = Math.round(380 + (maxRailBar - 380) * (0.35 * rpmFrac + 0.65 * Math.pow(loadFrac, 0.85)));
        } else if (auxKind === 'pv') {
          const pvRamp = Math.max(0, Math.min(1, (rpmFrac - 0.36) / 0.34));
          auxVal = Math.round((pvRamp * 0.82 + loadFrac * pvRamp * 0.18) * 100);
        } else if (auxKind === 'omp') {
          auxVal = Math.round(24 + 52 * loadFrac + 24 * rpmFrac);
        } else {
          const midBell = Math.sin(Math.min(1, Math.max(0, (rpmFrac - 0.1) / 0.82)) * Math.PI);
          auxVal = Math.round(midBell * (18 + 14 * Math.min(1, loadFrac * 1.2)));
        }
        auxRow.push(auxVal);

        // 5. E-Gas Pedal Map (Pedal% x RPM -> Requested Throttle %)
        const rpmUrgency = 0.94 + 0.08 * rpmFrac;
        const outPct = Math.round(Math.min(100, Math.max(4, Math.pow(pedalInFrac, pedalCurveExp) * 100 * rpmUrgency)));
        pedalRow.push(outPct);
      }
      afrMap.push(afrRow);
      ignMap.push(ignRow);
      boostMap.push(boostRow);
      auxMap.push(auxRow);
      pedalMap.push(pedalRow);
    }

    const defParts = EngineSim.getDefaultPartsForPreset ? EngineSim.getDefaultPartsForPreset(preset) : null;
    const defCarbSlot = family === 'twostroke' ? 'twoStrokeCarb' : 'carbSystem';
    const defCarbOpt =
      defParts && EngineSim.findPartOption ? EngineSim.findPartOption(defCarbSlot, defParts[defCarbSlot]) : null;
    const hasDefCarb = Boolean(defCarbOpt && defCarbOpt.isCarb);
    return {
      engineFamily: family,
      auxKind,
      rpmCols,
      loadRowsKpa,
      throttleRowsPct,
      pedalRowsPct,
      afrMap,
      ignMap,
      boostMap,
      auxMap,
      pedalMap,
      boostByGear: [0.75, 0.85, 0.95, 1.0, 1.0, 1.0],
      idleRpm: preset.idleRpm,
      revLimiterRpm: preset.redlineRpm,
      revLimiterType:
        isDiesel || family === 'twostroke' || preset.id === 'single-450' || preset.type === 'radial'
          ? 'soft'
          : 'hard',
      launchControl: {
        enabled: !isDiesel,
        activeHold: false,
        rpm: Math.min(preset.redlineRpm - 500, Math.max(1400, Math.round((preset.redlineRpm * 0.54) / 100) * 100)),
        retardDeg: -12,
        boostTargetBar: Math.max(0.4, (preset.maxBoostBar || 0.8) * 0.75)
      },
      antilag: {
        mode: 'off',
        retardDeg: -16
      },
      overrun: {
        enabled: false,
        crackleIntensity: isDiesel ? 0 : preset.soundProfile.crackleIntensity,
        minRpm: preset.idleRpm + 1000,
        timingDeg: family === 'rotary' ? -14 : -10
      },
      diesel: {
        rollingCoal: false,
        smokeIntensity: 0.0,
        popcornLimiter: false,
        lowEndFueling: 0.25
      },
      twostroke: {
        premixRatio: 40,
        oilSmokeIntensity: 0.36,
        powerValveEnabled: true
      },
      rotary: {
        portStyle: preset.id === 'wankel-26b' ? 'bridge' : preset.type === 'rotary' ? 'street' : 'stock'
      },
      carb: {
        mainJet: hasDefCarb && defCarbOpt.mainJet ? defCarbOpt.mainJet : family === 'twostroke' ? 112 : 138,
        pilotJet: hasDefCarb && defCarbOpt.pilotJet ? defCarbOpt.pilotJet : family === 'twostroke' ? 42 : 45,
        needleClip: 3, // 1 (lean) .. 5 (rich)
        mixtureTurns: 1.5, // 0.5 .. 3.5 turns out
        accelPumpPct: family === 'twostroke' ? 0 : preset.id === 'single-450' ? 65 : 48, // 2T slide carbs rarely have accel pumps
        venturiMm: hasDefCarb && defCarbOpt.venturiMm ? defCarbOpt.venturiMm : family === 'twostroke' ? 24 : 38, // 10 .. 50 mm
        floatLevelMm: 0.0, // -3.0 .. +3.0 mm
        chokePct: 0, // 0 .. 100 %
        mechAdvanceDeg: 14 // 4 .. 24 deg distributor static base
      },
      calibrationGain: 1.0,
      overboostAllow: 0.0,
      flatFootShift: !isDiesel
    };
  };

  /**
   * Returns engine-appropriate ECU calibration presets for dropdown selection.
   */
  EngineSim.getEcuPresetsForEngine = function (preset, hw, parts) {
    const family = EngineSim.getEngineFamily(preset, parts);
    const hasBoost = hw && (hw.hasTurbo || hw.hasSuper);
    const hasTurbo = hw && hw.hasTurbo;

    if (family === 'diesel') {
      return [
        { id: 'stock', label: 'Basis-Map (Serie / Euro 6)' },
        { id: 'eco_tow', label: 'Eco & Zugkraft-Map (Drehmoment)' },
        { id: 'stage1', label: 'Stage 1 – Diesel Software-Tune' },
        { id: 'stage2', label: 'Stage 2 – Downpipe & DPF-Off Sport' },
        { id: 'stage3', label: 'Stage 3 – Upgrade-Turbo & High-Rail' },
        { id: 'stage4', label: 'Stage 4 – Big-Turbo Competition (Max-Fuel)' },
        { id: 'popcorn', label: 'Popcorn Hardcut-Limiter Map (Sound)' },
        { id: 'rolling_coal', label: 'Rolling Coal / Smoke Switch (Max. Ruß 100%)' },
        { id: 'pulling', label: 'Tractor Pulling / Drag-Diesel (Extreme)' }
      ];
    }

    if (family === 'twostroke') {
      return [
        { id: 'stock', label: 'Basis-Map (Serie / 1:40 Sicher)' },
        { id: 'enduro', label: 'Enduro Drehmoment-Map (Frühes PV)' },
        { id: 'stage1', label: 'Stage 1 – Entdrosselt & Sport-Reso' },
        { id: 'stage2', label: 'Stage 2 – Renn-Birne & Reso-Kick' },
        { id: 'stage3', label: 'Stage 3 – Werksmotor & Scharfe Zeiten' },
        { id: 'stage4', label: 'Stage 4 – GP Factory Over-Rev Race' },
        { id: 'mx_race', label: 'MX / Kart Reso-Race-Map (Scharf)' },
        { id: 'overrev', label: 'GP Over-Rev Map (Top-Drehzahl)' },
        { id: 'oil_smoke', label: 'Einfahr-Map 1:25 (Dichter 2T-Nebel)' }
      ];
    }

    if (family === 'rotary') {
      const list = [
        { id: 'stock', label: 'Basis-Map (Serie / Apex-Schutz)' },
        { id: 'stage1', label: 'Stage 1 – Sport-Map & OMP+' },
        { id: 'stage2', label: 'Stage 2 – Street-Port & Flammen' },
        { id: 'stage3', label: 'Stage 3 – Half-Bridge Track & Boost' },
        { id: 'stage4', label: 'Stage 4 – Full Bridgeport Race (Max-Feuer)' },
        { id: 'e85', label: 'E85 / Premix Race-Map (105+ ROZ)' },
        { id: 'pops', label: 'Max. Schubknallen & Flammen' }
      ];
      if (hasTurbo) list.push({ id: 'als_rally', label: 'Rallye Anti-Lag (ALS Turbo)' });
      return list;
    }

    // Gasoline 4-stroke
    const list = [
      { id: 'stock', label: 'Basis-Map (Serie / Lambda 1.0)' },
      { id: 'eco', label: 'Eco / Mager-Cruise-Map' },
      { id: 'stage1', label: 'Stage 1 – Software-Optimierung' },
      { id: 'stage2', label: hasBoost ? 'Stage 2 – Downpipe & LLK-Tune' : 'Stage 2 – Fächerkrümmer & Intake' },
      { id: 'stage3', label: hasBoost ? 'Stage 3 – Upgrade-Lader & High-Flow' : 'Stage 3 – Scharfe Nocken & ITB Race' },
      { id: 'stage4', label: hasBoost ? 'Stage 4 – Full Built / Big-Boost Race' : 'Stage 4 – Pro Race-Sauger (Max-RPM)' },
      { id: 'stage4_e85', label: 'Stage 4+ E85 FlexFuel Max-Power (105+ ROZ)' },
      { id: 'e85', label: 'E85 Street-Map (105+ ROZ)' },
      { id: 'pops', label: hasTurbo ? 'Pops & Bangs + ALS Street-Map' : 'Pops & Bangs / Flames Street-Map' }
    ];
    if (hasTurbo) {
      list.push({ id: 'als_rally', label: 'Rallye Anti-Lag (ALS) & Flat-Foot' });
    }
    list.push({ id: 'valet', label: 'Valet / Transport-Map (Gedrosselt 4000)' });
    return list;
  };
})(window);
