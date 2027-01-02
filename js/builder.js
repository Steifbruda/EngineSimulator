(function (global) {
  'use strict';

  const EngineSim = (global.EngineSim = global.EngineSim || {});
  const STORAGE_KEY = 'res_custom_engines_v1';

  class CustomEngineBuilder {
    constructor(physics, callbacks) {
      this.physics = physics;
      this.callbacks = callbacks || {};
      this.draft = this._clonePreset(physics.preset);
      this._summaryCacheSig = null;
      this._summaryCachePs = null;
      this._summaryDirty = false;
      this._summaryDebounceTimer = null;
      this._pendingSummarySig = null;

      this._bindElements();
      this._setupInlineNumberEditors();
      this._populateTemplates();
      this._bindEvents();
      this.loadFromPreset(physics.preset);
    }

    _setupInlineNumberEditors() {
      this._editors = [];
      const attach = (spanEl, rangeEl, cfg) => {
        if (!spanEl || !rangeEl) return;
        spanEl.innerHTML = '';
        spanEl.className = 'bld-val-wrap';
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.className = 'bld-val-input';
        inp.step = cfg.step || rangeEl.step || 'any';
        inp.title = 'Klicken und Wert direkt per Tastatur eingeben';
        const unitEl = document.createElement('span');
        unitEl.className = 'bld-unit';
        unitEl.textContent = cfg.unit || '';

        spanEl.appendChild(inp);
        if (cfg.unit) spanEl.appendChild(unitEl);

        const commit = () => {
          const rawStr = inp.value.trim();
          const raw = Number(rawStr);
          if (rawStr === '' || Number.isNaN(raw)) {
            this.syncUI();
            return;
          }
          const clamped = Math.max(cfg.hardMin, Math.min(cfg.hardMax, raw));
          // Expand slider range dynamically if user entered an extreme custom value!
          if (clamped > Number(rangeEl.max)) rangeEl.max = clamped;
          if (clamped < Number(rangeEl.min)) rangeEl.min = clamped;
          cfg.apply(clamped);
          this.syncUI();
          inp.value = cfg.get();
        };

        inp.addEventListener('focus', () => inp.select());
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
            inp.blur();
          }
        });
        inp.addEventListener('change', commit);

        this._editors.push({ inp, unitEl, rangeEl, cfg });
      };

      attach(this.valCylinders, this.rngCylinders, {
        unit: 'Zyl.',
        step: 1,
        hardMin: 1,
        hardMax: 24,
        get: () => this.draft.cylinders,
        unitFn: () => (this.draft.type === 'rotary' ? 'Rot.' : 'Zyl.'),
        apply: (v) => {
          const prevCyls = this.draft.cylinders;
          let c = Math.round(v);
          if (this.draft.type === 'rotary') c = Math.max(1, Math.min(6, c));
          if ((this.draft.type === 'v' || this.draft.type === 'boxer') && c < 2) c = 2;
          if (this.draft.type === 'radial' && c < 3) c = 3;
          this.draft.cylinders = c;
          this._scaleWithCylinders(prevCyls, this.draft.cylinders);
          this.draft.customRotaryLiters = null;
          this._enforceDraftConstraints();
          this._regenerateFiringOrder(this.selCrankPattern.value === 'custom' ? 'even' : this.selCrankPattern.value);
        }
      });

      attach(this.valBankAngle, this.rngBankAngle, {
        unit: '°',
        step: 1,
        hardMin: 5,
        hardMax: 180,
        get: () => this.draft.bankAngleDeg || 90,
        apply: (v) => { this.draft.bankAngleDeg = v; }
      });

      attach(this.valDisp, this.rngDisp, {
        unit: 'cc',
        step: 1,
        hardMin: 10,
        hardMax: 150000,
        get: () => Math.round(EngineSim.getPresetDisplacementLiters(this.draft) * 1000),
        unitFn: () => `cc (${EngineSim.getPresetDisplacementLiters(this.draft).toFixed(2)} L)`,
        apply: (v) => { this._scaleGeometryToDisplacement(v); }
      });

      attach(this.valBore, this.rngBore, {
        unit: 'mm',
        step: 0.1,
        hardMin: 10,
        hardMax: 500,
        get: () => Number(this.draft.boreMm).toFixed(1),
        apply: (v) => {
          this.draft.boreMm = v;
          this.draft.customRotaryLiters = null;
        }
      });

      attach(this.valStroke, this.rngStroke, {
        unit: 'mm',
        step: 0.1,
        hardMin: 5,
        hardMax: 500,
        get: () => Number(this.draft.strokeMm).toFixed(1),
        apply: (v) => {
          this.draft.strokeMm = v;
          this.draft.customRotaryLiters = null;
          this._enforceDraftConstraints();
        }
      });

      attach(this.valRod, this.rngRod, {
        unit: 'mm',
        step: 1,
        hardMin: 15,
        hardMax: 1000,
        get: () => this.draft.rodLengthMm,
        apply: (v) => {
          const minRod = Math.max(15, Math.ceil((this.draft.strokeMm || 5) * 0.6));
          this.draft.rodLengthMm = Math.max(minRod, v);
        }
      });

      attach(this.valComp, this.rngComp, {
        unit: ':1',
        step: 0.1,
        hardMin: 3.0,
        hardMax: 40.0,
        get: () => Number(this.draft.compressionRatio).toFixed(1),
        apply: (v) => { this.draft.compressionRatio = v; }
      });

      attach(this.valInertia, this.rngInertia, {
        unit: 'kg·m²',
        step: 0.01,
        hardMin: 0.005,
        hardMax: 15.0,
        get: () => Number(this.draft.flywheelInertia).toFixed(2),
        apply: (v) => { this.draft.flywheelInertia = v; }
      });

      attach(this.valIdle, this.rngIdle, {
        unit: 'U/min',
        step: 10,
        hardMin: 400,
        hardMax: 10000,
        get: () => this.draft.idleRpm,
        apply: (v) => { this._setIdleRpm(v); }
      });

      attach(this.valRedline, this.rngRedline, {
        unit: 'U/min',
        step: 50,
        hardMin: 1200,
        hardMax: 30000,
        get: () => this.draft.redlineRpm,
        apply: (v) => { this._setRedlineRpm(v); }
      });

      attach(this.valTorque, this.rngTorque, {
        unit: 'Nm',
        step: 1,
        hardMin: 1,
        hardMax: 25000,
        get: () => this.draft.peakTorqueNm,
        apply: (v) => { this.draft.peakTorqueNm = v; }
      });

      attach(this.valTorquePeak, this.rngTorquePeak, {
        unit: 'U/min',
        step: 50,
        hardMin: 200,
        hardMax: 28000,
        get: () => this.draft.torquePeakRpm,
        apply: (v) => {
          const maxPeak = Math.max(200, (this.draft.redlineRpm || 1200) - 300);
          this.draft.torquePeakRpm = Math.min(maxPeak, Math.round(v));
        }
      });

      attach(this.valCam, this.rngCam, {
        unit: '%',
        step: 1,
        hardMin: 0,
        hardMax: 100,
        get: () => Math.round(this.draft.camOverlap * 100),
        apply: (v) => { this.draft.camOverlap = v / 100; }
      });

      attach(this.valResHz, this.rngResHz, {
        unit: 'Hz',
        step: 1,
        hardMin: 25,
        hardMax: 600,
        get: () => this.draft.soundProfile.exhaustResonanceHz,
        apply: (v) => { this.draft.soundProfile.exhaustResonanceHz = v; }
      });

      attach(this.valBass, this.rngBass, {
        unit: '%',
        step: 1,
        hardMin: 0,
        hardMax: 150,
        get: () => Math.round(this.draft.soundProfile.bassGain * 100),
        apply: (v) => { this.draft.soundProfile.bassGain = v / 100; }
      });

      attach(this.valRasp, this.rngRasp, {
        unit: '%',
        step: 1,
        hardMin: 0,
        hardMax: 150,
        get: () => Math.round(this.draft.soundProfile.rasp * 100),
        apply: (v) => { this.draft.soundProfile.rasp = v / 100; }
      });

      attach(this.valMech, this.rngMech, {
        unit: '%',
        step: 1,
        hardMin: 0,
        hardMax: 150,
        get: () => Math.round(this.draft.soundProfile.mechanicalNoise * 100),
        apply: (v) => { this.draft.soundProfile.mechanicalNoise = v / 100; }
      });

      attach(this.valUelMs, this.rngUelMs, {
        unit: 'ms',
        step: 0.1,
        hardMin: 0,
        hardMax: 25,
        get: () => Number(this.draft.bankPhaseOffsetMs ? this.draft.bankPhaseOffsetMs[1] || 0 : 0).toFixed(1),
        apply: (v) => { this.draft.bankPhaseOffsetMs = [0.0, v]; }
      });
    }

    _clonePreset(p) {
      return JSON.parse(JSON.stringify(p));
    }

    _bindElements() {
      this.templateSelect = document.getElementById('bldTemplateSelect');
      this.btnLoadTemplate = document.getElementById('btnBldLoadTemplate');
      this.btnLoadActive = document.getElementById('btnBldLoadActive');
      this.btnNewScratch = document.getElementById('btnBldNewScratch');
      this.btnApply = document.getElementById('btnBldApply');
      this.btnSave = document.getElementById('btnBldSave');
      this.btnExport = document.getElementById('btnBldExport');
      this.importInput = document.getElementById('bldImportInput');

      this.inpName = document.getElementById('bldName');
      this.selType = document.getElementById('bldType');
      this.selFuel = document.getElementById('bldFuel');
      this.selCycle = document.getElementById('bldCycle');
      this.rngCylinders = document.getElementById('bldCylinders');
      this.valCylinders = document.getElementById('bldCylindersVal');
      this.rngBankAngle = document.getElementById('bldBankAngle');
      this.valBankAngle = document.getElementById('bldBankAngleVal');
      this.bankAngleWrap = document.getElementById('bldBankAngleWrap');

      this.rngDisp = document.getElementById('bldDisplacement');
      this.valDisp = document.getElementById('bldDisplacementVal');
      this.rngBore = document.getElementById('bldBore');
      this.valBore = document.getElementById('bldBoreVal');
      this.rngStroke = document.getElementById('bldStroke');
      this.valStroke = document.getElementById('bldStrokeVal');
      this.rngRod = document.getElementById('bldRod');
      this.valRod = document.getElementById('bldRodVal');
      this.rngComp = document.getElementById('bldComp');
      this.valComp = document.getElementById('bldCompVal');
      this.rngInertia = document.getElementById('bldInertia');
      this.valInertia = document.getElementById('bldInertiaVal');

      this.selCrankPattern = document.getElementById('bldCrankPattern');
      this.crankCanvas = document.getElementById('bldCrankCanvas');
      this.btnEvenFiring = document.getElementById('btnBldEvenFiring');
      this.firingGrid = document.getElementById('bldFiringGrid');

      this.btnAutoTorque = document.getElementById('btnBldAutoTorque');
      this.rngIdle = document.getElementById('bldIdle');
      this.valIdle = document.getElementById('bldIdleVal');
      this.rngRedline = document.getElementById('bldRedline');
      this.valRedline = document.getElementById('bldRedlineVal');
      this.rngTorque = document.getElementById('bldTorque');
      this.valTorque = document.getElementById('bldTorqueVal');
      this.rngTorquePeak = document.getElementById('bldTorquePeak');
      this.valTorquePeak = document.getElementById('bldTorquePeakVal');
      this.rngCam = document.getElementById('bldCam');
      this.valCam = document.getElementById('bldCamVal');
      this.rngResHz = document.getElementById('bldResHz');
      this.valResHz = document.getElementById('bldResHzVal');
      this.rngBass = document.getElementById('bldBass');
      this.valBass = document.getElementById('bldBassVal');
      this.rngRasp = document.getElementById('bldRasp');
      this.valRasp = document.getElementById('bldRaspVal');
      this.rngMech = document.getElementById('bldMech');
      this.valMech = document.getElementById('bldMechVal');
      this.rngUelMs = document.getElementById('bldUelMs');
      this.valUelMs = document.getElementById('bldUelMsVal');

      this.summaryGrid = document.getElementById('bldSummaryGrid');

      const allRanges = [
        this.rngCylinders, this.rngBankAngle, this.rngDisp, this.rngBore, this.rngStroke,
        this.rngRod, this.rngComp, this.rngInertia, this.rngIdle, this.rngRedline,
        this.rngTorque, this.rngTorquePeak, this.rngCam, this.rngResHz, this.rngBass,
        this.rngRasp, this.rngMech, this.rngUelMs
      ];
      for (const rng of allRanges) {
        if (rng) {
          rng.dataset.baseMin = rng.min;
          rng.dataset.baseMax = rng.max;
        }
      }
    }

    _populateTemplates() {
      if (!this.templateSelect) return;
      const esc = (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
      this.templateSelect.innerHTML = EngineSim.PRESETS
        .map((p) => `<option value="${esc(p.id)}">${esc(p.category)}: ${esc(p.name)}</option>`)
        .join('');
    }

    refreshTemplates() {
      this._populateTemplates();
    }

    _bindEvents() {
      this.btnLoadTemplate.addEventListener('click', () => {
        const found = EngineSim.PRESETS.find((p) => p.id === this.templateSelect.value);
        if (found) this.loadFromPreset(found);
      });

      this.btnLoadActive.addEventListener('click', () => {
        this.loadFromPreset(this.physics.preset);
      });

      this.btnNewScratch.addEventListener('click', () => {
        this.loadFromPreset({
          id: 'custom-' + Date.now(),
          name: 'Mein Custom-Motor',
          shortName: 'Custom',
          category: 'Eigene Motoren',
          description: 'Frei konstruierter Custom-Motor.',
          type: 'inline',
          isTwoStroke: false,
          cylinders: 4,
          bankAngleDeg: 90,
          boreMm: 86,
          strokeMm: 86,
          rodLengthMm: 144,
          compressionRatio: 11.0,
          crankThrowsDeg: [0, 180, 180, 0],
          firingOffsetsDeg: [0, 540, 180, 360],
          bankIndices: [0, 0, 0, 0],
          bankPhaseOffsetMs: [0.0, 0.0],
          idleRpm: 850,
          redlineRpm: 8000,
          maxRpm: 8600,
          flywheelInertia: 0.16,
          peakTorqueNm: 240,
          torquePeakRpm: 5800,
          camOverlap: 0.32,
          fuelType: 'gasoline',
          aspiration: 'na',
          maxBoostBar: 0.0,
          soundProfile: {
            exhaustResonanceHz: 140,
            exhaustOpenness: 0.72,
            bassGain: 0.74,
            rasp: 0.58,
            mechanicalNoise: 0.34,
            crackleIntensity: 0.48,
            turboWhistle: 0.0
          }
        });
      });

      this.inpName.addEventListener('input', () => {
        this.draft.name = this.inpName.value.trim() || 'Mein Custom-Motor';
        this.draft.shortName = this.draft.name.slice(0, 16);
      });

      this.selType.addEventListener('change', () => {
        const prevCyls = this.draft.cylinders;
        const val = this.selType.value;
        this.draft._uiArch = val;
        this.draft.isWEngine = val === 'w';
        this.draft.customRotaryLiters = null;
        this.draft.category = val === 'w' ? 'W-Motor' : 'Eigene Motoren';
        if (val === 'w') {
          this.draft.type = 'v';
          if (this.draft.cylinders < 6) this.draft.cylinders = 12;
        } else {
          this.draft.type = val;
        }
        if ((val === 'v' || val === 'boxer') && this.draft.cylinders < 2) {
          this.draft.cylinders = 2;
        }
        if (val === 'radial' && this.draft.cylinders < 3) {
          this.draft.cylinders = 5;
        }
        if (val === 'rotary') {
          this.draft.cylinders = Math.max(1, Math.min(4, this.draft.cylinders));
          this.draft.isTwoStroke = false;
          if (this.draft.fuelType === 'diesel') this.draft.fuelType = 'gasoline';
        }
        this._scaleWithCylinders(prevCyls, this.draft.cylinders);
        if (val === 'boxer') {
          this.draft.bankAngleDeg = 180;
        } else if (val === 'v' || val === 'w') {
          if (!this.draft.bankAngleDeg || this.draft.bankAngleDeg < 15 || this.draft.bankAngleDeg >= 180) {
            this.draft.bankAngleDeg = 90;
          }
        }
        this._enforceDraftConstraints();
        this._regenerateFiringOrder(this.selCrankPattern.value === 'custom' ? 'even' : this.selCrankPattern.value);
        this.syncUI();
      });

      this.selFuel.addEventListener('change', () => {
        const val = this.selFuel.value;
        if (val === 'diesel' && this.draft.type === 'rotary') {
          this.draft.fuelType = 'gasoline';
        } else {
          this.draft.fuelType = val;
          if (val === 'diesel' && this.draft.isTwoStroke) {
            this.draft.isTwoStroke = false;
            this._regenerateFiringOrder('even');
          }
        }
        this._enforceDraftConstraints();
        this.syncUI();
      });

      this.selCycle.addEventListener('change', () => {
        const prev2T = Boolean(this.draft.isTwoStroke);
        this.draft.isTwoStroke = this.selCycle.value === '2' && this.draft.type !== 'rotary';
        if (this.draft.isTwoStroke && this.draft.fuelType === 'diesel') {
          this.draft.fuelType = 'gasoline';
        }
        if (this.draft.isTwoStroke !== prev2T && Number.isFinite(this.draft.peakTorqueNm) && this.draft.peakTorqueNm > 0) {
          const raw = this.draft.peakTorqueNm * (this.draft.isTwoStroke ? 1.48 : (1 / 1.48));
          const rounded = raw < 20 ? Number(raw.toFixed(1)) : Math.round(raw);
          this.draft.peakTorqueNm = Math.max(1, Math.min(25000, rounded));
        }
        this._enforceDraftConstraints();
        this._regenerateFiringOrder('even');
        this.syncUI();
      });

      this.rngCylinders.addEventListener('input', () => {
        const prevCyls = this.draft.cylinders;
        let c = Number(this.rngCylinders.value);
        if (this.draft.type === 'rotary') c = Math.max(1, Math.min(6, c));
        if ((this.draft.type === 'v' || this.draft.type === 'boxer') && c < 2) c = 2;
        if (this.draft.type === 'radial' && c < 3) c = 3;
        this.draft.cylinders = c;
        this._scaleWithCylinders(prevCyls, this.draft.cylinders);
        this.draft.customRotaryLiters = null;
        this._enforceDraftConstraints();
        this._regenerateFiringOrder(this.selCrankPattern.value === 'custom' ? 'even' : this.selCrankPattern.value);
        this.syncUI();
      });

      this.rngBankAngle.addEventListener('input', () => {
        this.draft.bankAngleDeg = Number(this.rngBankAngle.value);
        this.syncUI();
      });

      // Direct Displacement Scaling (scales bore & stroke proportionally!)
      this.rngDisp.addEventListener('input', () => {
        const targetCc = Number(this.rngDisp.value);
        this._scaleGeometryToDisplacement(targetCc);
        this.syncUI();
      });

      this.rngBore.addEventListener('input', () => {
        this.draft.boreMm = Number(this.rngBore.value);
        this.draft.customRotaryLiters = null;
        this.syncUI();
      });

      this.rngStroke.addEventListener('input', () => {
        this.draft.strokeMm = Number(this.rngStroke.value);
        this.draft.customRotaryLiters = null;
        this._enforceDraftConstraints();
        this.syncUI();
      });

      this.rngRod.addEventListener('input', () => {
        const minRod = Math.max(15, Math.ceil((this.draft.strokeMm || 5) * 0.6));
        this.draft.rodLengthMm = Math.max(minRod, Number(this.rngRod.value));
        this.syncUI();
      });

      this.rngComp.addEventListener('input', () => {
        this.draft.compressionRatio = Number(this.rngComp.value);
        this.syncUI();
      });

      this.rngInertia.addEventListener('input', () => {
        this.draft.flywheelInertia = Number(this.rngInertia.value);
        this.syncUI();
      });

      this.selCrankPattern.addEventListener('change', () => {
        if (this.selCrankPattern.value !== 'custom') {
          this._regenerateFiringOrder(this.selCrankPattern.value);
          this.syncUI();
        }
      });

      this.btnEvenFiring.addEventListener('click', () => {
        this.selCrankPattern.value = 'even';
        this._regenerateFiringOrder('even');
        this.syncUI();
      });

      this.btnAutoTorque.addEventListener('click', () => {
        this._autoEstimateTorque();
        this.syncUI();
      });

      const bindSimpleRange = (el, setter) => {
        el.addEventListener('input', () => {
          setter(Number(el.value));
          this.syncUI();
        });
      };

      bindSimpleRange(this.rngIdle, (v) => { this._setIdleRpm(v); });
      bindSimpleRange(this.rngRedline, (v) => { this._setRedlineRpm(v); });
      bindSimpleRange(this.rngTorque, (v) => { this.draft.peakTorqueNm = v; });
      bindSimpleRange(this.rngTorquePeak, (v) => {
        const maxPeak = Math.max(200, (this.draft.redlineRpm || 1200) - 300);
        this.draft.torquePeakRpm = Math.min(maxPeak, v);
      });
      bindSimpleRange(this.rngCam, (v) => { this.draft.camOverlap = v / 100; });
      bindSimpleRange(this.rngResHz, (v) => { this.draft.soundProfile.exhaustResonanceHz = v; });
      bindSimpleRange(this.rngBass, (v) => { this.draft.soundProfile.bassGain = v / 100; });
      bindSimpleRange(this.rngRasp, (v) => { this.draft.soundProfile.rasp = v / 100; });
      bindSimpleRange(this.rngMech, (v) => { this.draft.soundProfile.mechanicalNoise = v / 100; });
      bindSimpleRange(this.rngUelMs, (v) => { this.draft.bankPhaseOffsetMs = [0.0, v]; });

      this.btnApply.addEventListener('click', () => {
        const built = this.buildPresetCopy();
        if (this.callbacks.onApplyCustomEngine) {
          this.callbacks.onApplyCustomEngine(built, true);
        }
      });

      this.btnSave.addEventListener('click', () => {
        const built = this.buildPresetCopy();
        built.id = 'custom-' + Date.now();
        built.category = 'Eigene Motoren';
        built.isCustom = true;
        if (!this._saveCustomEngine(built)) {
          alert('Motor konnte nicht gespeichert werden. Prüfe den Browserspeicher oder exportiere den Entwurf als JSON.');
          return;
        }
        if (this.callbacks.onApplyCustomEngine) {
          this.callbacks.onApplyCustomEngine(built, false);
        }
        this._populateTemplates();
      });

      this.btnExport.addEventListener('click', () => {
        const built = this.buildPresetCopy();
        const blob = new Blob([JSON.stringify(built, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `engine-${(built.shortName || 'custom').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
        a.click();
        URL.revokeObjectURL(url);
      });

      this.importInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          const sanitized = CustomEngineBuilder.sanitizePreset(parsed);
          if (!sanitized) {
            throw new Error('Ungültige JSON-Struktur oder Pflichtfelder fehlen (cylinders, boreMm, strokeMm)');
          }
          if (!String(sanitized.id || '').startsWith('custom-')) {
            sanitized.id = `custom-${Date.now()}`;
          }
          this.loadFromPreset(sanitized);
        } catch (err) {
          alert(`Motor-Import fehlgeschlagen: ${err && err.message ? err.message : 'Ungültige JSON-Datei'}`);
        } finally {
          this.importInput.value = '';
        }
      });
    }

    _enforceDraftConstraints() {
      const d = this.draft;
      if (!d) return;
      if (d.type === 'rotary') {
        d.isTwoStroke = false;
        if (d.fuelType === 'diesel') d.fuelType = 'gasoline';
      }
      if (d.isTwoStroke && d.fuelType === 'diesel') {
        d.fuelType = 'gasoline';
      }
      if (d.aspiration === 'supercharger' && (d.isTwoStroke || d.fuelType === 'diesel' || d.cylinders === 1)) {
        d.aspiration = 'na';
        d.maxBoostBar = 0;
      }
      const minRod = Math.max(15, Math.ceil((d.strokeMm || 5) * 0.6));
      if (d.rodLengthMm < minRod) {
        d.rodLengthMm = minRod;
      }
      const maxTorquePeak = Math.max(200, (d.redlineRpm || 1200) - 300);
      if (d.torquePeakRpm > maxTorquePeak) {
        d.torquePeakRpm = maxTorquePeak;
      }
    }

    _setIdleRpm(v) {
      const d = this.draft;
      d.redlineRpm = Math.max(1200, Math.round(d.redlineRpm || 1200));
      d.maxRpm = Math.max(d.redlineRpm + 500, d.maxRpm || d.redlineRpm + 600);
      const maxIdle = Math.max(400, d.redlineRpm - 400);
      d.idleRpm = Math.max(400, Math.min(maxIdle, Math.round(v)));
    }

    _setRedlineRpm(v) {
      const d = this.draft;
      d.redlineRpm = Math.max(1200, Math.round(v));
      d.maxRpm = d.redlineRpm + 600;
      const maxIdle = Math.max(400, d.redlineRpm - 400);
      d.idleRpm = Math.max(400, Math.min(maxIdle, Math.round(d.idleRpm || 400)));
      const maxTorquePeak = Math.max(200, d.redlineRpm - 300);
      if (d.torquePeakRpm > maxTorquePeak) d.torquePeakRpm = maxTorquePeak;
    }

    loadFromPreset(preset) {
      this.draft = this._clonePreset(preset);
      const isW = Boolean(this.draft.isWEngine || this.draft.category === 'W-Motor' || this.draft._uiArch === 'w');
      this.draft.isWEngine = isW && this.draft.type === 'v';
      this.draft._uiArch = this.draft.isWEngine ? 'w' : this.draft.type;
      if (!this.draft.bankPhaseOffsetMs) this.draft.bankPhaseOffsetMs = [0, 0];
      if (!this.draft.bankIndices) {
        this.draft.bankIndices = new Array(this.draft.cylinders).fill(0);
      }
      this._setRedlineRpm(this.draft.redlineRpm || 7000);
      this._setIdleRpm(this.draft.idleRpm || 850);
      this._enforceDraftConstraints();
      this.selCrankPattern.value = 'custom';
      this.syncUI(true);
    }

    _scaleGeometryToDisplacement(targetCc) {
      const d = this.draft;
      if (d.type === 'rotary') {
        d.customRotaryLiters = targetCc / 1000;
        const scale = Math.cbrt((targetCc / 1000) / (0.654 * d.cylinders));
        d.boreMm = Number(Math.max(15, Math.min(450, 105 * scale)).toFixed(1));
        d.strokeMm = Number(Math.max(10, Math.min(450, 60 * scale)).toFixed(1));
        this._enforceDraftConstraints();
        return;
      }

      const ratio = d.boreMm / Math.max(5, d.strokeMm);
      const cylVolMm3 = (targetCc * 1000) / Math.max(1, d.cylinders);
      let stroke = Math.cbrt((cylVolMm3 * 4) / (Math.PI * ratio * ratio));
      let bore = stroke * ratio;

      bore = Math.max(10, Math.min(500, bore));
      stroke = Math.max(5, Math.min(500, stroke));
      d.boreMm = Number(bore.toFixed(1));
      d.strokeMm = Number(stroke.toFixed(1));
      this._enforceDraftConstraints();
    }

    _regenerateFiringOrder(pattern) {
      const d = this.draft;
      const n = d.cylinders;
      const cycleDeg = d.type === 'rotary' || d.isTwoStroke ? 360 : 720;

      const firing = [];
      const throws = [];
      const banks = [];
      const isSplitBank = d.type === 'v' || d.type === 'boxer';
      const half = Math.ceil(n / 2);

      for (let i = 0; i < n; i++) {
        banks.push(isSplitBank && i >= half ? 1 : 0);
      }

      if (pattern === 'crossplane' && n === 8 && cycleDeg === 720) {
        d.firingOffsetsDeg = [0, 270, 450, 180, 630, 540, 360, 90];
        d.crankThrowsDeg = [0, 90, 270, 180, 0, 90, 270, 180];
        d.bankPhaseOffsetMs = [0.0, 2.6];
      } else if (pattern === 'flatplane' && n === 8 && cycleDeg === 720) {
        d.firingOffsetsDeg = [0, 180, 360, 540, 90, 270, 450, 630];
        d.crankThrowsDeg = [0, 180, 180, 0, 0, 180, 180, 0];
        d.bankPhaseOffsetMs = [0.0, 0.3];
      } else if (pattern === 'uneven') {
        const step = cycleDeg / n;
        for (let i = 0; i < n; i++) {
          const jitter = i % 2 === 1 ? -step * 0.36 : 0;
          firing.push(Math.round((i * step + jitter + cycleDeg) % cycleDeg));
          throws.push(Math.round((i * (360 / n)) % 360));
        }
        d.firingOffsetsDeg = firing;
        d.crankThrowsDeg = throws;
        d.bankPhaseOffsetMs = [0.0, 0.0];
      } else {
        // Even-fire across cycle with physically accurate crank throws for Inline R4 & R6 (fixes #31!)
        const step = cycleDeg / n;
        for (let i = 0; i < n; i++) {
          firing.push(Math.round((i * step) % cycleDeg));
          throws.push(Math.round((i * (360 / n)) % 360));
        }
        d.firingOffsetsDeg = firing;
        d.bankPhaseOffsetMs = [0.0, 0.0];
        if (d.type === 'inline' && cycleDeg === 720 && n === 4) {
          d.crankThrowsDeg = [0, 180, 180, 0];
          d.firingOffsetsDeg = [0, 540, 180, 360];
        } else if (d.type === 'inline' && cycleDeg === 720 && n === 6) {
          d.crankThrowsDeg = [0, 240, 120, 120, 240, 0];
          d.firingOffsetsDeg = [0, 480, 240, 600, 120, 360];
        } else {
          d.crankThrowsDeg = throws;
        }
      }
      d.bankIndices = banks;
    }

    _scaleWithCylinders(oldCyls, newCyls) {
      const d = this.draft;
      if (!d || !oldCyls || !newCyls || oldCyls === newCyls) return;
      const ratio = newCyls / oldCyls;
      if (Number.isFinite(d.peakTorqueNm) && d.peakTorqueNm > 0) {
        const raw = d.peakTorqueNm * ratio;
        const rounded = raw < 20 ? Number(raw.toFixed(1)) : Math.round(raw);
        d.peakTorqueNm = Math.max(1, Math.min(25000, rounded));
      }
      if (Number.isFinite(d.flywheelInertia) && d.flywheelInertia > 0) {
        const rawIn = d.flywheelInertia * Math.pow(ratio, 0.55);
        d.flywheelInertia = Number(Math.max(0.005, Math.min(15.0, rawIn)).toFixed(3));
      }
    }

    _autoEstimateTorque() {
      const d = this.draft;
      const dispL = EngineSim.getPresetDisplacementLiters(d);
      const isDiesel = d.fuelType === 'diesel';
      const twoStrokeMult = d.isTwoStroke ? 1.48 : 1.0;
      const crBonus = 0.85 + (d.compressionRatio - 8.5) * 0.032;
      // Naturally aspirated baseline ~102 Nm/L (gasoline) or ~135 Nm/L (diesel)
      const baseNmPerL = isDiesel ? 145 : 104;
      const est = Math.max(5, Math.min(3500, Math.round((dispL * baseNmPerL * crBonus * twoStrokeMult) / 5) * 5));
      d.peakTorqueNm = est;
      const estPeak = isDiesel
        ? Math.round((d.redlineRpm * 0.52) / 100) * 100
        : Math.round((d.redlineRpm * 0.72) / 100) * 100;
      d.torquePeakRpm = Math.max(200, Math.min(d.redlineRpm - 300, estPeak));
    }

    buildPresetCopy() {
      const d = this._clonePreset(this.draft);
      d.id = 'custom-draft-' + Date.now();
      const isW = d._uiArch ? d._uiArch === 'w' : Boolean(d.isWEngine || d.category === 'W-Motor');
      d.isWEngine = isW && d.type === 'v';
      d._uiArch = d.isWEngine ? 'w' : d.type;
      d.category = 'Eigene Motoren';
      d.description = `${d.cylinders}-Zylinder Custom-Motor (${EngineSim.getPresetDisplacementLiters(d).toFixed(2)} L)`;
      d.maxRpm = Math.max(d.redlineRpm + 500, d.maxRpm || d.redlineRpm + 500);
      d.isCustom = true;
      return d;
    }

    _saveCustomEngine(preset) {
      if (!CustomEngineBuilder._updateSavedEngines(list => [...list, preset])) return false;
      EngineSim.PRESETS.push(preset);
      return true;
    }

    static sanitizePreset(parsed) {
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      const num = (val, fallback, min, max) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(min, Math.min(max, n));
      };
      const rawCyls = Number(parsed.cylinders);
      const rawBore = Number(parsed.boreMm);
      const rawStroke = Number(parsed.strokeMm);
      if (!Number.isFinite(rawCyls) || rawCyls < 1 || !Number.isFinite(rawBore) || rawBore < 10 || !Number.isFinite(rawStroke) || rawStroke < 5) {
        return null;
      }
      const safeType = ['inline', 'v', 'boxer', 'radial', 'rotary'].includes(parsed.type) ? parsed.type : 'inline';
      const isWEngine = safeType === 'v' && Boolean(parsed.isWEngine || parsed.category === 'W-Motor' || parsed._uiArch === 'w');
      let cyls = Math.max(1, Math.min(24, Math.round(rawCyls)));
      if (safeType === 'rotary') cyls = Math.max(1, Math.min(6, cyls));
      if ((safeType === 'v' || safeType === 'boxer') && cyls < 2) cyls = 2;
      if (safeType === 'radial' && cyls < 3) cyls = 3;
      const bore = num(rawBore, 86, 10, 500);
      const stroke = num(rawStroke, 86, 5, 500);
      const safeFuel =
        safeType === 'rotary'
          ? 'gasoline'
          : ['gasoline', 'diesel'].includes(parsed.fuelType)
          ? parsed.fuelType
          : 'gasoline';
      const isTwoStroke = safeType === 'rotary' || safeFuel === 'diesel' ? false : Boolean(parsed.isTwoStroke);
      const cycleDeg = safeType === 'rotary' || isTwoStroke ? 360 : 720;

      const defaultBankAngle = safeType === 'v' ? 90 : safeType === 'boxer' ? 180 : 0;
      const bankAngleDeg =
        safeType === 'boxer'
          ? 180
          : safeType === 'inline' || safeType === 'rotary'
          ? 0
          : num(parsed.bankAngleDeg, defaultBankAngle, 5, 180);
      const rodLengthMm = num(parsed.rodLengthMm, Math.round(stroke * 1.65), Math.max(15, Math.ceil(stroke * 0.6)), 1000);
      const compressionRatio = num(parsed.compressionRatio, 10.5, 3.0, 40.0);
      const redlineRpm = Math.round(num(parsed.redlineRpm, 7000, 1200, 30000));
      const idleRpm = Math.round(Math.min(redlineRpm - 400, num(parsed.idleRpm, 850, 400, 10000)));
      const maxRpm = Math.round(Math.max(redlineRpm + 400, num(parsed.maxRpm, redlineRpm + 500, 1600, 32000)));
      const flywheelInertia = num(parsed.flywheelInertia, 0.2, 0.005, 15.0);
      const defaultTorque = Math.max(10, Math.round(((Math.PI / 4) * bore * bore * stroke * cyls) / 10000));
      const peakTorqueNm = num(parsed.peakTorqueNm, defaultTorque, 1, 25000);
      const maxTorquePeakRpm = Math.max(200, redlineRpm - 300);
      const torquePeakRpm = Math.round(
        num(
          parsed.torquePeakRpm,
          Math.min(maxTorquePeakRpm, Math.max(idleRpm + 200, Math.round(redlineRpm * 0.65))),
          200,
          maxTorquePeakRpm
        )
      );
      const camOverlap = num(parsed.camOverlap, 0.3, 0, 1.0);
      let safeAsp = ['na', 'turbo', 'supercharger'].includes(parsed.aspiration) ? parsed.aspiration : 'na';
      if (safeAsp === 'supercharger' && (isTwoStroke || safeFuel === 'diesel' || cyls === 1)) {
        safeAsp = 'na';
      }
      const maxBoostBar = safeAsp === 'na' ? 0.0 : num(parsed.maxBoostBar, 0.8, 0.0, 5.0);

      const sp = parsed.soundProfile && typeof parsed.soundProfile === 'object' ? parsed.soundProfile : {};
      const safeSoundProfile = {
        exhaustResonanceHz: num(sp.exhaustResonanceHz, 135, 25, 600),
        exhaustOpenness: num(sp.exhaustOpenness, 0.72, 0.1, 1.0),
        bassGain: num(sp.bassGain, 0.75, 0, 1.5),
        rasp: num(sp.rasp, 0.55, 0, 1.5),
        mechanicalNoise: num(sp.mechanicalNoise, 0.35, 0, 1.5),
        crackleIntensity: num(sp.crackleIntensity, 0.45, 0, 1.5),
        turboWhistle: num(sp.turboWhistle, 0.0, 0, 1.5)
      };

      const safeFiring =
        Array.isArray(parsed.firingOffsetsDeg) &&
        parsed.firingOffsetsDeg.length === cyls &&
        parsed.firingOffsetsDeg.every((v) => Number.isFinite(Number(v)))
          ? parsed.firingOffsetsDeg.map((v) => ((Number(v) % cycleDeg) + cycleDeg) % cycleDeg)
          : Array.from({ length: cyls }, (_, i) => (i * cycleDeg) / cyls);
      const safeThrows =
        Array.isArray(parsed.crankThrowsDeg) &&
        parsed.crankThrowsDeg.length === cyls &&
        parsed.crankThrowsDeg.every((v) => Number.isFinite(Number(v)))
          ? parsed.crankThrowsDeg.map((v) => ((Number(v) % 360) + 360) % 360)
          : Array.from({ length: cyls }, (_, i) => (i * 360) / cyls);
      const safeBanks =
        Array.isArray(parsed.bankIndices) &&
        parsed.bankIndices.length === cyls &&
        parsed.bankIndices.every((v) => Number.isFinite(Number(v)))
          ? parsed.bankIndices.map((v) => (Number(v) === 1 ? 1 : 0))
          : new Array(cyls).fill(0);
      const safeBankOffset =
        Array.isArray(parsed.bankPhaseOffsetMs) && parsed.bankPhaseOffsetMs.length >= 2
          ? [num(parsed.bankPhaseOffsetMs[0], 0, 0, 25), num(parsed.bankPhaseOffsetMs[1], 0, 0, 25)]
          : [0, 0];

      const safeId =
        typeof parsed.id === 'string' && parsed.id.trim()
          ? parsed.id.trim().slice(0, 64)
          : `custom-${Date.now()}`;

      const result = {
        id: safeId,
        name: String(parsed.name || 'Custom-Motor').slice(0, 48),
        shortName: String(parsed.shortName || parsed.name || 'Custom').slice(0, 20),
        category: String(parsed.category || 'Eigene Motoren').slice(0, 28),
        description: String(parsed.description || 'Eigener Custom-Motor').slice(0, 200),
        type: safeType,
        isWEngine,
        isTwoStroke,
        cylinders: cyls,
        bankAngleDeg,
        boreMm: bore,
        strokeMm: stroke,
        rodLengthMm,
        compressionRatio,
        crankThrowsDeg: safeThrows,
        firingOffsetsDeg: safeFiring,
        bankIndices: safeBanks,
        bankPhaseOffsetMs: safeBankOffset,
        idleRpm,
        redlineRpm,
        maxRpm,
        flywheelInertia,
        peakTorqueNm,
        torquePeakRpm,
        camOverlap,
        fuelType: safeFuel,
        aspiration: safeAsp,
        maxBoostBar,
        isCustom: true,
        soundProfile: safeSoundProfile
      };
      if (parsed.customRotaryLiters !== undefined && parsed.customRotaryLiters !== null && Number.isFinite(Number(parsed.customRotaryLiters))) {
        result.customRotaryLiters = num(parsed.customRotaryLiters, 1.3, 0.05, 50);
      }
      return result;
    }

    static _readSavedEngines() {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new TypeError('Ungültige Motorenliste');
      return parsed;
    }

    static loadSavedEngines() {
      try {
        return CustomEngineBuilder._readSavedEngines().map(CustomEngineBuilder.sanitizePreset).filter(Boolean);
      } catch (_err) {
        return [];
      }
    }

    static _updateSavedEngines(update) {
      try {
        let current;
        try {
          current = CustomEngineBuilder._readSavedEngines();
        } catch (readErr) {
          if (readErr instanceof SyntaxError || readErr instanceof TypeError) {
            current = [];
          } else {
            throw readErr;
          }
        }
        const list = update(current);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        return true;
      } catch (_err) {
        return false;
      }
    }

    static removeSavedEngine(id) {
      if (!CustomEngineBuilder._updateSavedEngines(list => list.filter(e => e?.id !== id))) return false;
      const idx = EngineSim.PRESETS.findIndex((p) => p.id === id);
      if (idx !== -1) EngineSim.PRESETS.splice(idx, 1);
      return true;
    }

    syncUI(immediateSummary = false) {
      const d = this.draft;
      if (document.activeElement !== this.inpName) this.inpName.value = d.name;
      const uiArch = d._uiArch ? d._uiArch : (d.isWEngine || d.category === 'W-Motor' ? 'w' : d.type);
      d._uiArch = uiArch;
      this.selType.value = uiArch;
      const dieselOpt = this.selFuel && this.selFuel.querySelector('option[value="diesel"]');
      if (dieselOpt) dieselOpt.disabled = d.type === 'rotary';
      this.selFuel.value = d.fuelType;
      this.selCycle.value = d.isTwoStroke ? '2' : '4';
      this.selCycle.disabled = d.type === 'rotary';

      this.rngCylinders.max = String(d.type === 'rotary' ? Math.max(6, d.cylinders) : Math.max(16, d.cylinders));
      this.rngCylinders.min = d.type === 'v' || d.type === 'boxer' ? 2 : d.type === 'radial' ? 3 : 1;
      this.rngCylinders.value = d.cylinders;

      const showBank = d.type === 'v';
      this.bankAngleWrap.style.display = showBank ? 'block' : 'none';
      const syncRange = (rng, val) => {
        if (!rng) return;
        const baseMin = rng.dataset.baseMin !== undefined ? Number(rng.dataset.baseMin) : Number(rng.min);
        const baseMax = rng.dataset.baseMax !== undefined ? Number(rng.dataset.baseMax) : Number(rng.max);
        rng.min = String(Math.min(baseMin, val));
        rng.max = String(Math.max(baseMax, val));
        rng.value = val;
      };

      syncRange(this.rngBankAngle, d.bankAngleDeg || 90);

      const dispL = EngineSim.getPresetDisplacementLiters(d);
      const dispCc = Math.round(dispL * 1000);
      syncRange(this.rngDisp, dispCc);

      syncRange(this.rngBore, d.boreMm);
      syncRange(this.rngStroke, d.strokeMm);
      syncRange(this.rngRod, d.rodLengthMm);
      syncRange(this.rngComp, d.compressionRatio);
      syncRange(this.rngInertia, d.flywheelInertia);
      syncRange(this.rngIdle, d.idleRpm);
      syncRange(this.rngRedline, d.redlineRpm);
      syncRange(this.rngTorque, d.peakTorqueNm);
      syncRange(this.rngTorquePeak, d.torquePeakRpm);
      syncRange(this.rngCam, Math.round(d.camOverlap * 100));
      syncRange(this.rngResHz, d.soundProfile.exhaustResonanceHz);
      syncRange(this.rngBass, Math.round(d.soundProfile.bassGain * 100));
      syncRange(this.rngRasp, Math.round(d.soundProfile.rasp * 100));
      syncRange(this.rngMech, Math.round(d.soundProfile.mechanicalNoise * 100));
      const uel = d.bankPhaseOffsetMs ? d.bankPhaseOffsetMs[1] || 0 : 0;
      syncRange(this.rngUelMs, uel);

      if (this._editors) {
        for (const ed of this._editors) {
          if (document.activeElement !== ed.inp) {
            ed.inp.value = ed.cfg.get();
          }
          if (ed.cfg.unitFn) {
            ed.unitEl.textContent = ed.cfg.unitFn();
          }
        }
      }

      this._renderFiringGrid();
      this._renderCrankDiagram();
      this._renderSummary(dispL, dispCc, immediateSummary);
      if (this.callbacks && typeof this.callbacks.onDraftChanged === 'function') {
        this.callbacks.onDraftChanged(this._clonePreset(this.draft));
      }
    }

    _renderFiringGrid() {
      const d = this.draft;
      const cycleDeg = d.type === 'rotary' || d.isTwoStroke ? 360 : 720;
      this.firingGrid.innerHTML = '';
      for (let i = 0; i < d.cylinders; i++) {
        const label = d.type === 'rotary' ? `R${i + 1}` : `Z${i + 1}`;
        const bank = d.bankIndices && d.bankIndices[i] === 1 ? 'B' : 'A';
        const wrap = document.createElement('div');
        wrap.className = 'firing-cell';
        wrap.innerHTML = `
          <span>${label} (${bank})</span>
          <input type="number" min="0" max="${cycleDeg - 1}" step="5" value="${Math.round(d.firingOffsetsDeg[i] || 0)}" />
        `;
        const inp = wrap.querySelector('input');
        inp.addEventListener('change', () => {
          const val = ((Number(inp.value) || 0) % cycleDeg + cycleDeg) % cycleDeg;
          inp.value = val;
          d.firingOffsetsDeg[i] = val;
          this.selCrankPattern.value = 'custom';
          this._renderCrankDiagram();
          if (this.callbacks && typeof this.callbacks.onDraftChanged === 'function') {
            this.callbacks.onDraftChanged(this._clonePreset(d));
          }
        });
        this.firingGrid.appendChild(wrap);
      }
    }

    renderCrankLive(crankAngleDeg, cylinderStates) {
      this._renderCrankDiagram(crankAngleDeg, cylinderStates);
    }

    _renderCrankDiagram(liveCrankDeg = null, cylinderStates = null) {
      if (!this.crankCanvas) return;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const rect = this.crankCanvas.getBoundingClientRect();
      const w = Math.max(180, Math.round(rect.width || 280));
      const h = Math.max(160, Math.round(rect.height || 180));
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (this.crankCanvas.width !== pw || this.crankCanvas.height !== ph) {
        this.crankCanvas.width = pw;
        this.crankCanvas.height = ph;
      }
      const ctx = this.crankCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.52;
      const r = Math.min(w, h) * 0.36;
      const d = this.draft;
      const cycleDeg = d.type === 'rotary' || d.isTwoStroke ? 360 : 720;

      ctx.save();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - r - 8, cy);
      ctx.lineTo(cx + r + 8, cy);
      ctx.moveTo(cx, cy - r - 8);
      ctx.lineTo(cx, cy + r + 8);
      ctx.stroke();

      // Live rotierender Kurbelwinkel-Zeiger
      if (typeof liveCrankDeg === 'number' && Number.isFinite(liveCrankDeg)) {
        const curAng = ((((liveCrankDeg % cycleDeg) + cycleDeg) % cycleDeg) / cycleDeg) * Math.PI * 2 - Math.PI / 2;
        const hx = cx + Math.cos(curAng) * (r + 4);
        const hy = cy + Math.sin(curAng) * (r + 4);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(hx, hy, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = '600 9.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < d.cylinders; i++) {
        const deg = d.firingOffsetsDeg[i] || 0;
        const ang = (deg / cycleDeg) * Math.PI * 2 - Math.PI / 2;
        const isBankB = d.bankIndices && d.bankIndices[i] === 1;
        const st = Array.isArray(cylinderStates) ? cylinderStates[i] : null;
        const flash = st ? Math.max(0, Math.min(1, st.flameIntensity || 0)) : 0;
        const color = flash > 0.15 ? '#fbbf24' : (isBankB ? '#f97316' : '#38bdf8');
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;

        ctx.strokeStyle = color;
        ctx.lineWidth = flash > 0.15 ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(px, py);
        ctx.stroke();

        if (flash > 0.15) {
          ctx.fillStyle = `rgba(251, 146, 60, ${0.45 * flash})`;
          ctx.beginPath();
          ctx.arc(px, py, 9 + flash * 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, flash > 0.15 ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();

        const lx = cx + Math.cos(ang) * (r + 14);
        const ly = cy + Math.sin(ang) * (r + 14);
        ctx.fillStyle = flash > 0.15 ? '#fef08a' : '#cbd5e1';
        ctx.fillText(d.type === 'rotary' ? `R${i + 1}` : `Z${i + 1}`, lx, ly);
      }

      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'left';
      ctx.font = '600 10px Inter, system-ui, sans-serif';
      const angleLabel = typeof liveCrankDeg === 'number' && Number.isFinite(liveCrankDeg)
        ? `${cycleDeg}° Zyklus · ${Math.round(((liveCrankDeg % cycleDeg) + cycleDeg) % cycleDeg)}°`
        : `${cycleDeg}° Zyklus`;
      ctx.fillText(angleLabel, 10, 14);
      ctx.restore();
    }

    _getSummaryPhysicsSig(d) {
      return [
        d.id || '',
        d.type,
        Boolean(d.isTwoStroke),
        d.cylinders,
        Number(d.boreMm) || 0,
        Number(d.strokeMm) || 0,
        Number(d.rodLengthMm) || 0,
        Number(d.compressionRatio) || 0,
        Number(d.flywheelInertia) || 0,
        Number(d.idleRpm) || 0,
        Number(d.redlineRpm) || 0,
        Number(d.peakTorqueNm) || 0,
        Number(d.torquePeakRpm) || 0,
        Number(d.camOverlap) || 0,
        d.fuelType,
        d.aspiration || 'na',
        Number(d.maxBoostBar) || 0,
        d.customRotaryLiters != null ? Number(d.customRotaryLiters) : '',
        d.soundProfile ? Number(d.soundProfile.exhaustOpenness) || 0 : 0
      ].join('|');
    }

    _isBuilderViewActive() {
      const viewEl = document.getElementById('viewBuilder');
      return Boolean(viewEl && viewEl.classList.contains('active'));
    }

    _computeSummaryPeakPs() {
      const d = this.draft;
      // Estimate peak PS accurately via headless EnginePhysics Dyno sweep (fixes #11, #139 & #156!)
      let estPs = 0;
      if (EngineSim.EnginePhysics) {
        try {
          const built = this.buildPresetCopy();
          // Preserve stock reference & ID when previewing an unmodified non-custom preset template
          const orig = EngineSim.PRESETS.find((x) => x.id === d.id);
          const isUnmodifiedStock = Boolean(
            orig &&
              !orig.isCustom &&
              orig.type === d.type &&
              orig.cylinders === d.cylinders &&
              Boolean(orig.isTwoStroke) === Boolean(d.isTwoStroke) &&
              orig.fuelType === d.fuelType &&
              Math.abs((orig.compressionRatio || 10) - (d.compressionRatio || 10)) < 0.05 &&
              Math.abs((orig.boreMm || 0) - (d.boreMm || 0)) < 0.1 &&
              Math.abs((orig.strokeMm || 0) - (d.strokeMm || 0)) < 0.1 &&
              Math.abs((orig.rodLengthMm || 0) - (d.rodLengthMm || 0)) < 0.5 &&
              Math.abs((orig.camOverlap || 0) - (d.camOverlap || 0)) < 0.005 &&
              Math.abs((orig.flywheelInertia || 0) - (d.flywheelInertia || 0)) < 0.005 &&
              orig.idleRpm === d.idleRpm &&
              orig.redlineRpm === d.redlineRpm &&
              orig.peakTorqueNm === d.peakTorqueNm &&
              orig.torquePeakRpm === d.torquePeakRpm
          );
          if (isUnmodifiedStock) {
            built.isCustom = false;
            built.id = orig.id;
          }
          const tmpPhys = new EngineSim.EnginePhysics(built);
          tmpPhys.damageEnabled = false;
          tmpPhys.setIgnition(true);
          tmpPhys.rpm = built.idleRpm;
          tmpPhys.omega = (built.idleRpm * Math.PI) / 30;
          tmpPhys.throttleInput = 1.0;
          tmpPhys.startDynoSweep();
          let steps = 0;
          while (tmpPhys.dynoSweep.active && steps < 1200) {
            tmpPhys.step(0.025);
            steps++;
          }
          const curve = tmpPhys.getDynoCurve();
          for (const pt of curve) {
            if (pt.powerPs > estPs) estPs = pt.powerPs;
          }
          estPs = Math.round(estPs);
        } catch (_err) {
          estPs = Math.round((d.peakTorqueNm * 0.86 * d.redlineRpm) / 7023.5);
        }
      } else {
        estPs = Math.round((d.peakTorqueNm * 0.86 * d.redlineRpm) / 7023.5);
      }
      return estPs;
    }

    _writeSummaryRows(dispL, dispCc, estPs) {
      const d = this.draft;
      const pistonSpeed = (2 * (d.strokeMm / 1000) * (d.redlineRpm / 60)).toFixed(1);
      const ratio = d.strokeMm / Math.max(1, d.boreMm);
      const charTxt = ratio < 0.94 ? 'Kurzhuber' : ratio > 1.06 ? 'Langhuber' : 'Quadratisch';
      const rodRatio = (d.rodLengthMm / Math.max(1, d.strokeMm)).toFixed(2);
      const cycleDeg = d.type === 'rotary' || d.isTwoStroke ? 360 : 720;

      // Disable crossplane/flatplane options when cylinders !== 8 or 2-stroke (fixes #25)
      if (this.selCrankPattern) {
        const is8FourStroke = Number(d.cylinders) === 8 && cycleDeg === 720;
        Array.from(this.selCrankPattern.options).forEach((opt) => {
          if (opt.value === 'crossplane' || opt.value === 'flatplane') {
            opt.disabled = !is8FourStroke;
          }
        });
        if (!is8FourStroke && (this.selCrankPattern.value === 'crossplane' || this.selCrankPattern.value === 'flatplane')) {
          this.selCrankPattern.value = 'even';
        }
      }

      const rows = [
        ['Hubraum', `${dispL.toFixed(2)} L (${dispCc} cc)`],
        ['Geschätzte Leistung', `ca. ${estPs} PS`],
        ['Kolbengeschwindigkeit', `${pistonSpeed} m/s${Number(pistonSpeed) > 25 ? ' ⚠' : ''}`],
        ['Charakteristik', `${charTxt} (${ratio.toFixed(2)})`],
        ['Pleuelverhältnis L/S', rodRatio],
        ['Zündabstand (Ø)', `${Math.round(cycleDeg / d.cylinders)}°`]
      ];
      this.summaryGrid.innerHTML = rows
        .map(([k, v]) => `<div class="spec-row"><span class="spec-k">${k}</span><span class="spec-v">${v}</span></div>`)
        .join('');
    }

    _renderSummary(dispL, dispCc, immediate = false) {
      const d = this.draft;
      const sig = this._getSummaryPhysicsSig(d);
      if (sig === this._summaryCacheSig && this._summaryCachePs !== null && !this._summaryDirty) {
        if (this._summaryDebounceTimer) {
          clearTimeout(this._summaryDebounceTimer);
          this._summaryDebounceTimer = null;
          this._pendingSummarySig = null;
        }
        this._writeSummaryRows(dispL, dispCc, this._summaryCachePs);
        return;
      }

      if (!this._isBuilderViewActive()) {
        if (this._summaryDebounceTimer) {
          clearTimeout(this._summaryDebounceTimer);
          this._summaryDebounceTimer = null;
          this._pendingSummarySig = null;
        }
        this._summaryDirty = true;
        const quickPs = Math.round((d.peakTorqueNm * 0.86 * d.redlineRpm) / 7023.5);
        this._writeSummaryRows(dispL, dispCc, quickPs);
        return;
      }

      if (immediate || this._summaryCacheSig === null || this._summaryDirty) {
        if (this._summaryDebounceTimer) {
          clearTimeout(this._summaryDebounceTimer);
          this._summaryDebounceTimer = null;
          this._pendingSummarySig = null;
        }
        this._summaryDirty = false;
        const estPs = this._computeSummaryPeakPs();
        this._summaryCacheSig = sig;
        this._summaryCachePs = estPs;
        this._writeSummaryRows(dispL, dispCc, estPs);
        return;
      }

      const quickPs = Math.round((d.peakTorqueNm * 0.86 * d.redlineRpm) / 7023.5);
      this._writeSummaryRows(dispL, dispCc, quickPs);

      if (this._pendingSummarySig === sig && this._summaryDebounceTimer) return;
      if (this._summaryDebounceTimer) clearTimeout(this._summaryDebounceTimer);
      this._pendingSummarySig = sig;
      this._summaryDebounceTimer = setTimeout(() => {
        this._summaryDebounceTimer = null;
        this._pendingSummarySig = null;
        if (!this._isBuilderViewActive()) {
          this._summaryDirty = true;
          return;
        }
        const curDispL = EngineSim.getPresetDisplacementLiters(this.draft);
        const curDispCc = Math.round(curDispL * 1000);
        const curSig = this._getSummaryPhysicsSig(this.draft);
        const estPs = this._computeSummaryPeakPs();
        this._summaryDirty = false;
        this._summaryCacheSig = curSig;
        this._summaryCachePs = estPs;
        this._writeSummaryRows(curDispL, curDispCc, estPs);
      }, 100);
    }
  }

  EngineSim.CustomEngineBuilder = CustomEngineBuilder;
})(window);
