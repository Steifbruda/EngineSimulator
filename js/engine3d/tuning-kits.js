// Umbauteile für die Detailmodelle: welche Werkstatt-Teile welchen Umbausatz (GLB) brauchen.
// Ein Satz enthält nur die geänderten Teile seines Motors und nennt die Serienteile, die weichen.
// Lader, Vergaser und Luftfilter sind für alle Motoren gleich und liegen als eigene Einheiten daneben.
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
  mfi_kugelfischer: ['itb', null]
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

// Optionen, die ein vorhandenes Teil einfärben; Serienausführungen und milde Nockenwellen nicht
const TINT_OPTIONS = {
  injectors: /^(?!inj_(120|240|330)$)/,
  ignitionSystem: /^(?!ign_stock$)/,
  camshaft: /^cam_(track|race|drag)$/
};

// Umbauten, die ein vorhandenes Bauteil des Modells in Werkstoff und Farbe ändern (Farben in engine-models.js)
export const MATERIAL_OPTIONS = {
  pistonsRods: ['pr_cast', 'pr_hypereutectic', 'pr_forged', 'pr_billet', 'pr_titanium'],
  valvesprings: ['vs_stock', 'vs_sport', 'vs_heavy', 'vs_titanium', 'vs_pneumatic'],
  flywheel: ['fw_dual', 'fw_stock', 'fw_chromoly', 'fw_light', 'fw_ultralight'],
  clutch: ['cl_stock', 'cl_sport', 'cl_twin', 'cl_triple'],
  blockMaterial: ['blk_cast_iron', 'blk_alu_open', 'blk_alu_closed', 'blk_alusil', 'blk_magnesium', 'blk_billet'],
  intakeManifold: ['stock', 'long_runner', 'disa_variable', 'ported_runners', 'alu_highflow', 'short_race_ram', 'dual_plenum_race', 'carbon_plenum'],
  throttleBody: ['stock', 'ported_oem', 'bored_15', 'dbw_82mm', 'dual_plenum'],
  oilSystem: ['oil_stock', 'oil_baffled', 'oil_drysump'],
  downpipe: ['dp_stock', 'dp_300cell', 'dp_200cell', 'dp_100cell']
};

// Anbauteile, die an den Bauteilen des Modells vermessen und neu gebaut werden (bolt-ons.js)
export const BOLT_ON_OPTIONS = {
  wastegate: ['forged_diverter', 'open_bov', 'turbo_flutter', 'external_screamer', 'dual_external_wg'],
  nitrous: ['nos_50', 'nos_100', 'nos_175', 'nos_250'],
  oilSystem: ['oil_cooler', 'oil_drysump'],
  fuelRegulator: ['reg_40', 'reg_rising', 'reg_race_50'],
  downpipe: ['dp_catless']
};

// Slots ohne sichtbares Bauteil (Tankpumpe sitzt im Tank, Verdichtung ändert nur Dichtungsdicke und Kolbenboden)
const NO_GEOMETRY = ['fuelType', 'fuelPump', 'compression'];
const PLANNED = ['turboCharger', 'superCharger', 'intercooler', 'carbSystem', 'airFilter', 'header'];

// Vergleicht die verbauten Teile mit dem Serienstand und legt fest, was am Modell zu tauschen ist.
// kits: Umbausätze in Einbaureihenfolge, missing: geänderte Slots, die das Modell nicht zeigt,
// approx: geänderte Slots, die es nur sinngemäß zeigt, tints: Slots, die ein vorhandenes Teil nur einfärben,
// hide: Slots, deren Teil ersatzlos entfällt
export function planTuning(id, parts, stock) {
  const plan = { kits: [], carb: null, carbCount: 1, filter: null, finish: null, tints: [], tintOptions: {}, hide: [], boltOns: [], missing: [], approx: [] };
  if (!Object.prototype.hasOwnProperty.call(TUNING_KITS, id)) return plan;
  const available = TUNING_KITS[id];
  const changed = (slot) => parts[slot] !== stock[slot];
  const need = (slot, ok) => {
    if (!ok) plan.missing.push(slot);
    else if (APPROXIMATE.includes(parts[slot])) plan.approx.push(slot);
  };
  const useKit = (kit) => {
    if (!available.includes(kit)) return false;
    if (!plan.kits.includes(kit)) plan.kits.push(kit);
    return true;
  };

  const turbo = parts.turboCharger !== 'tc_none';
  const blower = parts.superCharger !== 'sc_none';
  const stockItb = STOCK_ITB.includes(id);

  if (changed('turboCharger') || changed('superCharger')) {
    let kit = 'na';
    if (turbo && blower) kit = 'twincharged';
    else if (turbo) kit = TURBO_KIT[parts.turboCharger];
    else if (blower) kit = CENTRIFUGAL.includes(parts.superCharger) ? 'sc-centri' : 'sc-screw';
    const single = ['turbo-s', 'turbo-l'].includes(TURBO_KIT[parts.turboCharger]);
    const reduced = kit === 'turbo-quad' && !available.includes(kit) && available.includes('turbo-twin');
    const ok = useKit(reduced ? 'turbo-twin' : kit);
    for (const slot of ['turboCharger', 'superCharger']) if (changed(slot)) need(slot, ok);
    if (ok && (reduced || (kit === 'twincharged' && !single))) plan.approx.push('turboCharger');
  }
  const boosted = turbo || blower;
  // Turbosätze bringen einen Straßen-Ladeluftkühler mit, Sauger- und Kompressorsätze haben keinen
  const kitCooler = plan.kits.some((k) => k.startsWith('turbo') || k === 'twincharged');
  const showsCooler = kitCooler || (!plan.kits.length && stock.intercooler !== 'none');
  const wantsCooler = parts.intercooler !== 'none' && (boosted || changed('intercooler'));
  if (showsCooler && !wantsCooler) {
    plan.hide.push('intercooler');
    plan.approx.push('intercooler');
  } else if (showsCooler !== wantsCooler) plan.missing.push('intercooler');
  else if (wantsCooler && changed('intercooler') && !(kitCooler && parts.intercooler === 'fmic_street')) plan.approx.push('intercooler');

  let openStacks = id.startsWith('radial'); // Ansaugung ohne Platz für einen Luftfilter
  let itb = false;
  if (changed('carbSystem')) {
    const [kit, unit, count] = CARBS[parts.carbSystem] || [];
    const asStock = kit === 'itb' && stockItb;
    const ok = !boosted && Boolean(kit) && (asStock || useKit(kit));
    if (ok && unit) {
      plan.carb = unit;
      plan.carbCount = count || 1;
    }
    if (ok) openStacks = true;
    itb = ok && kit === 'itb';
    need('carbSystem', ok);
  }

  if (changed('airFilter')) {
    if (parts.airFilter === 'itb') need('airFilter', !boosted && (itb || (!openStacks && (stockItb || useKit('itb')))));
    else {
      const ok = !openStacks && parts.airFilter in FILTER_UNITS && (boosted || !stockItb || useKit('plenum'));
      if (ok) plan.filter = parts.airFilter;
      need('airFilter', ok);
    }
  }

  if (changed('header')) {
    const finish = id.startsWith('radial') ? null : HEADER_FINISH[parts.header];
    if (!turbo && LONG_HEADERS.includes(parts.header)) useKit('header-long');
    if (finish) plan.finish = finish;
    need('header', Boolean(finish));
  }

  // Ohne Kat: bolt-ons.js ersetzt Kat-Gehäuse und Monolith durch ein gerades Testrohr (BOLT_ON_OPTIONS.downpipe)

  // Am Vergaser sind Einspritzdüsen und Druckregler ohne Funktion
  const unused = parts.carbSystem === 'efi' ? [] : ['injectors', 'fuelRegulator'];
  for (const slot of Object.keys(TINT_OPTIONS)) {
    if (changed(slot) && !unused.includes(slot) && TINT_OPTIONS[slot].test(parts[slot])) plan.tints.push(slot);
  }

  // Werkstoffänderung an vorhandenen Teilen
  for (const [slot, options] of Object.entries(MATERIAL_OPTIONS)) {
    if (!changed(slot) || !options.includes(parts[slot])) continue;
    plan.tints.push(slot);
    plan.tintOptions[slot] = parts[slot];
  }

  // Anbauteile; Wastegate und Schubumluft brauchen einen dargestellten Turbolader
  const turboShown =
    turbo &&
    (plan.kits.some((k) => k.startsWith('turbo') || k === 'twincharged') ||
      (!changed('turboCharger') && !changed('superCharger') && stock.turboCharger !== 'tc_none'));
  const handled = new Set(plan.tints);
  for (const [slot, options] of Object.entries(BOLT_ON_OPTIONS)) {
    if (!changed(slot) || !options.includes(parts[slot])) continue;
    handled.add(slot);
    // Druckregler am Vergaser ohne Funktion: weder bauen noch als fehlend melden
    if (unused.includes(slot)) continue;
    if (slot === 'wastegate' && !turboShown) {
      plan.missing.push(slot);
      continue;
    }
    plan.boltOns.push({ slot, option: parts[slot] });
    if (['forged_diverter', 'oil_drysump'].includes(parts[slot]) && !plan.approx.includes(slot) && !plan.tints.includes(slot)) plan.approx.push(slot);
  }

  for (const slot of Object.keys(parts)) {
    if (handled.has(slot) || plan.missing.includes(slot) || plan.hide.includes(slot) || unused.includes(slot)) continue;
    if (!PLANNED.includes(slot) && !NO_GEOMETRY.includes(slot) && changed(slot)) plan.missing.push(slot);
  }
  // Reihenfolge: erst die Grundanlage, dann der Krümmer, zuletzt die Vergaserbrücke
  const rank = (k) => (k === 'header-long' ? 1 : /^(carb|itb)/.test(k) ? 2 : 0);
  plan.kits.sort((a, b) => rank(a) - rank(b));
  return plan;
}

// Teil, das nach einer Änderung ins Bild gehört: je Slot die passenden Bauteile, das wichtigste zuerst
const FOCUS = {
  turboCharger: [/^turbine_housing/, /^exhaust_manifold/],
  superCharger: [/^supercharger_housing/, /^supercharger_/, /^intake_manifold/],
  carbSystem: [/^carb_(body|main_body)/, /^velocity_stack/],
  airFilter: [/^filter_/, /^velocity_stack/, /^air_filter/],
  header: [/^exhaust_manifold/],
  intercooler: [/^intercooler/],
  wastegate: [/^wastegate_/, /^bov_/],
  nitrous: [/^nitrous_/],
  oilSystem: [/^oil_cooler_/, /^drysump_/, /^oil_pan$/],
  fuelRegulator: [/^fuel_pressure_regulator_/],
  downpipe: [/^test_pipe/, /^downpipe/, /^catalyst/],
  pistonsRods: [/^piston_\d/],
  valvesprings: [/valve_spring/],
  flywheel: [/^flywheel$/],
  clutch: [/^pressure_plate$/],
  blockMaterial: [/^engine_block$/],
  intakeManifold: [/^intake_manifold/],
  throttleBody: [/^throttle_body/]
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
  const kits = await Promise.all(plan.kits.map((kit) => load(`${PARTS_BASE}${encodeURIComponent(id)}/${kit}.glb`)));
  const names = new Set();
  for (const { scene } of kits) {
    scene.traverse(({ userData: { unit, sf } }) => {
      if (unit && sf !== undefined) names.add(/carb$/.test(unit) ? plan.carb : unit);
    });
  }
  const units = {};
  await Promise.all(
    [...names].map(async (name) => {
      units[name] = (await load(`${PARTS_BASE}units/${name}.glb`)).scene;
    })
  );
  const filter = plan.filter ? (await load(`${PARTS_BASE}${FILTER_UNITS[plan.filter]}.glb`)).scene : null;
  return { plan, kits: kits.map((k) => k.scene), units, filter };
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
