(function (global) {
  'use strict';

  const EngineSim = (global.EngineSim = global.EngineSim || {});

  class WorkshopECUController {
    constructor(physics, callbacks) {
      this.physics = physics;
      this.callbacks = callbacks || {};
      this.activeCategory = 'turbo';
      this.workshopSearch = '';
      this.workshopTier = 'all';
      this.activeMapTab = 'afr'; // 'afr' | 'ign' | 'boost' | 'aux' | 'pedal'
      this.selectedCell = { r: 4, c: 4 };
      this.selectedCells = new Set(['4,4']);
      this._isDraggingCells = false;
      this._dragAnchor = null;
      this._lastPresetId = null;
      this._lastEcuRef = null;
      this.ecuSelectAllBtn = document.getElementById('ecuSelectAllBtn');

      this._bindElements();
      this._bindEvents();
      this.renderAll();
    }

    _bindElements() {
      this.catTabsEl = document.getElementById('workshopCatTabs');
      this.workshopCountBadge = document.getElementById('workshopCountBadge');
      this.workshopSearchInput = document.getElementById('workshopSearchInput');
      this.workshopTierFilter = document.getElementById('workshopTierFilter');
      this.workshopSlotJumps = document.getElementById('workshopSlotJumps');
      this.slotsEl = document.getElementById('workshopSlots');
      this.healthEl = document.getElementById('workshopHealth');

      this.ecuMapTabs = document.getElementById('ecuMapTabs');
      this.ecuTabAfr = document.getElementById('ecuTabAfr');
      this.ecuTabIgn = document.getElementById('ecuTabIgn');
      this.ecuTabBoost = document.getElementById('ecuTabBoost');
      this.ecuTabAux = document.getElementById('ecuTabAux');
      this.ecuTabPedal = document.getElementById('ecuTabPedal');
      this.ecuTableEl = document.getElementById('ecuHeatmapTable');
      this.ecuCellLabel = document.getElementById('ecuCellLabel');
      this.ecuCellInput = document.getElementById('ecuCellInput');
      this.ecuCellDec = document.getElementById('ecuCellDec');
      this.ecuCellInc = document.getElementById('ecuCellInc');
      this.ecuRowInc = document.getElementById('ecuRowInc');
      this.ecuRowDec = document.getElementById('ecuRowDec');
      this.ecuSmoothBtn = document.getElementById('ecuSmoothBtn');
      this.ecuPresetSelect = document.getElementById('ecuPresetSelect');
      this.ecuApplyPresetBtn = document.getElementById('ecuApplyPresetBtn');
      this.ecuExportBtn = document.getElementById('ecuExportBtn');
      this.ecuImportInput = document.getElementById('ecuImportInput');

      // Strategy controls
      this.ecuIdleRpm = document.getElementById('ecuIdleRpm');
      this.ecuIdleRpmVal = document.getElementById('ecuIdleRpmVal');
      this.ecuRevLimit = document.getElementById('ecuRevLimit');
      this.ecuRevLimitVal = document.getElementById('ecuRevLimitVal');
      this.ecuLimiterMode = document.getElementById('ecuLimiterMode');
      this.ecuFlatFoot = document.getElementById('ecuFlatFoot');

      this.ecuLaunchToggle = document.getElementById('ecuLaunchToggle');
      this.ecuLaunchRpm = document.getElementById('ecuLaunchRpm');
      this.ecuLaunchRpmVal = document.getElementById('ecuLaunchRpmVal');
      this.ecuLaunchRetard = document.getElementById('ecuLaunchRetard');
      this.ecuLaunchRetardVal = document.getElementById('ecuLaunchRetardVal');
      this.ecuLaunchBoost = document.getElementById('ecuLaunchBoost');
      this.ecuLaunchBoostVal = document.getElementById('ecuLaunchBoostVal');

      this.ecuAlsMode = document.getElementById('ecuAlsMode');
      this.ecuAlsRetard = document.getElementById('ecuAlsRetard');
      this.ecuAlsRetardVal = document.getElementById('ecuAlsRetardVal');

      this.ecuOverrunToggle = document.getElementById('ecuOverrunToggle');
      this.ecuOverrunCrackle = document.getElementById('ecuOverrunCrackle');
      this.ecuOverrunCrackleVal = document.getElementById('ecuOverrunCrackleVal');
      this.ecuOverrunTiming = document.getElementById('ecuOverrunTiming');
      this.ecuOverrunTimingVal = document.getElementById('ecuOverrunTimingVal');

      this.boostByGearWrap = document.getElementById('boostByGearGrid');

      // Engine-specific strategy controls
      this.ecuDieselPanel = document.getElementById('ecuDieselPanel');
      this.ecuRollingCoalToggle = document.getElementById('ecuRollingCoalToggle');
      this.ecuSmokeIntensity = document.getElementById('ecuSmokeIntensity');
      this.ecuSmokeIntensityVal = document.getElementById('ecuSmokeIntensityVal');
      this.ecuLowEndFuel = document.getElementById('ecuLowEndFuel');
      this.ecuLowEndFuelVal = document.getElementById('ecuLowEndFuelVal');
      this.ecuPopcornToggle = document.getElementById('ecuPopcornToggle');

      this.ecuTwoStrokePanel = document.getElementById('ecuTwoStrokePanel');
      this.ecuPowerValveToggle = document.getElementById('ecuPowerValveToggle');
      this.ecuTwoStrokeSmoke = document.getElementById('ecuTwoStrokeSmoke');
      this.ecuTwoStrokeSmokeVal = document.getElementById('ecuTwoStrokeSmokeVal');

      this.ecuRotaryPanel = document.getElementById('ecuRotaryPanel');
      this.ecuRotaryPort = document.getElementById('ecuRotaryPort');

      // Carburetor controls
      this.ecuCarbSwitch = document.getElementById('ecuCarbSwitch');
      this.ecuCarbPanel = document.getElementById('ecuCarbPanel');
      this.carbStatusBadge = document.getElementById('carbStatusBadge');
      this.carbPresetSelect = document.getElementById('carbPresetSelect');
      this.carbMainJet = document.getElementById('carbMainJet');
      this.carbMainJetVal = document.getElementById('carbMainJetVal');
      this.carbPilotJet = document.getElementById('carbPilotJet');
      this.carbPilotJetVal = document.getElementById('carbPilotJetVal');
      this.carbNeedle = document.getElementById('carbNeedle');
      this.carbNeedleVal = document.getElementById('carbNeedleVal');
      this.carbMixture = document.getElementById('carbMixture');
      this.carbMixtureVal = document.getElementById('carbMixtureVal');
      this.carbAccelPump = document.getElementById('carbAccelPump');
      this.carbAccelPumpVal = document.getElementById('carbAccelPumpVal');
      this.carbVenturi = document.getElementById('carbVenturi');
      this.carbVenturiVal = document.getElementById('carbVenturiVal');
      this.carbFloat = document.getElementById('carbFloat');
      this.carbFloatVal = document.getElementById('carbFloatVal');
      this.carbChoke = document.getElementById('carbChoke');
      this.carbChokeVal = document.getElementById('carbChokeVal');
      this.carbTiming = document.getElementById('carbTiming');
      this.carbTimingVal = document.getElementById('carbTimingVal');

      this.ecuLaunchCard = document.getElementById('ecuLaunchCard');
      this.ecuAlsOverrunCard = document.getElementById('ecuAlsOverrunCard');

      // Live ECU telemetry bar
      this.ecuLiveRpm = document.getElementById('ecuLiveRpm');
      this.ecuLiveMap = document.getElementById('ecuLiveMap');
      this.ecuLiveIgnLabel = document.getElementById('ecuLiveIgnLabel');
      this.ecuLiveIgn = document.getElementById('ecuLiveIgn');
      this.ecuLiveAfr = document.getElementById('ecuLiveAfr');
      this.ecuLiveAuxLabel = document.getElementById('ecuLiveAuxLabel');
      this.ecuLiveAux = document.getElementById('ecuLiveAux');
      this.ecuLiveEgt = document.getElementById('ecuLiveEgt');
      this.ecuGrid = document.getElementById('ecuGrid');
      this.ecuMapPanel = document.getElementById('ecuMapPanel');
      this.ecuLiveIdcLabel = document.getElementById('ecuLiveIdcLabel');
      this.ecuLiveIdc = document.getElementById('ecuLiveIdc');
      this.ecuLiveIat = document.getElementById('ecuLiveIat');
      this.ecuLiveKnock = document.getElementById('ecuLiveKnock');
    }

    _bindEvents() {
      this.ecuMapTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-map]');
        if (!btn) return;
        this.activeMapTab = btn.dataset.map;
        this.renderEcuTable();
      });

      this.ecuCellDec.addEventListener('click', () => this._nudgeSelectedCell(-1));
      this.ecuCellInc.addEventListener('click', () => this._nudgeSelectedCell(1));
      this.ecuRowDec.addEventListener('click', () => this._nudgeRow(-1));
      this.ecuRowInc.addEventListener('click', () => this._nudgeRow(1));
      this.ecuSmoothBtn.addEventListener('click', () => this._smoothCurrentMap());
      if (this.ecuSelectAllBtn) {
        this.ecuSelectAllBtn.addEventListener('click', () => this._selectAllCells());
      }
      window.addEventListener('pointerup', () => {
        this._isDraggingCells = false;
      });
      window.addEventListener('pointercancel', () => {
        this._isDraggingCells = false;
      });

      this.ecuCellInput.addEventListener('change', () => {
        const raw = this.ecuCellInput.value.trim();
        if (raw === '') return;
        const val = Number(raw);
        if (!Number.isFinite(val)) return;
        const map = this._getCurrentMap();
        const clamped = this._clampMapValue(val);
        this.selectedCells.forEach((key) => {
          const [r, c] = key.split(',').map(Number);
          map[r][c] = clamped;
        });
        this._syncBoostTuningFromMap();
        this.renderEcuTable();
      });

      this.ecuApplyPresetBtn.addEventListener('click', () => {
        if (!confirm('Aktuelle ECU-Kennfelder und Strategien mit der gewählten Map überschreiben?')) return;
        this._applyEcuMacroPreset(this.ecuPresetSelect.value);
      });

      this.ecuExportBtn.addEventListener('click', () => {
        const data = {
          presetId: this.physics.preset.id,
          parts: this.physics.parts,
          ecu: this.physics.ecu
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ecu-setup-${this.physics.preset.id}.json`;
        a.click();
        URL.revokeObjectURL(url);
      });

      this.ecuImportInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Ungültige JSON-Struktur');
          }
          const hasEcuObj = Boolean(parsed.ecu && typeof parsed.ecu === 'object' && !Array.isArray(parsed.ecu));
          const hasPartsObj = Boolean(parsed.parts && typeof parsed.parts === 'object' && !Array.isArray(parsed.parts));
          if (!hasEcuObj && !hasPartsObj) {
            throw new Error('Datei enthält weder ECU-Daten noch Teile-Konfiguration.');
          }
          if (parsed.presetId && parsed.presetId !== this.physics.preset.id) {
            const proceed = confirm(
              `Warnung: Diese ECU-Datei stammt von "${parsed.presetId}", aktiv ist aber "${this.physics.preset.id}". Trotzdem importieren?`
            );
            if (!proceed) return;
          }
          const isValid8x8 = (m) =>
            Array.isArray(m) &&
            m.length === 8 &&
            m.every((row) => Array.isArray(row) && row.length === 8 && row.every((v) => typeof v === 'number' && Number.isFinite(v)));
          const isValidNumArray = (a, expectedLen) =>
            Array.isArray(a) && a.length === expectedLen && a.every((v) => typeof v === 'number' && Number.isFinite(v));
          const clampNum = (v, min, max) => Math.max(min, Math.min(max, v));
          let nextEcu = null;
          if (parsed.ecu && typeof parsed.ecu === 'object' && !Array.isArray(parsed.ecu)) {
            const refEcu = this.physics.ecu;
            nextEcu = JSON.parse(JSON.stringify(refEcu));
            const crossFamily = Boolean(parsed.ecu.engineFamily && parsed.ecu.engineFamily !== refEcu.engineFamily);
            const crossAux = Boolean(parsed.ecu.auxKind && parsed.ecu.auxKind !== refEcu.auxKind);
            for (const mapKey of ['afrMap', 'ignMap', 'boostMap', 'auxMap', 'pedalMap']) {
              if (parsed.ecu[mapKey] !== undefined && !isValid8x8(parsed.ecu[mapKey])) {
                throw new Error(`Kennfeld "${mapKey}" ist ungültig (erwartet 8×8 Zahlen).`);
              }
            }
            // Validate every imported key strictly against the live ECU schema (fixes #16, #136 & #154!)
            for (const [k, v] of Object.entries(parsed.ecu)) {
              // Never overwrite architecture identifiers from foreign ECU files
              if (k === 'auxKind' || k === 'engineFamily') continue;
              // Skip cross-family maps whose units/semantics differ between engine families
              if (crossFamily && (k === 'auxMap' || k === 'afrMap')) continue;
              if (crossAux && k === 'auxMap') continue;
              if (k === 'idleRpm') {
                if (typeof v !== 'number' || !Number.isFinite(v)) {
                  throw new Error('Feld "idleRpm" muss eine endliche Zahl sein.');
                }
                nextEcu.idleRpm = Math.round(v);
                continue;
              }
              if (!(k in refEcu)) continue; // Ignore unknown keys safely
              const refVal = refEcu[k];
              if (['afrMap', 'ignMap', 'boostMap', 'auxMap', 'pedalMap'].includes(k)) {
                nextEcu[k] = v.map((row) => row.map((cell) => Number(cell)));
              } else if (Array.isArray(refVal)) {
                if (k === 'boostByGear') {
                  if (!Array.isArray(v) || v.length < 1 || v.length > 12 || !v.every((n) => typeof n === 'number' && Number.isFinite(n))) {
                    throw new Error('Liste "boostByGear" ist ungültig (erwartet 1–12 endliche Zahlen).');
                  }
                  nextEcu[k] = v.slice();
                } else {
                  if (!isValidNumArray(v, refVal.length)) {
                    throw new Error(`Achse/Liste "${k}" ist ungültig (erwartet ${refVal.length} endliche Zahlen).`);
                  }
                  nextEcu[k] = v.slice();
                }
              } else if (refVal !== null && typeof refVal === 'object') {
                if (v === null || typeof v !== 'object' || Array.isArray(v)) {
                  throw new Error(`Ungültiges Steuergerät-Objekt "${k}" im Import.`);
                }
                const mergedSub = Object.assign({}, refVal);
                for (const [sk, sv] of Object.entries(v)) {
                  if (!(sk in refVal)) continue;
                  const sRef = refVal[sk];
                  if (typeof sRef === 'number') {
                    if (typeof sv !== 'number' || !Number.isFinite(sv)) {
                      throw new Error(`Feld "${k}.${sk}" muss eine endliche Zahl sein.`);
                    }
                    mergedSub[sk] = sv;
                  } else if (typeof sRef === 'boolean') {
                    if (typeof sv !== 'boolean') {
                      throw new Error(`Feld "${k}.${sk}" muss true/false sein.`);
                    }
                    mergedSub[sk] = sv;
                  } else if (typeof sRef === 'string') {
                    if (typeof sv !== 'string') {
                      throw new Error(`Feld "${k}.${sk}" muss ein Text sein.`);
                    }
                    mergedSub[sk] = sv;
                  }
                }
                nextEcu[k] = mergedSub;
              } else if (typeof refVal === 'number') {
                if (typeof v !== 'number' || !Number.isFinite(v)) {
                  throw new Error(`Feld "${k}" muss eine endliche Zahl sein.`);
                }
                nextEcu[k] = v;
              } else if (typeof refVal === 'boolean') {
                if (typeof v !== 'boolean') {
                  throw new Error(`Feld "${k}" muss true/false sein.`);
                }
                nextEcu[k] = v;
              } else if (typeof refVal === 'string') {
                if (typeof v !== 'string') {
                  throw new Error(`Feld "${k}" muss ein Text sein.`);
                }
                nextEcu[k] = v;
              }
            }

            // Preserve architecture identifiers & strictly clamp all imported numeric/enum values
            nextEcu.auxKind = refEcu.auxKind;
            nextEcu.engineFamily = refEcu.engineFamily;
            const maxRevAllowed = Math.max(20000, (this.physics.preset.maxRpm || 8000) + 2000);
            nextEcu.revLimiterRpm = Math.round(clampNum(nextEcu.revLimiterRpm, 1200, maxRevAllowed));
            const rawIdle = Number.isFinite(nextEcu.idleRpm) ? nextEcu.idleRpm : this.physics.preset.idleRpm;
            nextEcu.idleRpm = Math.round(clampNum(rawIdle, 400, Math.max(400, nextEcu.revLimiterRpm - 300)));
            nextEcu.revLimiterType = ['soft', 'hard', 'fuel'].includes(nextEcu.revLimiterType)
              ? nextEcu.revLimiterType
              : (refEcu.revLimiterType || 'hard');
            nextEcu.calibrationGain = Number(clampNum(nextEcu.calibrationGain, 0.5, 1.48).toFixed(3));
            nextEcu.overboostAllow = Number(clampNum(nextEcu.overboostAllow, 0, 1.0).toFixed(2));
            if (Array.isArray(nextEcu.boostByGear)) {
              nextEcu.boostByGear = nextEcu.boostByGear.map((g) => Number(clampNum(g, 0.3, 1.0).toFixed(2)));
            }
            const ensureAscending = (arr, name) => {
              for (let i = 1; i < arr.length; i++) {
                if (arr[i] <= arr[i - 1]) {
                  throw new Error(`Achse "${name}" muss streng aufsteigend sortiert sein.`);
                }
              }
              return arr;
            };
            if (Array.isArray(nextEcu.rpmCols)) {
              nextEcu.rpmCols = ensureAscending(nextEcu.rpmCols.map((v) => Math.round(clampNum(v, 200, 35000))), 'rpmCols');
            }
            if (Array.isArray(nextEcu.loadRowsKpa)) {
              nextEcu.loadRowsKpa = ensureAscending(nextEcu.loadRowsKpa.map((v) => Math.round(clampNum(v, 10, 600))), 'loadRowsKpa');
            }
            if (Array.isArray(nextEcu.throttleRowsPct)) {
              nextEcu.throttleRowsPct = ensureAscending(nextEcu.throttleRowsPct.map((v) => Math.round(clampNum(v, 0, 100))), 'throttleRowsPct');
            }
            if (Array.isArray(nextEcu.pedalRowsPct)) {
              nextEcu.pedalRowsPct = ensureAscending(nextEcu.pedalRowsPct.map((v) => Math.round(clampNum(v, 0, 100))), 'pedalRowsPct');
            }
            if (nextEcu.launchControl) {
              nextEcu.launchControl.activeHold = false;
              nextEcu.launchControl.rpm = Math.round(
                clampNum(nextEcu.launchControl.rpm, 800, Math.max(800, nextEcu.revLimiterRpm - 300))
              );
              nextEcu.launchControl.retardDeg = Math.round(clampNum(nextEcu.launchControl.retardDeg, -30, 10));
              nextEcu.launchControl.boostTargetBar = Number(clampNum(nextEcu.launchControl.boostTargetBar, 0, 5.0).toFixed(2));
            }
            if (nextEcu.antilag) {
              nextEcu.antilag.mode = ['off', 'street', 'rally'].includes(nextEcu.antilag.mode) ? nextEcu.antilag.mode : 'off';
              nextEcu.antilag.retardDeg = Math.round(clampNum(nextEcu.antilag.retardDeg, -35, 0));
            }
            if (nextEcu.overrun) {
              nextEcu.overrun.crackleIntensity = Number(clampNum(nextEcu.overrun.crackleIntensity, 0, 1.0).toFixed(2));
              nextEcu.overrun.minRpm = Math.round(clampNum(nextEcu.overrun.minRpm, 500, Math.max(500, nextEcu.revLimiterRpm - 200)));
              nextEcu.overrun.timingDeg = Math.round(clampNum(nextEcu.overrun.timingDeg, -30, 10));
            }
            if (nextEcu.diesel) {
              nextEcu.diesel.smokeIntensity = Number(clampNum(nextEcu.diesel.smokeIntensity, 0, 1.0).toFixed(2));
              nextEcu.diesel.lowEndFueling = Number(clampNum(nextEcu.diesel.lowEndFueling, 0, 1.0).toFixed(2));
            }
            if (nextEcu.twostroke) {
              nextEcu.twostroke.premixRatio = Math.round(clampNum(nextEcu.twostroke.premixRatio, 15, 80));
              nextEcu.twostroke.oilSmokeIntensity = Number(clampNum(nextEcu.twostroke.oilSmokeIntensity, 0, 1.0).toFixed(2));
            }
            if (nextEcu.rotary) {
              nextEcu.rotary.portStyle = ['stock', 'street', 'bridge'].includes(nextEcu.rotary.portStyle)
                ? nextEcu.rotary.portStyle
                : 'stock';
            }
            if (nextEcu.carb) {
              nextEcu.carb.mainJet = Math.round(clampNum(nextEcu.carb.mainJet, 30, 500));
              nextEcu.carb.pilotJet = Number(clampNum(nextEcu.carb.pilotJet, 10, 200).toFixed(1));
              nextEcu.carb.needleClip = Math.round(clampNum(nextEcu.carb.needleClip, 1, 5));
              nextEcu.carb.mixtureTurns = Number(clampNum(nextEcu.carb.mixtureTurns, 0.5, 3.5).toFixed(1));
              nextEcu.carb.accelPumpPct = Math.round(clampNum(nextEcu.carb.accelPumpPct, 0, 100));
              nextEcu.carb.venturiMm = Math.round(clampNum(nextEcu.carb.venturiMm, 10, 50));
              nextEcu.carb.floatLevelMm = Number(clampNum(nextEcu.carb.floatLevelMm, -3.0, 3.0).toFixed(1));
              nextEcu.carb.chokePct = Math.round(clampNum(nextEcu.carb.chokePct, 0, 100));
              nextEcu.carb.mechAdvanceDeg = Math.round(clampNum(nextEcu.carb.mechAdvanceDeg, 4, 24));
            }
          }
          let safeParts = null;
          if (hasPartsObj) {
            const p = this.physics.preset;
            safeParts = {};
            const candidateParts = Object.assign({}, this.physics.parts);
            const hasOwn = Object.prototype.hasOwnProperty;
            const slotDefs = new Map();
            for (const cat of EngineSim.PART_CATEGORIES || []) for (const s of cat.slots) slotDefs.set(s.slotId, s);
            // Apply fuel/induction mode slots first so dependent slot compatibility checks see the updated setup
            const entries = Object.entries(parsed.parts).sort(([a], [b]) => {
              const prio = (s) => (s === 'carbSystem' || s === 'twoStrokeCarb' || s === 'turboCharger' || s === 'superCharger' ? 0 : 1);
              return prio(a) - prio(b);
            });
            for (const [slotId, optId] of entries) {
              if (slotId === '__proto__' || slotId === 'constructor' || slotId === 'prototype') continue;
              if (!hasOwn.call(this.physics.parts, slotId) || typeof optId !== 'string') continue;
              const slotDef = slotDefs.get(slotId);
              if (!slotDef) continue;
              const opt = slotDef.options.find((o) => o && o.id === optId);
              if (!opt) continue;
              if (EngineSim.isSlotCompatible && !EngineSim.isSlotCompatible(slotId, p, candidateParts)) continue;
              if (EngineSim.isOptionCompatible && !EngineSim.isOptionCompatible(slotId, opt, p, candidateParts)) continue;
              safeParts[slotId] = optId;
              candidateParts[slotId] = optId;
            }
          }

          if (this.callbacks.onBeforeDestructiveAction) {
            this.callbacks.onBeforeDestructiveAction();
          }

          const prevTransId = this.physics.parts.transmission;
          const prevCarbId = this.physics.parts.carbSystem;
          const prev2tCarbId = this.physics.parts.twoStrokeCarb;
          if (safeParts) {
            const exhaustSlots = ['header', 'downpipe', 'midpipe', 'muffler', 'twoStrokePipe', 'twoStrokeSilencer'];
            if (exhaustSlots.some((s) => Object.prototype.hasOwnProperty.call(safeParts, s))) {
              this.physics._userExhaustOpenness = null;
            }
            if (Object.prototype.hasOwnProperty.call(safeParts, 'fuelType')) {
              this.physics._prevFuelBeforeE85 = null;
            }
            Object.assign(this.physics.parts, safeParts);
          }
          if (nextEcu) {
            this.physics.ecu = nextEcu;
          }
          this.physics.recomputeHardwareStats();
          // Sync carburetor jets/venturi when parts changed carb without importing ecu.carb
          const importedCarbObj = Boolean(hasEcuObj && parsed.ecu.carb && typeof parsed.ecu.carb === 'object');
          if (!importedCarbObj && safeParts && (this.physics.parts.carbSystem !== prevCarbId || this.physics.parts.twoStrokeCarb !== prev2tCarbId)) {
            const cSlot = this.physics.getEngineFamily() === 'twostroke' ? 'twoStrokeCarb' : 'carbSystem';
            const cOpt = EngineSim.findPartOption ? EngineSim.findPartOption(cSlot, this.physics.parts[cSlot]) : null;
            if (cOpt && cOpt.isCarb && this.physics.ecu && this.physics.ecu.carb) {
              this.physics.ecu.carb.venturiMm = cOpt.venturiMm || this.physics.ecu.carb.venturiMm;
              this.physics.ecu.carb.mainJet = cOpt.mainJet || this.physics.ecu.carb.mainJet;
              this.physics.ecu.carb.pilotJet = cOpt.pilotJet || this.physics.ecu.carb.pilotJet;
            }
          }

          // Clamp all 8x8 ECU map cells against active fuel/hardware/aux limits after hardware recompute
          if (nextEcu) {
            const mapTabs = [
              ['afrMap', 'afr'],
              ['ignMap', 'ign'],
              ['boostMap', 'boost'],
              ['auxMap', 'aux'],
              ['pedalMap', 'pedal']
            ];
            for (const [mapKey, tabName] of mapTabs) {
              if (Array.isArray(this.physics.ecu[mapKey])) {
                this.physics.ecu[mapKey] = this.physics.ecu[mapKey].map((row) =>
                  row.map((cell) => this._clampMapValue(cell, tabName))
                );
              }
            }
          }

          // Synchronize physics.tuning, gear & autoShift from imported hardware & ECU
          const hwNow = this.physics.hw;
          const ecuNow = this.physics.ecu;
          if (hwNow && (hwNow.hasTurbo || hwNow.hasSuper)) {
            let mapPeakBoost = 0;
            if (Array.isArray(ecuNow.boostMap)) {
              for (let r = 0; r < ecuNow.boostMap.length; r++) {
                for (let c = 0; c < ecuNow.boostMap[r].length; c++) {
                  const v = Number(ecuNow.boostMap[r][c]);
                  if (Number.isFinite(v) && v > mapPeakBoost) mapPeakBoost = v;
                }
              }
            }
            const hwMaxBoost = Number.isFinite(hwNow.maxBoostBar) ? hwNow.maxBoostBar : (hwNow.hardwareMaxBoostBar || 0);
            const allowCap = hwMaxBoost + (ecuNow.overboostAllow || 0);
            const importedBoostMap = Boolean(hasEcuObj && Array.isArray(parsed.ecu.boostMap));
            if (mapPeakBoost <= 0 && !importedBoostMap && allowCap > 0 && Array.isArray(ecuNow.boostMap)) {
              for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                  const spoolShape = 0.52 + 0.48 * Math.sin(Math.min(1, (c / 7) * 1.35) * (Math.PI / 2));
                  ecuNow.boostMap[r][c] = Number((allowCap * Math.pow(r / 7, 1.1) * spoolShape).toFixed(2));
                }
              }
              mapPeakBoost = allowCap;
            }
            const targetMaxBoost = mapPeakBoost > 0 ? Math.min(allowCap, mapPeakBoost) : allowCap;
            this.physics.tuning.maxBoostBar = Number(Math.max(0, targetMaxBoost).toFixed(2));
          } else {
            this.physics.tuning.maxBoostBar = 0;
          }
          if (Number.isFinite(ecuNow.revLimiterRpm)) {
            this.physics.tuning.redlineRpm = ecuNow.revLimiterRpm;
          }
          if (ecuNow.overrun && Number.isFinite(ecuNow.overrun.crackleIntensity)) {
            this.physics.tuning.crackleIntensity = ecuNow.overrun.crackleIntensity;
          } else if (Number.isFinite(ecuNow.crackleIntensity)) {
            this.physics.tuning.crackleIntensity = ecuNow.crackleIntensity;
          }
          if (typeof ecuNow.revLimiterType === 'string') {
            this.physics.tuning.revLimiterType = ecuNow.revLimiterType === 'soft' ? 'soft' : 'hard';
          }
          const maxG = this.physics.getMaxGear();
          if (this.physics.gear > maxG) this.physics.gear = maxG;
          if (hwNow && hwNow.transmission && this.physics.parts.transmission !== prevTransId) {
            this.physics.autoShift = hwNow.transmission.kind === 'auto' || hwNow.transmission.kind === 'cvt';
          }
          if (this.physics.shiftState) this.physics.shiftState.active = false;

          this.renderAll();
          if (this.callbacks.onHardwareChanged) this.callbacks.onHardwareChanged({ preserveUndo: true });
        } catch (err) {
          alert(`ECU-Import fehlgeschlagen: ${err && err.message ? err.message : 'Ungültige JSON-Datei'}`);
        } finally {
          this.ecuImportInput.value = '';
        }
      });

      // Strategy bindings
      if (this.ecuIdleRpm) {
        this.ecuIdleRpm.addEventListener('input', () => {
          const ecu = this.physics.ecu;
          const idleMax = Math.max(400, ecu.revLimiterRpm - 400);
          const v = Math.max(400, Math.min(idleMax, Number(this.ecuIdleRpm.value)));
          ecu.idleRpm = v;
          this.ecuIdleRpm.value = v;
          if (this.ecuIdleRpmVal) this.ecuIdleRpmVal.textContent = `${v} U/min`;
          if (this.ecuLaunchRpm && ecu.launchControl) {
            const lMin = Math.max(800, Math.min(1800, v + 200));
            const lMax = Math.max(lMin + 200, ecu.revLimiterRpm - 400);
            this.ecuLaunchRpm.min = lMin;
            this.ecuLaunchRpm.max = lMax;
            ecu.launchControl.rpm = Math.max(lMin, Math.min(lMax, ecu.launchControl.rpm));
            this.ecuLaunchRpm.value = ecu.launchControl.rpm;
            if (this.ecuLaunchRpmVal && this.physics.getEngineFamily() !== 'diesel') {
              this.ecuLaunchRpmVal.textContent = `${ecu.launchControl.rpm} U/min`;
            }
          }
        });
      }
      this.ecuRevLimit.addEventListener('input', () => {
        const v = Number(this.ecuRevLimit.value);
        const ecu = this.physics.ecu;
        ecu.revLimiterRpm = v;
        this.physics.tuning.redlineRpm = v;
        this.ecuRevLimitVal.textContent = `${v} U/min`;

        const idleMax = Math.max(400, v - 400);
        const curIdle = Math.max(400, Math.min(idleMax, ecu.idleRpm !== undefined ? ecu.idleRpm : this.physics.preset.idleRpm));
        ecu.idleRpm = curIdle;
        if (this.ecuIdleRpm) {
          this.ecuIdleRpm.max = idleMax;
          this.ecuIdleRpm.value = curIdle;
        }
        if (this.ecuIdleRpmVal) this.ecuIdleRpmVal.textContent = `${curIdle} U/min`;

        if (ecu.launchControl && this.ecuLaunchRpm) {
          const lMin = Math.max(800, Math.min(1800, curIdle + 200));
          const lMax = Math.max(lMin + 200, v - 400);
          this.ecuLaunchRpm.min = lMin;
          this.ecuLaunchRpm.max = lMax;
          ecu.launchControl.rpm = Math.max(lMin, Math.min(lMax, ecu.launchControl.rpm));
          this.ecuLaunchRpm.value = ecu.launchControl.rpm;
          if (this.ecuLaunchRpmVal && this.physics.getEngineFamily() !== 'diesel') {
            this.ecuLaunchRpmVal.textContent = `${ecu.launchControl.rpm} U/min`;
          }
        }
        if (this.callbacks.onSyncQuickTuning) this.callbacks.onSyncQuickTuning();
      });

      this.ecuLimiterMode.addEventListener('change', () => {
        this.physics.ecu.revLimiterType = this.ecuLimiterMode.value;
        this.physics.tuning.revLimiterType = this.ecuLimiterMode.value === 'soft' ? 'soft' : 'hard';
        if (this.physics.getEngineFamily() === 'diesel' && this.physics.ecu.diesel) {
          this.physics.ecu.diesel.popcornLimiter = this.ecuLimiterMode.value === 'hard';
          if (this.ecuPopcornToggle) this.ecuPopcornToggle.checked = this.physics.ecu.diesel.popcornLimiter;
        }
        if (this.callbacks.onSyncQuickTuning) this.callbacks.onSyncQuickTuning();
      });
      if (this.ecuFlatFoot) {
        this.ecuFlatFoot.addEventListener('change', () => {
          this.physics.ecu.flatFootShift = this.ecuFlatFoot.checked;
        });
      }

      this.ecuLaunchToggle.addEventListener('change', () => {
        this.physics.ecu.launchControl.enabled = this.ecuLaunchToggle.checked;
      });
      this.ecuLaunchRpm.addEventListener('input', () => {
        const v = Number(this.ecuLaunchRpm.value);
        this.physics.ecu.launchControl.rpm = v;
        this.ecuLaunchRpmVal.textContent = `${v} U/min`;
      });
      this.ecuLaunchRetard.addEventListener('input', () => {
        const v = Number(this.ecuLaunchRetard.value);
        this.physics.ecu.launchControl.retardDeg = v;
        this.ecuLaunchRetardVal.textContent = `${v}°`;
      });
      this.ecuLaunchBoost.addEventListener('input', () => {
        const v = Number(this.ecuLaunchBoost.value);
        this.physics.ecu.launchControl.boostTargetBar = v;
        this.ecuLaunchBoostVal.textContent = `${v.toFixed(2)} bar`;
      });

      this.ecuAlsMode.addEventListener('change', () => {
        this.physics.ecu.antilag.mode = this.ecuAlsMode.value;
      });
      this.ecuAlsRetard.addEventListener('input', () => {
        const v = Number(this.ecuAlsRetard.value);
        this.physics.ecu.antilag.retardDeg = v;
        this.ecuAlsRetardVal.textContent = `${v}°`;
      });

      this.ecuOverrunToggle.addEventListener('change', () => {
        this.physics.ecu.overrun.enabled = this.ecuOverrunToggle.checked;
        if (this.callbacks.onSyncQuickTuning) this.callbacks.onSyncQuickTuning();
      });
      this.ecuOverrunCrackle.addEventListener('input', () => {
        const v = Number(this.ecuOverrunCrackle.value) / 100;
        this.physics.ecu.overrun.crackleIntensity = v;
        this.physics.ecu.overrun.enabled = v > 0.01;
        if (this.ecuOverrunToggle) this.ecuOverrunToggle.checked = this.physics.ecu.overrun.enabled;
        this.physics.tuning.crackleIntensity = v;
        this.ecuOverrunCrackleVal.textContent = `${Math.round(v * 100)} %`;
        if (this.callbacks.onSyncQuickTuning) this.callbacks.onSyncQuickTuning();
      });
      this.ecuOverrunTiming.addEventListener('input', () => {
        const v = Number(this.ecuOverrunTiming.value);
        this.physics.ecu.overrun.timingDeg = v;
        this.ecuOverrunTimingVal.textContent = `${v}°`;
      });

      // Diesel strategy bindings (Rolling Coal / Smoke Switch / Popcorn)
      if (this.ecuRollingCoalToggle) {
        this.ecuRollingCoalToggle.addEventListener('change', () => {
          const d = this.physics.ecu.diesel;
          d.rollingCoal = this.ecuRollingCoalToggle.checked;
          if (d.rollingCoal && d.smokeIntensity < 0.2) {
            d.smokeIntensity = 0.85;
            this.ecuSmokeIntensity.value = 85;
            this.ecuSmokeIntensityVal.textContent = '85 %';
          }
          if (this.callbacks.onSyncQuickTuning) this.callbacks.onSyncQuickTuning();
        });
      }
      if (this.ecuSmokeIntensity) {
        this.ecuSmokeIntensity.addEventListener('input', () => {
          const v = Number(this.ecuSmokeIntensity.value) / 100;
          const d = this.physics.ecu.diesel;
          d.smokeIntensity = v;
          d.rollingCoal = v > 0.02;
          this.ecuRollingCoalToggle.checked = d.rollingCoal;
          this.ecuSmokeIntensityVal.textContent = `${Math.round(v * 100)} %`;
          if (this.callbacks.onSyncQuickTuning) this.callbacks.onSyncQuickTuning();
        });
      }
      if (this.ecuLowEndFuel) {
        this.ecuLowEndFuel.addEventListener('input', () => {
          const v = Number(this.ecuLowEndFuel.value) / 100;
          this.physics.ecu.diesel.lowEndFueling = v;
          this.ecuLowEndFuelVal.textContent = `${Math.round(v * 100)} %`;
        });
      }
      if (this.ecuPopcornToggle) {
        this.ecuPopcornToggle.addEventListener('change', () => {
          const on = this.ecuPopcornToggle.checked;
          this.physics.ecu.diesel.popcornLimiter = on;
          this.physics.ecu.revLimiterType = on ? 'hard' : 'soft';
          this.physics.tuning.revLimiterType = this.physics.ecu.revLimiterType;
          this.ecuLimiterMode.value = this.physics.ecu.revLimiterType;
          if (this.callbacks.onSyncQuickTuning) this.callbacks.onSyncQuickTuning();
        });
      }

      // Two-Stroke strategy bindings
      if (this.ecuPowerValveToggle) {
        this.ecuPowerValveToggle.addEventListener('change', () => {
          this.physics.ecu.twostroke.powerValveEnabled = this.ecuPowerValveToggle.checked;
        });
      }
      if (this.ecuTwoStrokeSmoke) {
        this.ecuTwoStrokeSmoke.addEventListener('input', () => {
          const pct = Number(this.ecuTwoStrokeSmoke.value);
          this.physics.ecu.twostroke.oilSmokeIntensity = pct / 100;
          const ratio = Math.round(55 - (pct / 100) * 35);
          this.physics.ecu.twostroke.premixRatio = ratio;
          this.ecuTwoStrokeSmokeVal.textContent = `1:${ratio} (${pct} %)`;
        });
      }

      if (this.workshopSearchInput) {
        this.workshopSearchInput.addEventListener('input', () => {
          this.workshopSearch = this.workshopSearchInput.value.trim().toLowerCase();
          this.renderWorkshop();
        });
      }
      if (this.workshopTierFilter) {
        this.workshopTierFilter.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-tier]');
          if (!btn) return;
          this.workshopTier = btn.dataset.tier || 'all';
          Array.from(this.workshopTierFilter.querySelectorAll('[data-tier]')).forEach((b) =>
            b.classList.toggle('active', b === btn)
          );
          this.renderWorkshop();
        });
      }

      // Rotary strategy binding
      if (this.ecuRotaryPort) {
        this.ecuRotaryPort.addEventListener('change', () => {
          this.physics.ecu.rotary.portStyle = this.ecuRotaryPort.value;
        });
      }

      // Carburetor switcher + full jetting bindings
      if (this.ecuCarbSwitch) {
        this.ecuCarbSwitch.addEventListener('change', () => {
          this.physics.equipPart('carbSystem', this.ecuCarbSwitch.value);
          this.renderAll();
          if (this.callbacks.onHardwareChanged) this.callbacks.onHardwareChanged();
        });
      }

      const bindCarbRange = (el, key, fmtFn, recompute = false) => {
        if (!el) return;
        el.addEventListener('input', () => {
          const val = Number(el.value);
          this.physics.ecu.carb[key] = val;
          if (recompute) {
            this.physics.recomputeHardwareStats();
            if (this.carbMainJet) {
              this.carbMainJet.max = String(this._getCarbMainJetMax());
            }
            if (this.carbPilotJet) {
              this.carbPilotJet.max = String(this._getCarbPilotJetMax());
            }
          }
          fmtFn(val);
          this._updateCarbStatusBadge();
          if (this.carbPresetSelect) this.carbPresetSelect.value = '';
          this._syncWorkshopCarbUI();
          if (this.callbacks.onHardwareChanged) this.callbacks.onHardwareChanged();
        });
      };

      bindCarbRange(this.carbMainJet, 'mainJet', (v) => { this.carbMainJetVal.textContent = `#${v}`; });
      bindCarbRange(this.carbPilotJet, 'pilotJet', (v) => { this.carbPilotJetVal.textContent = `#${v}`; });
      bindCarbRange(this.carbNeedle, 'needleClip', (v) => {
        const names = { 1: 'Pos 1 (Mager)', 2: 'Pos 2', 3: 'Pos 3 (Mitte)', 4: 'Pos 4', 5: 'Pos 5 (Fett)' };
        this.carbNeedleVal.textContent = names[v] || `Pos ${v}`;
      });
      bindCarbRange(this.carbMixture, 'mixtureTurns', (v) => { this.carbMixtureVal.textContent = `${v.toFixed(1)} Umdr.`; });
      bindCarbRange(this.carbAccelPump, 'accelPumpPct', (v) => { this.carbAccelPumpVal.textContent = `${v} %`; });
      bindCarbRange(this.carbVenturi, 'venturiMm', (v) => { this.carbVenturiVal.textContent = `${v} mm`; }, true);
      bindCarbRange(this.carbFloat, 'floatLevelMm', (v) => { this.carbFloatVal.textContent = `${v > 0 ? '+' : ''}${v.toFixed(1)} mm`; });
      bindCarbRange(this.carbChoke, 'chokePct', (v) => {
        this.carbChokeVal.textContent = v === 0 ? '0 % (Aus)' : v === 100 ? '100 % (Voll)' : `${v} %`;
      });
      bindCarbRange(this.carbTiming, 'mechAdvanceDeg', (v) => { this.carbTimingVal.textContent = `${v}° v.OT`; });

      if (this.carbPresetSelect) {
        this.carbPresetSelect.addEventListener('change', () => {
          const c = this.physics.ecu.carb;
          const mode = this.carbPresetSelect.value;
          if (!mode) return;
          const ideal = this.physics.getIdealJets();
          const scale = ideal.main / 138;
          const pilotScale = ideal.pilot / 45;
          if (mode === 'eco') {
            c.mainJet = Math.round(118 * scale);
            c.pilotJet = Math.round(38 * pilotScale);
            c.needleClip = 2;
            c.mixtureTurns = 1.2;
            c.accelPumpPct = 35;
            c.floatLevelMm = -1.0;
            c.chokePct = 0;
            c.mechAdvanceDeg = 16;
          } else if (mode === 'street') {
            c.mainJet = Math.round(138 * scale);
            c.pilotJet = Math.round(45 * pilotScale);
            c.needleClip = 3;
            c.mixtureTurns = 1.5;
            c.accelPumpPct = 50;
            c.floatLevelMm = 0.0;
            c.chokePct = 0;
            c.mechAdvanceDeg = 14;
          } else if (mode === 'race') {
            c.mainJet = Math.round(166 * scale);
            c.pilotJet = Math.round(56 * pilotScale);
            c.needleClip = 4;
            c.mixtureTurns = 2.1;
            c.accelPumpPct = 85;
            c.floatLevelMm = 1.5;
            c.chokePct = 0;
            c.mechAdvanceDeg = 18;
          } else if (mode === 'lean_bog') {
            c.mainJet = Math.max(30, Math.round(ideal.main * 0.72));
            c.pilotJet = Math.max(15, Math.round(ideal.pilot * 0.72));
            c.needleClip = 1;
            c.mixtureTurns = 0.7;
            c.accelPumpPct = 0;
            c.floatLevelMm = -2.5;
            c.chokePct = 0;
            c.mechAdvanceDeg = 12;
          }
          this.renderEcuStrategies();
          this._syncWorkshopCarbUI();
          if (this.callbacks.onHardwareChanged) this.callbacks.onHardwareChanged();
        });
      }
    }

    setCategory(groupId) {
      this.activeCategory = groupId;
      this.renderWorkshop();
    }

    _getCarbMainJetMax() {
      const ideal = this.physics.getIdealJets();
      const cur = (this.physics.ecu && this.physics.ecu.carb && this.physics.ecu.carb.mainJet) || 0;
      return Math.max(240, Math.ceil((ideal.main * 1.65) / 5) * 5, cur);
    }

    _getCarbPilotJetMax(idealPilot, curPilot) {
      const ideal = idealPilot !== undefined ? idealPilot : this.physics.getIdealJets().pilot;
      const cur = curPilot !== undefined ? curPilot : (this.physics.ecu && this.physics.ecu.carb && this.physics.ecu.carb.pilotJet) || 0;
      return Math.max(85, Math.ceil((ideal || 45) * 1.6), Math.ceil(cur || 45));
    }

    _updateCarbStatusBadge() {
      const c = this.physics && this.physics.ecu ? this.physics.ecu.carb : null;
      if (!c || !this.carbStatusBadge) return;
      const ratio = c.mainJet / Math.max(1, this.physics.getIdealJets().main);
      this.carbStatusBadge.style.color = '';
      this.carbStatusBadge.classList.remove('status-ok', 'status-warn', 'status-crit');
      if (c.chokePct >= 50) {
        this.carbStatusBadge.textContent = `Choke ${c.chokePct}% (Fett)`;
        this.carbStatusBadge.classList.add('status-warn');
      } else if (ratio < 0.86) {
        this.carbStatusBadge.textContent = 'Hauptdüse Mager ⚠';
        this.carbStatusBadge.classList.add('status-crit');
      } else if (ratio > 1.15) {
        this.carbStatusBadge.textContent = 'Abstimmung Fett';
        this.carbStatusBadge.classList.add('status-warn');
      } else {
        this.carbStatusBadge.textContent = 'Bedüsung: Optimal ✓';
        this.carbStatusBadge.classList.add('status-ok');
      }
    }

    _syncWorkshopCarbUI() {
      const c = this.physics && this.physics.ecu ? this.physics.ecu.carb : null;
      const block = document.getElementById('slotBlock_carbJetting');
      if (!c || !block) return;
      const pill = block.querySelector('.part-equipped-pill');
      if (pill) {
        pill.textContent = `HD #${c.mainJet} • LD #${c.pilotJet} • ${c.venturiMm} mm`;
      }
      const idealJets = this.physics.getIdealJets();
      const idealMain = idealJets.main;
      const mainJetMax = this._getCarbMainJetMax();
      const pilotJetMax = this._getCarbPilotJetMax(idealJets.pilot, c.pilotJet);
      block.querySelectorAll('.part-card[data-kit-main]').forEach((card) => {
        const kitMain = Number(card.dataset.kitMain);
        const isMatch = Math.abs(c.mainJet - Math.round((kitMain * idealMain) / 138)) <= 4;
        card.classList.toggle('equipped', isMatch);
      });
      const fmtMap = {
        mainJet: (v) => `#${v}`,
        pilotJet: (v) => `#${v}`,
        needleClip: (v) => `Pos ${v}`,
        mixtureTurns: (v) => `${Number(v).toFixed(1)} Umdr.`,
        accelPumpPct: (v) => `${v} %`,
        venturiMm: (v) => `${v} mm`,
        floatLevelMm: (v) => `${v > 0 ? '+' : ''}${Number(v).toFixed(1)} mm`,
        chokePct: (v) => `${v} %`,
        mechAdvanceDeg: (v) => `${v}° v.OT`
      };
      block.querySelectorAll('input[data-carb-key]').forEach((inp) => {
        const k = inp.dataset.carbKey;
        if (k === 'mainJet') {
          inp.max = String(mainJetMax);
        } else if (k === 'pilotJet') {
          inp.max = String(pilotJetMax);
        }
        if (k in c) {
          if (document.activeElement !== inp) inp.value = c[k];
          const lbl = inp.parentElement && inp.parentElement.querySelector('.slider-header span');
          if (lbl && fmtMap[k]) lbl.textContent = fmtMap[k](c[k]);
        }
      });
    }

    renderAll() {
      const curPresetId = this.physics.preset ? this.physics.preset.id : null;
      if (curPresetId !== this._lastPresetId || this.physics.ecu !== this._lastEcuRef) {
        this._lastPresetId = curPresetId;
        this._lastEcuRef = this.physics.ecu;
        if (this.carbPresetSelect) this.carbPresetSelect.value = '';
      }
      this.renderWorkshop();
      this.renderEcuPresets();
      this.renderEcuTable();
      this.renderEcuStrategies();
    }

    renderEcuPresets() {
      if (!this.ecuPresetSelect) return;
      const prev = this.ecuPresetSelect.value;
      const list = EngineSim.getEcuPresetsForEngine(this.physics.preset, this.physics.hw, this.physics.parts);
      this.ecuPresetSelect.innerHTML = list
        .map((item) => `<option value="${item.id}">${item.label}</option>`)
        .join('');
      if (list.some((x) => x.id === prev)) {
        this.ecuPresetSelect.value = prev;
      }
    }

    renderWorkshop() {
      const cats = EngineSim.PART_CATEGORIES;
      const isCarb = Boolean(this.physics.hw && this.physics.hw.isCarbureted);
      const canUseSlot = (slotId) =>
        EngineSim.isSlotCompatible
          ? EngineSim.isSlotCompatible(slotId, this.physics.preset, this.physics.parts)
          : !(isCarb && (slotId === 'injectors' || slotId === 'fuelRegulator'));
      const canUseOpt = (slotId, opt) =>
        EngineSim.isOptionCompatible
          ? EngineSim.isOptionCompatible(slotId, opt, this.physics.preset, this.physics.parts)
          : true;
      const visibleCats = [];
      let totalPartsCount = 0;
      this.catTabsEl.innerHTML = '';
      for (const cat of cats) {
        const visibleSlots = cat.slots.filter((s) => canUseSlot(s.slotId));
        if (visibleSlots.length === 0) continue;
        visibleCats.push(cat);
        const partCount = visibleSlots.reduce((sum, s) => sum + s.options.filter((o) => canUseOpt(s.slotId, o)).length, 0) + (cat.groupId === 'fuel' && isCarb ? 4 : 0);
        totalPartsCount += partCount;
      }
      if (!visibleCats.some((c) => c.groupId === this.activeCategory) && visibleCats.length > 0) {
        this.activeCategory = visibleCats[0].groupId;
      }
      for (const cat of visibleCats) {
        const visibleSlots = cat.slots.filter((s) => canUseSlot(s.slotId));
        const partCount = visibleSlots.reduce((sum, s) => sum + s.options.filter((o) => canUseOpt(s.slotId, o)).length, 0) + (cat.groupId === 'fuel' && isCarb ? 4 : 0);
        const btn = document.createElement('button');
        btn.className = 'cat-tab' + (cat.groupId === this.activeCategory && !this.workshopSearch ? ' active' : '');
        btn.innerHTML = `
          <span class="cat-tab-main"><span>${cat.icon}</span><span>${cat.groupName}</span></span>
          <span class="cat-tab-count">${visibleSlots.length + (cat.groupId === 'fuel' && isCarb ? 1 : 0)} • ${partCount}</span>
        `;
        btn.addEventListener('click', () => {
          this.activeCategory = cat.groupId;
          if (this.workshopSearch) {
            this.workshopSearch = '';
            if (this.workshopSearchInput) this.workshopSearchInput.value = '';
          }
          this.renderWorkshop();
        });
        this.catTabsEl.appendChild(btn);
      }

      if (this.workshopCountBadge) {
        this.workshopCountBadge.textContent = `${visibleCats.length} Kat. • ${totalPartsCount} Teile`;
      }

      const query = this.workshopSearch;
      const tier = this.workshopTier;
      const activeCat = visibleCats.find((c) => c.groupId === this.activeCategory) || visibleCats[0];

      // Quick slot-jump pills inside current category (hidden when cross-category search is active)
      if (this.workshopSlotJumps) {
        this.workshopSlotJumps.innerHTML = '';
        if (!query) {
          for (const slot of activeCat.slots) {
            if (!canUseSlot(slot.slotId)) continue;
            const pill = document.createElement('button');
            pill.className = 'slot-jump-pill';
            const compatCount = slot.options.filter((o) => canUseOpt(slot.slotId, o)).length;
            pill.textContent = `${slot.label.split('(')[0].trim()} (${compatCount})`;
            pill.addEventListener('click', () => {
              const target = document.getElementById(`slotBlock_${slot.slotId}`);
              const behavior = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
              if (target) target.scrollIntoView({ behavior, block: 'start' });
            });
            this.workshopSlotJumps.appendChild(pill);
            if ((slot.slotId === 'carbSystem' || slot.slotId === 'twoStrokeCarb') && isCarb) {
              const isTwoStrokeCarb = this.physics.getEngineFamily() === 'twostroke';
              const jPill = document.createElement('button');
              jPill.className = 'slot-jump-pill';
              jPill.textContent = `Vergaser-Bedüsung (${isTwoStrokeCarb ? 8 : 9} Regler)`;
              jPill.addEventListener('click', () => {
                const target = document.getElementById('slotBlock_carbJetting');
                const behavior = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
                if (target) target.scrollIntoView({ behavior, block: 'start' });
              });
              this.workshopSlotJumps.appendChild(jPill);
            }
          }
        }
      }

      this.slotsEl.innerHTML = '';
      const catsToRender = query ? cats : [activeCat];
      let matchedAny = false;

      const buildWorkshopCarbBlock = () => {
        const c = this.physics.ecu.carb;
        const block = document.createElement('div');
        block.className = 'part-slot-block';
        block.id = 'slotBlock_carbJetting';

        const head = document.createElement('div');
        head.className = 'part-slot-head';
        head.innerHTML = `
          <h4>Vergaser-Bedüsung, Venturi &amp; Mechanik (Einspritzung ausgeblendet)</h4>
          <span class="part-equipped-pill">HD #${c.mainJet} • LD #${c.pilotJet} • ${c.venturiMm} mm</span>
        `;
        block.appendChild(head);

        // Quick clickable jetting kits
        const kits = [
          { id: 'eco', name: 'Spar-/Eco-Bedüsung (Mager)', badge: 'Eco', main: 118, pilot: 38, needle: 2, mix: 1.2, pump: 35, fl: -1.0, choke: 0, ign: 16, desc: 'Kleine Hauptdüse & magerer Nadelclip für niedrigen Verbrauch.' },
          { id: 'street', name: 'Straßen-Abstimmung (Optimal)', badge: 'Optimal', main: 138, pilot: 45, needle: 3, mix: 1.5, pump: 50, fl: 0.0, choke: 0, ign: 14, desc: 'Sauberes Ansprechen in allen Lastbereichen (~12.6 AFR Volllast).' },
          { id: 'race', name: 'Race-Bedüsung (Fett & Bissig)', badge: 'Race', main: 166, pilot: 56, needle: 4, mix: 2.1, pump: 85, fl: 1.5, choke: 0, ign: 18, desc: 'Große Hauptdüse, 85 % Beschleunigerpumpe & frühe Verteiler-Kurve.' },
          { id: 'turbo_jet', name: 'Heavy/Turbo-Bedüsung (Sehr Fett)', badge: 'Pro #195', main: 196, pilot: 62, needle: 5, mix: 2.4, pump: 100, fl: 2.0, choke: 0, ign: 12, desc: 'Maximale Innenkühlung für Blow-Through Turbo & hohe Drehzahlen.' }
        ];
        const kitGrid = document.createElement('div');
        kitGrid.className = 'part-options-grid';
        kitGrid.style.marginBottom = '10px';
        for (const k of kits) {
          const isMatch = Math.abs(c.mainJet - Math.round((k.main * this.physics.getIdealJets().main) / 138)) <= 4;
          const card = document.createElement('button');
          card.className = 'part-card' + (isMatch ? ' equipped' : '');
          card.dataset.kitMain = String(k.main);
          card.innerHTML = `
            <div class="part-card-top">
              <span class="part-name">${k.name}</span>
              <span class="part-badge tier-sport">${k.badge}</span>
            </div>
            <p class="part-desc">${k.desc}</p>
          `;
          card.addEventListener('click', () => {
            const ideal = this.physics.getIdealJets();
            c.mainJet = Math.round((k.main * ideal.main) / 138);
            c.pilotJet = Math.round((k.pilot * ideal.pilot) / 45);
            c.needleClip = k.needle;
            c.mixtureTurns = k.mix;
            c.accelPumpPct = k.pump;
            c.floatLevelMm = k.fl;
            c.chokePct = k.choke;
            c.mechAdvanceDeg = k.ign;
            if (this.carbPresetSelect) {
              this.carbPresetSelect.value = ['eco', 'street', 'race'].includes(k.id) ? k.id : '';
            }
            this.renderWorkshop();
            this.renderEcuStrategies();
            if (this.callbacks.onHardwareChanged) this.callbacks.onHardwareChanged();
          });
          kitGrid.appendChild(card);
        }
        block.appendChild(kitGrid);

        // Live manual jet sliders right inside Workshop
        const sliderBox = document.createElement('div');
        sliderBox.className = 'strategy-card ecu-carb-card';
        const isTwoStroke = this.physics.getEngineFamily() === 'twostroke';
        const idealJets = this.physics.getIdealJets();
        const mainJetMax = this._getCarbMainJetMax();
        const pilotJetMax = this._getCarbPilotJetMax(idealJets.pilot, c.pilotJet);
        const sliders = [
          { key: 'mainJet', label: 'Hauptdüse (Main Jet)', min: 30, max: mainJetMax, step: 1, fmt: (v) => `#${v}` },
          { key: 'pilotJet', label: 'Leerlaufdüse (Pilot Jet)', min: 15, max: pilotJetMax, step: 0.5, fmt: (v) => `#${v}` },
          { key: 'needleClip', label: 'Nadelclip-Position', min: 1, max: 5, step: 1, fmt: (v) => `Pos ${v}` },
          { key: 'mixtureTurns', label: 'Gemischschraube', min: 0.5, max: 3.5, step: 0.1, fmt: (v) => `${v.toFixed(1)} Umdr.` },
          { key: 'accelPumpPct', label: 'Beschleunigerpumpe', min: 0, max: 100, step: 2, fmt: (v) => `${v} %` },
          { key: 'venturiMm', label: 'Venturi-Durchmesser', min: 10, max: 50, step: 1, fmt: (v) => `${v} mm`, recompute: true },
          { key: 'floatLevelMm', label: 'Schwimmerstand', min: -3, max: 3, step: 0.5, fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} mm` },
          { key: 'chokePct', label: 'Choke (Kaltstart)', min: 0, max: 100, step: 10, fmt: (v) => `${v} %` }
        ];
        if (!isTwoStroke) {
          sliders.push({ key: 'mechAdvanceDeg', label: 'Zündverteiler (Statisch)', min: 4, max: 24, step: 1, fmt: (v) => `${v}° v.OT` });
        }
        const sGrid = document.createElement('div');
        sGrid.className = 'carb-grid';
        for (const s of sliders) {
          const item = document.createElement('div');
          item.className = 'tuning-item';
          const cur = c[s.key];
          item.innerHTML = `
            <div class="slider-header">
              <label>${s.label}</label>
              <span>${s.fmt(cur)}</span>
            </div>
            <input type="range" data-carb-key="${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" value="${cur}" />
          `;
          const inp = item.querySelector('input');
          const lbl = item.querySelector('span');
          inp.addEventListener('input', () => {
            const val = Number(inp.value);
            c[s.key] = val;
            lbl.textContent = s.fmt(val);
            if (s.recompute) this.physics.recomputeHardwareStats();
            if (this.carbPresetSelect) this.carbPresetSelect.value = '';
            this._syncWorkshopCarbUI();
            this.renderEcuStrategies();
            this.renderBuildHealth();
            if (this.callbacks.onHardwareChanged) this.callbacks.onHardwareChanged();
          });
          sGrid.appendChild(item);
        }
        sliderBox.appendChild(sGrid);
        block.appendChild(sliderBox);
        return block;
      };

      for (const cat of catsToRender) {
        const catBlocks = [];
        for (const slot of cat.slots) {
          // Strictly hide incompatible slots for this engine architecture (2-stroke, Wankel, Diesel, Carburetor)
          if (!canUseSlot(slot.slotId)) continue;

          const equippedId = this.physics.parts[slot.slotId];
          const filteredOpts = slot.options.filter((opt) => {
            if (!canUseOpt(slot.slotId, opt)) return false;
            const tierOk = tier === 'all' || opt.tier === tier;
            if (!tierOk) return false;
            if (!query) return true;
            const hay = `${opt.name} ${opt.badge} ${opt.desc} ${slot.label} ${cat.groupName}`.toLowerCase();
            return hay.includes(query);
          });

          if (filteredOpts.length > 0) {
            matchedAny = true;
            const block = document.createElement('div');
            block.className = 'part-slot-block';
            block.id = `slotBlock_${slot.slotId}`;

            const equippedOpt = slot.options.find((o) => o.id === equippedId) || slot.options[0];
            const head = document.createElement('div');
            head.className = 'part-slot-head';
            head.innerHTML = `
              <h4>${slot.label}</h4>
              <span class="part-equipped-pill">Verbaut: ${equippedOpt ? equippedOpt.badge : '-'}</span>
            `;
            block.appendChild(head);

            const grid = document.createElement('div');
            grid.className = 'part-options-grid';

            for (const opt of filteredOpts) {
              const tierClass = opt.tier ? `tier-${opt.tier}` : 'tier-stock';
              const chipsHtml = this._formatOptionChipsHtml(opt);
              const card = document.createElement('button');
              card.className = 'part-card' + (opt.id === equippedId ? ' equipped' : '');
              card.innerHTML = `
                <div class="part-card-top">
                  <span class="part-name">${opt.name}</span>
                  <span class="part-badge ${tierClass}">${opt.badge}</span>
                </div>
                <p class="part-desc">${opt.desc}</p>
                ${chipsHtml}
              `;
              card.addEventListener('click', () => {
                if (slot.slotId === 'fuelType') {
                  this.physics._prevFuelBeforeE85 = null;
                }
                this.physics.equipPart(slot.slotId, opt.id);
                this.renderWorkshop();
                this.renderEcuPresets();
                this.renderEcuTable();
                this.renderEcuStrategies();
                if (this.callbacks.onHardwareChanged) this.callbacks.onHardwareChanged();
              });
              grid.appendChild(card);
            }

            block.appendChild(grid);
            catBlocks.push(block);
          }

          if ((slot.slotId === 'carbSystem' || slot.slotId === 'twoStrokeCarb') && isCarb) {
            const carbSearchMatch = !query || 'vergaser bedüsung hauptdüse leerlaufdüse nadel choke venturi schwimmer'.includes(query);
            if (carbSearchMatch) {
              matchedAny = true;
              catBlocks.push(buildWorkshopCarbBlock());
            }
          }
        }

        if (catBlocks.length > 0 && query) {
          const banner = document.createElement('div');
          banner.className = 'workshop-search-cat-banner';
          banner.textContent = `${cat.icon} ${cat.groupName}`;
          this.slotsEl.appendChild(banner);
        }
        for (const b of catBlocks) {
          this.slotsEl.appendChild(b);
        }
      }

      if (!matchedAny) {
        this.slotsEl.innerHTML =
          '<div style="padding:20px;color:#64748b;font-size:13px;">Keine passenden Tuningteile gefunden – Suchbegriff oder Stufen-Filter anpassen.</div>';
      }

      this.renderBuildHealth();
    }

    _formatOptionChipsHtml(opt) {
      if (!opt) return '';
      const chips = [];
      const add = (text, cls = 'chip-info') => {
        if (chips.length < 4) chips.push(`<span class="part-chip ${cls}">${text}</span>`);
      };
      if (opt.maxBoostBar > 0) add(`+${opt.maxBoostBar.toFixed(2)} bar`, 'chip-pos');
      if (opt.nosPs > 0) add(`+${Math.round(opt.nosPs)} PS NOS`, 'chip-pos');
      if (opt.flowBonus && opt.flowBonus !== 1) {
        const pct = Math.round((opt.flowBonus - 1) * 100);
        if (pct !== 0) add(`${pct > 0 ? '+' : ''}${pct}% Flow`, pct > 0 ? 'chip-pos' : 'chip-warn');
      }
      if (opt.veBonus) {
        const pct = Math.round(opt.veBonus * 100);
        if (pct !== 0) add(`${pct > 0 ? '+' : ''}${pct}% VE`, pct > 0 ? 'chip-pos' : 'chip-warn');
      }
      if (opt.safeRpmBonus) {
        add(`${opt.safeRpmBonus > 0 ? '+' : ''}${Math.round(opt.safeRpmBonus)} U/min`, opt.safeRpmBonus > 0 ? 'chip-pos' : 'chip-warn');
      }
      if (opt.maxSafeBoostAdd > 0) add(`+${opt.maxSafeBoostAdd.toFixed(2)} bar fest`, 'chip-pos');
      if (opt.crDelta) add(`${opt.crDelta > 0 ? '+' : ''}${opt.crDelta.toFixed(1)}:1 CR`, 'chip-info');
      if (opt.inertiaScale && opt.inertiaScale !== 1) {
        const pct = Math.round((opt.inertiaScale - 1) * 100);
        if (pct !== 0) add(`${pct > 0 ? '+' : ''}${pct}% Masse`, pct < 0 ? 'chip-pos' : 'chip-info');
      }
      if (opt.coolMarginC > 0) add(`+${Math.round(opt.coolMarginC)} °C Kühl`, 'chip-pos');
      if (opt.oilCoolMarginC > 0) add(`+${Math.round(opt.oilCoolMarginC)} °C Öl`, 'chip-pos');
      if (opt.ccPerMin > 0) add(`${Math.round(opt.ccPerMin)} cc/min`, 'chip-info');
      if (opt.lph > 0) add(`${Math.round(opt.lph)} L/h`, 'chip-info');
      if (opt.pressureBar > 0) add(`${opt.pressureBar.toFixed(1)} bar`, 'chip-info');
      if (opt.ratio > 0) add(`i = ${opt.ratio.toFixed(2)}`, 'chip-info');
      if (Array.isArray(opt.ratios) && opt.ratios.length > 0) {
        add(opt.kind === 'cvt' ? 'Stufenlos' : `${Math.max(1, opt.ratios.length - 1)} Gänge`, 'chip-info');
      }
      if (opt.shiftTimeMs > 0) add(`${Math.round(opt.shiftTimeMs)} ms`, 'chip-pos');
      if (opt.knockMargin > 0) add(`+${opt.knockMargin.toFixed(1)} Klopfsch.`, 'chip-pos');
      if (opt.openness > 0) add(`${Math.round(opt.openness * 100)}% offen`, 'chip-info');
      if (opt.venturiMm > 0) add(`Ø ${opt.venturiMm} mm`, 'chip-info');
      return chips.length ? `<div class="part-chips">${chips.join('')}</div>` : '';
    }

    renderBuildHealth() {
      const p = this.physics;
      const hw = p.hw;
      const alerts = [];

      if (p.ecu.revLimiterRpm > hw.safeRpmLimit) {
        alerts.push({
          type: 'warn',
          text: `⚠ Begrenzer (${p.ecu.revLimiterRpm} U/min) liegt über Ventilfeder-Limit (${hw.safeRpmLimit} U/min) – Ventilflattern möglich!`
        });
      } else {
        alerts.push({ type: 'ok', text: `✓ Ventiltrieb sicher bis ${hw.safeRpmLimit} U/min` });
      }

      if ((hw.hasTurbo || hw.hasSuper) && p.tuning.maxBoostBar > hw.maxSafeBoost) {
        alerts.push({
          type: 'warn',
          text: `⚠ Ziel-Ladedruck (${p.tuning.maxBoostBar.toFixed(2)} bar) übersteigt Kolben/Pleuel-Freigabe (${hw.maxSafeBoost.toFixed(1)} bar)`
        });
      } else {
        alerts.push({ type: 'ok', text: `✓ Kurbeltrieb/Pleuel ausgelegt bis ${hw.maxSafeBoost.toFixed(1)} bar Boost` });
      }

      if (hw.isCarbureted) {
        const c = p.ecu.carb;
        alerts.push({
          type: 'ok',
          text: `✓ Vergaser-Bedüsung: HD #${c.mainJet} • LD #${c.pilotJet} • Nadel Pos ${c.needleClip} • Venturi ${c.venturiMm} mm`
        });
      } else if (p.fuelStarved || p.injectorDutyPct > 95) {
        alerts.push({
          type: 'warn',
          text: `⚠ Einspritzdüsen / Benzinpumpe am Limit (${Math.round(p.injectorDutyPct)}% IDC) – größere Injektoren einbauen!`
        });
      } else {
        alerts.push({ type: 'ok', text: `✓ Kraftstoffversorgung: ${hw.injectorCc} cc Düsen • ${hw.fuelPumpLph} l/h Pumpe` });
      }

      if (hw.nosPs > 0) {
        alerts.push({
          type: 'ok',
          text: `✓ Lachgas (N2O): +${hw.nosPs} PS ${hw.nosWet ? 'Wet-Shot' : 'Dry-Shot'} ab 72 % Gas (-${hw.nosChargeCool}°C IAT)`
        });
      }

      if (hw.isCarbureted && hw.hasTurbo && !hw.carbPressureProof) {
        alerts.push({
          type: 'warn',
          text: '⚠ Standard-Vergaser unter Turboladedruck – Blow-Through Turbo-Vergaser empfohlen!'
        });
      }

      if ((hw.hasTurbo || hw.hasSuper) && p.parts.intercooler === 'none') {
        alerts.push({
          type: 'warn',
          text: `⚠ Aufladung ohne Ladeluftkühler – hohe IAT (${Math.round(p.iatTempC)} °C) & Klopfgefahr!`
        });
      }

      if (p.knockCount > 0) {
        alerts.push({
          type: 'warn',
          text: `⚠ ${p.knockCount} Klopf-Ereignisse erkannt – Zündung zurücknehmen oder höheres Oktan / E85 / Methanol wählen!`
        });
      }

      // Warn if E85/Methanol is selected manually while still running a gasoline AFR map (fixes #35 & #155!)
      let ecuFuelWarnText = '';
      if (!hw.isCarbureted && (p.parts.fuelType === 'e85' || p.parts.fuelType === 'methanol') && p.ecu && p.ecu.afrMap) {
        const wotAfr = p.ecu.afrMap[7] ? p.ecu.afrMap[7][5] : 12.5;
        if (p.parts.fuelType === 'methanol' && wotAfr > 7.5) {
          ecuFuelWarnText = `⚠ METHANOL getankt, aber Ziel-AFR-Map steht noch auf ${wotAfr.toFixed(1)} (für Methanol ca. 4,5–6,4 AFR manuell anpassen)!`;
          alerts.push({ type: 'warn', text: ecuFuelWarnText });
        } else if (p.parts.fuelType === 'e85' && wotAfr > 10.6) {
          ecuFuelWarnText = `⚠ E85 getankt, aber Ziel-AFR-Map steht noch auf Benzin (${wotAfr.toFixed(1)}) – bitte passende E85-Map laden oder AFR auf ~8,5–9,8 anpassen!`;
          alerts.push({ type: 'warn', text: ecuFuelWarnText });
        }
      }
      const ecuWarnEl = document.getElementById('ecuFuelWarnBanner');
      if (ecuWarnEl) {
        if (ecuFuelWarnText) {
          ecuWarnEl.textContent = ecuFuelWarnText;
          ecuWarnEl.style.display = 'block';
        } else {
          ecuWarnEl.style.display = 'none';
        }
      }

      if (hw.transmission) {
        alerts.push({
          type: 'ok',
          text: `✓ Getriebe: ${hw.transmission.badge} (${hw.transmission.shiftTimeMs} ms Schaltzeit • Achsübersetzung ${hw.finalDriveRatio})`
        });
      }

      if (this.healthEl) {
        this.healthEl.innerHTML = alerts
          .map((a) => `<div class="health-item ${a.type}">${a.text}</div>`)
          .join('');
      }
    }

    _getCurrentMap() {
      const ecu = this.physics.ecu;
      if (this.activeMapTab === 'afr') return ecu.afrMap;
      if (this.activeMapTab === 'ign') return ecu.ignMap;
      if (this.activeMapTab === 'aux') return ecu.auxMap;
      if (this.activeMapTab === 'pedal') return ecu.pedalMap;
      return ecu.boostMap;
    }

    _getStepSize() {
      if (this.activeMapTab === 'afr') return 0.2;
      if (this.activeMapTab === 'ign') return 1;
      if (this.activeMapTab === 'aux') {
        const auxKind = this.physics.ecu.auxKind;
        if (auxKind === 'rail') return 50;
        if (auxKind === 'pv' || auxKind === 'omp') return 5;
        return 2;
      }
      if (this.activeMapTab === 'pedal') return 5;
      return 0.05;
    }

    _clampMapValue(val, mapTab = this.activeMapTab) {
      if (mapTab === 'afr') {
        const fuelType = this.physics && this.physics.parts ? this.physics.parts.fuelType : '';
        const minAfr = fuelType === 'methanol' ? 4.0 : fuelType === 'e85' ? 6.5 : 9.0;
        return Number(Math.max(minAfr, Math.min(30.0, val)).toFixed(1));
      }
      if (mapTab === 'ign') return Math.round(Math.max(-20, Math.min(45, val)));
      if (mapTab === 'aux') {
        const auxKind = this.physics.ecu.auxKind;
        if (auxKind === 'rail') return Math.round(Math.max(250, Math.min(2800, val)));
        if (auxKind === 'pv') return Math.round(Math.max(0, Math.min(100, val)));
        if (auxKind === 'omp') return Math.round(Math.max(10, Math.min(100, val)));
        return Math.round(Math.max(-10, Math.min(45, val)));
      }
      if (mapTab === 'pedal') return Math.round(Math.max(0, Math.min(100, val)));
      const maxBoostCap = Math.max(
        3.5,
        (this.physics.hw?.hardwareMaxBoostBar || 3.5) + (this.physics.ecu?.overboostAllow || 0) + 0.5
      );
      return Number(Math.max(0, Math.min(maxBoostCap, val)).toFixed(2));
    }

    _syncBoostTuningFromMap() {
      if (this.activeMapTab !== 'boost') return;
      const hw = this.physics.hw;
      const ecu = this.physics.ecu;
      if (!ecu || !Array.isArray(ecu.boostMap)) return;
      if (hw && !hw.hasTurbo && !hw.hasSuper) return;
      let peak = 0;
      for (let r = 0; r < ecu.boostMap.length; r++) {
        for (let c = 0; c < ecu.boostMap[r].length; c++) {
          const v = Number(ecu.boostMap[r][c]);
          if (Number.isFinite(v) && v > peak) peak = v;
        }
      }
      if (peak > this.physics.tuning.maxBoostBar) {
        const allowCap = (hw?.hardwareMaxBoostBar || 3.5) + (ecu?.overboostAllow || 0);
        this.physics.tuning.maxBoostBar = Number(Math.min(peak, allowCap).toFixed(2));
        this.callbacks.onSyncQuickTuning?.();
      }
    }

    _cellColor(val) {
      if (this.activeMapTab === 'afr') {
        const family = this.physics.getEngineFamily();
        const t = family === 'diesel'
          ? Math.max(0, Math.min(1, (val - 11.0) / 15.0))
          : Math.max(0, Math.min(1, (val - 10.5) / 6.0));
        const hue = Math.round(205 - t * 195);
        return `hsla(${hue}, 72%, 34%, 0.72)`;
      }
      if (this.activeMapTab === 'ign') {
        const t = Math.max(0, Math.min(1, (val + 5) / 42));
        const hue = Math.round(195 - t * 165);
        return `hsla(${hue}, 75%, 35%, 0.72)`;
      }
      if (this.activeMapTab === 'aux') {
        const auxKind = this.physics.ecu.auxKind;
        const t =
          auxKind === 'rail'
            ? Math.max(0, Math.min(1, (val - 350) / 2150))
            : auxKind === 'pv' || auxKind === 'omp'
            ? Math.max(0, Math.min(1, val / 100))
            : Math.max(0, Math.min(1, (val + 5) / 42));
        const hue = Math.round(205 - t * 175);
        return `hsla(${hue}, 76%, 35%, 0.74)`;
      }
      if (this.activeMapTab === 'pedal') {
        const t = Math.max(0, Math.min(1, val / 100));
        const hue = Math.round(210 - t * 185);
        return `hsla(${hue}, 78%, 35%, 0.74)`;
      }
      const maxB = Math.max(0.5, this.physics.hw.hardwareMaxBoostBar || 2.0);
      const t = Math.max(0, Math.min(1, val / maxB));
      const hue = Math.round(200 - t * 180);
      return `hsla(${hue}, 80%, 36%, 0.75)`;
    }

    renderEcuTable() {
      const ecu = this.physics.ecu;
      const hw = this.physics.hw;
      const family = this.physics.getEngineFamily();
      const isTwoStroke = family === 'twostroke';
      const auxKind = ecu.auxKind || EngineSim.getAuxKindForFamily(family);
      ecu.auxKind = auxKind;
      const hasBooster = hw.hasTurbo || hw.hasSuper;

      // Adapt map tab labels & visibility cleanly to the active engine (2-strokes edit CDI Ign + Power-Valve alongside 2T carb)
      if (this.ecuTabAfr) {
        this.ecuTabAfr.style.display = isTwoStroke ? 'none' : '';
        this.ecuTabAfr.textContent = family === 'diesel' ? 'Diesel-AFR (Ruß-Grenze)' : 'Ziel-AFR';
      }
      if (this.ecuTabIgn) {
        this.ecuTabIgn.style.display = '';
        this.ecuTabIgn.textContent = family === 'diesel'
          ? 'Spritzbeginn (SOI °)'
          : isTwoStroke
          ? 'CDI-Zündung (°)'
          : 'Zündwinkel (°)';
      }
      if (this.ecuTabBoost) {
        this.ecuTabBoost.style.display = isTwoStroke && !hasBooster ? 'none' : '';
        this.ecuTabBoost.textContent = hasBooster
          ? family === 'diesel'
            ? 'VTG / Ladedruck (bar)'
            : 'Ladedruck (bar)'
          : 'Ladedruck (Sauger)';
      }
      if (this.ecuTabAux) {
        this.ecuTabAux.style.display = '';
        this.ecuTabAux.textContent =
          auxKind === 'rail'
            ? 'Raildruck (bar)'
            : auxKind === 'pv'
            ? 'Auslassschieber (%)'
            : auxKind === 'omp'
            ? 'OMP Öldosierung (%)'
            : 'VVT Nockenwelle (°)';
      }
      if (this.ecuTabPedal) {
        this.ecuTabPedal.style.display = '';
        this.ecuTabPedal.textContent = 'Gaspedal (%)';
      }

      if (isTwoStroke && (this.activeMapTab === 'afr' || (this.activeMapTab === 'boost' && !hasBooster))) {
        this.activeMapTab = 'ign';
      }

      const map = this._getCurrentMap();

      Array.from(this.ecuMapTabs.querySelectorAll('[data-map]')).forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.map === this.activeMapTab);
      });

      const rowAxis =
        this.activeMapTab === 'boost'
          ? ecu.throttleRowsPct
          : this.activeMapTab === 'pedal'
          ? ecu.pedalRowsPct
          : ecu.loadRowsKpa;
      const rowUnit =
        this.activeMapTab === 'boost' || this.activeMapTab === 'pedal' ? '%' : 'kPa';
      const cornerLabel =
        this.activeMapTab === 'pedal' ? 'Pedal \\ RPM' : this.activeMapTab === 'boost' ? 'Gas \\ RPM' : 'Last \\ RPM';

      let html = `<thead><tr><th class="ecu-corner-select" title="Klicken: Ganzes Kennfeld auswählen">${cornerLabel}</th>`;
      for (let c = 0; c < 8; c++) {
        html += `<th class="ecu-col-header" data-col="${c}" title="Klicken: Ganze Spalte (${ecu.rpmCols[c]} U/min) auswählen">${ecu.rpmCols[c]}</th>`;
      }
      html += '</tr></thead><tbody>';

      // Display high load at top (row 7 down to 0)
      for (let r = 7; r >= 0; r--) {
        html += `<tr><th class="ecu-row-header" data-row="${r}" title="Klicken: Ganze Zeile (${rowAxis[r]} ${rowUnit}) auswählen">${rowAxis[r]} ${rowUnit}</th>`;
        for (let c = 0; c < 8; c++) {
          const val = map[r][c];
          const isSel = this.selectedCells.has(`${r},${c}`);
          const display =
            this.activeMapTab === 'boost' ? val.toFixed(2) : this.activeMapTab === 'afr' ? val.toFixed(1) : val;
          html += `<td data-r="${r}" data-c="${c}" class="ecu-cell${isSel ? ' selected' : ''}" style="background:${this._cellColor(val)}">${display}</td>`;
        }
        html += '</tr>';
      }
      html += '</tbody>';
      this.ecuTableEl.innerHTML = html;

      // Corner = Select All 64 cells
      const cornerEl = this.ecuTableEl.querySelector('.ecu-corner-select');
      if (cornerEl) {
        cornerEl.addEventListener('click', () => this._selectAllCells());
      }
      // Column header = Select whole column
      this.ecuTableEl.querySelectorAll('.ecu-col-header').forEach((th) => {
        th.addEventListener('click', (e) => {
          const col = Number(th.dataset.col);
          if (!e.ctrlKey && !e.metaKey) this.selectedCells.clear();
          for (let r = 0; r < 8; r++) this.selectedCells.add(`${r},${col}`);
          this.selectedCell = { r: 4, c: col };
          this._updateSelectionUI(map, rowAxis, rowUnit, ecu, family, auxKind, hasBooster);
        });
      });
      // Row header = Select whole row
      this.ecuTableEl.querySelectorAll('.ecu-row-header').forEach((th) => {
        th.addEventListener('click', (e) => {
          const row = Number(th.dataset.row);
          if (!e.ctrlKey && !e.metaKey) this.selectedCells.clear();
          for (let c = 0; c < 8; c++) this.selectedCells.add(`${row},${c}`);
          this.selectedCell = { r: row, c: 4 };
          this._updateSelectionUI(map, rowAxis, rowUnit, ecu, family, auxKind, hasBooster);
        });
      });

      // Cell click, Shift-range, Ctrl-toggle & touch/mouse drag multi-selection (Pointer Events — fixes #26 & #37!)
      this.ecuTableEl.querySelectorAll('.ecu-cell').forEach((td) => {
        const rIdx = Number(td.dataset.r);
        const cIdx = Number(td.dataset.c);
        td.tabIndex = 0;
        td.setAttribute('role', 'gridcell');
        td.setAttribute('aria-label', `${rowAxis[rIdx]}${rowUnit}, ${ecu.rpmCols[cIdx]} U/min: ${map[rIdx][cIdx]}`);
        td.addEventListener('keydown', (e) => {
          const rCur = Number(td.dataset.r);
          const cCur = Number(td.dataset.c);
          let nr = rCur;
          let nc = cCur;
          if (e.key === 'ArrowUp') nr = Math.min(7, rCur + 1);
          else if (e.key === 'ArrowDown') nr = Math.max(0, rCur - 1);
          else if (e.key === 'ArrowLeft') nc = Math.max(0, cCur - 1);
          else if (e.key === 'ArrowRight') nc = Math.min(7, cCur + 1);
          else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.selectedCells.clear();
            this.selectedCells.add(`${rCur},${cCur}`);
            this.selectedCell = { r: rCur, c: cCur };
            this._updateSelectionUI(map, rowAxis, rowUnit, ecu, family, auxKind, hasBooster);
            if (this.ecuCellInput) this.ecuCellInput.focus();
            return;
          } else return;
          e.preventDefault();
          const nextTd = this.ecuTableEl.querySelector(`.ecu-cell[data-r="${nr}"][data-c="${nc}"]`);
          if (nextTd) {
            this.selectedCells.clear();
            this.selectedCells.add(`${nr},${nc}`);
            this.selectedCell = { r: nr, c: nc };
            this._updateSelectionUI(map, rowAxis, rowUnit, ecu, family, auxKind, hasBooster);
            nextTd.focus();
          }
        });

        td.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if (e.pointerType === 'touch' && td.releasePointerCapture) {
            try { td.releasePointerCapture(e.pointerId); } catch (_err) {}
          }
          e.preventDefault();
          if (td.focus) td.focus({ preventScroll: true });
          const r = Number(td.dataset.r);
          const c = Number(td.dataset.c);
          const key = `${r},${c}`;

          if (e.shiftKey && this.selectedCell) {
            const rMin = Math.min(this.selectedCell.r, r);
            const rMax = Math.max(this.selectedCell.r, r);
            const cMin = Math.min(this.selectedCell.c, c);
            const cMax = Math.max(this.selectedCell.c, c);
            if (!e.ctrlKey && !e.metaKey) this.selectedCells.clear();
            for (let rr = rMin; rr <= rMax; rr++) {
              for (let cc = cMin; cc <= cMax; cc++) {
                this.selectedCells.add(`${rr},${cc}`);
              }
            }
            this._isDraggingCells = false;
          } else if (e.ctrlKey || e.metaKey) {
            if (this.selectedCells.has(key) && this.selectedCells.size > 1) {
              this.selectedCells.delete(key);
            } else {
              this.selectedCells.add(key);
            }
            this.selectedCell = { r, c };
            this._isDraggingCells = false;
          } else {
            this.selectedCells.clear();
            this.selectedCells.add(key);
            this.selectedCell = { r, c };
            this._dragAnchor = { r, c };
            this._isDraggingCells = true;
          }
          this._updateSelectionUI(map, rowAxis, rowUnit, ecu, family, auxKind, hasBooster);
        });

        td.addEventListener('pointerenter', () => {
          if (!this._isDraggingCells || !this._dragAnchor) return;
          const r = Number(td.dataset.r);
          const c = Number(td.dataset.c);
          const rMin = Math.min(this._dragAnchor.r, r);
          const rMax = Math.max(this._dragAnchor.r, r);
          const cMin = Math.min(this._dragAnchor.c, c);
          const cMax = Math.max(this._dragAnchor.c, c);
          this.selectedCells.clear();
          for (let rr = rMin; rr <= rMax; rr++) {
            for (let cc = cMin; cc <= cMax; cc++) {
              this.selectedCells.add(`${rr},${cc}`);
            }
          }
          this.selectedCell = { r, c };
          this._updateSelectionUI(map, rowAxis, rowUnit, ecu, family, auxKind, hasBooster);
        });
      });

      this._updateSelectionUI(map, rowAxis, rowUnit, ecu, family, auxKind, hasBooster);
      this.renderBuildHealth();
    }

    _selectAllCells() {
      this.selectedCells.clear();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          this.selectedCells.add(`${r},${c}`);
        }
      }
      this.selectedCell = { r: 4, c: 4 };
      this.renderEcuTable();
    }

    _updateSelectionUI(map, rowAxis, rowUnit, ecu, family, auxKind, hasBooster) {
      if (this.ecuTableEl) {
        this.ecuTableEl.querySelectorAll('.ecu-cell').forEach((td) => {
          const isSel = this.selectedCells.has(`${td.dataset.r},${td.dataset.c}`);
          td.classList.toggle('selected', isSel);
        });
      }
      const { r, c } = this.selectedCell;
      const curVal = map[r][c];
      let mapTitle = 'Ziel-AFR';
      if (this.activeMapTab === 'afr') {
        mapTitle = family === 'diesel' ? 'Diesel-AFR (Ruß-Grenze)' : 'Ziel-AFR';
      } else if (this.activeMapTab === 'ign') {
        mapTitle = family === 'diesel' ? 'Spritzbeginn SOI (° v.OT)' : 'Zündwinkel (° v.OT)';
      } else if (this.activeMapTab === 'boost') {
        mapTitle = hasBooster ? 'Ziel-Boost (bar)' : 'Ziel-Boost (Sauger = 0)';
      } else if (this.activeMapTab === 'aux') {
        mapTitle =
          auxKind === 'rail'
            ? 'Raildruck (bar)'
            : auxKind === 'pv'
            ? 'Auslassschieber (%)'
            : auxKind === 'omp'
            ? 'OMP Öldosierung (%)'
            : 'VVT Nockenwelle (°)';
      } else if (this.activeMapTab === 'pedal') {
        mapTitle = 'E-Gas Gaspedal (%)';
      }
      const count = this.selectedCells.size;
      if (count >= 64) {
        this.ecuCellLabel.textContent = `${mapTitle} • Ganzes Kennfeld (64 Zellen)`;
      } else if (count > 1) {
        this.ecuCellLabel.textContent = `${mapTitle} • ${count} Zellen ausgewählt`;
      } else {
        this.ecuCellLabel.textContent = `${mapTitle} @ ${ecu.rpmCols[c]} U/min • ${rowAxis[r]} ${rowUnit}`;
      }
      this.ecuCellInput.step = String(this._getStepSize());
      this.ecuCellInput.value = String(curVal);
    }

    _nudgeSelectedCell(dir) {
      const map = this._getCurrentMap();
      const step = dir * this._getStepSize();
      this.selectedCells.forEach((key) => {
        const [r, c] = key.split(',').map(Number);
        map[r][c] = this._clampMapValue(map[r][c] + step);
      });
      this._syncBoostTuningFromMap();
      this.renderEcuTable();
    }

    _nudgeRow(dir) {
      const map = this._getCurrentMap();
      const r = this.selectedCell.r;
      const step = this._getStepSize();
      for (let c = 0; c < 8; c++) {
        map[r][c] = this._clampMapValue(map[r][c] + dir * step);
      }
      this._syncBoostTuningFromMap();
      this.renderEcuTable();
    }

    _smoothCurrentMap() {
      const map = this._getCurrentMap();
      const copy = map.map((row) => row.slice());
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          let sum = copy[r][c] * 2;
          let count = 2;
          if (r > 0) { sum += copy[r - 1][c]; count++; }
          if (r < 7) { sum += copy[r + 1][c]; count++; }
          if (c > 0) { sum += copy[r][c - 1]; count++; }
          if (c < 7) { sum += copy[r][c + 1]; count++; }
          map[r][c] = this._clampMapValue(sum / count);
        }
      }
      this._syncBoostTuningFromMap();
      this.renderEcuTable();
    }

    _applyEcuMacroPreset(mode) {
      if (this.callbacks.onBeforeDestructiveAction) {
        this.callbacks.onBeforeDestructiveAction();
      }
      const p = this.physics;
      const ecu = p.ecu;
      const hw = p.hw;
      const family = p.getEngineFamily();
      const prevCarb = ecu.carb ? JSON.parse(JSON.stringify(ecu.carb)) : null;
      const fresh = EngineSim.createDefaultEcu(p.preset);
      const maxB = hw.hardwareMaxBoostBar || 0;
      const maxLimitCap = Math.max(hw.safeRpmLimit + 1400, p.preset.maxRpm + 1000);
      const bumpRpm = (delta) => {
        ecu.revLimiterRpm = Math.min(maxLimitCap, Math.round((p.preset.redlineRpm + delta) / 100) * 100);
        p.tuning.redlineRpm = ecu.revLimiterRpm;
      };
      const setBoostTarget = (mult, overboost, exp) => {
        const allow = maxB > 0 ? overboost : 0;
        ecu.overboostAllow = allow;
        const peak = maxB > 0 ? Number((maxB * mult + allow).toFixed(2)) : 0;
        p.tuning.maxBoostBar = peak;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const rpmFrac = c / 7;
            const spoolShape = 0.52 + 0.48 * Math.sin(Math.min(1, rpmFrac * 1.35) * (Math.PI / 2));
            ecu.boostMap[r][c] = Number((peak * Math.pow(r / 7, exp) * spoolShape).toFixed(2));
          }
        }
      };

      // Store previous fuel on physics so switching engines never leaks state across engines (fixes #35 & #155!)
      const isE85Mode = mode === 'e85' || mode === 'stage4_e85' || mode === 'e85_street' || mode === 'e85_race';
      if (isE85Mode) {
        if (p.parts.fuelType !== 'e85') {
          p._prevFuelBeforeE85 = p.parts.fuelType;
        }
      } else if (p._prevFuelBeforeE85 && p.parts.fuelType === 'e85') {
        p.equipPart('fuelType', p._prevFuelBeforeE85);
        p._prevFuelBeforeE85 = null;
      }

      // Reset FULL ECU state cleanly from defaults before applying any macro preset (fixes #19!)
      Object.assign(ecu, JSON.parse(JSON.stringify(fresh)));
      ecu.afrMap = fresh.afrMap.map((row) => row.slice());
      ecu.ignMap = fresh.ignMap.map((row) => row.slice());
      ecu.auxMap = fresh.auxMap.map((row) => row.slice());
      ecu.pedalMap = fresh.pedalMap.map((row) => row.slice());
      ecu.revLimiterRpm = p.preset.redlineRpm;
      ecu.idleRpm = p.preset.idleRpm;
      p.tuning.redlineRpm = ecu.revLimiterRpm;
      ecu.calibrationGain = 1.0;
      ecu.overboostAllow = 0.0;

      if (mode === 'stock') {
        Object.assign(ecu, fresh);
        setBoostTarget(0.92, 0.0, 1.15);
      } else if (family === 'diesel') {
        ecu.launchControl.enabled = false;
        ecu.overrun.enabled = false;
        ecu.antilag.mode = 'off';
        if (mode === 'eco_tow') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.min(28.0, fresh.afrMap[r][c] + 1.4).toFixed(1));
              ecu.ignMap[r][c] = fresh.ignMap[r][c] + 2;
              ecu.auxMap[r][c] = Math.min(2400, fresh.auxMap[r][c] + 120);
              ecu.pedalMap[r][c] = Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 1.04) * 100);
            }
          }
          setBoostTarget(0.9, 0.0, 1.1);
          ecu.calibrationGain = 0.98;
          ecu.diesel = { rollingCoal: false, smokeIntensity: 0.0, popcornLimiter: false, lowEndFueling: 0.1 };
          ecu.revLimiterType = 'soft';
        } else if (mode === 'stage1') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(14.2, fresh.afrMap[r][c] - 1.5).toFixed(1));
              ecu.ignMap[r][c] = fresh.ignMap[r][c] + 3;
              ecu.auxMap[r][c] = Math.min(2400, Math.round(fresh.auxMap[r][c] * 1.08));
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.88) * 100));
            }
          }
          bumpRpm(100);
          setBoostTarget(1.0, 0.12, 1.02);
          ecu.calibrationGain = 1.08;
          ecu.diesel = { rollingCoal: false, smokeIntensity: 0.14, popcornLimiter: false, lowEndFueling: 0.25 };
          ecu.revLimiterType = 'soft';
        } else if (mode === 'stage2') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(13.2, fresh.afrMap[r][c] - 2.6).toFixed(1));
              ecu.ignMap[r][c] = fresh.ignMap[r][c] + 4;
              ecu.auxMap[r][c] = Math.min(2500, Math.round(fresh.auxMap[r][c] * 1.14));
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.82) * 100));
            }
          }
          bumpRpm(250);
          setBoostTarget(1.0, 0.25, 0.96);
          ecu.calibrationGain = 1.16;
          ecu.diesel = { rollingCoal: true, smokeIntensity: 0.3, popcornLimiter: false, lowEndFueling: 0.42 };
          ecu.revLimiterType = 'soft';
        } else if (mode === 'stage3') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(12.2, fresh.afrMap[r][c] - 3.6).toFixed(1));
              ecu.ignMap[r][c] = Math.min(28, fresh.ignMap[r][c] + 5);
              ecu.auxMap[r][c] = Math.min(2650, Math.round(fresh.auxMap[r][c] * 1.2));
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.78) * 100));
            }
          }
          bumpRpm(500);
          setBoostTarget(1.0, 0.42, 0.92);
          ecu.calibrationGain = 1.26;
          ecu.diesel = { rollingCoal: true, smokeIntensity: 0.48, popcornLimiter: true, lowEndFueling: 0.58 };
          ecu.revLimiterType = 'hard';
        } else if (mode === 'stage4') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(11.3, fresh.afrMap[r][c] - 4.5).toFixed(1));
              ecu.ignMap[r][c] = Math.min(30, fresh.ignMap[r][c] + 6);
              ecu.auxMap[r][c] = Math.min(2800, Math.round(fresh.auxMap[r][c] * 1.28));
              ecu.pedalMap[r][c] = ecu.pedalRowsPct[r];
            }
          }
          bumpRpm(750);
          setBoostTarget(1.0, 0.6, 0.88);
          ecu.calibrationGain = 1.38;
          ecu.diesel = { rollingCoal: true, smokeIntensity: 0.72, popcornLimiter: true, lowEndFueling: 0.75 };
          ecu.revLimiterType = 'hard';
        } else if (mode === 'popcorn') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(12.8, fresh.afrMap[r][c] - 2.8).toFixed(1));
              ecu.ignMap[r][c] = fresh.ignMap[r][c] + 4;
              ecu.auxMap[r][c] = Math.min(2550, Math.round(fresh.auxMap[r][c] * 1.12));
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.8) * 100));
            }
          }
          bumpRpm(200);
          setBoostTarget(1.0, 0.25, 0.95);
          ecu.calibrationGain = 1.16;
          ecu.diesel = { rollingCoal: true, smokeIntensity: 0.62, popcornLimiter: true, lowEndFueling: 0.65 };
          ecu.revLimiterType = 'hard';
        } else if (mode === 'rolling_coal') {
          for (let r = 0; r < 8; r++) {
            const loadFrac = r / 7;
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(10.6, 17.5 - loadFrac * 6.8).toFixed(1));
              ecu.ignMap[r][c] = Math.max(-2, fresh.ignMap[r][c] - 2);
              ecu.auxMap[r][c] = Math.round(fresh.auxMap[r][c] * (c < 3 ? 0.82 : 1.08));
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.72) * 100));
            }
          }
          bumpRpm(250);
          setBoostTarget(1.0, 0.3, 0.92);
          ecu.calibrationGain = 1.2;
          ecu.diesel = { rollingCoal: true, smokeIntensity: 1.0, popcornLimiter: true, lowEndFueling: 0.95 };
          ecu.revLimiterType = 'hard';
        } else if (mode === 'pulling') {
          bumpRpm(850);
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(11.0, fresh.afrMap[r][c] - 4.8).toFixed(1));
              ecu.ignMap[r][c] = Math.min(30, fresh.ignMap[r][c] + 6);
              ecu.auxMap[r][c] = Math.min(2800, Math.round(fresh.auxMap[r][c] * 1.32));
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.75) * 100));
            }
          }
          setBoostTarget(1.0, 0.75, 0.86);
          ecu.calibrationGain = 1.46;
          ecu.diesel = { rollingCoal: true, smokeIntensity: 0.92, popcornLimiter: true, lowEndFueling: 0.9 };
          ecu.revLimiterType = 'hard';
        }
      } else if (family === 'twostroke') {
        if (mode === 'enduro') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number((fresh.afrMap[r][c] + 0.3).toFixed(1));
              ecu.auxMap[r][c] = Math.min(100, fresh.auxMap[r][c] + (c >= 2 && c <= 5 ? 25 : 5));
              ecu.pedalMap[r][c] = Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.96) * 100);
            }
          }
          setBoostTarget(1.0, 0.0, 1.05);
          ecu.twostroke = { premixRatio: 45, oilSmokeIntensity: 0.32, powerValveEnabled: true };
        } else if (mode === 'stage1') {
          bumpRpm(300);
          setBoostTarget(1.0, 0.1, 1.0);
          ecu.calibrationGain = 1.08;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(12.0, fresh.afrMap[r][c] - 0.3).toFixed(1));
              ecu.ignMap[r][c] = Math.min(34, fresh.ignMap[r][c] + 2);
              ecu.auxMap[r][c] = Math.min(100, fresh.auxMap[r][c] + 10);
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.84) * 100));
            }
          }
          ecu.twostroke = { premixRatio: 40, oilSmokeIntensity: 0.38, powerValveEnabled: true };
        } else if (mode === 'stage2') {
          bumpRpm(550);
          setBoostTarget(1.0, 0.2, 0.95);
          ecu.calibrationGain = 1.16;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(11.7, fresh.afrMap[r][c] - 0.5).toFixed(1));
              ecu.ignMap[r][c] = Math.min(36, fresh.ignMap[r][c] + (c < 6 ? 4 : 1));
              ecu.auxMap[r][c] = c >= 4 ? 100 : c >= 3 ? 68 : 0;
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.8) * 100));
            }
          }
          ecu.twostroke = { premixRatio: 36, oilSmokeIntensity: 0.45, powerValveEnabled: true };
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = 0.7;
        } else if (mode === 'stage3') {
          bumpRpm(850);
          setBoostTarget(1.0, 0.32, 0.92);
          ecu.calibrationGain = 1.26;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(11.4, fresh.afrMap[r][c] - 0.7).toFixed(1));
              ecu.ignMap[r][c] = Math.min(38, fresh.ignMap[r][c] + (c < 6 ? 5 : 3));
              ecu.auxMap[r][c] = c >= 3 ? 100 : 25;
              ecu.pedalMap[r][c] = ecu.pedalRowsPct[r];
            }
          }
          ecu.twostroke = { premixRatio: 32, oilSmokeIntensity: 0.55, powerValveEnabled: true };
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = 0.85;
          ecu.revLimiterType = 'soft';
        } else if (mode === 'stage4') {
          bumpRpm(1200);
          setBoostTarget(1.0, 0.45, 0.88);
          ecu.calibrationGain = 1.38;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(11.2, fresh.afrMap[r][c] - 0.9).toFixed(1));
              ecu.ignMap[r][c] = Math.min(39, fresh.ignMap[r][c] + 6);
              ecu.auxMap[r][c] = c >= 2 ? 100 : 35;
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.75) * 100));
            }
          }
          ecu.twostroke = { premixRatio: 28, oilSmokeIntensity: 0.65, powerValveEnabled: true };
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = 0.95;
          ecu.revLimiterType = 'soft';
        } else if (mode === 'mx_race') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(11.6, fresh.afrMap[r][c] - 0.5).toFixed(1));
              ecu.ignMap[r][c] = Math.min(34, fresh.ignMap[r][c] + (c < 6 ? 4 : -2));
              ecu.auxMap[r][c] = c >= 4 ? 100 : c >= 3 ? 65 : 0;
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.78) * 100));
            }
          }
          setBoostTarget(1.0, 0.0, 1.05);
          ecu.calibrationGain = 1.18;
          ecu.twostroke = { premixRatio: 35, oilSmokeIntensity: 0.52, powerValveEnabled: true };
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = 0.72;
        } else if (mode === 'overrev') {
          bumpRpm(700);
          setBoostTarget(1.0, 0.0, 1.05);
          ecu.calibrationGain = 1.14;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.ignMap[r][c] = Math.min(32, fresh.ignMap[r][c] + (c >= 5 ? 6 : 2));
              ecu.auxMap[r][c] = c >= 3 ? 100 : 15;
            }
          }
          ecu.revLimiterType = 'soft';
        } else if (mode === 'oil_smoke') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(11.0, fresh.afrMap[r][c] - 1.2).toFixed(1));
            }
          }
          setBoostTarget(1.0, 0.0, 1.05);
          ecu.twostroke = { premixRatio: 22, oilSmokeIntensity: 0.94, powerValveEnabled: true };
        }
      } else if (family === 'rotary') {
        if (mode === 'stage1') {
          bumpRpm(300);
          setBoostTarget(1.0, 0.12, 1.0);
          ecu.calibrationGain = 1.08;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(10.8, fresh.afrMap[r][c] - 0.2).toFixed(1));
              ecu.ignMap[r][c] = Math.min(34, fresh.ignMap[r][c] + 2);
              ecu.auxMap[r][c] = Math.min(100, fresh.auxMap[r][c] + 6);
            }
          }
        } else if (mode === 'stage2') {
          bumpRpm(500);
          ecu.rotary.portStyle = 'street';
          setBoostTarget(1.0, 0.25, 0.96);
          ecu.calibrationGain = 1.16;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(10.8, fresh.afrMap[r][c] - 0.3).toFixed(1));
              ecu.ignMap[r][c] = Math.min(36, fresh.ignMap[r][c] + 4);
              ecu.auxMap[r][c] = Math.min(100, fresh.auxMap[r][c] + 12);
            }
          }
          ecu.overrun = { enabled: true, crackleIntensity: 0.85, minRpm: p.preset.idleRpm + 700, timingDeg: -16 };
        } else if (mode === 'stage3') {
          bumpRpm(800);
          ecu.rotary.portStyle = 'bridge';
          setBoostTarget(1.0, 0.4, 0.92);
          ecu.calibrationGain = 1.26;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(10.5, fresh.afrMap[r][c] - 0.5).toFixed(1));
              ecu.ignMap[r][c] = Math.min(38, fresh.ignMap[r][c] + 5);
              ecu.auxMap[r][c] = Math.min(100, fresh.auxMap[r][c] + 18);
              ecu.pedalMap[r][c] = ecu.pedalRowsPct[r];
            }
          }
          ecu.overrun = { enabled: true, crackleIntensity: 0.95, minRpm: p.preset.idleRpm + 550, timingDeg: -18 };
          ecu.revLimiterType = 'hard';
        } else if (mode === 'stage4') {
          bumpRpm(1200);
          ecu.rotary.portStyle = 'bridge';
          setBoostTarget(1.0, 0.58, 0.88);
          ecu.calibrationGain = 1.38;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.afrMap[r][c] = Number(Math.max(10.4, fresh.afrMap[r][c] - 0.7).toFixed(1));
              ecu.ignMap[r][c] = Math.min(40, fresh.ignMap[r][c] + 6);
              ecu.auxMap[r][c] = Math.min(100, fresh.auxMap[r][c] + 26);
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.76) * 100));
            }
          }
          ecu.overrun = { enabled: true, crackleIntensity: 1.0, minRpm: p.preset.idleRpm + 450, timingDeg: -22 };
          ecu.antilag.mode = hw.hasTurbo ? 'street' : 'off';
          ecu.flatFootShift = true;
          ecu.revLimiterType = 'hard';
        } else if (mode === 'e85') {
          p.equipPart('fuelType', 'e85');
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.ignMap[r][c] = Math.min(40, fresh.ignMap[r][c] + 5);
              ecu.afrMap[r][c] = Number(Math.max(9.2, fresh.afrMap[r][c] * 0.72).toFixed(1));
            }
          }
          setBoostTarget(1.0, 0.35, 0.94);
          ecu.calibrationGain = 1.24;
        } else if (mode === 'pops' || mode === 'als_rally') {
          if (mode === 'als_rally') setBoostTarget(1.0, 0.35, 0.92);
          else setBoostTarget(1.0, 0.0, 1.05);
          ecu.overrun = { enabled: true, crackleIntensity: 1.0, minRpm: p.preset.idleRpm + 600, timingDeg: -18 };
          ecu.antilag.mode = mode === 'als_rally' && hw.hasTurbo ? 'rally' : hw.hasTurbo ? 'street' : 'off';
          ecu.revLimiterType = 'hard';
        }
      } else {
        // Gasoline 4-stroke modes (Stage 1..4 + Eco/E85/Pops/ALS/Valet)
        if (mode === 'eco') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              if (ecu.loadRowsKpa[r] <= 80) ecu.afrMap[r][c] = 15.5;
              ecu.pedalMap[r][c] = Math.round(ecu.pedalRowsPct[r] * 0.85);
              ecu.auxMap[r][c] = Math.round(fresh.auxMap[r][c] * 0.75);
            }
          }
          setBoostTarget(0.65, 0.0, 1.3);
          ecu.calibrationGain = 0.95;
          ecu.overrun.crackleIntensity = 0;
          ecu.antilag.mode = 'off';
        } else if (mode === 'stage1') {
          bumpRpm(200);
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.ignMap[r][c] = Math.min(40, fresh.ignMap[r][c] + 2);
              ecu.afrMap[r][c] = Number(Math.max(11.0, fresh.afrMap[r][c] - 0.3).toFixed(1));
              ecu.auxMap[r][c] = Math.min(40, fresh.auxMap[r][c] + 4);
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.86) * 100));
            }
          }
          setBoostTarget(1.0, 0.14, 1.02);
          ecu.calibrationGain = 1.08;
        } else if (mode === 'stage2') {
          bumpRpm(450);
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.ignMap[r][c] = Math.min(42, fresh.ignMap[r][c] + 4);
              ecu.afrMap[r][c] = Number(Math.max(10.8, fresh.afrMap[r][c] - 0.5).toFixed(1));
              ecu.auxMap[r][c] = Math.min(42, fresh.auxMap[r][c] + 6);
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.82) * 100));
            }
          }
          setBoostTarget(1.0, 0.28, 0.96);
          ecu.calibrationGain = 1.16;
          ecu.flatFootShift = true;
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = Math.max(0.55, ecu.overrun.crackleIntensity);
        } else if (mode === 'stage3') {
          bumpRpm(800);
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.ignMap[r][c] = Math.min(43, fresh.ignMap[r][c] + 5);
              ecu.afrMap[r][c] = Number(Math.max(10.6, fresh.afrMap[r][c] - 0.7).toFixed(1));
              ecu.auxMap[r][c] = Math.min(44, fresh.auxMap[r][c] + 9);
              ecu.pedalMap[r][c] = ecu.pedalRowsPct[r];
            }
          }
          setBoostTarget(1.0, 0.42, 0.92);
          ecu.calibrationGain = 1.26;
          ecu.flatFootShift = true;
          ecu.launchControl.enabled = true;
          ecu.launchControl.boostTargetBar = Math.min(p.tuning.maxBoostBar || 0.8, Math.max(0.5, (p.tuning.maxBoostBar || 0.8) * 0.82));
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = Math.max(0.7, ecu.overrun.crackleIntensity);
        } else if (mode === 'stage4') {
          bumpRpm(1200);
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.ignMap[r][c] = Math.min(44, fresh.ignMap[r][c] + 7);
              ecu.afrMap[r][c] = Number(Math.max(10.4, fresh.afrMap[r][c] - 0.9).toFixed(1));
              ecu.auxMap[r][c] = Math.min(45, fresh.auxMap[r][c] + 12);
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.76) * 100));
            }
          }
          setBoostTarget(1.0, 0.6, 0.88);
          ecu.calibrationGain = 1.38;
          ecu.flatFootShift = true;
          ecu.antilag.mode = hw.hasTurbo ? 'street' : 'off';
          ecu.launchControl.enabled = true;
          ecu.launchControl.boostTargetBar = Math.min(p.tuning.maxBoostBar || 1.0, Math.max(0.6, (p.tuning.maxBoostBar || 1.0) * 0.9));
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = 0.92;
          ecu.overrun.timingDeg = -16;
          ecu.revLimiterType = 'hard';
        } else if (mode === 'stage4_e85') {
          p.equipPart('fuelType', 'e85');
          bumpRpm(1300);
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.ignMap[r][c] = Math.min(45, fresh.ignMap[r][c] + 8);
              ecu.afrMap[r][c] = Number(Math.max(9.2, fresh.afrMap[r][c] * 0.71).toFixed(1));
              ecu.auxMap[r][c] = Math.min(45, fresh.auxMap[r][c] + 14);
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.75) * 100));
            }
          }
          setBoostTarget(1.0, 0.72, 0.86);
          ecu.calibrationGain = 1.46;
          ecu.flatFootShift = true;
          ecu.antilag.mode = hw.hasTurbo ? 'rally' : 'off';
          ecu.launchControl.enabled = true;
          ecu.launchControl.boostTargetBar = Math.min(p.tuning.maxBoostBar || 1.0, Math.max(0.6, (p.tuning.maxBoostBar || 1.0) * 0.92));
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = 1.0;
          ecu.overrun.timingDeg = -18;
          ecu.revLimiterType = 'hard';
        } else if (mode === 'e85') {
          p.equipPart('fuelType', 'e85');
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.ignMap[r][c] = Math.min(42, fresh.ignMap[r][c] + 6);
              ecu.afrMap[r][c] = Number(Math.max(9.2, fresh.afrMap[r][c] * 0.72).toFixed(1));
            }
          }
          setBoostTarget(1.0, 0.25, 0.95);
          ecu.calibrationGain = 1.22;
        } else if (mode === 'pops') {
          setBoostTarget(1.0, 0.0, 1.05);
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = 1.0;
          ecu.overrun.timingDeg = -18;
          ecu.antilag.mode = hw.hasTurbo ? 'street' : 'off';
          ecu.revLimiterType = 'hard';
        } else if (mode === 'als_rally') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.ignMap[r][c] = Math.min(42, fresh.ignMap[r][c] + 3);
              ecu.pedalMap[r][c] = Math.min(100, Math.round(Math.pow(ecu.pedalRowsPct[r] / 100, 0.78) * 100));
            }
          }
          setBoostTarget(1.0, 0.35, 0.92);
          ecu.calibrationGain = 1.2;
          ecu.antilag.mode = hw.hasTurbo ? 'rally' : 'off';
          ecu.antilag.retardDeg = -22;
          ecu.flatFootShift = true;
          ecu.launchControl.enabled = true;
          ecu.launchControl.boostTargetBar = Math.min(p.tuning.maxBoostBar || 0.8, Math.max(0.5, (p.tuning.maxBoostBar || 0.8) * 0.9));
          ecu.overrun.enabled = true;
          ecu.overrun.crackleIntensity = 0.95;
        } else if (mode === 'valet') {
          const minRev = Math.max(1200, Math.round((p.preset.idleRpm + 600) / 100) * 100);
          ecu.revLimiterRpm = Math.max(minRev, Math.min(p.preset.redlineRpm, 4000));
          p.tuning.redlineRpm = ecu.revLimiterRpm;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              ecu.pedalMap[r][c] = Math.round(ecu.pedalRowsPct[r] * 0.55);
            }
          }
          setBoostTarget(maxB > 0 ? Math.min(1, 0.25 / maxB) : 0, 0, 1.0);
          ecu.calibrationGain = 0.58;
          ecu.launchControl.enabled = false;
          ecu.overrun.enabled = false;
          ecu.overrun.crackleIntensity = 0;
          ecu.antilag.mode = 'off';
        }
      }

      // Keep AFR map stoichiometric when E85 or Methanol remains equipped on a non-E85 macro preset
      if (family !== 'diesel' && !isE85Mode && (p.parts.fuelType === 'e85' || p.parts.fuelType === 'methanol')) {
        const stoichScale = (p.hw && p.hw.stoichAfr ? p.hw.stoichAfr : p.parts.fuelType === 'methanol' ? 6.4 : 9.8) / 14.7;
        const minAfr = p.parts.fuelType === 'methanol' ? 4.2 : 6.8;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            ecu.afrMap[r][c] = Number(Math.max(minAfr, ecu.afrMap[r][c] * stoichScale).toFixed(1));
          }
        }
      }

      // Preserve upgraded/tuned mechanical carburetor setup when applying ECU maps (fixes #136)
      if (family === 'twostroke' || hw.isCarbureted) {
        if (prevCarb) {
          ecu.carb = Object.assign({}, fresh.carb, prevCarb);
        } else {
          const slotId = family === 'twostroke' ? 'twoStrokeCarb' : 'carbSystem';
          const cOpt = EngineSim.findPartOption ? EngineSim.findPartOption(slotId, p.parts[slotId]) : null;
          if (cOpt && cOpt.isCarb) {
            ecu.carb = Object.assign({}, fresh.carb, {
              venturiMm: cOpt.venturiMm || fresh.carb.venturiMm,
              mainJet: cOpt.mainJet || fresh.carb.mainJet,
              pilotJet: cOpt.pilotJet || fresh.carb.pilotJet
            });
          }
        }
      }

      p.tuning.crackleIntensity = ecu.overrun.crackleIntensity;
      p.tuning.revLimiterType = ecu.revLimiterType;
      this.renderAll();
      if (this.callbacks.onHardwareChanged) this.callbacks.onHardwareChanged({ preserveUndo: true });
    }

    renderEcuStrategies() {
      const ecu = this.physics.ecu;
      const hw = this.physics.hw;
      const family = this.physics.getEngineFamily();
      const isDiesel = family === 'diesel';
      const isTwoStroke = family === 'twostroke';
      const isRotary = family === 'rotary';
      const hasBooster = hw.hasTurbo || hw.hasSuper;

      const isCarb = Boolean(hw.isCarbureted);
      const hideEfiWorkbench = isCarb && !isTwoStroke;

      // Hide EFI-only 8x8 ECU map workbench & presets for 4-stroke carbureted engines,
      // while keeping 2-stroke CDI/Power-Valve 8x8 maps & all 9 two-stroke ECU presets visible!
      if (this.ecuGrid) this.ecuGrid.classList.toggle('carb-mode', hideEfiWorkbench);
      if (this.ecuPresetSelect) this.ecuPresetSelect.style.display = hideEfiWorkbench ? 'none' : '';
      if (this.ecuApplyPresetBtn) this.ecuApplyPresetBtn.style.display = hideEfiWorkbench ? 'none' : '';

      if (this.ecuIdleRpm) {
        const idleMax = Math.max(400, ecu.revLimiterRpm - 400);
        const curIdle = Math.max(400, Math.min(idleMax, ecu.idleRpm !== undefined ? ecu.idleRpm : this.physics.preset.idleRpm));
        ecu.idleRpm = curIdle;
        this.ecuIdleRpm.min = 400;
        this.ecuIdleRpm.max = idleMax;
        this.ecuIdleRpm.value = curIdle;
        if (this.ecuIdleRpmVal) this.ecuIdleRpmVal.textContent = `${curIdle} U/min`;
      }
      this.ecuRevLimit.min = Math.max(1200, Math.round((this.physics.preset.idleRpm + 600) / 100) * 100);
      this.ecuRevLimit.max = Math.max(hw.safeRpmLimit + 1500, this.physics.preset.maxRpm + 1000);
      this.ecuRevLimit.value = ecu.revLimiterRpm;
      this.ecuRevLimitVal.textContent = `${ecu.revLimiterRpm} U/min`;

      // Update limiter mode labels for Diesel vs Spark
      const hardOpt = this.ecuLimiterMode.querySelector('option[value="hard"]');
      if (hardOpt) {
        hardOpt.textContent = isDiesel
          ? 'Hardcut (Diesel Popcorn + Rußstoß)'
          : 'Hart (Zündunterbrechung + Flammen)';
      }
      this.ecuLimiterMode.value = ecu.revLimiterType;
      if (this.ecuFlatFoot) this.ecuFlatFoot.checked = Boolean(ecu.flatFootShift);

      // Toggle engine-specific strategy cards cleanly
      if (this.ecuDieselPanel) {
        this.ecuDieselPanel.style.display = isDiesel ? '' : 'none';
        if (isDiesel && ecu.diesel) {
          this.ecuRollingCoalToggle.checked = Boolean(ecu.diesel.rollingCoal);
          const sPct = Math.round((ecu.diesel.smokeIntensity || 0) * 100);
          this.ecuSmokeIntensity.value = sPct;
          this.ecuSmokeIntensityVal.textContent = `${sPct} %`;
          const lPct = Math.round((ecu.diesel.lowEndFueling || 0) * 100);
          this.ecuLowEndFuel.value = lPct;
          this.ecuLowEndFuelVal.textContent = `${lPct} %`;
          this.ecuPopcornToggle.checked = Boolean(ecu.diesel.popcornLimiter || ecu.revLimiterType === 'hard');
        }
      }

      if (this.ecuTwoStrokePanel) {
        this.ecuTwoStrokePanel.style.display = isTwoStroke ? '' : 'none';
        if (isTwoStroke && ecu.twostroke) {
          this.ecuPowerValveToggle.checked = Boolean(ecu.twostroke.powerValveEnabled);
          const oPct = Math.round((ecu.twostroke.oilSmokeIntensity || 0.36) * 100);
          this.ecuTwoStrokeSmoke.value = oPct;
          const ratio = Math.round(55 - (oPct / 100) * 35);
          this.ecuTwoStrokeSmokeVal.textContent = `1:${ratio} (${oPct} %)`;
        }
      }

      if (this.ecuRotaryPanel) {
        this.ecuRotaryPanel.style.display = isRotary ? '' : 'none';
        if (isRotary && ecu.rotary) {
          this.ecuRotaryPort.value = ecu.rotary.portStyle || 'stock';
        }
      }

      // Sync Carburetor switcher dynamically to ONLY options valid for THIS engine!
      if (this.ecuCarbSwitch) {
        this.ecuCarbSwitch.style.display = isTwoStroke || isDiesel ? 'none' : '';
        if (!isTwoStroke && !isDiesel) {
          const fuelCat = EngineSim.PART_CATEGORIES.find((c) => c.groupId === 'fuel');
          const cSlot = fuelCat && fuelCat.slots.find((s) => s.slotId === 'carbSystem');
          if (cSlot) {
            const opts = cSlot.options.filter((o) =>
              EngineSim.isOptionCompatible ? EngineSim.isOptionCompatible('carbSystem', o, this.physics.preset, this.physics.parts) : true
            );
            this.ecuCarbSwitch.innerHTML = opts.map((o) => `<option value="${o.id}">${o.badge} – ${o.name.split('(')[0].trim()}</option>`).join('');
          }
          this.ecuCarbSwitch.value = this.physics.parts.carbSystem || 'efi';
        }
      }
      if (this.ecuCarbPanel) {
        this.ecuCarbPanel.style.display = hw.isCarbureted ? '' : 'none';
        if (hw.isCarbureted && ecu.carb) {
          const c = ecu.carb;
          if (this.carbMainJet) {
            this.carbMainJet.max = String(this._getCarbMainJetMax());
            this.carbMainJet.value = c.mainJet;
            this.carbMainJetVal.textContent = `#${c.mainJet}`;
          }
          if (this.carbPilotJet) {
            const idealJets = this.physics.getIdealJets();
            this.carbPilotJet.max = String(this._getCarbPilotJetMax(idealJets.pilot, c.pilotJet));
            this.carbPilotJet.value = c.pilotJet;
            this.carbPilotJetVal.textContent = `#${c.pilotJet}`;
          }
          if (this.carbNeedle) {
            const names = { 1: 'Pos 1 (Mager)', 2: 'Pos 2', 3: 'Pos 3 (Mitte)', 4: 'Pos 4', 5: 'Pos 5 (Fett)' };
            this.carbNeedle.value = c.needleClip;
            this.carbNeedleVal.textContent = names[c.needleClip] || `Pos ${c.needleClip}`;
          }
          if (this.carbMixture) { this.carbMixture.value = c.mixtureTurns; this.carbMixtureVal.textContent = `${c.mixtureTurns.toFixed(1)} Umdr.`; }
          if (this.carbAccelPump) { this.carbAccelPump.value = c.accelPumpPct; this.carbAccelPumpVal.textContent = `${c.accelPumpPct} %`; }
          if (this.carbVenturi) { this.carbVenturi.value = c.venturiMm; this.carbVenturiVal.textContent = `${c.venturiMm} mm`; }
          if (this.carbFloat) { this.carbFloat.value = c.floatLevelMm; this.carbFloatVal.textContent = `${c.floatLevelMm > 0 ? '+' : ''}${c.floatLevelMm.toFixed(1)} mm`; }
          if (this.carbChoke) {
            this.carbChoke.value = c.chokePct;
            this.carbChokeVal.textContent = c.chokePct === 0 ? '0 % (Aus)' : c.chokePct === 100 ? '100 % (Voll)' : `${c.chokePct} %`;
          }
          if (this.carbTiming) {
            const timingWrap = this.carbTiming.closest('.tuning-item');
            if (timingWrap) timingWrap.style.display = isTwoStroke ? 'none' : '';
            this.carbTiming.value = c.mechAdvanceDeg;
            this.carbTimingVal.textContent = `${c.mechAdvanceDeg}° v.OT`;
          }
          this._updateCarbStatusBadge();
        }
      }

      if (this.ecuLaunchCard) this.ecuLaunchCard.style.display = isDiesel || hw.isCarbureted ? 'none' : '';
      if (this.ecuAlsOverrunCard) this.ecuAlsOverrunCard.style.display = isDiesel || hw.isCarbureted ? 'none' : '';

      const launchMin = Math.max(800, Math.min(1800, (ecu.idleRpm || this.physics.preset.idleRpm) + 200));
      const launchMax = Math.max(launchMin + 200, ecu.revLimiterRpm - 400);
      this.ecuLaunchToggle.disabled = isDiesel;
      this.ecuLaunchToggle.checked = !isDiesel && ecu.launchControl.enabled;
      this.ecuLaunchRpm.disabled = isDiesel;
      this.ecuLaunchRpm.min = launchMin;
      this.ecuLaunchRpm.max = launchMax;
      ecu.launchControl.rpm = Math.max(launchMin, Math.min(launchMax, ecu.launchControl.rpm));
      this.ecuLaunchRpm.value = ecu.launchControl.rpm;
      this.ecuLaunchRpmVal.textContent = isDiesel ? 'Aus (Diesel)' : `${ecu.launchControl.rpm} U/min`;
      this.ecuLaunchRetard.disabled = isDiesel;
      this.ecuLaunchRetard.value = ecu.launchControl.retardDeg;
      this.ecuLaunchRetardVal.textContent = `${ecu.launchControl.retardDeg}°`;
      this.ecuLaunchBoost.disabled = isDiesel || !hasBooster;
      this.ecuLaunchBoost.max = Math.max(0.5, hw.hardwareMaxBoostBar || 0.5);
      this.ecuLaunchBoost.value = hasBooster ? Math.min(hw.hardwareMaxBoostBar, ecu.launchControl.boostTargetBar) : 0;
      this.ecuLaunchBoostVal.textContent = hasBooster ? `${Number(this.ecuLaunchBoost.value).toFixed(2)} bar` : 'Kein Lader';

      const alsUnavailable = isDiesel || !hw.hasTurbo || hw.isCarbureted;
      if (alsUnavailable && ecu.antilag) {
        ecu.antilag.mode = 'off';
      }
      this.ecuAlsMode.disabled = alsUnavailable;
      this.ecuAlsMode.value = alsUnavailable ? 'off' : ecu.antilag.mode;
      this.ecuAlsRetard.disabled = alsUnavailable;
      this.ecuAlsRetard.value = ecu.antilag.retardDeg;
      this.ecuAlsRetardVal.textContent = `${ecu.antilag.retardDeg}°`;

      this.ecuOverrunToggle.disabled = isDiesel;
      this.ecuOverrunToggle.checked = !isDiesel && ecu.overrun.enabled;
      this.ecuOverrunCrackle.disabled = isDiesel;
      this.ecuOverrunCrackle.value = isDiesel ? 0 : Math.round(ecu.overrun.crackleIntensity * 100);
      this.ecuOverrunCrackleVal.textContent = isDiesel ? 'Nicht bei Diesel' : `${Math.round(ecu.overrun.crackleIntensity * 100)} %`;
      this.ecuOverrunTiming.disabled = isDiesel;
      this.ecuOverrunTiming.value = ecu.overrun.timingDeg;
      this.ecuOverrunTimingVal.textContent = `${ecu.overrun.timingDeg}°`;

      // Boost-by-Gear sliders
      this.boostByGearWrap.innerHTML = '';
      if (!hasBooster) {
        this.boostByGearWrap.innerHTML = '<div style="grid-column:1/-1;font-size:11px;color:#64748b;padding:6px 0;">Kein Lader verbaut – Saugmotor nutzt 100 % Drosselklappe pro Gang.</div>';
      } else {
        const gearCount = Math.max(1, this.physics.getMaxGear ? this.physics.getMaxGear() : 6);
        while (ecu.boostByGear.length < gearCount) ecu.boostByGear.push(1.0);
        for (let g = 0; g < gearCount; g++) {
          const pct = Math.round((ecu.boostByGear[g] ?? 1.0) * 100);
          const item = document.createElement('div');
          item.className = 'bbg-item';
          item.innerHTML = `
            <div class="slider-header">
              <label>${g + 1}. Gang</label>
              <span>${pct} %</span>
            </div>
            <input type="range" min="30" max="100" step="5" value="${pct}" />
          `;
          const slider = item.querySelector('input');
          const labelVal = item.querySelector('span');
          slider.addEventListener('input', () => {
            const val = Number(slider.value);
            ecu.boostByGear[g] = val / 100;
            labelVal.textContent = `${val} %`;
          });
          this.boostByGearWrap.appendChild(item);
        }
      }
    }

    updateLiveEcuTelemetry() {
      const p = this.physics;
      const ecu = p.ecu;
      const hw = p.hw;
      const family = p.getEngineFamily();
      const auxKind = ecu.auxKind || EngineSim.getAuxKindForFamily(family);

      if (this.ecuLiveRpm) {
        this.ecuLiveRpm.textContent = `${Math.round(p.rpm)} U/min`;
        this.ecuLiveMap.textContent = `${Math.round(p.manifoldPressureBar * 100)} kPa`;
        if (this.ecuLiveIgnLabel) {
          this.ecuLiveIgnLabel.textContent =
            family === 'twostroke'
              ? 'CDI-Zündung'
              : hw.isCarbureted
              ? 'Zündverteiler'
              : family === 'diesel'
              ? 'Spritzbeginn'
              : 'Zündwinkel';
        }
        this.ecuLiveIgn.textContent = `${p.currentTimingDeg.toFixed(1)}° v.OT`;
        this.ecuLiveAfr.textContent = `${p.afr.toFixed(1)} AFR`;
        if (this.ecuLiveAux && this.ecuLiveAuxLabel) {
          if (p.hw.isCarbureted && family !== 'twostroke' && ecu.carb) {
            this.ecuLiveAuxLabel.textContent = 'Venturi / Choke';
            this.ecuLiveAux.textContent = `${ecu.carb.venturiMm}mm / ${ecu.carb.chokePct}%`;
          } else if (auxKind === 'rail') {
            this.ecuLiveAuxLabel.textContent = 'Raildruck';
            this.ecuLiveAux.textContent = `${Math.round(p.currentAuxVal)} bar`;
          } else if (auxKind === 'pv') {
            this.ecuLiveAuxLabel.textContent = 'Auslassschieber';
            this.ecuLiveAux.textContent = `${Math.round(p.currentAuxVal)} %`;
          } else if (auxKind === 'omp') {
            this.ecuLiveAuxLabel.textContent = 'OMP Öl';
            this.ecuLiveAux.textContent = `${Math.round(p.currentAuxVal)} %`;
          } else {
            this.ecuLiveAuxLabel.textContent = 'VVT Nocken';
            this.ecuLiveAux.textContent = `${Math.round(p.currentAuxVal)}°`;
          }
        }
        if (this.ecuLiveEgt) {
          this.ecuLiveEgt.textContent = `${Math.round(p.exhaustTempC)} °C`;
          this.ecuLiveEgt.style.color = p.exhaustTempC > 880 ? '#f97316' : '';
        }
        if (this.ecuLiveIdcLabel) {
          this.ecuLiveIdcLabel.textContent = p.hw.isCarbureted ? 'Hauptdüse' : 'Düsen (IDC)';
        }
        this.ecuLiveIdc.textContent = p.hw.isCarbureted && ecu.carb ? `#${ecu.carb.mainJet} HD` : `${Math.round(p.injectorDutyPct)} %`;
        this.ecuLiveIat.textContent = `${Math.round(p.iatTempC)} °C`;
        this.ecuLiveKnock.textContent = family === 'diesel' ? 'Selbstz.' : `${p.knockCount}`;
        this.ecuLiveKnock.style.color = family === 'diesel' ? 'var(--text-muted)' : (p.knockLevel > 0.2 || p.knockCount > 0 ? '#ef4444' : '#22c55e');
        this.ecuLiveIdc.style.color = !p.hw.isCarbureted && p.injectorDutyPct > 92 ? '#ef4444' : 'var(--accent-blue)';
      }

      // Highlight live tracer cell in 8x8 heatmap
      const rpmIdx = this._closestIndex(ecu.rpmCols, p.rpm);
      const rowAxis =
        this.activeMapTab === 'boost'
          ? ecu.throttleRowsPct
          : this.activeMapTab === 'pedal'
          ? ecu.pedalRowsPct
          : ecu.loadRowsKpa;
      const rowVal =
        this.activeMapTab === 'boost'
          ? p.effectiveThrottle * 100
          : this.activeMapTab === 'pedal'
          ? p.throttleInput * 100
          : p.manifoldPressureBar * 100;
      const rowIdx = this._closestIndex(rowAxis, rowVal);

      this.ecuTableEl.querySelectorAll('.ecu-cell.live-tracer').forEach((el) => el.classList.remove('live-tracer'));
      const activeTd = this.ecuTableEl.querySelector(`.ecu-cell[data-r="${rowIdx}"][data-c="${rpmIdx}"]`);
      if (activeTd) activeTd.classList.add('live-tracer');
    }

    _closestIndex(axis, val) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < axis.length; i++) {
        const d = Math.abs(axis[i] - val);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return bestIdx;
    }
  }

  EngineSim.WorkshopECUController = WorkshopECUController;
})(window);
