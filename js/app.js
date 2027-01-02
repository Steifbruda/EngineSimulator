(function (global) {
  'use strict';

  const EngineSim = global.EngineSim;

  function storageGet(key, fallback = null) {
    try {
      const val = global.localStorage.getItem(key);
      return val === null ? fallback : val;
    } catch (_) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      global.localStorage.setItem(key, value);
    } catch (_) {
      // Ignore storage access/quota restrictions
    }
  }

  function initApp() {
    const savedCustom = EngineSim.CustomEngineBuilder ? EngineSim.CustomEngineBuilder.loadSavedEngines() : [];
    for (const ce of savedCustom) {
      if (!EngineSim.PRESETS.some((p) => p.id === ce.id)) {
        EngineSim.PRESETS.push(ce);
      }
    }

    const presets = EngineSim.PRESETS;
    const physics = new EngineSim.EnginePhysics(presets[0]);
    const audio = new EngineSim.EngineAudio();

    const cutawayCanvas = document.getElementById('cutawayCanvas');
    const cutawayRenderer = new EngineSim.EngineRenderer(cutawayCanvas);
    const cutawayCanvas3D = document.getElementById('cutawayCanvas3D');
    const btnView2D = document.getElementById('btnView2D');
    const btnView3D = document.getElementById('btnView3D');
    const controls3DBar = document.getElementById('controls3DBar');
    const cutawayLegend2D = document.getElementById('cutawayLegend2D');
    const sliderExplode3D = document.getElementById('sliderExplode3D');
    const chkTrans3D = document.getElementById('chkTrans3D');
    const chkClip3D = document.getElementById('chkClip3D');
    const btnShowAll3D = document.getElementById('btnShowAll3D');
    const btnAutoRotate3D = document.getElementById('btnAutoRotate3D');
    const btnResetCam3D = document.getElementById('btnResetCam3D');
    let autoRotate3D = false;
    const glbLoadStatusEl = document.getElementById('glbLoadStatus');
    const btnAnimPause = document.getElementById('btnAnimPause');
    const part3dToast = document.getElementById('part3dToast');
    let view3DMode = false;
    let engine3DView = null;
    let loading3D = false;
    let animPaused = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let needsStaticRender = true;
    if (btnAnimPause) {
      const syncAnimPauseBtn = () => {
        const label = animPaused ? 'Animation fortsetzen' : 'Animation pausieren';
        btnAnimPause.textContent = animPaused ? '▶' : '⏸';
        btnAnimPause.classList.toggle('active', animPaused);
        btnAnimPause.title = label;
        btnAnimPause.setAttribute('aria-label', label);
      };
      syncAnimPauseBtn();
      btnAnimPause.addEventListener('click', () => {
        animPaused = !animPaused;
        needsStaticRender = true;
        syncAnimPauseBtn();
      });
    }

    let lastGlbMsg = '';
    let dismissedGlbMsg = '';
    const renderGlbStatus = () => {
      if (!glbLoadStatusEl) return;
      const show = Boolean(view3DMode && lastGlbMsg && lastGlbMsg !== dismissedGlbMsg);
      glbLoadStatusEl.style.display = show ? 'flex' : 'none';
    };
    const setGlbStatus = (msg) => {
      if (!glbLoadStatusEl) return;
      const next = msg || '';
      if (next !== lastGlbMsg) dismissedGlbMsg = '';
      lastGlbMsg = next;
      glbLoadStatusEl.innerHTML = '';
      if (next) {
        const textEl = document.createElement('span');
        textEl.className = 'part3d-loading-text';
        textEl.textContent = next;
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'btn btn-ghost btn-sm part3d-loading-close';
        closeBtn.setAttribute('aria-label', 'Hinweis schließen');
        closeBtn.title = 'Hinweis schließen';
        closeBtn.textContent = '✕';
        closeBtn.onclick = (e) => {
          e.stopPropagation();
          dismissedGlbMsg = lastGlbMsg;
          renderGlbStatus();
        };
        glbLoadStatusEl.append(textEl, closeBtn);
      }
      renderGlbStatus();
      needsStaticRender = true;
    };

    const show3DPartToast = (info) => {
      if (!part3dToast || !info) return;
      const escTxt = (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
      part3dToast.innerHTML =
        `<strong>${escTxt(info.label)}</strong>${info.dims ? ` • ${escTxt(info.dims)}` : ''}` +
        ` <button type="button" data-act="jump" class="btn btn-accent btn-sm" style="margin-left:6px;padding:1px 6px;font-size:10px;">🛠️ Werkstatt</button>` +
        (info.partId ? ` <button type="button" data-act="hide" class="btn btn-ghost btn-sm" style="padding:1px 5px;font-size:10px;" title="Dieses Teil ausblenden">👁</button>` : '') +
        (info.partId ? ` <button type="button" data-act="iso" class="btn btn-ghost btn-sm" style="padding:1px 5px;font-size:10px;" title="Nur dieses Teil anzeigen">◎</button>` : '') +
        ` <button type="button" data-act="close" class="btn btn-ghost btn-sm" style="padding:1px 5px;font-size:10px;" aria-label="Hinweis schließen">✕</button>`;
      part3dToast.style.display = 'flex';
      const jumpBtn = part3dToast.querySelector('[data-act="jump"]');
      if (jumpBtn && info.workshopGroup) {
        jumpBtn.onclick = () => {
          switchView('workshop');
          workshopEcu.setCategory(info.workshopGroup);
        };
      }
      const hideBtn = part3dToast.querySelector('[data-act="hide"]');
      if (hideBtn) {
        hideBtn.onclick = () => {
          if (engine3DView) engine3DView.setPartVisibility(info.partId, false);
          needsStaticRender = true;
          part3dToast.style.display = 'none';
        };
      }
      const isoBtn = part3dToast.querySelector('[data-act="iso"]');
      if (isoBtn) {
        isoBtn.onclick = () => {
          if (engine3DView) engine3DView.isolatePart(info.partId);
          needsStaticRender = true;
        };
      }
      const closeBtn = part3dToast.querySelector('[data-act="close"]');
      if (closeBtn) {
        closeBtn.onclick = () => {
          clearTimeout(part3dToast._t);
          part3dToast.style.display = 'none';
        };
      }
      clearTimeout(part3dToast._t);
      const scheduleHide = () => {
        clearTimeout(part3dToast._t);
        part3dToast._t = setTimeout(() => { part3dToast.style.display = 'none'; }, 9000);
      };
      part3dToast.onmouseenter = () => clearTimeout(part3dToast._t);
      part3dToast.onmouseleave = scheduleHide;
      scheduleHide();
    };

    const setCutawayMode = async (use3D) => {
      view3DMode = Boolean(use3D);
      needsStaticRender = true;
      if (btnView2D) btnView2D.classList.toggle('active', !view3DMode);
      if (btnView3D) btnView3D.classList.toggle('active', view3DMode);
      if (cutawayCanvas) cutawayCanvas.style.display = view3DMode ? 'none' : '';
      if (cutawayCanvas3D) cutawayCanvas3D.style.display = view3DMode ? 'block' : 'none';
      if (controls3DBar) controls3DBar.style.display = view3DMode ? 'flex' : 'none';
      renderGlbStatus();
      if (cutawayLegend2D) cutawayLegend2D.style.display = view3DMode ? 'none' : '';
      if (view3DMode && !engine3DView && !loading3D && cutawayCanvas3D) {
        loading3D = true;
        try {
          const mod = await import('./engine3d/engine3d-view.js?v=20270102e');
          if (!view3DMode) return;
          engine3DView = new mod.Engine3DView(cutawayCanvas3D, show3DPartToast, setGlbStatus, (sectionActive, transparent) => {
            if (!chkTrans3D) return;
            chkTrans3D.disabled = sectionActive;
            chkTrans3D.checked = !sectionActive && transparent;
            chkTrans3D.closest('label').title = sectionActive ? 'Das Gehäuse ist in der Schnittansicht undurchsichtig.' : '';
          });
          if (engine3DView.setAutoRotate) engine3DView.setAutoRotate(autoRotate3D);
          if (sliderExplode3D && engine3DView.setExplode) engine3DView.setExplode(Number(sliderExplode3D.value) / 100);
          if (chkTrans3D && engine3DView.setTransparent) engine3DView.setTransparent(chkTrans3D.checked);
          if (chkClip3D && engine3DView.setClipping) engine3DView.setClipping(chkClip3D.checked);
          needsStaticRender = true;
        } catch (err) {
          console.error('3D load error:', err);
          setGlbStatus('');
          storageSet('res_view_mode', '2d');
          setCutawayMode(false);
        } finally {
          loading3D = false;
        }
      }
    };
    if (btnView2D) btnView2D.addEventListener('click', () => {
      storageSet('res_view_mode', '2d');
      setCutawayMode(false);
    });
    if (btnView3D) btnView3D.addEventListener('click', () => {
      storageSet('res_view_mode', '3d');
      setCutawayMode(true);
    });
    if (sliderExplode3D) sliderExplode3D.addEventListener('input', () => {
      if (engine3DView) engine3DView.setExplode(Number(sliderExplode3D.value) / 100);
      needsStaticRender = true;
    });
    if (chkTrans3D) chkTrans3D.addEventListener('change', () => {
      if (engine3DView) engine3DView.setTransparent(chkTrans3D.checked);
      needsStaticRender = true;
    });
    if (chkClip3D) chkClip3D.addEventListener('change', () => {
      if (engine3DView && engine3DView.setClipping) engine3DView.setClipping(chkClip3D.checked);
      needsStaticRender = true;
    });
    if (btnShowAll3D) btnShowAll3D.addEventListener('click', () => {
      if (engine3DView) engine3DView.showAllParts();
      needsStaticRender = true;
    });
    if (btnAutoRotate3D) btnAutoRotate3D.addEventListener('click', () => {
      autoRotate3D = !autoRotate3D;
      btnAutoRotate3D.classList.toggle('active-toggle', autoRotate3D);
      if (engine3DView && engine3DView.setAutoRotate) engine3DView.setAutoRotate(autoRotate3D);
      needsStaticRender = true;
    });
    if (btnResetCam3D) btnResetCam3D.addEventListener('click', () => {
      if (engine3DView) engine3DView.resetView();
      needsStaticRender = true;
    });
    if (cutawayCanvas3D) {
      cutawayCanvas3D.addEventListener('pointerdown', () => { needsStaticRender = true; });
      cutawayCanvas3D.addEventListener('pointermove', () => { needsStaticRender = true; });
      cutawayCanvas3D.addEventListener('wheel', () => { needsStaticRender = true; }, { passive: true });
    }
    window.addEventListener('resize', () => {
      needsStaticRender = true;
      if (engine3DView && view3DMode) engine3DView.resize();
    });
    const gaugeRenderer = new EngineSim.GaugeRenderer(document.getElementById('gaugeCanvas'));
    const dynoCanvasEl = document.getElementById('dynoCanvas');
    const dynoRenderer = new EngineSim.DynoRenderer(dynoCanvasEl);
    if (dynoCanvasEl) {
      dynoCanvasEl.addEventListener('mousemove', () => { needsStaticRender = true; });
      dynoCanvasEl.addEventListener('mouseleave', () => { needsStaticRender = true; });
    }
    const scopeCanvasEl = document.getElementById('scopeCanvas');
    const scopeRenderer = new EngineSim.ScopeRenderer(scopeCanvasEl);
    const kinematicsRenderer = EngineSim.KinematicsRenderer ? new EngineSim.KinematicsRenderer(scopeCanvasEl) : null;
    const btnScopeSpecs = document.getElementById('btnScopeSpecs');
    const btnScopeParts = document.getElementById('btnScopeParts');
    const btnScopeAudio = document.getElementById('btnScopeAudio');
    const btnScopeKin = document.getElementById('btnScopeKin');
    const scopePanelTitle = document.getElementById('scopePanelTitle');
    const specsPanelWrap = document.getElementById('specsPanelWrap');
    const partsPanelWrap = document.getElementById('partsPanelWrap');
    const scopeCanvasWrap = document.getElementById('scopeCanvasWrap');
    const audioModeBadgeEl = document.getElementById('audioModeBadge');
    const btnHardwareEditEl = document.getElementById('btnHardwareEdit');
    let scopeMode = 'specs';
    const setScopeTab = (mode) => {
      scopeMode = mode;
      needsStaticRender = true;
      if (btnScopeSpecs) btnScopeSpecs.classList.toggle('active', mode === 'specs');
      if (btnScopeParts) btnScopeParts.classList.toggle('active', mode === 'parts');
      if (btnScopeAudio) btnScopeAudio.classList.toggle('active', mode === 'audio');
      if (btnScopeKin) btnScopeKin.classList.toggle('active', mode === 'kin');
      if (specsPanelWrap) specsPanelWrap.style.display = mode === 'specs' ? '' : 'none';
      if (partsPanelWrap) partsPanelWrap.style.display = mode === 'parts' ? '' : 'none';
      if (scopeCanvasWrap) scopeCanvasWrap.style.display = mode === 'audio' || mode === 'kin' ? '' : 'none';
      if (btnHardwareEditEl) btnHardwareEditEl.style.display = mode === 'parts' ? '' : 'none';
      if (audioModeBadgeEl) audioModeBadgeEl.style.display = mode === 'audio' ? '' : 'none';
      if (scopePanelTitle) {
        scopePanelTitle.textContent =
          mode === 'specs'
            ? 'Technische Daten'
            : mode === 'parts'
              ? 'Verbaute Komponenten'
              : mode === 'kin'
                ? 'Kolben-Kinematik'
                : 'Abgas-Wellenform';
      }
    };
    if (btnScopeSpecs) btnScopeSpecs.addEventListener('click', () => setScopeTab('specs'));
    if (btnScopeParts) btnScopeParts.addEventListener('click', () => setScopeTab('parts'));
    if (btnScopeAudio) btnScopeAudio.addEventListener('click', () => setScopeTab('audio'));
    if (btnScopeKin) btnScopeKin.addEventListener('click', () => setScopeTab('kin'));

    // Navigation & Views
    const mainNav = document.getElementById('mainNav');
    const views = {
      cockpit: document.getElementById('viewCockpit'),
      builder: document.getElementById('viewBuilder'),
      workshop: document.getElementById('viewWorkshop'),
      ecu: document.getElementById('viewEcu'),
      obd: document.getElementById('viewObd'),
      drive3d: document.getElementById('viewDrive3D')
    };
    let activeView = 'cockpit';
    let drive3DView = null;
    let loadingDrive3D = false;
    const d3 = (id) => document.getElementById(id);
    const drive3dCanvas = d3('drive3dCanvas');
    const d3CamBtns = d3('d3CamBtns');
    const selD3Vehicle = d3('selD3Vehicle');
    const btnD3Hood = d3('btnD3Hood');
    const btnD3Auto = d3('btnD3Auto');
    const btnD3Esp = d3('btnD3Esp');
    const d3HoodLabels = { closed: 'Haube: zu', open: 'Haube: offen', clear: 'Haube: Glas' };
    let selectedDrive3DVehicle = storageGet('res_d3_vehicle', 'auto') || 'auto';
    let drive3DEspEnabled = storageGet('res_d3_esp', 'on') !== 'off';
    let vehicleSelectPopulated = false;

    let _minimapBounds = null;
    const drawDrive3DMinimap = (tel) => {
      const mm = d3('d3MinimapCanvas');
      if (!mm || !Array.isArray(tel.trackPoints) || tel.trackPoints.length < 4) return;
      const ctx = mm.getContext('2d');
      if (!ctx) return;
      const pts = tel.trackPoints;
      if (!_minimapBounds || _minimapBounds.ref !== pts) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (let i = 0; i < pts.length; i += 4) {
          const p = pts[i];
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.z < minZ) minZ = p.z;
          if (p.z > maxZ) maxZ = p.z;
        }
        const pad = 12;
        const sx = (mm.width - pad * 2) / Math.max(1, maxX - minX);
        const sy = (mm.height - pad * 2) / Math.max(1, maxZ - minZ);
        const scale = Math.min(sx, sy);
        const ox = (mm.width - (maxX - minX) * scale) * 0.5;
        const oy = (mm.height - (maxZ - minZ) * scale) * 0.5;
        _minimapBounds = { ref: pts, minX, minZ, scale, ox, oy };
      }
      const { minX, minZ, scale, ox, oy } = _minimapBounds;
      const tx = (x) => ox + (x - minX) * scale;
      const ty = (z) => oy + (z - minZ) * scale;
      ctx.clearRect(0, 0, mm.width, mm.height);
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.58)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 5) {
        const px = tx(pts[i].x);
        const py = ty(pts[i].z);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      // Startlinie
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tx(pts[0].x), ty(pts[0].z), 3, 0, Math.PI * 2);
      ctx.fill();

      // Fahrzeug-Richtungspfeil
      if (typeof tel.x === 'number' && typeof tel.z === 'number') {
        const cx = tx(tel.x);
        const cy = ty(tel.z);
        const ang = Math.atan2(Math.sin(tel.heading || 0), -Math.cos(tel.heading || 0));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-4, -4);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    };

    const renderDrive3DTelemetry = (tel) => {
      const time = (t) => (t === null ? '—' : `${t.toFixed(2)} s`);
      const bestTxt = (t) => (t === null ? '' : `PB ${t.toFixed(2)} s`);
      d3('d3SpeedVal').textContent = Math.round(tel.speedKmh);
      d3('d3GearVal').textContent = tel.gear;
      d3('d3RpmVal').textContent = Math.round(tel.rpm);
      d3('d3BoostVal').textContent = `${tel.boostBar >= 0 ? '+' : ''}${tel.boostBar.toFixed(2)} bar`;
      d3('d3DistVal').textContent = `${Math.round(tel.distanceM)} m`;
      d3('d3SlipBar').style.width = `${Math.round(tel.slip * 100)}%`;

      const rpmFill = d3('d3RpmFill');
      if (rpmFill) {
        const red = Math.max(1000, tel.redlineRpm || 7000);
        const frac = Math.max(0, Math.min(1, (tel.rpm || 0) / red));
        rpmFill.style.width = `${(frac * 100).toFixed(1)}%`;
        rpmFill.classList.toggle('redline', frac >= 0.92);
      }
      const tcBadge = d3('d3TcBadge');
      if (tcBadge) tcBadge.style.display = tel.tcActive ? '' : 'none';
      const surfBadge = d3('d3SurfBadge');
      if (surfBadge) {
        const showSurf = tel.surface && tel.surface !== 'asphalt';
        surfBadge.style.display = showSurf ? '' : 'none';
        if (showSurf) surfBadge.textContent = tel.surface === 'grass' ? 'Wiese' : 'Curb';
      }

      d3('d3T0100').textContent = time(tel.result.t100);
      if (d3('d3Best0100')) d3('d3Best0100').textContent = bestTxt(tel.best.t100);
      d3('d3T100200').textContent = time(tel.result.t100to200);
      if (d3('d3Best100200')) d3('d3Best100200').textContent = bestTxt(tel.best.t100to200);
      d3('d3TQuarter').textContent = time(tel.result.quarter);
      if (d3('d3BestQuarter')) d3('d3BestQuarter').textContent = bestTxt(tel.best.quarter);
      d3('d3Trap').textContent = tel.result.quarterKmh === null ? '—' : `${Math.round(tel.result.quarterKmh)} km/h`;
      drawDrive3DMinimap(tel);
    };
    const setDrive3DStatus = (msg) => {
      d3('d3Status').textContent = msg;
      d3('d3Status').style.display = msg ? 'block' : 'none';
    };
    const syncDrive3DAuto = () => {
      if (!btnD3Auto) return;
      btnD3Auto.textContent = physics.autoShift ? 'Automatik: EIN' : 'Automatik: AUS';
      btnD3Auto.classList.toggle('active', physics.autoShift);
    };
    const syncDrive3DEsp = () => {
      if (!btnD3Esp) return;
      btnD3Esp.textContent = drive3DEspEnabled ? 'ESP/TC: EIN' : 'ESP/TC: AUS';
      btnD3Esp.classList.toggle('active', drive3DEspEnabled);
      if (drive3DView) drive3DView.setEspEnabled(drive3DEspEnabled);
    };
    const setDrive3DCamera = (mode) => {
      d3CamBtns.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.cam === mode));
      if (drive3DView) drive3DView.setCameraMode(mode);
    };
    const setDrive3DHood = (mode) => {
      if (drive3DView && drive3DView.car && !drive3DView.car.hasHood) {
        btnD3Hood.disabled = true;
        btnD3Hood.textContent = 'Haube: —';
        return;
      }
      btnD3Hood.disabled = false;
      btnD3Hood.textContent = d3HoodLabels[mode];
      if (drive3DView) drive3DView.setHood(mode);
    };
    const syncDrive3DVehicleUI = (_spec, car) => {
      const hasHood = !car || car.hasHood;
      btnD3Hood.disabled = !hasHood;
      btnD3Hood.textContent = hasHood ? (d3HoodLabels[drive3DView ? drive3DView.hood : 'closed'] || d3HoodLabels.closed) : 'Haube: —';
    };
    const populateVehicleSelect = (vehicles) => {
      if (vehicleSelectPopulated || !selD3Vehicle) return;
      vehicleSelectPopulated = true;
      for (const v of vehicles) {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = `${v.isBike ? '🏍️' : '🚘'} ${v.name}`;
        selD3Vehicle.appendChild(opt);
      }
      selD3Vehicle.value = vehicles.some((v) => v.id === selectedDrive3DVehicle) ? selectedDrive3DVehicle : 'auto';
    };
    const next = (list, value) => list[(list.indexOf(value) + 1) % list.length];
    const drive3DAction = (name) => {
      if (!drive3DView) return;
      if (name === 'camera') setDrive3DCamera(next(drive3DModule.CAMERAS, drive3DView.cameraMode));
      else if (name === 'hood') {
        if (!drive3DView.car || drive3DView.car.hasHood) setDrive3DHood(next(drive3DModule.HOODS, drive3DView.hood));
      } else if (name === 'reset') drive3DView.resetRun(physics);
      else if (name === 'auto') {
        physics.autoShift = !physics.autoShift;
        syncTransmissionUI();
        syncDrive3DAuto();
      } else if (name === 'esp') {
        drive3DEspEnabled = !drive3DEspEnabled;
        storageSet('res_d3_esp', drive3DEspEnabled ? 'on' : 'off');
        syncDrive3DEsp();
      }
    };

    let drive3DModule = null;
    const openDrive3D = async () => {
      ensureAudioStarted();
      releaseAllHolds();
      syncDrive3DAuto();
      syncDrive3DEsp();
      if (drive3DView || loadingDrive3D) return;
      loadingDrive3D = true;
      try {
        drive3DModule = await import('./drive3d/drive3d-view.js?v=20270102e');
        if (activeView !== 'drive3d') return; // Tab inzwischen wieder verlassen
        populateVehicleSelect(drive3DModule.VEHICLES || []);
        drive3DView = new drive3DModule.Drive3DView(drive3dCanvas, {
          onTelemetry: renderDrive3DTelemetry,
          onStatus: setDrive3DStatus,
          onAction: drive3DAction,
          onVehicleChange: syncDrive3DVehicleUI,
          shortcutsEnabled: () => shortcutsEnabled && !(patchnotesDialog && patchnotesDialog.open),
          vehicleId: selectedDrive3DVehicle,
          preset: physics.preset,
          espEnabled: drive3DEspEnabled
        });
        drive3DView.resetRun(physics); // jede Fahrt beginnt stehend an der Startlinie
        setDrive3DCamera('chase');
        setDrive3DHood('closed');
      } catch (err) {
        console.error('Drive3D load error:', err);
        setDrive3DStatus('⚠️ 3D-Testfahrt konnte nicht gestartet werden');
      } finally {
        loadingDrive3D = false;
      }
    };
    const closeDrive3D = () => {
      if (!drive3DView) return;
      drive3DView.dispose(physics);
      drive3DView = null;
    };

    d3CamBtns.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cam]');
      if (btn) setDrive3DCamera(btn.dataset.cam);
    });
    if (selD3Vehicle) {
      selD3Vehicle.addEventListener('change', () => {
        selectedDrive3DVehicle = selD3Vehicle.value || 'auto';
        storageSet('res_d3_vehicle', selectedDrive3DVehicle);
        if (drive3DView) drive3DView.setVehicle(selectedDrive3DVehicle, physics.preset);
        selD3Vehicle.blur();
      });
    }
    btnD3Hood.addEventListener('click', () => drive3DAction('hood'));
    btnD3Auto.addEventListener('click', () => drive3DAction('auto'));
    if (btnD3Esp) btnD3Esp.addEventListener('click', () => drive3DAction('esp'));
    d3('btnD3Reset').addEventListener('click', () => drive3DAction('reset'));
    d3('btnD3Up').addEventListener('click', () => { physics.shiftUp(); updateGearUI(); });
    d3('btnD3Down').addEventListener('click', () => { physics.shiftDown(); updateGearUI(); });
    // Jeder Finger hält seine eigene Taste
    document.querySelectorAll('[data-drive]').forEach((btn) => {
      const release = (e) => {
        if (drive3DView) drive3DView.controls.release(btn.dataset.drive, `zeiger-${e.pointerId}`);
      };
      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (!drive3DView) return;
        e.preventDefault();
        if (btn.setPointerCapture) {
          try { btn.setPointerCapture(e.pointerId); } catch (_err) {}
        }
        drive3DView.controls.press(btn.dataset.drive, `zeiger-${e.pointerId}`);
      });
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    const btnThemeToggle = document.getElementById('btnThemeToggle');
    const btnShortcutsToggle = document.getElementById('btnShortcutsToggle');
    const btnToggleMotorView = document.getElementById('btnToggleMotorView');
    const btnUndoAction = document.getElementById('btnUndoAction');
    const patchnotesDialog = document.getElementById('patchnotesDialog');
    const patchnotesBody = document.getElementById('patchnotesBody');
    const btnVersionBadge = document.getElementById('btnVersionBadge');
    const btnPatchnotes = document.getElementById('btnPatchnotes');
    const btnClosePatchnotes = document.getElementById('btnClosePatchnotes');
    const btnClosePatchnotesFooter = document.getElementById('btnClosePatchnotesFooter');

    let patchnotesLoaded = false;

    const appendInlineMarkdown = (parent, text) => {
      const appendCodeSpans = (target, s) => {
        const codeRe = /`([^`]+)`/g;
        let idx = 0;
        let m;
        while ((m = codeRe.exec(s)) !== null) {
          if (m.index > idx) target.appendChild(document.createTextNode(s.slice(idx, m.index)));
          const code = document.createElement('code');
          code.textContent = m[1];
          target.appendChild(code);
          idx = codeRe.lastIndex;
        }
        if (idx < s.length) target.appendChild(document.createTextNode(s.slice(idx)));
      };
      const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g;
      let lastIndex = 0;
      let match;
      while ((match = tokenRe.exec(text)) !== null) {
        if (match.index > lastIndex) {
          parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
        }
        const token = match[0];
        if (token.startsWith('**') && token.endsWith('**')) {
          const strong = document.createElement('strong');
          appendCodeSpans(strong, token.slice(2, -2));
          parent.appendChild(strong);
        } else if (token.startsWith('`') && token.endsWith('`')) {
          const code = document.createElement('code');
          code.textContent = token.slice(1, -1);
          parent.appendChild(code);
        }
        lastIndex = tokenRe.lastIndex;
      }
      if (lastIndex < text.length) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex)));
      }
    };

    const renderPatchnotesMarkdown = (mdText) => {
      if (!patchnotesBody) return;
      patchnotesBody.textContent = '';
      const lines = mdText.replace(/\r\n/g, '\n').split('\n');
      let section = null;
      let list = null;

      const ensureSection = (title) => {
        section = document.createElement('section');
        section.className = 'patchnotes-release';
        if (title) {
          const h3 = document.createElement('h3');
          h3.textContent = title;
          section.appendChild(h3);
        }
        patchnotesBody.appendChild(section);
        list = null;
      };

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
          list = null;
          continue;
        }
        if (line.startsWith('# ')) continue;
        if (line.startsWith('## ')) {
          ensureSection(line.slice(3).trim());
          continue;
        }
        if (!section) ensureSection('Änderungen');
        if (line.startsWith('### ')) {
          const h4 = document.createElement('h4');
          h4.textContent = line.slice(4).trim();
          section.appendChild(h4);
          list = null;
          continue;
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          if (!list) {
            list = document.createElement('ul');
            section.appendChild(list);
          }
          const li = document.createElement('li');
          appendInlineMarkdown(li, line.slice(2).trim());
          list.appendChild(li);
          continue;
        }
        list = null;
        const p = document.createElement('p');
        appendInlineMarkdown(p, line);
        section.appendChild(p);
      }

      if (!patchnotesBody.hasChildNodes()) {
        const p = document.createElement('p');
        p.className = 'patchnotes-status';
        p.textContent = 'Keine Patchnotes gefunden.';
        patchnotesBody.appendChild(p);
      }
    };

    const openPatchnotes = async () => {
      if (!patchnotesDialog) return;
      if (typeof patchnotesDialog.showModal === 'function') {
        if (!patchnotesDialog.open) patchnotesDialog.showModal();
      } else {
        patchnotesDialog.setAttribute('open', '');
      }
      if (patchnotesLoaded || !patchnotesBody) return;
      try {
        const res = await fetch('CHANGELOG.md?v=20261227p', { cache: 'no-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const mdText = await res.text();
        renderPatchnotesMarkdown(mdText);
        patchnotesLoaded = true;
      } catch (_err) {
        patchnotesBody.textContent = '';
        const p = document.createElement('p');
        p.className = 'patchnotes-status';
        p.textContent = 'Patchnotes konnten nicht geladen werden. Bitte über einen lokalen Webserver starten oder CHANGELOG.md direkt öffnen.';
        patchnotesBody.appendChild(p);
      }
    };

    const closePatchnotes = () => {
      if (!patchnotesDialog) return;
      if (typeof patchnotesDialog.close === 'function') {
        if (patchnotesDialog.open) patchnotesDialog.close();
      } else {
        patchnotesDialog.removeAttribute('open');
      }
    };

    if (btnVersionBadge) btnVersionBadge.addEventListener('click', openPatchnotes);
    if (btnPatchnotes) btnPatchnotes.addEventListener('click', openPatchnotes);
    if (btnClosePatchnotes) btnClosePatchnotes.addEventListener('click', closePatchnotes);
    if (btnClosePatchnotesFooter) btnClosePatchnotesFooter.addEventListener('click', closePatchnotes);
    if (patchnotesDialog) {
      patchnotesDialog.addEventListener('click', (e) => {
        if (e.target === patchnotesDialog) closePatchnotes();
      });
    }

    let shortcutsEnabled = storageGet('res_shortcuts') !== 'off';
    if (btnShortcutsToggle) {
      btnShortcutsToggle.textContent = shortcutsEnabled ? '⌨️ Shortcuts: EIN' : '⌨️ Shortcuts: AUS';
      btnShortcutsToggle.addEventListener('click', () => {
        shortcutsEnabled = !shortcutsEnabled;
        storageSet('res_shortcuts', shortcutsEnabled ? 'on' : 'off');
        btnShortcutsToggle.textContent = shortcutsEnabled ? '⌨️ Shortcuts: EIN' : '⌨️ Shortcuts: AUS';
      });
    }

    if (btnThemeToggle) {
      const savedLight = storageGet('res_theme') === 'light';
      if (savedLight) document.body.classList.add('light-mode');
      btnThemeToggle.textContent = savedLight ? '☀️ Hell' : '🌙 Dunkel';
      btnThemeToggle.addEventListener('click', () => {
        const isLight = document.body.classList.toggle('light-mode');
        storageSet('res_theme', isLight ? 'light' : 'dark');
        btnThemeToggle.textContent = isLight ? '☀️ Hell' : '🌙 Dunkel';
      });
    }

    let motorViewVisible = storageGet('res_motor_view') !== 'off';
    if (!motorViewVisible) document.body.classList.add('motor-hidden');
    if (btnToggleMotorView) {
      btnToggleMotorView.textContent = motorViewVisible ? '🧊 Motor: EIN' : '🧊 Motor: AUS';
      btnToggleMotorView.addEventListener('click', () => {
        motorViewVisible = !motorViewVisible;
        storageSet('res_motor_view', motorViewVisible ? 'on' : 'off');
        document.body.classList.toggle('motor-hidden', !motorViewVisible);
        btnToggleMotorView.textContent = motorViewVisible ? '🧊 Motor: EIN' : '🧊 Motor: AUS';
        if (motorViewVisible && engine3DView && view3DMode) engine3DView.resize();
        needsStaticRender = true;
      });
    }

    let _undoState = null;
    let _restoringUndo = false;
    const clearUndoState = () => {
      _undoState = null;
      if (btnUndoAction) btnUndoAction.style.display = 'none';
    };
    const saveUndoState = () => {
      _undoState = {
        presetId: physics.preset.id,
        parts: JSON.parse(JSON.stringify(physics.parts)),
        ecu: JSON.parse(JSON.stringify(physics.ecu)),
        tuning: JSON.parse(JSON.stringify(physics.tuning)),
        userExhaustOpenness: physics._userExhaustOpenness,
        prevFuelBeforeE85: physics._prevFuelBeforeE85,
        autoShift: physics.autoShift
      };
      if (btnUndoAction) btnUndoAction.style.display = '';
    };
    if (btnUndoAction) {
      btnUndoAction.addEventListener('click', () => {
        if (!_undoState) return;
        if (_undoState.presetId !== physics.preset.id) {
          clearUndoState();
          return;
        }
        const snap = _undoState;
        clearUndoState();
        _restoringUndo = true;
        try {
          physics._userExhaustOpenness = snap.userExhaustOpenness;
          physics._prevFuelBeforeE85 = snap.prevFuelBeforeE85;
          Object.assign(physics.parts, snap.parts);
          physics.ecu = snap.ecu;
          physics.recomputeHardwareStats();
          Object.assign(physics.tuning, snap.tuning);
          if (typeof physics._userExhaustOpenness === 'number' && Number.isFinite(physics._userExhaustOpenness)) {
            physics.hw.exhaustOpenness = physics._userExhaustOpenness;
            physics.tuning.exhaustOpenness = physics._userExhaustOpenness;
          }
          const maxG = physics.getMaxGear();
          if (physics.gear > maxG) physics.gear = maxG;
          physics.autoShift = Boolean(snap.autoShift);
          if (physics.shiftState) physics.shiftState.active = false;
          sessionPeakTorqueNm = 0;
          renderSpecs();
          renderInstalledPartsList();
          syncTuningUI();
          buildGearButtons();
          populateQuickTransSelect();
          syncTransmissionUI();
          syncDrive3DAuto();
          workshopEcu.renderAll();
          workshopEcu.renderEcuPresets();
          updateIgnitionUI();
          if (obdController) obdController.renderAll();
          needsStaticRender = true;
        } finally {
          _restoringUndo = false;
        }
      });
    }

    const cutawayPanel = document.getElementById('cutawayPanel');
    const cockpitCutawayHost = document.getElementById('cockpitCutawayHost');
    const workshopPreviewMount = document.getElementById('workshopPreviewMount');
    const builderPreviewMount = document.getElementById('builderPreviewMount');
    const ecuPreviewMount = document.getElementById('ecuPreviewMount');
    const obdPreviewMount = document.getElementById('obdPreviewMount');
    const wsLiveAsp = document.getElementById('wsLiveAsp');
    const wsLiveRpm = document.getElementById('wsLiveRpm');
    const wsLiveBoost = document.getElementById('wsLiveBoost');
    const wsLivePower = document.getElementById('wsLivePower');
    const wsLiveCr = document.getElementById('wsLiveCr');

    const mountCutawayForView = (viewName) => {
      if (!cutawayPanel) return;
      const target =
        viewName === 'workshop'
          ? workshopPreviewMount
          : viewName === 'builder'
          ? builderPreviewMount
          : viewName === 'ecu'
          ? ecuPreviewMount
          : viewName === 'obd'
          ? obdPreviewMount
          : cockpitCutawayHost;
      if (target && cutawayPanel.parentNode !== target) {
        target.appendChild(cutawayPanel);
        if (engine3DView && view3DMode) {
          engine3DView.resize();
        }
      }
    };

    function switchView(viewName) {
      activeView = viewName;
      if (cutawayRenderer && cutawayRenderer.hoveredZone !== null) {
        cutawayRenderer.hoveredZone = null;
      }
      if (cutawayCanvas) {
        cutawayCanvas.style.cursor = 'default';
      }
      Object.entries(views).forEach(([key, el]) => {
        if (el) el.classList.toggle('active', key === viewName);
      });
      Array.from(mainNav.querySelectorAll('.nav-tab')).forEach((tab) => {
        const isActive = tab.dataset.view === viewName;
        tab.classList.toggle('active', isActive);
        tab.setAttribute('aria-selected', String(isActive));
      });
      document.body.classList.toggle('drive3d-active', viewName === 'drive3d');
      mountCutawayForView(viewName);
      if (viewName === 'builder' && builder) {
        builder.refreshTemplates();
        builder.syncUI(true);
      }
      if (viewName === 'workshop') workshopEcu.renderWorkshop();
      if (viewName === 'ecu') {
        workshopEcu.renderEcuTable();
        workshopEcu.renderEcuStrategies();
      }
      if (viewName === 'obd' && obdController) {
        obdController.renderAll();
      }
      if (viewName === 'drive3d') openDrive3D();
      else closeDrive3D();
      needsStaticRender = true;
    }

    mainNav.addEventListener('click', (e) => {
      const tab = e.target.closest('.nav-tab');
      if (tab) switchView(tab.dataset.view);
    });

    // DOM elements
    const presetListEl = document.getElementById('presetList');
    const presetCatFilter = document.getElementById('presetCatFilter');
    const specsGridEl = document.getElementById('specsGrid');
    const btnFuelToggle = document.getElementById('btnFuelToggle');
    const btnIgnition = document.getElementById('btnIgnition');
    const btnStarter = document.getElementById('btnStarter');
    const btnMute = document.getElementById('btnMute');
    const sliderVolume = document.getElementById('sliderVolume');
    const sliderThrottle = document.getElementById('sliderThrottle');
    const btnRevHold = document.getElementById('btnRevHold');
    const btnLaunchHold = document.getElementById('btnLaunchHold');
    const btnWorkshopRev = document.getElementById('btnWorkshopRev');
    const btnWorkshopBack = document.getElementById('btnWorkshopBack');
    const btnEcuRev = document.getElementById('btnEcuRev');
    const btnEcuLaunch = document.getElementById('btnEcuLaunch');
    const btnObdRev = document.getElementById('btnObdRev');
    const btnGoWorkshop = document.getElementById('btnGoWorkshop');
    const btnGoEcu = document.getElementById('btnGoEcu');
    const btnEditCurrentEngine = document.getElementById('btnEditCurrentEngine');
    const btnBldRev = document.getElementById('btnBldRev');
    const btnHardwareEdit = document.getElementById('btnHardwareEdit');
    const installedPartsList = document.getElementById('installedPartsList');

    const valThrottlePct = document.getElementById('valThrottlePct');
    const btnDynoSweep = document.getElementById('btnDynoSweep');
    const btnDynoSave = document.getElementById('btnDynoSave');
    const btnDynoPng = document.getElementById('btnDynoPng');
    const valWaterTemp = document.getElementById('valWaterTemp');
    const valOilTemp = document.getElementById('valOilTemp');
    const valOilPress = document.getElementById('valOilPress');
    const valEgtTemp = document.getElementById('valEgtTemp');
    const vitalWaterCell = document.getElementById('vitalWaterCell');
    const vitalOilCell = document.getElementById('vitalOilCell');
    const vitalOilPressCell = document.getElementById('vitalOilPressCell');
    const vitalEgtCell = document.getElementById('vitalEgtCell');
    const btnDynoClear = document.getElementById('btnDynoClear');
    const sliderSlowMo = document.getElementById('sliderSlowMo');
    const valSlowMo = document.getElementById('valSlowMo');
    const slowMoPresets = document.getElementById('slowMoPresets');
    const audioModeBadge = document.getElementById('audioModeBadge');
    const gearButtons = document.getElementById('gearButtons');
    const quickTransSelect = document.getElementById('quickTransSelect');
    const btnAutoShift = document.getElementById('btnAutoShift');
    const btnShiftDown = document.getElementById('btnShiftDown');
    const btnShiftUp = document.getElementById('btnShiftUp');
    const btnClutchHold = document.getElementById('btnClutchHold');
    const btnBrakeHold = document.getElementById('btnBrakeHold');
    const shiftLights = Array.from(document.querySelectorAll('#shiftLights span'));

    // Telemetry elements
    const valPower = document.getElementById('valPower');
    const valPowerKw = document.getElementById('valPowerKw');
    const valTorque = document.getElementById('valTorque');
    const valTorquePeak = document.getElementById('valTorquePeak');
    const valSpeed = document.getElementById('valSpeed');
    const valGearSub = document.getElementById('valGearSub');
    const valTopSpeed = document.getElementById('valTopSpeed');
    const speedBarFill = document.getElementById('speedBarFill');
    const valBoost = document.getElementById('valBoost');
    const valMap = document.getElementById('valMap');
    const valAfr = document.getElementById('valAfr');
    const valTemp = document.getElementById('valTemp');

    // Quick Tuning elements
    const tuneRedline = document.getElementById('tuneRedline');
    const tuneRedlineVal = document.getElementById('tuneRedlineVal');
    const tuneBoost = document.getElementById('tuneBoost');
    const tuneBoostVal = document.getElementById('tuneBoostVal');
    const tuneExhaust = document.getElementById('tuneExhaust');
    const tuneExhaustVal = document.getElementById('tuneExhaustVal');
    const tuneCrackle = document.getElementById('tuneCrackle');
    const tuneCrackleLabel = document.getElementById('tuneCrackleLabel');
    const tuneCrackleVal = document.getElementById('tuneCrackleVal');
    const tuneBrake = document.getElementById('tuneBrake');
    const tuneBrakeVal = document.getElementById('tuneBrakeVal');
    const limiterToggle = document.getElementById('limiterToggle');
    const limiterHardBtn = document.getElementById('limiterHardBtn');
    const btnResetTuning = document.getElementById('btnResetTuning');

    let revHoldActive = false;
    let launchHoldActive = false;
    let wasThrottleOverridden = false;
    let clutchHoldActive = false;
    let brakeHoldActive = false;
    let baseThrottle = 0;
    let topSpeedKmh = 0;
    let sessionPeakTorqueNm = 0;

    function ensureAudioStarted() {
      if (!audio.ready) {
        audio.init().then(() => {
          updateAudioBadge();
        });
      } else {
        audio.resumeSync();
        updateAudioBadge();
      }
    }

    function updateAudioBadge() {
      if (audio.muted) {
        audioModeBadge.textContent = 'Stumm';
        return;
      }
      if (!audio.ready) {
        audioModeBadge.textContent = 'Klicken für Audio';
        return;
      }
      if (audio.ctx && audio.ctx.state === 'suspended') {
        audioModeBadge.textContent = 'Audio pausiert (Klicken)';
        return;
      }
      audioModeBadge.textContent = audio.mode === 'worklet' ? 'AudioWorklet DSP' : 'WebAudio DSP';
    }

    // Start audio only on interactive control actions, not when clicking inputs/search/tabs (fixes #44!)
    window.addEventListener('pointerdown', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('input, select, textarea, .nav-tab, .preset-search-wrap, .specs-panel-wrap')) return;
      if (t.closest('#btnRevHold, #btnStarter, #btnIgnition, #btnMute, #btnWorkshopRev, #btnEcuRev, #btnBldRev, #btnObdRev, #btnDynoSweep, .preset-item, #audioModeBadge')) {
        ensureAudioStarted();
      }
    });

    const workshopEcu = new EngineSim.WorkshopECUController(physics, {
      onBeforeDestructiveAction: saveUndoState,
      onHardwareChanged: (opts) => {
        if (!_restoringUndo && !(opts && opts.preserveUndo)) {
          clearUndoState();
        }
        sessionPeakTorqueNm = 0;
        renderSpecs();
        renderInstalledPartsList();
        syncTuningUI();
        buildGearButtons();
        syncTransmissionUI();
        needsStaticRender = true;
      },
      onSyncQuickTuning: () => {
        syncTuningUI();
        renderSpecs();
        needsStaticRender = true;
      }
    });

    const obdController = EngineSim.EngineOBDController
      ? new EngineSim.EngineOBDController(physics, {
          onOpenObd: () => switchView('obd'),
          onStateChanged: () => {
            updateIgnitionUI();
            renderInstalledPartsList();
            workshopEcu.renderBuildHealth();
            needsStaticRender = true;
          }
        })
      : null;

    // Lightweight live preview physics instance for Motorenbauer draft (never alters Cockpit engine until Apply!)
    const builderPreviewPhysics = new EngineSim.EnginePhysics(presets[0], true);
    builderPreviewPhysics.damageEnabled = false;
    builderPreviewPhysics.setIgnition(true);
    let _bldPrevSig = '';
    const syncBuilderPreview = (draft) => {
      if (!draft) return;
      const p = draft;
      const targetCyls = Math.max(1, Number(p.cylinders) || 4);
      const sig = [
        p.type,
        targetCyls,
        Boolean(p.isTwoStroke),
        p.fuelType,
        p.aspiration || 'na',
        Number(p.maxBoostBar) || 0,
        Number(p.compressionRatio) || 0,
        Number(p.camOverlap) || 0,
        Number(p.boreMm) || 0,
        Number(p.strokeMm) || 0,
        Number(p.rodLengthMm) || 0,
        p.isWEngine || p._uiArch || ''
      ].join('|');
      const bp = builderPreviewPhysics;
      const baseDraft = JSON.parse(JSON.stringify(p));
      const matchedStock = presets.find((x) =>
        x.id === p.id &&
        x.type === p.type &&
        x.cylinders === targetCyls &&
        Boolean(x.isTwoStroke) === Boolean(p.isTwoStroke) &&
        x.fuelType === p.fuelType &&
        x.boreMm === p.boreMm &&
        x.strokeMm === p.strokeMm &&
        x.rodLengthMm === p.rodLengthMm &&
        (x.bankAngleDeg || 0) === (p.bankAngleDeg || 0)
      );
      bp.preset = Object.assign(baseDraft, {
        id: matchedStock ? matchedStock.id : 'builder-draft',
        name: p.name || 'Entwurf',
        cylinders: targetCyls,
        bankAngleDeg: p.bankAngleDeg !== undefined ? p.bankAngleDeg : (p.type === 'boxer' ? 180 : p.type === 'v' ? 90 : 0),
        aspiration: p.aspiration || 'na',
        maxBoostBar: Number(p.maxBoostBar) || 0,
        soundProfile: Object.assign(
          {
            exhaustResonanceHz: 135,
            exhaustOpenness: 0.72,
            bassGain: 0.75,
            rasp: 0.55,
            mechanicalNoise: 0.35,
            crackleIntensity: 0.45,
            turboWhistle: 0.0
          },
          baseDraft.soundProfile || {}
        ),
        crankThrowsDeg: Array.isArray(p.crankThrowsDeg) && p.crankThrowsDeg.length >= targetCyls
          ? p.crankThrowsDeg.slice(0, targetCyls)
          : Array.from({ length: targetCyls }, (_, i) => (i * 360) / targetCyls),
        firingOffsetsDeg: Array.isArray(p.firingOffsetsDeg) && p.firingOffsetsDeg.length >= targetCyls
          ? p.firingOffsetsDeg.slice(0, targetCyls)
          : Array.from({ length: targetCyls }, (_, i) => (i * (p.isTwoStroke || p.type === 'rotary' ? 360 : 720)) / targetCyls),
        bankIndices: Array.isArray(p.bankIndices) && p.bankIndices.length >= targetCyls
          ? p.bankIndices.slice(0, targetCyls)
          : new Array(targetCyls).fill(0)
      });
      if (!Array.isArray(bp.cylinderStates) || bp.cylinderStates.length !== targetCyls) {
        bp.cylinderStates = new Array(targetCyls).fill(null).map(() => ({
          phaseDeg: 0,
          stroke: 'intake',
          pistonPos: 0,
          intakeLift: 0,
          exhaustLift: 0,
          pressureBar: 1.0,
          combustionFlash: 0,
          flameIntensity: 0
        }));
      }
      if (sig !== _bldPrevSig) {
        _bldPrevSig = sig;
        bp.parts = EngineSim.getDefaultPartsForPreset
          ? EngineSim.getDefaultPartsForPreset(bp.preset)
          : EngineSim.createDefaultPartsForPreset
          ? EngineSim.createDefaultPartsForPreset(bp.preset)
          : bp.parts;
        bp.recomputeHardwareStats();
      }
      bp.rpm = Math.max(450, Number(p.idleRpm) || 900);
      bp.omega = (bp.rpm * Math.PI) / 30;
      bp.coolantTempC = 92;
      bp.oilTempC = 90;
      if (typeof bp._updateCylinderStates === 'function') {
        bp._updateCylinderStates();
      }
      needsStaticRender = true;
    };

    const builder = new EngineSim.CustomEngineBuilder(physics, {
      onDraftChanged: (draft) => {
        syncBuilderPreview(draft);
      },
      onApplyCustomEngine: (builtPreset, goCockpit) => {
        selectPreset(builtPreset, true);
        populateCategoryFilter();
        renderPresetList();
        if (goCockpit) switchView('cockpit');
      }
    });

    if (btnEditCurrentEngine) {
      btnEditCurrentEngine.addEventListener('click', () => {
        builder.loadFromPreset(physics.preset);
        switchView('builder');
      });
    }

    if (btnHardwareEdit) {
      btnHardwareEdit.addEventListener('click', () => switchView('workshop'));
    }

    function renderInstalledPartsList() {
      if (!installedPartsList) return;
      const parts = physics.parts;
      const hw = physics.hw;
      const family = physics.getEngineFamily();
      const isTwoStroke = family === 'twostroke';
      const isRotary = family === 'rotary';
      const isDiesel = family === 'diesel';
      const getOpt = (slot) => EngineSim.findPartOption(slot, parts[slot]);
      const canUseSlot = (slot) =>
        !EngineSim.isSlotCompatible || EngineSim.isSlotCompatible(slot, physics.preset, parts);
      const hasIntakeManifold = canUseSlot('intakeManifold');
      const hasThrottleBody = canUseSlot('throttleBody');
      const hasDownpipe = canUseSlot('downpipe');
      const hasMuffler = canUseSlot('muffler');

      const rows = [
        {
          cat: 'Turbolader',
          group: 'turbo',
          name: getOpt('turboCharger').name,
          badge: hw.hasTurbo ? `${getOpt('turboCharger').badge} • ${physics.boostBar.toFixed(2)} bar` : getOpt('turboCharger').badge,
          cls: hw.hasTurbo ? 'boosted' : '',
          liveId: 'badgeTurboRow'
        }
      ];
      if (!EngineSim.isSlotCompatible || EngineSim.isSlotCompatible('superCharger', physics.preset, parts)) {
        rows.push({
          cat: 'Kompressor',
          group: 'supercharger',
          name: getOpt('superCharger').name,
          badge: hw.hasSuper ? `${getOpt('superCharger').badge} • ${physics.boostBar.toFixed(2)} bar` : 'Ohne SC',
          cls: hw.hasSuper ? 'boosted' : '',
          liveId: 'badgeSuperRow'
        });
      }
      rows.push(
        {
          cat: 'Ladeluftkühler',
          group: 'intercooling',
          name: getOpt('intercooler').name,
          badge: getOpt('intercooler').badge,
          cls: (hw.hasTurbo || hw.hasSuper) && parts.intercooler === 'none' ? 'warn' : ''
        },
        {
          cat: 'Ansaugung',
          group: 'intake',
          name: isTwoStroke
            ? `${getOpt('airFilter').badge} • ${getOpt('twoStrokeReeds').badge}`
            : hasIntakeManifold
            ? `${getOpt('airFilter').badge} • ${getOpt('intakeManifold').badge}`
            : getOpt('airFilter').name,
          badge: isTwoStroke
            ? 'Membran'
            : hasThrottleBody
            ? getOpt('throttleBody').badge
            : getOpt('airFilter').badge,
          cls: ''
        },
        {
          cat: isTwoStroke ? '2T Vergaser' : hw.isCarbureted ? 'Vergaser & Düsen' : 'Einspritzdüsen',
          group: 'fuel',
          name: isTwoStroke
            ? `${physics.preset.cylinders}× ${getOpt('twoStrokeCarb').name} • #${physics.ecu.carb.mainJet} HD`
            : hw.isCarbureted
            ? `${getOpt('carbSystem').name} • #${physics.ecu.carb.mainJet} HD`
            : `${getOpt('injectors').name} • ${getOpt('fuelPump').badge}`,
          badge: hw.isCarbureted ? `${hw.venturiMm}mm • #${physics.ecu.carb.mainJet} HD` : `IDC ${Math.round(physics.injectorDutyPct)}%`,
          cls: !hw.isCarbureted && (physics.injectorDutyPct > 92 || physics.fuelStarved) ? 'warn' : '',
          liveId: 'badgeIdcRow'
        },
        {
          cat: 'Kraftstoff',
          group: 'fuel',
          name: getOpt('fuelType').name,
          badge: isTwoStroke ? 'Gemisch 2T' : hw.isCarbureted ? getOpt('fuelPump').badge : getOpt('fuelRegulator').badge,
          cls: ''
        },
        {
          cat: isTwoStroke ? 'Zylinder & Porting' : isRotary ? 'Rotor & Porting' : 'Kopf & Block',
          group: 'internals',
          name: isTwoStroke
            ? `${getOpt('twoStrokePorting').badge} • ${getOpt('twoStrokeReeds').badge}`
            : isRotary
            ? `${getOpt('rotaryPorting').badge} • ${getOpt('rotarySeals').badge}`
            : `${hw.headBadge || 'DOHC'} • ${hw.blockBadge || 'Alu'} • ${getOpt('camshaft').badge}`,
          badge: `${hw.vvlBadge || 'Fix'} • ${hw.safeRpmLimit}`,
          cls: physics.ecu.revLimiterRpm > hw.safeRpmLimit ? 'warn' : ''
        }
      );

      if (isDiesel) {
        rows.push({
          cat: 'Einspritzpumpe / Rail',
          group: 'fuel',
          name: getOpt('dieselPump').name,
          badge: getOpt('dieselPump').badge,
          cls: ''
        });
        if (hw.nosPs > 0) {
          rows.push({
            cat: 'Lachgas (NOS)',
            group: 'ignition',
            name: getOpt('nitrous').name,
            badge: `NOS +${hw.nosPs} PS`,
            cls: 'boosted',
            liveId: 'badgeIgnRow'
          });
        }
      } else {
        rows.push({
          cat: 'Zündung & NOS',
          group: 'ignition',
          name: `${getOpt('ignitionSystem').name}${hw.nosPs > 0 ? ` • ${getOpt('nitrous').badge}` : ''}`,
          badge: hw.nosPs > 0 ? `NOS +${hw.nosPs} PS` : `${physics.currentTimingDeg.toFixed(0)}° v.OT`,
          cls: hw.nosPs > 0 ? 'boosted' : physics.knockLevel > 0.2 ? 'warn' : '',
          liveId: 'badgeIgnRow'
        });
      }

      rows.push(
        {
          cat: isTwoStroke ? 'Kühlung (Gemisch)' : 'Kühlung & Öl',
          group: 'coolingOil',
          name: isTwoStroke
            ? `${getOpt('coolingSystem').name}`
            : `${getOpt('coolingSystem').badge} • ${getOpt('oilSystem').badge}`,
          badge: isTwoStroke ? `${Math.round(physics.coolantTempC)}°C H₂O` : `${Math.round(physics.oilTempC)}°C Öl`,
          cls: physics.coolantTempC > 105 || physics.oilTempC > 125 ? 'warn' : '',
          liveId: 'badgeCoolRow'
        },
        {
          cat: 'Abgasanlage',
          group: 'exhaust',
          name: isTwoStroke
            ? `${getOpt('twoStrokePipe').badge} • ${getOpt('twoStrokeSilencer').badge}`
            : hasDownpipe
            ? `${getOpt('header').badge} • ${getOpt('downpipe').badge}`
            : getOpt('header').name,
          badge: isTwoStroke
            ? '2T Reso'
            : hasMuffler
            ? getOpt('muffler').badge
            : getOpt('header').badge,
          cls: ''
        },
        {
          cat: 'Getriebe & Diff',
          group: 'drivetrain',
          name: `${getOpt('transmission').name}`,
          badge: `${getOpt('finalDrive').badge}`,
          cls: ''
        }
      );

      installedPartsList.innerHTML = rows
        .map(
          (r) => `
          <button class="installed-row" data-group="${r.group}" title="Klicken zum Umbauen">
            <div class="installed-row-left">
              <span class="installed-cat">${r.cat}:</span>
              <span class="installed-name">${r.name}</span>
            </div>
            <span class="installed-badge ${r.cls}" ${r.liveId ? `id="${r.liveId}"` : ''}>${r.badge}</span>
          </button>`
        )
        .join('');

      installedPartsList.querySelectorAll('.installed-row').forEach((btn) => {
        btn.addEventListener('click', () => {
          workshopEcu.setCategory(btn.dataset.group);
          switchView('workshop');
        });
      });
    }

    function populateQuickTransSelect() {
      const cat = EngineSim.PART_CATEGORIES.find((c) => c.groupId === 'drivetrain');
      const slot = cat && cat.slots.find((s) => s.slotId === 'transmission');
      if (!slot || !quickTransSelect) return;
      const opts = slot.options.filter((o) =>
        EngineSim.isOptionCompatible ? EngineSim.isOptionCompatible('transmission', o, physics.preset, physics.parts) : true
      );
      quickTransSelect.innerHTML = opts
        .map((o) => `<option value="${o.id}">${o.name}</option>`)
        .join('');
    }

    function buildGearButtons() {
      const trans = physics.hw && physics.hw.transmission;
      const maxG = physics.getMaxGear();
      const isCvt = trans && trans.kind === 'cvt';
      let html = '<button data-gear="0" class="gear-btn">N</button>';
      for (let g = 1; g <= maxG; g++) {
        html += `<button data-gear="${g}" class="gear-btn">${isCvt ? 'D' : g}</button>`;
      }
      gearButtons.innerHTML = html;
      updateGearUI();
    }

    function syncTransmissionUI() {
      if (quickTransSelect) {
        quickTransSelect.value = physics.parts.transmission;
      }
      if (btnAutoShift) {
        btnAutoShift.textContent = physics.autoShift ? 'Automatik: EIN' : 'Manuell';
        btnAutoShift.classList.toggle('btn-accent', physics.autoShift);
        btnAutoShift.classList.toggle('btn-ghost', !physics.autoShift);
      }
    }

    btnGoWorkshop.addEventListener('click', () => switchView('workshop'));
    btnGoEcu.addEventListener('click', () => switchView('ecu'));
    btnWorkshopBack.addEventListener('click', () => switchView('cockpit'));

    const escOption = (s) =>
      String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

    const loadFavorites = () => {
      try {
        const raw = storageGet('res_favorites', '[]');
        const arr = JSON.parse(raw);
        return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : []);
      } catch (_err) {
        return new Set();
      }
    };
    const favoritePresets = loadFavorites();
    const saveFavorites = () => storageSet('res_favorites', JSON.stringify([...favoritePresets]));

    let categoryFilterBound = false;
    function populateCategoryFilter() {
      if (!presetCatFilter) return;
      const prevVal = presetCatFilter.value || 'all';
      const order = EngineSim.CATEGORY_ORDER || [];
      const favCount = presets.filter((p) => favoritePresets.has(p.id)).length;
      let html = '<option value="all">Alle Kategorien (nach Hubraum)</option>';
      if (favCount > 0 || prevVal === 'favorites') {
        html += `<option value="favorites">★ Favoriten (${favCount})</option>`;
      }
      for (const cat of order) {
        const count = presets.filter((p) => p.category === cat).length;
        if (count > 0) {
          const safeCat = escOption(cat);
          html += `<option value="${safeCat}">${safeCat} (${count})</option>`;
        }
      }
      presetCatFilter.innerHTML = html;
      if (Array.from(presetCatFilter.options).some((opt) => opt.value === prevVal)) {
        presetCatFilter.value = prevVal;
      }
      if (!categoryFilterBound) {
        categoryFilterBound = true;
        presetCatFilter.addEventListener('change', renderPresetList);
      }
    }

    function formatDispBadge(liters) {
      if (liters < 0.99) return `${Math.round(liters * 1000)} cc`;
      return `${liters.toFixed(2)} L`;
    }

    const presetSearchInput = document.getElementById('presetSearchInput');
    const presetSearchClear = document.getElementById('presetSearchClear');
    if (presetSearchInput) {
      presetSearchInput.addEventListener('input', () => {
        if (presetSearchClear) presetSearchClear.style.display = presetSearchInput.value ? '' : 'none';
        renderPresetList();
      });
      // Pressing Enter selects the top matching engine immediately!
      presetSearchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const first = presetListEl.querySelector('.preset-item .preset-select-btn') || presetListEl.querySelector('.preset-item');
          if (first) first.click();
        }
      });
    }
    if (presetSearchClear) {
      presetSearchClear.addEventListener('click', () => {
        if (presetSearchInput) {
          presetSearchInput.value = '';
          presetSearchInput.focus();
        }
        presetSearchClear.style.display = 'none';
        renderPresetList();
      });
    }

    // Smart semantic engine matcher: synonyms, multi-token AND, fuzzy typos & numeric comparisons (>6L, <100cc, >500nm, >10000rpm)
    const SEARCH_SYNONYMS = {
      na: ['sauger', 'saugmotor', 'ohne turbo', 'na'],
      sauger: ['sauger', 'saugmotor', 'na'],
      saugmotor: ['sauger', 'saugmotor', 'na'],
      turbo: ['turbo', 'biturbo', 'twin-turbo', 'twinturbo', 'tri-turbo', 'quad-turbo', 'tt', 'tdi', 'lader'],
      biturbo: ['biturbo', 'twin-turbo', 'twinturbo', 'tt'],
      tt: ['biturbo', 'twin-turbo', 'twinturbo', 'tt'],
      kompressor: ['kompressor', 'supercharger', 'blower'],
      supercharger: ['kompressor', 'supercharger', 'blower'],
      blower: ['kompressor', 'supercharger', 'blower'],
      '2t': ['zweitakt', '2-takt', 'moped', 'kart', 'airsal'],
      zweitakt: ['zweitakt', '2-takt'],
      '4t': ['viertakt', '4-takt'],
      viertakt: ['viertakt', '4-takt'],
      diesel: ['diesel', 'tdi', 'selbstzünder', 'lkw', 'big rig', 'pd130', 'alh', 'ea288'],
      tdi: ['tdi', 'diesel', 'pd130', 'alh', 'ea288', 'eule'],
      eule: ['tdi', 'pd130', 'alh', 'diesel'],
      wankel: ['wankel', 'rotary', 'kreiskolben', 'rotor', '13b', '20b', '26b', 'brap'],
      rotary: ['wankel', 'rotary', 'kreiskolben', 'rotor'],
      brap: ['wankel', 'rotary', 'kreiskolben'],
      kreiskolben: ['wankel', 'kreiskolben', 'rotary'],
      stern: ['sternmotor', 'radial', 'flugmotor'],
      radial: ['sternmotor', 'radial', 'flugmotor'],
      flugzeug: ['sternmotor', 'radial', 'flugmotor'],
      boxer: ['boxer', 'subaru', 'ej257', 'gt3', 'uel'],
      f1: ['formel-1', 'f1', '18.500', '14.500'],
      formel: ['formel-1', 'f1'],
      moped: ['moped', '50cc', '88cc', 'airsal', 'minarelli'],
      roller: ['moped', '50cc', '88cc', 'airsal', 'minarelli'],
      kart: ['kart', '125cc'],
      moto: ['moto', 'superbike', '450cc', '250cc', '500cc', '750cc', 'ltwin', 'l-twin'],
      motorrad: ['moto', 'superbike', '450cc', '250cc', '500cc', '750cc', 'l-twin'],
      bike: ['moto', 'superbike', 'l-twin'],
      lkw: ['lkw', 'truck', 'big rig', '12.8l'],
      truck: ['lkw', 'truck', 'big rig'],
      muscle: ['muscle', 'viper', 'kompressor', '6.2l', '8.4l'],
      rallye: ['rallye', 'wrc', 'uel', 'subaru', 'boxer-4'],
      r3: ['r3', 'i3', '3-zyl'],
      i3: ['r3', 'i3', '3-zyl'],
      r4: ['r4', 'i4', '4-zyl'],
      i4: ['r4', 'i4', '4-zyl'],
      r5: ['r5', 'i5', '5-zyl'],
      i5: ['r5', 'i5', '5-zyl'],
      r6: ['r6', 'i6', '6-zyl'],
      i6: ['r6', 'i6', '6-zyl'],
      v2: ['v2', 'l-twin'],
      v6: ['v6'],
      v8: ['v8'],
      v10: ['v10'],
      v12: ['v12'],
      w12: ['w12'],
      w16: ['w16']
    };

    function matchesSmartQuery(p, rawQuery) {
      const q = (rawQuery || '').trim().toLowerCase().replace(/,/g, '.');
      if (!q) return true;

      const dispL = EngineSim.getPresetDisplacementLiters(p);
      const dispCc = dispL * 1000;
      const aspLabel = p.aspiration === 'turbo' ? 'turbo' : p.aspiration === 'supercharger' ? 'kompressor supercharger' : 'sauger na';
      const strokeLabel = p.isTwoStroke ? 'zweitakt 2-takt 2t' : p.fuelType === 'diesel' ? 'diesel selbstzünder' : 'viertakt 4-takt 4t';
      const typePrefix =
        p.type === 'inline'
          ? `r${p.cylinders} i${p.cylinders}`
          : p.type === 'v'
          ? p.isWEngine || p.category === 'W-Motor'
            ? `w${p.cylinders} v${p.cylinders}`
            : `v${p.cylinders}`
          : p.type === 'rotary'
          ? 'wankel rotary kreiskolben'
          : p.type === 'radial'
          ? 'sternmotor radial'
          : p.type === 'boxer'
          ? `boxer b${p.cylinders}`
          : '';
      const haystack = [
        p.id, p.name, p.shortName, p.category, p.description,
        `${p.cylinders}-zyl`, `${p.cylinders}zyl`, `${p.cylinders} zylinder`,
        typePrefix, aspLabel, strokeLabel,
        `${dispL.toFixed(1)}l`, `${dispL.toFixed(2)}l`, `${Math.round(dispCc)}cc`, `${Math.round(dispCc)}ccm`
      ].join(' ').toLowerCase();

      const tokens = q.split(/\s+/).filter(Boolean);
      for (const tok of tokens) {
        // 1. Numeric comparisons: >6l, >=500nm, <100cc, >10000rpm, >200ps
        const cmp = tok.match(/^(>=|<=|>|<|=)?(\d+(?:\.\d+)?)(l|cc|ccm|nm|rpm|u\/min|zyl|ps)?$/);
        if (cmp && cmp[1]) {
          const op = cmp[1];
          const num = Number(cmp[2]);
          const unit = cmp[3] || '';
          let actual = dispL;
          if (unit === 'cc' || unit === 'ccm') actual = dispCc;
          else if (unit === 'nm') actual = p.peakTorqueNm || 0;
          else if (unit === 'rpm' || unit === 'u/min') actual = p.redlineRpm || 0;
          else if (unit === 'zyl') actual = p.cylinders || 0;
          else if (unit === 'ps') actual = (p.peakTorqueNm * Math.max(p.torquePeakRpm, p.redlineRpm * 0.85)) / 7023.5;
          else if (!unit && num >= 500) actual = p.redlineRpm || 0;
          else if (!unit && num >= 20) actual = dispCc;

          if (op === '>' && !(actual > num)) return false;
          if (op === '>=' && !(actual >= num)) return false;
          if (op === '<' && !(actual < num)) return false;
          if (op === '<=' && !(actual <= num)) return false;
          if (op === '=' && Math.abs(actual - num) > Math.max(0.15, num * 0.08)) return false;
          continue;
        }

        // 2. Direct token or synonym match
        const syns = SEARCH_SYNONYMS[tok];
        if (syns) {
          if (!syns.some((s) => haystack.includes(s))) return false;
          continue;
        }

        // 3. Direct substring (also strip hyphens/spaces for queries like "2jz", "k20", "13b")
        const compactHay = haystack.replace(/[-\s.]/g, '');
        const compactTok = tok.replace(/[-\s.]/g, '');
        if (!haystack.includes(tok) && !compactHay.includes(compactTok)) {
          return false;
        }
      }
      return true;
    }

    function renderPresetList() {
      presetListEl.innerHTML = '';
      const filterCat = presetCatFilter ? presetCatFilter.value : 'all';
      const searchQuery = presetSearchInput ? presetSearchInput.value : '';
      const order = EngineSim.CATEGORY_ORDER || [];
      const categories = filterCat === 'all' || filterCat === 'favorites' ? order : [filterCat];

      let shownCount = 0;
      for (const cat of categories) {
        const items = presets
          .filter((p) =>
            p.category === cat &&
            (filterCat !== 'favorites' || favoritePresets.has(p.id)) &&
            matchesSmartQuery(p, searchQuery)
          )
          .slice()
          .sort((a, b) => EngineSim.getPresetDisplacementLiters(a) - EngineSim.getPresetDisplacementLiters(b));

        if (items.length === 0) continue;
        shownCount += items.length;

        const minDisp = formatDispBadge(EngineSim.getPresetDisplacementLiters(items[0]));
        const maxDisp = formatDispBadge(EngineSim.getPresetDisplacementLiters(items[items.length - 1]));
        const rangeTxt = items.length > 1 ? `${minDisp} – ${maxDisp}` : minDisp;

        const esc = (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
        const groupHeader = document.createElement('div');
        groupHeader.className = 'preset-group-header';
        groupHeader.innerHTML = `<span>${esc(cat)}</span><span class="preset-group-range">${esc(rangeTxt)}</span>`;
        presetListEl.appendChild(groupHeader);

        for (const p of items) {
          const dispL = EngineSim.getPresetDisplacementLiters(p);
          const item = document.createElement('div');
          item.className = 'preset-item' + (p.id === physics.preset.id ? ' active' : '');
          const cylText = p.type === 'rotary' ? `${p.cylinders}-Rotor` : `${p.cylinders}-Zyl`;
          const strokeTag = p.isTwoStroke ? '2-Takt' : p.fuelType === 'diesel' ? 'Diesel' : '4-Takt';
          const aspText = p.aspiration === 'turbo' ? 'Turbo' : p.aspiration === 'supercharger' ? 'Kompressor' : 'Sauger';
          const isFav = favoritePresets.has(p.id);
          const selectBtn = document.createElement('button');
          selectBtn.type = 'button';
          selectBtn.className = 'preset-select-btn';
          selectBtn.innerHTML = `
            <div class="preset-top">
              <span class="preset-name">${esc(p.name)}</span>
              <span class="preset-cat">${esc(formatDispBadge(dispL))}</span>
            </div>
            <div class="preset-meta">${esc(cylText)} ${esc(strokeTag)} • ${esc(aspText)} • Max ${Number(p.redlineRpm) || 0} U/min</div>
          `;
          selectBtn.addEventListener('click', () => selectPreset(p));
          const actions = document.createElement('span');
          actions.className = 'preset-item-actions';
          const favBtn = document.createElement('button');
          favBtn.type = 'button';
          favBtn.className = `preset-fav${isFav ? ' active' : ''}`;
          favBtn.setAttribute('aria-label', isFav ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen');
          favBtn.title = isFav ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen';
          favBtn.textContent = isFav ? '★' : '☆';
          favBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (favoritePresets.has(p.id)) favoritePresets.delete(p.id);
            else favoritePresets.add(p.id);
            saveFavorites();
            populateCategoryFilter();
            renderPresetList();
          });
          actions.appendChild(favBtn);
          if (p.isCustom) {
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'preset-del';
            delBtn.title = 'Eigenen Motor löschen';
            delBtn.setAttribute('aria-label', `${p.name} löschen`);
            delBtn.textContent = '✕';
            delBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              if (!confirm(`Eigenen Motor "${p.name}" wirklich dauerhaft löschen?`)) return;
              const wasActive = p.id === physics.preset.id;
              if (!EngineSim.CustomEngineBuilder.removeSavedEngine(p.id)) {
                alert('Motor konnte nicht gelöscht werden. Prüfe den Browserspeicher und versuche es erneut.');
                return;
              }
              if (favoritePresets.delete(p.id)) saveFavorites();
              populateCategoryFilter();
              if (wasActive && presets.length) selectPreset(presets[0]);
              else renderPresetList();
              builder.refreshTemplates();
            });
            actions.appendChild(delBtn);
          }
          item.appendChild(selectBtn);
          item.appendChild(actions);
          presetListEl.appendChild(item);
        }
      }
      const badgeEl = document.getElementById('presetCountBadge');
      if (badgeEl) {
        badgeEl.textContent =
          searchQuery.trim() || filterCat !== 'all' ? `${shownCount} / ${presets.length}` : String(shownCount);
      }
      if (shownCount === 0) {
        const empty = document.createElement('div');
        empty.className = 'preset-empty-hint';
        empty.innerHTML = 'Kein passender Motor gefunden.<br><span>Tipp: z. B. <code>1.9 tdi</code>, <code>v8 turbo</code>, <code>&gt;6L</code> oder <code>2t</code></span>';
        presetListEl.appendChild(empty);
      }
    }

    function renderSpecs() {
      const p = physics.preset;
      const hw = physics.hw;
      const tcOpt = EngineSim.findPartOption('turboCharger', physics.parts.turboCharger);
      const scOpt = EngineSim.findPartOption('superCharger', physics.parts.superCharger);
      const fuelOpt = EngineSim.findPartOption('fuelType', physics.parts.fuelType);
      const injOpt = EngineSim.findPartOption('injectors', physics.parts.injectors);
      const boostLabel =
        hw.hasTurbo && hw.hasSuper
          ? `${tcOpt.badge} + ${scOpt.badge}`
          : hw.hasTurbo
          ? tcOpt.badge
          : hw.hasSuper
          ? scOpt.badge
          : 'Serie NA';

      const formatArch = (pr) => {
        const twoT = pr.isTwoStroke ? ', 2-Takt' : '';
        const isW = Boolean(pr.isWEngine || pr._uiArch === 'w' || (!pr._uiArch && pr.category === 'W-Motor'));
        if (pr.type === 'rotary') return `Wankel (${pr.cylinders} Scheiben)`;
        if (pr.type === 'radial') return `Sternmotor (${pr.cylinders} Zyl.)`;
        if (pr.type === 'boxer') return `Boxermotor (${pr.cylinders} Zyl.${twoT})`;
        if (isW) return `W-Motor ${pr.bankAngleDeg || 72}° (${pr.cylinders} Zyl.${twoT})`;
        if (pr.type === 'v') return `V-Motor ${pr.bankAngleDeg || 90}° (${pr.cylinders} Zyl.${twoT})`;
        if (pr.cylinders === 1) return `Einzylinder (${pr.isTwoStroke ? '2-Takt' : '4-Takt'})`;
        return `Reihenmotor (${pr.cylinders} Zyl.${twoT})`;
      };
      const rows = [
        ['Hubraum', `${physics.getDisplacementLiters()} Liter`],
        ['Bauart', formatArch(p)],
        ['Bohrung × Hub', `${p.boreMm} × ${p.strokeMm} mm`],
        ['Verdichtung', `${hw.compressionRatio.toFixed(1)}:1`],
        ['Aufladung', boostLabel],
        ['Kraftstoff', fuelOpt.badge],
        [
          hw.isCarbureted ? 'Vergaser-Bedüsung' : 'Einspritzdüsen',
          hw.isCarbureted ? `#${physics.ecu.carb.mainJet} HD / #${physics.ecu.carb.pilotJet} LD` : `${injOpt.badge}`
        ],
        ['Ventiltrieb-Limit', `${hw.safeRpmLimit} U/min`]
      ];
      let warningsHtml = '';
      if (EngineSim.computeEngineAnalysis) {
        const calc = EngineSim.computeEngineAnalysis(p, {
          ratedRpm: physics.ecu.revLimiterRpm,
          compressionRatio: hw.compressionRatio,
          fuelType: hw.fuelType || p.fuelType,
          stoichAfr: hw.stoichAfr,
          ve: (p.isTwoStroke ? 0.82 : p.fuelType === 'diesel' ? 0.90 : 0.92) * (hw.veMultiplier || 1.0),
          camOverlap: hw.camOverlap,
          boostBar: physics.tuning.maxBoostBar || 0,
          exhaustOpenness: hw.exhaustOpenness,
          powerPs: Math.max(physics.powerPs, p.peakTorqueNm * (p.torquePeakRpm / 7023.5)),
          torqueNm: Math.max(physics.torqueNm, p.peakTorqueNm)
        });
        rows.push(['B/H & Pleuel', `${calc.boreStroke.toFixed(2)} (${calc.boreStrokeClass}) • L/S ${calc.rodRatio.toFixed(2)}`]);
        rows.push(['Dyn. Verdichtung', `${calc.dynamicCr.toFixed(1)}:1 (ABDC ${Math.round(calc.closeAbdcDeg)}°)`]);
        rows.push(['Kolbengeschw.', `Ø ${calc.meanPistonSpeed.toFixed(1)} • max ${calc.maxPistonSpeed.toFixed(1)} m/s`]);
        rows.push(['Kolbenbeschl.', `${Math.round(calc.maxAccelG)} g • max ${calc.maxRodAngleDeg.toFixed(1)}°`]);
        rows.push(['Luft / Düse', `${Math.round(calc.airflowKgH)} kg/h • ~${Math.round(calc.perInjCcMin)} cc/min`]);
        rows.push(['Verbrauch / η', `~${calc.bsfcGPerKwh} g/kWh • ${calc.thermalEffPct.toFixed(0)} % • ~${calc.estLPer100km.toFixed(1)} L/100km`]);
        rows.push(['Laufkultur / Zuverl.', `${calc.smoothnessScore}/100 • ${calc.reliabilityScore}/100`]);
        rows.push(['Schallpegel', `~${Math.round(calc.estimatedDb)} dB (Volllast)`]);
        if (calc.minValveClearanceMm !== null) {
          rows.push([
            'Ventil-Freigang',
            calc.isInterference
              ? `⚠ CRASH ${calc.minValveClearanceMm.toFixed(2)} mm`
              : `${calc.minValveClearanceMm.toFixed(2)} mm @ ${calc.crashAngleDeg}°`
          ]);
        }
        if (calc.warnings && calc.warnings.length > 0) {
          const escW = (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
          warningsHtml = calc.warnings
            .slice(0, 3)
            .map((w) => {
              const sevCls = w.severity === 'Kritisch' ? 'crit' : w.severity === 'Warnung' ? 'warn' : 'info';
              return `<div class="spec-warning spec-warning-${sevCls}">${escW(w.severity)}: ${escW(w.text)}</div>`;
            })
            .join('');
        }
      }
      const escSpec = (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
      specsGridEl.innerHTML =
        rows
          .map(([k, v]) => `<div class="spec-row"><span class="spec-k">${escSpec(k)}</span><span class="spec-v">${escSpec(v)}</span></div>`)
          .join('') + warningsHtml;
    }

    function syncTuningUI() {
      const ecu = physics.ecu;
      const hw = physics.hw;
      const isDiesel = physics.preset.fuelType === 'diesel';
      const hasBooster = hw.hasTurbo || hw.hasSuper;

      // 1. Redline adapts to engine idle & installed valve springs
      const minRedline = Math.max(1200, Math.round((physics.preset.idleRpm + 600) / 100) * 100);
      const maxRedline = Math.max(hw.safeRpmLimit + 1500, physics.preset.maxRpm + 1000);
      tuneRedline.min = minRedline;
      tuneRedline.max = maxRedline;
      tuneRedline.value = ecu.revLimiterRpm;
      const overValves = ecu.revLimiterRpm > hw.safeRpmLimit;
      tuneRedlineVal.textContent = overValves ? `${ecu.revLimiterRpm} U/min ⚠` : `${ecu.revLimiterRpm} U/min`;
      tuneRedlineVal.style.color = overValves ? '#f59e0b' : '';

      // 2. Boost slider ONLY enabled when Turbo or Supercharger is installed
      const boostWrap = tuneBoost.closest('.tuning-item');
      const maxAllowBoost = Number((hw.hardwareMaxBoostBar + (ecu.overboostAllow || 0)).toFixed(2));
      if (hasBooster) {
        tuneBoost.disabled = false;
        if (boostWrap) boostWrap.classList.remove('disabled');
        tuneBoost.max = maxAllowBoost;
        const boostVal = Math.min(maxAllowBoost, physics.tuning.maxBoostBar);
        physics.tuning.maxBoostBar = boostVal;
        tuneBoost.value = boostVal;
        tuneBoostVal.textContent = `${boostVal.toFixed(2)} / ${maxAllowBoost.toFixed(2)} bar`;
      } else {
        tuneBoost.disabled = true;
        if (boostWrap) boostWrap.classList.add('disabled');
        tuneBoost.max = 3.0;
        tuneBoost.value = 0;
        physics.tuning.maxBoostBar = 0;
        tuneBoostVal.textContent = 'Kein Lader verbaut';
      }

      // 3. Exhaust openness constrained by hardware baseExhaustOpenness (fixes #24 drift!)
      const baseExh = hw.baseExhaustOpenness !== undefined ? hw.baseExhaustOpenness : hw.exhaustOpenness;
      const minExhaustPct = Math.round(Math.max(20, (baseExh - 0.25) * 100));
      tuneExhaust.min = minExhaustPct;
      tuneExhaust.max = 100;
      const curExhPct = Math.max(minExhaustPct, Math.round(hw.exhaustOpenness * 100));
      tuneExhaust.value = curExhPct;
      tuneExhaustVal.textContent = `${curExhPct} %`;

      // 4. Engine-adaptive 4th Quick-Tuning slider: Rolling Coal (Diesel) vs Crackle (Spark/2T/Rotary)
      const crackleWrap = tuneCrackle.closest('.tuning-item');
      const family = physics.getEngineFamily();
      const isDieselFamily = family === 'diesel';
      if (crackleWrap) crackleWrap.classList.remove('disabled');
      tuneCrackle.disabled = false;

      if (isDieselFamily) {
        if (tuneCrackleLabel) tuneCrackleLabel.textContent = 'Rolling Coal (Schwarzer Ruß)';
        const coalPct = ecu.diesel && ecu.diesel.rollingCoal ? Math.round(ecu.diesel.smokeIntensity * 100) : 0;
        tuneCrackle.value = coalPct;
        tuneCrackleVal.textContent = coalPct > 0 ? `${coalPct} %` : 'Aus';
      } else {
        if (tuneCrackleLabel) {
          tuneCrackleLabel.textContent =
            family === 'twostroke'
              ? '2T-Reso Knallen & Gemisch'
              : 'Schubknallen (Pops & Bangs)';
        }
        const overrunPct = ecu.overrun && ecu.overrun.enabled ? Math.round(ecu.overrun.crackleIntensity * 100) : 0;
        tuneCrackle.value = overrunPct;
        tuneCrackleVal.textContent = overrunPct > 0 ? `${overrunPct} %` : 'Aus';
      }

      tuneBrake.value = Math.round(physics.tuning.dynoBrakeLoad * 100);
      tuneBrakeVal.textContent = `${Math.round(physics.tuning.dynoBrakeLoad * 100)} %`;

      // 5. Limiter type: Diesel (Popcorn vs Weich), 2T/Vergaser (Ausdrehen vs CDI-Cut), 4T EFI (Hart vs Weich)
      const isCarbOr2T = family === 'twostroke' || Boolean(physics.hw && physics.hw.isCarbureted);
      const limiterSoftBtn = document.getElementById('limiterSoftBtn');
      if (limiterHardBtn) {
        limiterHardBtn.textContent = isDieselFamily
          ? 'Popcorn (Hardcut)'
          : isCarbOr2T
          ? 'CDI-Cut (Hart)'
          : 'Hart (Zündung)';
        limiterHardBtn.disabled = false;
        limiterHardBtn.style.opacity = '1';
      }
      if (limiterSoftBtn) {
        limiterSoftBtn.textContent = isCarbOr2T ? 'Ausdrehen (Vergaser)' : 'Weich';
      }
      Array.from(limiterToggle.querySelectorAll('.seg-btn')).forEach((b) => {
        b.classList.toggle('active', b.dataset.type === (ecu.revLimiterType === 'soft' ? 'soft' : 'hard'));
      });
    }

    function selectPreset(preset, skipBuilderSync = false) {
      clearUndoState();
      const wasRunning = physics.ignitionOn && physics.rpm > 350;
      physics.loadPreset(preset);
      if (preset && preset.id) storageSet('res_last_preset', preset.id);
      topSpeedKmh = 0;
      sessionPeakTorqueNm = 0;
      if (wasRunning) {
        physics.setIgnition(true);
        physics.rpm = preset.idleRpm;
        physics.omega = (preset.idleRpm * Math.PI) / 30;
      }
      renderPresetList();
      renderSpecs();
      renderInstalledPartsList();
      syncTuningUI();
      buildGearButtons();
      populateQuickTransSelect();
      syncTransmissionUI();
      workshopEcu.renderAll();
      if (obdController) obdController.renderAll();
      if (!skipBuilderSync && builder) {
        builder.loadFromPreset(physics.preset);
      }
      updateGearUI();
      updateIgnitionUI();
      needsStaticRender = true;
    }

    function updateIgnitionUI() {
      if (btnFuelToggle) {
        btnFuelToggle.textContent = physics.fuelEnabled ? '⛽ Kraftstoff: EIN' : '⛽ Kraftstoff: AUS';
        btnFuelToggle.classList.toggle('fuel-on', physics.fuelEnabled);
        btnFuelToggle.classList.toggle('fuel-off', !physics.fuelEnabled);
      }

      btnIgnition.textContent = physics.ignitionOn ? 'Zündung: EIN' : 'Zündung: AUS';
      btnIgnition.classList.toggle('active', physics.ignitionOn);

      const seized = physics.damageEnabled && physics.engineSeized;
      const running = !seized && physics.ignitionOn && physics.fuelEnabled && physics.rpm > 300;
      btnStarter.textContent = seized ? '💥 Motorschaden (OBD-II)' : running ? '■ Motor stoppen [E]' : '▶ Motor starten [E]';
      btnStarter.classList.toggle('running', running || seized);
    }

    function updateGearUI() {
      const targetShift = physics.shiftState && physics.shiftState.active ? physics.shiftState.toGear : -1;
      Array.from(gearButtons.querySelectorAll('.gear-btn')).forEach((btn) => {
        const g = Number(btn.dataset.gear);
        btn.classList.toggle('active', g === physics.gear && targetShift === -1);
        btn.classList.toggle('shifting', g === targetShift);
      });
    }

    function toggleStartStop() {
      ensureAudioStarted();
      if (physics.damageEnabled && physics.engineSeized) {
        switchView('obd');
        return;
      }
      if (physics.ignitionOn && physics.fuelEnabled && physics.rpm > 300) {
        physics.setIgnition(false);
      } else {
        physics.setIgnition(true);
        physics.triggerStarter(true);
      }
      updateIgnitionUI();
      needsStaticRender = true;
    }

    if (btnFuelToggle) {
      btnFuelToggle.addEventListener('click', () => {
        ensureAudioStarted();
        physics.setFuelEnabled(!physics.fuelEnabled);
        updateIgnitionUI();
        needsStaticRender = true;
      });
    }

    btnIgnition.addEventListener('click', () => {
      ensureAudioStarted();
      physics.setIgnition(!physics.ignitionOn);
      updateIgnitionUI();
      needsStaticRender = true;
    });

    btnStarter.addEventListener('click', toggleStartStop);

    let userMuted = false;
    btnMute.addEventListener('click', () => {
      ensureAudioStarted();
      userMuted = !userMuted;
      audio.setMuted(document.hidden || userMuted);
      btnMute.textContent = userMuted ? '🔇 Stumm' : '🔊 Ton';
      btnMute.classList.toggle('muted', userMuted);
      updateAudioBadge();
    });

    const savedVol = Number(storageGet('res_volume', ''));
    if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 100 && storageGet('res_volume', '') !== '') {
      sliderVolume.value = String(Math.round(savedVol));
      audio.setVolume(Math.round(savedVol) / 100);
    }
    sliderVolume.addEventListener('input', () => {
      ensureAudioStarted();
      const vol = Number(sliderVolume.value);
      storageSet('res_volume', String(Math.round(vol)));
      audio.setVolume(vol / 100);
    });

    sliderThrottle.addEventListener('input', () => {
      baseThrottle = Number(sliderThrottle.value) / 100;
    });

    const holdSources = {
      rev: new Set(),
      launch: new Set(),
      clutch: new Set(),
      brake: new Set()
    };

    const syncHoldState = (action) => {
      const active = holdSources[action].size > 0;
      if (action === 'rev') {
        revHoldActive = active;
        btnRevHold.classList.toggle('active', active);
        btnWorkshopRev.classList.toggle('active', active);
        btnEcuRev.classList.toggle('active', active);
        if (btnBldRev) btnBldRev.classList.toggle('active', active);
        if (btnObdRev) btnObdRev.classList.toggle('active', active);
      } else if (action === 'launch') {
        launchHoldActive = active;
        physics.ecu.launchControl.activeHold = active;
        btnLaunchHold.classList.toggle('active', active);
        btnEcuLaunch.classList.toggle('active', active);
      } else if (action === 'clutch') {
        clutchHoldActive = active;
        physics.clutchPedal = active ? 1.0 : 0.0;
        if (btnClutchHold) btnClutchHold.classList.toggle('pedal-active', active);
      } else if (action === 'brake') {
        brakeHoldActive = active;
        physics.brakePedal = active ? 1.0 : 0.0;
        if (btnBrakeHold) btnBrakeHold.classList.toggle('pedal-active', active);
      }
    };

    const startHoldRev = (source = 'default') => {
      ensureAudioStarted();
      if (!physics.ignitionOn) {
        physics.setIgnition(true);
        physics.triggerStarter(true);
      }
      holdSources.rev.add(source);
      syncHoldState('rev');
    };
    const endHoldRev = (source = 'default') => {
      holdSources.rev.delete(source);
      syncHoldState('rev');
    };

    const startLaunchHold = (source = 'default') => {
      ensureAudioStarted();
      holdSources.launch.add(source);
      syncHoldState('launch');
    };
    const endLaunchHold = (source = 'default') => {
      holdSources.launch.delete(source);
      syncHoldState('launch');
    };

    const setClutchHold = (active, source = 'default') => {
      if (active) holdSources.clutch.add(source);
      else holdSources.clutch.delete(source);
      syncHoldState('clutch');
    };

    const setBrakeHold = (active, source = 'default') => {
      if (active) holdSources.brake.add(source);
      else holdSources.brake.delete(source);
      syncHoldState('brake');
    };

    const bindHoldButton = (btn, onPress, onRelease) => {
      if (!btn) return;
      const activePointers = new Set();
      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        const src = `ptr-${e.pointerId}`;
        activePointers.add(src);
        if (btn.setPointerCapture) {
          try { btn.setPointerCapture(e.pointerId); } catch (_err) {}
        }
        onPress(src);
      });
      const releasePtr = (e) => {
        const src = `ptr-${e.pointerId}`;
        if (!activePointers.has(src)) return;
        activePointers.delete(src);
        onRelease(src);
      };
      btn.addEventListener('pointerup', releasePtr);
      btn.addEventListener('pointercancel', releasePtr);
      btn.addEventListener('lostpointercapture', releasePtr);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    };

    [btnRevHold, btnWorkshopRev, btnEcuRev, btnBldRev, btnObdRev].filter(Boolean).forEach((btn) => {
      bindHoldButton(btn, startHoldRev, endHoldRev);
    });

    [btnLaunchHold, btnEcuLaunch].filter(Boolean).forEach((btn) => {
      bindHoldButton(btn, startLaunchHold, endLaunchHold);
    });

    bindHoldButton(btnClutchHold, (src) => setClutchHold(true, src), (src) => setClutchHold(false, src));
    bindHoldButton(btnBrakeHold, (src) => setBrakeHold(true, src), (src) => setBrakeHold(false, src));

    const releasePointerSource = (e) => {
      const src = `ptr-${e.pointerId}`;
      for (const action of ['rev', 'launch', 'clutch', 'brake']) {
        if (holdSources[action].delete(src)) {
          syncHoldState(action);
        }
      }
    };
    window.addEventListener('pointerup', releasePointerSource);
    window.addEventListener('pointercancel', releasePointerSource);

    gearButtons.addEventListener('click', (e) => {
      const btn = e.target.closest('.gear-btn');
      if (!btn) return;
      ensureAudioStarted();
      physics.requestShift(Number(btn.dataset.gear));
      updateGearUI();
      needsStaticRender = true;
    });

    if (btnShiftUp) {
      btnShiftUp.addEventListener('click', () => {
        ensureAudioStarted();
        physics.shiftUp();
        updateGearUI();
        needsStaticRender = true;
      });
    }

    if (btnShiftDown) {
      btnShiftDown.addEventListener('click', () => {
        ensureAudioStarted();
        physics.shiftDown();
        updateGearUI();
        needsStaticRender = true;
      });
    }

    if (btnAutoShift) {
      btnAutoShift.addEventListener('click', () => {
        physics.autoShift = !physics.autoShift;
        syncTransmissionUI();
      });
    }

    if (quickTransSelect) {
      quickTransSelect.addEventListener('change', () => {
        if (!_restoringUndo) clearUndoState();
        physics.equipPart('transmission', quickTransSelect.value);
        buildGearButtons();
        syncTransmissionUI();
        renderInstalledPartsList();
        workshopEcu.renderAll();
        needsStaticRender = true;
      });
    }

    btnDynoSweep.addEventListener('click', () => {
      ensureAudioStarted();
      if (physics.dynoSweep.active) {
        physics.stopDynoSweep();
      } else {
        physics.startDynoSweep();
        updateGearUI();
        updateIgnitionUI();
      }
      needsStaticRender = true;
    });

    if (btnDynoSave) {
      btnDynoSave.addEventListener('click', () => {
        if (physics.archiveCurrentDynoRun()) {
          needsStaticRender = true;
          btnDynoSave.textContent = '✓ Gespeichert';
          setTimeout(() => { btnDynoSave.textContent = '💾 Merken'; }, 1000);
        }
      });
    }

    if (btnDynoPng) {
      btnDynoPng.addEventListener('click', () => {
        if (!dynoCanvasEl || !dynoCanvasEl.width || !dynoCanvasEl.height) return;
        try {
          const isLight = document.body.classList.contains('light-mode');
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const headerH = Math.round(44 * dpr);
          const exp = document.createElement('canvas');
          exp.width = dynoCanvasEl.width;
          exp.height = dynoCanvasEl.height + headerH;
          const ctx = exp.getContext('2d');
          ctx.fillStyle = isLight ? '#f8fafc' : '#0b1220';
          ctx.fillRect(0, 0, exp.width, headerH);
          ctx.fillStyle = '#060a11';
          ctx.fillRect(0, headerH, exp.width, dynoCanvasEl.height);
          ctx.fillStyle = isLight ? '#0f172a' : '#f1f5f9';
          ctx.font = `bold ${Math.round(18 * dpr)}px Inter, system-ui, sans-serif`;
          ctx.fillText(`Real Engine Simulator – ${physics.preset ? physics.preset.name : 'Dyno'}`, Math.round(16 * dpr), Math.round(28 * dpr));
          ctx.drawImage(dynoCanvasEl, 0, headerH, dynoCanvasEl.width, dynoCanvasEl.height);
          const a = document.createElement('a');
          const safeName = String((physics.preset && physics.preset.id) || 'engine').replace(/[^a-z0-9_-]/gi, '_');
          a.download = `dyno-${safeName}.png`;
          a.href = exp.toDataURL('image/png');
          a.click();
          btnDynoPng.textContent = '✓ PNG';
          setTimeout(() => { btnDynoPng.textContent = '📷 PNG'; }, 1000);
        } catch (_err) {
          // Canvas export failed silently
        }
      });
    }

    btnDynoClear.addEventListener('click', () => {
      physics.clearDynoData(true);
      needsStaticRender = true;
    });

    // Continuous Slow-Motion controls
    const applySlowMoPct = (pct) => {
      const clamped = Math.max(2, Math.min(100, Math.round(pct)));
      physics.setTimeScale(clamped / 100);
      if (sliderSlowMo) sliderSlowMo.value = clamped;
      if (valSlowMo) valSlowMo.textContent = `${clamped} % (${(clamped / 100).toFixed(2)}×)`;
      if (slowMoPresets) {
        Array.from(slowMoPresets.querySelectorAll('[data-slow]')).forEach((b) => {
          b.classList.toggle('active', Number(b.dataset.slow) === clamped);
        });
      }
    };
    if (sliderSlowMo) {
      sliderSlowMo.addEventListener('input', () => applySlowMoPct(Number(sliderSlowMo.value)));
    }
    if (slowMoPresets) {
      slowMoPresets.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-slow]');
        if (!btn) return;
        applySlowMoPct(Number(btn.dataset.slow));
      });
    }

    // Quick Tuning Listeners
    tuneRedline.addEventListener('input', () => {
      const v = Number(tuneRedline.value);
      physics.ecu.revLimiterRpm = v;
      physics.tuning.redlineRpm = v;
      const overValves = v > physics.hw.safeRpmLimit;
      tuneRedlineVal.textContent = overValves ? `${v} U/min ⚠` : `${v} U/min`;
      tuneRedlineVal.style.color = overValves ? '#f59e0b' : '';
      workshopEcu.renderEcuStrategies();
      renderSpecs();
      needsStaticRender = true;
    });

    tuneBoost.addEventListener('input', () => {
      if (!physics.hw.hasTurbo && !physics.hw.hasSuper) return;
      const maxAllowBoost = Number((physics.hw.hardwareMaxBoostBar + (physics.ecu.overboostAllow || 0)).toFixed(2));
      const val = Math.min(maxAllowBoost, Number(tuneBoost.value));
      physics.tuning.maxBoostBar = val;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          physics.ecu.boostMap[r][c] = Number((val * Math.pow(r / 7, 1.1)).toFixed(2));
        }
      }
      workshopEcu.renderEcuTable();
      tuneBoostVal.textContent = `${val.toFixed(2)} / ${maxAllowBoost.toFixed(2)} bar`;
      renderSpecs();
      needsStaticRender = true;
    });

    tuneExhaust.addEventListener('input', () => {
      const val = Number(tuneExhaust.value) / 100;
      physics._userExhaustOpenness = val;
      physics.hw.exhaustOpenness = val;
      physics.tuning.exhaustOpenness = val;
      tuneExhaustVal.textContent = `${Math.round(val * 100)} %`;
      renderSpecs();
    });

    tuneCrackle.addEventListener('input', () => {
      const val = Number(tuneCrackle.value) / 100;
      if (physics.getEngineFamily() === 'diesel') {
        physics.ecu.diesel.smokeIntensity = val;
        physics.ecu.diesel.rollingCoal = val > 0.02;
        tuneCrackleVal.textContent = val > 0.02 ? `${Math.round(val * 100)} %` : 'Aus';
      } else {
        physics.ecu.overrun.crackleIntensity = val;
        physics.ecu.overrun.enabled = val > 0.01;
        physics.tuning.crackleIntensity = val;
        tuneCrackleVal.textContent = `${Math.round(val * 100)} %`;
      }
      workshopEcu.renderEcuStrategies();
    });

    tuneBrake.addEventListener('input', () => {
      const val = Number(tuneBrake.value) / 100;
      physics.tuning.dynoBrakeLoad = val;
      tuneBrakeVal.textContent = `${Math.round(val * 100)} %`;
    });

    limiterToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || btn.disabled) return;
      physics.ecu.revLimiterType = btn.dataset.type;
      physics.tuning.revLimiterType = btn.dataset.type;
      if (physics.getEngineFamily() === 'diesel' && physics.ecu.diesel) {
        physics.ecu.diesel.popcornLimiter = btn.dataset.type === 'hard';
      }
      syncTuningUI();
      workshopEcu.renderEcuStrategies();
    });

    btnResetTuning.addEventListener('click', () => {
      if (!confirm('Alle verbauten Teile, ECU-Kennfelder und Schnell-Tuning-Einstellungen auf Werk zurücksetzen?')) return;
      saveUndoState();
      // Restore initial snapshot (keeps unsaved custom engines!) and preserve running state (fixes #18)
      const wasRunning = physics.ignitionOn && physics.rpm > 350;
      const orig = physics._initialPresetSnapshot || presets.find((x) => x.id === physics.preset.id) || presets[0];
      physics.loadPreset(orig);
      sessionPeakTorqueNm = 0;
      if (wasRunning) {
        physics.setIgnition(true);
        physics.rpm = physics.preset.idleRpm;
        physics.omega = (physics.preset.idleRpm * Math.PI) / 30;
      }
      renderSpecs();
      renderInstalledPartsList();
      syncTuningUI();
      buildGearButtons();
      populateQuickTransSelect();
      syncTransmissionUI();
      workshopEcu.renderAll();
      updateIgnitionUI();
      if (obdController) obdController.renderAll();
      needsStaticRender = true;
    });

    // Release all held inputs on blur / visibilitychange / touchcancel (fixes #13 & #138!)
    const releaseAllHolds = () => {
      for (const action of ['rev', 'launch', 'clutch', 'brake']) {
        holdSources[action].clear();
        syncHoldState(action);
      }
      physics.throttleInput = 0;
    };
    const releasePointerHolds = () => {
      for (const action of ['rev', 'launch', 'clutch', 'brake']) {
        let changed = false;
        for (const src of Array.from(holdSources[action])) {
          if (src.startsWith('ptr-')) {
            holdSources[action].delete(src);
            changed = true;
          }
        }
        if (changed) syncHoldState(action);
      }
    };
    window.addEventListener('blur', releaseAllHolds);
    window.addEventListener('touchcancel', releasePointerHolds);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseAllHolds();
      if (audio) audio.setMuted(document.hidden || userMuted);
    });

    // Track pointer-down state inside OBD view so 50ms refresh never swallows Repair clicks (fixes #12)
    let obdPointerDown = false;
    const viewObdEl = document.getElementById('viewObd');
    if (viewObdEl) {
      viewObdEl.addEventListener('pointerdown', () => { obdPointerDown = true; });
      window.addEventListener('pointerup', () => { obdPointerDown = false; });
      window.addEventListener('pointercancel', () => { obdPointerDown = false; });
    }

    // Keyboard shortcuts (ignore Ctrl/Meta/Alt combos — #14; respect focused buttons/sliders/cells & toggle — #37!)
    window.addEventListener('keydown', (e) => {
      if (patchnotesDialog && patchnotesDialog.open) return;
      if (!shortcutsEnabled) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (tag === 'INPUT' && e.target.type !== 'range') return;
      const isFocusedControl = tag === 'BUTTON' || tag === 'A' || (e.target && e.target.classList && e.target.classList.contains('ecu-cell'));
      const isRange = tag === 'INPUT' && e.target.type === 'range';
      const key = e.key.toLowerCase();
      if (e.code === 'Space' && isFocusedControl) return;
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && (isRange || isFocusedControl)) return;
      // Fahrtasten gehören in der Testfahrt DriveControls, auch solange sie noch lädt
      if (activeView === 'drive3d' && (['w', 's', 'c', 'l', 'd'].includes(key) || e.code === 'Space' || e.key.startsWith('Arrow'))) return;
      const kbdSource = `kbd-${e.code || key}`;
      if (key === 'w' || e.code === 'Space' || e.key === 'ArrowUp') {
        if (e.code === 'Space') e.preventDefault();
        startHoldRev(kbdSource);
      } else if (key === 's' || e.key === 'ArrowDown') {
        setBrakeHold(true, kbdSource);
      } else if (key === 'c') {
        setClutchHold(true, kbdSource);
      } else if (key === 'l') {
        startLaunchHold(kbdSource);
      } else if (key === 'r' && !e.repeat) {
        ensureAudioStarted();
        physics.shiftUp();
        updateGearUI();
      } else if (key === 'q' && !e.repeat) {
        ensureAudioStarted();
        physics.shiftDown();
        updateGearUI();
      } else if (key === 'e' && !e.repeat) {
        toggleStartStop();
      } else if (key === 'k' && !e.repeat) {
        if (btnFuelToggle) btnFuelToggle.click();
      } else if (key === 'd' && !e.repeat) {
        btnDynoSweep.click();
      } else if (key === 'm' && !e.repeat) {
        btnMute.click();
      } else if (key === 'n' || key === '0') {
        physics.requestShift(0);
        updateGearUI();
      } else if (key >= '1' && key <= '8') {
        physics.requestShift(Number(key));
        updateGearUI();
      }
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      const kbdSource = `kbd-${e.code || key}`;
      if (key === 'w' || e.code === 'Space' || e.key === 'ArrowUp') {
        endHoldRev(kbdSource);
      } else if (key === 's' || e.key === 'ArrowDown') {
        setBrakeHold(false, kbdSource);
      } else if (key === 'c') {
        setClutchHold(false, kbdSource);
      } else if (key === 'l') {
        endLaunchHold(kbdSource);
      }
    });

    // Interactive 2D cutaway hover & click navigation to Workshop category
    if (cutawayCanvas && cutawayRenderer) {
      cutawayCanvas.addEventListener('mousemove', (e) => {
        const rect = cutawayCanvas.getBoundingClientRect();
        const hz = cutawayRenderer.getHitZoneAt(e.clientX - rect.left, e.clientY - rect.top);
        if (cutawayRenderer.hoveredZone !== hz) {
          cutawayRenderer.hoveredZone = hz;
          needsStaticRender = true;
        }
        cutawayCanvas.style.cursor = hz ? 'pointer' : 'default';
      });
      cutawayCanvas.addEventListener('mouseleave', () => {
        if (cutawayRenderer.hoveredZone !== null) {
          cutawayRenderer.hoveredZone = null;
          needsStaticRender = true;
        }
        cutawayCanvas.style.cursor = 'default';
      });
      cutawayCanvas.addEventListener('click', (e) => {
        const rect = cutawayCanvas.getBoundingClientRect();
        const hz = cutawayRenderer.getHitZoneAt(e.clientX - rect.left, e.clientY - rect.top);
        if (hz) {
          cutawayRenderer.hoveredZone = null;
          cutawayCanvas.style.cursor = 'default';
          workshopEcu.setCategory(hz.group);
          switchView('workshop');
        }
      });
    }

    // Initial render + restore last preset & 2D/3D preference
    const lastPresetId = storageGet('res_last_preset', '');
    if (lastPresetId) {
      const found = presets.find((p) => p.id === lastPresetId);
      if (found && found.id !== physics.preset.id) {
        physics.loadPreset(found);
        if (builder) builder.loadFromPreset(physics.preset);
        if (workshopEcu) workshopEcu.renderAll();
        if (obdController) obdController.renderAll();
      }
    }
    populateQuickTransSelect();
    populateCategoryFilter();
    renderPresetList();
    renderSpecs();
    renderInstalledPartsList();
    syncTuningUI();
    buildGearButtons();
    syncTransmissionUI();
    updateGearUI();
    updateIgnitionUI();
    if (storageGet('res_view_mode', '2d') === '3d') {
      setCutawayMode(true);
    }

    let lastTime = performance.now();
    let uiTick = 0;

    function frame(now) {
      // Schedule next frame FIRST so a single error never freezes the whole app (fixes #16!)
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const drivePedal = activeView === 'drive3d' && drive3DView ? drive3DView.applyInput(physics) : 0;
      if (drivePedal > 0 && !physics.ignitionOn) toggleStartStop(); // Gas startet den Motor wie im Cockpit
      // In der Testfahrt gilt nur ihr eigenes Pedal, nicht der Gasregler des Cockpits
      const targetPedal = activeView === 'drive3d' ? drivePedal : revHoldActive || launchHoldActive ? 1.0 : baseThrottle;
      const isClosing = targetPedal < physics.throttleInput;
      // Snap throttle closed immediately on lift-off to eliminate rev-hang in Neutral
      const rampSpeed = isClosing ? 48.0 : revHoldActive || launchHoldActive || drivePedal > 0 ? 12.0 : 9.0;
      physics.throttleInput += (targetPedal - physics.throttleInput) * Math.min(1, dt * rampSpeed);
      if (isClosing && targetPedal <= 0.001 && physics.throttleInput < 0.02) {
        physics.throttleInput = 0;
      }

      const throttleOverridden = revHoldActive || launchHoldActive || physics.dynoSweep.active;
      if (throttleOverridden) {
        sliderThrottle.value = Math.round(physics.effectiveThrottle * 100);
      } else if (wasThrottleOverridden) {
        sliderThrottle.value = Math.round(baseThrottle * 100);
      }
      wasThrottleOverridden = throttleOverridden;

      try {
        physics.step(dt);
        audio.syncFromPhysics(physics);
      } catch (_err) {
        // Keep animation loop alive even after bad imported data
      }

      const shouldRenderFrame = !animPaused || needsStaticRender;
      if (activeView === 'drive3d' && drive3DView) {
        drive3DView.render(physics, dt);
      } else if (activeView === 'builder' && shouldRenderFrame) {
        const bp = builderPreviewPhysics;
        if (!animPaused) {
          // Visibly rev builder preview toward draft redline while holding GAS TESTEN [W] / Space
          const bpIdle = Math.max(450, Number(bp.preset.idleRpm) || 900);
          const bpRedline = Math.max(bpIdle + 400, Number(bp.preset.redlineRpm) || 7000);
          const bpTargetThr = revHoldActive ? 1.0 : 0.0;
          const prevThr = bp.effectiveThrottle || 0;
          bp.throttleInput = bpTargetThr;
          bp.effectiveThrottle += (bpTargetThr - bp.effectiveThrottle) * Math.min(1, dt * (bpTargetThr > 0 ? 14 : 18));
          const bpTargetRpm = bpIdle + (bpRedline - bpIdle) * bp.effectiveThrottle;
          const bpRpmRate = bpTargetRpm > bp.rpm ? 5.5 : 4.0;
          bp.rpm += (bpTargetRpm - bp.rpm) * Math.min(1, dt * bpRpmRate);
          bp.omega = (bp.rpm * Math.PI) / 30;
          const rpmFrac = Math.max(0, Math.min(1, (bp.rpm - bpIdle) / Math.max(500, bpRedline - bpIdle)));
          if (bp.hw && (bp.hw.hasTurbo || bp.hw.hasSuper)) {
            const maxB = Math.max(0.2, bp.hw.hardwareMaxBoostBar || bp.preset.maxBoostBar || 0.8);
            const targetB = bp.effectiveThrottle > 0.15 ? maxB * bp.effectiveThrottle * rpmFrac : 0;
            bp.boostBar += (targetB - bp.boostBar) * Math.min(1, dt * 6);
            bp.manifoldPressureBar = 1.0 + bp.boostBar;
            const targetSpool = Math.max(0, Math.min(1, (bp.boostBar / maxB) * 0.8 + rpmFrac * 0.2));
            bp.turboSpool = (bp.turboSpool || 0) + (targetSpool - (bp.turboSpool || 0)) * Math.min(1, dt * 5.5);
            bp.wastegateOpen = bp.boostBar > maxB * 0.82 ? Math.min(1, (bp.boostBar / maxB - 0.72) * 3.2) : Math.max(0, (bp.wastegateOpen || 0) - dt * 4);
            // BOV- & Backfire-Impuls beim Gaswegnehmen aus hoher Drehzahl
            if (prevThr > 0.5 && bpTargetThr < 0.1 && bp.boostBar > 0.25) {
              bp.bovPulse = Math.min(1, 0.55 + bp.boostBar * 0.35);
            }
          } else {
            bp.boostBar = 0;
            bp.turboSpool = Math.max(0, (bp.turboSpool || 0) - dt * 3);
            bp.wastegateOpen = 0;
            bp.manifoldPressureBar = 0.38 + 0.62 * bp.effectiveThrottle;
          }
          if (prevThr > 0.5 && bpTargetThr < 0.1 && rpmFrac > 0.55) {
            bp.exhaustFlame = Math.min(1, 0.75 * rpmFrac);
            bp.backfirePulse = Math.min(1, 0.85 * rpmFrac);
          }
          bp.bovPulse = Math.max(0, (bp.bovPulse || 0) - dt * 2.8);
          bp.exhaustFlame = Math.max(0, (bp.exhaustFlame || 0) - dt * 3.4);
          bp.backfirePulse = Math.max(0, (bp.backfirePulse || 0) - dt * 3.8);
          const targetGlow = rpmFrac > 0.65 && bp.effectiveThrottle > 0.3 ? (rpmFrac - 0.65) * 2.1 : 0;
          bp.headerGlow = (bp.headerGlow || 0) + (targetGlow - (bp.headerGlow || 0)) * Math.min(1, dt * (targetGlow > (bp.headerGlow || 0) ? 1.4 : 0.7));
          bp.coolantTempC = 92 + rpmFrac * 6;
          // Advance crank angle smoothly for live draft engine preview in Motorenbauer
          const speedScale = bp.timeScale || physics.timeScale || 1.0;
          const degPerSec = (bp.rpm / 60) * 360 * Math.min(0.18, speedScale * 0.12);
          const cyc = bp.preset.isTwoStroke || bp.preset.type === 'rotary' ? 360 : 720;
          bp.crankAngleDeg = (bp.crankAngleDeg + degPerSec * dt) % cyc;
          bp.timeScale = physics.timeScale;
          bp.ignitionOn = true;
          bp.fuelEnabled = true;
          if (typeof bp._updateCylinderStates === 'function') {
            bp._updateCylinderStates();
          }
        }
        if (builder && typeof builder.renderCrankLive === 'function') {
          builder.renderCrankLive(bp.crankAngleDeg, bp.cylinderStates);
        }
        if (motorViewVisible) {
          if (view3DMode && engine3DView) {
            engine3DView.render(bp);
          } else {
            cutawayRenderer.render(bp);
          }
        }
      } else if ((activeView === 'cockpit' || activeView === 'workshop' || activeView === 'ecu' || activeView === 'obd') && shouldRenderFrame && motorViewVisible) {
        if (view3DMode && engine3DView) {
          engine3DView.render(physics);
        } else {
          cutawayRenderer.render(physics);
        }
      }
      if (activeView === 'cockpit' && shouldRenderFrame) {
        if (scopeMode === 'kin' && kinematicsRenderer) {
          kinematicsRenderer.render(physics);
        } else if (scopeMode === 'audio') {
          scopeRenderer.render(audio);
        }
        gaugeRenderer.render(physics);
        dynoRenderer.render(physics);
      }
      if (animPaused && needsStaticRender) {
        needsStaticRender = false;
      }

      uiTick += dt;
      if (uiTick >= 0.05) {
        uiTick = 0;
        const pct = Math.round(physics.effectiveThrottle * 100);
        valThrottlePct.textContent = `${pct} %`;
        valPower.textContent = `${Math.round(physics.powerPs)} PS`;
        valPowerKw.textContent = `${Math.round(physics.powerKw)} kW`;
        valTorque.textContent = `${Math.round(physics.torqueNm)} Nm`;
        const speedKmh = Math.round(physics.vehicleSpeedKmh);
        if (speedKmh > topSpeedKmh) topSpeedKmh = speedKmh;
        valSpeed.textContent = `${speedKmh} km/h`;
        if (valGearSub) {
          const isCvt = physics.hw && physics.hw.transmission && physics.hw.transmission.kind === 'cvt';
          valGearSub.textContent = physics.gear === 0 ? 'Neutral (Stand)' : isCvt ? 'Fahrstufe D (CVT)' : `${physics.gear}. Gang`;
        }
        if (valTopSpeed) {
          valTopSpeed.textContent = `Vmax: ${topSpeedKmh} km/h`;
        }
        if (speedBarFill) {
          speedBarFill.style.width = `${Math.min(100, (speedKmh / 360) * 100).toFixed(1)}%`;
        }
        if (physics.torqueNm > sessionPeakTorqueNm) {
          sessionPeakTorqueNm = physics.torqueNm;
        }
        const dynoCurve = physics.getDynoCurve ? physics.getDynoCurve() : null;
        if (dynoCurve && dynoCurve.length > 0) {
          for (let i = 0; i < dynoCurve.length; i++) {
            if (dynoCurve[i].torqueNm > sessionPeakTorqueNm) {
              sessionPeakTorqueNm = dynoCurve[i].torqueNm;
            }
          }
        }
        if (valTorquePeak && physics.preset) {
          const hasMeasuredPeak =
            (dynoCurve && dynoCurve.length > 0) || sessionPeakTorqueNm > (physics.preset.peakTorqueNm || 0) * 0.5;
          const peakVal = Math.round(Math.max(sessionPeakTorqueNm, physics.preset.peakTorqueNm));
          valTorquePeak.textContent = hasMeasuredPeak ? `Peak ${peakVal} Nm` : `Peak ~${peakVal} Nm`;
        }

        const gaugeBoost = physics.manifoldPressureBar - 1.0;
        valBoost.textContent = `${gaugeBoost >= 0 ? '+' : ''}${gaugeBoost.toFixed(2)} bar`;
        valMap.textContent = `MAP ${physics.manifoldPressureBar.toFixed(2)} bar`;

        const teleFuelLbl = document.getElementById('teleFuelLabel');
        if (teleFuelLbl) {
          teleFuelLbl.textContent = physics.hw.isCarbureted ? 'Vergaser / Düse' : 'ECU / Düsen';
        }
        valAfr.textContent = `${physics.afr.toFixed(1)} AFR`;
        valTemp.textContent = physics.hw.isCarbureted
          ? `HD #${physics.ecu.carb.mainJet} • ${physics.currentTimingDeg.toFixed(0)}° v.OT`
          : `IDC ${Math.round(physics.injectorDutyPct)}% • ${physics.currentTimingDeg.toFixed(0)}° v.OT`;

        const ratio = physics.rpm / Math.max(1000, physics.ecu.revLimiterRpm);
        shiftLights.forEach((led, idx) => {
          led.className = '';
          const threshold = 0.68 + idx * 0.065;
          if (ratio >= threshold && physics.ignitionOn) {
            if (idx < 2) led.classList.add('on-green');
            else if (idx < 4) led.classList.add('on-amber');
            else led.classList.add('on-red');
          }
        });

        btnDynoSweep.classList.toggle('active', physics.dynoSweep.active);
        btnDynoSweep.textContent = physics.dynoSweep.active ? '⏹ Dyno stoppen' : '⚡ Dyno-Lauf [D]';
        updateGearUI();
        updateAudioBadge();
        updateIgnitionUI();

        const bTurbo = document.getElementById('badgeTurboRow');
        if (bTurbo) {
          const tOpt = EngineSim.findPartOption('turboCharger', physics.parts.turboCharger);
          bTurbo.textContent = physics.hw.hasTurbo ? `${tOpt.badge} • ${physics.boostBar.toFixed(2)} bar` : tOpt.badge;
        }
        const bSuper = document.getElementById('badgeSuperRow');
        if (bSuper) {
          const sOpt = EngineSim.findPartOption('superCharger', physics.parts.superCharger);
          bSuper.textContent = physics.hw.hasSuper ? `${sOpt.badge} • ${physics.boostBar.toFixed(2)} bar` : sOpt.badge;
        }
        const bIdc = document.getElementById('badgeIdcRow');
        if (bIdc) {
          if (physics.hw.isCarbureted) {
            bIdc.textContent = `${physics.hw.venturiMm}mm • #${physics.ecu.carb.mainJet} HD`;
            bIdc.className = 'installed-badge';
          } else {
            bIdc.textContent = `IDC ${Math.round(physics.injectorDutyPct)}%`;
            bIdc.className = 'installed-badge' + (physics.injectorDutyPct > 92 || physics.fuelStarved ? ' warn' : '');
          }
        }
        const bIgn = document.getElementById('badgeIgnRow');
        if (bIgn) {
          if (physics.hw.nosPs > 0) {
            bIgn.textContent = `NOS +${physics.hw.nosPs} PS`;
            bIgn.className = 'installed-badge boosted';
          } else {
            bIgn.textContent = `${physics.currentTimingDeg.toFixed(0)}° v.OT`;
            bIgn.className = 'installed-badge' + (physics.knockLevel > 0.2 ? ' warn' : '');
          }
        }
        const bCool = document.getElementById('badgeCoolRow');
        if (bCool) {
          bCool.textContent = physics.getEngineFamily() === 'twostroke'
            ? `${Math.round(physics.coolantTempC)}°C H₂O`
            : `${Math.round(physics.oilTempC)}°C Öl`;
          bCool.className = 'installed-badge' + (physics.coolantTempC > 105 || physics.oilTempC > 125 ? ' warn' : '');
        }
        // Cockpit Thermal- & Öldruck-Leiste
        if (valWaterTemp) {
          const wt = Math.round(physics.coolantTempC || 0);
          valWaterTemp.textContent = `${wt} °C`;
          if (vitalWaterCell) {
            vitalWaterCell.classList.toggle('vital-warn', wt > 103 && wt <= 112);
            vitalWaterCell.classList.toggle('vital-crit', wt > 112);
          }
        }
        if (valOilTemp) {
          const ot = Math.round(physics.oilTempC || 0);
          valOilTemp.textContent = `${ot} °C`;
          if (vitalOilCell) {
            vitalOilCell.classList.toggle('vital-warn', ot > 118 && ot <= 132);
            vitalOilCell.classList.toggle('vital-crit', ot > 132);
          }
        }
        if (valOilPress) {
          if (physics.preset && physics.preset.isTwoStroke) {
            valOilPress.textContent = 'Gemisch';
            if (vitalOilPressCell) {
              vitalOilPressCell.classList.remove('vital-crit', 'vital-warn');
            }
          } else {
            const op = Number(physics.oilPressureBar || 0);
            valOilPress.textContent = `${op.toFixed(1)} bar`;
            if (vitalOilPressCell) {
              const running = physics.rpm > 350;
              vitalOilPressCell.classList.toggle('vital-crit', running && op < 0.8);
              vitalOilPressCell.classList.toggle('vital-warn', running && op >= 0.8 && op < 1.25);
            }
          }
        }
        if (valEgtTemp) {
          const egt = Math.round(physics.exhaustTempC || 0);
          valEgtTemp.textContent = `${egt} °C`;
          if (vitalEgtCell) {
            vitalEgtCell.classList.toggle('vital-warn', egt > 900 && egt <= 980);
            vitalEgtCell.classList.toggle('vital-crit', egt > 980);
          }
        }

        if (activeView === 'ecu') {
          workshopEcu.updateLiveEcuTelemetry();
        } else if (activeView === 'workshop') {
          workshopEcu.renderBuildHealth();
          if (wsLiveAsp) {
            wsLiveAsp.textContent =
              physics.hw.hasTurbo && physics.hw.hasSuper
                ? 'Twin-Charged'
                : physics.hw.hasTurbo
                ? 'Turbo'
                : physics.hw.hasSuper
                ? 'Kompressor'
                : 'Sauger';
          }
          if (wsLiveRpm) wsLiveRpm.textContent = `${Math.round(physics.rpm)} U/min`;
          if (wsLiveBoost) wsLiveBoost.textContent = `${physics.boostBar >= 0 ? '+' : ''}${physics.boostBar.toFixed(2)} bar`;
          if (wsLivePower) wsLivePower.textContent = `${Math.round(physics.powerPs)} PS`;
          if (wsLiveCr) wsLiveCr.textContent = `${physics.hw.compressionRatio.toFixed(1)}:1`;
        } else if (activeView === 'obd' && obdController) {
          // Do not destroy DOM while user is clicking a Repair button (fixes #12!)
          if (!obdPointerDown) obdController.updateLive();
        }
        if (obdController && activeView !== 'obd') {
          obdController.syncMilBadges();
        }
      }
    }

    requestAnimationFrame(frame);
  }

  window.addEventListener('DOMContentLoaded', initApp);
})(window);
