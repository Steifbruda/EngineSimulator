// Umbauteile für die Detailmodelle: welche Werkstatt-Teile welchen Umbausatz (GLB) brauchen.
// Ein Satz enthält nur die geänderten Teile seines Motors und nennt die Serienteile, die weichen.
// Lader, Vergaser und Luftfilter sind für alle Motoren gleich und liegen als eigene Einheiten daneben.
import { disposeObjectTree } from './materials.js?v=20261227p';

const PARTS_BASE = './assets/models/parts/';

// Detailmodell -> vorhandene Umbausätze (leer: nur Luftfilter und Krümmerausführung)
const KIT_GROUPS = [
  [
    [
      'turbo-s', 'turbo-l', 'turbo-twin', 'twincharged', 'sc-screw', 'sc-centri', 'itb', 'carb-side', 'carb-down',
      'carb-plenum', 'header-long'
    ],
    [
      'i4-sport', 'boxer-6', 'i4-16-vtec', 'v6-32-busso', 'honda-k20a2', 'vw-vr6-28-aaa', 'honda-f20c',
      'porsche-991-gt3-40'
    ]
  ],
  [
    [
      'na', 'turbo-s', 'turbo-l', 'turbo-twin', 'twincharged', 'sc-screw', 'sc-centri', 'itb', 'carb-side',
      'carb-down', 'carb-plenum', 'header-long'
    ],
    [
      'i6-classic', 'v6-tt', 'boxer-4', 'i5-turbo', 'i3-10-turbo', 'i4-20-wrc', 'boxer-6-turbo', 'toyota-2jz-gte',
      'subaru-ej257', 'nissan-rb26dett', 'mitsubishi-4g63t', 'bmw-b58b30', 'audi-25-tfsi-daza', 'vw-20-tfsi-ea888'
    ]
  ],
  [
    [
      'turbo-s', 'turbo-l', 'turbo-twin', 'turbo-quad', 'twincharged', 'sc-screw', 'sc-centri', 'itb', 'carb-side',
      'carb-down', 'carb-plenum', 'header-long'
    ],
    [
      'v8-crossplane', 'v8-flatplane', 'v10-supercar', 'v12-exotic', 'v10-84-viper', 'mercedes-m156-62',
      'ferrari-f140-63-v12'
    ]
  ],
  [
    [
      'turbo-s', 'turbo-l', 'twincharged', 'sc-screw', 'carb-plenum', 'header-long'
    ],
    [
      'wankel-13b', 'wankel-26b'
    ]
  ],
  [
    [],
    [
      'single-450', 'radial-5', '2t-250-single', '2t-500-twin', '2t-750-triple', '2t-50-moped', '2t-125-kart',
      'simson-s51-m541', 'simson-schwalbe-kr51', 'simson-bb130', 'trabant-601',
      'radial-7', '2t-500-v4-gp', 'radial-9', 'airsal-88-minarelli'
    ]
  ],
  [
    [
      'na', 'turbo-s', 'turbo-l', 'turbo-twin'
    ],
    [
      'i4-diesel', 'v6-tdi', 'v8-diesel-hd', 'r6-truck-diesel', 'r6-30-triturbo-diesel', 'tdi-19-pd',
      'vw-19-tdi-alh', 'vw-20-tdi-ea288', 'cummins-59-6bt'
    ]
  ],
  [
    [
      'na', 'turbo-s', 'turbo-l', 'turbo-twin', 'turbo-quad', 'twincharged', 'sc-screw', 'sc-centri', 'itb',
      'carb-side', 'carb-down', 'carb-plenum', 'header-long'
    ],
    [
      'v8-40-biturbo', 'w12-60-tt', 'w16-80-quad', 'v8-62-supercharged'
    ]
  ],
  [
    [
      'plenum', 'turbo-s', 'turbo-l', 'turbo-twin', 'twincharged', 'sc-screw', 'sc-centri', 'carb-side', 'carb-down',
      'carb-plenum', 'header-long'
    ],
    [
      'i4-1000-superbike', 'i6-32-na-itb', 'bmw-s54b32'
    ]
  ],
  [
    [
      'plenum', 'turbo-s', 'turbo-l', 'twincharged', 'sc-screw', 'sc-centri', 'carb-side', 'carb-down',
      'carb-plenum', 'header-long'
    ],
    [
      'v2-90-ltwin'
    ]
  ],
  [
    [
      'plenum', 'turbo-s', 'turbo-l', 'turbo-twin', 'turbo-quad', 'twincharged', 'sc-screw', 'sc-centri',
      'carb-side', 'carb-down', 'carb-plenum', 'header-long'
    ],
    [
      'v10-30-f1', 'v12-35-f1', 'bmw-s65b40'
    ]
  ],
  [
    [
      'na', 'turbo-s', 'turbo-l', 'twincharged', 'sc-screw', 'carb-plenum', 'header-long'
    ],
    [
      'wankel-20b-3rotor'
    ]
  ]
];
export const TUNING_KITS = Object.fromEntries(KIT_GROUPS.flatMap(([kits, ids]) => ids.map((id) => [id, kits])));

// Motoren, deren Serienmodell schon Einzeldrosselklappen mit Trichtern hat
const STOCK_ITB = ['bmw-s54b32', 'i6-32-na-itb', 'v10-30-f1', 'v12-35-f1', 'bmw-s65b40', 'i4-1000-superbike', 'v2-90-ltwin'];
// V-/W-Motoren, bei denen ein Schraubenkompressor (sc-screw / Serie) im V-Tal sitzt und mit itb.glb kollidiert
const VALLEY_BLOWER = new Set([
  'v8-62-supercharged',
  'v6-tt', 'v6-32-busso',
  'v8-crossplane', 'v8-flatplane', 'v8-40-biturbo', 'mercedes-m156-62', 'bmw-s65b40',
  'v10-supercar', 'v10-84-viper', 'v10-30-f1',
  'v12-exotic', 'v12-35-f1', 'ferrari-f140-63-v12',
  'w12-60-tt', 'w16-80-quad',
  'v2-90-ltwin'
]);

const TURBO_KIT = {
  turbo_gt15: 'turbo-s',
  single_k04: 'turbo-s',
  vtg_turbo: 'turbo-s',
  gtb1756vk_tdi: 'turbo-s',
  e_turbo: 'turbo-s',
  single_gt30: 'turbo-s',
  gtb2260vk_tdi: 'turbo-l',
  single_gtx35: 'turbo-l',
  big_turbo: 'turbo-l',
  twin_turbo: 'turbo-twin',
  seq_twin: 'turbo-twin',
  compound_diesel: 'turbo-twin',
  triple_diesel_pro: 'turbo-twin',
  quad_turbo: 'turbo-quad'
};
const CENTRIFUGAL = ['centrifugal_sc', 'procharger_f3r'];

// Vergaseroption -> [Umbausatz, Vergasereinheit, Anzahl auf der Brücke]
const CARBS = {
  carb_twinchoke: ['carb-side', 'dcoe40'],
  carb_dcoe40: ['carb-side', 'dcoe40'],
  carb_dcoe45: ['carb-side', 'dcoe45'],
  carb_dcoe48: ['carb-side', 'dcoe48'],
  carb_phh40: ['carb-side', 'phh40'],
  carb_phh44: ['carb-side', 'phh44'],
  carb_idf40: ['carb-down', 'idf40'],
  carb_idf44: ['carb-down', 'idf44'],
  carb_ida48: ['carb-down', 'ida48'],
  carb_single: ['carb-plenum', 'dgv', 1],
  carb_dgv32: ['carb-plenum', 'dgv', 1],
  carb_tri_power: ['carb-plenum', 'dgv', 3],
  carb_4bbl_holley: ['carb-plenum', 'holley', 1],
  carb_nikki4: ['carb-plenum', 'holley', 1],
  carb_weber48ida: ['carb-plenum', 'ida48-single', 1],
  carb_quad_itb: ['itb', null],
  mfi_kugelfischer: ['itb', null],
  // Ohne Ladedruck ist der Blow-Through-Vergaser ein Holley-Vierfachvergaser auf der Brücke
  carb_blowthrough: ['carb-plenum', 'holley', 1]
};
export const CARB_UNITS = Object.fromEntries(
  Object.values(CARBS).filter(([, unit]) => unit).map(([, unit]) => [unit, `units/${unit}`])
);
export const FILTER_UNITS = {
  stock: 'units/sport_panel',
  sport_panel: 'units/sport_panel',
  open_cone: 'units/open_cone',
  dual_cone: 'units/dual_cone',
  carbon_cai: 'units/carbon_cai',
  turbo_velocity: 'units/turbo_velocity'
};

const LONG_HEADERS = ['hdr_421', 'hdr_41', 'hdr_longtube'];
const HEADER_FINISH = {
  hdr_cast: 'cast',
  hdr_shorty: 'steel',
  hdr_421: 'steel',
  hdr_41: 'steel',
  hdr_longtube: 'steel',
  hdr_uel: 'steel',
  hdr_topmount: 'steel',
  hdr_inconel: 'inconel',
  hdr_moto_single: 'steel',
  hdr_moto_ti: 'titanium'
};

// Optionen, die das Modell nur sinngemäß zeigt (andere Laderzahl oder Bauart)
const APPROXIMATE = ['triple_diesel_pro', 'g_lader', 'carb_nikki4', 'carb_single'];

// Umbauten, die ein vorhandenes Bauteil des Modells in Werkstoff und Farbe ändern (Farben in engine-models.js).
// Jede Option der Liste wird dargestellt, auch die Serienausführung (Rückbau auf Serie).
export const MATERIAL_OPTIONS = {
  pistonsRods: ['pr_cast', 'pr_hypereutectic', 'pr_forged', 'pr_billet', 'pr_titanium'],
  valvesprings: ['vs_stock', 'vs_sport', 'vs_heavy', 'vs_titanium', 'vs_pneumatic'],
  flywheel: ['fw_dual', 'fw_stock', 'fw_chromoly', 'fw_light', 'fw_ultralight'],
  clutch: ['cl_stock', 'cl_sport', 'cl_twin', 'cl_triple'],
  blockMaterial: ['blk_cast_iron', 'blk_alu_open', 'blk_alu_closed', 'blk_alusil', 'blk_magnesium', 'blk_billet'],
  intakeManifold: ['stock', 'long_runner', 'disa_variable', 'ported_runners', 'alu_highflow', 'short_race_ram', 'dual_plenum_race', 'carbon_plenum'],
  throttleBody: ['stock', 'ported_oem', 'bored_15', 'dbw_82mm', 'dual_plenum'],
  oilSystem: ['oil_stock', 'oil_baffled', 'oil_drysump'],
  downpipe: ['dp_stock', 'dp_300cell', 'dp_200cell', 'dp_100cell'],
  injectors: ['inj_120', 'inj_180', 'inj_240', 'inj_330', 'inj_550', 'inj_850', 'inj_1200', 'inj_1700', 'inj_2600', 'inj_4000'],
  ignitionSystem: ['ign_stock', 'ign_dual_mag', 'ign_iridium', 'ign_redtop', 'ign_cop', 'ign_cdi', 'ign_magneto'],
  camshaft: ['cam_stock', 'cam_street', 'cam_sport', 'cam_track', 'cam_race', 'cam_drag'],
  twoStrokeReeds: ['reed_stock', 'reed_carbon', 'reed_vforce'],
  twoStrokePorting: ['port_stock', 'port_enduro', 'port_sport', 'port_mx', 'port_gp'],
  rotaryPorting: ['rport_stock', 'rport_street', 'rport_half_bridge', 'rport_full_bridge', 'rport_peripheral'],
  rotarySeals: ['apex_stock', 'apex_carbon', 'apex_inconel', 'apex_ceramic']
};

// Anbauteile, die an den Bauteilen des Modells vermessen und neu gebaut werden (bolt-ons*.js)
export const BOLT_ON_OPTIONS = {
  wastegate: ['internal_recirc', 'forged_diverter', 'open_bov', 'turbo_flutter', 'external_screamer', 'dual_external_wg'],
  nitrous: ['nos_50', 'nos_100', 'nos_175', 'nos_250'],
  oilSystem: ['oil_cooler', 'oil_drysump'],
  fuelRegulator: ['reg_40', 'reg_rising', 'reg_race_50'],
  downpipe: ['dp_catless'],
  headValvetrain: ['ohv_2v', 'sohc_2v', 'sohc_3v', 'dohc_4v', 'dohc_5v', 'desmo_4v', 'freevalve'],
  vvlSystem: ['vvt_intake', 'vvt_dual', 'vtec_2stage', 'valvelift_full'],
  coolingSystem: ['cool_stock', 'cool_alu', 'cool_ewp', 'cool_endurance'],
  dieselPump: ['dpump_stock', 'dpump_cp3', 'dpump_bosio_r520', 'dpump_firad80', 'dpump_firad120', 'dpump_dual', 'dpump_p_pump'],
  clutch: ['cl_converter'],
  twoStrokeReeds: ['reed_rotary'],
  twoStrokeCarb: ['2t_carb_12', '2t_carb_16', '2t_carb_19', '2t_carb_21', '2t_carb_24', '2t_carb_28', '2t_carb_30', '2t_carb_34', '2t_carb_38', '2t_carb_40', '2t_carb_blowthrough'],
  rotaryPorting: ['rport_peripheral']
};
// Anbauteil -> Bauvorschrift in bolt-ons*.js, wenn sie anders heißt als der Slot
const BUILDER = { clutch: 'torqueConverter' };
// Reihenfolge beim Einbau: Lader vor Ladeluftkühler vor Vergaser, Abgasanlage nach dem Kat-Ersatzrohr,
// Wasserkühler nach Ladeluft- und Ölkühler, Getriebe hinter dem Wandler
const ORDER = {
  turboCharger: 0, intercooler: 1, carbSystem: 2, itbPlenum: 3, itbRetro: 3, airFilter: 3, wastegate: 4,
  downpipe: 5, exhaustSystem: 6, twoStrokeExhaust: 6, coolingSystem: 7, torqueConverter: 8, drivetrain: 9
};

// Slots ohne sichtbares Bauteil (Tankpumpe sitzt im Tank, Verdichtung ändert nur Dichtungsdicke und Kolbenboden)
const NO_GEOMETRY = ['fuelType', 'fuelPump', 'compression'];
// Optionen, deren Aussehen das Serienmodell bereits zeigt (Nockenräder ohne Versteller)
const AS_MODELED = { vvlSystem: ['vvl_none'] };
const PLANNED = ['turboCharger', 'superCharger', 'intercooler', 'carbSystem', 'airFilter', 'header'];
const VTG = ['vtg_turbo', 'gtb1756vk_tdi', 'gtb2260vk_tdi'];
const unitName = (path) => path.replace(/^units\//, '');

// Vergleicht die verbauten Teile mit dem Serienstand und legt fest, was am Modell zu tauschen ist.
// kits: Umbausätze in Einbaureihenfolge, missing: geänderte Slots, die das Modell nicht zeigt,
// approx: geänderte Slots, die es nur sinngemäß zeigt, tints: Slots, die ein vorhandenes Teil nur einfärben,
// hide: Slots, deren Teil ersatzlos entfällt, boltOns: neu gebaute Anbauteile, units: zusätzlich zu ladende Einheiten
export function planTuning(id, parts, stock) {
  const plan = {
    kits: [], carb: null, carbCount: 1, filter: null, finish: null, tints: [], tintOptions: {}, hide: [], boltOns: [],
    missing: [], approx: [], units: [], ctx: { parts: { ...parts }, stock: { ...stock } }
  };
  if (!Object.prototype.hasOwnProperty.call(TUNING_KITS, id)) return plan;
  const available = TUNING_KITS[id];
  const changed = (slot) => parts[slot] !== stock[slot];
  const handled = new Set();
  const need = (slot, ok) => {
    if (!ok) plan.missing.push(slot);
    else if (APPROXIMATE.includes(parts[slot])) plan.approx.push(slot);
  };
  const useKit = (kit) => {
    if (!available.includes(kit)) return false;
    if (!plan.kits.includes(kit)) plan.kits.push(kit);
    return true;
  };
  const addBoltOn = (slot, option, extra = {}) => {
    const builder = extra.builder || BUILDER[slot] || slot;
    plan.boltOns.push({ slot, option, builder, slots: extra.slots || [slot], ctx: extra.ctx || null, order: ORDER[builder] ?? 5 });
    for (const s of extra.slots || [slot]) handled.add(s);
  };
  const addUnit = (name) => {
    if (name && !plan.units.includes(name)) plan.units.push(name);
  };

  const turbo = parts.turboCharger !== 'tc_none';
  const blower = parts.superCharger !== 'sc_none';
  const stockItb = STOCK_ITB.includes(id);
  const radial = id.startsWith('radial');
  const diesel = parts.fuelType === 'diesel_std';
  let procTurbo = false;
  const filterUnit = () => unitName(FILTER_UNITS[parts.airFilter] || FILTER_UNITS.open_cone);

  if (changed('turboCharger') || changed('superCharger')) {
    let kit = 'na';
    if (turbo && blower) kit = 'twincharged';
    else if (turbo) kit = TURBO_KIT[parts.turboCharger];
    else if (blower) kit = CENTRIFUGAL.includes(parts.superCharger) ? 'sc-centri' : 'sc-screw';
    const single = ['turbo-s', 'turbo-l'].includes(TURBO_KIT[parts.turboCharger]);
    // Fehlt der Satz mit mehr Ladern, zeigt der nächstkleinere Satz die Anlage sinngemäß
    let reduced = null;
    if (kit === 'turbo-quad' && !available.includes(kit) && available.includes('turbo-twin')) reduced = 'turbo-twin';
    else if (kit === 'turbo-twin' && !available.includes(kit)) reduced = ['turbo-l', 'turbo-s'].find((k) => available.includes(k)) || null;
    const ok = Boolean(kit) && useKit(reduced || kit);
    if (ok) {
      for (const slot of ['turboCharger', 'superCharger']) if (changed(slot)) need(slot, true);
      if (reduced || (kit === 'twincharged' && !single)) plan.approx.push('turboCharger');
    } else if (turbo && changed('turboCharger') && (!blower || !changed('superCharger'))) {
      // Kein Umbausatz (Zweitakt, Motorrad, Sternmotor): Lader-Einheit an den Auspuff setzen
      procTurbo = true;
      const unit = diesel || VTG.includes(parts.turboCharger) ? 'turbo-vtg' : 'turbo';
      addUnit(unit);
      addUnit(filterUnit());
      addBoltOn('turboCharger', parts.turboCharger, { ctx: { turboUnit: unit, filterUnit: filterUnit() } });
      if (changed('airFilter') && parts.airFilter !== 'itb') handled.add('airFilter');
      if (['twin_turbo', 'seq_twin', 'compound_diesel', 'triple_diesel_pro', 'quad_turbo'].includes(parts.turboCharger)) plan.approx.push('turboCharger');
    } else if (changed('superCharger') && !blower && stock.superCharger !== 'sc_none' && !(turbo && changed('turboCharger'))) {
      // Sternmotor ohne Lader: das Laufrad entfällt, das Gehäuse bleibt als Gemischverteiler
      plan.hide.push('superCharger');
      plan.approx.push('superCharger');
      handled.add('superCharger');
    } else {
      for (const slot of ['turboCharger', 'superCharger']) if (changed(slot)) need(slot, false);
    }
    if (changed('superCharger') && procTurbo && !blower && stock.superCharger !== 'sc_none') {
      plan.hide.push('superCharger');
      plan.approx.push('superCharger');
      handled.add('superCharger');
    }
  }
  const boosted = turbo || blower;
  const turboShown =
    turbo &&
    (procTurbo ||
      plan.kits.some((k) => k.startsWith('turbo') || k === 'twincharged') ||
      (!changed('turboCharger') && !changed('superCharger') && stock.turboCharger !== 'tc_none'));

  // Ladeluftkühler: Turbosätze bringen einen Straßen-Frontkühler mit, Sauger-, Kompressor- und Nachrüstsätze keinen
  const kitCooler = plan.kits.some((k) => k.startsWith('turbo') || k === 'twincharged');
  const showsCooler = kitCooler || (!plan.kits.length && !procTurbo && stock.intercooler !== 'none');
  const shownType = kitCooler ? 'fmic_street' : stock.intercooler;
  const wantsCooler = parts.intercooler !== 'none' && (boosted || changed('intercooler'));
  if (showsCooler && !wantsCooler) {
    const hasStockCooler = kitCooler || stock.turboCharger !== 'tc_none';
    if (boosted && hasStockCooler) addBoltOn('intercooler', 'none', { ctx: { boosted } });
    else {
      if (hasStockCooler) plan.hide.push('intercooler');
      handled.add('intercooler');
    }
  } else if (wantsCooler && (!showsCooler || parts.intercooler !== shownType)) {
    addBoltOn('intercooler', parts.intercooler, { ctx: { boosted, shown: showsCooler } });
  } else handled.add('intercooler');

  let openStacks = radial; // Ansaugung ohne Platz für einen Luftfilter
  let itb = false;
  if (changed('carbSystem')) {
    const [kit, unit, count] = CARBS[parts.carbSystem] || [];
    const asStock = kit === 'itb' && stockItb;
    const ok = !boosted && Boolean(kit) && (asStock || useKit(kit));
    if (ok && unit) {
      plan.carb = unit;
      plan.carbCount = count || 1;
    }
    if (ok) {
      openStacks = true;
      itb = kit === 'itb';
      need('carbSystem', true);
    } else {
      // Ohne Umbausatz bzw. unter Ladedruck: Vergaser an der Drosselklappe (Blow-Through) oder am eigenen Vergaserplatz
      addBoltOn('carbSystem', parts.carbSystem, { ctx: { boosted, stockCarb: stock.carbSystem } });
      if (parts.carbSystem in CARBS) openStacks = !boosted;
    }
  }

  const valleyBlower =
    blower &&
    !turbo &&
    !CENTRIFUGAL.includes(parts.superCharger) &&
    (id === 'v8-62-supercharged' || (plan.kits.includes('sc-screw') && VALLEY_BLOWER.has(id)));
  const boostedCarb = boosted && parts.carbSystem && parts.carbSystem !== 'efi';
  if (changed('airFilter') && !handled.has('airFilter')) {
    if (parts.airFilter === 'itb') {
      if (boostedCarb) {
        // Blow-Through-Vergaser unter Ladedruck lässt sich nicht mit Einzeldrosseln kombinieren
        need('airFilter', false);
      } else if (boosted) {
        // Unter Ladedruck sitzen die Trichter in einem Druckplenum; ohne Umbausatz werden die Drosseln nachgebaut.
        // Sitzt ein Kompressor fest im V-Tal (z. B. v8-62-supercharged oder sc-screw auf V8/V10/W), würde itb.glb mitten durch den Lader schneiden.
        if (!stockItb && !valleyBlower) useKit('itb');
        addBoltOn('airFilter', 'itb', { builder: 'itbPlenum' });
      } else if (itb || (!openStacks && (stockItb || useKit('itb')))) need('airFilter', true);
      // Vergaser mit offenen Trichtern entsprechen schon Einzeldrosseln
      else if (openStacks && !radial) handled.add('airFilter');
      else addBoltOn('airFilter', 'itb', { builder: 'itbRetro' });
    } else {
      const ok = !openStacks && parts.airFilter in FILTER_UNITS && (boosted || !stockItb || useKit('plenum'));
      if (ok) {
        plan.filter = parts.airFilter;
        need('airFilter', true);
      } else if (radial && parts.airFilter in FILTER_UNITS) {
        addUnit(unitName(FILTER_UNITS[parts.airFilter]));
        addBoltOn('airFilter', parts.airFilter, { ctx: { filterUnit: unitName(FILTER_UNITS[parts.airFilter]) } });
      } else need('airFilter', false);
    }
  }

  if (changed('header')) {
    const finish = radial ? null : HEADER_FINISH[parts.header];
    if (!turbo && LONG_HEADERS.includes(parts.header)) useKit('header-long');
    if (finish) {
      plan.finish = finish;
      need('header', true);
    } else if (radial && parts.header === 'hdr_stubs') addBoltOn('header', parts.header);
    else if (radial && parts.header === 'hdr_collector') handled.add('header');
    else need('header', false);
  }

  // Am Vergaser sind Einspritzdüsen und Druckregler ohne Funktion
  const unused = parts.carbSystem === 'efi' ? [] : ['injectors', 'fuelRegulator'];

  // Werkstoffänderung an vorhandenen Teilen
  for (const [slot, options] of Object.entries(MATERIAL_OPTIONS)) {
    if (!changed(slot) || !options.includes(parts[slot]) || unused.includes(slot)) continue;
    plan.tints.push(slot);
    plan.tintOptions[slot] = parts[slot];
    handled.add(slot);
  }

  // Abgasanlage hinter dem Kat (Mittel- und Endschalldämpfer gemeinsam, damit die Rohre zusammenpassen)
  const exhaustSlots = ['midpipe', 'muffler'].filter(changed);
  if (exhaustSlots.length) {
    // Motorräder (Klauengetriebe) haben keinen Mittelschalldämpfer: Endtopf direkt hinter dem Krümmer/Kat
    const moto = ['moto_5', 'moto_6'].includes(parts.transmission);
    addBoltOn('exhaust', { midpipe: parts.midpipe, muffler: parts.muffler, moto }, { builder: 'exhaustSystem', slots: exhaustSlots });
  }
  const twoStrokeSlots = ['twoStrokePipe', 'twoStrokeSilencer'].filter(changed);
  if (twoStrokeSlots.length) {
    addBoltOn('twoStrokeExhaust', {
      pipe: parts.twoStrokePipe,
      silencer: parts.twoStrokeSilencer,
      pipeChanged: changed('twoStrokePipe'),
      silChanged: changed('twoStrokeSilencer'),
      stockPipe: stock.twoStrokePipe,
      stockSilencer: stock.twoStrokeSilencer
    }, { builder: 'twoStrokeExhaust', slots: twoStrokeSlots });
  }
  // Getriebe und Achsübersetzung: das Differential braucht ein Getriebe davor
  const driveSlots = ['transmission', 'finalDrive'].filter(changed);
  if (driveSlots.length) {
    addBoltOn('drivetrain', { transmission: parts.transmission, finalDrive: parts.finalDrive, showDiff: changed('finalDrive') }, { builder: 'drivetrain', slots: driveSlots });
  }

  // Anbauteile; Wastegate und Schubumluft brauchen einen dargestellten Turbolader
  for (const [slot, options] of Object.entries(BOLT_ON_OPTIONS)) {
    if (!changed(slot) || !options.includes(parts[slot])) continue;
    // Druckregler am Vergaser ohne Funktion: weder bauen noch als fehlend melden
    if (unused.includes(slot)) {
      handled.add(slot);
      continue;
    }
    if (slot === 'wastegate' && !turboShown) {
      // Ohne Abgaslader hat ein Wastegate keine Funktion; am Kompressor bleibt nur das Schubumluftventil
      const bov = ['internal_recirc', 'forged_diverter', 'open_bov', 'turbo_flutter'].includes(parts[slot]);
      if (turbo) plan.missing.push(slot);
      if (turbo || !blower || !bov) {
        handled.add(slot);
        continue;
      }
    }
    const ctx = slot === 'twoStrokeCarb' ? { stockOption: stock.twoStrokeCarb } : null;
    addBoltOn(slot, parts[slot], { ctx });
    if (['forged_diverter', 'oil_drysump', 'rport_peripheral'].includes(parts[slot]) && !plan.approx.includes(slot) && !plan.tints.includes(slot)) plan.approx.push(slot);
  }
  for (const [slot, options] of Object.entries(AS_MODELED)) if (changed(slot) && options.includes(parts[slot])) handled.add(slot);

  for (const slot of Object.keys(parts)) {
    if (handled.has(slot) || plan.missing.includes(slot) || plan.hide.includes(slot) || unused.includes(slot)) continue;
    if (!PLANNED.includes(slot) && !NO_GEOMETRY.includes(slot) && changed(slot)) plan.missing.push(slot);
  }
  plan.boltOns.sort((a, b) => a.order - b.order);
  // Reihenfolge: erst die Grundanlage, dann der Krümmer, zuletzt die Vergaserbrücke
  const rank = (k) => (k === 'header-long' ? 1 : /^(carb|itb)/.test(k) ? 2 : 0);
  plan.kits.sort((a, b) => rank(a) - rank(b));
  return plan;
}

// Reiner Prozedural-Umbauplan für Motorenbauer-Entwürfe und eigene Motoren (braucht keine modellspezifischen GLB-Kits)
export function planCustomTuning(preset, parts, stock) {
  const safeParts = parts || {};
  const safeStock = stock || {};
  const plan = {
    kits: [], carb: null, carbCount: 1, filter: null, finish: null, tints: [], tintOptions: {}, hide: [], boltOns: [],
    missing: [], approx: [], units: [], ctx: { parts: { ...safeParts }, stock: { ...safeStock } }
  };
  const changed = (slot) => safeParts[slot] !== undefined && safeParts[slot] !== safeStock[slot];
  const isTwoStroke = Boolean(preset && preset.isTwoStroke);
  const isRotary = Boolean(preset && preset.type === 'rotary');
  const isRadial = Boolean(preset && preset.type === 'radial');
  const isDiesel = Boolean(preset && preset.fuelType === 'diesel') || safeParts.fuelType === 'diesel_std';
  const boosted =
    (safeParts.turboCharger && safeParts.turboCharger !== 'tc_none') ||
    (safeParts.superCharger && safeParts.superCharger !== 'sc_none');
  const addBoltOn = (slot, option, extra = {}) => {
    const builder = extra.builder || BUILDER[slot] || slot;
    plan.boltOns.push({
      slot,
      option,
      builder,
      slots: extra.slots || [slot],
      ctx: extra.ctx || null,
      order: ORDER[builder] ?? 5
    });
  };

  if (changed('header')) {
    if (isRadial && safeParts.header === 'hdr_stubs') {
      addBoltOn('header', 'hdr_stubs');
    } else if (HEADER_FINISH[safeParts.header]) {
      plan.finish = HEADER_FINISH[safeParts.header];
    }
  }

  for (const [slot, options] of Object.entries(MATERIAL_OPTIONS)) {
    if (!changed(slot)) continue;
    const opt = safeParts[slot];
    if (options.includes(opt)) {
      if (slot === 'oilSystem' && (opt === 'oil_cooler' || opt === 'oil_drysump')) continue;
      if (slot === 'clutch' && opt === 'cl_converter') continue;
      if (slot === 'downpipe' && opt === 'dp_catless') continue;
      if (slot === 'rotaryPorting' && opt === 'rport_peripheral') continue;
      plan.tints.push(slot);
      plan.tintOptions[slot] = opt;
    }
  }

  for (const [slot, options] of Object.entries(BOLT_ON_OPTIONS)) {
    if (!changed(slot)) continue;
    const opt = safeParts[slot];
    if (!options.includes(opt)) continue;
    if (slot === 'wastegate' && !(safeParts.turboCharger && safeParts.turboCharger !== 'tc_none')) continue;
    if (slot === 'twoStrokeCarb') {
      addBoltOn(slot, opt, { ctx: { stockOption: safeStock.twoStrokeCarb || '2t_carb_24' } });
    } else {
      addBoltOn(slot, opt);
    }
  }

  if (changed('intercooler') && boosted) {
    addBoltOn('intercooler', safeParts.intercooler);
  }
  const hasCarbItb = changed('carbSystem') && !isTwoStroke && !isRadial &&
    (safeParts.carbSystem === 'carb_quad_itb' || safeParts.carbSystem === 'mfi_kugelfischer');
  if (changed('carbSystem') && !isTwoStroke && !isRadial) {
    if (hasCarbItb) {
      addBoltOn('carbSystem', safeParts.carbSystem, { builder: boosted ? 'itbPlenum' : 'itbRetro' });
    } else if (safeParts.carbSystem !== 'efi') {
      addBoltOn('carbSystem', safeParts.carbSystem, { ctx: { boosted } });
    }
  }
  if (changed('airFilter') && safeParts.airFilter === 'itb' && !isTwoStroke && !hasCarbItb) {
    addBoltOn('airFilter', 'itb', { builder: boosted ? 'itbPlenum' : 'itbRetro' });
  }
  if (!isTwoStroke && (changed('midpipe') || changed('muffler'))) {
    const midpipe = isRadial ? null : safeParts.midpipe || 'mid_stock';
    const muffler = safeParts.muffler || 'muf_stock';
    const moto = ['moto_5', 'moto_6'].includes(safeParts.transmission);
    addBoltOn('exhaustSystem', { midpipe, muffler, moto }, { builder: 'exhaustSystem', slots: ['midpipe', 'muffler'] });
  }
  if (isTwoStroke && (changed('twoStrokePipe') || changed('twoStrokeSilencer'))) {
    addBoltOn('twoStrokeExhaust', {
      pipe: safeParts.twoStrokePipe || 'pipe_stock',
      stockPipe: safeStock.twoStrokePipe || 'pipe_stock',
      silencer: safeParts.twoStrokeSilencer || '2t_esd_stock',
      stockSilencer: safeStock.twoStrokeSilencer || '2t_esd_stock',
      pipeChanged: changed('twoStrokePipe'),
      silChanged: changed('twoStrokeSilencer')
    }, { builder: 'twoStrokeExhaust', slots: ['twoStrokePipe', 'twoStrokeSilencer'] });
  }
  if (changed('transmission') || changed('finalDrive')) {
    const showDiff = !isRadial && changed('finalDrive');
    addBoltOn('drivetrain', {
      transmission: safeParts.transmission || 'manual_6',
      finalDrive: safeParts.finalDrive || 'fd_stock',
      showDiff
    }, { builder: 'drivetrain', slots: ['transmission', 'finalDrive'] });
  }
  if (isDiesel && changed('dieselPump')) {
    const hasDp = plan.boltOns.some((b) => b.slot === 'dieselPump');
    if (!hasDp) addBoltOn('dieselPump', safeParts.dieselPump);
  }
  if (isRotary && changed('rotaryPorting') && safeParts.rotaryPorting === 'rport_peripheral') {
    if (!plan.boltOns.some((b) => b.slot === 'rotaryPorting')) addBoltOn('rotaryPorting', 'rport_peripheral');
  }

  plan.boltOns.sort((a, b) => (a.order ?? 5) - (b.order ?? 5));
  return plan;
}

// Teil, das nach einer Änderung ins Bild gehört: je Slot die passenden Bauteile, das wichtigste zuerst
const FOCUS = {
  turboCharger: [/^turbine_housing/, /^exhaust_manifold/],
  superCharger: [/^supercharger_housing/, /^supercharger_/, /^intake_manifold/],
  carbSystem: [/^carb_(body|main_body)/, /^carb_proc/, /^efi_throttle/, /^carburetor_body/, /^velocity_stack/],
  airFilter: [/^filter_/, /^turbo_filter/, /^velocity_stack/, /^air_filter/],
  header: [/^exhaust_manifold/, /^exhaust_stubs/],
  intercooler: [/^intercooler/],
  wastegate: [/^wastegate_/, /^bov_/],
  nitrous: [/^nitrous_/],
  oilSystem: [/^oil_cooler_/, /^drysump_/, /^oil_pan$/],
  fuelRegulator: [/^fuel_pressure_regulator_/],
  downpipe: [/^test_pipe/, /^downpipe/, /^catalyst/],
  pistonsRods: [/^piston_\d/, /^rotor_\d/],
  valvesprings: [/valve_spring/],
  flywheel: [/^flywheel$/, /^magneto_rotor$/, /^propeller_hub$/],
  clutch: [/^torque_converter/, /^pressure_plate$/, /^clutch_pack/, /^clutch_drum$/, /^clutch_basket$/],
  blockMaterial: [/^engine_block$/, /^crankcase_left$/, /^crankcase_right$/, /^crankcase$/, /^rotor_housing/],
  intakeManifold: [/^intake_manifold/],
  throttleBody: [/^throttle_body/],
  headValvetrain: [/^head_cover/],
  vvlSystem: [/^vvt_unit/],
  camshaft: [/camshaft/, /cam_ring/, /^valve_cover/],
  coolingSystem: [/^radiator/, /^cowling/],
  midpipe: [/^exhaust_mid/],
  muffler: [/^muffler/],
  transmission: [/^gearbox/, /^reduction_gear/],
  finalDrive: [/^differential/, /^reduction_gear/, /^gearbox/],
  dieselPump: [/^injection_pump/],
  twoStrokePipe: [/^expansion_chamber/],
  twoStrokeSilencer: [/^silencer/],
  twoStrokeCarb: [/^carb_body/],
  twoStrokeReeds: [/^rotary_valve/, /^reed_petals/],
  twoStrokePorting: [/^cylinder(_\d+)?$/],
  rotaryPorting: [/^peripheral_port/, /^side_housing/],
  rotarySeals: [/^apex_seal/],
  injectors: [/^fuel_injector/],
  ignitionSystem: [/^ignition_coil/, /^spark_plug_cap/, /^magneto/]
};

export function focusPart(slots, partIds) {
  for (const slot of Object.keys(FOCUS)) {
    if (!slots.includes(slot)) continue;
    for (const re of FOCUS[slot]) {
      const found = partIds.find((partId) => re.test(partId));
      if (found) return found;
    }
  }
  return null;
}

export const isStockPlan = (plan) =>
  !plan.kits.length && !plan.filter && !plan.finish && !plan.tints.length && !(plan.hide || []).length && !(plan.boltOns || []).length;

// Lädt alle Dateien eines Plans. load(pfad) liefert ein GLTF; schlägt eine Datei fehl, schlägt der ganze Umbau fehl.
export async function loadTuning(id, plan, load) {
  const loadedScenes = [];
  try {
    const kitResults = await Promise.allSettled(plan.kits.map((kit) => load(`${PARTS_BASE}${encodeURIComponent(id)}/${kit}.glb`)));
    const kits = [];
    let firstErr = null;
    for (const res of kitResults) {
      if (res.status === 'fulfilled') {
        if (res.value && res.value.scene) loadedScenes.push(res.value.scene);
        kits.push(res.value);
      } else if (!firstErr) {
        firstErr = res.reason;
      }
    }
    if (firstErr) throw firstErr;

    const names = new Set();
    for (const { scene } of kits) {
      scene.traverse(({ userData: { unit, sf } }) => {
        if (unit && sf !== undefined) names.add(/carb$/.test(unit) ? plan.carb : unit);
      });
    }
    for (const name of plan.units || []) names.add(name);

    const units = {};
    const unitNames = [...names];
    const unitResults = await Promise.allSettled(unitNames.map((name) => load(`${PARTS_BASE}units/${name}.glb`)));
    for (let i = 0; i < unitResults.length; i++) {
      const res = unitResults[i];
      if (res.status === 'fulfilled') {
        if (res.value && res.value.scene) loadedScenes.push(res.value.scene);
        units[unitNames[i]] = res.value.scene;
      } else if (!firstErr) {
        firstErr = res.reason;
      }
    }
    if (firstErr) throw firstErr;

    const filter = plan.filter ? (await load(`${PARTS_BASE}${FILTER_UNITS[plan.filter]}.glb`)).scene : null;
    return { plan, kits: kits.map((k) => k.scene), units, filter };
  } catch (err) {
    for (const scene of loadedScenes) disposeObjectTree(scene);
    throw err;
  }
}

// Schwenkt die Kamera waagerecht um das Ziel, wenn das Teil auf der abgewandten Seite liegt.
// Liefert die neue Position oder null, wenn das Teil schon zu sehen ist.
export function cameraFacing(from, target, part) {
  const px = part.x - target.x;
  const pz = part.z - target.z;
  const cx = from.x - target.x;
  const cz = from.z - target.z;
  if (Math.hypot(px, pz) < 0.3 || px * cx + pz * cz > 0) return null;
  // bis auf 45° an die Richtung des Teils heran, von der Seite, auf der die Kamera schon steht
  const side = px * cz - pz * cx >= 0 ? 1 : -1;
  const angle = Math.atan2(pz, px) + side * (Math.PI / 4);
  const dist = Math.hypot(cx, cz);
  return { x: target.x + Math.cos(angle) * dist, y: from.y, z: target.z + Math.sin(angle) * dist };
}
